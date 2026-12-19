-- Driver-only review withdraw (locked queue item 14, Bert Dec 18 2026).
--
-- Rules enforced here, server-side:
-- * Only the driver who wrote a review can withdraw it: verified hire
--   reviews (recruiter_reviews) and dispatcher reviews
--   (dispatcher_reviews). The company, recruiter, or dispatcher can
--   never withdraw, edit, or delete a review. There is no company path.
-- * Withdrawing is FREE for every verified driver. No Driver Pro or
--   paid-plan check exists in either withdraw RPC.
-- * A withdrawn review is excluded from every score and public proof
--   surface (Recruiter Score, Company Score, dispatcher driver score,
--   list counts and aggregates). Its body and ratings are no longer
--   returned publicly or to the company. Where the company lists
--   reviews it sees only a plain "Withdrawn by driver" marker with the
--   withdraw date, so it is clear the driver withdrew it and the
--   company did not erase it.
-- * The original row is retained in the database for moderation/audit
--   only (admin moderation queue unchanged). Nothing is deleted.
-- * Withdraw is final: there is no un-withdraw. Resubmitting or
--   resolution-updating a withdrawn review is blocked, and respond /
--   report controls close on withdrawn reviews.
--
-- Additive and idempotent: withdrawn_at columns plus CREATE OR REPLACE
-- of the affected RPCs, copied from 20261219040300 / 20261219040400
-- with only withdraw handling changed.

ALTER TABLE public.recruiter_reviews
  ADD COLUMN IF NOT EXISTS withdrawn_at timestamptz;
ALTER TABLE public.dispatcher_reviews
  ADD COLUMN IF NOT EXISTS withdrawn_at timestamptz;
CREATE INDEX IF NOT EXISTS recruiter_reviews_withdrawn_idx
  ON public.recruiter_reviews (recruiter_id) WHERE withdrawn_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS dispatcher_reviews_withdrawn_idx
  ON public.dispatcher_reviews (recruiter_id) WHERE withdrawn_at IS NOT NULL;

-- =====================================================================
-- 1. Withdraw RPCs: author driver only, free, idempotent. A company,
--    recruiter, or dispatcher account fails the author check even with
--    workspace permissions.
-- =====================================================================
CREATE OR REPLACE FUNCTION public.withdraw_my_recruiter_review(
  _review_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _row public.recruiter_reviews%ROWTYPE;
BEGIN
  IF _uid IS NULL OR _review_id IS NULL THEN
    RAISE EXCEPTION 'review_withdraw_author_only' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO _row FROM public.recruiter_reviews WHERE id = _review_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'review_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF _row.driver_user_id <> _uid THEN
    RAISE EXCEPTION 'review_withdraw_author_only' USING ERRCODE = '42501';
  END IF;
  IF _row.withdrawn_at IS NULL THEN
    UPDATE public.recruiter_reviews
       SET withdrawn_at = now(), updated_at = now()
     WHERE id = _review_id
     RETURNING * INTO _row;
  END IF;
  RETURN jsonb_build_object('id', _row.id, 'withdrawn', true,
                            'withdrawn_at', _row.withdrawn_at);
END $$;
REVOKE ALL ON FUNCTION public.withdraw_my_recruiter_review(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.withdraw_my_recruiter_review(uuid)
  TO authenticated;

CREATE OR REPLACE FUNCTION public.withdraw_my_dispatcher_review(
  _review_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions'
AS $function$
DECLARE _uid uuid := auth.uid();
        _row public.dispatcher_reviews%ROWTYPE;
BEGIN
  IF _uid IS NULL OR _review_id IS NULL THEN
    RAISE EXCEPTION 'dispatcher_review_withdraw_author_only'
      USING ERRCODE = '42501';
  END IF;
  SELECT * INTO _row FROM public.dispatcher_reviews WHERE id = _review_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'dispatcher_review_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF _row.driver_user_id <> _uid THEN
    RAISE EXCEPTION 'dispatcher_review_withdraw_author_only'
      USING ERRCODE = '42501';
  END IF;
  IF _row.withdrawn_at IS NULL THEN
    UPDATE public.dispatcher_reviews
       SET withdrawn_at = now(), updated_at = now()
     WHERE id = _review_id
     RETURNING * INTO _row;
  END IF;
  RETURN jsonb_build_object('id', _row.id, 'withdrawn', true,
                            'withdrawn_at', _row.withdrawn_at);
END $function$;
REVOKE ALL ON FUNCTION public.withdraw_my_dispatcher_review(uuid)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.withdraw_my_dispatcher_review(uuid)
  TO authenticated;


-- Driver status now carries own review id + withdrawn state.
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
                    AND r.milestone = m.milestone),
               -- Own review id + withdraw state, so the driver (and
               -- only the driver) can withdraw and see the result.
               'review_id', (
                 SELECT r.id FROM public.recruiter_reviews r
                  WHERE r.application_id = _application_id
                    AND r.milestone = m.milestone),
               'withdrawn_at', (
                 SELECT r.withdrawn_at FROM public.recruiter_reviews r
                  WHERE r.application_id = _application_id
                    AND r.milestone = m.milestone)
             ) ORDER BY m.sort)
        FROM (VALUES ('30_day', 30, 1), ('60_day', 60, 2),
                     ('90_day', 90, 3), ('exit', 0, 4))
             AS m(milestone, days, sort)
    )
  );
END $$;
REVOKE ALL ON FUNCTION public.my_verified_hire_review_status(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_verified_hire_review_status(uuid) TO authenticated;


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
  -- Withdraw is final: a withdrawn milestone review cannot be
  -- resubmitted back into scores or public view.
  IF EXISTS (SELECT 1 FROM public.recruiter_reviews r
              WHERE r.application_id = _app.id
                AND r.milestone = _milestone
                AND r.withdrawn_at IS NOT NULL) THEN
    RAISE EXCEPTION 'review_withdrawn' USING ERRCODE = 'P0001';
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
REVOKE ALL ON FUNCTION public.submit_verified_hire_review(uuid, text, integer, text, boolean, boolean, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_verified_hire_review(uuid, text, integer, text, boolean, boolean, integer, integer) TO authenticated;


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
  -- Withdraw is final: a withdrawn milestone review cannot be
  -- resubmitted back into scores or public view.
  IF EXISTS (SELECT 1 FROM public.recruiter_reviews r
              WHERE r.application_id = _app.id
                AND r.milestone = 'post_hire'
                AND r.withdrawn_at IS NOT NULL) THEN
    RAISE EXCEPTION 'review_withdrawn' USING ERRCODE = 'P0001';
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
REVOKE ALL ON FUNCTION public.submit_recruiter_review(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_recruiter_review(uuid, integer, text) TO authenticated;


-- Company/driver list: withdrawn rows are marker-only and leave
-- both scores, the count, and the moderation aggregates.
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
       AND withdrawn_at IS NULL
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
    'count', (SELECT count(*) FROM visible WHERE withdrawn_at IS NULL),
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
                          AND r.withdrawn_at IS NULL
                          AND r.moderation_outcome = 'under_review'),
      'kept', (SELECT count(*) FROM public.recruiter_reviews r
                WHERE r.recruiter_id = _recruiter_id
                  AND r.withdrawn_at IS NULL
                  AND r.moderation_outcome = 'kept'),
      'removed', (SELECT count(*) FROM public.recruiter_reviews r
                   WHERE r.recruiter_id = _recruiter_id
                     AND r.withdrawn_at IS NULL
                     AND r.moderation_outcome = 'removed')),
    'reviews', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', r.id,
        -- Withdrawn: marker only. Body, ratings, response and original
        -- are never returned again, to the company or anyone else.
        'withdrawn', r.withdrawn_at IS NOT NULL,
        'withdrawn_at', r.withdrawn_at,
        'rating', CASE WHEN r.withdrawn_at IS NULL THEN r.rating END,
        'recruiter_rating', CASE WHEN r.withdrawn_at IS NULL
                                 THEN r.recruiter_rating END,
        'company_rating', CASE WHEN r.withdrawn_at IS NULL
                               THEN r.company_rating END,
        'body', CASE WHEN r.withdrawn_at IS NULL THEN r.body END,
        'milestone', r.milestone,
        'anonymous', CASE WHEN r.withdrawn_at IS NULL THEN r.anonymous END,
        'author_label', CASE WHEN r.withdrawn_at IS NOT NULL
                             THEN 'Withdrawn by driver'
                             WHEN r.anonymous THEN 'Anonymous verified hire'
                             ELSE COALESCE(r.display_name_snapshot, 'Verified driver') END,
        'company_response', CASE WHEN r.withdrawn_at IS NULL
                                 THEN r.company_response END,
        'company_responded_at', CASE WHEN r.withdrawn_at IS NULL
                                     THEN r.company_responded_at END,
        'company_resolution_claimed_at',
          CASE WHEN r.withdrawn_at IS NULL
               THEN r.company_resolution_claimed_at END,
        'original_rating', CASE WHEN r.withdrawn_at IS NULL
                                THEN r.original_rating END,
        'original_recruiter_rating',
          CASE WHEN r.withdrawn_at IS NULL
               THEN r.original_recruiter_rating END,
        'original_company_rating',
          CASE WHEN r.withdrawn_at IS NULL
               THEN r.original_company_rating END,
        'original_body', CASE WHEN r.withdrawn_at IS NULL
                              THEN r.original_body END,
        'driver_updated_at', CASE WHEN r.withdrawn_at IS NULL
                                  THEN r.driver_updated_at END,
        'resolution_status', CASE WHEN r.withdrawn_at IS NULL
                                  THEN r.resolution_status END,
        'resolved_at', CASE WHEN r.withdrawn_at IS NULL
                            THEN r.resolved_at END,
        'moderation_status', CASE WHEN r.withdrawn_at IS NULL
                                       AND (_can_respond OR _is_admin
                                            OR r.driver_user_id = _uid)
                                  THEN r.moderation_status END,
        'moderation_outcome', CASE WHEN r.withdrawn_at IS NULL
                                   THEN r.moderation_outcome END,
        'moderation_reason_category',
          CASE WHEN r.withdrawn_at IS NULL
               THEN r.moderation_reason_category END,
        'is_mine', r.driver_user_id = _uid,
        'can_report', r.withdrawn_at IS NULL
                      AND r.driver_user_id <> _uid AND NOT EXISTS (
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


-- No respond/report on a withdrawn review.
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
  IF NOT FOUND OR _row.moderation_status = 'hidden'
     OR _row.withdrawn_at IS NOT NULL THEN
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
REVOKE ALL ON FUNCTION public.respond_to_recruiter_review(uuid, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_recruiter_review(uuid, text, boolean) TO authenticated;


-- No respond/report on a withdrawn review.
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
  IF NOT FOUND OR _row.moderation_status = 'hidden'
     OR _row.withdrawn_at IS NOT NULL THEN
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
REVOKE ALL ON FUNCTION public.report_recruiter_review(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_recruiter_review(uuid, text, text) TO authenticated;


-- Resolution updates cannot resurrect a withdrawn review.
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
  IF _row.withdrawn_at IS NOT NULL THEN
    RAISE EXCEPTION 'review_withdrawn' USING ERRCODE = 'P0001';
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
REVOKE ALL ON FUNCTION public.update_my_review_resolution(uuid, integer, text, integer, integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_my_review_resolution(uuid, integer, text, integer, integer, boolean) TO authenticated;


-- Public/owner proof scores and review items exclude withdrawn.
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
       AND r.withdrawn_at IS NULL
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
                          AND r.withdrawn_at IS NULL
                          AND r.moderation_outcome = 'under_review'),
      'kept', (SELECT count(*) FROM public.recruiter_reviews r
                WHERE r.recruiter_id = _recruiter_id
                  AND r.withdrawn_at IS NULL
                  AND r.moderation_outcome = 'kept'),
      'removed', (SELECT count(*) FROM public.recruiter_reviews r
                   WHERE r.recruiter_id = _recruiter_id
                     AND r.withdrawn_at IS NULL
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
REVOKE ALL ON FUNCTION public.recruiter_proof_scores(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.recruiter_proof_scores(uuid) TO service_role;


-- Dispatcher driver score, count, and public items exclude withdrawn.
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
    WHERE recruiter_id = _recruiter_id AND moderation_status IN ('visible','flagged') AND withdrawn_at IS NULL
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
              WHERE recruiter_id = _recruiter_id AND moderation_status IN ('visible','flagged') AND withdrawn_at IS NULL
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
REVOKE ALL ON FUNCTION public.dispatcher_proof_metrics(uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dispatcher_proof_metrics(uuid) TO service_role;


-- Dispatcher owner list: withdrawn rows are marker-only.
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
        'id', dr.id,
        -- Withdrawn: marker only, no body/ratings/response/original.
        'withdrawn', dr.withdrawn_at IS NOT NULL,
        'withdrawn_at', dr.withdrawn_at,
        'rating', CASE WHEN dr.withdrawn_at IS NULL THEN dr.rating END,
        'body', CASE WHEN dr.withdrawn_at IS NULL THEN dr.body END,
        'is_anonymous', CASE WHEN dr.withdrawn_at IS NULL
                             THEN dr.is_anonymous END,
        'display_name', CASE WHEN dr.withdrawn_at IS NOT NULL
                                  OR dr.is_anonymous THEN NULL
                             ELSE dr.display_name_snapshot END,
        'moderation_status', CASE WHEN dr.withdrawn_at IS NULL
                                  THEN dr.moderation_status END,
        'report_count', CASE WHEN dr.withdrawn_at IS NULL
                             THEN dr.report_count END,
        'dispatcher_response', CASE WHEN dr.withdrawn_at IS NULL
                                    THEN dr.dispatcher_response END,
        'original_rating', CASE WHEN dr.withdrawn_at IS NULL
                                THEN dr.original_rating END,
        'original_body', CASE WHEN dr.withdrawn_at IS NULL
                              THEN dr.original_body END,
        'driver_updated_at', CASE WHEN dr.withdrawn_at IS NULL
                                  THEN dr.driver_updated_at END,
        'resolved_at', CASE WHEN dr.withdrawn_at IS NULL
                            THEN dr.resolved_at END,
        'created_at', dr.created_at) ORDER BY dr.created_at DESC)
      FROM public.dispatcher_reviews dr WHERE dr.recruiter_id = _recruiter_id),
      '[]'::jsonb));
END $function$;
REVOKE ALL ON FUNCTION public.get_dispatcher_proof_owner(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_dispatcher_proof_owner(uuid) TO authenticated;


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
  -- Withdraw is final: a withdrawn review cannot be resubmitted back
  -- into the driver score or public view.
  IF EXISTS (SELECT 1 FROM public.dispatcher_reviews dr
              WHERE dr.relationship_id = _rel.id
                AND dr.withdrawn_at IS NOT NULL) THEN
    RAISE EXCEPTION 'dispatcher_review_withdrawn' USING ERRCODE = 'P0001';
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
REVOKE ALL ON FUNCTION public.submit_dispatcher_review(uuid,integer,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_dispatcher_review(uuid,integer,text,boolean) TO authenticated;


-- Driver state carries own withdrawn state.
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
      'withdrawn_at', _review.withdrawn_at,
      'moderation_status', _review.moderation_status) END);
END $function$;
REVOKE ALL ON FUNCTION public.my_dispatcher_review_state(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_dispatcher_review_state(text,text) TO authenticated;


-- No dispatcher response on a withdrawn review.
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
  IF _row.withdrawn_at IS NOT NULL THEN
    RAISE EXCEPTION 'dispatcher_review_withdrawn' USING ERRCODE = 'P0001';
  END IF;
  UPDATE public.dispatcher_reviews
     SET dispatcher_response = btrim(_response), responded_at = now(),
         responded_by_user_id = auth.uid(), updated_at = now()
   WHERE id = _review_id RETURNING * INTO _row;
  RETURN jsonb_build_object('id', _row.id,
    'dispatcher_response', _row.dispatcher_response,
    'moderation_status', _row.moderation_status);
END $function$;
REVOKE ALL ON FUNCTION public.respond_to_dispatcher_review(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_dispatcher_review(uuid,text) TO authenticated;


-- No reporting a withdrawn review.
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
     AND withdrawn_at IS NULL
   RETURNING * INTO _row;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'dispatcher_review_not_authorized' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object('id', _row.id,
    'moderation_status', _row.moderation_status);
END $function$;
REVOKE ALL ON FUNCTION public.report_dispatcher_review(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.report_dispatcher_review(uuid) TO authenticated;


-- Resolution updates cannot resurrect a withdrawn review.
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
  IF _row.withdrawn_at IS NOT NULL THEN
    RAISE EXCEPTION 'dispatcher_review_withdrawn' USING ERRCODE = 'P0001';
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
REVOKE ALL ON FUNCTION public.update_dispatcher_review_resolution(uuid,integer,text,boolean,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_dispatcher_review_resolution(uuid,integer,text,boolean,boolean) TO authenticated;
