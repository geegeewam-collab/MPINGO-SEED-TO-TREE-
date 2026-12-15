-- 0028: Public delivery confirmation.
-- Recipients can confirm a delivery without logging in. The confirm_token
-- on each delivery serves as proof of authority — staff shares the link or
-- sends it by SMS, and the recipient opens it in a browser.
-- Requires 0025.

-- ══════════════════════════════════════════════════════════════
-- 1. Add a unique confirmation token to each delivery row.
-- ══════════════════════════════════════════════════════════════

ALTER TABLE public.distribution_deliveries
  ADD COLUMN IF NOT EXISTS confirm_token UUID DEFAULT uuid_generate_v4();

-- Backfill any existing rows.
UPDATE public.distribution_deliveries
  SET confirm_token = uuid_generate_v4()
  WHERE confirm_token IS NULL;

ALTER TABLE public.distribution_deliveries
  ALTER COLUMN confirm_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS distribution_deliveries_confirm_token_idx
  ON public.distribution_deliveries (confirm_token);


-- ══════════════════════════════════════════════════════════════
-- 2. Public lookup: returns enough to show the confirmation
--    page, nothing sensitive (no coordinates, no user IDs).
-- ══════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.public_delivery_lookup(p_token UUID)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public STABLE AS $$
DECLARE v_row JSONB;
BEGIN
  SELECT jsonb_build_object(
    'delivery_id',            dd.id,
    'delivery_no',            dd.delivery_no,
    'quantity_dispatched',    dd.quantity_dispatched,
    'dispatched_at',          dd.dispatched_at,
    'quantity_received',      dd.quantity_received,
    'received_at',            dd.received_at,
    'difference',             dd.difference,
    'difference_note',        dd.difference_note,
    'status',                 dd.status,
    'distribution_reference', d.reference,
    'distribution_quantity',  d.quantity,
    'recipient_name',         p.full_name,
    'species',                COALESCE(sl.species, 'Mpingo'),
    'batch_reference',        nb.reference,
    'nursery_name',           n.name
  ) INTO v_row
  FROM distribution_deliveries dd
    JOIN distributions d  ON d.id  = dd.distribution_id
    LEFT JOIN profiles        p  ON p.id  = d.recipient_id
    LEFT JOIN nursery_batches nb ON nb.id = d.source_batch_id
    LEFT JOIN seed_lots       sl ON sl.id = nb.seed_lot_id
    LEFT JOIN nurseries       n  ON n.id  = nb.nursery_id
  WHERE dd.confirm_token = p_token;

  IF v_row IS NULL THEN RAISE EXCEPTION 'Delivery not found'; END IF;
  RETURN v_row;
END $$;

REVOKE ALL ON FUNCTION public.public_delivery_lookup(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_delivery_lookup(UUID) TO anon, authenticated;


-- ══════════════════════════════════════════════════════════════
-- 3. Public confirm: marks a delivery as received using the
--    token as sole authority. Same business rules as the
--    authenticated confirm_delivery, without auth.uid().
-- ══════════════════════════════════════════════════════════════

CREATE OR REPLACE FUNCTION public.public_confirm_delivery(
  p_token             UUID,
  p_quantity_received  INTEGER,
  p_note              TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_id      UUID;
  v_dist    UUID;
  v_sent    INTEGER;
  v_status  TEXT;
  v_total   INTEGER;
  v_all_sent INTEGER;
  v_open    INTEGER;
BEGIN
  SELECT dd.id, dd.distribution_id, dd.quantity_dispatched, dd.status
    INTO v_id, v_dist, v_sent, v_status
    FROM distribution_deliveries dd
    WHERE dd.confirm_token = p_token
    FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF;
  IF v_status = 'received' THEN RAISE EXCEPTION 'This delivery has already been confirmed'; END IF;

  IF p_quantity_received IS NULL OR p_quantity_received < 0 THEN
    RAISE EXCEPTION 'Enter how many seedlings arrived';
  END IF;
  IF p_quantity_received > v_sent THEN
    RAISE EXCEPTION 'More seedlings than were dispatched (%). Ask the nursery to correct the dispatch first.', v_sent;
  END IF;
  IF p_quantity_received <> v_sent AND length(btrim(COALESCE(p_note, ''))) < 3 THEN
    RAISE EXCEPTION 'The quantity differs from what was dispatched (%). Please add a short note explaining why.', v_sent;
  END IF;

  UPDATE distribution_deliveries
    SET quantity_received  = p_quantity_received,
        received_at        = now(),
        difference_note    = NULLIF(btrim(COALESCE(p_note, '')), ''),
        status             = 'received'
    WHERE id = v_id;

  -- Roll up: if every delivery for this distribution is now confirmed, mark the distribution received.
  SELECT quantity INTO v_total FROM distributions WHERE id = v_dist FOR UPDATE;
  SELECT COALESCE(SUM(quantity_dispatched), 0),
         COUNT(*) FILTER (WHERE status <> 'received')
    INTO v_all_sent, v_open
    FROM distribution_deliveries WHERE distribution_id = v_dist;

  IF v_open = 0 AND v_all_sent >= v_total THEN
    UPDATE distributions SET status = 'received', receipt_date = now() WHERE id = v_dist;
  END IF;

  RETURN TRUE;
END $$;

REVOKE ALL ON FUNCTION public.public_confirm_delivery(UUID, INTEGER, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_confirm_delivery(UUID, INTEGER, TEXT) TO anon, authenticated;


-- ══════════════════════════════════════════════════════════════
-- 4. Allow the deliveries RLS SELECT policy to also serve rows
--    looked up by confirm_token (for the public lookup RPC this
--    is moot since SECURITY DEFINER skips RLS, but it keeps the
--    policy correct if anything else queries the table with RLS).
-- ══════════════════════════════════════════════════════════════

-- No RLS change needed: the RPCs are SECURITY DEFINER, so they
-- bypass RLS entirely. The existing SELECT policy already covers
-- staff and the recipient for the authenticated views.
