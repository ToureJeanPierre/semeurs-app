"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/app/actions/auth";
import { explain, fieldErrors, optional } from "@/lib/action-helpers";
import { parseAmount } from "@/lib/contributions";
import { createClient } from "@/lib/supabase/server";

const hub = (groupId: string) => `/mes-groupes/${groupId}`;

const itemSchema = z.object({
  group_id: z.string().uuid(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choisissez le jour."),
  start_time: z.string().regex(/^\d{2}:\d{2}$/).or(z.literal("")).optional(),
  end_time: z.string().regex(/^\d{2}:\d{2}$/).or(z.literal("")).optional(),
  title: z.string().trim().min(2, "Que faut-il faire ?").max(120),
  place: z.string().trim().max(120).optional(),
  note: z.string().trim().max(500).optional(),
});

/** Ajoute un créneau au déroulé, avec les personnes assignées (elles sont prévenues). */
export async function addPlanItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = itemSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return fieldErrors(parsed.error.issues);
  const v = parsed.data;
  if (v.start_time && v.end_time && v.end_time <= v.start_time) return { fieldErrors: { end_time: "La fin doit suivre le début." } };
  const supabase = await createClient();
  const { data: me } = await supabase.rpc("my_access");
  const { data: item, error } = await supabase
    .from("plan_items")
    .insert({
      group_id: v.group_id,
      day: v.day,
      start_time: v.start_time || null,
      end_time: v.end_time || null,
      title: v.title,
      place: v.place || null,
      note: v.note || null,
      created_by: (me as { person_id?: string } | null)?.person_id ?? null,
    })
    .select("id")
    .single();
  if (error || !item) return { error: explain(error) };
  const people = [...new Set(formData.getAll("assignees").map(String).filter(Boolean))];
  if (people.length) {
    const { error: aErr } = await supabase.from("plan_assignees").insert(people.map((person_id) => ({ item_id: item.id, person_id })));
    if (aErr) return { error: explain(aErr) };
  }
  revalidatePath(hub(v.group_id));
  return { success: people.length ? "Créneau ajouté : les personnes assignées sont prévenues." : "Créneau ajouté." };
}

export async function assignToPlanItem(_prev: FormState, formData: FormData): Promise<FormState> {
  const itemId = String(formData.get("item_id") ?? "");
  const groupId = String(formData.get("group_id") ?? "");
  const people = [...new Set(formData.getAll("assignees").map(String).filter(Boolean))];
  if (!people.length) return { error: "Choisissez au moins une personne." };
  const supabase = await createClient();
  const { error } = await supabase.from("plan_assignees").upsert(
    people.map((person_id) => ({ item_id: itemId, person_id })),
    { onConflict: "item_id,person_id", ignoreDuplicates: true },
  );
  if (error) return { error: explain(error) };
  revalidatePath(hub(groupId));
  return { success: "Personnes assignées et prévenues." };
}

export async function unassignFromPlanItem(formData: FormData): Promise<void> {
  const supabase = await createClient();
  await supabase
    .from("plan_assignees")
    .delete()
    .match({ item_id: String(formData.get("item_id") ?? ""), person_id: String(formData.get("person_id") ?? "") });
  revalidatePath(hub(String(formData.get("group_id") ?? "")));
}

export async function setPlanStatus(formData: FormData): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("set_plan_item_status", { p_item: String(formData.get("item_id") ?? ""), p_status: String(formData.get("status") ?? "") });
  revalidatePath(hub(String(formData.get("group_id") ?? "")));
}

export async function deletePlanItem(formData: FormData): Promise<void> {
  const supabase = await createClient();
  await supabase.from("plan_items").delete().eq("id", String(formData.get("item_id") ?? ""));
  revalidatePath(hub(String(formData.get("group_id") ?? "")));
}

/** Ajoute une ressource (matériel, lieu, véhicule, prestataire) avec son budget et son responsable. */
export async function addPlanResource(_prev: FormState, formData: FormData): Promise<FormState> {
  const groupId = String(formData.get("group_id") ?? "");
  const label = String(formData.get("label") ?? "").trim();
  if (label.length < 2) return { fieldErrors: { label: "Quelle ressource ?" } };
  const qty = optional(formData.get("quantity"));
  const quantity = qty ? Number(qty) : null;
  if (quantity !== null && (!Number.isInteger(quantity) || quantity < 1)) return { fieldErrors: { quantity: "Nombre entier." } };
  const budgetText = optional(formData.get("budget"));
  const budget = budgetText ? parseAmount(budgetText) : null;
  if (budgetText && budget === null) return { fieldErrors: { budget: "Montant en FCFA." } };
  const supabase = await createClient();
  const { error } = await supabase.from("plan_resources").insert({
    group_id: groupId,
    item_id: optional(formData.get("item_id")),
    label,
    quantity,
    budget,
    responsible_id: optional(formData.get("responsible_id")),
    supplier: optional(formData.get("supplier")),
    note: optional(formData.get("note")),
  });
  if (error) return { error: explain(error) };
  revalidatePath(hub(groupId));
  return { success: "Ressource ajoutée." };
}

/** Statut et dépense d'une ressource : par son responsable ou le bureau du comité. */
export async function updatePlanResource(_prev: FormState, formData: FormData): Promise<FormState> {
  const spentText = optional(formData.get("spent"));
  const spent = spentText ? parseAmount(spentText) : null;
  if (spentText && spent === null) return { fieldErrors: { spent: "Montant en FCFA." } };
  const supabase = await createClient();
  const { error } = await supabase.rpc("update_plan_resource", {
    p_resource: String(formData.get("resource_id") ?? ""),
    p_status: String(formData.get("status") ?? ""),
    p_spent: spent,
  });
  if (error) return { error: explain(error) };
  revalidatePath(hub(String(formData.get("group_id") ?? "")));
  return { success: "Ressource mise à jour." };
}

export async function deletePlanResource(formData: FormData): Promise<void> {
  const supabase = await createClient();
  await supabase.from("plan_resources").delete().eq("id", String(formData.get("resource_id") ?? ""));
  revalidatePath(hub(String(formData.get("group_id") ?? "")));
}
