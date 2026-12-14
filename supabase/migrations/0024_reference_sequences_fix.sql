-- Fix: saving a seed collection (and an allocation) failed with "relation does not exist".
-- The shared reference-number trigger set_reference('SC') reads the sequence ref_seq_sc, but migration 0018
-- created differently named sequences, so the first insert crashed. This creates the sequences the trigger expects.
-- Safe to run more than once.

CREATE SEQUENCE IF NOT EXISTS public.ref_seq_sc;
CREATE SEQUENCE IF NOT EXISTS public.ref_seq_alloc;
CREATE SEQUENCE IF NOT EXISTS public.ref_seq_stk;

-- Carry on after any references already issued (normally none, because those inserts failed).
SELECT setval('public.ref_seq_sc', GREATEST(COALESCE((SELECT MAX(NULLIF(regexp_replace(reference, '\D', '', 'g'), '')::BIGINT) FROM public.seed_collections), 0), 1), (SELECT COUNT(*) > 0 FROM public.seed_collections));
SELECT setval('public.ref_seq_alloc', GREATEST(COALESCE((SELECT MAX(NULLIF(regexp_replace(reference, '\D', '', 'g'), '')::BIGINT) FROM public.seed_lot_allocations), 0), 1), (SELECT COUNT(*) > 0 FROM public.seed_lot_allocations));
SELECT setval('public.ref_seq_stk', GREATEST(COALESCE((SELECT MAX(NULLIF(regexp_replace(reference, '\D', '', 'g'), '')::BIGINT) FROM public.stakeholders), 0), 1), (SELECT COUNT(*) > 0 FROM public.stakeholders));
