-- 0038: Daily reminders. Requires 0033 and 0037.
-- run_reminders() looks for things that have waited too long and tells the right person, once per few days,
-- never twice for the same thing in the same window. It runs every morning (08:00 Nairobi) when the pg_cron extension
-- is available, and an administrator can also run it from the settings page.
--   overdue assignments            -> the assignee (and whoever assigned it)
--   dispatched, unconfirmed seed   -> the recipient, and admin and coordinators
--   germination report not filed   -> the nursery's operator
--   planting with no survival check-> admin, coordinators and verifiers
--   requests nobody has picked up  -> admin and coordinators
--   any "needs you" notice left alone -> a single nudge to the same person

create or replace function public.run_reminders() returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_total integer := 0; v_n integer;
  d_germ integer; d_deliv integer; d_req integer; d_surv integer; d_nudge integer;
begin
  select coalesce(max(days) filter (where key = 'germination_report_days'), 21), coalesce(max(days) filter (where key = 'delivery_unconfirmed_days'), 5),
         coalesce(max(days) filter (where key = 'request_waiting_days'), 3), coalesce(max(days) filter (where key = 'survival_check_days'), 90),
         coalesce(max(days) filter (where key = 'nudge_days'), 3)
    into d_germ, d_deliv, d_req, d_surv, d_nudge from reminder_settings;

  -- 1. Overdue assignments
  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref)
  select a.assignee_id, 'reminder.assignment', 'action', 'Overdue: ' || coalesce(nullif(a.record_ref, ''), 'an assignment'),
         left(a.instruction, 300) || ' (was due ' || to_char(a.due_on, 'DD Mon YYYY') || ')', a.module, a.record_id, a.record_ref
  from assignments a join profiles p on p.id = a.assignee_id and coalesce(p.status, 'active') = 'active'
  where a.status = 'open' and a.due_on < current_date
    and not exists (select 1 from notifications n where n.user_id = a.assignee_id and n.type = 'reminder.assignment' and n.record_id = a.record_id and n.created_at > now() - interval '3 days');
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref)
  select a.assigned_by, 'reminder.assignment.assigner', 'info', 'Overdue: ' || coalesce(nullif(a.record_ref, ''), 'an assignment you gave'),
         'Not done yet. ' || left(a.instruction, 250), a.module, a.record_id, a.record_ref
  from assignments a join profiles p on p.id = a.assigned_by and coalesce(p.status, 'active') = 'active'
  where a.status = 'open' and a.due_on < current_date and a.assigned_by is distinct from a.assignee_id
    and not exists (select 1 from notifications n where n.user_id = a.assigned_by and n.type = 'reminder.assignment.assigner' and n.record_id = a.record_id and n.created_at > now() - interval '3 days');
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- 2. Seed or seedlings sent but never confirmed received
  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref)
  select distinct on (u.id, d.id) u.id, 'reminder.delivery', 'action', 'Delivery not confirmed yet: ' || d.reference,
         'Sent ' || to_char(x.dispatched_at, 'DD Mon YYYY') || '. Please confirm how many arrived.',
         case when u.role::text = 'partner' then 'portal' else 'distributions' end, d.id, d.reference
  from distribution_deliveries x
  join distributions d on d.id = x.distribution_id
  join profiles u on coalesce(u.status, 'active') = 'active' and (u.id = d.recipient_id or u.role::text in ('admin', 'coordinator'))
  where x.status = 'dispatched' and x.dispatched_at < now() - make_interval(days => d_deliv)
    and not exists (select 1 from notifications n where n.user_id = u.id and n.type = 'reminder.delivery' and n.record_id = d.id and n.created_at > now() - interval '3 days');
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- 3. Germination count not recorded
  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref)
  select distinct on (u.id, b.id) u.id, 'reminder.germination', 'action', 'Record germination: ' || b.reference,
         'Sown ' || to_char(b.sown_on, 'DD Mon YYYY') || '. Count what has come up and record it.', 'batches', b.id, b.reference
  from nursery_batches b
  left join nurseries nu on nu.id = b.nursery_id
  join profiles u on coalesce(u.status, 'active') = 'active' and (u.id = coalesce(nu.responsible_operator, b.responsible_operator) or (coalesce(nu.responsible_operator, b.responsible_operator) is null and u.role::text in ('admin', 'coordinator')))
  where b.status = 'sowing' and b.sown_on is not null and b.sown_on < current_date - d_germ
    and not exists (select 1 from notifications n where n.user_id = u.id and n.type = 'reminder.germination' and n.record_id = b.id and n.created_at > now() - interval '3 days');
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- 4. Planted trees nobody has checked
  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref)
  select u.id, 'reminder.survival', 'action', 'Survival check due: ' || e.reference,
         'Planted ' || to_char(e.planting_date, 'DD Mon YYYY') || ' and not checked since.', 'events', e.id, e.reference
  from planting_events e
  join profiles u on coalesce(u.status, 'active') = 'active' and u.role::text in ('admin', 'coordinator', 'verifier')
  where e.planting_date < current_date - d_surv and e.planting_date > current_date - 730
    and not exists (select 1 from survival_checks c where c.planting_event_id = e.id)
    and not exists (select 1 from notifications n where n.user_id = u.id and n.type = 'reminder.survival' and n.record_id = e.id and n.created_at > now() - interval '7 days');
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- 5. Requests nobody has picked up
  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref)
  select u.id, 'reminder.request', 'action', 'Request waiting: ' || r.reference,
         'Received ' || to_char(r.created_at, 'DD Mon YYYY') || ' and not reviewed yet.', 'requests', r.id, r.reference
  from seed_requests r
  join profiles u on coalesce(u.status, 'active') = 'active' and u.role::text in ('admin', 'coordinator')
  where r.status = 'submitted' and r.created_at < now() - make_interval(days => d_req)
    and not exists (select 1 from notifications n where n.user_id = u.id and n.type = 'reminder.request' and n.record_id = r.id and n.created_at > now() - interval '3 days');
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  -- 6. Anything else that needs someone and has been left alone: one nudge, once
  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref)
  select n.user_id, 'reminder.nudge', 'action', 'Still waiting: ' || n.title, n.body, n.module, n.record_id, n.record_ref
  from notifications n join profiles p on p.id = n.user_id and coalesce(p.status, 'active') = 'active'
  where n.priority = 'action' and n.actioned_at is null and n.created_at < now() - make_interval(days => d_nudge)
    and n.created_at > now() - interval '60 days' and n.type not like 'reminder.%'
    and not exists (select 1 from notifications z where z.user_id = n.user_id and z.type = 'reminder.nudge' and z.module = n.module and z.record_id is not distinct from n.record_id and z.created_at > n.created_at);
  get diagnostics v_n = row_count; v_total := v_total + v_n;

  return v_total;
end $$;
revoke all on function public.run_reminders() from public, anon, authenticated;

-- The button on the settings page.
create or replace function public.run_reminders_now() returns integer
language plpgsql security definer set search_path = public as $$
begin
  if public.current_app_role() <> 'admin' then raise exception 'Not authorised'; end if;
  return public.run_reminders();
end $$;
revoke all on function public.run_reminders_now() from public, anon;
grant execute on function public.run_reminders_now() to authenticated;

-- Every morning at 05:00 UTC (08:00 in Nairobi). If pg_cron is not switched on in this project, this only prints a notice.
do $$
begin
  create extension if not exists pg_cron;
  begin perform cron.unschedule('mpingo-reminders'); exception when others then null; end;
  perform cron.schedule('mpingo-reminders', '0 5 * * *', 'select public.run_reminders()');
exception when others then
  raise notice 'pg_cron is not available (%). Reminders will only run when an administrator presses "Run reminders now".', sqlerrm;
end $$;
