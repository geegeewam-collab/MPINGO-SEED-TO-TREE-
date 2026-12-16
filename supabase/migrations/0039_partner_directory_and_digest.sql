-- 0039: A staff view of partner accounts, and a switch for the daily email summary. Requires 0034 and 0036.

alter table profiles add column if not exists email_digest boolean not null default true;

-- Partners at a glance: who they are, what is open, and whether they have written to us. Admin and coordinators only.
create or replace function public.partner_directory()
returns table (id uuid, full_name text, organisation_name text, account_type text, email text, phone text, joined_at timestamptz,
               requests integer, open_requests integer, awaiting_confirmation integer, last_message_at timestamptz, unread integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.current_app_role(), '') not in ('admin', 'coordinator') then raise exception 'Not authorised'; end if;
  return query
  select p.id, p.full_name, p.organisation_name, p.account_type, p.email, p.phone, p.created_at,
    (select count(*)::integer from seed_requests r where r.requester_id = p.id),
    (select count(*)::integer from seed_requests r where r.requester_id = p.id and r.status in ('submitted', 'under_review', 'approved')),
    (select count(*)::integer from distribution_deliveries x join distributions d on d.id = x.distribution_id where d.recipient_id = p.id and x.status = 'dispatched'),
    t.last_message_at,
    coalesce((select count(*)::integer from messages m where m.thread_id = t.id and m.sender_id = p.id
      and m.created_at > coalesce((select r2.last_read_at from thread_reads r2 where r2.thread_id = t.id and r2.user_id = auth.uid()), '-infinity'::timestamptz)), 0)
  from profiles p
  left join threads t on t.kind = 'portal' and t.partner_id = p.id
  where p.role::text = 'partner'
  order by coalesce(t.last_message_at, p.created_at) desc;
end $$;

-- Each person decides whether they get the daily summary email.
create or replace function public.set_email_digest(p_on boolean) returns void
language sql security definer set search_path = public as $$
  update profiles set email_digest = p_on where id = auth.uid()
$$;

revoke all on function public.partner_directory(), public.set_email_digest(boolean) from public, anon;
grant execute on function public.partner_directory(), public.set_email_digest(boolean) to authenticated;
