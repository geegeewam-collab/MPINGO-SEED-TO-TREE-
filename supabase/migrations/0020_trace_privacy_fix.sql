-- 0020_trace_privacy_fix.sql
-- Corrects public_trace() from 0019 before it goes live.
--   1. Evidence photos are private by default; only photos staff mark is_public reach the public page.
--   2. Planting sites follow the same visibility rule as groves: county only when 'restricted' or 'public',
--      name only when 'public'.
--   3. No source-tree tag IDs and no collection location (the page promises exact places are never published).
--   4. Only approved nurseries; only dispatched/received distributions (no drafts).
--   5. Survival returns the raw counts so the page can show coverage honestly instead of a bare percentage.

ALTER TABLE evidence_photos ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT false;
COMMENT ON COLUMN evidence_photos.is_public IS 'Staff-approved for the public provenance page. Default false: evidence photos are internal.';

CREATE OR REPLACE FUNCTION public.public_trace(p_token UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_lot RECORD;
BEGIN
  SELECT s.id, s.reference, s.species, s.collection_date, s.initial_quantity,
         s.unit_of_measurement, s.status, s.collection_id
  INTO v_lot
  FROM seed_lots s
  WHERE s.public_token = p_token AND s.status <> 'archived';

  IF v_lot IS NULL THEN RETURN NULL; END IF;

  RETURN jsonb_build_object(
    'reference',       v_lot.reference,
    'species',         v_lot.species,
    'collection_date', v_lot.collection_date,
    'quantity',        v_lot.initial_quantity,
    'unit',            v_lot.unit_of_measurement,
    'status',          v_lot.status,

    -- Source trees: species and county only (no tag IDs, no coordinates)
    'source_trees', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('species', m.species, 'county', m.county)), '[]'::jsonb)
      FROM (
        SELECT m2.id, m2.species, m2.county FROM seed_lot_sources sls JOIN mother_trees m2 ON m2.id = sls.mother_tree_id WHERE sls.seed_lot_id = v_lot.id
        UNION
        SELECT m2.id, m2.species, m2.county FROM seed_collection_sources scs JOIN mother_trees m2 ON m2.id = scs.mother_tree_id
        WHERE v_lot.collection_id IS NOT NULL AND scs.collection_id = v_lot.collection_id
      ) m
    ),

    -- Collection event: date, county, method, quantity. The collection place is never returned.
    'collection', CASE WHEN v_lot.collection_id IS NOT NULL THEN (
      SELECT jsonb_build_object(
        'collection_date', sc.collection_date,
        'county',          sc.county,
        'quantity',        sc.estimated_quantity,
        'unit',            sc.unit_of_measurement,
        'method',          sc.collection_method,
        'photos', (SELECT COALESCE(jsonb_agg(jsonb_build_object('storage_path', ep.storage_path, 'caption', ep.caption) ORDER BY ep.created_at), '[]'::jsonb)
                   FROM evidence_photos ep WHERE ep.entity_type = 'seed_collection' AND ep.entity_id = sc.id AND ep.is_public)
      ) FROM seed_collections sc WHERE sc.id = v_lot.collection_id
    ) END,

    'seed_lot_photos', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object('storage_path', ep.storage_path, 'caption', ep.caption) ORDER BY ep.created_at), '[]'::jsonb)
      FROM evidence_photos ep WHERE ep.entity_type = 'seed_lot' AND ep.entity_id = v_lot.id AND ep.is_public
    ),

    -- Nursery production: approved nurseries only
    'nursery', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'nursery_name',       n.name,
        'nursery_county',     n.county,
        'seeds_sown',         nb.seeds_sown,
        'seedlings_produced', nb.seedlings_produced,
        'creation_date',      nb.creation_date,
        'photos', (SELECT COALESCE(jsonb_agg(jsonb_build_object('storage_path', ep.storage_path, 'caption', ep.caption) ORDER BY ep.created_at), '[]'::jsonb)
                   FROM evidence_photos ep WHERE ep.entity_type = 'nursery_batch' AND ep.entity_id = nb.id AND ep.is_public)
      ) ORDER BY nb.creation_date), '[]'::jsonb)
      FROM nursery_batches nb JOIN nurseries n ON n.id = nb.nursery_id
      WHERE nb.seed_lot_id = v_lot.id AND n.approval_status = 'approved'
    ),

    -- Distributions: dispatched or received only; site shown according to its visibility class
    'distributions', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'quantity',      d.quantity,
        'unit',          d.unit,
        'dispatch_date', d.dispatch_date,
        'status',        d.status,
        'site_name',     CASE WHEN ps.visibility_classification = 'public' THEN ps.name END,
        'site_county',   CASE WHEN ps.visibility_classification IN ('restricted', 'public') THEN ps.county END
      ) ORDER BY d.dispatch_date NULLS LAST), '[]'::jsonb)
      FROM distributions d LEFT JOIN planting_sites ps ON ps.id = d.destination_site_id
      WHERE d.status IN ('dispatched', 'received')
        AND d.source_batch_id IN (SELECT nb.id FROM nursery_batches nb WHERE nb.seed_lot_id = v_lot.id)
    ),

    -- Plantings are grower-reported; survival is included only once verified by a second person
    'plantings', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'planting_date',    pe.planting_date,
        'species',          pe.species,
        'quantity_planted', pe.quantity_planted,
        'site_name',        CASE WHEN ps.visibility_classification = 'public' THEN ps.name END,
        'site_county',      CASE WHEN ps.visibility_classification IN ('restricted', 'public') THEN ps.county END,
        'photos', (SELECT COALESCE(jsonb_agg(jsonb_build_object('storage_path', ep.storage_path, 'caption', ep.caption) ORDER BY ep.created_at), '[]'::jsonb)
                   FROM evidence_photos ep WHERE ep.entity_type = 'planting_event' AND ep.entity_id = pe.id AND ep.is_public),
        'latest_survival', (
          SELECT jsonb_build_object(
            'inspection_date', sc.inspection_date,
            'alive',           sc.confirmed_alive,
            'dead',            sc.confirmed_dead,
            'unresolved',      sc.unresolved,
            'uninspected',     sc.uninspected,
            'photos', (SELECT COALESCE(jsonb_agg(jsonb_build_object('storage_path', ep.storage_path, 'caption', ep.caption) ORDER BY ep.created_at), '[]'::jsonb)
                       FROM evidence_photos ep WHERE ep.entity_type = 'survival_check' AND ep.entity_id = sc.id AND ep.is_public)
          ) FROM survival_checks sc
          WHERE sc.planting_event_id = pe.id AND sc.submission_status = 'verified'
          ORDER BY sc.inspection_date DESC, sc.created_at DESC LIMIT 1
        )
      ) ORDER BY pe.planting_date), '[]'::jsonb)
      FROM planting_events pe LEFT JOIN planting_sites ps ON ps.id = pe.site_id
      WHERE pe.source_batch_id IN (SELECT nb.id FROM nursery_batches nb WHERE nb.seed_lot_id = v_lot.id)
    ),

    'stats', jsonb_build_object(
      'total_source_trees', (
        SELECT count(DISTINCT x.id) FROM (
          SELECT sls.mother_tree_id AS id FROM seed_lot_sources sls WHERE sls.seed_lot_id = v_lot.id
          UNION
          SELECT scs.mother_tree_id FROM seed_collection_sources scs WHERE v_lot.collection_id IS NOT NULL AND scs.collection_id = v_lot.collection_id
        ) x
      ),
      'total_seedlings_produced', (
        SELECT COALESCE(SUM(nb.seedlings_produced), 0) FROM nursery_batches nb
        JOIN nurseries n ON n.id = nb.nursery_id AND n.approval_status = 'approved' WHERE nb.seed_lot_id = v_lot.id
      ),
      'total_trees_reported_planted', (
        SELECT COALESCE(SUM(pe.quantity_planted), 0) FROM planting_events pe
        WHERE pe.source_batch_id IN (SELECT nb.id FROM nursery_batches nb WHERE nb.seed_lot_id = v_lot.id)
      )
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.public_trace(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_trace(UUID) TO anon, authenticated;
