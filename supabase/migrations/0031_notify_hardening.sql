-- 0031: notification hardening.
-- 1. Only signed-in, active, role-holding people can create notifications, and always as themselves.
-- 2. Nurseries and resources record who created them, so the "someone else approves" rule can apply.

alter table nurseries add column if not exists created_by uuid references profiles(id) default auth.uid();
alter table resources add column if not exists created_by uuid references profiles(id) default auth.uid();

create or replace function create_role_notifications(
  p_type text, p_priority text, p_title text, p_body text, p_module text,
  p_record_id uuid, p_record_ref text, p_actor_id uuid, p_roles text[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nil constant uuid := '00000000-0000-0000-0000-000000000000';
  v_actor uuid := auth.uid();   -- always the caller; the p_actor_id argument is ignored so nobody can send "as" someone else
  v_others boolean;
begin
  if v_actor is null or not exists (select 1 from profiles where id = v_actor and role::text <> 'pending' and coalesce(status, 'active') = 'active') then
    raise exception 'Not authorised';
  end if;
  if p_priority not in ('action', 'info') then raise exception 'Bad priority'; end if;

  select exists (
    select 1 from profiles p
    where p.role::text = any(p_roles) and p.id <> v_actor and coalesce(p.status, 'active') = 'active'
  ) into v_others;

  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
  select p.id, left(p_type, 100), p_priority, left(p_title, 200), left(coalesce(p_body, ''), 500), left(p_module, 60), p_record_id, left(coalesce(p_record_ref, ''), 100), v_actor
  from profiles p
  where p.role::text = any(p_roles)
    and coalesce(p.status, 'active') = 'active'
    and (not v_others or p.id <> v_actor);
end;
$$;

create or replace function create_user_notifications(
  p_type text, p_priority text, p_title text, p_body text, p_module text,
  p_record_id uuid, p_record_ref text, p_actor_id uuid, p_user_ids uuid[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null or not exists (select 1 from profiles where id = v_actor and role::text <> 'pending' and coalesce(status, 'active') = 'active') then
    raise exception 'Not authorised';
  end if;
  if p_priority not in ('action', 'info') then raise exception 'Bad priority'; end if;

  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
  select p.id, left(p_type, 100), p_priority, left(p_title, 200), left(coalesce(p_body, ''), 500), left(p_module, 60), p_record_id, left(coalesce(p_record_ref, ''), 100), v_actor
  from profiles p
  where p.id = any(p_user_ids) and p.id <> v_actor and coalesce(p.status, 'active') = 'active';
end;
$$;

create or replace function mark_notifications_actioned(p_record_id uuid, p_module text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not exists (select 1 from profiles where id = auth.uid() and role::text <> 'pending' and coalesce(status, 'active') = 'active') then
    raise exception 'Not authorised';
  end if;
  update notifications set actioned_at = now()
  where record_id = p_record_id and module = p_module and priority = 'action' and actioned_at is null;
end;
$$;

grant execute on function create_role_notifications to authenticated;
grant execute on function create_user_notifications to authenticated;
grant execute on function mark_notifications_actioned to authenticated;
revoke execute on function create_role_notifications from anon, public;
revoke execute on function create_user_notifications from anon, public;
revoke execute on function mark_notifications_actioned from anon, public;
