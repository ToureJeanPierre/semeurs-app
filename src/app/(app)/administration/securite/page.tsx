import type { Metadata } from "next";
import { ShieldAlert, ShieldCheck } from "lucide-react";
import { PageTitle } from "@/components/admin/AdminCard";
import { Card } from "@/components/ui/Card";
import { requirePermission } from "@/lib/access";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Journal de sécurité" };

const KIND: Record<string, { label: string; cls: string }> = {
  login_failed: { label: "Connexion échouée", cls: "bg-warn-bg text-warn-text" },
  login_blocked: { label: "Numéro bloqué 15 min", cls: "bg-alert-bg text-alert-text" },
  login_ok: { label: "Connexion réussie", cls: "bg-ok-bg text-ok-text" },
  unlock_failed: { label: "Mot de passe erroné (appli ouverte)", cls: "bg-warn-bg text-warn-text" },
  csrf_blocked: { label: "Requête d'un autre site bloquée", cls: "bg-alert-bg text-alert-text" },
  token_rejected: { label: "Lien refusé", cls: "bg-warn-bg text-warn-text" },
};

const when = new Intl.DateTimeFormat("fr-CI", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Abidjan" });

/** Début de la fenêtre de 7 jours (hors rendu : appel serveur). */
function sevenDaysAgo(): string {
  return new Date(Date.now() - 7 * 86_400_000).toISOString();
}

/** Activités suspectes : connexions échouées, blocages ; les administrateurs sont prévenus des séries. */
export default async function SecurityLogPage() {
  await requirePermission("roles.manage", "audit.view");
  const supabase = await createClient();
  const since = sevenDaysAgo();
  const { data } = await supabase.from("security_events").select("id, kind, subject, ip, at").gte("at", since).order("at", { ascending: false }).limit(150);
  const rows = data ?? [];
  const failed = rows.filter((r) => r.kind === "login_failed").length;
  const blocked = rows.filter((r) => r.kind === "login_blocked").length;
  const ok = rows.filter((r) => r.kind === "login_ok").length;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-8 pt-5">
      <PageTitle title="Journal de sécurité" intro="Les 7 derniers jours. Après 5 échecs sur un numéro, il est bloqué 15 minutes et vous êtes prévenu." />
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ["Connexions", ok, "text-ok-text"],
          ["Échecs", failed, failed ? "text-warn-text" : "text-royal"],
          ["Blocages", blocked, blocked ? "text-alert-text" : "text-royal"],
        ].map(([label, n, cls]) => (
          <div key={label as string} className="rounded-card bg-surface p-3 shadow-card">
            <p className={`font-display text-2xl font-bold ${cls}`}>{n}</p>
            <p className="text-xs text-muted">{label}</p>
          </div>
        ))}
      </div>
      {rows.length === 0 && (
        <p className="flex items-center gap-2 rounded-card bg-surface p-4 text-sm text-muted">
          <ShieldCheck aria-hidden className="size-5 text-ok-text" /> Rien à signaler.
        </p>
      )}
      <Card className="shadow-card">
        <ul className="flex flex-col divide-y divide-line text-sm">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start gap-2 py-2">
              <ShieldAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
              <span className="min-w-0 flex-1">
                <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${KIND[r.kind]?.cls ?? "bg-cloud"}`}>{KIND[r.kind]?.label ?? r.kind}</span>
                <span className="mt-0.5 block text-muted">
                  {when.format(new Date(r.at))} · {r.subject ?? "—"}
                  {r.ip ? ` · ${r.ip}` : ""}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
