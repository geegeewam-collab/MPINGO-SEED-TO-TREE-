-- 0027: Nursery batch journey.
-- A batch is a living record: received -> sown -> germinated -> potted into tubes -> seedlings reported ready -> reviewed into stock.
-- Each step is recorded when it happens, by a checked function. Safe to run more than once.

-- 1. New columns ----------------------------------------------------------------------------------------------------
ALTER TABLE public.nursery_batches
  ADD COLUMN IF NOT EXISTS sown_on DATE,
  ADD COLUMN IF NOT EXISTS germinated_on DATE,
  ADD COLUMN IF NOT EXISTS potted_count INTEGER CHECK (potted_count IS NULL OR potted_count >= 0),
  ADD COLUMN IF NOT EXISTS bed_losses INTEGER NOT NULL DEFAULT 0 CHECK (bed_losses >= 0),
  ADD COLUMN IF NOT EXISTS produced_approved INTEGER NOT NULL DEFAULT 0 CHECK (produced_approved >= 0);

-- 2. 'germinating' becomes a batch status ---------------------------------------------------------------------------
DO $$
DECLARE c RECORD;
BEGIN
  FOR c IN SELECT conname FROM pg_constraint
            WHERE conrelid = 'public.nursery_batches'::regclass AND contype = 'c' AND pg_get_constraintdef(oid) LIKE '%exhausted%'
  LOOP
    EXECUTE format('ALTER TABLE public.nursery_batches DROP CONSTRAINT %I', c.conname);
  END LOOP;
  ALTER TABLE public.nursery_batches ADD CONSTRAINT nursery_batches_status_check
    CHECK (status IN ('allocated', 'received', 'sowing', 'germinating', 'growing', 'ready', 'exhausted', 'active'));
END $$;

-- 3. Backfill -------------------------------------------------------------------------------------------------------
UPDATE public.nursery_batches SET sown_on = creation_date
 WHERE sown_on IS NULL AND status IN ('sowing', 'growing', 'ready', 'exhausted', 'active');
-- Seedlings already counted as stock must not be counted a second time when a later report is approved.
UPDATE public.nursery_batches SET produced_approved = COALESCE(seedlings_produced, 0)
 WHERE production_status IS DISTINCT FROM 'submitted' AND produced_approved = 0;

-- 4. Record the sowing ----------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.sow_batch(p_batch_id UUID, p_seeds INTEGER, p_on DATE DEFAULT CURRENT_DATE)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  IF NOT public.can_manage_batch(p_batch_id) THEN RAISE EXCEPTION 'Not authorised for this batch'; END IF;
  IF p_seeds IS NULL OR p_seeds < 1 THEN RAISE EXCEPTION 'Enter how many seeds were sown'; END IF;
  IF p_on IS NULL OR p_on > CURRENT_DATE + 1 THEN RAISE EXCEPTION 'The sowing date cannot be in the future'; END IF;
  SELECT status INTO v_status FROM nursery_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;
  IF v_status NOT IN ('received', 'sowing') THEN
    RAISE EXCEPTION 'Sowing can only be recorded once the nursery has confirmed receipt of the seed, and before germination is recorded. Current status: %', v_status;
  END IF;
  UPDATE nursery_batches SET seeds_sown = p_seeds, sown_on = p_on, status = 'sowing', propagation_stage = 'seed' WHERE id = p_batch_id;
  RETURN TRUE;
END $$;

-- 5. Record germination ---------------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_germination(p_batch_id UUID, p_count INTEGER, p_on DATE DEFAULT CURRENT_DATE)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status TEXT; v_sown INTEGER; v_sown_on DATE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  IF NOT public.can_manage_batch(p_batch_id) THEN RAISE EXCEPTION 'Not authorised for this batch'; END IF;
  SELECT status, seeds_sown, sown_on INTO v_status, v_sown, v_sown_on FROM nursery_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;
  IF v_status NOT IN ('sowing', 'germinating') THEN
    RAISE EXCEPTION 'Germination can only be recorded after sowing and before the seedlings are potted. Current status: %', v_status;
  END IF;
  IF p_count IS NULL OR p_count < 0 THEN RAISE EXCEPTION 'Enter how many seeds germinated (0 if none did)'; END IF;
  IF p_count > v_sown THEN RAISE EXCEPTION 'More seeds germinated (%) than were sown (%)', p_count, v_sown; END IF;
  IF p_on IS NULL OR p_on > CURRENT_DATE + 1 THEN RAISE EXCEPTION 'The date cannot be in the future'; END IF;
  IF v_sown_on IS NOT NULL AND p_on < v_sown_on THEN RAISE EXCEPTION 'Germination cannot be dated before the seed was sown'; END IF;
  UPDATE nursery_batches SET germination_count = p_count, germinated_on = p_on, status = 'germinating', propagation_stage = 'germinating' WHERE id = p_batch_id;
  RETURN TRUE;
END $$;

-- 6. Record potting into tubes --------------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_potting(p_batch_id UUID, p_count INTEGER, p_on DATE DEFAULT CURRENT_DATE)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status TEXT; v_sown INTEGER; v_germ INTEGER; v_sown_on DATE; v_produced INTEGER; v_bed INTEGER; v_cap INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  IF NOT public.can_manage_batch(p_batch_id) THEN RAISE EXCEPTION 'Not authorised for this batch'; END IF;
  SELECT status, seeds_sown, germination_count, sown_on, COALESCE(seedlings_produced, 0), bed_losses
    INTO v_status, v_sown, v_germ, v_sown_on, v_produced, v_bed FROM nursery_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;
  IF v_status NOT IN ('sowing', 'germinating', 'growing', 'active') THEN
    RAISE EXCEPTION 'Potting can only be recorded once the seed has been sown. Current status: %', v_status;
  END IF;
  IF p_count IS NULL OR p_count < 1 THEN RAISE EXCEPTION 'Enter how many seedlings were potted into tubes'; END IF;
  v_cap := COALESCE(v_germ, v_sown);
  IF p_count > v_cap THEN
    RAISE EXCEPTION 'More seedlings potted (%) than %', p_count, CASE WHEN v_germ IS NULL THEN 'seeds sown (' || v_sown || ')' ELSE 'seeds that germinated (' || v_germ || ')' END;
  END IF;
  IF p_count < v_produced + v_bed THEN RAISE EXCEPTION 'Fewer seedlings potted (%) than already reported ready or lost (%)', p_count, v_produced + v_bed; END IF;
  IF p_on IS NULL OR p_on > CURRENT_DATE + 1 THEN RAISE EXCEPTION 'The date cannot be in the future'; END IF;
  IF v_sown_on IS NOT NULL AND p_on < v_sown_on THEN RAISE EXCEPTION 'Potting cannot be dated before the seed was sown'; END IF;
  UPDATE nursery_batches SET potted_count = p_count, transplant_date = p_on, status = 'growing', propagation_stage = 'transplanted' WHERE id = p_batch_id;
  RETURN TRUE;
END $$;

-- 7. Report seedlings ready (goes to review; becomes stock only when approved) ---------------------------------------
-- p_quantity is the number of NEW seedlings ready since the last accepted report. Sending it again replaces a report
-- that is still waiting for review or was returned, so a mistake is fixed by reporting again.
CREATE OR REPLACE FUNCTION public.submit_production_report(p_batch_id UUID, p_quantity INTEGER)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status TEXT; v_potted INTEGER; v_germ INTEGER; v_sown INTEGER; v_approved INTEGER; v_bed INTEGER; v_cap INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  IF NOT public.can_manage_batch(p_batch_id) THEN RAISE EXCEPTION 'Not authorised for this batch'; END IF;
  SELECT status, potted_count, germination_count, seeds_sown, produced_approved, bed_losses
    INTO v_status, v_potted, v_germ, v_sown, v_approved, v_bed FROM nursery_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;
  IF v_status NOT IN ('growing', 'ready', 'active') THEN
    RAISE EXCEPTION 'Seedlings can be reported ready once they have been potted into tubes. Current status: %', v_status;
  END IF;
  IF p_quantity IS NULL OR p_quantity < 1 THEN RAISE EXCEPTION 'Enter how many seedlings are ready'; END IF;
  v_cap := COALESCE(v_potted, v_germ, v_sown);
  IF v_approved + p_quantity + v_bed > v_cap THEN
    RAISE EXCEPTION 'That is more seedlings than the nursery has. % potted, % already accepted as stock, % lost in the beds, so at most % can be reported now',
      v_cap, v_approved, v_bed, GREATEST(v_cap - v_approved - v_bed, 0);
  END IF;
  UPDATE nursery_batches
     SET seedlings_produced = v_approved + p_quantity, ready_count = v_approved + p_quantity,
         production_status = 'submitted', production_review_notes = NULL, propagation_stage = 'ready'
   WHERE id = p_batch_id;
  RETURN TRUE;
END $$;

-- 8. Record seedlings lost ------------------------------------------------------------------------------------------
-- p_from_stock = false: lost in the beds before they were counted as stock (reduces what can still be reported).
-- p_from_stock = true:  lost from accepted stock (deducts stock and logs a movement).
CREATE OR REPLACE FUNCTION public.record_batch_loss(p_batch_id UUID, p_quantity INTEGER, p_from_stock BOOLEAN DEFAULT FALSE, p_notes TEXT DEFAULT NULL)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status TEXT; v_stock INTEGER; v_potted INTEGER; v_germ INTEGER; v_sown INTEGER; v_approved INTEGER; v_produced INTEGER; v_bed INTEGER; v_cap INTEGER;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  IF NOT public.can_manage_batch(p_batch_id) THEN RAISE EXCEPTION 'Not authorised for this batch'; END IF;
  IF p_quantity IS NULL OR p_quantity < 1 THEN RAISE EXCEPTION 'Enter how many seedlings were lost'; END IF;
  SELECT status, current_stock, potted_count, germination_count, seeds_sown, produced_approved, COALESCE(seedlings_produced, 0), bed_losses
    INTO v_status, v_stock, v_potted, v_germ, v_sown, v_approved, v_produced, v_bed FROM nursery_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;
  IF v_status NOT IN ('germinating', 'growing', 'ready', 'active') THEN
    RAISE EXCEPTION 'Losses can be recorded once seeds have germinated. Current status: %', v_status;
  END IF;
  IF p_from_stock THEN
    IF v_stock < p_quantity THEN RAISE EXCEPTION 'Cannot record more lost from stock (%) than is in stock (%)', p_quantity, v_stock; END IF;
    UPDATE nursery_batches SET current_stock = current_stock - p_quantity, loss_count = COALESCE(loss_count, 0) + p_quantity WHERE id = p_batch_id;
    INSERT INTO nursery_inventory_movements (batch_id, movement_type, quantity, responsible_user, notes)
      VALUES (p_batch_id, 'loss', -p_quantity, auth.uid(), p_notes);
  ELSE
    v_cap := COALESCE(v_potted, v_germ, v_sown);
    IF v_produced + v_bed + p_quantity > v_cap THEN
      RAISE EXCEPTION 'That is more seedlings than are left in the beds. % in the batch, % already reported ready, % already lost', v_cap, v_produced, v_bed;
    END IF;
    UPDATE nursery_batches SET bed_losses = bed_losses + p_quantity, loss_count = COALESCE(loss_count, 0) + p_quantity WHERE id = p_batch_id;
    INSERT INTO nursery_inventory_movements (batch_id, movement_type, quantity, responsible_user, notes)
      VALUES (p_batch_id, 'adjustment', 0, auth.uid(), 'Lost ' || p_quantity || ' in the beds, before they were counted as stock' || COALESCE('. ' || p_notes, ''));
  END IF;
  RETURN TRUE;
END $$;

-- 9. Approving a report adds only the new seedlings (the old version counted the whole running total again) -----------
CREATE OR REPLACE FUNCTION public.approve_batch_production(p_batch_id UUID, p_reviewer UUID, p_notes TEXT DEFAULT NULL)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_role TEXT; v_status TEXT; v_produced INTEGER; v_approved INTEGER; v_delta INTEGER;
BEGIN
  IF auth.uid() IS NULL OR p_reviewer IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Not authorised'; END IF;
  v_role := public.current_app_role();
  IF v_role NOT IN ('admin', 'coordinator') THEN RAISE EXCEPTION 'Only coordinators and admins can approve production reports'; END IF;
  SELECT production_status, COALESCE(seedlings_produced, 0), produced_approved INTO v_status, v_produced, v_approved
    FROM nursery_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;
  IF v_status <> 'submitted' THEN RAISE EXCEPTION 'Only submitted production reports can be approved. Current: %', v_status; END IF;
  v_delta := GREATEST(v_produced - v_approved, 0);
  UPDATE nursery_batches
     SET production_status = 'approved', production_reviewed_by = auth.uid(), production_reviewed_at = now(), production_review_notes = p_notes,
         current_stock = current_stock + v_delta, produced_approved = v_produced, status = 'ready'
   WHERE id = p_batch_id;
  IF v_delta > 0 THEN
    INSERT INTO nursery_inventory_movements (batch_id, movement_type, quantity, responsible_user, notes)
      VALUES (p_batch_id, 'production', v_delta, auth.uid(), 'Approved production report');
  END IF;
  RETURN TRUE;
END $$;

REVOKE ALL ON FUNCTION public.sow_batch(UUID, INTEGER, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_germination(UUID, INTEGER, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_potting(UUID, INTEGER, DATE) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_production_report(UUID, INTEGER) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_batch_loss(UUID, INTEGER, BOOLEAN, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.approve_batch_production(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sow_batch(UUID, INTEGER, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_germination(UUID, INTEGER, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_potting(UUID, INTEGER, DATE) TO authenticated;
GRANT EXECUTE ON FUNCTION public.submit_production_report(UUID, INTEGER) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_batch_loss(UUID, INTEGER, BOOLEAN, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.approve_batch_production(UUID, UUID, TEXT) TO authenticated;
