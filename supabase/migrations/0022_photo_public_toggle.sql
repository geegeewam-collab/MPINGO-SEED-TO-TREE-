-- 0022_photo_public_toggle.sql
-- Lets admins and coordinators mark an evidence photo as approved for the public provenance page.
-- Done through a function because row-level rules cannot limit an update to one column.
-- A photo of a survival check can only be published once that check has been verified.
CREATE OR REPLACE FUNCTION public.set_photo_public(p_id UUID, p_public BOOLEAN) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_photo RECORD;
BEGIN
  IF public.current_app_role() NOT IN ('admin', 'coordinator') THEN RETURN false; END IF;
  SELECT entity_type, entity_id INTO v_photo FROM evidence_photos WHERE id = p_id;
  IF v_photo IS NULL THEN RETURN false; END IF;
  IF p_public AND v_photo.entity_type = 'survival_check'
     AND NOT EXISTS (SELECT 1 FROM survival_checks WHERE id = v_photo.entity_id AND submission_status = 'verified') THEN
    RETURN false;
  END IF;
  UPDATE evidence_photos SET is_public = p_public WHERE id = p_id;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.set_photo_public(UUID, BOOLEAN) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_photo_public(UUID, BOOLEAN) TO authenticated;
