-- 0029: In-app notification system
-- Every meaningful action produces a notification routed to the right people.

-- ─── Table ───────────────────────────────────────────────────────────
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  type        text not null,                       -- e.g. 'transition:allocations:confirmed'
  priority    text not null default 'info'          -- 'action' | 'info'
                   check (priority in ('action','info')),
  title       text not null,
  body        text not null default '',
  module      text not null,                       -- slug from modules.ts
  record_id   uuid,                                -- the record this is about
  record_ref  text not null default '',             -- human-readable reference (e.g. AL-0003)
  actor_id    uuid references public.profiles(id) on delete set null,  -- who triggered it
  read_at     timestamptz,
  actioned_at timestamptz,                         -- set when the action is completed
  created_at  timestamptz not null default now()
);

-- Indexes for the inbox query and badge count
create index idx_notifications_user_unread on notifications(user_id, created_at desc) where read_at is null;
create index idx_notifications_user_created on notifications(user_id, created_at desc);
create index idx_notifications_record on notifications(record_id) where record_id is not null;

-- ─── RLS ─────────────────────────────────────────────────────────────
alter table notifications enable row level security;

-- Users see only their own notifications
create policy "Users read own notifications"
  on notifications for select
  using (auth.uid() = user_id);

-- Users can mark their own as read / actioned
create policy "Users update own notifications"
  on notifications for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Only service role (server actions) can insert
-- No insert policy for authenticated = server actions use service role or SECURITY DEFINER

-- ─── Helper: insert notifications for all users with a given role ───
create or replace function create_role_notifications(
  p_type        text,
  p_priority    text,
  p_title       text,
  p_body        text,
  p_module      text,
  p_record_id   uuid,
  p_record_ref  text,
  p_actor_id    uuid,
  p_roles       text[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
  select p.id, p_type, p_priority, p_title, p_body, p_module, p_record_id, p_record_ref, p_actor_id
  from profiles p
  where p.role::text = any(p_roles)
    and p.id != coalesce(p_actor_id, '00000000-0000-0000-0000-000000000000'::uuid);
    -- Don't notify the person who performed the action
end;
$$;

-- Grant execute to authenticated so server actions can call it
grant execute on function create_role_notifications to authenticated;

-- ─── Helper: mark notifications as actioned when a record transitions ─
create or replace function mark_notifications_actioned(
  p_record_id uuid,
  p_module    text
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update notifications
  set actioned_at = now()
  where record_id = p_record_id
    and module = p_module
    and priority = 'action'
    and actioned_at is null;
end;
$$;

grant execute on function mark_notifications_actioned to authenticated;

-- ─── Helper: insert notifications for specific users (e.g. one nursery's operator) ───
create or replace function create_user_notifications(
  p_type        text,
  p_priority    text,
  p_title       text,
  p_body        text,
  p_module      text,
  p_record_id   uuid,
  p_record_ref  text,
  p_actor_id    uuid,
  p_user_ids    uuid[]
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
  select p.id, p_type, p_priority, p_title, p_body, p_module, p_record_id, p_record_ref, p_actor_id
  from profiles p
  where p.id = any(p_user_ids)
    and p.id != coalesce(p_actor_id, '00000000-0000-0000-0000-000000000000'::uuid);
end;
$$;

grant execute on function create_user_notifications to authenticated;

-- ─── Separation of duties: is there anyone else who could make this decision? ───
-- Used so a sole admin is never locked out of approving their own record.
create or replace function has_other_approver(p_roles text[])
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from profiles
    where role::text = any(p_roles) and id != auth.uid() and coalesce(status, 'active') = 'active'
  );
$$;

grant execute on function has_other_approver to authenticated;
