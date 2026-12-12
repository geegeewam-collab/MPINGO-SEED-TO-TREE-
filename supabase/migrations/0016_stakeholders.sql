-- Migration 0016: Stakeholders — unified contacts/CRM for MRI
-- A single record per person or organisation that seed_requests, member_applications,
-- and distributions all link to.  Gives coordinators the "relationship view":
-- one page to see every interaction MRI has had with a school, farmer, or partner.

-- ============================================================================
-- 1. Stakeholders table
-- ============================================================================

CREATE TABLE stakeholders (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  reference TEXT UNIQUE NOT NULL, -- e.g., STK-000001

  -- Identity
  name TEXT NOT NULL,                     -- person or org display name
  stakeholder_type TEXT NOT NULL CHECK (stakeholder_type IN (
    'individual', 'school', 'community_group', 'farmer_coop',
    'ngo', 'government', 'nursery', 'sponsor', 'other'
  )),
  contact_person TEXT,                    -- if the stakeholder is an org, who do we talk to?
  email TEXT,
  phone TEXT,

  -- Location
  county TEXT,
  ward TEXT,
  location_details TEXT,

  -- Relationship
  tags TEXT[] DEFAULT '{}',               -- e.g. {'returning','high-volume','government-partner'}
  notes TEXT,

  -- Meta
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Reference number sequence + trigger (matches existing pattern from 0008)
CREATE SEQUENCE IF NOT EXISTS public.ref_seq_stk;
CREATE TRIGGER set_reference BEFORE INSERT ON stakeholders
  FOR EACH ROW EXECUTE FUNCTION public.set_reference('STK');

-- updated_at trigger
CREATE TRIGGER update_stakeholders_updated_at BEFORE UPDATE ON stakeholders
  FOR EACH ROW EXECUTE FUNCTION update_modified_column();

-- Indexes
CREATE INDEX idx_stakeholders_reference ON stakeholders(reference);
CREATE INDEX idx_stakeholders_email ON stakeholders(email);
CREATE INDEX idx_stakeholders_phone ON stakeholders(phone);
CREATE INDEX idx_stakeholders_type ON stakeholders(stakeholder_type);
CREATE INDEX idx_stakeholders_county ON stakeholders(county);
CREATE INDEX idx_stakeholders_tags ON stakeholders USING GIN (tags);

-- ============================================================================
-- 2. RLS
-- ============================================================================

ALTER TABLE stakeholders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Staff can view stakeholders" ON stakeholders FOR SELECT
  USING (public.current_app_role() IN ('admin', 'coordinator', 'verifier'));

CREATE POLICY "Coordinators and admins can manage stakeholders" ON stakeholders FOR ALL
  USING (public.current_app_role() IN ('admin', 'coordinator'));

-- ============================================================================
-- 3. Audit trail (strip PII from stored copy, same pattern as 0008)
-- ============================================================================

CREATE TRIGGER audit_change AFTER INSERT OR UPDATE OR DELETE ON stakeholders
  FOR EACH ROW EXECUTE FUNCTION public.audit_change();

-- ============================================================================
-- 4. FK columns on existing tables → stakeholders
-- ============================================================================

ALTER TABLE seed_requests      ADD COLUMN IF NOT EXISTS stakeholder_id UUID REFERENCES stakeholders(id);
ALTER TABLE member_applications ADD COLUMN IF NOT EXISTS stakeholder_id UUID REFERENCES stakeholders(id);
ALTER TABLE distributions       ADD COLUMN IF NOT EXISTS stakeholder_id UUID REFERENCES stakeholders(id);

CREATE INDEX IF NOT EXISTS idx_seed_requests_stakeholder ON seed_requests(stakeholder_id);
CREATE INDEX IF NOT EXISTS idx_member_apps_stakeholder ON member_applications(stakeholder_id);
CREATE INDEX IF NOT EXISTS idx_distributions_stakeholder ON distributions(stakeholder_id);

-- ============================================================================
-- 5. Auto-link function
-- When a seed_request or member_application is inserted with an email or phone
-- that already matches an existing stakeholder, set the FK automatically.
-- If no match, the coordinator links manually from the staff UI.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.auto_link_stakeholder()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_stakeholder UUID;
  v_email TEXT;
  v_phone TEXT;
BEGIN
  -- Only run on insert or when stakeholder_id is being set to null
  IF NEW.stakeholder_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  -- Extract email and phone from the row (column names differ between tables)
  v_email := COALESCE(NEW.email, '');
  v_phone := COALESCE(NEW.phone, '');

  -- Try matching by email first (most reliable), then phone
  IF v_email <> '' THEN
    SELECT id INTO v_stakeholder FROM stakeholders
      WHERE lower(trim(email)) = lower(trim(v_email))
      LIMIT 1;
  END IF;

  IF v_stakeholder IS NULL AND v_phone <> '' THEN
    SELECT id INTO v_stakeholder FROM stakeholders
      WHERE phone = v_phone
      LIMIT 1;
  END IF;

  IF v_stakeholder IS NOT NULL THEN
    NEW.stakeholder_id := v_stakeholder;
  END IF;

  RETURN NEW;
END $$;

REVOKE ALL ON FUNCTION public.auto_link_stakeholder() FROM PUBLIC, anon;

-- Wire up auto-link on both public submission tables
CREATE TRIGGER auto_link_stakeholder BEFORE INSERT ON seed_requests
  FOR EACH ROW EXECUTE FUNCTION public.auto_link_stakeholder();

CREATE TRIGGER auto_link_stakeholder BEFORE INSERT ON member_applications
  FOR EACH ROW EXECUTE FUNCTION public.auto_link_stakeholder();

-- ============================================================================
-- 6. Auto-propagate stakeholder to distribution when created from a request
-- (extends the existing create_distribution_from_request trigger)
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
      stakeholder_id,
      created_by
    ) VALUES (
      NEW.requested_quantity,
      NEW.unit,
      NEW.intended_use,
      CURRENT_DATE,
      'draft',
      'Auto-created from approved request ' || NEW.reference,
      NEW.id,
      NEW.stakeholder_id,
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

-- ============================================================================
-- 7. Stakeholder activity summary RPC (for the detail page timeline)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.stakeholder_activity(p_stakeholder_id UUID)
RETURNS TABLE (
  activity_type TEXT,
  reference     TEXT,
  status        TEXT,
  created_at    TIMESTAMPTZ,
  summary       TEXT
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT 'seed_request'::TEXT, sr.reference, sr.status, sr.created_at,
         sr.requested_quantity || ' ' || sr.unit || ' — ' || COALESCE(sr.intended_use, '')
  FROM seed_requests sr WHERE sr.stakeholder_id = p_stakeholder_id

  UNION ALL

  SELECT 'membership'::TEXT, ma.reference, ma.status, ma.created_at,
         ma.applicant_type || ' — ' || COALESCE(ma.participation_goal, '')
  FROM member_applications ma WHERE ma.stakeholder_id = p_stakeholder_id

  UNION ALL

  SELECT 'distribution'::TEXT, d.reference, d.status, d.created_at,
         d.quantity || ' seedlings'
  FROM distributions d WHERE d.stakeholder_id = p_stakeholder_id

  ORDER BY created_at DESC;
$$;

REVOKE ALL ON FUNCTION public.stakeholder_activity(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stakeholder_activity(UUID) TO authenticated;
