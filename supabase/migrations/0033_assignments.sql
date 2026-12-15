-- 0033: Assignments. A coordinator or admin hands a record to a named person, with a due date, and optionally
-- "until the record reaches status X". The assignee is notified, and the assignment closes itself when the record
-- reaches the target status. Requires 0029.

create table public.assignments (
  id            uuid primary key default gen_random_uuid(),
  module        text not null,                                   -- slug from modules.ts, e.g. 'distributions'
  record_id     uuid not null,
  record_ref    text not null default '',
  instruction   text not null check (char_length(instruction) between 3 and 500),
  assignee_id   uuid not null references public.profiles(id) on delete cascade,
  assigned_by   uuid references public.profiles(id) on delete set null,
  due_on        date,
  target_status text,                                            -- closes automatically when the record reaches this
  status        text not null default 'open' check (status in ('open', 'done', 'cancelled')),
  completed_at  timestamptz,
  created_at    timestamptz not null default now()
);
create index idx_assignments_assignee on assignments(assignee_id, status, due_on);
create index idx_assignments_record on assignments(module, record_id) where status = 'open';

alter table assignments enable row level security;

-- Read only. Every change goes through the functions below, which check who is allowed.
create policy "See assignments you are part of"
  on assignments for select
  using (assignee_id = auth.uid() or assigned_by = auth.uid() or public.current_app_role() in ('admin', 'coordinator'));

-- ── Who can be given work ────────────────────────────────────────────────────────────────────────
create or replace function assignable_people()
returns table (id uuid, full_name text, email text, role text)
language plpgsql security definer set search_path = public stable as $$
begin
  if coalesce(public.current_app_role(), '') not in ('admin', 'coordinator') then raise exception 'Not authorised'; end if;
  return query
    select p.id, p.full_name, p.email, p.role::text from profiles p
    where p.role::text <> 'pending' and coalesce(p.status, 'active') = 'active'
    order by p.full_name nulls last, p.email;
end $$;

-- ── Create ───────────────────────────────────────────────────────────────────────────────────────
create or replace function assign_record(
  p_module text, p_record_id uuid, p_record_ref text, p_instruction text,
  p_assignee uuid, p_due date default null, p_target_status text default null
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_me uuid := auth.uid();
begin
  if coalesce(public.current_app_role(), '') not in ('admin', 'coordinator') then raise exception 'Only an administrator or coordinator can assign work.'; end if;
  if not exists (select 1 from profiles where id = p_assignee and role::text <> 'pending' and coalesce(status, 'active') = 'active') then
    raise exception 'That person cannot be given work right now.';
  end if;
  if char_length(btrim(coalesce(p_instruction, ''))) < 3 then raise exception 'Say what needs doing.'; end if;
  if p_due is not null and p_due < current_date then raise exception 'The due date is in the past.'; end if;

  insert into assignments (module, record_id, record_ref, instruction, assignee_id, assigned_by, due_on, target_status)
  values (p_module, p_record_id, left(coalesce(p_record_ref, ''), 100), btrim(p_instruction), p_assignee, v_me, p_due, nullif(btrim(coalesce(p_target_status, '')), ''))
  returning id into v_id;

  if p_assignee <> v_me then
    insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
    values (p_assignee, 'assignment.created', 'action',
            'Assigned to you' || case when p_record_ref <> '' then ': ' || left(p_record_ref, 100) else '' end,
            left(btrim(p_instruction) || case when p_due is not null then ' Due ' || to_char(p_due, 'DD Mon YYYY') || '.' else '' end, 500),
            p_module, p_record_id, left(coalesce(p_record_ref, ''), 100), v_me);
  end if;
  return v_id;
end $$;

-- ── Finish or withdraw ───────────────────────────────────────────────────────────────────────────
create or replace function complete_assignment(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a assignments; v_me uuid := auth.uid();
begin
  select * into a from assignments where id = p_id for update;
  if not found then raise exception 'Assignment not found'; end if;
  if v_me is distinct from a.assignee_id and v_me is distinct from a.assigned_by and coalesce(public.current_app_role(), '') <> 'admin' then raise exception 'Not authorised'; end if;
  if a.status <> 'open' then return; end if;
  update assignments set status = 'done', completed_at = now() where id = p_id;
  update notifications set actioned_at = now()
    where user_id = a.assignee_id and type = 'assignment.created' and record_id = a.record_id and module = a.module and actioned_at is null;
  if a.assigned_by is not null and a.assigned_by is distinct from v_me then
    insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
    values (a.assigned_by, 'assignment.done', 'info', 'Done' || case when a.record_ref <> '' then ': ' || a.record_ref else '' end, left(a.instruction, 500), a.module, a.record_id, a.record_ref, v_me);
  end if;
end $$;

create or replace function cancel_assignment(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare a assignments;
begin
  select * into a from assignments where id = p_id for update;
  if not found then raise exception 'Assignment not found'; end if;
  if auth.uid() is distinct from a.assigned_by and coalesce(public.current_app_role(), '') <> 'admin' then raise exception 'Only the person who assigned it, or an administrator, can withdraw it.'; end if;
  if a.status <> 'open' then return; end if;
  update assignments set status = 'cancelled', completed_at = now() where id = p_id;
  update notifications set actioned_at = now()
    where user_id = a.assignee_id and type = 'assignment.created' and record_id = a.record_id and module = a.module and actioned_at is null;
end $$;

-- ── Auto-close: called when a record changes status ──────────────────────────────────────────────
create or replace function close_assignments_for(p_module text, p_record_id uuid, p_status text) returns integer
language plpgsql security definer set search_path = public as $$
declare a assignments; n integer := 0;
begin
  if auth.uid() is null or coalesce(public.current_app_role(), 'pending') = 'pending' then raise exception 'Not authorised'; end if;
  for a in select * from assignments where module = p_module and record_id = p_record_id and status = 'open' and target_status = p_status for update loop
    update assignments set status = 'done', completed_at = now() where id = a.id;
    update notifications set actioned_at = now()
      where user_id = a.assignee_id and type = 'assignment.created' and record_id = a.record_id and module = a.module and actioned_at is null;
    if a.assigned_by is not null then
      insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
      values (a.assigned_by, 'assignment.done', 'info', 'Done' || case when a.record_ref <> '' then ': ' || a.record_ref else '' end,
              left(a.instruction || ' The record is now ' || replace(p_status, '_', ' ') || '.', 500), a.module, a.record_id, a.record_ref, auth.uid());
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function assignable_people(), assign_record(text, uuid, text, text, uuid, date, text), complete_assignment(uuid), cancel_assignment(uuid), close_assignments_for(text, uuid, text) from public, anon;
grant execute on function assignable_people(), assign_record(text, uuid, text, text, uuid, date, text), complete_assignment(uuid), cancel_assignment(uuid), close_assignments_for(text, uuid, text) to authenticated;

-- ── Names only, so an assignee can see who gave them the work even when profiles are otherwise private ──
create or replace function person_names(p_ids uuid[])
returns table (id uuid, name text)
language sql security definer set search_path = public stable as $$
  select p.id, coalesce(nullif(p.full_name, ''), p.email) from profiles p
  where p.id = any(p_ids) and coalesce(public.current_app_role(), 'pending') <> 'pending';
$$;
revoke all on function person_names(uuid[]) from public, anon;
grant execute on function person_names(uuid[]) to authenticated;
