import { NextResponse, type NextRequest } from "next/server";
import webpush from "web-push";
import { z } from "zod";
import { bearerMatches } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Envoi d'une notification sur les téléphones d'une personne (Web Push).
 * Appelé par la base (déclencheur sur « notifications », extension pg_net) avec le secret
 * PUSH_WEBHOOK_SECRET ; sans lui, refus. Les abonnements périmés sont retirés.
 */
export async function POST(request: NextRequest) {
  if (!bearerMatches(request.headers.get("authorization"), process.env.PUSH_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: "Non autorisé." }, { status: 401 });
  }
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return NextResponse.json({ error: "Clés VAPID absentes." }, { status: 500 });
  webpush.setVapidDetails("mailto:lessemeursdelaparole@gmail.com", publicKey, privateKey);

  const parsed = z
    .object({
      person_id: z.string().uuid(),
      title: z.string().max(200),
      body: z.string().max(1000).nullable().optional(),
      link: z.string().regex(/^\/[^/]/).max(300).nullable().optional(),
      tag: z.string().max(100).nullable().optional(),
    })
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Demande invalide." }, { status: 400 });
  const { person_id, title, body, link, tag } = parsed.data;
  const admin = createAdminClient();
  const { data: subs } = await admin.from("push_subscriptions").select("id, endpoint, p256dh, auth").eq("person_id", person_id);
  const payload = JSON.stringify({ title, body: body ?? "", link: link ?? "/notifications", tag: tag ?? undefined });
  let sent = 0;
  await Promise.all(
    (subs ?? []).map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86_400 });
        sent++;
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await admin.from("push_subscriptions").delete().eq("id", s.id);
      }
    }),
  );
  return NextResponse.json({ sent });
}
