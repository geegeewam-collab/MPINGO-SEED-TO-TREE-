-- 0036: The partner portal. Requires 0029, 0034 and 0035 (run 0035 first, on its own).
-- A partner sees only their own requests, distributions and verified survival reports. They never get a
-- direct view of any staff table: everything they read comes through the functions below, which return a
-- fixed set of safe columns for the signed-in person only.

alter table profiles add column if not exists account_type text check (account_type in ('organisation', 'individual'));
alter table profiles add column if not exists organisation_name text;
alter table profiles add column if not exists phone text;
alter table seed_requests add column if not exists requester_id uuid references profiles(id) on delete set null;
create index if not exists idx_seed_requests_requester on seed_requests(requester_id) where requester_id is not null;

-- ── Becoming a partner ───────────────────────────────────────────────────────────────────────────
-- Only someone with no role yet can choose this. It also claims earlier requests made with the same, confirmed
-- email address, so history made before they had an account appears in their portal.
create or replace function become_partner(p_type text, p_name text, p_org text, p_phone text) returns void
language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_role text; v_status text; v_email text;
begin
  if v_me is null then raise exception 'Please sign in first.'; end if;
  if p_type not in ('organisation', 'individual') then raise exception 'Choose organisation or individual.'; end if;
  if char_length(btrim(coalesce(p_name, ''))) < 2 then raise exception 'Enter your name.'; end if;
  select role::text, coalesce(status, 'active') into v_role, v_status from profiles where id = v_me;
  if not found then raise exception 'Your account is not ready yet. Please try again in a moment.'; end if;
  if v_role = 'partner' then
    update profiles set full_name = left(btrim(p_name), 120), account_type = p_type,
      organisation_name = case when p_type = 'organisation' then nullif(left(btrim(coalesce(p_org, '')), 150), '') end,
      phone = nullif(left(btrim(coalesce(p_phone, '')), 20), '') where id = v_me;
    return;
  end if;
  if v_role <> 'pending' or v_status <> 'active' then raise exception 'This account cannot be changed into a partner account.'; end if;
  update profiles set role = 'partner', full_name = left(btrim(p_name), 120), account_type = p_type,
    organisation_name = case when p_type = 'organisation' then nullif(left(btrim(coalesce(p_org, '')), 150), '') end,
    phone = nullif(left(btrim(coalesce(p_phone, '')), 20), '') where id = v_me;

  select lower(email) into v_email from auth.users where id = v_me and email_confirmed_at is not null;
  if v_email is not null then
    update seed_requests set requester_id = v_me where requester_id is null and lower(email) = v_email;
    update distributions d set recipient_id = v_me where d.recipient_id is null and d.source_request_id in (select id from seed_requests where requester_id = v_me);
  end if;
end $$;

-- ── Requests made while signed in as a partner belong to that partner. Nobody can name another owner. ──
create or replace function seed_request_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.requester_id := case when auth.uid() is not null and exists (select 1 from profiles where id = auth.uid() and role::text = 'partner') then auth.uid() else null end;
  return new;
end $$;
revoke all on function seed_request_owner() from public, anon, authenticated;
drop trigger if exists seed_request_owner on seed_requests;
create trigger seed_request_owner before insert on seed_requests for each row execute function seed_request_owner();

-- A distribution made from a request goes to whoever made the request.
create or replace function distribution_recipient() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.recipient_id is null and new.source_request_id is not null then
    select requester_id into new.recipient_id from seed_requests where id = new.source_request_id;
  end if;
  return new;
end $$;
revoke all on function distribution_recipient() from public, anon, authenticated;
drop trigger if exists distribution_recipient on distributions;
create trigger distribution_recipient before insert on distributions for each row execute function distribution_recipient();

-- ── What a partner may read ──────────────────────────────────────────────────────────────────────
create or replace function portal_requests()
returns table (id uuid, reference text, status text, request_type text, requested_quantity integer, approved_quantity integer, unit text,
               intended_use text, county text, created_at timestamptz, reviewed_at timestamptz, review_notes text)
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.current_app_role(), '') <> 'partner' then raise exception 'Not authorised'; end if;
  return query select r.id, r.reference, r.status, r.request_type, r.requested_quantity, r.approved_quantity, r.unit, r.intended_use, r.county,
      r.created_at, r.reviewed_at, case when r.status in ('rejected', 'fulfilled') then r.review_notes end
    from seed_requests r where r.requester_id = auth.uid() order by r.created_at desc;
end $$;

create or replace function portal_distributions()
returns table (id uuid, reference text, status text, quantity integer, unit text, request_reference text, created_at timestamptz,
               dispatched integer, received integer, deliveries jsonb)
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.current_app_role(), '') <> 'partner' then raise exception 'Not authorised'; end if;
  return query
    select d.id, d.reference, d.status, d.quantity, d.unit, sr.reference, d.created_at,
      coalesce((select sum(x.quantity_dispatched) from distribution_deliveries x where x.distribution_id = d.id), 0)::integer,
      coalesce((select sum(x.quantity_received) from distribution_deliveries x where x.distribution_id = d.id), 0)::integer,
      coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'no', x.delivery_no, 'sent', x.quantity_dispatched, 'sent_at', x.dispatched_at,
          'received', x.quantity_received, 'received_at', x.received_at, 'status', x.status) order by x.delivery_no)
        from distribution_deliveries x where x.distribution_id = d.id), '[]'::jsonb)
    from distributions d left join seed_requests sr on sr.id = d.source_request_id
    where d.recipient_id = auth.uid() and d.status <> 'draft'
    order by d.created_at desc;
end $$;

-- Verified survival reports for trees that came from this partner's distributions (or that they planted).
-- Only counts: no coordinates and no reviewer notes.
create or replace function portal_survival()
returns table (id uuid, reference text, planting_reference text, species text, planted integer, planting_date date,
               inspection_date date, alive integer, dead integer, unresolved integer, uninspected integer)
language plpgsql stable security definer set search_path = public as $$
begin
  if coalesce(public.current_app_role(), '') <> 'partner' then raise exception 'Not authorised'; end if;
  return query
    select c.id, c.reference, e.reference, e.species, e.quantity_planted, e.planting_date, c.inspection_date,
           c.confirmed_alive, c.confirmed_dead, c.unresolved, c.uninspected
    from survival_checks c
    join planting_events e on e.id = c.planting_event_id
    left join distributions d on d.id = e.distribution_id
    where c.submission_status = 'verified' and (d.recipient_id = auth.uid() or e.responsible_grower = auth.uid())
    order by c.inspection_date desc, c.created_at desc;
end $$;

revoke all on function become_partner(text, text, text, text), portal_requests(), portal_distributions(), portal_survival() from public, anon;
grant execute on function become_partner(text, text, text, text), portal_requests(), portal_distributions(), portal_survival() to authenticated;

-- ── Updates for the partner, written straight to their notifications ─────────────────────────────
create or replace function notify_partner_request() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.requester_id is not null and new.status is distinct from old.status and new.status in ('under_review', 'approved', 'rejected', 'fulfilled') then
    insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
    values (new.requester_id, 'portal.request', 'info',
      case new.status when 'under_review' then 'Your request is being reviewed' when 'approved' then 'Your request was approved'
                      when 'rejected' then 'Your request was not approved' else 'Your request is complete' end || ': ' || new.reference,
      case new.status when 'approved' then 'We are preparing your delivery. You will be told when it is on its way.'
                      when 'rejected' then coalesce(left(new.review_notes, 300), 'Open the request to read more.') else '' end,
      'portal', new.id, new.reference, auth.uid());
  end if;
  return new;
end $$;
revoke all on function notify_partner_request() from public, anon, authenticated;
drop trigger if exists notify_partner_request on seed_requests;
create trigger notify_partner_request after update of status on seed_requests for each row execute function notify_partner_request();

create or replace function notify_partner_delivery() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_to uuid; v_ref text;
begin
  select recipient_id, reference into v_to, v_ref from distributions where id = new.distribution_id;
  if v_to is null then return new; end if;
  if tg_op = 'INSERT' then
    insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
    values (v_to, 'portal.delivery', 'action', 'Seedlings are on the way: ' || v_ref,
            new.quantity_dispatched || ' seedlings were sent. When they arrive, confirm how many you received.', 'portal', new.distribution_id, v_ref, auth.uid());
  elsif new.status = 'received' and old.status is distinct from 'received' then
    update notifications set actioned_at = now() where user_id = v_to and type = 'portal.delivery' and record_id = new.distribution_id and actioned_at is null;
  end if;
  return new;
end $$;
revoke all on function notify_partner_delivery() from public, anon, authenticated;
drop trigger if exists notify_partner_delivery on distribution_deliveries;
create trigger notify_partner_delivery after insert or update of status on distribution_deliveries for each row execute function notify_partner_delivery();

create or replace function notify_partner_survival() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_to uuid; v_ref text;
begin
  if new.submission_status = 'verified' and old.submission_status is distinct from 'verified' then
    select coalesce(d.recipient_id, e.responsible_grower), e.reference into v_to, v_ref
      from planting_events e left join distributions d on d.id = e.distribution_id where e.id = new.planting_event_id;
    if v_to is not null and exists (select 1 from profiles where id = v_to and role::text = 'partner') then
      insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
      values (v_to, 'portal.survival', 'info', 'A new survival report is ready: ' || v_ref, 'See how many of your trees are alive.', 'portal', new.id, v_ref, auth.uid());
    end if;
  end if;
  return new;
end $$;
revoke all on function notify_partner_survival() from public, anon, authenticated;
drop trigger if exists notify_partner_survival on survival_checks;
create trigger notify_partner_survival after update of submission_status on survival_checks for each row execute function notify_partner_survival();

-- Staff are told when a new partner signs up, so they can say hello.
create or replace function notify_new_partner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role::text = 'partner' and old.role::text is distinct from 'partner' then
    insert into notifications (user_id, type, priority, title, body, module, record_id, record_ref, actor_id)
    select p.id, 'partner.joined', 'info', 'New partner: ' || coalesce(nullif(new.full_name, ''), new.email),
           case new.account_type when 'organisation' then 'An organisation' else 'An individual' end || ' joined the partner portal.', 'messages', null, '', new.id
    from profiles p where p.role::text in ('admin', 'coordinator') and coalesce(p.status, 'active') = 'active';
  end if;
  return new;
end $$;
revoke all on function notify_new_partner() from public, anon, authenticated;
drop trigger if exists notify_new_partner on profiles;
create trigger notify_new_partner after update of role on profiles for each row execute function notify_new_partner();
