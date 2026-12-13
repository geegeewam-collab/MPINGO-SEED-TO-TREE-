-- 0019_provenance_trace_upgrade.sql
-- Upgrades public_trace() to return the full provenance chain for the QR page.
-- Chain: seed_lot → collection → mother_trees → allocations → nursery_batches
--        → distributions → planting_events → survival_checks → evidence_photos
-- SECURITY DEFINER: runs as schema owner, bypasses RLS.
-- Safety:  no coordinates, no personal names, no operator IDs.

CREATE OR REPLACE FUNCTION public.public_trace(p_token UUID) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_lot RECORD;
  v_result JSONB;
BEGIN
  -- 1. Core seed lot
  SELECT s.id, s.reference, s.species, s.collection_date, s.initial_quantity,
         s.current_quantity, s.unit_of_measurement, s.status, s.collection_id
  INTO v_lot
  FROM seed_lots s
  WHERE s.public_token = p_token AND s.status <> 'archived';

  IF v_lot IS NULL THEN RETURN NULL; END IF;

  v_result := jsonb_build_object(
    'reference',       v_lot.reference,
    'species',         v_lot.species,
    'collection_date', v_lot.collection_date,
    'quantity',         v_lot.initial_quantity,
    'unit',            v_lot.unit_of_measurement,
    'status',          v_lot.status,

    -- 2. Source trees (via seed_lot_sources OR collection → seed_collection_sources)
    'source_trees', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'species', m.species,
        'county',  m.county,
        'tag',     m.tag_id
      )), '[]'::jsonb)
      FROM (
        -- Legacy path: direct seed_lot_sources
        SELECT DISTINCT m2.species, m2.county, m2.tag_id
        FROM seed_lot_sources sls
        JOIN mother_trees m2 ON m2.id = sls.mother_tree_id
        WHERE sls.seed_lot_id = v_lot.id
        UNION
        -- New path: via seed_collections
        SELECT DISTINCT m2.species, m2.county, m2.tag_id
        FROM seed_collection_sources scs
        JOIN mother_trees m2 ON m2.id = scs.mother_tree_id
        WHERE scs.collection_id = v_lot.collection_id AND v_lot.collection_id IS NOT NULL
      ) m
    ),

    -- 3. Collection event (if linked)
    'collection', CASE WHEN v_lot.collection_id IS NOT NULL THEN (
      SELECT jsonb_build_object(
        'reference',       sc.reference,
        'collection_date', sc.collection_date,
        'location',        sc.collection_location,
        'county',          sc.county,
        'quantity',        sc.estimated_quantity,
        'unit',            sc.unit_of_measurement,
        'method',          sc.collection_method,
        'photos', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'storage_path', ep.storage_path, 'caption', ep.caption
        ) ORDER BY ep.created_at), '[]'::jsonb)
        FROM evidence_photos ep WHERE ep.entity_type = 'seed_collection' AND ep.entity_id = sc.id)
      ) FROM seed_collections sc WHERE sc.id = v_lot.collection_id
    ) END,

    -- 4. Seed lot photos
    'seed_lot_photos', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'storage_path', ep.storage_path, 'caption', ep.caption
      ) ORDER BY ep.created_at), '[]'::jsonb)
      FROM evidence_photos ep WHERE ep.entity_type = 'seed_lot' AND ep.entity_id = v_lot.id
    ),

    -- 5. Nursery production (via nursery_batches linked to this seed lot)
    'nursery', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'nursery_name',       n.name,
        'nursery_county',     n.county,
        'batch_reference',    nb.reference,
        'seeds_sown',         nb.seeds_sown,
        'seedlings_produced', nb.seedlings_produced,
        'current_stock',      nb.current_stock,
        'creation_date',      nb.creation_date,
        'photos', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'storage_path', ep.storage_path, 'caption', ep.caption
        ) ORDER BY ep.created_at), '[]'::jsonb)
        FROM evidence_photos ep WHERE ep.entity_type = 'nursery_batch' AND ep.entity_id = nb.id)
      ) ORDER BY nb.creation_date), '[]'::jsonb)
      FROM nursery_batches nb
      JOIN nurseries n ON n.id = nb.nursery_id
      WHERE nb.seed_lot_id = v_lot.id
    ),

    -- 6. Distributions
    'distributions', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'reference',     d.reference,
        'quantity',       d.quantity,
        'unit',          d.unit,
        'dispatch_date', d.dispatch_date,
        'status',        d.status,
        'site_name',     ps.name,
        'site_county',   ps.county
      ) ORDER BY d.dispatch_date NULLS LAST), '[]'::jsonb)
      FROM distributions d
      LEFT JOIN planting_sites ps ON ps.id = d.destination_site_id
      WHERE d.source_batch_id IN (SELECT nb.id FROM nursery_batches nb WHERE nb.seed_lot_id = v_lot.id)
        AND d.status <> 'cancelled'
    ),

    -- 7. Planting events
    'plantings', (
      SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'reference',       pe.reference,
        'planting_date',   pe.planting_date,
        'species',         pe.species,
        'quantity_planted', pe.quantity_planted,
        'site_name',       ps.name,
        'site_county',     ps.county,
        'photos', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
          'storage_path', ep.storage_path, 'caption', ep.caption
        ) ORDER BY ep.created_at), '[]'::jsonb)
        FROM evidence_photos ep WHERE ep.entity_type = 'planting_event' AND ep.entity_id = pe.id),
        -- Latest survival check for this planting
        'latest_survival', (
          SELECT jsonb_build_object(
            'inspection_date', sc.inspection_date,
            'confirmed_alive', sc.confirmed_alive,
            'confirmed_dead',  sc.confirmed_dead,
            'survival_rate',   CASE WHEN (sc.confirmed_alive + sc.confirmed_dead) > 0
                               THEN ROUND(100.0 * sc.confirmed_alive / (sc.confirmed_alive + sc.confirmed_dead))
                               ELSE NULL END,
            'photos', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
              'storage_path', ep.storage_path, 'caption', ep.caption
            ) ORDER BY ep.created_at), '[]'::jsonb)
            FROM evidence_photos ep WHERE ep.entity_type = 'survival_check' AND ep.entity_id = sc.id)
          ) FROM survival_checks sc
          WHERE sc.planting_event_id = pe.id AND sc.submission_status = 'verified'
          ORDER BY sc.inspection_date DESC, sc.created_at DESC LIMIT 1
        )
      ) ORDER BY pe.planting_date), '[]'::jsonb)
      FROM planting_events pe
      LEFT JOIN planting_sites ps ON ps.id = pe.site_id
      WHERE pe.source_batch_id IN (SELECT nb.id FROM nursery_batches nb WHERE nb.seed_lot_id = v_lot.id)
    ),

    -- 8. Aggregate stats for the hero section
    'stats', jsonb_build_object(
      'total_source_trees', (
        SELECT count(DISTINCT m.id)
        FROM (
          SELECT sls.mother_tree_id AS id FROM seed_lot_sources sls WHERE sls.seed_lot_id = v_lot.id
          UNION
          SELECT scs.mother_tree_id FROM seed_collection_sources scs WHERE scs.collection_id = v_lot.collection_id AND v_lot.collection_id IS NOT NULL
        ) m
      ),
      'total_seedlings_produced', (
        SELECT COALESCE(SUM(nb.seedlings_produced), 0) FROM nursery_batches nb WHERE nb.seed_lot_id = v_lot.id
      ),
      'total_trees_planted', (
        SELECT COALESCE(SUM(pe.quantity_planted), 0) FROM planting_events pe
        WHERE pe.source_batch_id IN (SELECT nb.id FROM nursery_batches nb WHERE nb.seed_lot_id = v_lot.id)
      ),
      'source_counties', (
        SELECT COALESCE(jsonb_agg(DISTINCT county) FILTER (WHERE county IS NOT NULL), '[]'::jsonb)
        FROM (
          SELECT m.county FROM seed_lot_sources sls JOIN mother_trees m ON m.id = sls.mother_tree_id WHERE sls.seed_lot_id = v_lot.id
          UNION
          SELECT m.county FROM seed_collection_sources scs JOIN mother_trees m ON m.id = scs.mother_tree_id WHERE scs.collection_id = v_lot.collection_id AND v_lot.collection_id IS NOT NULL
        ) c
      ),
      'latest_survival_rate', (
        SELECT ROUND(100.0 * sc.confirmed_alive / NULLIF(sc.confirmed_alive + sc.confirmed_dead, 0))
        FROM survival_checks sc
        WHERE sc.planting_event_id IN (
          SELECT pe.id FROM planting_events pe
          WHERE pe.source_batch_id IN (SELECT nb.id FROM nursery_batches nb WHERE nb.seed_lot_id = v_lot.id)
        ) AND sc.submission_status = 'verified'
        ORDER BY sc.inspection_date DESC LIMIT 1
      )
    )
  );

  RETURN v_result;
END;
$$;

-- Permissions unchanged — already granted in 0008
