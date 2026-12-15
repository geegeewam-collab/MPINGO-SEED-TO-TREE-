-- 0032: notifications that must not depend on the app code path.
-- Some events never pass through the app's server actions: a recipient confirming a delivery from a public link,
-- a seed request or membership application from the public forms, survival checks synced from a phone that was
-- offline, and distributions created by approving a request. Database triggers catch all of them.
-- Requires 0029 and 0031.

-- ── Internal sender. Not callable from the API: only the trigger functions below use it. ──────────────
create or replace function _notify(
  p_type text, p_priority text, p_title text, p_body text, p_module text,
  p_record uuid, p_ref text, p_roles text[], p_extra uuid[] default '{}'
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();   -- null for a public, signed-out visitor
  v_others boolean;
begin
  select exists (
    select 1 from profiles p
    where p.role::text = any(p_roles) and p.id is distinct from v_actor and coalesce(p.status, 'active') = 'active'
  ) into v_others;

  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
  select distinct on (p.id) p.id, p_type, p_priority, left(p_title, 200), left(coalesce(p_body, ''), 500), p_module, p_record, left(coalesce(p_ref, ''), 100), v_actor
  from profiles p
  where coalesce(p.status, 'active') = 'active'
    and (
      (p.role::text = any(p_roles) and (not v_others or p.id is distinct from v_actor))
      or (p.id = any(p_extra) and p.id is distinct from v_actor)
    )
    and not (p_type like '%.created' and exists (
      select 1 from notifications n
      where n.user_id = p.id and n.type = p_type and n.record_id = p_record and n.created_at > now() - interval '1 minute'));
end;
$$;
revoke all on function _notify(text, text, text, text, text, uuid, text, text[], uuid[]) from public, anon, authenticated;

-- ── The app's own senders now skip a duplicate "created" notice, so trigger and app can both fire safely. ──
create or replace function create_role_notifications(
  p_type text, p_priority text, p_title text, p_body text, p_module text,
  p_record_id uuid, p_record_ref text, p_actor_id uuid, p_roles text[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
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
    and (not v_others or p.id <> v_actor)
    and not (p_type like '%.created' and exists (
      select 1 from notifications n
      where n.user_id = p.id and n.type = p_type and n.record_id = p_record_id and n.created_at > now() - interval '1 minute'));
end;
$$;
grant execute on function create_role_notifications to authenticated;

-- ── Triggers ─────────────────────────────────────────────────────────────────────────────────────────
-- A new distribution in draft (made by staff, or by approving a seed request) needs approving.
create or replace function trg_notify_distribution_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if NEW.status = 'draft' then
    perform _notify('distribution.created', 'action', 'New distribution: ' || coalesce(to_jsonb(NEW)->>'reference', ''),
      'A new distribution has been created and needs approval.', 'distributions', NEW.id, to_jsonb(NEW)->>'reference', array['admin','coordinator']);
  end if;
  return NEW;
end $$;
drop trigger if exists notify_distribution_created on distributions;
create trigger notify_distribution_created after insert on distributions for each row execute function trg_notify_distribution_created();

-- A survival check submitted from anywhere, including a phone that was offline, needs verifying.
create or replace function trg_notify_survival_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform _notify('survival.created', 'action', 'New survival check' || coalesce(': ' || (to_jsonb(NEW)->>'reference'), ''),
    'A survival check was submitted and needs verifying.', 'survival', NEW.id, to_jsonb(NEW)->>'reference', array['admin','coordinator','verifier']);
  return NEW;
end $$;
drop trigger if exists notify_survival_created on survival_checks;
create trigger notify_survival_created after insert on survival_checks for each row execute function trg_notify_survival_created();

-- A planting recorded from anywhere. For information.
create or replace function trg_notify_event_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform _notify('event.created', 'info', 'New planting recorded' || coalesce(': ' || (to_jsonb(NEW)->>'reference'), ''),
    'A planting event was recorded.', 'events', NEW.id, to_jsonb(NEW)->>'reference', array['admin','coordinator']);
  return NEW;
end $$;
drop trigger if exists notify_event_created on planting_events;
create trigger notify_event_created after insert on planting_events for each row execute function trg_notify_event_created();

-- Public forms: membership applications and seed requests wait for a decision.
create or replace function trg_notify_member_submitted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform _notify('member.submitted', 'action', 'New membership application: ' || coalesce(to_jsonb(NEW)->>'full_name', to_jsonb(NEW)->>'reference', ''),
    'Someone applied to join the network and is waiting for a decision.', 'members', NEW.id, coalesce(to_jsonb(NEW)->>'reference', to_jsonb(NEW)->>'full_name'), array['admin','coordinator']);
  return NEW;
end $$;
drop trigger if exists notify_member_submitted on member_applications;
create trigger notify_member_submitted after insert on member_applications for each row execute function trg_notify_member_submitted();

create or replace function trg_notify_request_submitted() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform _notify('request.submitted', 'action', 'New seed request: ' || coalesce(to_jsonb(NEW)->>'reference', to_jsonb(NEW)->>'requester_name', ''),
    'A seed request came in and is waiting for review.', 'requests', NEW.id, coalesce(to_jsonb(NEW)->>'reference', to_jsonb(NEW)->>'requester_name'), array['admin','coordinator']);
  return NEW;
end $$;
drop trigger if exists notify_request_submitted on seed_requests;
create trigger notify_request_submitted after insert on seed_requests for each row execute function trg_notify_request_submitted();

-- A delivery confirmed as received, by the recipient's public link or by staff. Tells staff and the nursery that sent it.
create or replace function trg_notify_delivery_received() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_ref text; v_nursery uuid; v_operator uuid; v_body text;
begin
  select d.reference, d.source_nursery_id into v_ref, v_nursery from distributions d where d.id = NEW.distribution_id;
  select responsible_operator into v_operator from nurseries where id = v_nursery;
  v_body := format('%s of %s seedlings were confirmed received.', coalesce(NEW.quantity_received, 0), NEW.quantity_dispatched)
    || case when coalesce(NEW.quantity_received, 0) <> NEW.quantity_dispatched then ' The amounts differ' || coalesce(': ' || NEW.difference_note, '.') else '' end;
  perform _notify('distribution.received', 'info', coalesce(v_ref, 'Distribution') || ': delivery confirmed received', v_body,
    'distributions', NEW.distribution_id, v_ref, array['admin','coordinator'], case when v_operator is null then '{}' else array[v_operator] end);
  return NEW;
end $$;
drop trigger if exists notify_delivery_received on distribution_deliveries;
create trigger notify_delivery_received after update of status on distribution_deliveries
  for each row when (NEW.status = 'received' and OLD.status is distinct from 'received') execute function trg_notify_delivery_received();
