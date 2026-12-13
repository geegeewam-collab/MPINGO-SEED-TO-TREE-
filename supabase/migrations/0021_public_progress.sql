-- 0021_public_progress.sql
-- Public, read-only progress figures for the /progress page.
-- Rules (from the project design):
--   * every figure has one definition and one source table
--   * reported figures and verified figures are returned in separate blocks and never mixed
--   * seedlings delivered is never presented as trees planted
--   * a figure with nothing behind it is NULL (the page says "awaiting"), never 0 or an estimate
--   * no coordinates, no personal details; counties only from sites marked restricted/public
CREATE OR REPLACE FUNCTION public.public_progress() RETURNS JSONB
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH latest AS (
    SELECT DISTINCT ON (sc.planting_event_id)
           sc.planting_event_id, sc.confirmed_alive, sc.confirmed_dead, sc.unresolved, sc.uninspected, sc.inspection_date
    FROM survival_checks sc
    WHERE sc.submission_status = 'verified'
    ORDER BY sc.planting_event_id, sc.inspection_date DESC, sc.created_at DESC
  ), verified AS (
    SELECT sum(pe.quantity_planted) AS planted_in_checked, sum(l.confirmed_alive) AS alive, sum(l.confirmed_dead) AS dead,
           sum(l.unresolved) AS unresolved, sum(l.uninspected) AS uninspected,
           count(*) AS checks, max(l.inspection_date) AS last_check
    FROM latest l JOIN planting_events pe ON pe.id = l.planting_event_id
  )
  SELECT jsonb_build_object(
    'as_of', now(),

    -- Recorded by MRI and partners (operational records)
    'recorded', jsonb_build_object(
      'source_trees_verified', (SELECT NULLIF(count(*), 0) FROM mother_trees WHERE verification_status = 'verified' AND is_active),
      'seed_lots',             (SELECT NULLIF(count(*), 0) FROM seed_lots WHERE status <> 'archived'),
      'nurseries',             (SELECT NULLIF(count(*), 0) FROM nurseries WHERE approval_status = 'approved'),
      'seedlings_grown',       (SELECT NULLIF(sum(nb.seedlings_produced), 0) FROM nursery_batches nb JOIN nurseries n ON n.id = nb.nursery_id AND n.approval_status = 'approved'),
      'seedlings_received',    (SELECT NULLIF(sum(quantity), 0) FROM distributions WHERE status = 'received'),
      'trees_reported_planted',(SELECT NULLIF(sum(quantity_planted), 0) FROM planting_events),
      'planting_events',       (SELECT NULLIF(count(*), 0) FROM planting_events),
      'counties',              (SELECT COALESCE(jsonb_agg(DISTINCT ps.county ORDER BY ps.county) FILTER (WHERE ps.county IS NOT NULL), '[]'::jsonb)
                                FROM planting_sites ps WHERE ps.visibility_classification IN ('restricted', 'public')
                                  AND EXISTS (SELECT 1 FROM planting_events pe WHERE pe.site_id = ps.id)),
      'species',               (SELECT COALESCE(jsonb_agg(DISTINCT species ORDER BY species), '[]'::jsonb) FROM planting_events)
    ),

    -- Checked in the field and reviewed by a second person
    'verified', (SELECT CASE WHEN checks > 0 THEN jsonb_build_object(
        'checks',              checks,
        'last_check',          last_check,
        'planted_in_checked',  planted_in_checked,
        'alive',               alive,
        'dead',                dead,
        'unresolved',          unresolved,
        'uninspected',         uninspected
      ) END FROM verified),

    -- Published groves (title and county only; the grove page carries the rest)
    'groves', (SELECT COALESCE(jsonb_agg(jsonb_build_object(
        'slug', g.slug, 'title', g.title, 'sponsor_name', g.sponsor_name,
        'county', CASE WHEN ps.visibility_classification IN ('restricted', 'public') THEN ps.county END
      ) ORDER BY g.published_at DESC NULLS LAST), '[]'::jsonb)
      FROM groves g LEFT JOIN planting_sites ps ON ps.id = g.planting_site_id WHERE g.is_published)
  ) $$;

REVOKE ALL ON FUNCTION public.public_progress() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_progress() TO anon, authenticated;
