-- 0018_source_trees_and_seed_collection.sql
-- Completes Process 1 (Source Tree & Seed Management):
--   1. Seed Collections as a first-class entity
--   2. Seed lot enhancements: current_quantity, status workflow, allocation tracking
--   3. Mother tree enrichments: condition, capture fields
--   4. Expand evidence_photos to cover mother_trees, seed_collections, seed_lots, nursery_batches
--   5. Nursery batch photo support
--   6. QR provenance page routing support

-- ============================================================
-- A) SEED COLLECTIONS TABLE
-- A collection event records a specific visit to source trees.
-- Multiple collections per tree over time; a collection can span
-- multiple source trees.
-- ============================================================

CREATE TABLE seed_collections (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference TEXT UNIQUE NOT NULL,  -- e.g. SC-000001
  collection_date DATE NOT NULL,
  collector_name TEXT NOT NULL,
  collection_location TEXT NOT NULL,
  county TEXT,
  estimated_quantity INTEGER NOT NULL CHECK (estimated_quantity > 0),
  unit_of_measurement TEXT NOT NULL DEFAULT 'seeds' CHECK (unit_of_measurement IN ('seeds', 'kg')),
  seed_maturity TEXT,                -- maturity observations per project doc
  collection_method TEXT,            -- hand-picked, ground-collected, etc.
  collection_notes TEXT,
  status TEXT NOT NULL DEFAULT 'collected' CHECK (status IN ('collected', 'registered', 'fully_allocated')),
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Join table: which source trees were part of this collection
CREATE TABLE seed_collection_sources (
  collection_id UUID NOT NULL REFERENCES seed_collections(id) ON DELETE CASCADE,
  mother_tree_id UUID NOT NULL REFERENCES mother_trees(id) ON DELETE CASCADE,
  contribution_notes TEXT,            -- e.g. "main source, most seeds from this tree"
  PRIMARY KEY (collection_id, mother_tree_id)
);

-- Reference number sequence
CREATE SEQUENCE IF NOT EXISTS seed_collections_ref_seq START WITH 1;

CREATE TRIGGER set_seed_collections_reference
  BEFORE INSERT ON seed_collections
  FOR EACH ROW EXECUTE FUNCTION set_reference('SC');

CREATE TRIGGER update_seed_collections_updated_at
  BEFORE UPDATE ON seed_collections
  FOR EACH ROW EXECUTE FUNCTION update_modified_column();

-- Indexes
CREATE INDEX idx_seed_collections_date ON seed_collections(collection_date DESC);
CREATE INDEX idx_seed_collections_status ON seed_collections(status);
CREATE INDEX idx_seed_collection_sources_tree ON seed_collection_sources(mother_tree_id);

-- RLS
ALTER TABLE seed_collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE seed_collection_sources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can view collections" ON seed_collections FOR SELECT USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'coordinator', 'verifier'))
);
CREATE POLICY "Coordinators and admins manage collections" ON seed_collections FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'coordinator'))
);
CREATE POLICY "Staff can view collection sources" ON seed_collection_sources FOR SELECT USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'coordinator', 'verifier'))
);
CREATE POLICY "Coordinators and admins manage collection sources" ON seed_collection_sources FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'coordinator'))
);

-- Audit trail
CREATE TRIGGER audit_seed_collections AFTER INSERT OR UPDATE OR DELETE ON seed_collections
  FOR EACH ROW EXECUTE FUNCTION public.audit_change();


-- ============================================================
-- B) SEED LOT ENHANCEMENTS
-- Link to collections, track current quantity, proper status workflow,
-- allocation tracking.
-- ============================================================

-- New columns on seed_lots
ALTER TABLE seed_lots
  ADD COLUMN IF NOT EXISTS collection_id UUID REFERENCES seed_collections(id),
  ADD COLUMN IF NOT EXISTS current_quantity INTEGER DEFAULT 0 CHECK (current_quantity >= 0),
  ADD COLUMN IF NOT EXISTS storage_location TEXT,
  ADD COLUMN IF NOT EXISTS storage_conditions TEXT,
  ADD COLUMN IF NOT EXISTS received_by UUID REFERENCES profiles(id),
  ADD COLUMN IF NOT EXISTS date_received DATE,
  ADD COLUMN IF NOT EXISTS quantity_received INTEGER CHECK (quantity_received >= 0);

-- Backfill current_quantity from initial_quantity for existing rows
UPDATE seed_lots SET current_quantity = initial_quantity WHERE current_quantity = 0 OR current_quantity IS NULL;

-- Drop the old status constraint and replace with the full lifecycle
ALTER TABLE seed_lots DROP CONSTRAINT IF EXISTS seed_lots_status_check;
ALTER TABLE seed_lots ADD CONSTRAINT seed_lots_status_check
  CHECK (status IN ('collected', 'received', 'in_storage', 'allocating', 'fully_allocated', 'exhausted', 'archived'));

-- Update existing 'processed' status to 'in_storage', 'sown'/'distributed' to 'allocating'
UPDATE seed_lots SET status = 'in_storage' WHERE status = 'processed';
UPDATE seed_lots SET status = 'allocating' WHERE status IN ('sown', 'distributed');

-- Seed lot allocation table: tracks each allocation from a lot to a nursery
CREATE TABLE seed_lot_allocations (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference TEXT UNIQUE NOT NULL,  -- e.g. ALLOC-000001
  seed_lot_id UUID NOT NULL REFERENCES seed_lots(id) ON DELETE CASCADE,
  nursery_id UUID NOT NULL REFERENCES nurseries(id) ON DELETE CASCADE,
  quantity_allocated INTEGER NOT NULL CHECK (quantity_allocated > 0),
  unit_of_measurement TEXT NOT NULL DEFAULT 'seeds' CHECK (unit_of_measurement IN ('seeds', 'kg')),
  allocation_date DATE NOT NULL DEFAULT CURRENT_DATE,
  allocated_by UUID NOT NULL REFERENCES profiles(id),
  expected_activity TEXT,            -- what nursery should do with seeds
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS seed_lot_allocations_ref_seq START WITH 1;

CREATE TRIGGER set_seed_lot_allocations_reference
  BEFORE INSERT ON seed_lot_allocations
  FOR EACH ROW EXECUTE FUNCTION set_reference('ALLOC');

CREATE TRIGGER update_seed_lot_allocations_updated_at
  BEFORE UPDATE ON seed_lot_allocations
  FOR EACH ROW EXECUTE FUNCTION update_modified_column();

CREATE INDEX idx_alloc_seed_lot ON seed_lot_allocations(seed_lot_id);
CREATE INDEX idx_alloc_nursery ON seed_lot_allocations(nursery_id);
CREATE INDEX idx_alloc_status ON seed_lot_allocations(status);

ALTER TABLE seed_lot_allocations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff view allocations" ON seed_lot_allocations FOR SELECT USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'coordinator', 'verifier', 'nursery_operator'))
);
CREATE POLICY "Coordinators manage allocations" ON seed_lot_allocations FOR ALL USING (
  EXISTS (SELECT 1 FROM profiles WHERE id = auth.uid() AND role IN ('admin', 'coordinator'))
);

CREATE TRIGGER audit_seed_lot_allocations AFTER INSERT OR UPDATE OR DELETE ON seed_lot_allocations
  FOR EACH ROW EXECUTE FUNCTION public.audit_change();

-- Function: allocate seeds from a lot to a nursery
-- Decrements current_quantity, creates allocation record, optionally creates nursery batch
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
  v_species TEXT;
  v_caller UUID := auth.uid();
  v_role TEXT;
BEGIN
  IF v_caller IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  SELECT role INTO v_role FROM profiles WHERE id = v_caller;
  IF v_role NOT IN ('admin', 'coordinator') THEN RAISE EXCEPTION 'Only coordinators and admins can allocate seed lots'; END IF;

  -- Lock the seed lot row
  SELECT current_quantity, unit_of_measurement, species INTO v_available, v_lot_unit, v_species
    FROM seed_lots WHERE id = p_seed_lot_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Seed lot not found'; END IF;
  IF p_unit <> v_lot_unit THEN RAISE EXCEPTION 'Unit mismatch: lot is in %, allocation in %', v_lot_unit, p_unit; END IF;
  IF p_quantity > v_available THEN RAISE EXCEPTION 'Not enough seeds: % available, % requested', v_available, p_quantity; END IF;

  -- Create allocation record
  INSERT INTO seed_lot_allocations (seed_lot_id, nursery_id, quantity_allocated, unit_of_measurement, allocated_by, expected_activity, notes, status)
    VALUES (p_seed_lot_id, p_nursery_id, p_quantity, p_unit, v_caller, p_expected_activity, p_notes, 'pending')
    RETURNING id INTO v_alloc_id;

  -- Decrement seed lot quantity
  UPDATE seed_lots SET current_quantity = current_quantity - p_quantity,
    status = CASE WHEN current_quantity - p_quantity = 0 THEN 'fully_allocated' ELSE 'allocating' END
  WHERE id = p_seed_lot_id;

  -- Record the movement
  INSERT INTO seed_lot_movements (seed_lot_id, movement_type, quantity, responsible_user, notes)
    VALUES (p_seed_lot_id, 'distributed', -p_quantity, v_caller, 'Allocated to nursery via ALLOC-' || v_alloc_id);

  -- Optionally create a nursery batch
  IF p_create_batch THEN
    INSERT INTO nursery_batches (nursery_id, seed_lot_id, seeds_sown, status, allocation_date, responsible_operator)
      VALUES (p_nursery_id, p_seed_lot_id, p_quantity, 'allocated', CURRENT_DATE, v_caller)
      RETURNING id INTO v_batch_id;
  END IF;

  RETURN v_alloc_id;
END $$;

REVOKE ALL ON FUNCTION allocate_seed_lot FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION allocate_seed_lot TO authenticated;


-- ============================================================
-- C) MOTHER TREE ENRICHMENTS
-- ============================================================

ALTER TABLE mother_trees
  ADD COLUMN IF NOT EXISTS tree_condition TEXT CHECK (tree_condition IN ('excellent', 'good', 'fair', 'poor', 'dead')),
  ADD COLUMN IF NOT EXISTS dbh_cm DOUBLE PRECISION,              -- diameter at breast height
  ADD COLUMN IF NOT EXISTS height_m DOUBLE PRECISION,            -- estimated height
  ADD COLUMN IF NOT EXISTS crown_condition TEXT,                   -- crown health notes
  ADD COLUMN IF NOT EXISTS last_collection_date DATE,             -- denormalized for quick reference
  ADD COLUMN IF NOT EXISTS total_collections INTEGER DEFAULT 0;   -- denormalized count

-- Update collection count trigger
CREATE OR REPLACE FUNCTION update_mother_tree_collection_stats()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE mother_trees SET
      total_collections = total_collections + 1,
      last_collection_date = GREATEST(last_collection_date, (SELECT collection_date FROM seed_collections WHERE id = NEW.collection_id))
    WHERE id = NEW.mother_tree_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE mother_trees SET
      total_collections = GREATEST(0, total_collections - 1)
    WHERE id = OLD.mother_tree_id;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER update_tree_stats_on_collection
  AFTER INSERT OR DELETE ON seed_collection_sources
  FOR EACH ROW EXECUTE FUNCTION update_mother_tree_collection_stats();


-- ============================================================
-- D) EXPAND EVIDENCE PHOTOS
-- Add support for mother_trees, seed_collections, seed_lots, nursery_batches
-- ============================================================

ALTER TABLE evidence_photos DROP CONSTRAINT IF EXISTS evidence_photos_entity_type_check;
ALTER TABLE evidence_photos ADD CONSTRAINT evidence_photos_entity_type_check
  CHECK (entity_type IN ('planting_event', 'survival_check', 'mother_tree', 'seed_collection', 'seed_lot', 'nursery_batch'));

-- Update RLS policies to include new entity types
DROP POLICY IF EXISTS "See photos of records you can see" ON evidence_photos;
CREATE POLICY "See photos of records you can see" ON evidence_photos FOR SELECT USING (
  (entity_type = 'planting_event' AND EXISTS (SELECT 1 FROM planting_events e WHERE e.id = entity_id))
  OR (entity_type = 'survival_check' AND EXISTS (SELECT 1 FROM survival_checks c WHERE c.id = entity_id))
  OR (entity_type = 'mother_tree' AND EXISTS (SELECT 1 FROM mother_trees t WHERE t.id = entity_id))
  OR (entity_type = 'seed_collection' AND EXISTS (SELECT 1 FROM seed_collections sc WHERE sc.id = entity_id))
  OR (entity_type = 'seed_lot' AND EXISTS (SELECT 1 FROM seed_lots sl WHERE sl.id = entity_id))
  OR (entity_type = 'nursery_batch' AND EXISTS (SELECT 1 FROM nursery_batches nb WHERE nb.id = entity_id))
);

DROP POLICY IF EXISTS "Add photos to records you can see" ON evidence_photos;
CREATE POLICY "Add photos to records you can see" ON evidence_photos FOR INSERT WITH CHECK (
  uploaded_by = auth.uid() AND public.current_app_role() NOT IN ('pending', 'sponsor')
  AND (
    (entity_type = 'planting_event' AND EXISTS (SELECT 1 FROM planting_events e WHERE e.id = entity_id))
    OR (entity_type = 'survival_check' AND EXISTS (SELECT 1 FROM survival_checks c WHERE c.id = entity_id AND c.submission_status <> 'verified'))
    OR (entity_type = 'mother_tree' AND EXISTS (SELECT 1 FROM mother_trees t WHERE t.id = entity_id))
    OR (entity_type = 'seed_collection' AND EXISTS (SELECT 1 FROM seed_collections sc WHERE sc.id = entity_id))
    OR (entity_type = 'seed_lot' AND EXISTS (SELECT 1 FROM seed_lots sl WHERE sl.id = entity_id))
    OR (entity_type = 'nursery_batch' AND EXISTS (SELECT 1 FROM nursery_batches nb WHERE nb.id = entity_id))
  )
);

-- Index for efficient photo lookups on new types
CREATE INDEX IF NOT EXISTS idx_evidence_photos_mother_tree ON evidence_photos(entity_id) WHERE entity_type = 'mother_tree';
CREATE INDEX IF NOT EXISTS idx_evidence_photos_collection ON evidence_photos(entity_id) WHERE entity_type = 'seed_collection';
CREATE INDEX IF NOT EXISTS idx_evidence_photos_seed_lot ON evidence_photos(entity_id) WHERE entity_type = 'seed_lot';
CREATE INDEX IF NOT EXISTS idx_evidence_photos_batch ON evidence_photos(entity_id) WHERE entity_type = 'nursery_batch';


-- ============================================================
-- E) FUNCTION: Create a seed collection with its source trees
-- ============================================================

CREATE OR REPLACE FUNCTION create_seed_collection(
  p_collection JSONB,
  p_source_trees UUID[]
) RETURNS UUID LANGUAGE plpgsql SET search_path = public AS $$
DECLARE v_id UUID;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authorised'; END IF;
  IF COALESCE(array_length(p_source_trees, 1), 0) = 0 THEN
    RAISE EXCEPTION 'A seed collection needs at least one source mother tree';
  END IF;

  INSERT INTO seed_collections (
    collection_date, collector_name, collection_location, county,
    estimated_quantity, unit_of_measurement, seed_maturity,
    collection_method, collection_notes, created_by
  ) VALUES (
    (p_collection->>'collection_date')::date,
    p_collection->>'collector_name',
    p_collection->>'collection_location',
    p_collection->>'county',
    (p_collection->>'estimated_quantity')::int,
    COALESCE(p_collection->>'unit_of_measurement', 'seeds'),
    p_collection->>'seed_maturity',
    p_collection->>'collection_method',
    p_collection->>'collection_notes',
    auth.uid()
  ) RETURNING id INTO v_id;

  INSERT INTO seed_collection_sources (collection_id, mother_tree_id)
    SELECT v_id, s.src FROM (SELECT DISTINCT unnest(p_source_trees) AS src) s;

  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION create_seed_collection(JSONB, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_seed_collection TO authenticated;


-- ============================================================
-- F) SEED LOT STATUS INDEX + AUDIT
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_seed_lots_status ON seed_lots(status);
CREATE INDEX IF NOT EXISTS idx_seed_lots_collection ON seed_lots(collection_id);

CREATE TRIGGER audit_seed_lots AFTER INSERT OR UPDATE OR DELETE ON seed_lots
  FOR EACH ROW EXECUTE FUNCTION public.audit_change();
