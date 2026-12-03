import Link from "next/link";
import { ChevronRight, Phone, Plus } from "lucide-react";
import { DeclareForm } from "@/components/contributions/DeclareForm";
import { RoundIcon } from "@/components/ui/RoundIcon";
import { getAccess } from "@/lib/access";
import { telHref } from "@/lib/contact-links";
import { collected, recentPeriods, remaining, type Heading, type Payment } from "@/lib/contributions";
import { formatMoney, todayIso } from "@/lib/format";
import { formatPhone, parseIvorianPhone } from "@/lib/phone";
import { loadValueList } from "@/lib/people";
import { createClient } from "@/lib/supabase/server";

type Row = Heading & { contribution_payments: Pick<Payment, "id" | "person_id" | "amount" | "status" | "period">[] };
type Membership = {
  person_id: string;
  group_functions: { label: string; permissions: string[] } | null;
  people: { first_name: string; last_name: string; phone: string | null } | null;
};

/**
 * Les cotisations d'un groupe (famille, équipe…), dans la page du groupe : ce qui se fait dans la
 * famille reste dans la famille (Jean-Pierre, 03/12/2026). Cotisation mensuelle, cambuse, sortie,
 * tenues… sont des rubriques que le bureau du groupe crée ; chacun voit ce qu'il doit, le numéro
 * du trésorier, et déclare son versement. Peu de texte : montants et pastilles.
 */
export async function GroupContributions({ groupId, title }: { groupId: string; title: string }) {
  const access = await getAccess();
  const supabase = await createClient();
  const [{ data }, { data: members }, { data: managed }, methods] = await Promise.all([
    supabase
      .from("contribution_headings")
      .select("*, contribution_payments(id, person_id, amount, status, period)")
      .eq("group_id", groupId)
      .eq("status", "open")
      .order("created_at", { ascending: false }),
    supabase
      .from("group_memberships")
      .select("person_id, group_functions(label, permissions), people(first_name, last_name, phone)")
      .eq("group_id", groupId)
      .is("end_date", null),
    supabase.rpc("my_groups_with", { p_permission: "contributions.manage" }),
    loadValueList("payment_method"),
  ]);
  const headings = (data ?? []) as Row[];
  // Trésorier(ère) : la personne dont la fonction dans le groupe gère les cotisations.
  const treasurers = ((members ?? []) as unknown as Membership[]).filter(
    (m) => m.people && m.group_functions?.permissions?.includes("contributions.manage"),
  );
  const canManage = ((managed ?? []) as { id: string }[]).some((g) => g.id === groupId);
  const period = recentPeriods(todayIso(), 3);

  return (
    <section aria-labelledby={`cot-${groupId}`} className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <RoundIcon code="contributions" icon="wallet" size="hero" />
        <h3 id={`cot-${groupId}`} className="min-w-0 flex-1 font-display text-lg font-bold text-night">
          {title}
        </h3>
        {canManage && (
          <Link
            href={`/cotisations/nouvelle?groupe=${groupId}`}
            className="flex min-h-11 items-center gap-1 rounded-full bg-royal px-4 text-sm font-semibold text-white shadow-card active:scale-95"
          >
            <Plus aria-hidden className="size-4" /> Nouvelle
          </Link>
        )}
      </div>

      {treasurers.map((t) => {
        const phone = t.people!.phone ? parseIvorianPhone(t.people!.phone) : null;
        return (
          <div key={t.person_id} className="flex items-center gap-3 rounded-card bg-[#eaf8f1] px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-semibold uppercase tracking-wide text-ok-text">{t.group_functions!.label}</span>
              <span className="block font-semibold text-ink">
                {t.people!.first_name} {t.people!.last_name}
              </span>
              {phone && <span className="block font-display text-lg font-bold text-night">{formatPhone(phone)}</span>}
            </span>
            {phone && (
              <a
                href={telHref(t.people!.phone!)}
                aria-label={`Appeler ${t.people!.first_name}`}
                className="grid size-12 shrink-0 place-items-center rounded-full bg-ok-ring text-white shadow-card"
              >
                <Phone aria-hidden className="size-5" />
              </a>
            )}
          </div>
        );
      })}

      {headings.length === 0 && <p className="rounded-card bg-surface p-4 text-center text-muted shadow-card">Aucune cotisation en cours.</p>}

      {headings.map((h) => {
        const mine = h.contribution_payments.filter(
          (p) => p.person_id === access.personId && (h.recurrence !== "monthly" || p.period === period[0]),
        );
        const paid = collected(mine);
        const declared = mine.filter((p) => p.status === "declared").reduce((s, p) => s + p.amount, 0);
        const due = h.amount_mode === "fixed" ? remaining(h.amount, paid + declared) : null;
        const upToDate = due === 0 && declared === 0;
        return (
          <div key={h.id} className="flex flex-col gap-2 rounded-card bg-surface p-4 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <span className="min-w-0">
                <span className="block font-display text-base font-bold text-night">{h.title}</span>
                <span className="block font-display text-xl font-extrabold text-royal">
                  {h.amount_mode === "fixed" ? formatMoney(h.amount!) : "Libre"}
                  {h.recurrence === "monthly" && <span className="text-sm font-semibold text-muted"> / mois</span>}
                </span>
              </span>
              {canManage && (
                <Link href={`/cotisations/${h.id}`} aria-label={`Suivre « ${h.title} »`} className="grid size-11 shrink-0 place-items-center rounded-full bg-cloud text-royal">
                  <ChevronRight aria-hidden className="size-5" />
                </Link>
              )}
            </div>
            <p className="flex flex-wrap gap-2 text-sm font-semibold">
              {paid > 0 && <span className="rounded-full bg-ok-bg px-3 py-1 text-ok-text">Payé {formatMoney(paid)}</span>}
              {declared > 0 && <span className="rounded-full bg-warn-bg px-3 py-1 text-warn-text">En attente {formatMoney(declared)}</span>}
              {due !== null && due > 0 && <span className="rounded-full bg-alert-bg px-3 py-1 text-alert-text">Reste {formatMoney(due)}</span>}
              {upToDate && <span className="rounded-full bg-ok-bg px-3 py-1 text-ok-text">À jour</span>}
            </p>
            {!upToDate && (
              <details className="rounded-xl bg-cloud px-3">
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold text-royal">J&apos;ai payé</summary>
                <DeclareForm
                  headingId={h.id}
                  methods={methods}
                  suggested={due || h.min_amount}
                  periods={h.recurrence === "monthly" ? period : undefined}
                />
              </details>
            )}
          </div>
        );
      })}
    </section>
  );
}
