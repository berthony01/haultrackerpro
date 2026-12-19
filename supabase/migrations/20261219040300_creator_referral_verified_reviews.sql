-- Creator referral marketplace (basic) + verified hire anonymous milestone
-- reviews (Bert locked Dec 18/19, 2026). Additive and idempotent.
--
-- Truth locks:
-- * HaulTrackerPro does not process or guarantee referral payments. A
--   payout is only "marked paid externally" by the recruiter and then
--   confirmed or flagged by the referrer (existing confirm flow).
-- * Creator credit reuses the existing share_ref attribution chain:
--   tracked link -> applicant referral consent -> driver_referrals row
--   with locked bonus terms snapshot. No consent, no credited referral.
-- * Reviews exist only after a real hire on HaulTrackerPro. Nothing is
--   seeded or fabricated. Anonymous is the default. The company can
--   respond and appeal; it can never edit or delete a review or change
--   a score. Only moderation can hide one, and a reported review stays
--   visible until moderation acts.
-- * Recruiter Score and Company Score are separate, never blended.
--   Each needs 3+ verified milestone reviews (30/60/90/exit) before a
--   score shows; below that the count and date range show with
--   "not enough verified driver reviews yet". No driver names in scores.
-- * After a company response or claimed resolution, only the driver who
--   wrote the review can update it or mark it resolved. The original is
--   preserved and scores recompute from the driver's current ratings.

-- =====================================================================
-- 1. Creator referral profiles
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.creator_referral_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name text NOT NULL
    CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 80),
  handle text NOT NULL
    CHECK (handle ~ '^[a-z0-9][a-z0-9_-]{2,29}$'),
  bio text CHECK (bio IS NULL OR char_length(bio) <= 500),
  status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused')),
  disclosure_accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT creator_referral_profiles_handle_unique UNIQUE (handle),
  CONSTRAINT creator_referral_profiles_active_disclosure_chk
    CHECK (status <> 'active' OR disclosure_accepted_at IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_creator_referral_profiles_status
  ON public.creator_referral_profiles (status, updated_at DESC);
ALTER TABLE public.creator_referral_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.creator_referral_profiles FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.creator_referral_profiles TO service_role;

-- Tag credited referrals that came through an active creator profile.
ALTER TABLE public.driver_referrals
  ADD COLUMN IF NOT EXISTS source_kind text NOT NULL DEFAULT 'driver'
    CHECK (source_kind IN ('driver', 'creator')),
  ADD COLUMN IF NOT EXISTS creator_handle_snapshot text;
CREATE INDEX IF NOT EXISTS idx_driver_referrals_creator
  ON public.driver_referrals (referring_driver_id, source_kind, status);

-- =====================================================================
-- 2. Anti-fraud guard on credited referrals
--    Runs last among BEFORE INSERT triggers (trg_zz_*) so recruiter_id
--    has already been corrected from the opportunity.
--    Share-link path (referred_driver_user_id set): a self-referral, a
--    company-owner referral, or a second credited referral for the same
--    driver + opportunity is silently not credited, so the driver's
--    application itself never fails because of referral attribution.
--    Manual path (contact-only referral): owner referrals are refused
--    out loud. Consent stays required on every path.
-- =====================================================================
CREATE OR REPLACE FUNCTION public.creator_referral_antifraud_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _creator public.creator_referral_profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin(auth.uid())
     AND COALESCE(NEW.consent_confirmed, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Referral credit requires consent.'
      USING ERRCODE = '42501';
  END IF;

  -- Admin/service repair writes are not blocked; they are only tagged.
  IF auth.uid() IS NULL OR public.is_admin(auth.uid()) THEN
    SELECT * INTO _creator
      FROM public.creator_referral_profiles
     WHERE user_id = NEW.referring_driver_id AND status = 'active';
    IF FOUND THEN
      NEW.source_kind := 'creator';
      NEW.creator_handle_snapshot :=
        COALESCE(NEW.creator_handle_snapshot, _creator.handle);
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.referred_driver_user_id IS NOT NULL
     AND NEW.referred_driver_user_id = NEW.referring_driver_id THEN
    RETURN NULL; -- self-referral: never credited
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.recruiter_profiles rp
     WHERE rp.id = NEW.recruiter_id
       AND rp.user_id = NEW.referring_driver_id
  ) THEN
    IF NEW.referred_driver_user_id IS NOT NULL THEN
      RETURN NULL; -- company owner cannot earn referral credit on own job
    END IF;
    RAISE EXCEPTION 'You cannot earn a referral bonus on your own company opportunity.'
      USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' AND NEW.referred_driver_user_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.driver_referrals dr
     WHERE dr.opportunity_id = NEW.opportunity_id
       AND dr.referred_driver_user_id = NEW.referred_driver_user_id
       AND dr.referring_driver_id <> NEW.referring_driver_id
       AND dr.status <> 'closed_not_hired'
  ) THEN
    RETURN NULL; -- one credited referral per driver + opportunity
  END IF;

  SELECT * INTO _creator
    FROM public.creator_referral_profiles
   WHERE user_id = NEW.referring_driver_id AND status = 'active';
  IF FOUND THEN
    NEW.source_kind := 'creator';
    NEW.creator_handle_snapshot := COALESCE(NEW.creator_handle_snapshot, _creator.handle);
  ELSE
    NEW.source_kind := 'driver';
    NEW.creator_handle_snapshot := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.creator_referral_antifraud_guard()
  FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_zz_creator_referral_antifraud ON public.driver_referrals;
CREATE TRIGGER trg_zz_creator_referral_antifraud
  BEFORE INSERT OR UPDATE OF referring_driver_id, referred_driver_user_id,
    recruiter_id, opportunity_id, consent_confirmed
  ON public.driver_referrals
  FOR EACH ROW EXECUTE FUNCTION public.creator_referral_antifraud_guard();

-- =====================================================================
-- 3. Creator profile + dashboard + marketplace RPCs
-- =====================================================================
CREATE OR REPLACE FUNCTION public.upsert_my_creator_referral_profile(
  _display_name text,
  _handle text,
  _bio text DEFAULT NULL,
  _status text DEFAULT 'active',
  _disclosure_accepted boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _clean_handle text := lower(btrim(COALESCE(_handle, '')));
  _existing public.creator_referral_profiles%ROWTYPE;
  _row public.creator_referral_profiles%ROWTYPE;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'creator_not_authorized' USING ERRCODE = '42501';
  END IF;
  IF char_length(btrim(COALESCE(_display_name, ''))) NOT BETWEEN 1 AND 80
     OR _clean_handle !~ '^[a-z0-9][a-z0-9_-]{2,29}$'
     OR char_length(COALESCE(_bio, '')) > 500
     OR COALESCE(_status, 'active') NOT IN ('active', 'paused')
     OR _clean_handle IN ('admin', 'support', 'official', 'haultrackerpro',
                          'haultracker', 'moderator', 'system', 'verified') THEN
    RAISE EXCEPTION 'creator_profile_invalid' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO _existing FROM public.creator_referral_profiles WHERE user_id = _uid;
  IF COALESCE(_status, 'active') = 'active'
     AND COALESCE(_disclosure_accepted, false) IS NOT TRUE
     AND _existing.disclosure_accepted_at IS NULL THEN
    RAISE EXCEPTION 'creator_disclosure_required' USING ERRCODE = '22023';
  END IF;
  BEGIN
    INSERT INTO public.creator_referral_profiles AS p
      (user_id, display_name, handle, bio, status, disclosure_accepted_at)
    VALUES (
      _uid, btrim(_display_name), _clean_handle,
      NULLIF(btrim(COALESCE(_bio, '')), ''),
      COALESCE(_status, 'active'),
      CASE WHEN COALESCE(_disclosure_accepted, false) THEN now() END
    )
    ON CONFLICT (user_id) DO UPDATE SET
      display_name = EXCLUDED.display_name,
      handle = EXCLUDED.handle,
      bio = EXCLUDED.bio,
      status = EXCLUDED.status,
      disclosure_accepted_at = COALESCE(p.disclosure_accepted_at,
                                         EXCLUDED.disclosure_accepted_at),
      updated_at = now()
    RETURNING * INTO _row;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'creator_handle_taken' USING ERRCODE = '23505';
  END;
  RETURN to_jsonb(_row);
END $$;
REVOKE ALL ON FUNCTION public.upsert_my_creator_referral_profile(text, text, text, text, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_my_creator_referral_profile(text, text, text, text, boolean)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.my_creator_referral_dashboard()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _result jsonb;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'creator_not_authorized' USING ERRCODE = '42501';
  END IF;
  SELECT jsonb_build_object(
    'profile', (
      SELECT to_jsonb(p) FROM public.creator_referral_profiles p
       WHERE p.user_id = _uid
    ),
    'stats', jsonb_build_object(
      'attributed_applications', (
        SELECT count(*) FROM public.opportunity_applications oa
         WHERE oa.share_ref_user_id = _uid),
      'credited_referrals', (
        SELECT count(*) FROM public.driver_referrals dr
         WHERE dr.referring_driver_id = _uid),
      'creator_referrals', (
        SELECT count(*) FROM public.driver_referrals dr
         WHERE dr.referring_driver_id = _uid AND dr.source_kind = 'creator'),
      'hires', (
        SELECT count(*) FROM public.driver_referrals dr
         WHERE dr.referring_driver_id = _uid
           AND dr.status IN ('hired', 'waiting_period_started',
                             'waiting_period_completed', 'eligible_for_bonus',
                             'marked_paid_externally')),
      'eligible_for_bonus', (
        SELECT count(*) FROM public.driver_referrals dr
         WHERE dr.referring_driver_id = _uid AND dr.status = 'eligible_for_bonus'),
      'marked_paid_externally', (
        SELECT count(*) FROM public.driver_referrals dr
         WHERE dr.referring_driver_id = _uid AND dr.status = 'marked_paid_externally'),
      'payout_pending_confirm', (
        SELECT count(*) FROM public.driver_referrals dr
         WHERE dr.referring_driver_id = _uid
           AND dr.status = 'marked_paid_externally'
           AND dr.referrer_receipt_status = 'pending'),
      'receipt_confirmed', (
        SELECT count(*) FROM public.driver_referrals dr
         WHERE dr.referring_driver_id = _uid
           AND dr.referrer_receipt_status = 'confirmed'),
      'receipt_not_paid', (
        SELECT count(*) FROM public.driver_referrals dr
         WHERE dr.referring_driver_id = _uid
           AND dr.referrer_receipt_status = 'not_paid'),
      'bonus_snapshot_eligible_total', COALESCE((
        SELECT sum(dr.bonus_amount_snapshot) FROM public.driver_referrals dr
         WHERE dr.referring_driver_id = _uid
           AND dr.status IN ('eligible_for_bonus', 'marked_paid_externally')), 0)
    ),
    'recent_referrals', COALESCE((
      SELECT jsonb_agg(item ORDER BY item_created_at DESC)
        FROM (
          SELECT dr.created_at AS item_created_at,
                 jsonb_build_object(
                   'id', dr.id,
                   'opportunity_id', dr.opportunity_id,
                   'opportunity_title', o.title,
                   'company_name', o.company_name,
                   'referred_driver_name', dr.referred_driver_name,
                   'status', dr.status,
                   'source_kind', dr.source_kind,
                   'bonus_amount_snapshot', dr.bonus_amount_snapshot,
                   'bonus_terms_snapshot', dr.bonus_terms_snapshot,
                   'bonus_due_at', dr.bonus_due_at,
                   'paid_marked_at', dr.paid_marked_at,
                   'referrer_receipt_status', dr.referrer_receipt_status,
                   'created_at', dr.created_at
                 ) AS item
            FROM public.driver_referrals dr
            LEFT JOIN public.opportunities o ON o.id = dr.opportunity_id
           WHERE dr.referring_driver_id = _uid
           ORDER BY dr.created_at DESC
           LIMIT 20
        ) recent
    ), '[]'::jsonb)
  ) INTO _result;
  RETURN _result;
END $$;
REVOKE ALL ON FUNCTION public.my_creator_referral_dashboard() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_creator_referral_dashboard() TO authenticated;

-- Marketplace, creator side: approved live jobs whose recruiter turned a
-- referral bonus on. Terms shown are the recruiter's current settings;
-- the locked snapshot is taken when a credited referral is created.
CREATE OR REPLACE FUNCTION public.list_creator_referral_opportunities(
  _limit integer DEFAULT 20
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _result jsonb;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'creator_not_authorized' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(jsonb_agg(item ORDER BY item_bonus DESC NULLS LAST, item_created_at DESC),
                  '[]'::jsonb)
    INTO _result
    FROM (
      SELECT s.bonus_amount AS item_bonus,
             o.created_at AS item_created_at,
             jsonb_build_object(
               'opportunity_id', o.id,
               'title', o.title,
               'company_name', o.company_name,
               'hiring_city', o.hiring_city,
               'hiring_state', o.hiring_state,
               'bonus_amount', s.bonus_amount,
               'payment_trigger', s.payment_trigger,
               'waiting_period_days', s.waiting_period_days,
               'bonus_terms', s.bonus_terms,
               'expires_at', o.expires_at
             ) AS item
        FROM public.opportunities o
        JOIN public.recruiter_referral_settings s
          ON s.recruiter_id = o.recruiter_id AND s.referral_bonus_enabled
        JOIN public.recruiter_profiles rp ON rp.id = o.recruiter_id
       WHERE o.status = 'active'
         AND o.admin_review_status = 'approved'
         AND (o.expires_at IS NULL OR o.expires_at > now())
         AND rp.user_id <> _uid
         AND public.recruiter_profile_can_manage_opportunities(o.recruiter_id)
         AND NOT public.is_qa_fixture_root('recruiter_profile', o.recruiter_id)
       ORDER BY s.bonus_amount DESC NULLS LAST, o.created_at DESC
       LIMIT LEAST(GREATEST(COALESCE(_limit, 20), 1), 50)
    ) listed;
  RETURN _result;
END $$;
REVOKE ALL ON FUNCTION public.list_creator_referral_opportunities(integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_creator_referral_opportunities(integer)
  TO authenticated;

-- Marketplace, company side: active creator profiles with honest counts
-- only. No contact details are exposed; creators pick jobs themselves.
CREATE OR REPLACE FUNCTION public.list_creator_referral_creators(
  _limit integer DEFAULT 30
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _result jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'creator_not_authorized' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(jsonb_agg(item ORDER BY item_hires DESC, item_updated_at DESC),
                  '[]'::jsonb)
    INTO _result
    FROM (
      SELECT COALESCE(h.hires, 0) AS item_hires,
             p.updated_at AS item_updated_at,
             jsonb_build_object(
               'display_name', p.display_name,
               'handle', p.handle,
               'bio', p.bio,
               'credited_referrals', COALESCE(h.credited, 0),
               'hires', COALESCE(h.hires, 0),
               'receipt_confirmed', COALESCE(h.confirmed, 0)
             ) AS item
        FROM public.creator_referral_profiles p
        LEFT JOIN LATERAL (
          SELECT count(*) AS credited,
                 count(*) FILTER (WHERE dr.status IN (
                   'hired', 'waiting_period_started', 'waiting_period_completed',
                   'eligible_for_bonus', 'marked_paid_externally')) AS hires,
                 count(*) FILTER (WHERE dr.referrer_receipt_status = 'confirmed')
                   AS confirmed
            FROM public.driver_referrals dr
           WHERE dr.referring_driver_id = p.user_id
             AND dr.source_kind = 'creator'
        ) h ON true
       WHERE p.status = 'active'
       ORDER BY COALESCE(h.hires, 0) DESC, p.updated_at DESC
       LIMIT LEAST(GREATEST(COALESCE(_limit, 30), 1), 50)
    ) listed;
  RETURN _result;
END $$;
REVOKE ALL ON FUNCTION public.list_creator_referral_creators(integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_creator_referral_creators(integer)
  TO authenticated;

-- =====================================================================
-- 4. Verified hire reviews: milestones, anonymous default, company
--    response, report + moderation. Legacy rows keep milestone
--    'post_hire' so history is never relabeled as a milestone review.
-- =====================================================================
ALTER TABLE public.recruiter_reviews
  ADD COLUMN IF NOT EXISTS milestone text NOT NULL DEFAULT 'post_hire'
    CHECK (milestone IN ('post_hire', '30_day', '60_day', '90_day', 'exit')),
  ADD COLUMN IF NOT EXISTS anonymous boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS display_name_snapshot text,
  ADD COLUMN IF NOT EXISTS hire_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS exit_attested_at timestamptz,
  ADD COLUMN IF NOT EXISTS company_response text
    CHECK (company_response IS NULL
           OR char_length(btrim(company_response)) BETWEEN 1 AND 1000),
  ADD COLUMN IF NOT EXISTS company_responded_at timestamptz,
  ADD COLUMN IF NOT EXISTS company_responded_by uuid,
  ADD COLUMN IF NOT EXISTS moderation_status text NOT NULL DEFAULT 'published'
    CHECK (moderation_status IN ('published', 'reported', 'hidden')),
  ADD COLUMN IF NOT EXISTS report_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_reported_at timestamptz,
  ADD COLUMN IF NOT EXISTS moderation_note text,
  ADD COLUMN IF NOT EXISTS moderated_by uuid,
  ADD COLUMN IF NOT EXISTS moderated_at timestamptz,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS recruiter_rating integer
    CHECK (recruiter_rating IS NULL OR recruiter_rating BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS company_rating integer
    CHECK (company_rating IS NULL OR company_rating BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS original_rating integer
    CHECK (original_rating IS NULL OR original_rating BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS original_recruiter_rating integer
    CHECK (original_recruiter_rating IS NULL
           OR original_recruiter_rating BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS original_company_rating integer
    CHECK (original_company_rating IS NULL
           OR original_company_rating BETWEEN 1 AND 5),
  ADD COLUMN IF NOT EXISTS original_body text,
  ADD COLUMN IF NOT EXISTS driver_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS resolution_status text NOT NULL DEFAULT 'none'
    CHECK (resolution_status IN ('none', 'resolved_by_driver')),
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS company_resolution_claimed_at timestamptz,
  ADD COLUMN IF NOT EXISTS company_resolution_claimed_by uuid,
  ADD COLUMN IF NOT EXISTS moderation_outcome text
    CHECK (moderation_outcome IS NULL
           OR moderation_outcome IN ('under_review', 'kept', 'removed')),
  ADD COLUMN IF NOT EXISTS moderation_reason_category text
    CHECK (moderation_reason_category IS NULL
           OR moderation_reason_category IN ('personal_information',
             'harassment', 'false_claim', 'spam', 'other'));

ALTER TABLE public.recruiter_reviews
  DROP CONSTRAINT IF EXISTS recruiter_reviews_application_id_key;
CREATE UNIQUE INDEX IF NOT EXISTS recruiter_reviews_application_milestone_unique
  ON public.recruiter_reviews (application_id, milestone);
CREATE INDEX IF NOT EXISTS recruiter_reviews_moderation_idx
  ON public.recruiter_reviews (moderation_status, report_count DESC)
  WHERE moderation_status <> 'published';

CREATE TABLE IF NOT EXISTS public.recruiter_review_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  review_id uuid NOT NULL REFERENCES public.recruiter_reviews(id) ON DELETE CASCADE,
  reporter_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL
    CHECK (reason IN ('personal_information', 'harassment', 'false_claim',
                      'spam', 'other')),
  details text CHECK (details IS NULL OR char_length(details) <= 1000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT recruiter_review_reports_once UNIQUE (review_id, reporter_user_id)
);
ALTER TABLE public.recruiter_review_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.recruiter_review_reports FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.recruiter_review_reports TO service_role;
REVOKE ALL ON public.recruiter_reviews FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.recruiter_reviews TO service_role;

-- Hire date basis: the recorded status move to hired, never a guess from
-- application creation. updated_at is only a last-resort fallback for
-- hires recorded before event history existed.
CREATE OR REPLACE FUNCTION public.verified_hire_started_at(_application_id uuid)
RETURNS timestamptz
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT min(ae.created_at) FROM public.application_events ae
      WHERE ae.application_id = _application_id AND ae.event_type = 'hired'),
    (SELECT min(h.changed_at) FROM public.opportunity_application_status_history h
      WHERE h.application_id = _application_id AND h.status = 'hired'),
    (SELECT oa.updated_at FROM public.opportunity_applications oa
      WHERE oa.id = _application_id AND oa.status = 'hired')
  );
$$;
REVOKE ALL ON FUNCTION public.verified_hire_started_at(uuid)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.my_verified_hire_review_status(
  _application_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _app public.opportunity_applications%ROWTYPE;
  _hired_at timestamptz;
BEGIN
  SELECT * INTO _app FROM public.opportunity_applications
   WHERE id = _application_id;
  IF _uid IS NULL OR NOT FOUND OR _app.driver_user_id <> _uid THEN
    RAISE EXCEPTION 'review_not_authorized' USING ERRCODE = '42501';
  END IF;
  _hired_at := public.verified_hire_started_at(_application_id);
  RETURN jsonb_build_object(
    'application_status', _app.status,
    'hire_started_at', _hired_at,
    'milestones', (
      SELECT jsonb_agg(jsonb_build_object(
               'milestone', m.milestone,
               'eligible', _app.status = 'hired' AND (
                 m.milestone = 'exit'
                 OR (_hired_at IS NOT NULL
                     AND now() >= _hired_at + make_interval(days => m.days))),
               'unlock_at', CASE WHEN m.milestone = 'exit' THEN NULL
                                 WHEN _hired_at IS NULL THEN NULL
                                 ELSE _hired_at + make_interval(days => m.days) END,
               'submitted', EXISTS (
                 SELECT 1 FROM public.recruiter_reviews r
                  WHERE r.application_id = _application_id
                    AND r.milestone = m.milestone)
             ) ORDER BY m.sort)
        FROM (VALUES ('30_day', 30, 1), ('60_day', 60, 2),
                     ('90_day', 90, 3), ('exit', 0, 4))
             AS m(milestone, days, sort)
    )
  );
END $$;
REVOKE ALL ON FUNCTION public.my_verified_hire_review_status(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_verified_hire_review_status(uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_verified_hire_review(
  _application_id uuid,
  _milestone text,
  _rating integer,
  _body text,
  _anonymous boolean DEFAULT true,
  _left_company boolean DEFAULT false,
  _recruiter_rating integer DEFAULT NULL,
  _company_rating integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _app public.opportunity_applications%ROWTYPE;
  _hired_at timestamptz;
  _days integer;
  _display_name text;
  _row public.recruiter_reviews%ROWTYPE;
BEGIN
  IF _uid IS NULL OR _rating NOT BETWEEN 1 AND 5
     OR char_length(btrim(COALESCE(_body, ''))) NOT BETWEEN 1 AND 2000
     OR COALESCE(_milestone, '') NOT IN ('30_day', '60_day', '90_day', 'exit')
     OR (_recruiter_rating IS NOT NULL AND _recruiter_rating NOT BETWEEN 1 AND 5)
     OR (_company_rating IS NOT NULL AND _company_rating NOT BETWEEN 1 AND 5) THEN
    RAISE EXCEPTION 'review_invalid' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO _app FROM public.opportunity_applications
   WHERE id = _application_id;
  IF NOT FOUND OR _app.driver_user_id <> _uid THEN
    RAISE EXCEPTION 'review_not_authorized' USING ERRCODE = '42501';
  END IF;
  IF _app.status <> 'hired' THEN
    RAISE EXCEPTION 'review_requires_hire' USING ERRCODE = 'P0001';
  END IF;
  _hired_at := public.verified_hire_started_at(_application_id);
  IF _milestone = 'exit' THEN
    IF COALESCE(_left_company, false) IS NOT TRUE THEN
      RAISE EXCEPTION 'review_exit_attestation_required' USING ERRCODE = '22023';
    END IF;
  ELSE
    _days := split_part(_milestone, '_', 1)::integer;
    IF _hired_at IS NULL OR now() < _hired_at + make_interval(days => _days) THEN
      RAISE EXCEPTION 'review_milestone_not_reached' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  IF COALESCE(_anonymous, true) IS NOT TRUE THEN
    SELECT COALESCE(NULLIF(btrim(dop.full_name), ''),
                    NULLIF(btrim(p.display_name), ''), 'Verified driver')
      INTO _display_name
      FROM public.profiles p
      LEFT JOIN public.driver_opportunity_profiles dop ON dop.user_id = p.user_id
     WHERE p.user_id = _uid
     LIMIT 1;
    _display_name := COALESCE(_display_name, 'Verified driver');
  END IF;
  INSERT INTO public.recruiter_reviews AS r
    (application_id, recruiter_id, driver_user_id, rating, body, milestone,
     anonymous, display_name_snapshot, hire_started_at, exit_attested_at,
     recruiter_rating, company_rating)
  VALUES (
    _app.id, _app.recruiter_id, _uid, _rating, btrim(_body), _milestone,
    COALESCE(_anonymous, true), _display_name, _hired_at,
    CASE WHEN _milestone = 'exit' THEN now() END,
    COALESCE(_recruiter_rating, _rating), COALESCE(_company_rating, _rating)
  )
  ON CONFLICT (application_id, milestone) DO UPDATE SET
    rating = EXCLUDED.rating,
    recruiter_rating = EXCLUDED.recruiter_rating,
    company_rating = EXCLUDED.company_rating,
    body = EXCLUDED.body,
    anonymous = EXCLUDED.anonymous,
    display_name_snapshot = EXCLUDED.display_name_snapshot,
    exit_attested_at = COALESCE(r.exit_attested_at, EXCLUDED.exit_attested_at),
    updated_at = now()
  RETURNING * INTO _row;
  RETURN jsonb_build_object(
    'id', _row.id, 'milestone', _row.milestone, 'rating', _row.rating,
    'recruiter_rating', _row.recruiter_rating,
    'company_rating', _row.company_rating,
    'anonymous', _row.anonymous,
    'author_label', CASE WHEN _row.anonymous THEN 'Anonymous verified hire'
                         ELSE COALESCE(_row.display_name_snapshot, 'Verified driver') END,
    'moderation_status', _row.moderation_status,
    'created_at', _row.created_at, 'updated_at', _row.updated_at);
END $$;
REVOKE ALL ON FUNCTION public.submit_verified_hire_review(uuid, text, integer, text, boolean, boolean, integer, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_verified_hire_review(uuid, text, integer, text, boolean, boolean, integer, integer)
  TO authenticated;

-- Legacy one-review entry point kept for older clients. It writes the
-- 'post_hire' milestone only and can never overwrite a milestone review.
CREATE OR REPLACE FUNCTION public.submit_recruiter_review(
  _application_id uuid, _rating integer, _body text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _app public.opportunity_applications%ROWTYPE;
  _row public.recruiter_reviews%ROWTYPE;
BEGIN
  IF _uid IS NULL OR _rating NOT BETWEEN 1 AND 5
     OR char_length(btrim(COALESCE(_body, ''))) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'review_invalid' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO _app FROM public.opportunity_applications
   WHERE id = _application_id;
  IF NOT FOUND OR _app.driver_user_id <> _uid THEN
    RAISE EXCEPTION 'review_not_authorized' USING ERRCODE = '42501';
  END IF;
  IF _app.status <> 'hired' THEN
    RAISE EXCEPTION 'review_requires_hire' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.recruiter_reviews AS r
    (application_id, recruiter_id, driver_user_id, rating, body, milestone,
     anonymous, hire_started_at)
  VALUES (_app.id, _app.recruiter_id, _uid, _rating, btrim(_body),
          'post_hire', true, public.verified_hire_started_at(_app.id))
  ON CONFLICT (application_id, milestone) DO UPDATE SET
    rating = EXCLUDED.rating, body = EXCLUDED.body, updated_at = now()
  RETURNING * INTO _row;
  RETURN jsonb_build_object('id', _row.id, 'milestone', _row.milestone,
                            'rating', _row.rating, 'anonymous', _row.anonymous,
                            'created_at', _row.created_at);
END $$;
REVOKE ALL ON FUNCTION public.submit_recruiter_review(uuid, integer, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_recruiter_review(uuid, integer, text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.list_recruiter_reviews(_recruiter_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _can_respond boolean;
  _is_admin boolean;
  _result jsonb;
BEGIN
  IF _uid IS NULL OR _recruiter_id IS NULL THEN
    RAISE EXCEPTION 'reviews_not_authorized' USING ERRCODE = '42501';
  END IF;
  _can_respond := public.current_user_has_recruiter_permission(
      _recruiter_id, 'applications_manage_status'::public.recruiter_workspace_permission)
    AND EXISTS (SELECT 1 FROM public.recruiter_profiles rp
                 WHERE rp.id = _recruiter_id AND rp.status <> 'suspended');
  _is_admin := public.is_admin(_uid);
  WITH visible AS (
    SELECT * FROM public.recruiter_reviews r
     WHERE r.recruiter_id = _recruiter_id
       AND r.moderation_status <> 'hidden'
  ),
  scored AS (
    -- Score basis: verified milestone reviews only. Legacy 'post_hire'
    -- reviews stay listed but never move either score.
    SELECT * FROM visible
     WHERE milestone IN ('30_day', '60_day', '90_day', 'exit')
  ),
  rec AS (
    SELECT count(recruiter_rating) AS n,
           avg(recruiter_rating)::numeric AS avg_rating,
           min(created_at) FILTER (WHERE recruiter_rating IS NOT NULL) AS date_from,
           max(created_at) FILTER (WHERE recruiter_rating IS NOT NULL) AS date_to
      FROM scored
  ),
  com AS (
    SELECT count(company_rating) AS n,
           avg(company_rating)::numeric AS avg_rating,
           min(created_at) FILTER (WHERE company_rating IS NOT NULL) AS date_from,
           max(created_at) FILTER (WHERE company_rating IS NOT NULL) AS date_to
      FROM scored
  )
  SELECT jsonb_build_object(
    'count', (SELECT count(*) FROM visible),
    'score_threshold', 3,
    -- Separate scores, never blended. Each is NULL below 3 verified
    -- milestone ratings; count and date range always show.
    'recruiter_score', jsonb_build_object(
      'score', CASE WHEN rec.n >= 3 THEN round(rec.avg_rating, 2) END,
      'review_count', rec.n,
      'threshold', 3,
      'insufficient_sample', rec.n < 3,
      'date_from', rec.date_from,
      'date_to', rec.date_to),
    'company_score', jsonb_build_object(
      'score', CASE WHEN com.n >= 3 THEN round(com.avg_rating, 2) END,
      'review_count', com.n,
      'threshold', 3,
      'insufficient_sample', com.n < 3,
      'date_from', com.date_from,
      'date_to', com.date_to),
    'can_respond', _can_respond,
    'can_moderate', _is_admin,
    'moderation_summary', jsonb_build_object(
      'under_review', (SELECT count(*) FROM public.recruiter_reviews r
                        WHERE r.recruiter_id = _recruiter_id
                          AND r.moderation_outcome = 'under_review'),
      'kept', (SELECT count(*) FROM public.recruiter_reviews r
                WHERE r.recruiter_id = _recruiter_id
                  AND r.moderation_outcome = 'kept'),
      'removed', (SELECT count(*) FROM public.recruiter_reviews r
                   WHERE r.recruiter_id = _recruiter_id
                     AND r.moderation_outcome = 'removed')),
    'reviews', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', r.id,
        'rating', r.rating,
        'recruiter_rating', r.recruiter_rating,
        'company_rating', r.company_rating,
        'body', r.body,
        'milestone', r.milestone,
        'anonymous', r.anonymous,
        'author_label', CASE WHEN r.anonymous THEN 'Anonymous verified hire'
                             ELSE COALESCE(r.display_name_snapshot, 'Verified driver') END,
        'company_response', r.company_response,
        'company_responded_at', r.company_responded_at,
        'company_resolution_claimed_at', r.company_resolution_claimed_at,
        'original_rating', r.original_rating,
        'original_recruiter_rating', r.original_recruiter_rating,
        'original_company_rating', r.original_company_rating,
        'original_body', r.original_body,
        'driver_updated_at', r.driver_updated_at,
        'resolution_status', r.resolution_status,
        'resolved_at', r.resolved_at,
        'moderation_status', CASE WHEN _can_respond OR _is_admin
                                       OR r.driver_user_id = _uid
                                  THEN r.moderation_status END,
        'moderation_outcome', r.moderation_outcome,
        'moderation_reason_category', r.moderation_reason_category,
        'is_mine', r.driver_user_id = _uid,
        'can_report', r.driver_user_id <> _uid AND NOT EXISTS (
          SELECT 1 FROM public.recruiter_review_reports rep
           WHERE rep.review_id = r.id AND rep.reporter_user_id = _uid),
        'created_at', r.created_at,
        'source', 'Verified hire on HaulTrackerPro'
      ) ORDER BY r.created_at DESC)
      FROM visible r), '[]'::jsonb))
  INTO _result
  FROM rec, com;
  RETURN _result;
END $$;
REVOKE ALL ON FUNCTION public.list_recruiter_reviews(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_recruiter_reviews(uuid) TO authenticated;

-- Company response: owner or staff with application-management
-- permission. This updates response fields only; there is no company
-- edit or delete path for the review itself.
CREATE OR REPLACE FUNCTION public.respond_to_recruiter_review(
  _review_id uuid, _response text, _claims_resolution boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _row public.recruiter_reviews%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL
     OR char_length(btrim(COALESCE(_response, ''))) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'review_response_invalid' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO _row FROM public.recruiter_reviews WHERE id = _review_id;
  IF NOT FOUND OR _row.moderation_status = 'hidden' THEN
    RAISE EXCEPTION 'review_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF NOT public.current_user_has_recruiter_permission(
       _row.recruiter_id,
       'applications_manage_status'::public.recruiter_workspace_permission)
     OR EXISTS (SELECT 1 FROM public.recruiter_profiles rp
                 WHERE rp.id = _row.recruiter_id AND rp.status = 'suspended') THEN
    RAISE EXCEPTION 'review_response_not_authorized' USING ERRCODE = '42501';
  END IF;
  UPDATE public.recruiter_reviews
     SET company_response = btrim(_response),
         company_responded_at = now(),
         company_responded_by = auth.uid(),
         company_resolution_claimed_at = CASE
           WHEN COALESCE(_claims_resolution, false) THEN now()
           ELSE company_resolution_claimed_at END,
         company_resolution_claimed_by = CASE
           WHEN COALESCE(_claims_resolution, false) THEN auth.uid()
           ELSE company_resolution_claimed_by END,
         updated_at = now()
   WHERE id = _review_id
   RETURNING * INTO _row;
  RETURN jsonb_build_object('id', _row.id,
                            'company_response', _row.company_response,
                            'company_responded_at', _row.company_responded_at,
                            'company_resolution_claimed_at',
                              _row.company_resolution_claimed_at);
END $$;
REVOKE ALL ON FUNCTION public.respond_to_recruiter_review(uuid, text, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_recruiter_review(uuid, text, boolean)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.report_recruiter_review(
  _review_id uuid, _reason text, _details text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _row public.recruiter_reviews%ROWTYPE;
  _inserted uuid;
  _admin record;
BEGIN
  IF _uid IS NULL
     OR COALESCE(_reason, '') NOT IN ('personal_information', 'harassment',
                                      'false_claim', 'spam', 'other')
     OR char_length(COALESCE(_details, '')) > 1000 THEN
    RAISE EXCEPTION 'review_report_invalid' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO _row FROM public.recruiter_reviews WHERE id = _review_id;
  IF NOT FOUND OR _row.moderation_status = 'hidden' THEN
    RAISE EXCEPTION 'review_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF _row.driver_user_id = _uid THEN
    RAISE EXCEPTION 'review_report_own_review' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.recruiter_review_reports
    (review_id, reporter_user_id, reason, details)
  VALUES (_review_id, _uid, _reason, NULLIF(btrim(COALESCE(_details, '')), ''))
  ON CONFLICT (review_id, reporter_user_id) DO NOTHING
  RETURNING id INTO _inserted;
  IF _inserted IS NULL THEN
    RETURN 'already_reported';
  END IF;
  UPDATE public.recruiter_reviews
     SET report_count = report_count + 1,
         last_reported_at = now(),
         moderation_status = CASE WHEN moderation_status = 'published'
                                  THEN 'reported' ELSE moderation_status END,
         moderation_outcome = 'under_review',
         moderation_reason_category = _reason,
         updated_at = now()
   WHERE id = _review_id;
  FOR _admin IN SELECT user_id FROM public.admin_users LOOP
    PERFORM public.b2_notify(
      _admin.user_id, 'recruiter_review_reported',
      'Verified hire review reported',
      'A verified hire review was reported and is waiting in the moderation queue. It stays visible until moderation hides it.',
      jsonb_build_object('review_id', _review_id, 'reason', _reason),
      'recruiter_review_reported:' || _inserted || ':' || _admin.user_id);
  END LOOP;
  RETURN 'reported';
END $$;
REVOKE ALL ON FUNCTION public.report_recruiter_review(uuid, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_recruiter_review(uuid, text, text)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_reported_recruiter_reviews()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _result jsonb;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'review_moderation_not_authorized' USING ERRCODE = '42501';
  END IF;
  SELECT COALESCE(jsonb_agg(item ORDER BY item_reports DESC, item_reported_at DESC NULLS LAST),
                  '[]'::jsonb)
    INTO _result
    FROM (
      SELECT r.report_count AS item_reports,
             r.last_reported_at AS item_reported_at,
             jsonb_build_object(
               'id', r.id,
               'rating', r.rating,
               'body', r.body,
               'milestone', r.milestone,
               'anonymous', r.anonymous,
               'author_label', CASE WHEN r.anonymous THEN 'Anonymous verified hire'
                                    ELSE COALESCE(r.display_name_snapshot,
                                                  'Verified driver') END,
               'company_name', rp.company_name,
               'company_response', r.company_response,
               'moderation_status', r.moderation_status,
               'moderation_outcome', r.moderation_outcome,
               'moderation_reason_category', r.moderation_reason_category,
               'report_count', r.report_count,
               'last_reported_at', r.last_reported_at,
               'reasons', COALESCE((
                 SELECT jsonb_agg(DISTINCT rep.reason)
                   FROM public.recruiter_review_reports rep
                  WHERE rep.review_id = r.id), '[]'::jsonb),
               'created_at', r.created_at
             ) AS item
        FROM public.recruiter_reviews r
        LEFT JOIN public.recruiter_profiles rp ON rp.id = r.recruiter_id
       WHERE r.moderation_status IN ('reported', 'hidden')
       ORDER BY r.report_count DESC, r.last_reported_at DESC NULLS LAST
       LIMIT 100
    ) listed;
  RETURN _result;
END $$;
REVOKE ALL ON FUNCTION public.admin_list_reported_recruiter_reviews()
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_reported_recruiter_reviews()
  TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_moderate_recruiter_review(
  _review_id uuid, _action text, _note text DEFAULT NULL,
  _reason_category text DEFAULT NULL)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _status text;
BEGIN
  IF NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'review_moderation_not_authorized' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(_action, '') NOT IN ('hide', 'restore', 'dismiss_reports') THEN
    RAISE EXCEPTION 'review_moderation_invalid' USING ERRCODE = '22023';
  END IF;
  UPDATE public.recruiter_reviews
     SET moderation_status = CASE WHEN _action = 'hide' THEN 'hidden'
                                  ELSE 'published' END,
         moderation_outcome = CASE WHEN _action = 'hide' THEN 'removed'
                                   ELSE 'kept' END,
         moderation_reason_category = CASE
           WHEN _reason_category IN ('personal_information', 'harassment',
                                     'false_claim', 'spam', 'other')
             THEN _reason_category
           ELSE moderation_reason_category END,
         moderation_note = NULLIF(btrim(COALESCE(_note, '')), ''),
         moderated_by = auth.uid(),
         moderated_at = now(),
         updated_at = now()
   WHERE id = _review_id
   RETURNING moderation_status INTO _status;
  IF _status IS NULL THEN
    RAISE EXCEPTION 'review_not_found' USING ERRCODE = 'P0002';
  END IF;
  RETURN _status;
END $$;
REVOKE ALL ON FUNCTION public.admin_moderate_recruiter_review(uuid, text, text, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_moderate_recruiter_review(uuid, text, text, text)
  TO authenticated;

-- =====================================================================
-- 5. Resolution-only driver updates. After a company response or a
--    claimed resolution, ONLY the driver who wrote the review can
--    update ratings/body or mark it resolved. The original is
--    preserved on the first driver update; scores recompute from the
--    driver's current ratings. The company has no path here.
-- =====================================================================
CREATE OR REPLACE FUNCTION public.update_my_review_resolution(
  _review_id uuid,
  _rating integer,
  _body text,
  _recruiter_rating integer DEFAULT NULL,
  _company_rating integer DEFAULT NULL,
  _mark_resolved boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _row public.recruiter_reviews%ROWTYPE;
BEGIN
  IF _uid IS NULL OR _rating NOT BETWEEN 1 AND 5
     OR char_length(btrim(COALESCE(_body, ''))) NOT BETWEEN 1 AND 2000
     OR (_recruiter_rating IS NOT NULL AND _recruiter_rating NOT BETWEEN 1 AND 5)
     OR (_company_rating IS NOT NULL AND _company_rating NOT BETWEEN 1 AND 5) THEN
    RAISE EXCEPTION 'review_invalid' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO _row FROM public.recruiter_reviews WHERE id = _review_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'review_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF _row.driver_user_id <> _uid THEN
    RAISE EXCEPTION 'review_update_author_only' USING ERRCODE = '42501';
  END IF;
  IF _row.company_response IS NULL
     AND _row.company_resolution_claimed_at IS NULL THEN
    RAISE EXCEPTION 'review_resolution_requires_response' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.recruiter_reviews AS r
     SET original_rating = COALESCE(r.original_rating, r.rating),
         original_recruiter_rating =
           COALESCE(r.original_recruiter_rating, r.recruiter_rating),
         original_company_rating =
           COALESCE(r.original_company_rating, r.company_rating),
         original_body = COALESCE(r.original_body, r.body),
         rating = _rating,
         recruiter_rating = COALESCE(_recruiter_rating, r.recruiter_rating, _rating),
         company_rating = COALESCE(_company_rating, r.company_rating, _rating),
         body = btrim(_body),
         driver_updated_at = now(),
         resolution_status = CASE WHEN COALESCE(_mark_resolved, false)
                                  THEN 'resolved_by_driver'
                                  ELSE r.resolution_status END,
         resolved_at = CASE WHEN COALESCE(_mark_resolved, false)
                            THEN COALESCE(r.resolved_at, now())
                            ELSE r.resolved_at END,
         updated_at = now()
   WHERE r.id = _review_id
   RETURNING * INTO _row;
  RETURN jsonb_build_object(
    'id', _row.id, 'rating', _row.rating,
    'recruiter_rating', _row.recruiter_rating,
    'company_rating', _row.company_rating,
    'original_rating', _row.original_rating,
    'original_body', _row.original_body,
    'driver_updated_at', _row.driver_updated_at,
    'resolution_status', _row.resolution_status,
    'resolved_at', _row.resolved_at);
END $$;
REVOKE ALL ON FUNCTION public.update_my_review_resolution(uuid, integer, text, integer, integer, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_review_resolution(uuid, integer, text, integer, integer, boolean)
  TO authenticated;

-- =====================================================================
-- 6. Recruiter Proof: shareable page with SEPARATE Recruiter Score and
--    Company Score. Private by default; the recruiter chooses visible
--    sections; slug page and/or token link; rotate/revoke kills old
--    links and any PDF/QR pointing at them. The live page is the
--    source of truth; a PDF is a dated snapshot. Driver names, pay and
--    private data are never returned.
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.recruiter_proof_profiles (
  recruiter_id uuid PRIMARY KEY
    REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  is_public boolean NOT NULL DEFAULT false,
  share_slug text NULL
    CHECK (share_slug IS NULL OR share_slug ~ '^[a-z0-9][a-z0-9-]{2,47}$'),
  share_token_hash text NULL,
  share_enabled boolean NOT NULL DEFAULT false,
  headline text NULL CHECK (headline IS NULL OR char_length(headline) <= 160),
  sections jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(sections) = 'object'),
  show_location boolean NOT NULL DEFAULT false,
  show_dot_mc boolean NOT NULL DEFAULT false,
  updated_by_user_id uuid NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS recruiter_proof_profiles_slug_uidx
  ON public.recruiter_proof_profiles (share_slug) WHERE share_slug IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS recruiter_proof_profiles_token_uidx
  ON public.recruiter_proof_profiles (share_token_hash)
  WHERE share_token_hash IS NOT NULL;
ALTER TABLE public.recruiter_proof_profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.recruiter_proof_profiles FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.recruiter_proof_profiles TO service_role;

-- Separate score aggregates. Internal: callers gate visibility.
CREATE OR REPLACE FUNCTION public.recruiter_proof_scores(_recruiter_id uuid)
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH scored AS (
    SELECT * FROM public.recruiter_reviews r
     WHERE r.recruiter_id = _recruiter_id
       AND r.moderation_status <> 'hidden'
       AND r.milestone IN ('30_day', '60_day', '90_day', 'exit')
  ),
  rec AS (
    SELECT count(recruiter_rating) AS n,
           avg(recruiter_rating)::numeric AS avg_rating,
           min(created_at) FILTER (WHERE recruiter_rating IS NOT NULL) AS date_from,
           max(created_at) FILTER (WHERE recruiter_rating IS NOT NULL) AS date_to
      FROM scored
  ),
  com AS (
    SELECT count(company_rating) AS n,
           avg(company_rating)::numeric AS avg_rating,
           min(created_at) FILTER (WHERE company_rating IS NOT NULL) AS date_from,
           max(created_at) FILTER (WHERE company_rating IS NOT NULL) AS date_to
      FROM scored
  )
  SELECT jsonb_build_object(
    'score_threshold', 3,
    'recruiter_score', jsonb_build_object(
      'score', CASE WHEN rec.n >= 3 THEN round(rec.avg_rating, 2) END,
      'review_count', rec.n, 'threshold', 3,
      'insufficient_sample', rec.n < 3,
      'date_from', rec.date_from, 'date_to', rec.date_to),
    'company_score', jsonb_build_object(
      'score', CASE WHEN com.n >= 3 THEN round(com.avg_rating, 2) END,
      'review_count', com.n, 'threshold', 3,
      'insufficient_sample', com.n < 3,
      'date_from', com.date_from, 'date_to', com.date_to),
    'moderation_summary', jsonb_build_object(
      'under_review', (SELECT count(*) FROM public.recruiter_reviews r
                        WHERE r.recruiter_id = _recruiter_id
                          AND r.moderation_outcome = 'under_review'),
      'kept', (SELECT count(*) FROM public.recruiter_reviews r
                WHERE r.recruiter_id = _recruiter_id
                  AND r.moderation_outcome = 'kept'),
      'removed', (SELECT count(*) FROM public.recruiter_reviews r
                   WHERE r.recruiter_id = _recruiter_id
                     AND r.moderation_outcome = 'removed')),
    'reviews', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', r.id,
        'recruiter_rating', r.recruiter_rating,
        'company_rating', r.company_rating,
        'body', r.body,
        'milestone', r.milestone,
        'anonymous', true,
        'author_label', 'Anonymous verified hire',
        'company_response', r.company_response,
        'company_responded_at', r.company_responded_at,
        'original_recruiter_rating', r.original_recruiter_rating,
        'original_company_rating', r.original_company_rating,
        'original_body', r.original_body,
        'driver_updated_at', r.driver_updated_at,
        'resolution_status', r.resolution_status,
        'resolved_at', r.resolved_at,
        'moderation_outcome', r.moderation_outcome,
        'created_at', r.created_at,
        'source', 'Verified hire on HaulTrackerPro'
      ) ORDER BY r.created_at DESC)
      FROM (SELECT * FROM scored ORDER BY created_at DESC LIMIT 20) r),
      '[]'::jsonb)
  )
  FROM rec, com;
$$;
REVOKE ALL ON FUNCTION public.recruiter_proof_scores(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recruiter_proof_scores(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.recruiter_proof_resolve(
  _slug text, _token text)
RETURNS uuid
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth', 'extensions'
AS $$
  SELECT p.recruiter_id
  FROM public.recruiter_proof_profiles p
  WHERE (NULLIF(btrim(COALESCE(_slug, '')), '') IS NULL
         OR p.share_slug = lower(btrim(_slug)))
    AND (
      (p.is_public AND p.share_slug IS NOT NULL
        AND p.share_slug = lower(btrim(COALESCE(_slug, ''))))
      OR (p.share_enabled AND p.share_token_hash IS NOT NULL
        AND NULLIF(btrim(COALESCE(_token, '')), '') IS NOT NULL
        AND p.share_token_hash = encode(digest(btrim(_token), 'sha256'), 'hex'))
    )
  LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public.recruiter_proof_resolve(text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recruiter_proof_resolve(text, text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.get_recruiter_proof_owner(_recruiter_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _p public.recruiter_proof_profiles%ROWTYPE;
  _profile public.recruiter_profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT public.current_user_has_recruiter_permission(
          _recruiter_id, 'applications_view'::public.recruiter_workspace_permission) THEN
    RAISE EXCEPTION 'recruiter_proof_not_authorized' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO _p FROM public.recruiter_proof_profiles
   WHERE recruiter_id = _recruiter_id;
  SELECT * INTO _profile FROM public.recruiter_profiles
   WHERE id = _recruiter_id;
  RETURN jsonb_build_object(
    'recruiter_name', _profile.recruiter_name,
    'company_name', _profile.company_name,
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
    'scores', public.recruiter_proof_scores(_recruiter_id));
END $$;
REVOKE ALL ON FUNCTION public.get_recruiter_proof_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_recruiter_proof_owner(uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.update_recruiter_proof_settings(
  _recruiter_id uuid, _is_public boolean, _share_slug text, _headline text,
  _sections jsonb, _show_location boolean, _show_dot_mc boolean)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _slug text := NULLIF(lower(btrim(COALESCE(_share_slug, ''))), '');
  _clean jsonb;
  _row public.recruiter_proof_profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT public.is_recruiter_workspace_owner(_recruiter_id) THEN
    RAISE EXCEPTION 'recruiter_proof_not_authorized' USING ERRCODE = '42501';
  END IF;
  IF _slug IS NOT NULL AND (_slug !~ '^[a-z0-9][a-z0-9-]{2,47}$'
     OR _slug IN ('admin', 'api', 'auth', 'dashboard', 'dispatch', 'login',
                  'proof', 'recruiter', 'settings', 'support')) THEN
    RAISE EXCEPTION 'recruiter_proof_bad_slug' USING ERRCODE = '22023';
  END IF;
  IF COALESCE(_is_public, false) AND _slug IS NULL THEN
    RAISE EXCEPTION 'recruiter_proof_slug_required' USING ERRCODE = '22023';
  END IF;
  IF char_length(COALESCE(_headline, '')) > 160 THEN
    RAISE EXCEPTION 'recruiter_proof_bad_headline' USING ERRCODE = '22023';
  END IF;
  SELECT COALESCE(jsonb_object_agg(k, COALESCE((_sections ->> k)::boolean, false)),
                  '{}'::jsonb)
    INTO _clean
    FROM unnest(ARRAY['recruiter_score', 'company_score', 'reviews',
                      'moderation']) AS k;
  BEGIN
    INSERT INTO public.recruiter_proof_profiles (
      recruiter_id, is_public, share_slug, headline, sections,
      show_location, show_dot_mc, updated_by_user_id, updated_at)
    VALUES (_recruiter_id, COALESCE(_is_public, false), _slug,
      NULLIF(btrim(COALESCE(_headline, '')), ''), _clean,
      COALESCE(_show_location, false), COALESCE(_show_dot_mc, false),
      auth.uid(), now())
    ON CONFLICT (recruiter_id) DO UPDATE SET
      is_public = EXCLUDED.is_public, share_slug = EXCLUDED.share_slug,
      headline = EXCLUDED.headline, sections = EXCLUDED.sections,
      show_location = EXCLUDED.show_location,
      show_dot_mc = EXCLUDED.show_dot_mc,
      updated_by_user_id = auth.uid(), updated_at = now()
    RETURNING * INTO _row;
  EXCEPTION WHEN unique_violation THEN
    RAISE EXCEPTION 'recruiter_proof_slug_taken' USING ERRCODE = '23505';
  END;
  RETURN jsonb_build_object('ok', true, 'is_public', _row.is_public,
    'share_slug', _row.share_slug, 'sections', _row.sections,
    'share_enabled', _row.share_enabled);
END $$;
REVOKE ALL ON FUNCTION public.update_recruiter_proof_settings(uuid, boolean, text, text, jsonb, boolean, boolean)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_recruiter_proof_settings(uuid, boolean, text, text, jsonb, boolean, boolean)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.rotate_recruiter_proof_share_link(
  _recruiter_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth', 'extensions'
AS $$
DECLARE
  _token text := encode(gen_random_bytes(24), 'hex');
  _row public.recruiter_proof_profiles%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT public.is_recruiter_workspace_owner(_recruiter_id) THEN
    RAISE EXCEPTION 'recruiter_proof_not_authorized' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.recruiter_proof_profiles (
    recruiter_id, share_token_hash, share_enabled, updated_by_user_id, updated_at)
  VALUES (_recruiter_id, encode(digest(_token, 'sha256'), 'hex'), true,
          auth.uid(), now())
  ON CONFLICT (recruiter_id) DO UPDATE SET
    share_token_hash = EXCLUDED.share_token_hash, share_enabled = true,
    updated_by_user_id = auth.uid(), updated_at = now()
  RETURNING * INTO _row;
  RETURN jsonb_build_object('ok', true, 'share_token', _token,
    'share_slug', _row.share_slug, 'share_enabled', true);
END $$;
REVOKE ALL ON FUNCTION public.rotate_recruiter_proof_share_link(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rotate_recruiter_proof_share_link(uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.revoke_recruiter_proof_share_link(
  _recruiter_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL
     OR NOT public.is_recruiter_workspace_owner(_recruiter_id) THEN
    RAISE EXCEPTION 'recruiter_proof_not_authorized' USING ERRCODE = '42501';
  END IF;
  UPDATE public.recruiter_proof_profiles
     SET share_enabled = false, share_token_hash = NULL,
         updated_by_user_id = auth.uid(), updated_at = now()
   WHERE recruiter_id = _recruiter_id;
  RETURN jsonb_build_object('ok', true, 'share_enabled', false);
END $$;
REVOKE ALL ON FUNCTION public.revoke_recruiter_proof_share_link(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_recruiter_proof_share_link(uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.get_recruiter_proof_public(
  _slug text DEFAULT NULL, _token text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _recruiter uuid;
  _p public.recruiter_proof_profiles%ROWTYPE;
  _profile public.recruiter_profiles%ROWTYPE;
  _scores jsonb;
BEGIN
  _recruiter := public.recruiter_proof_resolve(_slug, _token);
  IF _recruiter IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO _p FROM public.recruiter_proof_profiles
   WHERE recruiter_id = _recruiter;
  SELECT * INTO _profile FROM public.recruiter_profiles WHERE id = _recruiter;
  IF _profile.id IS NULL OR _profile.status = 'suspended' THEN
    RETURN NULL;
  END IF;
  _scores := public.recruiter_proof_scores(_recruiter);
  IF COALESCE((_p.sections ->> 'recruiter_score')::boolean, false) IS NOT TRUE THEN
    _scores := _scores - 'recruiter_score';
  END IF;
  IF COALESCE((_p.sections ->> 'company_score')::boolean, false) IS NOT TRUE THEN
    _scores := _scores - 'company_score';
  END IF;
  IF COALESCE((_p.sections ->> 'reviews')::boolean, false) IS NOT TRUE THEN
    _scores := _scores - 'reviews';
  END IF;
  IF COALESCE((_p.sections ->> 'moderation')::boolean, false) IS NOT TRUE THEN
    _scores := _scores - 'moderation_summary';
  END IF;
  RETURN jsonb_build_object(
    'recruiter_name', _profile.recruiter_name,
    'company_name', _profile.company_name,
    'headline', _p.headline,
    'location', CASE WHEN _p.show_location
      THEN NULLIF(btrim(concat_ws(', ', _profile.company_city,
                                  _profile.company_state)), '') END,
    'dot_number', CASE WHEN _p.show_dot_mc THEN _profile.dot_number END,
    'mc_number', CASE WHEN _p.show_dot_mc THEN _profile.mc_number END,
    'dot_mc_verified', _p.show_dot_mc
      AND _profile.dot_mc_verification_status = 'verified',
    'sections', _p.sections,
    'scores', _scores,
    'generated_at', now());
END $$;
REVOKE ALL ON FUNCTION public.get_recruiter_proof_public(text, text)
  FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_recruiter_proof_public(text, text)
  TO anon, authenticated;
