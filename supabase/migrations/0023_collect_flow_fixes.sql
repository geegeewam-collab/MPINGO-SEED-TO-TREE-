-- 0023_collect_flow_fixes.sql
-- Makes the Collect -> Grow hand-off work end to end.
--   1. New seed lots start with their full quantity available (they used to start at 0, so no lot could be allocated).
--   2. create_seed_lot saves every field on the form (collection, storage, received date, quantity received).
--   3. Repairs existing lots that were created with 0 available while nothing had been allocated from them.
--   4. Allocation rules: the lot must have been received, the nursery must be approved.
--   5. Cancelling a pending allocation returns its seeds to the lot and removes the unreceived placeholder batch.

-- 1 + 2 ----------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_seed_lot(p_lot JSONB, p_sources UUID[])
RETURNS UUID LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_id UUID; v_qty INTEGER := (p_lot->>'initial_quantity')::int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  IF COALESCE(array_length(p_sources, 1), 0) = 0 THEN
    RAISE EXCEPTION 'A seed lot needs at least one source mother tree';
  END IF;
  INSERT INTO seed_lots (species, collection_id, collection_date, collection_location, provenance_notes, initial_quantity,
                         current_quantity, unit_of_measurement, quality_certification, processing_notes,
                         storage_location, storage_conditions, date_received, quantity_received, created_by)
  VALUES (p_lot->>'species', NULLIF(p_lot->>'collection_id', '')::uuid, (p_lot->>'collection_date')::date,
          p_lot->>'collection_location', p_lot->>'provenance_notes', v_qty, v_qty, p_lot->>'unit_of_measurement',
          p_lot->>'quality_certification', p_lot->>'processing_notes', p_lot->>'storage_location',
          p_lot->>'storage_conditions', NULLIF(p_lot->>'date_received', '')::date,
          NULLIF(p_lot->>'quantity_received', '')::int, auth.uid())
  RETURNING id INTO v_id;
  INSERT INTO seed_lot_sources (seed_lot_id, mother_tree_id) SELECT v_id, s.src FROM (SELECT DISTINCT unnest(p_sources) AS src) s;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.create_seed_lot(JSONB, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_seed_lot(JSONB, UUID[]) TO authenticated;

-- 3 --------------------------------------------------------------------------------------------------------------
UPDATE seed_lots s
   SET current_quantity = GREATEST(0, s.initial_quantity - COALESCE((
         SELECT sum(a.quantity_allocated) FROM seed_lot_allocations a
          WHERE a.seed_lot_id = s.id AND a.status <> 'cancelled'), 0))
 WHERE s.current_quantity = 0
   AND s.status IN ('collected', 'received', 'in_storage');

-- 4 --------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION allocate_seed_lot(
  p_seed_lot_id UUID,
  p_nursery_id UUID,
  p_quantity INTEGER,
  p_unit TEXT DEFAULT 'seeds',
  p_expected_activity TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_create_batch BOOLEAN DEFAULT true
) RETURNS UUID LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_alloc_id UUID;
  v_batch_id UUID;
  v_available INTEGER;
  v_lot_unit TEXT;
  v_lot_status TEXT;
  v_caller UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  SELECT role INTO v_role FROM profiles WHERE id = v_caller;
  IF v_role NOT IN ('admin', 'coordinator') THEN RAISE EXCEPTION 'Only coordinators and admins can allocate seed lots'; END IF;

  IF NOT EXISTS (SELECT 1 FROM nurseries WHERE id = p_nursery_id AND approval_status = 'approved') THEN
    RAISE EXCEPTION 'Seed can only be allocated to an approved nursery';
  END IF;

  SELECT current_quantity, unit_of_measurement, status INTO v_available, v_lot_unit, v_lot_status
    FROM seed_lots WHERE id = p_seed_lot_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Seed lot not found'; END IF;
  IF v_lot_status NOT IN ('received', 'in_storage', 'allocating') THEN
    RAISE EXCEPTION 'This seed lot has not been received yet. Mark it received before allocating it to a nursery';
  END IF;
  IF p_unit <> v_lot_unit THEN RAISE EXCEPTION 'Unit mismatch: lot is in %, allocation in %', v_lot_unit, p_unit; END IF;
  IF p_quantity > v_available THEN RAISE EXCEPTION 'Not enough seed: % available, % requested', v_available, p_quantity; END IF;

  INSERT INTO seed_lot_allocations (seed_lot_id, nursery_id, quantity_allocated, unit_of_measurement, allocated_by, expected_activity, notes, status)
    VALUES (p_seed_lot_id, p_nursery_id, p_quantity, p_unit, v_caller, p_expected_activity, p_notes, 'pending')
    RETURNING id INTO v_alloc_id;

  UPDATE seed_lots SET current_quantity = current_quantity - p_quantity,
    status = CASE WHEN current_quantity - p_quantity = 0 THEN 'fully_allocated' ELSE 'allocating' END
  WHERE id = p_seed_lot_id;

  INSERT INTO seed_lot_movements (seed_lot_id, movement_type, quantity, responsible_user, notes)
    VALUES (p_seed_lot_id, 'distributed', -p_quantity, v_caller, 'Allocated to nursery (allocation ' || v_alloc_id || ')');

  IF p_create_batch THEN
    INSERT INTO nursery_batches (nursery_id, seed_lot_id, seeds_sown, status, allocation_date, responsible_operator)
      VALUES (p_nursery_id, p_seed_lot_id, p_quantity, 'allocated', CURRENT_DATE, v_caller)
      RETURNING id INTO v_batch_id;
  END IF;

  RETURN v_alloc_id;
END $$;
REVOKE ALL ON FUNCTION allocate_seed_lot FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION allocate_seed_lot TO authenticated;

-- 5 --------------------------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.return_stock_on_allocation_cancel() RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF OLD.status = 'pending' AND NEW.status = 'cancelled' THEN
    UPDATE seed_lots SET current_quantity = current_quantity + OLD.quantity_allocated WHERE id = OLD.seed_lot_id;
    UPDATE seed_lots SET status = CASE WHEN current_quantity >= initial_quantity THEN 'in_storage' ELSE 'allocating' END
     WHERE id = OLD.seed_lot_id AND status IN ('fully_allocated', 'allocating', 'exhausted');
    INSERT INTO seed_lot_movements (seed_lot_id, movement_type, quantity, responsible_user, notes)
      VALUES (OLD.seed_lot_id, 'adjusted', OLD.quantity_allocated, auth.uid(), 'Allocation ' || OLD.reference || ' cancelled; seed returned to the lot');
    -- Only the placeholder batch that was never received is removed. A batch the nursery has started is left alone.
    DELETE FROM nursery_batches WHERE id = (
      SELECT id FROM nursery_batches
       WHERE seed_lot_id = OLD.seed_lot_id AND nursery_id = OLD.nursery_id AND status = 'allocated'
         AND seeds_sown = OLD.quantity_allocated AND COALESCE(seedlings_produced, 0) = 0
       ORDER BY created_at DESC LIMIT 1);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS return_stock_on_allocation_cancel ON seed_lot_allocations;
CREATE TRIGGER return_stock_on_allocation_cancel
  AFTER UPDATE OF status ON seed_lot_allocations
  FOR EACH ROW EXECUTE FUNCTION public.return_stock_on_allocation_cancel();
