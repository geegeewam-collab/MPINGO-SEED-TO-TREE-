-- 0030: notifications when you are the only person who could receive them.
-- The person who acts is normally left out of the notice. If nobody else holds a matching role
-- (for example one admin testing alone), they get it anyway, so nothing silently disappears.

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
  v_others boolean;
begin
  select exists (
    select 1 from profiles p
    where p.role::text = any(p_roles) and p.id <> coalesce(p_actor_id, v_nil) and coalesce(p.status, 'active') = 'active'
  ) into v_others;

  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
  select p.id, p_type, p_priority, p_title, p_body, p_module, p_record_id, p_record_ref, p_actor_id
  from profiles p
  where p.role::text = any(p_roles)
    and coalesce(p.status, 'active') = 'active'
    and (not v_others or p.id <> coalesce(p_actor_id, v_nil));
end;
$$;

grant execute on function create_role_notifications to authenticated;
