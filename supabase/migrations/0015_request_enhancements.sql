-- Migration 0015: Enhance seed_requests and member_applications for production readiness
-- Adds missing fields from the design sprint, a public status-check function,
-- and an auto-chain trigger that creates a Distribution when a request is approved.

-- ============================================================================
-- 1. New columns on seed_requests
-- ============================================================================

-- Organisation type (the design sprint's "I am a…" dropdown)
ALTER TABLE seed_requests ADD COLUMN IF NOT EXISTS organization_type TEXT
  CHECK (organization_type IN ('individual','school','community_group','farmer_coop','ngo','government'));

-- Species preference — stored as an array; MRI decides availability
ALTER TABLE seed_requests ADD COLUMN IF NOT EXISTS species_preference TEXT[];

-- Land details
ALTER TABLE seed_requests ADD COLUMN IF NOT EXISTS land_area_acres DECIMAL;
ALTER TABLE seed_requests ADD COLUMN IF NOT EXISTS land_tenure TEXT
  CHECK (land_tenure IN ('owned','leased','communal','government'));

-- Ward (sub-county admin unit)
ALTER TABLE seed_requests ADD COLUMN IF NOT EXISTS ward TEXT;

-- Reviewed-at timestamp (design sprint shows this in the timeline)
ALTER TABLE seed_requests ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- FK back-link: once approved, points to the Distribution created from this request
ALTER TABLE seed_requests ADD COLUMN IF NOT EXISTS distribution_id UUID REFERENCES distributions(id);

-- ============================================================================
-- 2. New columns on member_applications
-- ============================================================================

ALTER TABLE member_applications ADD COLUMN IF NOT EXISTS ward TEXT;
ALTER TABLE member_applications ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

-- ============================================================================
-- 3. FK from distributions back to the originating request
-- ============================================================================

ALTER TABLE distributions ADD COLUMN IF NOT EXISTS source_request_id UUID REFERENCES seed_requests(id);

-- ============================================================================
-- 4. Public status-check RPC (rate-limited by the app layer)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.check_request_status(p_reference TEXT)
RETURNS TABLE (
  reference       TEXT,
  request_type    TEXT,
  status          TEXT,
  submitted_at    TIMESTAMPTZ,
  reviewed_at     TIMESTAMPTZ,
  review_notes    TEXT,
  requester_name  TEXT
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    sr.reference,
    sr.request_type,
    sr.status,
    sr.created_at   AS submitted_at,
    sr.reviewed_at,
    -- Only show review notes when rejected or fulfilled
    CASE WHEN sr.status IN ('rejected','fulfilled') THEN sr.review_notes ELSE NULL END AS review_notes,
    sr.requester_name
  FROM seed_requests sr
  WHERE sr.reference = upper(trim(p_reference))
  LIMIT 1;
$$;

-- Also check membership applications
CREATE OR REPLACE FUNCTION public.check_application_status(p_reference TEXT)
RETURNS TABLE (
  reference      TEXT,
  applicant_type TEXT,
  status         TEXT,
  submitted_at   TIMESTAMPTZ,
  reviewed_at    TIMESTAMPTZ,
  review_notes   TEXT,
  full_name      TEXT
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    ma.reference,
    ma.applicant_type,
    ma.status,
    ma.created_at   AS submitted_at,
    ma.reviewed_at,
    CASE WHEN ma.status = 'rejected' THEN ma.review_notes ELSE NULL END AS review_notes,
    ma.full_name
  FROM member_applications ma
  WHERE ma.reference = upper(trim(p_reference))
  LIMIT 1;
$$;

-- Allow anon + authenticated to call these
GRANT EXECUTE ON FUNCTION public.check_request_status(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.check_application_status(TEXT) TO anon, authenticated;

-- ============================================================================
-- 5. Auto-create Distribution when a seed request is approved
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_distribution_from_request()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_dist_id UUID;
BEGIN
  -- Only fire when status transitions TO 'approved'
  IF NEW.status = 'approved' AND (OLD.status IS DISTINCT FROM 'approved') THEN
    INSERT INTO distributions (
      quantity,
      unit,
      intended_purpose,
      request_date,
      status,
      notes,
      source_request_id,
      created_by
    ) VALUES (
      NEW.requested_quantity,
      NEW.unit,
      NEW.intended_use,
      CURRENT_DATE,
      'draft',
      'Auto-created from approved request ' || NEW.reference,
      NEW.id,
      NEW.reviewed_by
    ) RETURNING id INTO v_dist_id;

    -- Back-link: set distribution_id on the request
    NEW.distribution_id := v_dist_id;
  END IF;

  -- Set reviewed_at whenever status changes
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.reviewed_at := now();
  END IF;

  RETURN NEW;
END $$;

-- Use BEFORE UPDATE so we can modify NEW.distribution_id and NEW.reviewed_at
DROP TRIGGER IF EXISTS auto_distribution_on_approval ON seed_requests;
CREATE TRIGGER auto_distribution_on_approval
  BEFORE UPDATE OF status ON seed_requests
  FOR EACH ROW
  EXECUTE FUNCTION create_distribution_from_request();

-- ============================================================================
-- 6. Set reviewed_at on member_applications status change
-- ============================================================================

CREATE OR REPLACE FUNCTION public.set_reviewed_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.reviewed_at := now();
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS set_reviewed_at ON member_applications;
CREATE TRIGGER set_reviewed_at
  BEFORE UPDATE OF status ON member_applications
  FOR EACH ROW
  EXECUTE FUNCTION set_reviewed_at();

-- ============================================================================
-- 7. Indexes for the new lookup functions
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_seed_requests_reference ON seed_requests(reference);
CREATE INDEX IF NOT EXISTS idx_member_apps_reference ON member_applications(reference);
