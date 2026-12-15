-- 0034: Conversations. Three kinds, one table of messages:
--   record  a comment thread attached to any record (staff who can see the record can read and write it)
--   dm      a private conversation between two staff members
--   portal  one shared conversation between an outside partner and the MRI team (admin and coordinator answer it)
-- Read receipts: thread_reads remembers when each person last opened a thread.
-- Everything is protected by row-level security that runs as the signed-in person, so nobody sees a thread
-- they could not see the record or the conversation for. Requires 0029.

-- ── Which records can this person see? Runs as the caller, so each record's own security rules apply. ──
create or replace function public.can_see_record(p_module text, p_id uuid) returns boolean
language plpgsql stable security invoker set search_path = public as $$
declare v_table text; v_found boolean;
begin
  if coalesce(public.current_app_role(), 'pending') not in ('admin', 'coordinator', 'verifier', 'nursery_operator') then return false; end if;
  v_table := case p_module
    when 'mother-trees' then 'mother_trees' when 'seed-collections' then 'seed_collections' when 'seed-lots' then 'seed_lots'
    when 'allocations' then 'seed_lot_allocations' when 'nurseries' then 'nurseries' when 'batches' then 'nursery_batches'
    when 'distributions' then 'distributions' when 'sites' then 'planting_sites' when 'events' then 'planting_events'
    when 'survival' then 'survival_checks' when 'requests' then 'seed_requests' when 'members' then 'member_applications'
    when 'groves' then 'groves' when 'resources' then 'resources' when 'stakeholders' then 'stakeholders'
    else null end;
  if v_table is null then return false; end if;
  execute format('select exists (select 1 from public.%I where id = $1)', v_table) into v_found using p_id;
  return coalesce(v_found, false);
end $$;

-- Is this person an active member of staff who can be messaged?
create or replace function public.is_staff_person(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = p_id and role::text in ('admin', 'coordinator', 'verifier', 'nursery_operator') and coalesce(status, 'active') = 'active')
$$;

-- Is this an outside partner? (A definer function, because coordinators cannot read other people's profiles directly.)
create or replace function public.is_partner_person(p_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = p_id and role::text = 'partner' and coalesce(status, 'active') = 'active')
$$;

-- ── Tables ──────────────────────────────────────────────────────────────────────────────────────
create table public.threads (
  id              uuid primary key default gen_random_uuid(),
  kind            text not null check (kind in ('record', 'dm', 'portal')),
  module          text,
  record_id       uuid,
  record_ref      text not null default '',
  user_a          uuid references public.profiles(id) on delete cascade,   -- dm: the smaller id
  user_b          uuid references public.profiles(id) on delete cascade,   -- dm: the larger id
  partner_id      uuid references public.profiles(id) on delete cascade,   -- portal: the outside partner
  created_at      timestamptz not null default now(),
  last_message_at timestamptz,
  constraint thread_shape check (
    (kind = 'record' and module is not null and record_id is not null and user_a is null and user_b is null and partner_id is null) or
    (kind = 'dm' and user_a is not null and user_b is not null and user_a < user_b and module is null and partner_id is null) or
    (kind = 'portal' and partner_id is not null and module is null and user_a is null and user_b is null)
  )
);
create unique index uq_thread_record on threads(module, record_id) where kind = 'record';
create unique index uq_thread_dm on threads(user_a, user_b) where kind = 'dm';
create unique index uq_thread_portal on threads(partner_id) where kind = 'portal';
create index idx_threads_recent on threads(last_message_at desc nulls last);

create table public.messages (
  id         uuid primary key default gen_random_uuid(),
  thread_id  uuid not null references public.threads(id) on delete cascade,
  sender_id  uuid references public.profiles(id) on delete set null,
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index idx_messages_thread on messages(thread_id, created_at);

create table public.thread_reads (
  thread_id    uuid not null references public.threads(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);

alter table threads enable row level security;
alter table messages enable row level security;
alter table thread_reads enable row level security;

-- ── Who can see and start a thread ──────────────────────────────────────────────────────────────
create policy "See threads you belong to" on threads for select using (
  (kind = 'record' and public.can_see_record(module, record_id))
  or (kind = 'dm' and auth.uid() in (user_a, user_b))
  or (kind = 'portal' and (partner_id = auth.uid() or public.current_app_role() in ('admin', 'coordinator')))
);
create policy "Start threads you belong to" on threads for insert with check (
  (kind = 'record' and public.can_see_record(module, record_id))
  or (kind = 'dm' and auth.uid() in (user_a, user_b) and public.is_staff_person(user_a) and public.is_staff_person(user_b))
  or (kind = 'portal' and (
        (partner_id = auth.uid() and public.current_app_role() = 'partner')
        or (public.current_app_role() in ('admin', 'coordinator') and public.is_partner_person(partner_id))))
);

-- ── Messages: readable wherever the thread is; you may only write as yourself, in a thread you can see ──
create policy "Read messages in your threads" on messages for select using (exists (select 1 from threads t where t.id = thread_id));
create policy "Write messages in your threads" on messages for insert with check (
  sender_id = auth.uid()
  and coalesce(public.current_app_role(), 'pending') <> 'pending'
  and exists (select 1 from threads t where t.id = thread_id)
);
-- Messages are never edited or deleted from the app, so there are no update or delete policies.

-- ── Read receipts ────────────────────────────────────────────────────────────────────────────────
create policy "See who has read your threads" on thread_reads for select using (exists (select 1 from threads t where t.id = thread_id));
create policy "Record that you read a thread" on thread_reads for insert with check (user_id = auth.uid() and exists (select 1 from threads t where t.id = thread_id));
create policy "Update your own read mark" on thread_reads for update using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Sending a message moves the thread to the top, and counts as having read it.
create or replace function public.after_message() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update threads set last_message_at = new.created_at where id = new.thread_id;
  if new.sender_id is not null then
    insert into thread_reads (thread_id, user_id, last_read_at) values (new.thread_id, new.sender_id, new.created_at)
    on conflict (thread_id, user_id) do update set last_read_at = greatest(thread_reads.last_read_at, excluded.last_read_at);
  end if;
  return new;
end $$;
revoke all on function public.after_message() from public, anon, authenticated;
create trigger after_message after insert on messages for each row execute function public.after_message();

-- ── Opening a thread marks it read ───────────────────────────────────────────────────────────────
create or replace function public.mark_thread_read(p_thread uuid) returns void
language sql security invoker set search_path = public as $$
  insert into thread_reads (thread_id, user_id, last_read_at) values (p_thread, auth.uid(), now())
  on conflict (thread_id, user_id) do update set last_read_at = now();
$$;

-- ── The inbox: conversations you are part of, newest first, with how many messages you have not read ──
-- Record threads appear here only once you have written in them, so the inbox is not every record's chatter.
create or replace function public.inbox_threads()
returns table (id uuid, kind text, module text, record_id uuid, record_ref text, partner_id uuid, user_a uuid, user_b uuid,
               last_message_at timestamptz, last_body text, last_sender uuid, unread integer)
language sql stable security invoker set search_path = public as $$
  select t.id, t.kind, t.module, t.record_id, t.record_ref, t.partner_id, t.user_a, t.user_b, t.last_message_at,
    (select m.body from messages m where m.thread_id = t.id order by m.created_at desc limit 1),
    (select m.sender_id from messages m where m.thread_id = t.id order by m.created_at desc limit 1),
    (select count(*)::integer from messages m where m.thread_id = t.id and m.sender_id is distinct from auth.uid()
       and m.created_at > coalesce((select r.last_read_at from thread_reads r where r.thread_id = t.id and r.user_id = auth.uid()), '-infinity'::timestamptz))
  from threads t
  where t.last_message_at is not null
    and (t.kind in ('dm', 'portal') or exists (select 1 from messages m where m.thread_id = t.id and m.sender_id = auth.uid()))
  order by t.last_message_at desc
  limit 100
$$;

create or replace function public.unread_message_count() returns integer
language sql stable security invoker set search_path = public as $$
  select coalesce(sum(unread), 0)::integer from public.inbox_threads()
$$;

-- People a staff member can message.
create or replace function public.message_people() returns table (id uuid, full_name text, role text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_staff_person(auth.uid()) then raise exception 'Not authorised'; end if;
  return query select p.id, coalesce(nullif(p.full_name, ''), p.email), p.role::text from profiles p
    where p.role::text in ('admin', 'coordinator', 'verifier', 'nursery_operator') and coalesce(p.status, 'active') = 'active' and p.id <> auth.uid()
    order by 2;
end $$;

revoke all on function public.can_see_record(text, uuid), public.is_staff_person(uuid), public.is_partner_person(uuid), public.mark_thread_read(uuid),
  public.inbox_threads(), public.unread_message_count(), public.message_people() from public, anon;
grant execute on function public.can_see_record(text, uuid), public.is_staff_person(uuid), public.is_partner_person(uuid), public.mark_thread_read(uuid),
  public.inbox_threads(), public.unread_message_count(), public.message_people() to authenticated;
