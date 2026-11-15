-- Audit de sécurité du 15/11/2026 (demande de Jean-Pierre).
-- 1. Journal de sécurité : connexions échouées, blocages, refus d'accès aux routes protégées.
-- 2. Limite de tentatives : 5 échecs en 15 min pour un numéro, 30 pour une même adresse IP.
-- 3. Alerte aux administrateurs en cas de série d'échecs (tentative d'intrusion probable).
-- 4. Fonctions techniques retirées au public (anon).

create table public.security_events (
  id bigint generated always as identity primary key,
  kind text not null,              -- login_failed, login_blocked, login_ok, unlock_failed, csrf_blocked, token_rejected
  subject text,                    -- numéro (masqué), ou route
  ip text,
  user_agent text,
  person_id uuid references public.people (id) on delete set null,
  at timestamptz not null default now()
);
create index security_events_recent_idx on public.security_events (kind, subject, at desc);
create index security_events_ip_idx on public.security_events (ip, at desc);

alter table public.security_events enable row level security;
create policy "Lire le journal de sécurité" on public.security_events for select to authenticated
  using ((select private.has_permission('audit.view')) or (select private.has_permission('roles.manage')));
-- Aucune écriture directe : seulement par la clé serveur (journal infalsifiable depuis l'appli).
revoke all on public.security_events from anon, authenticated;
grant select on public.security_events to authenticated;
grant all on public.security_events to service_role;

-- Faut-il refuser une tentative ? (appelée par le serveur, clé secrète uniquement)
create or replace function public.login_throttle(p_subject text, p_ip text)
returns integer   -- secondes à attendre (0 = autorisé)
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when (select count(*) from public.security_events
          where kind in ('login_failed', 'unlock_failed') and subject = p_subject and at > now() - interval '15 minutes') >= 5
      or (select count(*) from public.security_events
          where kind in ('login_failed', 'unlock_failed') and ip = p_ip and p_ip is not null and at > now() - interval '15 minutes') >= 30
    then 15 * 60
    else 0 end;
$$;

revoke all on function public.login_throttle(text, text) from public, anon, authenticated;
grant execute on function public.login_throttle(text, text) to service_role;

-- 5 échecs sur un même numéro : les administrateurs sont prévenus (une fois par heure et par numéro).
create or replace function private.alert_security_burst()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind <> 'login_failed' then return new; end if;
  if (select count(*) from public.security_events where kind = 'login_failed' and subject = new.subject and at > now() - interval '15 minutes') = 5
     and not exists (select 1 from public.security_events where kind = 'login_blocked' and subject = new.subject and at > now() - interval '1 hour') then
    insert into public.security_events (kind, subject, ip, user_agent) values ('login_blocked', new.subject, new.ip, new.user_agent);
    insert into public.notifications (person_id, title, body, link, kind)
    select distinct ra.person_id, 'Alerte sécurité',
           '5 tentatives de connexion échouées sur le numéro ' || coalesce(new.subject, '?') || ' : bloqué 15 minutes.',
           '/administration/securite', 'security'
    from public.role_assignments ra join public.roles r on r.id = ra.role_id
    where 'roles.manage' = any (r.permissions) and ra.start_date <= current_date and (ra.end_date is null or ra.end_date >= current_date);
  end if;
  return new;
end;
$$;
create trigger security_events_burst after insert on public.security_events for each row execute function private.alert_security_burst();

-- Fonctions techniques : jamais appelables par un visiteur non connecté.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
revoke execute on function public.set_updated_at() from public, anon, authenticated;
