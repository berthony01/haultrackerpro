-- Driver Report Card (Bert lock Dec 18/19, 2026, queue item 13).
-- Driver-owned proof. Additive and idempotent. NOT applied live by this task.
--
-- Anti-blacklist core, enforced server-side:
-- * The report card belongs to the driver. Private by default. Nothing is
--   shared with any company except what the driver turns on for their own
--   share link / public slug page. There are no company-to-company hidden
--   notes, no do-not-hire flags, and no ranking or leaderboard anywhere.
-- * Ratings only from a verified relationship: a completed dispatched load
--   (carrier_driver_relationships + loads) or a verified hire
--   (opportunity_applications.status = 'hired'). Every rating is tied to
--   that load or hire record, dated, and the rating company is always
--   identified to the driver. No anonymous-to-driver ratings.
-- * Categories are exactly: communication, safety, reliability, paperwork,
--   professionalism. A category score shows only at 3+ eligible verified
--   ratings, always with count and date range. Below that the score is
--   NULL ("not enough verified ratings yet"). No invented scores.
-- * The driver sees every rating, who gave it, when, and the factual
--   basis. The driver can dispute any rating with a factual correction
--   note. While a dispute is under review the rating is excluded from
--   category scores, and "disputed by driver" plus the driver note show
--   wherever the rating shows. The company can respond with facts; it can
--   never edit or delete the dispute or the rating. Moderation outcome is
--   visible to the driver. An upheld dispute hides the rating from scores
--   and from the shared page permanently; the driver still sees it.
-- * Ratings expire from scores 12 months after they are given and then
--   show to the driver as expired history, with the expiry date on each
--   rating. Expired ratings never show on the shared page.
-- * Bonus criteria are transparent and locked: category, threshold,
--   amount and dates are shown to the driver in plain words, the period
--   must start in the future, and the snapshot can never be edited after
--   creation (no moving goalposts). HaulTrackerPro tracks only; any bonus
--   is paid externally by the company and is not guaranteed.
-- * Free for every verified driver. No Driver Pro or paid-plan check
--   exists in any report-card path.

-- ---------------------------------------------------------------------------
-- Driver share settings (token stored only as a sha256 hash)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.driver_report_card_profiles (
  driver_user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  is_public boolean NOT NULL DEFAULT false,
  share_slug text NULL,
  share_token_hash text NULL,
  share_enabled boolean NOT NULL DEFAULT false,
  headline text NULL CHECK (headline IS NULL OR char_length(headline) <= 160),
  -- Section visibility. Empty object = nothing shared. Keys are whitelisted
  -- in the update RPC: the five categories plus rating_details.
  sections jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(sections) = 'object'),
  show_name boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT driver_report_card_profiles_slug_shape
    CHECK (share_slug IS NULL OR share_slug ~ '^[a-z0-9][a-z0-9-]{2,47}$')
);
CREATE UNIQUE INDEX IF NOT EXISTS driver_report_card_profiles_slug_uidx
  ON public.driver_report_card_profiles (share_slug) WHERE share_slug IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS driver_report_card_profiles_token_uidx
  ON public.driver_report_card_profiles (share_token_hash)
  WHERE share_token_hash IS NOT NULL;
REVOKE ALL ON public.driver_report_card_profiles FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.driver_report_card_profiles TO service_role;
ALTER TABLE public.driver_report_card_profiles ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Verified category ratings. One row per category per basis record:
-- one rating set per completed dispatched load, or one per verified hire
-- per calendar quarter. The company is snapshotted so the driver always
-- knows who rated them, even if the company profile later changes.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.driver_report_ratings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  driver_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  relationship_id uuid NULL
    REFERENCES public.carrier_driver_relationships(id) ON DELETE SET NULL,
  load_id uuid NULL REFERENCES public.loads(id) ON DELETE SET NULL,
  application_id uuid NULL
    REFERENCES public.opportunity_applications(id) ON DELETE SET NULL,
  basis_type text NOT NULL CHECK (basis_type IN ('dispatched_load','verified_hire')),
  category text NOT NULL CHECK (category IN
    ('communication','safety','reliability','paperwork','professionalism')),
  score integer NOT NULL CHECK (score BETWEEN 1 AND 5),
  factual_basis text NOT NULL
    CHECK (length(btrim(factual_basis)) BETWEEN 1 AND 2000),
  company_name_snapshot text NOT NULL,
  rated_by_user_id uuid NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '12 months'),
  dispute_status text NOT NULL DEFAULT 'none'
    CHECK (dispute_status IN ('none','open','company_responded','upheld','rejected')),
  dispute_note text NULL
    CHECK (dispute_note IS NULL OR length(btrim(dispute_note)) BETWEEN 1 AND 2000),
  disputed_at timestamptz NULL,
  company_response text NULL
    CHECK (company_response IS NULL OR length(btrim(company_response)) BETWEEN 1 AND 2000),
  company_responded_at timestamptz NULL,
  company_responded_by_user_id uuid NULL,
  moderation_status text NOT NULL DEFAULT 'visible'
    CHECK (moderation_status IN ('visible','hidden')),
  moderation_outcome text NULL CHECK (moderation_outcome IS NULL
    OR moderation_outcome IN ('dispute_upheld','dispute_rejected')),
  moderation_note text NULL
    CHECK (moderation_note IS NULL OR char_length(moderation_note) <= 1000),
  moderated_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT driver_report_ratings_basis_shape CHECK (
    (basis_type = 'dispatched_load' AND load_id IS NOT NULL
      AND relationship_id IS NOT NULL AND application_id IS NULL)
    OR (basis_type = 'verified_hire' AND application_id IS NOT NULL
      AND load_id IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS driver_report_ratings_load_category_uidx
  ON public.driver_report_ratings (load_id, category) WHERE load_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS driver_report_ratings_hire_quarter_uidx
  ON public.driver_report_ratings
    (application_id, category, (date_trunc('quarter', created_at AT TIME ZONE 'UTC')))
  WHERE application_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS driver_report_ratings_driver_idx
  ON public.driver_report_ratings (driver_user_id, category, created_at DESC);
CREATE INDEX IF NOT EXISTS driver_report_ratings_company_idx
  ON public.driver_report_ratings (recruiter_id, created_at DESC);
REVOKE ALL ON public.driver_report_ratings FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.driver_report_ratings TO service_role;
ALTER TABLE public.driver_report_ratings ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- Transparent bonus criteria. Locked snapshot: no update RPC exists, and
-- a trigger refuses edits from any signed-in non-admin account, so the
-- goalposts cannot move after the driver has seen the terms.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.driver_bonus_criteria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  driver_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN
    ('communication','safety','reliability','paperwork','professionalism')),
  threshold_score numeric(3,2) NOT NULL CHECK (threshold_score BETWEEN 1 AND 5),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  period_start date NOT NULL,
  period_end date NOT NULL CHECK (period_end >= period_start),
  plain_terms text NOT NULL CHECK (length(btrim(plain_terms)) BETWEEN 1 AND 2000),
  company_name_snapshot text NOT NULL,
  snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  status text NOT NULL DEFAULT 'locked' CHECK (status IN ('locked')),
  created_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS driver_bonus_criteria_driver_idx
  ON public.driver_bonus_criteria (driver_user_id, period_start DESC);
CREATE INDEX IF NOT EXISTS driver_bonus_criteria_company_idx
  ON public.driver_bonus_criteria (recruiter_id, period_start DESC);
REVOKE ALL ON public.driver_bonus_criteria FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.driver_bonus_criteria TO service_role;
ALTER TABLE public.driver_bonus_criteria ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.driver_bonus_criteria_locked_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
BEGIN
  -- Admin/service repair writes are not blocked; everyone else can never
  -- edit or delete locked criteria. There is deliberately no update path.
  IF auth.uid() IS NOT NULL AND NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'driver_bonus_criteria_locked' USING ERRCODE='42501';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $function$;
REVOKE ALL ON FUNCTION public.driver_bonus_criteria_locked_guard()
  FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_driver_bonus_criteria_locked
  ON public.driver_bonus_criteria;
CREATE TRIGGER trg_driver_bonus_criteria_locked
  BEFORE UPDATE OR DELETE ON public.driver_bonus_criteria
  FOR EACH ROW EXECUTE FUNCTION public.driver_bonus_criteria_locked_guard();

-- ---------------------------------------------------------------------------
-- Internal category aggregates. Eligible = visible, not expired, and not
-- under dispute review (open / company_responded) or upheld. Score is
-- NULL below 3 eligible ratings. Counts and date range always show.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.driver_report_card_categories(_driver_user_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
  SELECT COALESCE(jsonb_object_agg(c.category, jsonb_build_object(
    'category', c.category,
    'score', CASE WHEN agg.eligible_count >= 3
      THEN round(agg.avg_score, 2) END,
    'threshold', 3,
    'eligible_count', agg.eligible_count,
    'total_count', agg.total_count,
    'disputed_count', agg.disputed_count,
    'expired_count', agg.expired_count,
    'insufficient_sample', agg.eligible_count < 3,
    'date_from', agg.date_from,
    'date_to', agg.date_to)), '{}'::jsonb)
  FROM unnest(ARRAY['communication','safety','reliability','paperwork',
                    'professionalism']) AS c(category)
  CROSS JOIN LATERAL (
    SELECT
      count(*) FILTER (WHERE eligible) AS eligible_count,
      count(*) AS total_count,
      count(*) FILTER (WHERE dispute_status IN ('open','company_responded'))
        AS disputed_count,
      count(*) FILTER (WHERE expires_at <= now()) AS expired_count,
      avg(score) FILTER (WHERE eligible) AS avg_score,
      (min(created_at) FILTER (WHERE eligible))::date AS date_from,
      (max(created_at) FILTER (WHERE eligible))::date AS date_to
    FROM (
      SELECT r.*,
        (r.moderation_status = 'visible' AND r.expires_at > now()
         AND r.dispute_status IN ('none','rejected')) AS eligible
      FROM public.driver_report_ratings r
      WHERE r.driver_user_id = _driver_user_id AND r.category = c.category
    ) x
  ) agg;
$function$;
REVOKE ALL ON FUNCTION public.driver_report_card_categories(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.driver_report_card_categories(uuid) TO service_role;

-- One rating as JSON. The rating company is always named: there is no
-- anonymous-to-driver mode, and the dispute note travels with the rating.
CREATE OR REPLACE FUNCTION public.driver_report_rating_json(
  r public.driver_report_ratings)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
  SELECT jsonb_build_object(
    'id', r.id, 'category', r.category, 'score', r.score,
    'factual_basis', r.factual_basis,
    'company_name', r.company_name_snapshot,
    'basis_type', r.basis_type,
    'basis_label', CASE r.basis_type
      WHEN 'dispatched_load' THEN 'Verified dispatched load on HaulTrackerPro'
      ELSE 'Verified hire on HaulTrackerPro' END,
    'created_at', r.created_at, 'expires_at', r.expires_at,
    'is_expired', r.expires_at <= now(),
    'dispute_status', r.dispute_status,
    'dispute_note', r.dispute_note, 'disputed_at', r.disputed_at,
    'company_response', r.company_response,
    'company_responded_at', r.company_responded_at,
    'moderation_status', r.moderation_status,
    'moderation_outcome', r.moderation_outcome,
    'moderation_note', r.moderation_note,
    'moderated_at', r.moderated_at);
$function$;
REVOKE ALL ON FUNCTION public.driver_report_rating_json(public.driver_report_ratings)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.driver_report_rating_json(public.driver_report_ratings)
  TO service_role;

-- Bonus criteria with the driver's own progress: eligible ratings from
-- that company, in that category, inside the locked period.
CREATE OR REPLACE FUNCTION public.driver_bonus_criteria_json(
  b public.driver_bonus_criteria)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
  SELECT jsonb_build_object(
    'id', b.id, 'recruiter_id', b.recruiter_id,
    'driver_user_id', b.driver_user_id,
    'company_name', b.company_name_snapshot,
    'category', b.category, 'threshold_score', b.threshold_score,
    'amount', b.amount, 'currency', b.currency,
    'period_start', b.period_start, 'period_end', b.period_end,
    'plain_terms', b.plain_terms, 'status', b.status,
    'snapshot', b.snapshot, 'created_at', b.created_at,
    'progress', (
      SELECT jsonb_build_object(
        'rating_count', count(*),
        'current_average', CASE WHEN count(*) > 0
          THEN round(avg(r.score)::numeric, 2) END,
        'threshold_met', count(*) > 0
          AND avg(r.score) >= b.threshold_score)
      FROM public.driver_report_ratings r
      WHERE r.driver_user_id = b.driver_user_id
        AND r.recruiter_id = b.recruiter_id
        AND r.category = b.category
        AND r.moderation_status = 'visible'
        AND r.dispute_status IN ('none','rejected')
        AND r.created_at >= b.period_start::timestamptz
        AND r.created_at < (b.period_end + 1)::timestamptz));
$function$;
REVOKE ALL ON FUNCTION public.driver_bonus_criteria_json(public.driver_bonus_criteria)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.driver_bonus_criteria_json(public.driver_bonus_criteria)
  TO service_role;

-- Resolve a share profile from slug and/or token. Internal.
CREATE OR REPLACE FUNCTION public.driver_report_card_resolve(_slug text, _token text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
  SELECT p.driver_user_id
  FROM public.driver_report_card_profiles p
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
REVOKE ALL ON FUNCTION public.driver_report_card_resolve(text,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.driver_report_card_resolve(text,text) TO service_role;

-- ---------------------------------------------------------------------------
-- Driver read: the full card. Every rating with who gave it, when, the
-- factual basis, expiry, dispute and moderation state, plus bonuses.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_driver_report_card()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _uid uuid := auth.uid();
        _p public.driver_report_card_profiles%ROWTYPE; _name text;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'driver_report_card_not_authorized' USING ERRCODE='42501';
  END IF;
  SELECT * INTO _p FROM public.driver_report_card_profiles
   WHERE driver_user_id = _uid;
  SELECT display_name INTO _name FROM public.profiles WHERE user_id = _uid;
  RETURN jsonb_build_object(
    'driver_name', _name,
    'threshold', 3, 'expiry_months', 12,
    'settings', jsonb_build_object(
      'is_public', COALESCE(_p.is_public, false),
      'share_slug', _p.share_slug,
      'share_enabled', COALESCE(_p.share_enabled, false),
      'has_share_link', COALESCE(_p.share_enabled, false)
        AND _p.share_token_hash IS NOT NULL,
      'headline', _p.headline,
      'sections', COALESCE(_p.sections, '{}'::jsonb),
      'show_name', COALESCE(_p.show_name, false)),
    'categories', public.driver_report_card_categories(_uid),
    'ratings', COALESCE((
      SELECT jsonb_agg(public.driver_report_rating_json(r)
             ORDER BY r.created_at DESC)
      FROM public.driver_report_ratings r WHERE r.driver_user_id = _uid),
      '[]'::jsonb),
    'bonuses', COALESCE((
      SELECT jsonb_agg(public.driver_bonus_criteria_json(b)
             ORDER BY b.period_start DESC, b.created_at DESC)
      FROM public.driver_bonus_criteria b WHERE b.driver_user_id = _uid),
      '[]'::jsonb));
END $function$;

-- Driver-only share settings. Sections whitelisted; publishing needs a slug.
CREATE OR REPLACE FUNCTION public.update_my_driver_report_card_settings(
  _is_public boolean, _share_slug text, _headline text,
  _sections jsonb, _show_name boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _uid uuid := auth.uid();
        _slug text := NULLIF(lower(btrim(COALESCE(_share_slug,''))),'');
        _clean jsonb; _row public.driver_report_card_profiles%ROWTYPE;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'driver_report_card_not_authorized' USING ERRCODE='42501';
  END IF;
  IF _slug IS NOT NULL AND (_slug !~ '^[a-z0-9][a-z0-9-]{2,47}$'
     OR _slug IN ('admin','api','auth','dashboard','dispatch','driver',
                  'login','proof','recruiter','settings','support')) THEN
    RAISE EXCEPTION 'driver_report_card_bad_slug' USING ERRCODE='22023';
  END IF;
  IF COALESCE(_is_public,false) AND _slug IS NULL THEN
    RAISE EXCEPTION 'driver_report_card_slug_required' USING ERRCODE='22023';
  END IF;
  IF char_length(COALESCE(_headline,'')) > 160 THEN
    RAISE EXCEPTION 'driver_report_card_bad_headline' USING ERRCODE='22023';
  END IF;
  SELECT COALESCE(jsonb_object_agg(k, COALESCE((_sections ->> k)::boolean, false)),
                  '{}'::jsonb)
    INTO _clean
    FROM unnest(ARRAY['communication','safety','reliability','paperwork',
                      'professionalism','rating_details']) AS k;
  BEGIN
    INSERT INTO public.driver_report_card_profiles (
      driver_user_id, is_public, share_slug, headline, sections, show_name,
      updated_at)
    VALUES (_uid, COALESCE(_is_public,false), _slug,
      NULLIF(btrim(COALESCE(_headline,'')),''), _clean,
      COALESCE(_show_name,false), now())
    ON CONFLICT (driver_user_id) DO UPDATE SET
      is_public = EXCLUDED.is_public, share_slug = EXCLUDED.share_slug,
      headline = EXCLUDED.headline, sections = EXCLUDED.sections,
      show_name = EXCLUDED.show_name, updated_at = now()
    RETURNING * INTO _row;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'driver_report_card_slug_taken' USING ERRCODE='23505';
  END;
  RETURN jsonb_build_object('ok', true, 'is_public', _row.is_public,
    'share_slug', _row.share_slug, 'sections', _row.sections,
    'share_enabled', _row.share_enabled);
END $function$;

-- Driver-only share link create/regenerate. Raw token returned once;
-- only its hash is stored. Regenerating kills the previous link and QR.
CREATE OR REPLACE FUNCTION public.rotate_my_driver_report_card_share_link()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _uid uuid := auth.uid();
        _token text := encode(gen_random_bytes(24), 'hex');
        _row public.driver_report_card_profiles%ROWTYPE;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'driver_report_card_not_authorized' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.driver_report_card_profiles (
    driver_user_id, share_token_hash, share_enabled, updated_at)
  VALUES (_uid, encode(digest(_token,'sha256'),'hex'), true, now())
  ON CONFLICT (driver_user_id) DO UPDATE SET
    share_token_hash = EXCLUDED.share_token_hash, share_enabled = true,
    updated_at = now()
  RETURNING * INTO _row;
  RETURN jsonb_build_object('ok', true, 'share_token', _token,
    'share_slug', _row.share_slug, 'share_enabled', true);
END $function$;

-- Driver-only revoke: the old link and every printed QR stop working.
CREATE OR REPLACE FUNCTION public.revoke_my_driver_report_card_share_link()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'driver_report_card_not_authorized' USING ERRCODE='42501';
  END IF;
  UPDATE public.driver_report_card_profiles
     SET share_enabled = false, share_token_hash = NULL, updated_at = now()
   WHERE driver_user_id = auth.uid();
  RETURN jsonb_build_object('ok', true, 'share_enabled', false);
END $function$;

-- ---------------------------------------------------------------------------
-- Public/share read: only the sections the driver turned on. Expired and
-- moderation-hidden ratings never show. Disputed ratings that show carry
-- "disputed by driver" and the driver note. NULL when private/revoked.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_driver_report_card_public(
  _slug text DEFAULT NULL, _token text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _driver uuid; _p public.driver_report_card_profiles%ROWTYPE;
        _categories jsonb; _key text; _name text;
BEGIN
  _driver := public.driver_report_card_resolve(_slug, _token);
  IF _driver IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO _p FROM public.driver_report_card_profiles
   WHERE driver_user_id = _driver;
  _categories := public.driver_report_card_categories(_driver);
  FOREACH _key IN ARRAY ARRAY['communication','safety','reliability',
      'paperwork','professionalism'] LOOP
    IF COALESCE((_p.sections ->> _key)::boolean, false) IS NOT TRUE THEN
      _categories := _categories - _key;
    END IF;
  END LOOP;
  IF _p.show_name THEN
    SELECT display_name INTO _name FROM public.profiles
     WHERE user_id = _driver;
  END IF;
  RETURN jsonb_build_object(
    'driver_name', CASE WHEN _p.show_name
      THEN COALESCE(NULLIF(btrim(_name),''), 'Verified driver')
      ELSE 'Verified driver' END,
    'headline', _p.headline,
    'sections', _p.sections,
    'threshold', 3, 'expiry_months', 12,
    'categories', _categories,
    'ratings', CASE WHEN COALESCE((_p.sections ->> 'rating_details')::boolean,
                                  false)
      THEN COALESCE((
        SELECT jsonb_agg(public.driver_report_rating_json(r)
               ORDER BY r.created_at DESC)
        FROM (SELECT * FROM public.driver_report_ratings
              WHERE driver_user_id = _driver
                AND moderation_status = 'visible'
                AND expires_at > now()
                AND COALESCE((_p.sections ->> category)::boolean, false)
              ORDER BY created_at DESC LIMIT 50) r), '[]'::jsonb)
      ELSE '[]'::jsonb END);
END $function$;

-- ---------------------------------------------------------------------------
-- Company rating submission. Owner or loads_dispatch staff only, and only
-- against a real record: a completed dispatched load for this driver, or
-- a verified hire of this driver. _ratings maps category -> score 1..5.
-- The driver is told exactly which company rated them; there is no
-- anonymous mode and no way to rate a driver you never worked with.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.submit_driver_report_card_rating(
  _recruiter_id uuid, _driver_user_id uuid, _ratings jsonb,
  _factual_basis text, _load_id uuid DEFAULT NULL,
  _application_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _uid uuid := auth.uid(); _company text; _owner uuid;
        _relationship uuid; _basis text; _key text; _value text;
        _inserted integer := 0;
BEGIN
  IF _uid IS NULL OR _recruiter_id IS NULL OR _driver_user_id IS NULL
     OR _ratings IS NULL OR jsonb_typeof(_ratings) <> 'object'
     OR length(btrim(COALESCE(_factual_basis,''))) NOT BETWEEN 1 AND 2000
     OR (_load_id IS NULL) = (_application_id IS NULL) THEN
    RAISE EXCEPTION 'driver_report_rating_invalid' USING ERRCODE='22023';
  END IF;
  IF NOT (public.is_recruiter_workspace_owner(_recruiter_id)
       OR public.current_user_has_recruiter_permission(_recruiter_id,
            'loads_dispatch'::public.recruiter_workspace_permission)) THEN
    RAISE EXCEPTION 'driver_report_rating_not_authorized' USING ERRCODE='42501';
  END IF;
  SELECT company_name, user_id INTO _company, _owner
    FROM public.recruiter_profiles WHERE id = _recruiter_id;
  IF _company IS NULL OR _driver_user_id = _uid OR _driver_user_id = _owner THEN
    RAISE EXCEPTION 'driver_report_rating_not_authorized' USING ERRCODE='42501';
  END IF;
  IF _load_id IS NOT NULL THEN
    SELECT r.id INTO _relationship
      FROM public.loads l
      JOIN public.carrier_driver_relationships r
        ON r.id = l.carrier_driver_relationship_id
     WHERE l.id = _load_id AND r.recruiter_id = _recruiter_id
       AND r.driver_user_id = _driver_user_id
       AND l.status <> 'cancelled'
       AND (l.status = 'completed'
         OR l.lifecycle_stage IN ('delivered','pod_uploaded'));
    IF _relationship IS NULL THEN
      RAISE EXCEPTION 'driver_report_rating_requires_completed_load'
        USING ERRCODE='P0001';
    END IF;
    _basis := 'dispatched_load';
  ELSE
    IF NOT EXISTS (SELECT 1 FROM public.opportunity_applications oa
                   WHERE oa.id = _application_id
                     AND oa.recruiter_id = _recruiter_id
                     AND oa.driver_user_id = _driver_user_id
                     AND oa.status = 'hired') THEN
      RAISE EXCEPTION 'driver_report_rating_requires_verified_hire'
        USING ERRCODE='P0001';
    END IF;
    _basis := 'verified_hire';
  END IF;
  FOR _key, _value IN SELECT * FROM jsonb_each_text(_ratings) LOOP
    IF _key NOT IN ('communication','safety','reliability','paperwork',
                    'professionalism')
       OR _value !~ '^[1-5]$' THEN
      RAISE EXCEPTION 'driver_report_rating_invalid' USING ERRCODE='22023';
    END IF;
  END LOOP;
  BEGIN
    INSERT INTO public.driver_report_ratings (
      driver_user_id, recruiter_id, relationship_id, load_id, application_id,
      basis_type, category, score, factual_basis, company_name_snapshot,
      rated_by_user_id, expires_at)
    SELECT _driver_user_id, _recruiter_id, _relationship, _load_id,
      _application_id, _basis, kv.key, kv.value::integer,
      btrim(_factual_basis), _company, _uid, now() + interval '12 months'
    FROM jsonb_each_text(_ratings) kv;
    GET DIAGNOSTICS _inserted = ROW_COUNT;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'driver_report_rating_already_rated' USING ERRCODE='23505';
  END;
  IF _inserted = 0 THEN
    RAISE EXCEPTION 'driver_report_rating_invalid' USING ERRCODE='22023';
  END IF;
  RETURN jsonb_build_object('ok', true, 'ratings_saved', _inserted,
    'basis_type', _basis, 'company_name', _company,
    'expires_at', now() + interval '12 months');
END $function$;

-- Company entry point data: drivers this company actually worked with
-- (completed dispatched loads or verified hires), with the exact record
-- a new rating would attach to. Owner or loads_dispatch staff only.
CREATE OR REPLACE FUNCTION public.list_driver_report_card_eligible_drivers(
  _recruiter_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT (public.is_recruiter_workspace_owner(_recruiter_id)
       OR public.current_user_has_recruiter_permission(_recruiter_id,
            'loads_dispatch'::public.recruiter_workspace_permission)) THEN
    RAISE EXCEPTION 'driver_report_rating_not_authorized' USING ERRCODE='42501';
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(entry ORDER BY entry ->> 'driver_name')
    FROM (
      SELECT jsonb_build_object(
        'driver_user_id', d.driver_user_id,
        'driver_name', COALESCE(NULLIF(btrim(p.display_name),''), 'Verified driver'),
        'basis_type', 'dispatched_load',
        'load_id', d.load_id, 'application_id', NULL,
        'completed_loads', d.completed_loads,
        'latest_completed_at', d.latest_at) AS entry
      FROM (
        SELECT r.driver_user_id,
          -- Prefer the newest completed load that has not been rated yet,
          -- so a company is never pointed at an already-rated load.
          (array_agg(l.id ORDER BY (rl.load_id IS NOT NULL),
                     l.created_at DESC, l.id DESC))[1] AS load_id,
          count(*) AS completed_loads, max(l.created_at) AS latest_at
        FROM public.loads l
        JOIN public.carrier_driver_relationships r
          ON r.id = l.carrier_driver_relationship_id
        LEFT JOIN (SELECT DISTINCT load_id FROM public.driver_report_ratings
                   WHERE load_id IS NOT NULL) rl ON rl.load_id = l.id
        WHERE r.recruiter_id = _recruiter_id AND l.status <> 'cancelled'
          AND (l.status = 'completed'
            OR l.lifecycle_stage IN ('delivered','pod_uploaded'))
        GROUP BY r.driver_user_id
      ) d
      LEFT JOIN public.profiles p ON p.user_id = d.driver_user_id
      UNION ALL
      SELECT jsonb_build_object(
        'driver_user_id', oa.driver_user_id,
        'driver_name', COALESCE(NULLIF(btrim(p.display_name),''), 'Verified driver'),
        'basis_type', 'verified_hire',
        'load_id', NULL, 'application_id', oa.id,
        'completed_loads', 0, 'latest_completed_at', oa.updated_at)
      FROM public.opportunity_applications oa
      LEFT JOIN public.profiles p ON p.user_id = oa.driver_user_id
      WHERE oa.recruiter_id = _recruiter_id AND oa.status = 'hired'
        AND NOT EXISTS (
          SELECT 1 FROM public.loads l
          JOIN public.carrier_driver_relationships r
            ON r.id = l.carrier_driver_relationship_id
          WHERE r.recruiter_id = _recruiter_id
            AND r.driver_user_id = oa.driver_user_id
            AND l.status <> 'cancelled'
            AND (l.status = 'completed'
              OR l.lifecycle_stage IN ('delivered','pod_uploaded')))
    ) entries), '[]'::jsonb);
END $function$;

-- Ratings this company gave, including disputes it must answer. A company
-- sees only its own ratings, never another company's.
CREATE OR REPLACE FUNCTION public.list_my_company_driver_report_ratings(
  _recruiter_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT (public.is_recruiter_workspace_owner(_recruiter_id)
       OR public.current_user_has_recruiter_permission(_recruiter_id,
            'loads_dispatch'::public.recruiter_workspace_permission)) THEN
    RAISE EXCEPTION 'driver_report_rating_not_authorized' USING ERRCODE='42501';
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(
      public.driver_report_rating_json(r) || jsonb_build_object(
        'driver_user_id', r.driver_user_id,
        'driver_name', COALESCE(NULLIF(btrim(p.display_name),''), 'Verified driver'))
      ORDER BY r.created_at DESC)
    FROM (SELECT * FROM public.driver_report_ratings
          WHERE recruiter_id = _recruiter_id
          ORDER BY created_at DESC LIMIT 100) r
    LEFT JOIN public.profiles p ON p.user_id = r.driver_user_id),
    '[]'::jsonb);
END $function$;

-- ---------------------------------------------------------------------------
-- Driver dispute: factual correction note on own rating. Excluded from
-- scores while under review. Re-disputing after a rejected outcome is
-- allowed with a new note; an upheld dispute is final.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.dispute_driver_report_rating(
  _rating_id uuid, _note text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _row public.driver_report_ratings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _rating_id IS NULL
     OR length(btrim(COALESCE(_note,''))) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'driver_report_dispute_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO _row FROM public.driver_report_ratings WHERE id = _rating_id;
  IF NOT FOUND OR _row.driver_user_id <> auth.uid()
     OR _row.dispute_status = 'upheld' THEN
    RAISE EXCEPTION 'driver_report_dispute_not_authorized' USING ERRCODE='42501';
  END IF;
  UPDATE public.driver_report_ratings SET
    dispute_status = 'open', dispute_note = btrim(_note),
    disputed_at = now(), moderation_outcome = NULL, moderation_note = NULL,
    moderated_at = NULL, updated_at = now()
   WHERE id = _rating_id RETURNING * INTO _row;
  RETURN public.driver_report_rating_json(_row);
END $function$;

-- Company response to a dispute: facts only. This can never edit or
-- delete the driver dispute note or the rating itself.
CREATE OR REPLACE FUNCTION public.respond_to_driver_report_dispute(
  _rating_id uuid, _response text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _row public.driver_report_ratings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _rating_id IS NULL
     OR length(btrim(COALESCE(_response,''))) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'driver_report_dispute_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO _row FROM public.driver_report_ratings WHERE id = _rating_id;
  IF NOT FOUND OR _row.dispute_status NOT IN ('open','company_responded')
     OR NOT (public.is_recruiter_workspace_owner(_row.recruiter_id)
       OR public.current_user_has_recruiter_permission(_row.recruiter_id,
            'loads_dispatch'::public.recruiter_workspace_permission)) THEN
    RAISE EXCEPTION 'driver_report_dispute_not_authorized' USING ERRCODE='42501';
  END IF;
  UPDATE public.driver_report_ratings SET
    company_response = btrim(_response), company_responded_at = now(),
    company_responded_by_user_id = auth.uid(),
    dispute_status = 'company_responded', updated_at = now()
   WHERE id = _rating_id RETURNING * INTO _row;
  RETURN public.driver_report_rating_json(_row);
END $function$;

-- Moderation outcome, admin only, visible to the driver. Upheld hides
-- the rating from scores and the shared page; rejected returns it to
-- scores with the driver note and outcome still shown.
CREATE OR REPLACE FUNCTION public.admin_moderate_driver_report_dispute(
  _rating_id uuid, _outcome text, _note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _row public.driver_report_ratings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'driver_report_dispute_not_authorized' USING ERRCODE='42501';
  END IF;
  IF _rating_id IS NULL
     OR COALESCE(_outcome,'') NOT IN ('dispute_upheld','dispute_rejected')
     OR char_length(COALESCE(_note,'')) > 1000 THEN
    RAISE EXCEPTION 'driver_report_dispute_invalid' USING ERRCODE='22023';
  END IF;
  UPDATE public.driver_report_ratings SET
    dispute_status = CASE WHEN _outcome = 'dispute_upheld'
                          THEN 'upheld' ELSE 'rejected' END,
    moderation_status = CASE WHEN _outcome = 'dispute_upheld'
                             THEN 'hidden' ELSE 'visible' END,
    moderation_outcome = _outcome,
    moderation_note = NULLIF(btrim(COALESCE(_note,'')),''),
    moderated_at = now(), updated_at = now()
   WHERE id = _rating_id
     AND dispute_status IN ('open','company_responded')
   RETURNING * INTO _row;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'driver_report_dispute_not_open' USING ERRCODE='P0001';
  END IF;
  RETURN public.driver_report_rating_json(_row);
END $function$;

-- ---------------------------------------------------------------------------
-- Bonus criteria: company sets terms for a driver it actually worked
-- with, period starting in the future, snapshot locked at creation.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_driver_bonus_criteria(
  _recruiter_id uuid, _driver_user_id uuid, _category text,
  _threshold_score numeric, _amount numeric,
  _period_start date, _period_end date, _plain_terms text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _uid uuid := auth.uid(); _company text; _owner uuid;
        _row public.driver_bonus_criteria%ROWTYPE;
BEGIN
  IF _uid IS NULL OR _recruiter_id IS NULL OR _driver_user_id IS NULL
     OR COALESCE(_category,'') NOT IN ('communication','safety','reliability',
                                        'paperwork','professionalism')
     OR _threshold_score IS NULL OR _threshold_score NOT BETWEEN 1 AND 5
     OR _amount IS NULL OR _amount <= 0
     OR _period_start IS NULL OR _period_end IS NULL
     OR _period_end < _period_start
     OR length(btrim(COALESCE(_plain_terms,''))) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'driver_bonus_criteria_invalid' USING ERRCODE='22023';
  END IF;
  -- Terms must reach the driver before the period starts.
  IF _period_start <= current_date THEN
    RAISE EXCEPTION 'driver_bonus_period_must_start_in_future'
      USING ERRCODE='22023';
  END IF;
  IF NOT (public.is_recruiter_workspace_owner(_recruiter_id)
       OR public.current_user_has_recruiter_permission(_recruiter_id,
            'loads_dispatch'::public.recruiter_workspace_permission)) THEN
    RAISE EXCEPTION 'driver_bonus_criteria_not_authorized' USING ERRCODE='42501';
  END IF;
  SELECT company_name, user_id INTO _company, _owner
    FROM public.recruiter_profiles WHERE id = _recruiter_id;
  IF _company IS NULL OR _driver_user_id = _uid OR _driver_user_id = _owner THEN
    RAISE EXCEPTION 'driver_bonus_criteria_not_authorized' USING ERRCODE='42501';
  END IF;
  -- Only for a driver this company actually worked with.
  IF NOT EXISTS (
    SELECT 1 FROM public.loads l
    JOIN public.carrier_driver_relationships r
      ON r.id = l.carrier_driver_relationship_id
    WHERE r.recruiter_id = _recruiter_id
      AND r.driver_user_id = _driver_user_id AND l.status <> 'cancelled'
      AND (l.status = 'completed'
        OR l.lifecycle_stage IN ('delivered','pod_uploaded'))
  ) AND NOT EXISTS (
    SELECT 1 FROM public.opportunity_applications oa
    WHERE oa.recruiter_id = _recruiter_id
      AND oa.driver_user_id = _driver_user_id AND oa.status = 'hired'
  ) THEN
    RAISE EXCEPTION 'driver_bonus_requires_verified_relationship'
      USING ERRCODE='P0001';
  END IF;
  INSERT INTO public.driver_bonus_criteria (
    recruiter_id, driver_user_id, category, threshold_score, amount,
    period_start, period_end, plain_terms, company_name_snapshot,
    snapshot, created_by_user_id)
  VALUES (_recruiter_id, _driver_user_id, _category, _threshold_score,
    _amount, _period_start, _period_end, btrim(_plain_terms), _company,
    jsonb_build_object(
      'category', _category, 'threshold_score', _threshold_score,
      'amount', _amount, 'currency', 'USD',
      'period_start', _period_start, 'period_end', _period_end,
      'plain_terms', btrim(_plain_terms), 'company_name', _company,
      'locked_at', now(),
      'payment_note', 'HaulTrackerPro tracks progress only. Any bonus is paid externally by the company and is not guaranteed.'),
    _uid)
  RETURNING * INTO _row;
  RETURN public.driver_bonus_criteria_json(_row);
END $function$;

CREATE OR REPLACE FUNCTION public.list_my_company_driver_bonus_criteria(
  _recruiter_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT (public.is_recruiter_workspace_owner(_recruiter_id)
       OR public.current_user_has_recruiter_permission(_recruiter_id,
            'loads_dispatch'::public.recruiter_workspace_permission)) THEN
    RAISE EXCEPTION 'driver_bonus_criteria_not_authorized' USING ERRCODE='42501';
  END IF;
  RETURN COALESCE((
    SELECT jsonb_agg(public.driver_bonus_criteria_json(b)
           ORDER BY b.period_start DESC, b.created_at DESC)
    FROM public.driver_bonus_criteria b WHERE b.recruiter_id = _recruiter_id),
    '[]'::jsonb);
END $function$;

REVOKE ALL ON FUNCTION public.get_my_driver_report_card() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_driver_report_card() TO authenticated;
REVOKE ALL ON FUNCTION public.update_my_driver_report_card_settings(boolean,text,text,jsonb,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_driver_report_card_settings(boolean,text,text,jsonb,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.rotate_my_driver_report_card_share_link() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_my_driver_report_card_share_link() TO authenticated;
REVOKE ALL ON FUNCTION public.revoke_my_driver_report_card_share_link() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_my_driver_report_card_share_link() TO authenticated;
REVOKE ALL ON FUNCTION public.get_driver_report_card_public(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_driver_report_card_public(text,text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.submit_driver_report_card_rating(uuid,uuid,jsonb,text,uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_driver_report_card_rating(uuid,uuid,jsonb,text,uuid,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.list_driver_report_card_eligible_drivers(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_driver_report_card_eligible_drivers(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.list_my_company_driver_report_ratings(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_company_driver_report_ratings(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.dispute_driver_report_rating(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispute_driver_report_rating(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.respond_to_driver_report_dispute(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_driver_report_dispute(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_moderate_driver_report_dispute(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_moderate_driver_report_dispute(uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.create_driver_bonus_criteria(uuid,uuid,text,numeric,numeric,date,date,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_driver_bonus_criteria(uuid,uuid,text,numeric,numeric,date,date,text) TO authenticated;
REVOKE ALL ON FUNCTION public.list_my_company_driver_bonus_criteria(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_my_company_driver_bonus_criteria(uuid) TO authenticated;
