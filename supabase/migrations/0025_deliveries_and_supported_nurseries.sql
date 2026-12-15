-- 0025: delivery records (dispatched vs received, several deliveries per distribution) and "supported by MRI" nurseries.
-- Requires 0004, 0005, 0008, 0010, 0011. Safe to run more than once.

-- 1. Nurseries MRI supports directly (the Chronicle reports this figure: about 15 of 20).
ALTER TABLE public.nurseries ADD COLUMN IF NOT EXISTS mri_supported BOOLEAN NOT NULL DEFAULT FALSE;

-- 2. Deliveries. One distribution can go out in several deliveries; each is confirmed by the recipient.
CREATE TABLE IF NOT EXISTS public.distribution_deliveries (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  distribution_id UUID NOT NULL REFERENCES public.distributions(id) ON DELETE CASCADE,
  delivery_no INTEGER NOT NULL,
  quantity_dispatched INTEGER NOT NULL CHECK (quantity_dispatched > 0),
  dispatched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  dispatched_by UUID REFERENCES public.profiles(id),
  quantity_received INTEGER CHECK (quantity_received IS NULL OR quantity_received >= 0),
  received_at TIMESTAMPTZ,
  received_by UUID REFERENCES public.profiles(id),
  difference INTEGER GENERATED ALWAYS AS (quantity_dispatched - quantity_received) STORED,
  difference_note TEXT,
  status TEXT NOT NULL DEFAULT 'dispatched' CHECK (status IN ('dispatched', 'received')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (distribution_id, delivery_no)
);
CREATE INDEX IF NOT EXISTS distribution_deliveries_dist_idx ON public.distribution_deliveries (distribution_id);

-- Existing dispatched/received distributions become one delivery each, so nothing is lost.
INSERT INTO public.distribution_deliveries (distribution_id, delivery_no, quantity_dispatched, dispatched_at, quantity_received, received_at, status)
SELECT d.id, 1, d.quantity, COALESCE(d.dispatch_date, d.created_at, now()),
       CASE WHEN d.status = 'received' THEN d.quantity END,
       CASE WHEN d.status = 'received' THEN COALESCE(d.receipt_date, now()) END,
       CASE WHEN d.status = 'received' THEN 'received' ELSE 'dispatched' END
FROM public.distributions d
WHERE d.status IN ('dispatched', 'received')
  AND NOT EXISTS (SELECT 1 FROM public.distribution_deliveries x WHERE x.distribution_id = d.id);

ALTER TABLE public.distribution_deliveries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "View deliveries you are involved in" ON public.distribution_deliveries;
CREATE POLICY "View deliveries you are involved in" ON public.distribution_deliveries FOR SELECT
  USING (
    public.current_app_role() IN ('admin', 'coordinator')
    OR EXISTS (
      SELECT 1 FROM public.distributions d
      WHERE d.id = distribution_id
        AND (d.recipient_id = auth.uid() OR (d.source_batch_id IS NOT NULL AND public.can_manage_batch(d.source_batch_id)))
    )
  );
-- No insert/update/delete policies: deliveries change only through the two checked functions below.

-- 3. Dispatch (all of what is left, or a part). Deducts nursery stock and logs the movement.
CREATE OR REPLACE FUNCTION public.dispatch_delivery(p_distribution_id UUID, p_quantity INTEGER DEFAULT NULL)
RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_batch UUID; v_total INTEGER; v_status TEXT; v_sent INTEGER; v_no INTEGER; v_qty INTEGER; v_stock INTEGER; v_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  SELECT source_batch_id, quantity, status INTO v_batch, v_total, v_status
    FROM distributions WHERE id = p_distribution_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Distribution not found'; END IF;
  IF v_batch IS NULL THEN RAISE EXCEPTION 'Distribution has no source batch'; END IF;
  IF NOT public.can_manage_batch(v_batch) THEN RAISE EXCEPTION 'Not authorised to dispatch from this batch'; END IF;
  IF v_status NOT IN ('approved', 'dispatched') THEN
    RAISE EXCEPTION 'Only approved distributions can be dispatched. Current status: %', v_status;
  END IF;
  SELECT COALESCE(SUM(quantity_dispatched), 0), COALESCE(MAX(delivery_no), 0) INTO v_sent, v_no
    FROM distribution_deliveries WHERE distribution_id = p_distribution_id;
  v_qty := COALESCE(p_quantity, v_total - v_sent);
  IF v_qty IS NULL OR v_qty <= 0 THEN RAISE EXCEPTION 'There is nothing left to dispatch for this distribution'; END IF;
  IF v_sent + v_qty > v_total THEN
    RAISE EXCEPTION 'Only % seedlings are left to dispatch for this distribution', v_total - v_sent;
  END IF;
  SELECT current_stock INTO v_stock FROM nursery_batches WHERE id = v_batch FOR UPDATE;
  IF v_stock < v_qty THEN
    RAISE EXCEPTION 'Insufficient stock in batch. Available: %, Requested: %', v_stock, v_qty;
  END IF;
  UPDATE nursery_batches SET current_stock = current_stock - v_qty WHERE id = v_batch;
  INSERT INTO nursery_inventory_movements (batch_id, movement_type, quantity, responsible_user, related_distribution_id, notes)
    VALUES (v_batch, 'dispatch', -v_qty, auth.uid(), p_distribution_id, 'Delivery ' || (v_no + 1) || ' dispatched');
  INSERT INTO distribution_deliveries (distribution_id, delivery_no, quantity_dispatched, dispatched_by)
    VALUES (p_distribution_id, v_no + 1, v_qty, auth.uid()) RETURNING id INTO v_id;
  UPDATE distributions SET status = 'dispatched', dispatch_date = COALESCE(dispatch_date, now()) WHERE id = p_distribution_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.dispatch_delivery(UUID, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_delivery(UUID, INTEGER) TO authenticated;

-- The older one-shot dispatch now simply dispatches everything left, as one delivery.
CREATE OR REPLACE FUNCTION public.dispatch_nursery_batch(p_distribution_id UUID, p_responsible_user UUID)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR p_responsible_user IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Not authorised'; END IF;
  PERFORM public.dispatch_delivery(p_distribution_id, NULL);
  RETURN TRUE;
END $$;

-- 4. Confirm a delivery. The recipient confirms what actually arrived; staff can record it on their behalf.
-- Nursery operators cannot confirm their own dispatch.
CREATE OR REPLACE FUNCTION public.confirm_delivery(p_delivery_id UUID, p_quantity_received INTEGER, p_note TEXT DEFAULT NULL)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_dist UUID; v_sent INTEGER; v_status TEXT; v_recipient UUID; v_total INTEGER; v_all_sent INTEGER; v_open INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  SELECT dd.distribution_id, dd.quantity_dispatched, dd.status INTO v_dist, v_sent, v_status
    FROM distribution_deliveries dd WHERE dd.id = p_delivery_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF;
  SELECT recipient_id, quantity INTO v_recipient, v_total FROM distributions WHERE id = v_dist FOR UPDATE;
  IF NOT (public.current_app_role() IN ('admin', 'coordinator') OR v_recipient = auth.uid()) THEN
    RAISE EXCEPTION 'Only the recipient or MRI staff can confirm a delivery';
  END IF;
  IF v_status = 'received' THEN RAISE EXCEPTION 'This delivery has already been confirmed'; END IF;
  IF p_quantity_received IS NULL OR p_quantity_received < 0 THEN RAISE EXCEPTION 'Enter how many seedlings arrived'; END IF;
  IF p_quantity_received > v_sent THEN
    RAISE EXCEPTION 'More seedlings than were dispatched (%). Ask the nursery to correct the dispatch first.', v_sent;
  END IF;
  IF p_quantity_received <> v_sent AND length(btrim(COALESCE(p_note, ''))) < 3 THEN
    RAISE EXCEPTION 'The quantity differs from what was dispatched (%). Please add a short note explaining why.', v_sent;
  END IF;
  UPDATE distribution_deliveries
    SET quantity_received = p_quantity_received, received_at = now(), received_by = auth.uid(),
        difference_note = NULLIF(btrim(COALESCE(p_note, '')), ''), status = 'received'
    WHERE id = p_delivery_id;
  SELECT COALESCE(SUM(quantity_dispatched), 0), COUNT(*) FILTER (WHERE status <> 'received') INTO v_all_sent, v_open
    FROM distribution_deliveries WHERE distribution_id = v_dist;
  IF v_open = 0 AND v_all_sent >= v_total THEN
    UPDATE distributions SET status = 'received', receipt_date = now() WHERE id = v_dist;
  END IF;
  RETURN TRUE;
END $$;
REVOKE ALL ON FUNCTION public.confirm_delivery(UUID, INTEGER, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_delivery(UUID, INTEGER, TEXT) TO authenticated;

-- 5. Seedlings planted can never exceed what has actually been dispatched (all deliveries so far).
CREATE OR REPLACE FUNCTION public.planting_event_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_qty INTEGER; v_status TEXT; v_batch UUID; v_used INTEGER; v_sent INTEGER;
BEGIN
  IF NEW.distribution_id IS NULL THEN RETURN NEW; END IF;
  SELECT quantity, status, source_batch_id INTO v_qty, v_status, v_batch
    FROM distributions WHERE id = NEW.distribution_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'That distribution does not exist'; END IF;
  IF v_status NOT IN ('dispatched', 'received') THEN
    RAISE EXCEPTION 'That distribution has not been dispatched yet';
  END IF;
  SELECT COALESCE(SUM(quantity_dispatched), 0) INTO v_sent FROM distribution_deliveries WHERE distribution_id = NEW.distribution_id;
  IF v_sent = 0 THEN v_sent := v_qty; END IF;
  SELECT COALESCE(SUM(quantity_planted), 0) INTO v_used FROM planting_events
    WHERE distribution_id = NEW.distribution_id AND id <> NEW.id;
  IF v_used + NEW.quantity_planted > v_sent THEN
    RAISE EXCEPTION 'Only % seedlings from this distribution are left to plant', GREATEST(v_sent - v_used, 0);
  END IF;
  NEW.source_batch_id := COALESCE(NEW.source_batch_id, v_batch);
  RETURN NEW;
END $$;
