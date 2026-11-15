import "server-only";
import { timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Sécurité (audit du 15/11/2026) : journal des événements sensibles, limite des tentatives de
 * connexion, comparaison des secrets à temps constant. Le journal n'est écrit qu'avec la clé
 * serveur : personne ne peut l'effacer ni le falsifier depuis l'application.
 */
export type SecurityKind = "login_failed" | "login_ok" | "unlock_failed" | "csrf_blocked" | "token_rejected";

/** Numéro masqué pour le journal : 07 •• •• 66 95. */
export function maskPhone(e164: string): string {
  const national = e164.replace(/^\+225/, "");
  return `${national.slice(0, 2)} •• •• ${national.slice(6, 8)} ${national.slice(8, 10)}`;
}

async function clientInfo() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || null;
  return { ip, userAgent: (h.get("user-agent") ?? "").slice(0, 200) || null };
}

export async function logSecurityEvent(kind: SecurityKind, subject: string | null, personId: string | null = null) {
  try {
    const { ip, userAgent } = await clientInfo();
    await createAdminClient().from("security_events").insert({ kind, subject, ip, user_agent: userAgent, person_id: personId });
  } catch {
    // Le journal ne doit jamais empêcher l'application de répondre.
  }
}

/** Secondes d'attente imposées (0 = autorisé) : 5 échecs par numéro ou 30 par adresse IP en 15 min. */
export async function loginWaitSeconds(subject: string): Promise<number> {
  try {
    const { ip } = await clientInfo();
    const { data } = await createAdminClient().rpc("login_throttle", { p_subject: subject, p_ip: ip });
    return Number(data ?? 0);
  } catch {
    return 0;
  }
}

/** Compare un en-tête « Bearer … » à un secret sans révéler, par le temps de réponse, ce qui diffère. */
export function bearerMatches(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
