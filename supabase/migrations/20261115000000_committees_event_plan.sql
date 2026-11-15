-- Comités d'organisation (demande de Jean-Pierre du 15/11/2026, mariage d'un frère) : un groupe
-- temporaire qui tient le déroulé (créneaux horaires), qui fait quoi, et les ressources allouées.
-- Tout est générique : un comité pour un mariage, des obsèques, une convention, une croisade…

-- 1. Type de groupe « Comité » et son bureau.
insert into public.group_types (slug, name, name_plural, icon, color, single_membership, default_capabilities, position, members_see_each_other)
values ('committee', 'Comité', 'Comités d''organisation', 'clipboard-list', '#7C4DFF', false,
        '{chat,announcements,agenda,contributions,event_plan}', 6, true)
on conflict (slug) do nothing;

insert into public.group_functions (type_id, label, rank, permissions)
select t.id, f.label, f.rank, f.perms
from public.group_types t,
     (values ('Président(e)', 1, array['people.view', 'messages.send', 'meetings.manage', 'groups.manage', 'contributions.manage', 'alerts.view']),
             ('Vice-président(e)', 2, array['people.view', 'messages.send', 'meetings.manage', 'groups.manage']),
             ('Secrétaire', 3, array['people.view', 'messages.send', 'groups.manage']),
             ('Trésorier(ère)', 4, array['people.view', 'contributions.manage'])) as f(label, rank, perms)
where t.slug = 'committee'
  and not exists (select 1 from public.group_functions x where x.type_id = t.id and x.label = f.label);

-- 2. Capacité « Plan d'organisation » : déroulé, responsables, ressources.
insert into public.capabilities (code, label, description, available, position)
values ('event_plan', 'Plan d''organisation', 'Déroulé par créneaux, personnes assignées, ressources et budget', true, 16)
on conflict (code) do update set available = true;

insert into public.value_lists (list_code, value, label, position) values
  ('plan_status', 'todo', 'À faire', 1),
  ('plan_status', 'doing', 'En cours', 2),
  ('plan_status', 'done', 'Fait', 3),
  ('resource_status', 'needed', 'À trouver', 1),
  ('resource_status', 'reserved', 'Réservé', 2),
  ('resource_status', 'acquired', 'Acquis', 3),
  ('resource_status', 'returned', 'Rendu', 4)
on conflict (list_code, value) do nothing;

-- Le déroulé : chaque ligne est un créneau (jour, heures) et une tâche ou activité.
create table public.plan_items (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  day date not null,
  start_time time,
  end_time time,
  title text not null check (length(trim(title)) >= 2),
  place text,
  note text,
  status text not null default 'todo',         -- liste « plan_status »
  created_at timestamptz not null default now(),
  created_by uuid references public.people (id) on delete set null,
  check (end_time is null or start_time is null or end_time > start_time)
);
create index plan_items_group_idx on public.plan_items (group_id, day, start_time);

-- Les personnes assignées à chaque créneau (plusieurs possibles).
create table public.plan_assignees (
  item_id uuid not null references public.plan_items (id) on delete cascade,
  person_id uuid not null references public.people (id) on delete cascade,
  role text,                                     -- « responsable », « aide »… (facultatif)
  primary key (item_id, person_id)
);
create index plan_assignees_person_idx on public.plan_assignees (person_id);

-- Les ressources allouées : matériel, lieux, véhicules, prestataires, avec budget.
create table public.plan_resources (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  item_id uuid references public.plan_items (id) on delete set null,   -- créneau concerné (facultatif)
  label text not null check (length(trim(label)) >= 2),
  quantity integer check (quantity is null or quantity > 0),
  budget integer check (budget is null or budget >= 0),      -- prévu (FCFA)
  spent integer check (spent is null or spent >= 0),         -- dépensé (FCFA)
  responsible_id uuid references public.people (id) on delete set null,
  supplier text,                                              -- fournisseur, prêteur, contact
  status text not null default 'needed',                      -- liste « resource_status »
  note text,
  created_at timestamptz not null default now()
);
create index plan_resources_group_idx on public.plan_resources (group_id);

do $$
declare t text;
begin
  foreach t in array array['plan_items', 'plan_assignees', 'plan_resources'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function private.audit()', t || '_audit', t);
  end loop;
end;
$$;

-- 3. Droits : les membres du comité voient tout ; le bureau (groups.manage dans le groupe) organise ;
--    une personne assignée peut faire avancer le statut de son créneau ; le responsable d'une
--    ressource peut mettre à jour son statut et la dépense.
-- Aides « security definer » : évitent que les règles des deux tables s'appellent en boucle.
create or replace function private.is_plan_assignee(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.plan_assignees where item_id = p_item and person_id = private.current_person_id());
$$;

create or replace function private.plan_item_group(p_item uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select group_id from public.plan_items where id = p_item;
$$;

revoke all on function private.is_plan_assignee(uuid), private.plan_item_group(uuid) from public, anon;
grant execute on function private.is_plan_assignee(uuid), private.plan_item_group(uuid) to authenticated;

alter table public.plan_items enable row level security;
alter table public.plan_assignees enable row level security;
alter table public.plan_resources enable row level security;

create policy "Voir le déroulé" on public.plan_items for select to authenticated
  using ((select private.can_see_group(group_id)) or private.is_plan_assignee(id));
create policy "Organiser le déroulé" on public.plan_items for all to authenticated
  using ((select private.has_permission('groups.manage', group_id)))
  with check ((select private.has_permission('groups.manage', group_id)));

create policy "Voir les assignations" on public.plan_assignees for select to authenticated
  using (person_id = (select private.current_person_id()) or private.can_see_group(private.plan_item_group(item_id)));
create policy "Assigner" on public.plan_assignees for all to authenticated
  using (private.has_permission('groups.manage', private.plan_item_group(item_id)))
  with check (private.has_permission('groups.manage', private.plan_item_group(item_id)));

create policy "Voir les ressources" on public.plan_resources for select to authenticated
  using ((select private.can_see_group(group_id)) or responsible_id = (select private.current_person_id()));
create policy "Gérer les ressources" on public.plan_resources for all to authenticated
  using ((select private.has_permission('groups.manage', group_id)))
  with check ((select private.has_permission('groups.manage', group_id)));

revoke all on public.plan_items, public.plan_assignees, public.plan_resources from anon, authenticated;
grant select, insert, update, delete on public.plan_items, public.plan_assignees, public.plan_resources to authenticated;
grant all on public.plan_items, public.plan_assignees, public.plan_resources to service_role;

-- La personne assignée fait avancer son créneau (sans toucher au reste).
create or replace function public.set_plan_item_status(p_item uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare g uuid;
begin
  select group_id into g from public.plan_items where id = p_item;
  if g is null then
    raise exception 'Créneau introuvable.' using errcode = 'P0001';
  end if;
  if not (private.has_permission('groups.manage', g)
          or exists (select 1 from public.plan_assignees where item_id = p_item and person_id = private.current_person_id())) then
    raise exception 'Seuls les personnes assignées et le bureau du comité peuvent le faire.' using errcode = '42501';
  end if;
  if p_status not in (select value from public.value_lists where list_code = 'plan_status') then
    raise exception 'Statut inconnu.' using errcode = 'P0001';
  end if;
  update public.plan_items set status = p_status where id = p_item;
end;
$$;

-- Le responsable d'une ressource met à jour son statut et la somme dépensée.
create or replace function public.update_plan_resource(p_resource uuid, p_status text, p_spent integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare r public.plan_resources;
begin
  select * into r from public.plan_resources where id = p_resource;
  if r.id is null then
    raise exception 'Ressource introuvable.' using errcode = 'P0001';
  end if;
  if not (private.has_permission('groups.manage', r.group_id) or r.responsible_id = private.current_person_id()) then
    raise exception 'Seuls le responsable de la ressource et le bureau du comité peuvent le faire.' using errcode = '42501';
  end if;
  update public.plan_resources
  set status = coalesce(nullif(p_status, ''), status), spent = coalesce(p_spent, spent)
  where id = p_resource;
end;
$$;

revoke all on function public.set_plan_item_status(uuid, text), public.update_plan_resource(uuid, text, integer) from public, anon;
grant execute on function public.set_plan_item_status(uuid, text), public.update_plan_resource(uuid, text, integer) to authenticated;

-- 4. Prévenir : la personne assignée à un créneau, le responsable d'une ressource.
create or replace function private.notify_plan_assignee()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare i public.plan_items; grp text;
begin
  if new.person_id = private.current_person_id() then return new; end if;
  select * into i from public.plan_items where id = new.item_id;
  select name into grp from public.groups where id = i.group_id;
  insert into public.notifications (person_id, title, body, link, kind)
  values (new.person_id, grp || ' : vous êtes assigné(e)',
          i.title || ' · ' || to_char(i.day, 'DD/MM') || coalesce(' à ' || to_char(i.start_time, 'HH24"h"MI'), ''),
          '/mes-groupes/' || i.group_id, 'plan');
  return new;
end;
$$;
create trigger plan_assignees_notify after insert on public.plan_assignees for each row execute function private.notify_plan_assignee();

create or replace function private.notify_plan_resource()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare grp text;
begin
  if new.responsible_id is null or new.responsible_id = private.current_person_id()
     or (tg_op = 'UPDATE' and new.responsible_id is not distinct from old.responsible_id) then
    return new;
  end if;
  select name into grp from public.groups where id = new.group_id;
  insert into public.notifications (person_id, title, body, link, kind)
  values (new.responsible_id, grp || ' : une ressource vous est confiée', new.label, '/mes-groupes/' || new.group_id, 'plan');
  return new;
end;
$$;
create trigger plan_resources_notify after insert or update on public.plan_resources for each row execute function private.notify_plan_resource();
