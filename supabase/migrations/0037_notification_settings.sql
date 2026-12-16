-- 0037: Who gets which notifications, set by an administrator. Requires 0032.
-- The code and the database triggers carry sensible defaults. This table holds only the changes an administrator
-- makes on top of them: a row with enabled = true adds that role for that event, enabled = false removes it.
-- The administrator role can never be removed, so nothing escapes. Nursery operators are never listed here because
-- they hear only about their own nursery. The change applies to every sender (app and database triggers) at once.

create table public.notification_routes (
  event_type text not null check (event_type ~ '^[a-z-]+\.[a-z_-]+$'),
  role       text not null check (role in ('coordinator', 'verifier')),
  enabled    boolean not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (event_type, role)
);
alter table public.notification_routes enable row level security;
create policy "Administrators read notification settings" on public.notification_routes for select using (public.current_app_role() = 'admin');

-- Days used by the daily reminders. Administrators can change them.
create table public.reminder_settings (
  key        text primary key check (key in ('germination_report_days', 'delivery_unconfirmed_days', 'request_waiting_days', 'survival_check_days', 'nudge_days')),
  days       integer not null check (days between 1 and 365),
  updated_at timestamptz not null default now()
);
insert into public.reminder_settings (key, days) values
  ('germination_report_days', 21), ('delivery_unconfirmed_days', 5), ('request_waiting_days', 3), ('survival_check_days', 90), ('nudge_days', 3)
on conflict (key) do nothing;
alter table public.reminder_settings enable row level security;
create policy "Staff read reminder settings" on public.reminder_settings for select using (public.current_app_role() in ('admin', 'coordinator'));

create or replace function public.set_notification_route(p_type text, p_role text, p_enabled boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.current_app_role() <> 'admin' then raise exception 'Not authorised'; end if;
  if p_role not in ('coordinator', 'verifier') then raise exception 'That role cannot be changed.'; end if;
  insert into notification_routes (event_type, role, enabled, updated_by, updated_at) values (p_type, p_role, p_enabled, auth.uid(), now())
  on conflict (event_type, role) do update set enabled = excluded.enabled, updated_by = auth.uid(), updated_at = now();
end $$;

create or replace function public.reset_notification_routes() returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.current_app_role() <> 'admin' then raise exception 'Not authorised'; end if;
  delete from notification_routes where true;
end $$;

create or replace function public.set_reminder_days(p_key text, p_days integer) returns void
language plpgsql security definer set search_path = public as $$
begin
  if public.current_app_role() <> 'admin' then raise exception 'Not authorised'; end if;
  update reminder_settings set days = p_days, updated_at = now() where key = p_key;
  if not found then raise exception 'Unknown reminder'; end if;
end $$;

-- The roles that really receive an event: the defaults, minus anything switched off, plus anything switched on.
create or replace function public.effective_roles(p_type text, p_roles text[]) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array(
    select r from unnest(p_roles) r
    where r = 'admin' or not exists (select 1 from notification_routes x where x.event_type = p_type and x.role = r and not x.enabled)
    union
    select x.role from notification_routes x where x.event_type = p_type and x.enabled
  ), p_roles)
$$;

revoke all on function public.set_notification_route(text, text, boolean), public.reset_notification_routes(), public.set_reminder_days(text, integer) from public, anon;
grant execute on function public.set_notification_route(text, text, boolean), public.reset_notification_routes(), public.set_reminder_days(text, integer) to authenticated;
revoke all on function public.effective_roles(text, text[]) from public, anon, authenticated;

-- ── The two senders, now honouring the settings ─────────────────────────────────────────────────
create or replace function _notify(
  p_type text, p_priority text, p_title text, p_body text, p_module text,
  p_record uuid, p_ref text, p_roles text[], p_extra uuid[] default '{}'
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_roles text[] := public.effective_roles(p_type, p_roles);
  v_others boolean;
begin
  select exists (
    select 1 from profiles p
    where p.role::text = any(v_roles) and p.id is distinct from v_actor and coalesce(p.status, 'active') = 'active'
  ) into v_others;

  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
  select distinct on (p.id) p.id, p_type, p_priority, left(p_title, 200), left(coalesce(p_body, ''), 500), p_module, p_record, left(coalesce(p_ref, ''), 100), v_actor
  from profiles p
  where coalesce(p.status, 'active') = 'active'
    and (
      (p.role::text = any(v_roles) and (not v_others or p.id is distinct from v_actor))
      or (p.id = any(p_extra) and p.id is distinct from v_actor)
    )
    and not (p_type like '%.created' and exists (
      select 1 from notifications n
      where n.user_id = p.id and n.type = p_type and n.record_id = p_record and n.created_at > now() - interval '1 minute'));
end $$;

create or replace function create_role_notifications(
  p_type text, p_priority text, p_title text, p_body text, p_module text,
  p_record_id uuid, p_record_ref text, p_actor_id uuid, p_roles text[]
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_actor uuid := auth.uid();
  v_roles text[] := public.effective_roles(p_type, p_roles);
  v_others boolean;
begin
  if v_actor is null or not exists (select 1 from profiles where id = v_actor and role::text <> 'pending' and coalesce(status, 'active') = 'active') then
    raise exception 'Not authorised';
  end if;
  if p_priority not in ('action', 'info') then raise exception 'Bad priority'; end if;

  select exists (
    select 1 from profiles p
    where p.role::text = any(v_roles) and p.id <> v_actor and coalesce(p.status, 'active') = 'active'
  ) into v_others;

  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
  select p.id, left(p_type, 100), p_priority, left(p_title, 200), left(coalesce(p_body, ''), 500), left(p_module, 60), p_record_id, left(coalesce(p_record_ref, ''), 100), v_actor
  from profiles p
  where p.role::text = any(v_roles)
    and coalesce(p.status, 'active') = 'active'
    and (not v_others or p.id <> v_actor)
    and not (p_type like '%.created' and exists (
      select 1 from notifications n
      where n.user_id = p.id and n.type = p_type and n.record_id = p_record_id and n.created_at > now() - interval '1 minute'));
end $$;
