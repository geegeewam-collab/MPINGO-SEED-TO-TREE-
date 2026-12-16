-- 0040: The public provenance page can show how many sown seeds germinated, without touching public_trace().
-- Counts only batches where germination was actually recorded, from approved nurseries. No names, no places.

create or replace function public.public_trace_germination(p_token uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when coalesce(sum(nb.seeds_sown), 0) > 0
    then jsonb_build_object('sown', sum(nb.seeds_sown)::bigint, 'germinated', sum(nb.germination_count)::bigint)
  end
  from seed_lots s
  join nursery_batches nb on nb.seed_lot_id = s.id
  join nurseries n on n.id = nb.nursery_id and n.approval_status = 'approved'
  where s.public_token = p_token and s.status <> 'archived'
    and nb.germination_count is not null and nb.seeds_sown is not null and nb.seeds_sown > 0
$$;

revoke all on function public.public_trace_germination(uuid) from public;
grant execute on function public.public_trace_germination(uuid) to anon, authenticated;
