import { CheckCircle2, Circle, CircleDot, Clock, MapPin, Package, Trash2, UserRound, X } from "lucide-react";
import {
  addPlanItem,
  addPlanResource,
  assignToPlanItem,
  deletePlanItem,
  deletePlanResource,
  setPlanStatus,
  unassignFromPlanItem,
  updatePlanResource,
} from "@/app/actions/event-plan";
import { MultiPersonPicker } from "@/components/admin/MultiPersonPicker";
import { PersonPicker, type PersonOption } from "@/components/admin/PersonPicker";
import { ActionForm } from "@/components/people/ActionForm";
import { Card } from "@/components/ui/Card";
import { FormCard } from "@/components/ui/FormCard";
import { SelectField, TextAreaField } from "@/components/ui/SelectField";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { TextField } from "@/components/ui/TextField";
import { formatLongDay, formatMoney, todayIso } from "@/lib/format";
import { loadValueList } from "@/lib/people";
import { createClient } from "@/lib/supabase/server";

type Item = {
  id: string;
  day: string;
  start_time: string | null;
  end_time: string | null;
  title: string;
  place: string | null;
  note: string | null;
  status: string;
  plan_assignees: { person_id: string }[];
};
type Resource = {
  id: string;
  item_id: string | null;
  label: string;
  quantity: number | null;
  budget: number | null;
  spent: number | null;
  responsible_id: string | null;
  supplier: string | null;
  status: string;
  note: string | null;
};

const hm = (t: string | null) => (t ? t.slice(0, 5).replace(":", " h ") : "");
const STATUS_STYLE: Record<string, { cls: string; icon: typeof Circle }> = {
  todo: { cls: "bg-cloud text-ink", icon: Circle },
  doing: { cls: "bg-warn-bg text-warn-text", icon: CircleDot },
  done: { cls: "bg-ok-bg text-ok-text", icon: CheckCircle2 },
};
const RESOURCE_STYLE: Record<string, string> = {
  needed: "bg-alert-bg text-alert-text",
  reserved: "bg-warn-bg text-warn-text",
  acquired: "bg-ok-bg text-ok-text",
  returned: "bg-cloud text-muted",
};

/**
 * Plan d'organisation d'un comité (mariage, obsèques, convention…) : le déroulé par créneaux avec les
 * personnes assignées, puis les ressources allouées (quantité, budget, dépense, responsable, statut).
 * Le bureau organise ; chaque personne assignée fait avancer son créneau ; le responsable d'une
 * ressource met à jour son statut et sa dépense.
 */
export async function EventPlan({ groupId, leader, members, me }: { groupId: string; leader: boolean; members: PersonOption[]; me: string | null }) {
  const supabase = await createClient();
  const [{ data: itemRows }, { data: resRows }, planStatus, resStatus] = await Promise.all([
    supabase
      .from("plan_items")
      .select("id, day, start_time, end_time, title, place, note, status, plan_assignees(person_id)")
      .eq("group_id", groupId)
      .order("day")
      .order("start_time", { nullsFirst: true }),
    supabase.from("plan_resources").select("*").eq("group_id", groupId).order("created_at"),
    loadValueList("plan_status"),
    loadValueList("resource_status"),
  ]);
  const items = (itemRows ?? []) as unknown as Item[];
  const resources = (resRows ?? []) as Resource[];
  const name = (id: string | null) => members.find((m) => m.id === id)?.name ?? "—";
  const statusLabel = (list: { value: string; label: string }[], v: string) => list.find((x) => x.value === v)?.label ?? v;
  const done = items.filter((i) => i.status === "done").length;
  const budget = resources.reduce((s, r) => s + (r.budget ?? 0), 0);
  const spent = resources.reduce((s, r) => s + (r.spent ?? 0), 0);
  const missing = resources.filter((r) => r.status === "needed").length;
  const days = new Map<string, Item[]>();
  for (const i of items) days.set(i.day, [...(days.get(i.day) ?? []), i]);
  const itemOptions = [{ value: "", label: "— Aucun créneau précis —" }, ...items.map((i) => ({ value: i.id, label: `${i.title} (${i.day.slice(8, 10)}/${i.day.slice(5, 7)})` }))];

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Plan d&apos;organisation</h2>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-card bg-surface p-3 shadow-card">
          <p className="font-display text-2xl font-bold text-royal">
            {done}/{items.length}
          </p>
          <p className="text-xs text-muted">Tâches faites</p>
        </div>
        <div className="rounded-card bg-surface p-3 shadow-card">
          <p className="font-display text-lg font-bold text-royal">{formatMoney(spent)}</p>
          <p className="text-xs text-muted">sur {formatMoney(budget)} prévus</p>
        </div>
        <div className="rounded-card bg-surface p-3 shadow-card">
          <p className={`font-display text-2xl font-bold ${missing ? "text-alert-text" : "text-ok-text"}`}>{missing}</p>
          <p className="text-xs text-muted">Ressources à trouver</p>
        </div>
      </div>

      {/* Déroulé, jour par jour. */}
      {items.length === 0 && <p className="rounded-card bg-surface p-4 text-sm text-muted">Le déroulé est vide : ajoutez le premier créneau ci-dessous.</p>}
      {[...days.entries()].map(([day, list]) => (
        <div key={day} className="flex flex-col gap-2">
          <h3 className="font-display font-bold text-night first-letter:uppercase">{formatLongDay(day)}</h3>
          {list.map((i) => {
            const st = STATUS_STYLE[i.status] ?? STATUS_STYLE.todo;
            const mine = i.plan_assignees.some((a) => a.person_id === me);
            const canMove = leader || mine;
            const linked = resources.filter((r) => r.item_id === i.id);
            return (
              <Card key={i.id} className={`relative flex flex-col gap-2 overflow-hidden shadow-card ${mine ? "ring-2 ring-gold" : ""}`}>
                <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${i.status === "done" ? "bg-ok-ring" : i.status === "doing" ? "bg-warn-ring" : "bg-royal"}`} />
                <div className="flex items-start gap-2 pl-1">
                  <span className="min-w-0 flex-1">
                    <span className={`block font-display font-bold text-night ${i.status === "done" ? "line-through opacity-70" : ""}`}>{i.title}</span>
                    {(i.start_time || i.place) && (
                      <span className="flex flex-wrap items-center gap-x-3 text-sm text-ink/75">
                        {i.start_time && (
                          <span className="flex items-center gap-1">
                            <Clock aria-hidden className="size-3.5" /> {hm(i.start_time)}
                            {i.end_time ? ` – ${hm(i.end_time)}` : ""}
                          </span>
                        )}
                        {i.place && (
                          <span className="flex items-center gap-1">
                            <MapPin aria-hidden className="size-3.5" /> {i.place}
                          </span>
                        )}
                      </span>
                    )}
                    {i.note && <span className="block text-sm text-muted">{i.note}</span>}
                  </span>
                  <span className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${st.cls}`}>
                    <st.icon aria-hidden className="size-3.5" /> {statusLabel(planStatus, i.status)}
                  </span>
                </div>

                <ul className="flex flex-wrap gap-1.5 pl-1">
                  {i.plan_assignees.length === 0 && <li className="text-sm text-alert-text">Personne d&apos;assigné</li>}
                  {i.plan_assignees.map((a) => (
                    <li key={a.person_id} className="flex items-center gap-1 rounded-full bg-royal/10 py-0.5 pl-2.5 pr-1 text-sm font-semibold text-royal">
                      <UserRound aria-hidden className="size-3.5" /> {name(a.person_id)}
                      {leader && (
                        <form action={unassignFromPlanItem}>
                          <input type="hidden" name="item_id" value={i.id} />
                          <input type="hidden" name="person_id" value={a.person_id} />
                          <input type="hidden" name="group_id" value={groupId} />
                          <SubmitButton className="grid size-8 place-items-center rounded-full" aria-label={`Retirer ${name(a.person_id)}`}>
                            <X aria-hidden className="size-3.5" />
                          </SubmitButton>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>

                {linked.length > 0 && (
                  <p className="flex flex-wrap items-center gap-1 pl-1 text-xs text-muted">
                    <Package aria-hidden className="size-3.5" /> {linked.map((r) => `${r.label}${r.quantity ? ` ×${r.quantity}` : ""}`).join(" · ")}
                  </p>
                )}

                {canMove && (
                  <div className="flex flex-wrap gap-2 pl-1">
                    {planStatus
                      .filter((s) => s.value !== i.status)
                      .map((s) => (
                        <form key={s.value} action={setPlanStatus}>
                          <input type="hidden" name="item_id" value={i.id} />
                          <input type="hidden" name="status" value={s.value} />
                          <input type="hidden" name="group_id" value={groupId} />
                          <SubmitButton className={`min-h-10 rounded-full px-3 text-sm font-semibold ${STATUS_STYLE[s.value]?.cls ?? "bg-cloud"}`}>{s.label}</SubmitButton>
                        </form>
                      ))}
                  </div>
                )}

                {leader && (
                  <details className="rounded-xl bg-cloud px-3">
                    <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-royal">Assigner d&apos;autres personnes</summary>
                    <ActionForm action={assignToPlanItem} hidden={{ item_id: i.id, group_id: groupId }} submitLabel="Assigner" className="flex flex-col gap-3 pb-3">
                      <MultiPersonPicker name="assignees" label="Personnes" people={members} />
                    </ActionForm>
                    <form action={deletePlanItem} className="pb-3">
                      <input type="hidden" name="item_id" value={i.id} />
                      <input type="hidden" name="group_id" value={groupId} />
                      <SubmitButton className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-alert-text">
                        <Trash2 aria-hidden className="size-4" /> Supprimer ce créneau
                      </SubmitButton>
                    </form>
                  </details>
                )}
              </Card>
            );
          })}
        </div>
      ))}

      {leader && (
        <FormCard title="Ajouter un créneau" subtitle="Une activité ou une tâche, à une heure donnée, avec qui s'en charge." icon="calendar-days">
          <ActionForm action={addPlanItem} hidden={{ group_id: groupId }} submitLabel="Ajouter au déroulé" variant="primary">
            <TextField label="Quoi" name="title" placeholder="Accueil des invités, décoration de la salle…" required />
            <div className="grid grid-cols-3 gap-3">
              <TextField label="Jour" name="day" type="date" defaultValue={todayIso()} />
              <TextField label="De" name="start_time" type="time" />
              <TextField label="À" name="end_time" type="time" />
            </div>
            <TextField label="Lieu (facultatif)" name="place" />
            <MultiPersonPicker name="assignees" label="Personnes assignées" people={members} />
            <TextAreaField label="Consignes (facultatif)" name="note" rows={2} />
          </ActionForm>
        </FormCard>
      )}

      {/* Ressources allouées. */}
      <h3 className="mt-2 font-display text-lg font-bold text-night">Ressources</h3>
      {resources.length === 0 && <p className="rounded-card bg-surface p-4 text-sm text-muted">Aucune ressource pour l&apos;instant.</p>}
      {resources.map((r) => {
        const canEdit = leader || r.responsible_id === me;
        return (
          <Card key={r.id} className="flex flex-col gap-2 shadow-card">
            <div className="flex items-start gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-royal/10 text-royal">
                <Package aria-hidden className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-night">
                  {r.label}
                  {r.quantity ? ` × ${r.quantity}` : ""}
                </span>
                <span className="block text-sm text-muted">
                  {r.responsible_id ? `Responsable : ${name(r.responsible_id)}` : "Pas de responsable"}
                  {r.supplier ? ` · ${r.supplier}` : ""}
                </span>
                {(r.budget || r.spent) && (
                  <span className="block text-sm">
                    Prévu {formatMoney(r.budget ?? 0)} · dépensé <span className="font-semibold">{formatMoney(r.spent ?? 0)}</span>
                  </span>
                )}
              </span>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${RESOURCE_STYLE[r.status] ?? "bg-cloud"}`}>{statusLabel(resStatus, r.status)}</span>
            </div>
            {canEdit && (
              <details className="rounded-xl bg-cloud px-3">
                <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-royal">Mettre à jour</summary>
                <ActionForm action={updatePlanResource} hidden={{ resource_id: r.id, group_id: groupId }} submitLabel="Enregistrer" className="flex flex-col gap-3 pb-3">
                  <div className="grid grid-cols-2 gap-3">
                    <SelectField label="Statut" name="status" options={resStatus} defaultValue={r.status} />
                    <TextField label="Dépensé (FCFA)" name="spent" inputMode="numeric" defaultValue={r.spent ? String(r.spent) : ""} />
                  </div>
                </ActionForm>
                {leader && (
                  <form action={deletePlanResource} className="pb-3">
                    <input type="hidden" name="resource_id" value={r.id} />
                    <input type="hidden" name="group_id" value={groupId} />
                    <SubmitButton className="flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-alert-text">
                      <Trash2 aria-hidden className="size-4" /> Supprimer cette ressource
                    </SubmitButton>
                  </form>
                )}
              </details>
            )}
          </Card>
        );
      })}

      {leader && (
        <FormCard title="Ajouter une ressource" subtitle="Matériel, salle, véhicule, traiteur, sono…" icon="package" tone="gold">
          <ActionForm action={addPlanResource} hidden={{ group_id: groupId }} submitLabel="Ajouter la ressource" variant="primary">
            <div className="grid grid-cols-3 gap-3">
              <TextField label="Quoi" name="label" placeholder="Chaises" required className="col-span-2" />
              <TextField label="Quantité" name="quantity" inputMode="numeric" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Budget prévu (FCFA)" name="budget" inputMode="numeric" />
              <TextField label="Fournisseur / contact" name="supplier" />
            </div>
            <PersonPicker name="responsible_id" label="Responsable (facultatif)" people={members} />
            <SelectField label="Pour le créneau" name="item_id" options={itemOptions} />
          </ActionForm>
        </FormCard>
      )}
    </section>
  );
}
