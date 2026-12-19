-- Dispatcher Proof Profile (Bert lock Dec 18 2026: dispatcher first,
-- recruiter proof later). Shareable, verified, privacy-first.
--
-- Honesty rules enforced here, server-side:
-- * Metrics come ONLY from canonical records: loads dispatched through
--   carrier_driver_relationships, driver accept/decline on those loads,
--   load_accessorials capture/decisions, POD paperwork fields, repeat
--   drivers on completed loads, and verified dispatcher reviews.
-- * No on-time metric: canonical loads carry dates, not appointment vs
--   actual-arrival timestamps, so on-time cannot be proven. It is excluded
--   rather than estimated.
-- * Rates/averages are NULL below sample thresholds (labelled
--   insufficient_sample with the sample size and date range). Raw counts
--   are facts and stay visible. No ranking, no leaderboard, no seeded or
--   fabricated reviews/testimonials.
-- * Private by default: nothing is public until the owner turns sections
--   on AND either publishes the slug page or creates a share link.
--   Driver names, pay and private money are never returned. Anonymous
--   reviews stay anonymous even to the dispatcher.
-- * Reviews and scores are FREE for every verified driver. No Driver Pro
--   or paid-plan check exists in any review, score, resolution, or
--   proof-viewing path. Verification (real dispatch relationship with a
--   completed load) is the only gate, plus moderation/anti-fraud and
--   the owner privacy controls on the share link.
-- * Reviews require a real dispatch relationship with at least one
--   completed load. The dispatcher can respond, never delete. Reports
--   flag for moderation; hidden reviews leave the public page.

-- ---------------------------------------------------------------------------
-- Profile settings + share link (token stored only as a sha256 hash)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dispatcher_proof_profiles (
  recruiter_id uuid PRIMARY KEY REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  is_public boolean NOT NULL DEFAULT false,
  share_slug text NULL,
  share_token_hash text NULL,
  share_enabled boolean NOT NULL DEFAULT false,
  headline text NULL CHECK (headline IS NULL OR char_length(headline) <= 160),
  -- Section visibility. Empty object = nothing shared. Keys are whitelisted
  -- in the update RPC: volume, completion, acceptance, accessorials,
  -- paperwork, retention, reviews.
  sections jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(sections) = 'object'),
  show_location boolean NOT NULL DEFAULT false,
  show_dot_mc boolean NOT NULL DEFAULT false,
  updated_by_user_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT dispatcher_proof_profiles_slug_shape
    CHECK (share_slug IS NULL OR share_slug ~ '^[a-z0-9][a-z0-9-]{2,47}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS dispatcher_proof_profiles_slug_uidx
  ON public.dispatcher_proof_profiles (share_slug) WHERE share_slug IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS dispatcher_proof_profiles_token_uidx
  ON public.dispatcher_proof_profiles (share_token_hash) WHERE share_token_hash IS NOT NULL;
REVOKE ALL ON public.dispatcher_proof_profiles FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.dispatcher_proof_profiles TO service_role;
ALTER TABLE public.dispatcher_proof_profiles ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Verified dispatcher reviews: one per dispatch relationship, editable by
-- the driver, respond-only for the dispatcher, reportable by signed-in
-- users, moderation status basic (visible / flagged / hidden).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dispatcher_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  relationship_id uuid NOT NULL UNIQUE
    REFERENCES public.carrier_driver_relationships(id) ON DELETE CASCADE,
  driver_user_id uuid NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  is_anonymous boolean NOT NULL DEFAULT true,
  display_name_snapshot text NULL,
  moderation_status text NOT NULL DEFAULT 'visible'
    CHECK (moderation_status IN ('visible','flagged','hidden')),
  report_count integer NOT NULL DEFAULT 0 CHECK (report_count >= 0),
  original_rating integer NULL CHECK (original_rating IS NULL OR original_rating BETWEEN 1 AND 5),
  original_body text NULL,
  driver_updated_at timestamptz NULL,
  resolved_at timestamptz NULL,
  dispatcher_response text NULL
    CHECK (dispatcher_response IS NULL OR length(btrim(dispatcher_response)) BETWEEN 1 AND 2000),
  responded_at timestamptz NULL,
  responded_by_user_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dispatcher_reviews_recruiter_idx
  ON public.dispatcher_reviews (recruiter_id, moderation_status, created_at DESC);
REVOKE ALL ON public.dispatcher_reviews FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.dispatcher_reviews TO service_role;
ALTER TABLE public.dispatcher_reviews ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Internal metrics. Aggregate only: no driver names, no pay, no amounts.
-- Thresholds: completion/acceptance/paperwork/accessorial rates need a
-- sample of 10, repeat-driver share needs 5 drivers, review average
-- needs 3 reviews. Below threshold the rate is NULL and
-- insufficient_sample is true; counts and sample size still show.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dispatcher_proof_metrics(_recruiter_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
  WITH dispatched AS (
    SELECT l.*,
      (l.status = 'completed' OR l.lifecycle_stage IN ('delivered','pod_uploaded'))
        AND l.status <> 'cancelled' AS is_completed,
      l.status = 'cancelled' AS is_cancelled
    FROM public.loads l
    JOIN public.carrier_driver_relationships r
      ON r.id = l.carrier_driver_relationship_id
    WHERE r.recruiter_id = _recruiter_id
  ),
  agg AS (
    SELECT
      count(*) AS dispatched_count,
      count(*) FILTER (WHERE is_completed) AS completed_count,
      count(*) FILTER (WHERE is_cancelled) AS cancelled_count,
      count(*) FILTER (WHERE NOT is_completed AND NOT is_cancelled
        AND COALESCE(driver_response_status,'') <> 'declined') AS in_progress_count,
      count(*) FILTER (WHERE driver_response_status = 'accepted') AS accepted_count,
      count(*) FILTER (WHERE driver_response_status = 'declined') AS declined_count,
      count(*) FILTER (WHERE COALESCE(driver_response_status,'pending') = 'pending'
        AND NOT is_completed AND NOT is_cancelled) AS awaiting_response_count,
      count(*) FILTER (WHERE is_completed
        AND (pod_submitted_date IS NOT NULL OR lifecycle_stage = 'pod_uploaded'))
        AS paperwork_count,
      min(load_date) AS date_from,
      max(load_date) AS date_to,
      (SELECT percentile_cont(0.5) WITHIN GROUP (
          ORDER BY extract(epoch FROM (d2.driver_responded_at - d2.created_at)) / 3600.0)
       FROM dispatched d2
       WHERE d2.driver_responded_at IS NOT NULL
         AND d2.driver_responded_at >= d2.created_at) AS median_response_hours,
      (SELECT count(*) FROM dispatched d3
       WHERE d3.driver_responded_at IS NOT NULL
         AND d3.driver_responded_at >= d3.created_at) AS response_sample
    FROM dispatched
  ),
  acc AS (
    SELECT
      count(DISTINCT a.load_id) AS loads_with_accessorial,
      count(*) FILTER (WHERE a.status IN ('approved','included')) AS approved_count,
      count(*) FILTER (WHERE a.status = 'denied') AS denied_count,
      count(*) FILTER (WHERE a.status = 'captured') AS awaiting_decision_count
    FROM public.load_accessorials a
    JOIN dispatched d ON d.id = a.load_id AND d.is_completed
  ),
  drivers AS (
    SELECT user_id, count(*) AS completed_loads
    FROM dispatched WHERE is_completed GROUP BY user_id
  ),
  drv AS (
    SELECT count(*) AS driver_count,
           count(*) FILTER (WHERE completed_loads >= 2) AS repeat_driver_count
    FROM drivers
  ),
  rel AS (
    SELECT count(*) FILTER (WHERE status = 'active') AS active_relationships
    FROM public.carrier_driver_relationships WHERE recruiter_id = _recruiter_id
  ),
  rev AS (
    SELECT count(*) AS review_count, avg(rating)::numeric AS avg_rating,
           min(created_at)::date AS review_date_from,
           max(created_at)::date AS review_date_to
    FROM public.dispatcher_reviews
    WHERE recruiter_id = _recruiter_id AND moderation_status IN ('visible','flagged')
  )
  SELECT jsonb_build_object(
    'thresholds', jsonb_build_object(
      'rate_min_sample', 10, 'repeat_driver_min_sample', 5,
      'review_average_min_sample', 3),
    'date_from', agg.date_from, 'date_to', agg.date_to,
    'volume', jsonb_build_object(
      'dispatched', agg.dispatched_count,
      'completed', agg.completed_count,
      'cancelled', agg.cancelled_count,
      'in_progress', agg.in_progress_count,
      'sample_size', agg.dispatched_count,
      'insufficient_sample', agg.dispatched_count < 10),
    'completion', jsonb_build_object(
      'completed', agg.completed_count,
      'cancelled', agg.cancelled_count,
      'sample_size', agg.completed_count + agg.cancelled_count,
      'rate', CASE WHEN agg.completed_count + agg.cancelled_count >= 10
        THEN round(agg.completed_count::numeric
          / (agg.completed_count + agg.cancelled_count), 4) END,
      'insufficient_sample', agg.completed_count + agg.cancelled_count < 10),
    'acceptance', jsonb_build_object(
      'accepted', agg.accepted_count,
      'declined', agg.declined_count,
      'awaiting_response', agg.awaiting_response_count,
      'sample_size', agg.accepted_count + agg.declined_count,
      'rate', CASE WHEN agg.accepted_count + agg.declined_count >= 10
        THEN round(agg.accepted_count::numeric
          / (agg.accepted_count + agg.declined_count), 4) END,
      'median_response_hours', CASE WHEN agg.response_sample >= 10
        THEN round(agg.median_response_hours::numeric, 1) END,
      'response_sample_size', agg.response_sample,
      'insufficient_sample', agg.accepted_count + agg.declined_count < 10),
    'accessorials', jsonb_build_object(
      'completed_loads', agg.completed_count,
      'loads_with_capture', acc.loads_with_accessorial,
      'approved_or_included', acc.approved_count,
      'denied', acc.denied_count,
      'awaiting_decision', acc.awaiting_decision_count,
      'sample_size', agg.completed_count,
      'capture_rate', CASE WHEN agg.completed_count >= 10
        THEN round(acc.loads_with_accessorial::numeric / agg.completed_count, 4) END,
      'insufficient_sample', agg.completed_count < 10),
    'paperwork', jsonb_build_object(
      'completed_loads', agg.completed_count,
      'pod_recorded', agg.paperwork_count,
      'sample_size', agg.completed_count,
      'rate', CASE WHEN agg.completed_count >= 10
        THEN round(agg.paperwork_count::numeric / agg.completed_count, 4) END,
      'insufficient_sample', agg.completed_count < 10),
    'retention', jsonb_build_object(
      'drivers_with_completed_loads', drv.driver_count,
      'repeat_drivers', drv.repeat_driver_count,
      'active_relationships', rel.active_relationships,
      'sample_size', drv.driver_count,
      'repeat_share', CASE WHEN drv.driver_count >= 5
        THEN round(drv.repeat_driver_count::numeric / drv.driver_count, 4) END,
      'insufficient_sample', drv.driver_count < 5),
    'reviews', jsonb_build_object(
      'count', rev.review_count,
      'sample_size', rev.review_count,
      'average_rating', CASE WHEN rev.review_count >= 3
        THEN round(rev.avg_rating, 2) END,
      -- Verified anonymous driver score: same verified reviews, score
      -- only at 3+ reviews, count and date range always shown.
      'driver_score', CASE WHEN rev.review_count >= 3
        THEN round(rev.avg_rating, 2) END,
      'driver_score_threshold', 3,
      'review_date_from', rev.review_date_from,
      'review_date_to', rev.review_date_to,
      'insufficient_sample', rev.review_count < 3,
      'items', COALESCE((
        SELECT jsonb_agg(jsonb_build_object(
          'id', dr.id, 'rating', dr.rating, 'body', dr.body,
          'is_anonymous', dr.is_anonymous,
          'display_name', CASE WHEN dr.is_anonymous THEN NULL
                               ELSE dr.display_name_snapshot END,
          'dispatcher_response', dr.dispatcher_response,
          'responded_at', dr.responded_at,
          'original_rating', dr.original_rating,
          'original_body', dr.original_body,
          'driver_updated_at', dr.driver_updated_at,
          'resolved_at', dr.resolved_at,
          'created_at', dr.created_at,
          'source', 'Verified dispatch relationship on HaulTrackerPro')
          ORDER BY dr.created_at DESC)
        FROM (SELECT * FROM public.dispatcher_reviews
              WHERE recruiter_id = _recruiter_id AND moderation_status IN ('visible','flagged')
              ORDER BY created_at DESC LIMIT 20) dr), '[]'::jsonb))
  )
  FROM agg, acc, drv, rel, rev;
$function$;
REVOKE ALL ON FUNCTION public.dispatcher_proof_metrics(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatcher_proof_metrics(uuid) TO service_role;

-- Resolve a proof profile from slug and/or share token. Returns the
-- recruiter_id only when the page is published or the token matches an
-- enabled share link. Internal.
CREATE OR REPLACE FUNCTION public.dispatcher_proof_resolve(_slug text, _token text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
  SELECT p.recruiter_id
  FROM public.dispatcher_proof_profiles p
  WHERE (NULLIF(btrim(COALESCE(_slug,'')),'') IS NULL
         OR p.share_slug = lower(btrim(_slug)))
    AND (
      (p.is_public AND p.share_slug IS NOT NULL
        AND p.share_slug = lower(btrim(COALESCE(_slug,''))))
      OR (p.share_enabled AND p.share_token_hash IS NOT NULL
        AND NULLIF(btrim(COALESCE(_token,'')),'') IS NOT NULL
        AND p.share_token_hash = encode(digest(btrim(_token), 'sha256'), 'hex'))
    )
  LIMIT 1;
$function$;
REVOKE ALL ON FUNCTION public.dispatcher_proof_resolve(text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatcher_proof_resolve(text,text) TO service_role;

-- ---------------------------------------------------------------------------
-- Owner/staff read: full metrics + settings (never the token hash) +
-- moderation view of reviews (anonymous stays anonymous).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_dispatcher_proof_owner(_recruiter_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _p public.dispatcher_proof_profiles%ROWTYPE; _company text;
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT public.current_user_has_recruiter_permission(
          _recruiter_id, 'loads_view'::public.recruiter_workspace_permission) THEN
    RAISE EXCEPTION 'dispatcher_proof_not_authorized' USING ERRCODE='42501';
  END IF;
  SELECT * INTO _p FROM public.dispatcher_proof_profiles
   WHERE recruiter_id = _recruiter_id;
  SELECT company_name INTO _company FROM public.recruiter_profiles
   WHERE id = _recruiter_id;
  RETURN jsonb_build_object(
    'company_name', _company,
    'is_owner', public.is_recruiter_workspace_owner(_recruiter_id),
    'settings', jsonb_build_object(
      'is_public', COALESCE(_p.is_public, false),
      'share_slug', _p.share_slug,
      'share_enabled', COALESCE(_p.share_enabled, false),
      'has_share_link', COALESCE(_p.share_enabled, false)
        AND _p.share_token_hash IS NOT NULL,
      'headline', _p.headline,
      'sections', COALESCE(_p.sections, '{}'::jsonb),
      'show_location', COALESCE(_p.show_location, false),
      'show_dot_mc', COALESCE(_p.show_dot_mc, false)),
    'metrics', public.dispatcher_proof_metrics(_recruiter_id),
    'moderation_reviews', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', dr.id, 'rating', dr.rating, 'body', dr.body,
        'is_anonymous', dr.is_anonymous,
        'display_name', CASE WHEN dr.is_anonymous THEN NULL
                             ELSE dr.display_name_snapshot END,
        'moderation_status', dr.moderation_status,
        'report_count', dr.report_count,
        'dispatcher_response', dr.dispatcher_response,
        'original_rating', dr.original_rating,
        'original_body', dr.original_body,
        'driver_updated_at', dr.driver_updated_at,
        'resolved_at', dr.resolved_at,
        'created_at', dr.created_at) ORDER BY dr.created_at DESC)
      FROM public.dispatcher_reviews dr WHERE dr.recruiter_id = _recruiter_id),
      '[]'::jsonb));
END $function$;

-- ---------------------------------------------------------------------------
-- Owner-only settings update. Sections are whitelisted; slug is validated
-- and cannot collide. Turning is_public on requires a slug.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.update_dispatcher_proof_settings(
  _recruiter_id uuid, _is_public boolean, _share_slug text, _headline text,
  _sections jsonb, _show_location boolean, _show_dot_mc boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _slug text := NULLIF(lower(btrim(COALESCE(_share_slug,''))),'');
        _clean jsonb; _row public.dispatcher_proof_profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT public.is_recruiter_workspace_owner(_recruiter_id) THEN
    RAISE EXCEPTION 'dispatcher_proof_not_authorized' USING ERRCODE='42501';
  END IF;
  IF _slug IS NOT NULL AND (_slug !~ '^[a-z0-9][a-z0-9-]{2,47}$'
     OR _slug IN ('admin','api','auth','dashboard','dispatch','login',
                  'proof','recruiter','settings','support')) THEN
    RAISE EXCEPTION 'dispatcher_proof_bad_slug' USING ERRCODE='22023';
  END IF;
  IF COALESCE(_is_public,false) AND _slug IS NULL THEN
    RAISE EXCEPTION 'dispatcher_proof_slug_required' USING ERRCODE='22023';
  END IF;
  IF char_length(COALESCE(_headline,'')) > 160 THEN
    RAISE EXCEPTION 'dispatcher_proof_bad_headline' USING ERRCODE='22023';
  END IF;
  SELECT COALESCE(jsonb_object_agg(k, COALESCE((_sections ->> k)::boolean, false)),
                  '{}'::jsonb)
    INTO _clean
    FROM unnest(ARRAY['volume','completion','acceptance','accessorials',
                      'paperwork','retention','reviews']) AS k;
  BEGIN
    INSERT INTO public.dispatcher_proof_profiles (
      recruiter_id, is_public, share_slug, headline, sections,
      show_location, show_dot_mc, updated_by_user_id, updated_at)
    VALUES (_recruiter_id, COALESCE(_is_public,false), _slug,
      NULLIF(btrim(COALESCE(_headline,'')),''), _clean,
      COALESCE(_show_location,false), COALESCE(_show_dot_mc,false),
      auth.uid(), now())
    ON CONFLICT (recruiter_id) DO UPDATE SET
      is_public = EXCLUDED.is_public, share_slug = EXCLUDED.share_slug,
      headline = EXCLUDED.headline, sections = EXCLUDED.sections,
      show_location = EXCLUDED.show_location,
      show_dot_mc = EXCLUDED.show_dot_mc,
      updated_by_user_id = auth.uid(), updated_at = now()
    RETURNING * INTO _row;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'dispatcher_proof_slug_taken' USING ERRCODE='23505';
  END;
  RETURN jsonb_build_object('ok', true, 'is_public', _row.is_public,
    'share_slug', _row.share_slug, 'sections', _row.sections,
    'share_enabled', _row.share_enabled);
END $function$;

-- Owner-only share link create/regenerate. The raw token is returned once;
-- only its hash is stored. Regenerating kills the previous link.
CREATE OR REPLACE FUNCTION public.rotate_dispatcher_proof_share_link(_recruiter_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _token text := encode(gen_random_bytes(24), 'hex');
        _row public.dispatcher_proof_profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT public.is_recruiter_workspace_owner(_recruiter_id) THEN
    RAISE EXCEPTION 'dispatcher_proof_not_authorized' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.dispatcher_proof_profiles (
    recruiter_id, share_token_hash, share_enabled, updated_by_user_id, updated_at)
  VALUES (_recruiter_id, encode(digest(_token,'sha256'),'hex'), true,
          auth.uid(), now())
  ON CONFLICT (recruiter_id) DO UPDATE SET
    share_token_hash = EXCLUDED.share_token_hash, share_enabled = true,
    updated_by_user_id = auth.uid(), updated_at = now()
  RETURNING * INTO _row;
  RETURN jsonb_build_object('ok', true, 'share_token', _token,
    'share_slug', _row.share_slug, 'share_enabled', true);
END $function$;

-- Owner-only revoke: the old link stops working immediately.
CREATE OR REPLACE FUNCTION public.revoke_dispatcher_proof_share_link(_recruiter_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT public.is_recruiter_workspace_owner(_recruiter_id) THEN
    RAISE EXCEPTION 'dispatcher_proof_not_authorized' USING ERRCODE='42501';
  END IF;
  UPDATE public.dispatcher_proof_profiles
     SET share_enabled = false, share_token_hash = NULL,
         updated_by_user_id = auth.uid(), updated_at = now()
   WHERE recruiter_id = _recruiter_id;
  RETURN jsonb_build_object('ok', true, 'share_enabled', false);
END $function$;

-- ---------------------------------------------------------------------------
-- Public/share read: only the sections the dispatcher turned on, aggregate
-- only. Returns NULL when private, revoked, or the token does not match.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_dispatcher_proof_public(
  _slug text DEFAULT NULL, _token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _recruiter uuid; _p public.dispatcher_proof_profiles%ROWTYPE;
        _company public.recruiter_profiles%ROWTYPE;
        _metrics jsonb; _key text;
BEGIN
  _recruiter := public.dispatcher_proof_resolve(_slug, _token);
  IF _recruiter IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO _p FROM public.dispatcher_proof_profiles
   WHERE recruiter_id = _recruiter;
  SELECT * INTO _company FROM public.recruiter_profiles WHERE id = _recruiter;
  IF _company.id IS NULL OR _company.status = 'suspended' THEN RETURN NULL; END IF;
  _metrics := public.dispatcher_proof_metrics(_recruiter);
  FOREACH _key IN ARRAY ARRAY['volume','completion','acceptance',
      'accessorials','paperwork','retention','reviews'] LOOP
    IF COALESCE((_p.sections ->> _key)::boolean, false) IS NOT TRUE THEN
      _metrics := _metrics - _key;
    END IF;
  END LOOP;
  RETURN jsonb_build_object(
    'company_name', _company.company_name,
    'headline', _p.headline,
    'location', CASE WHEN _p.show_location
      THEN NULLIF(btrim(concat_ws(', ', _company.company_city,
                                  _company.company_state)), '') END,
    'dot_number', CASE WHEN _p.show_dot_mc THEN _company.dot_number END,
    'mc_number', CASE WHEN _p.show_dot_mc THEN _company.mc_number END,
    'dot_mc_verified', _p.show_dot_mc
      AND _company.dot_mc_verification_status = 'verified',
    'sections', _p.sections,
    'metrics', _metrics);
END $function$;

-- ---------------------------------------------------------------------------
-- Driver review submit/edit: verified dispatch relationship with at least
-- one completed load. Anonymous by default; a name is snapshotted only
-- when the driver chooses to show it. Editing never resets moderation.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_dispatcher_review(
  _relationship_id uuid, _rating integer, _body text,
  _is_anonymous boolean DEFAULT true)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _uid uuid := auth.uid();
        _rel public.carrier_driver_relationships%ROWTYPE;
        _row public.dispatcher_reviews%ROWTYPE; _name text;
BEGIN
  IF _uid IS NULL OR _relationship_id IS NULL OR _rating NOT BETWEEN 1 AND 5
     OR length(btrim(COALESCE(_body,''))) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'dispatcher_review_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO _rel FROM public.carrier_driver_relationships
   WHERE id = _relationship_id AND driver_user_id = _uid;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'dispatcher_review_not_authorized' USING ERRCODE='42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.loads l
                 WHERE l.carrier_driver_relationship_id = _rel.id
                   AND l.status <> 'cancelled'
                   AND (l.status = 'completed'
                     OR l.lifecycle_stage IN ('delivered','pod_uploaded'))) THEN
    RAISE EXCEPTION 'dispatcher_review_requires_completed_load'
      USING ERRCODE='P0001';
  END IF;
  IF COALESCE(_is_anonymous, true) IS NOT TRUE THEN
    SELECT display_name INTO _name FROM public.profiles WHERE user_id = _uid;
  END IF;
  INSERT INTO public.dispatcher_reviews (
    recruiter_id, relationship_id, driver_user_id, rating, body,
    original_rating, original_body,
    is_anonymous, display_name_snapshot)
  VALUES (_rel.recruiter_id, _rel.id, _uid, _rating, btrim(_body),
          _rating, btrim(_body),
          COALESCE(_is_anonymous, true),
          CASE WHEN COALESCE(_is_anonymous, true) THEN NULL ELSE _name END)
  ON CONFLICT (relationship_id) DO UPDATE SET
    rating = EXCLUDED.rating, body = EXCLUDED.body,
    is_anonymous = EXCLUDED.is_anonymous,
    display_name_snapshot = EXCLUDED.display_name_snapshot,
    -- Original review is preserved forever; edits are labelled.
    driver_updated_at = now(),
    updated_at = now()
  RETURNING * INTO _row;
  RETURN jsonb_build_object('id', _row.id, 'rating', _row.rating,
    'is_anonymous', _row.is_anonymous,
    'moderation_status', _row.moderation_status);
END $function$;

-- Signed-in driver: am I eligible to review this dispatcher, and what did
-- I already write? Resolved by slug/token so no recruiter id is exposed.
CREATE OR REPLACE FUNCTION public.my_dispatcher_review_state(
  _slug text DEFAULT NULL, _token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _recruiter uuid; _rel public.carrier_driver_relationships%ROWTYPE;
        _review public.dispatcher_reviews%ROWTYPE; _eligible boolean;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('signed_in', false, 'eligible', false);
  END IF;
  _recruiter := public.dispatcher_proof_resolve(_slug, _token);
  IF _recruiter IS NULL THEN
    RETURN jsonb_build_object('signed_in', true, 'eligible', false);
  END IF;
  SELECT * INTO _rel FROM public.carrier_driver_relationships
   WHERE recruiter_id = _recruiter AND driver_user_id = auth.uid()
   ORDER BY created_at DESC LIMIT 1;
  IF _rel.id IS NULL THEN
    RETURN jsonb_build_object('signed_in', true, 'eligible', false);
  END IF;
  _eligible := EXISTS (SELECT 1 FROM public.loads l
    WHERE l.carrier_driver_relationship_id = _rel.id
      AND l.status <> 'cancelled'
      AND (l.status = 'completed'
        OR l.lifecycle_stage IN ('delivered','pod_uploaded')));
  SELECT * INTO _review FROM public.dispatcher_reviews
   WHERE relationship_id = _rel.id;
  RETURN jsonb_build_object('signed_in', true, 'eligible', _eligible,
    'relationship_id', CASE WHEN _eligible THEN _rel.id END,
    'review', CASE WHEN _review.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', _review.id,
      'rating', _review.rating, 'body', _review.body,
      'original_rating', _review.original_rating,
      'original_body', _review.original_body,
      'driver_updated_at', _review.driver_updated_at,
      'resolved_at', _review.resolved_at,
      'has_dispatcher_response', _review.dispatcher_response IS NOT NULL,
      'is_anonymous', _review.is_anonymous,
      'moderation_status', _review.moderation_status) END);
END $function$;

-- Dispatcher respond (owner or loads_dispatch staff). Respond only:
-- there is deliberately no delete path for the dispatcher.
CREATE OR REPLACE FUNCTION public.respond_to_dispatcher_review(
  _review_id uuid, _response text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _row public.dispatcher_reviews%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _review_id IS NULL
     OR length(btrim(COALESCE(_response,''))) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'dispatcher_review_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO _row FROM public.dispatcher_reviews WHERE id = _review_id;
  IF NOT FOUND OR NOT (
       public.is_recruiter_workspace_owner(_row.recruiter_id)
       OR public.current_user_has_recruiter_permission(
            _row.recruiter_id, 'loads_dispatch'::public.recruiter_workspace_permission)
     ) THEN
    RAISE EXCEPTION 'dispatcher_review_not_authorized' USING ERRCODE='42501';
  END IF;
  UPDATE public.dispatcher_reviews
     SET dispatcher_response = btrim(_response), responded_at = now(),
         responded_by_user_id = auth.uid(), updated_at = now()
   WHERE id = _review_id RETURNING * INTO _row;
  RETURN jsonb_build_object('id', _row.id,
    'dispatcher_response', _row.dispatcher_response,
    'moderation_status', _row.moderation_status);
END $function$;

-- Report a review: flags it for moderation. The review stays visible
-- until a moderator hides it; reporting alone never deletes anything.
CREATE OR REPLACE FUNCTION public.report_dispatcher_review(_review_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _row public.dispatcher_reviews%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _review_id IS NULL THEN
    RAISE EXCEPTION 'dispatcher_review_invalid' USING ERRCODE='22023';
  END IF;
  UPDATE public.dispatcher_reviews
     SET report_count = report_count + 1,
         moderation_status = CASE WHEN moderation_status = 'visible'
                                  THEN 'flagged' ELSE moderation_status END,
         updated_at = now()
   WHERE id = _review_id AND driver_user_id <> auth.uid()
   RETURNING * INTO _row;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'dispatcher_review_not_authorized' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('id', _row.id,
    'moderation_status', _row.moderation_status);
END $function$;

-- Resolution-only driver update: after a dispatcher response or claimed
-- resolution, ONLY the driver who wrote the review can change the
-- rating/body or mark it resolved. The dispatcher/company can respond,
-- never edit, delete, or change the score. The original review is
-- preserved and the update is labelled with its date. The driver score
-- recomputes from the current driver-set rating.
CREATE OR REPLACE FUNCTION public.update_dispatcher_review_resolution(
  _review_id uuid, _rating integer DEFAULT NULL, _body text DEFAULT NULL,
  _mark_resolved boolean DEFAULT false, _is_anonymous boolean DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _row public.dispatcher_reviews%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _review_id IS NULL
     OR (_rating IS NOT NULL AND _rating NOT BETWEEN 1 AND 5)
     OR (_body IS NOT NULL AND length(btrim(_body)) NOT BETWEEN 1 AND 2000) THEN
    RAISE EXCEPTION 'dispatcher_review_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO _row FROM public.dispatcher_reviews WHERE id = _review_id;
  -- Author driver only. Company/dispatcher accounts fail here even with
  -- workspace permissions: they can respond, never edit the score.
  IF NOT FOUND OR _row.driver_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'dispatcher_review_not_authorized' USING ERRCODE='42501';
  END IF;
  UPDATE public.dispatcher_reviews SET
    rating = COALESCE(_rating, rating),
    body = COALESCE(NULLIF(btrim(COALESCE(_body,'')),''), body),
    is_anonymous = COALESCE(_is_anonymous, is_anonymous),
    display_name_snapshot = CASE WHEN COALESCE(_is_anonymous, is_anonymous)
      THEN NULL ELSE display_name_snapshot END,
    resolved_at = CASE WHEN COALESCE(_mark_resolved,false)
                       THEN COALESCE(resolved_at, now()) ELSE resolved_at END,
    driver_updated_at = now(),
    updated_at = now()
   WHERE id = _review_id RETURNING * INTO _row;
  RETURN jsonb_build_object('id', _row.id, 'rating', _row.rating,
    'original_rating', _row.original_rating,
    'driver_updated_at', _row.driver_updated_at,
    'resolved_at', _row.resolved_at,
    'moderation_status', _row.moderation_status);
END $function$;

REVOKE ALL ON FUNCTION public.get_dispatcher_proof_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_dispatcher_proof_owner(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.update_dispatcher_proof_settings(uuid,boolean,text,text,jsonb,boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_dispatcher_proof_settings(uuid,boolean,text,text,jsonb,boolean,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.rotate_dispatcher_proof_share_link(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_dispatcher_proof_share_link(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.revoke_dispatcher_proof_share_link(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_dispatcher_proof_share_link(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.get_dispatcher_proof_public(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_dispatcher_proof_public(text,text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_dispatcher_review(uuid,integer,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_dispatcher_review(uuid,integer,text,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.my_dispatcher_review_state(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_dispatcher_review_state(text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.respond_to_dispatcher_review(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_dispatcher_review(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.report_dispatcher_review(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_dispatcher_review(uuid) TO authenticated;

REVOKE ALL ON FUNCTION public.update_dispatcher_review_resolution(uuid,integer,text,boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_dispatcher_review_resolution(uuid,integer,text,boolean,boolean) TO authenticated;
