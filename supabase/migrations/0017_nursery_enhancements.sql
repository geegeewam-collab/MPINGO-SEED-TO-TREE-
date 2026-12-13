-- 0017: Nursery management enhancements
-- Adds: nursery capacity, batch status workflow with review gate, richer production fields,
-- allocation → receipt confirmation, production report review before stock is accepted.

-- ============================================================
-- 1. Nursery capacity
-- ============================================================
ALTER TABLE nurseries ADD COLUMN IF NOT EXISTS capacity_seedlings INTEGER CHECK (capacity_seedlings IS NULL OR capacity_seedlings >= 0);
COMMENT ON COLUMN nurseries.capacity_seedlings IS 'Maximum seedling production capacity per season. NULL = unknown.';

-- ============================================================
-- 2. Batch status workflow and richer production fields
-- ============================================================
ALTER TABLE nursery_batches
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('allocated', 'received', 'sowing', 'growing', 'ready', 'exhausted', 'active')),
  ADD COLUMN IF NOT EXISTS allocation_date DATE,
  ADD COLUMN IF NOT EXISTS receipt_confirmed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS receipt_confirmed_by UUID REFERENCES profiles(id),
  ADD COLUMN IF NOT EXISTS germination_count INTEGER CHECK (germination_count IS NULL OR germination_count >= 0),
  ADD COLUMN IF NOT EXISTS loss_count INTEGER CHECK (loss_count IS NULL OR loss_count >= 0),
  ADD COLUMN IF NOT EXISTS transplant_date DATE,
  ADD COLUMN IF NOT EXISTS ready_count INTEGER CHECK (ready_count IS NULL OR ready_count >= 0),
  ADD COLUMN IF NOT EXISTS production_status TEXT DEFAULT 'draft'
    CHECK (production_status IN ('draft', 'submitted', 'approved', 'returned')),
  ADD COLUMN IF NOT EXISTS production_reviewed_by UUID REFERENCES profiles(id),
  ADD COLUMN IF NOT EXISTS production_reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS production_review_notes TEXT;

-- Backfill: existing active batches that have stock keep 'active' status
-- New batches created via allocation flow will start as 'allocated'

-- Update propagation_stage to have consistent values
-- (existing column, just adding a check constraint if not present)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'nursery_batches_propagation_stage_check'
  ) THEN
    -- Don't add check constraint since existing data may have free-text values
    -- Instead we'll handle this in the UI via select options
    NULL;
  END IF;
END $$;

-- Index for batch status filtering
CREATE INDEX IF NOT EXISTS idx_nursery_batches_status ON nursery_batches(status);
CREATE INDEX IF NOT EXISTS idx_nursery_batches_production_status ON nursery_batches(production_status);

-- ============================================================
-- 3. Production review guard
-- Only approved production reports increase stock. When a nursery operator
-- submits production figures, they go into draft. A coordinator/admin
-- reviews and approves, which triggers the stock increase.
-- ============================================================

CREATE OR REPLACE FUNCTION public.approve_batch_production(
  p_batch_id UUID,
  p_reviewer UUID,
  p_notes TEXT DEFAULT NULL
) RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role TEXT;
  v_status TEXT;
  v_germination INTEGER;
  v_produced INTEGER;
BEGIN
  -- Auth check
  IF auth.uid() IS NULL OR p_reviewer IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Not authorised';
  END IF;
  v_role := public.current_app_role();
  IF v_role NOT IN ('admin', 'coordinator') THEN
    RAISE EXCEPTION 'Only coordinators and admins can approve production reports';
  END IF;

  -- Get batch
  SELECT production_status, seedlings_produced
    INTO v_status, v_produced
    FROM nursery_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;
  IF v_status <> 'submitted' THEN
    RAISE EXCEPTION 'Only submitted production reports can be approved. Current: %', v_status;
  END IF;

  -- Approve: update status, record reviewer
  UPDATE nursery_batches
     SET production_status = 'approved',
         production_reviewed_by = auth.uid(),
         production_reviewed_at = now(),
         production_review_notes = p_notes,
         -- Stock increase happens on approval
         current_stock = current_stock + COALESCE(seedlings_produced, 0),
         status = CASE
           WHEN COALESCE(ready_count, 0) > 0 THEN 'ready'
           ELSE 'growing'
         END
   WHERE id = p_batch_id;

  -- Record the stock movement
  IF COALESCE(v_produced, 0) > 0 THEN
    INSERT INTO nursery_inventory_movements (batch_id, movement_type, quantity, responsible_user, notes)
      VALUES (p_batch_id, 'production', v_produced, auth.uid(), 'Approved production report');
  END IF;

  RETURN TRUE;
END $$;

CREATE OR REPLACE FUNCTION public.return_batch_production(
  p_batch_id UUID,
  p_reviewer UUID,
  p_notes TEXT
) RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_role TEXT; v_status TEXT;
BEGIN
  IF auth.uid() IS NULL OR p_reviewer IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'Not authorised';
  END IF;
  v_role := public.current_app_role();
  IF v_role NOT IN ('admin', 'coordinator') THEN
    RAISE EXCEPTION 'Only coordinators and admins can return production reports';
  END IF;
  SELECT production_status INTO v_status FROM nursery_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;
  IF v_status <> 'submitted' THEN
    RAISE EXCEPTION 'Only submitted reports can be returned. Current: %', v_status;
  END IF;
  IF p_notes IS NULL OR p_notes = '' THEN
    RAISE EXCEPTION 'Notes are required when returning a production report';
  END IF;

  UPDATE nursery_batches
     SET production_status = 'returned',
         production_reviewed_by = auth.uid(),
         production_reviewed_at = now(),
         production_review_notes = p_notes
   WHERE id = p_batch_id;

  RETURN TRUE;
END $$;

REVOKE ALL ON FUNCTION public.approve_batch_production(UUID, UUID, TEXT) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.return_batch_production(UUID, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_batch_production(UUID, UUID, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.return_batch_production(UUID, UUID, TEXT) TO authenticated;

-- ============================================================
-- 4. Confirm receipt of allocated seeds
-- ============================================================
CREATE OR REPLACE FUNCTION public.confirm_batch_receipt(
  p_batch_id UUID
) RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status TEXT;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  IF NOT public.can_manage_batch(p_batch_id) THEN
    RAISE EXCEPTION 'Not authorised for this batch';
  END IF;
  SELECT status INTO v_status FROM nursery_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;
  IF v_status <> 'allocated' THEN
    RAISE EXCEPTION 'Only allocated batches can be confirmed as received. Current: %', v_status;
  END IF;

  UPDATE nursery_batches
     SET status = 'received',
         receipt_confirmed_at = now(),
         receipt_confirmed_by = auth.uid()
   WHERE id = p_batch_id;

  RETURN TRUE;
END $$;

REVOKE ALL ON FUNCTION public.confirm_batch_receipt(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_batch_receipt(UUID) TO authenticated;

-- ============================================================
-- 5. Update the production function to work with the review gate
-- When review is enabled, production goes to draft, not directly to stock.
-- The existing record_nursery_production still works for the immediate path
-- but we add a new version that respects the review workflow.
-- ============================================================

-- Override: production now updates the batch figures but does NOT increase stock.
-- Stock increases only when production_status moves to 'approved' via approve_batch_production.
CREATE OR REPLACE FUNCTION public.record_nursery_production(p_batch_id UUID, p_quantity INTEGER, p_responsible_user UUID, p_notes TEXT DEFAULT NULL)
RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR p_responsible_user IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Not authorised'; END IF;
  IF p_quantity IS NULL OR p_quantity <= 0 THEN RAISE EXCEPTION 'Quantity must be greater than zero'; END IF;
  IF NOT public.can_manage_batch(p_batch_id) THEN RAISE EXCEPTION 'Not authorised for this batch'; END IF;
  PERFORM 1 FROM nursery_batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Batch not found'; END IF;

  -- Update production figures but NOT current_stock (that waits for approval)
  UPDATE nursery_batches
     SET seedlings_produced = COALESCE(seedlings_produced, 0) + p_quantity,
         production_status = 'submitted',
         status = CASE WHEN status IN ('received', 'sowing') THEN 'sowing' ELSE status END
   WHERE id = p_batch_id;

  -- Movement is recorded when approved, not here
  RETURN TRUE;
END $$;

REVOKE ALL ON FUNCTION public.record_nursery_production(UUID, INTEGER, UUID, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_nursery_production(UUID, INTEGER, UUID, TEXT) TO authenticated;

-- ============================================================
-- 6. Audit trail on nursery_batches (may already exist, safe to re-add)
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_change' AND tgrelid = 'nursery_batches'::regclass) THEN
    CREATE TRIGGER audit_change AFTER INSERT OR UPDATE OR DELETE ON nursery_batches
      FOR EACH ROW EXECUTE FUNCTION public.audit_change();
  END IF;
END $$;

-- ============================================================
-- 7. Reference sequence for stakeholders (created in 0016 but sequence may be missing)
-- ============================================================
CREATE SEQUENCE IF NOT EXISTS public.ref_seq_stk;
