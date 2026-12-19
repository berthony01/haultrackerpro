-- Final strict-audit fixes (Bert approved Dec 19, 2026).
-- 1. telegram_chat_migrate: the already_bound short-circuit orphaned
--    cards/reminders/documents/proposals/alerts on the old chat id.
--    Move that state even when the new chat is already bound, and make
--    the whole migration idempotent (safe to replay).
-- 2. submit_verified_hire_review / submit_recruiter_review: ON CONFLICT
--    DO UPDATE silently overwrote an existing review, bypassing
--    original preservation and moderation state. Reject duplicates with
--    review_already_submitted; resolution update / withdraw are the
--    only change paths. Function bodies copied from
--    20261219040600 with only that change.
-- Idempotent: CREATE OR REPLACE only, no schema change.

BEGIN;

-- ── 1. Chat migration moves state even when already bound ────────────────
CREATE OR REPLACE FUNCTION public.telegram_chat_migrate(_old_chat_id bigint, _new_chat_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE
  _moved integer := 0; _n integer;
  _already_bound boolean := false;
  _new_binding_id uuid;
BEGIN
  IF _old_chat_id IS NULL OR _new_chat_id IS NULL
     OR _old_chat_id >= 0 OR _new_chat_id >= 0 OR _old_chat_id = _new_chat_id THEN
    RETURN jsonb_build_object('moved', 0, 'reason', 'invalid');
  END IF;
  -- Serialize concurrent migrations for this chat pair.
  PERFORM 1 FROM public.telegram_chat_bindings
   WHERE telegram_chat_id IN (_old_chat_id, _new_chat_id)
   ORDER BY telegram_chat_id, id FOR UPDATE;
  SELECT id INTO _new_binding_id FROM public.telegram_chat_bindings
   WHERE telegram_chat_id = _new_chat_id AND status = 'active'
   ORDER BY bound_at DESC LIMIT 1;
  _already_bound := _new_binding_id IS NOT NULL;
  IF _already_bound THEN
    -- Keep the new binding, retire the old one, but STILL move the
    -- live state below instead of orphaning it on the old chat id.
    UPDATE public.telegram_chat_bindings
       SET status = 'revoked', revoked_at = now()
     WHERE telegram_chat_id = _old_chat_id AND status = 'active';
  ELSE
    UPDATE public.telegram_chat_bindings
       SET telegram_chat_id = _new_chat_id, chat_type = 'supergroup'
     WHERE telegram_chat_id = _old_chat_id AND status = 'active';
    GET DIAGNOSTICS _n = ROW_COUNT; _moved := _moved + _n;
    SELECT id INTO _new_binding_id FROM public.telegram_chat_bindings
     WHERE telegram_chat_id = _new_chat_id AND status = 'active'
     ORDER BY bound_at DESC LIMIT 1;
  END IF;
  -- Active Load card: move it unless the new chat already has one, in
  -- which case the old row is superseded (its message ids belong to
  -- the dead chat) and is removed so nothing stays orphaned.
  IF EXISTS (SELECT 1 FROM public.telegram_group_load_cards
              WHERE telegram_chat_id = _new_chat_id) THEN
    DELETE FROM public.telegram_group_load_cards
     WHERE telegram_chat_id = _old_chat_id;
  ELSE
    UPDATE public.telegram_group_load_cards SET telegram_chat_id = _new_chat_id
     WHERE telegram_chat_id = _old_chat_id;
    GET DIAGNOSTICS _n = ROW_COUNT; _moved := _moved + _n;
  END IF;
  -- Only unsent reminders move (sent ones are history).
  UPDATE public.telegram_load_reminders SET telegram_chat_id = _new_chat_id
   WHERE telegram_chat_id = _old_chat_id AND sent_at IS NULL;
  GET DIAGNOSTICS _n = ROW_COUNT; _moved := _moved + _n;
  -- Documents: UNIQUE (telegram_chat_id, telegram_file_id). Drop old
  -- rows that duplicate a document already filed under the new chat,
  -- then move the rest.
  DELETE FROM public.telegram_load_documents d
   WHERE d.telegram_chat_id = _old_chat_id
     AND EXISTS (SELECT 1 FROM public.telegram_load_documents n
                  WHERE n.telegram_chat_id = _new_chat_id
                    AND n.telegram_file_id = d.telegram_file_id);
  UPDATE public.telegram_load_documents SET telegram_chat_id = _new_chat_id
   WHERE telegram_chat_id = _old_chat_id;
  GET DIAGNOSTICS _n = ROW_COUNT; _moved := _moved + _n;
  -- Proposals: UNIQUE (telegram_chat_id, source_update_id), and confirm
  -- checks binding_id against the resolved binding, so moved proposals
  -- must also repoint to the new chat's active binding when one exists.
  DELETE FROM public.telegram_drop_load_proposals p
   WHERE p.telegram_chat_id = _old_chat_id
     AND EXISTS (SELECT 1 FROM public.telegram_drop_load_proposals n
                  WHERE n.telegram_chat_id = _new_chat_id
                    AND n.source_update_id = p.source_update_id);
  UPDATE public.telegram_drop_load_proposals
     SET telegram_chat_id = _new_chat_id,
         binding_id = COALESCE(_new_binding_id, binding_id)
   WHERE telegram_chat_id = _old_chat_id;
  GET DIAGNOSTICS _n = ROW_COUNT; _moved := _moved + _n;
  UPDATE public.telegram_load_alerts SET telegram_chat_id = _new_chat_id
   WHERE telegram_chat_id = _old_chat_id AND chat_kind = 'group';
  GET DIAGNOSTICS _n = ROW_COUNT; _moved := _moved + _n;
  -- Replay-safe: a second call finds no old-chat state, moves 0, and
  -- changes nothing. already_bound keeps the caller's chat_migrated
  -- receipt classification.
  IF _already_bound THEN
    RETURN jsonb_build_object('moved', _moved, 'reason', 'already_bound');
  END IF;
  RETURN jsonb_build_object('moved', _moved);
END;
$function$;
REVOKE ALL ON FUNCTION public.telegram_chat_migrate(bigint,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_chat_migrate(bigint,bigint) TO service_role;

-- ── 2. Review submit never overwrites an existing review ─────────────────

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
  -- One review per milestone, never silently overwritten. A duplicate
  -- submit must not bypass original preservation / moderation state:
  -- the driver uses the resolution update (after a company response or
  -- claimed resolution, original preserved) or withdraws. Withdraw is
  -- final and keeps its own error.
  SELECT * INTO _row FROM public.recruiter_reviews r
   WHERE r.application_id = _app.id AND r.milestone = _milestone;
  IF FOUND AND _row.withdrawn_at IS NOT NULL THEN
    RAISE EXCEPTION 'review_withdrawn' USING ERRCODE = 'P0001';
  END IF;
  IF FOUND THEN
    RAISE EXCEPTION 'review_already_submitted' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.recruiter_reviews
    (application_id, recruiter_id, driver_user_id, rating, body, milestone,
     anonymous, display_name_snapshot, hire_started_at, exit_attested_at,
     recruiter_rating, company_rating)
  VALUES (
    _app.id, _app.recruiter_id, _uid, _rating, btrim(_body), _milestone,
    COALESCE(_anonymous, true), _display_name, _hired_at,
    CASE WHEN _milestone = 'exit' THEN now() END,
    COALESCE(_recruiter_rating, _rating), COALESCE(_company_rating, _rating)
  )
  ON CONFLICT (application_id, milestone) DO NOTHING
  RETURNING * INTO _row;
  -- Concurrent duplicate submit lost the race: same clear rejection,
  -- the first review (and its original/moderation state) is untouched.
  IF _row.id IS NULL THEN
    RAISE EXCEPTION 'review_already_submitted' USING ERRCODE = 'P0001';
  END IF;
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
  -- Legacy path, same rule as milestone reviews: never silently
  -- overwrite an existing review. Resolution update or withdraw only;
  -- withdraw is final and keeps its own error.
  SELECT * INTO _row FROM public.recruiter_reviews r
   WHERE r.application_id = _app.id AND r.milestone = 'post_hire';
  IF FOUND AND _row.withdrawn_at IS NOT NULL THEN
    RAISE EXCEPTION 'review_withdrawn' USING ERRCODE = 'P0001';
  END IF;
  IF FOUND THEN
    RAISE EXCEPTION 'review_already_submitted' USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.recruiter_reviews
    (application_id, recruiter_id, driver_user_id, rating, body, milestone,
     anonymous, hire_started_at)
  VALUES (_app.id, _app.recruiter_id, _uid, _rating, btrim(_body),
          'post_hire', true, public.verified_hire_started_at(_app.id))
  ON CONFLICT (application_id, milestone) DO NOTHING
  RETURNING * INTO _row;
  IF _row.id IS NULL THEN
    RAISE EXCEPTION 'review_already_submitted' USING ERRCODE = 'P0001';
  END IF;
  RETURN jsonb_build_object('id', _row.id, 'milestone', _row.milestone,
                            'rating', _row.rating, 'anonymous', _row.anonymous,
                            'created_at', _row.created_at);
END $$;
REVOKE ALL ON FUNCTION public.submit_recruiter_review(uuid, integer, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_recruiter_review(uuid, integer, text) TO authenticated;


-- Company/driver list: withdrawn rows are marker-only and leave
-- both scores, the count, and the moderation aggregates.

COMMIT;
