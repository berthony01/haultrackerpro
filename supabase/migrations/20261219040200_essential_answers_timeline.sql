-- Sequential essentials answers + recruiter driver relationship timeline.

BEGIN;

-- Answer merge: pending_field -> payload keys. Exact pay accepts
-- "0.65/mile", "65 cpm", "30%", "$1,800/week" shapes; anything else is
-- stored as the recruiter typed it for the pay key it best matches, and
-- the review card shows it before Save Draft. Never inferred beyond that.
CREATE OR REPLACE FUNCTION public._telegram_essential_answer_patch(
  _field text, _answer text)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE
SET search_path TO 'pg_catalog','public' AS $function$
DECLARE _a text := btrim(COALESCE(_answer,'')); _num numeric;
BEGIN
  IF _a = '' THEN RETURN '{}'::jsonb; END IF;
  IF _field = 'exact_pay' THEN
    IF _a ~* '(cpm|cents|/ ?mi|per mile)' THEN
      _num := NULLIF(regexp_replace(_a, '[^0-9.]', '', 'g'), '')::numeric;
      IF _num IS NOT NULL AND _num > 3 THEN _num := _num / 100; END IF;
      RETURN jsonb_build_object('cpm', COALESCE(_num::text, _a));
    ELSIF _a ~ '%' THEN
      RETURN jsonb_build_object('percentage_pay',
        NULLIF(regexp_replace(_a, '[^0-9.]', '', 'g'), '') || '%');
    ELSIF _a ~* '(week|wk)' THEN
      RETURN jsonb_build_object('flat_weekly_pay',
        NULLIF(regexp_replace(_a, '[^0-9.]', '', 'g'), ''));
    ELSE
      RETURN jsonb_build_object('cpm', _a);
    END IF;
  ELSIF _field = 'home_time' THEN RETURN jsonb_build_object('home_time', _a);
  ELSIF _field = 'trailer_type' THEN RETURN jsonb_build_object('trailer_type', _a);
  ELSIF _field = 'route_type' THEN RETURN jsonb_build_object('route_type', _a);
  ELSIF _field = 'title' THEN RETURN jsonb_build_object('title', _a);
  ELSIF _field = 'hiring_area' THEN
    IF _a ~ '^[A-Za-z .]+,\s*[A-Za-z]{2}$' THEN
      RETURN jsonb_build_object(
        'hiring_city', btrim(split_part(_a, ',', 1)),
        'hiring_state', upper(btrim(split_part(_a, ',', 2))));
    END IF;
    RETURN jsonb_build_object('hiring_city', _a);
  END IF;
  RETURN '{}'::jsonb;
END;
$function$;
REVOKE ALL ON FUNCTION public._telegram_essential_answer_patch(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._telegram_essential_answer_patch(text,text) TO service_role;

-- Quick Post source: same contract as before, plus awaiting_essential
-- answers. Return shape extended with payload + pending_field for rendering.
DROP FUNCTION IF EXISTS public.telegram_process_quick_post_source_update(uuid,bigint,text,bigint,bigint,text,text);
CREATE FUNCTION public.telegram_process_quick_post_source_update(
  _lease_token uuid, _update_id bigint, _payload_hash text,
  _telegram_user_id bigint, _telegram_chat_id bigint, _chat_type text,
  _text text)
RETURNS TABLE(is_new boolean, result_code text, draft_id uuid, actor_user_id uuid,
              payload jsonb, pending_field text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE
  _existing public.telegram_update_receipts%ROWTYPE;
  _draft public.telegram_opportunity_drafts%ROWTYPE;
  _linked_user_id uuid; _recruiter_id uuid; _outcome text; _trimmed text;
  _patch jsonb;
BEGIN
  IF _update_id IS NULL OR _update_id <= 0
     OR _payload_hash IS NULL OR _payload_hash !~ '^[0-9a-f]{64}$'
     OR _telegram_user_id IS NULL OR _telegram_user_id <= 0
     OR _telegram_chat_id IS NULL OR _telegram_chat_id = 0 THEN
    RAISE EXCEPTION 'telegram_update_invalid';
  END IF;
  IF _lease_token IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.telegram_poll_state s
     WHERE s.id = 1 AND s.lease_token = _lease_token AND s.lease_expires_at > now()) THEN
    RAISE EXCEPTION 'telegram_poll_lease_invalid';
  END IF;
  SELECT * INTO _existing FROM public.telegram_update_receipts r
   WHERE r.update_id = _update_id FOR UPDATE;
  IF FOUND THEN
    IF _existing.payload_hash = _payload_hash
       AND _existing.update_type = 'message'
       AND _existing.telegram_user_id IS NOT DISTINCT FROM _telegram_user_id
       AND _existing.telegram_chat_id IS NOT DISTINCT FROM _telegram_chat_id
       AND _existing.status = 'processed'
       AND _existing.result_code = ANY (ARRAY[
             'quick_post_source_reserved','quick_post_source_rejected',
             'quick_post_essential_answered','non_start_message']) THEN
      is_new := false; result_code := _existing.result_code;
      draft_id := NULL; actor_user_id := NULL; payload := NULL; pending_field := NULL;
      RETURN NEXT; RETURN;
    END IF;
    RAISE EXCEPTION 'telegram_update_conflict';
  END IF;

  _trimmed := btrim(COALESCE(_text, ''));
  payload := NULL; pending_field := NULL;

  IF _chat_type IS DISTINCT FROM 'private' OR _trimmed = '' THEN
    _outcome := 'non_start_message';
  ELSE
    -- Sequential essentials answer wins over new source ingestion.
    SELECT * INTO _draft FROM public.telegram_opportunity_drafts d
     WHERE d.telegram_user_id = _telegram_user_id
       AND d.telegram_chat_id = _telegram_chat_id
       AND d.state = 'awaiting_essential' AND d.expires_at > now()
     FOR UPDATE;
    IF FOUND THEN
      SELECT l.user_id INTO _linked_user_id FROM public.telegram_user_links l
       WHERE l.telegram_user_id = _telegram_user_id AND l.status = 'active';
      _recruiter_id := public._telegram_quick_post_recruiter(_telegram_user_id);
      IF _linked_user_id IS NULL OR _linked_user_id IS DISTINCT FROM _draft.actor_user_id
         OR _recruiter_id IS NULL OR _recruiter_id IS DISTINCT FROM _draft.recruiter_id THEN
        UPDATE public.telegram_opportunity_drafts
           SET state = 'failed', pending_field = NULL,
               last_error_code = 'permission_revoked'
         WHERE id = _draft.id;
        _outcome := 'quick_post_source_rejected';
      ELSIF length(_trimmed) > 500 THEN
        _outcome := 'quick_post_source_rejected';
        draft_id := _draft.id; pending_field := _draft.pending_field;
        payload := COALESCE(_draft.extracted_payload, '{}'::jsonb);
      ELSE
        _patch := public._telegram_quick_post_filter_payload(
          public._telegram_essential_answer_patch(_draft.pending_field, _trimmed));
        UPDATE public.telegram_opportunity_drafts
           SET state = 'review', pending_field = NULL,
               extracted_payload = COALESCE(extracted_payload, '{}'::jsonb) || _patch,
               last_error_code = NULL
         WHERE id = _draft.id
        RETURNING extracted_payload INTO payload;
        draft_id := _draft.id;
        _outcome := 'quick_post_essential_answered';
      END IF;
    ELSE
      SELECT * INTO _draft FROM public.telegram_opportunity_drafts d
       WHERE d.telegram_user_id = _telegram_user_id
         AND d.telegram_chat_id = _telegram_chat_id
         AND d.state = 'awaiting_input' AND d.expires_at > now()
       FOR UPDATE;
      IF NOT FOUND THEN
        _outcome := 'non_start_message';
      ELSE
        SELECT l.user_id INTO _linked_user_id FROM public.telegram_user_links l
         WHERE l.telegram_user_id = _telegram_user_id AND l.status = 'active';
        _recruiter_id := public._telegram_quick_post_recruiter(_telegram_user_id);
        IF _linked_user_id IS NULL OR _linked_user_id IS DISTINCT FROM _draft.actor_user_id
           OR _recruiter_id IS NULL OR _recruiter_id IS DISTINCT FROM _draft.recruiter_id THEN
          UPDATE public.telegram_opportunity_drafts
             SET state = 'failed', last_error_code = 'permission_revoked'
           WHERE id = _draft.id;
          _outcome := 'quick_post_source_rejected';
        ELSIF length(_trimmed) < 30 OR length(_trimmed) > 8000 THEN
          UPDATE public.telegram_opportunity_drafts
             SET last_error_code = 'source_length_invalid' WHERE id = _draft.id;
          _outcome := 'quick_post_source_rejected';
        ELSE
          UPDATE public.telegram_opportunity_drafts
             SET state = 'extracting', raw_source_text = _trimmed,
                 source_update_id = _update_id, last_error_code = NULL
           WHERE id = _draft.id;
          draft_id := _draft.id; actor_user_id := _draft.actor_user_id;
          _outcome := 'quick_post_source_reserved';
        END IF;
      END IF;
    END IF;
  END IF;

  INSERT INTO public.telegram_update_receipts
    (update_id, payload_hash, update_type, telegram_user_id, telegram_chat_id, status, result_code)
  VALUES (_update_id, _payload_hash, 'message', _telegram_user_id, _telegram_chat_id,
          'processed', _outcome);
  is_new := true; result_code := _outcome;
  RETURN NEXT;
END;
$function$;
REVOKE ALL ON FUNCTION public.telegram_process_quick_post_source_update(uuid,bigint,text,bigint,bigint,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_process_quick_post_source_update(uuid,bigint,text,bigint,bigint,text,text) TO service_role;

-- Driver relationship timeline for the recruiter dashboard. Authenticated;
-- caller must own or be staff of the workspace. Company-private, no blacklist.
CREATE OR REPLACE FUNCTION public.recruiter_driver_timeline(
  _recruiter_id uuid, _driver_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _uid uuid := auth.uid(); _allowed boolean;
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.recruiter_profiles rp
                  WHERE rp.id = _recruiter_id AND rp.user_id = _uid)
      OR EXISTS (SELECT 1 FROM public.recruiter_members m
                  WHERE m.recruiter_id = _recruiter_id
                    AND m.member_user_id = _uid AND m.status = 'active')
    INTO _allowed;
  IF NOT _allowed THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501'; END IF;
  RETURN jsonb_build_object(
    'applications', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id, 'status', a.status, 'submitted_at', a.submitted_at,
        'opportunity_title', o.title, 'follow_up_at', a.follow_up_at,
        'decline_reason', a.decline_reason,
        'phone_released', (a.contact_sharing_consent IS TRUE
          AND NULLIF(btrim(COALESCE(a.driver_phone_snapshot,'')),'') IS NOT NULL),
        'phone', CASE WHEN a.contact_sharing_consent IS TRUE
          THEN NULLIF(btrim(COALESCE(a.driver_phone_snapshot,'')),'') END,
        'preferred_contact_method', a.preferred_contact_method)
        ORDER BY a.submitted_at DESC NULLS LAST)
      FROM public.opportunity_applications a
      LEFT JOIN public.opportunities o ON o.id = a.opportunity_id
      WHERE a.recruiter_id = _recruiter_id AND a.driver_user_id = _driver_user_id),
      '[]'::jsonb),
    'contracts', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', c.id, 'status', c.status, 'title', c.title,
        'created_at', c.created_at, 'updated_at', c.updated_at)
        ORDER BY c.created_at DESC)
      FROM public.contracts c
      WHERE c.recruiter_id = _recruiter_id AND c.driver_user_id = _driver_user_id),
      '[]'::jsonb),
    'conversations', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'id', t.id, 'status', t.status, 'updated_at', t.updated_at,
        'last_message_at', (SELECT max(m.created_at)
                              FROM public.conversation_messages m
                             WHERE m.thread_id = t.id))
        ORDER BY t.updated_at DESC)
      FROM public.conversation_threads t
      WHERE t.recruiter_id = _recruiter_id AND t.driver_user_id = _driver_user_id),
      '[]'::jsonb),
    'contact_attempts', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
        'kind', ca.kind, 'channel', ca.channel, 'created_at', ca.created_at)
        ORDER BY ca.created_at DESC)
      FROM (SELECT * FROM public.recruiter_contact_attempts
             WHERE recruiter_id = _recruiter_id AND driver_user_id = _driver_user_id
             ORDER BY created_at DESC LIMIT 25) ca),
      '[]'::jsonb),
    'allow_calls', COALESCE((
      SELECT cp.allow_calls FROM public.driver_contact_preferences cp
       WHERE cp.user_id = _driver_user_id), true),
    'preferred_call_times', (
      SELECT cp.preferred_call_times FROM public.driver_contact_preferences cp
       WHERE cp.user_id = _driver_user_id));
END;
$function$;
REVOKE ALL ON FUNCTION public.recruiter_driver_timeline(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recruiter_driver_timeline(uuid,uuid) TO authenticated, service_role;

-- Web/Mini App Call tap audit (consent re-checked server-side).
CREATE OR REPLACE FUNCTION public.log_recruiter_contact_attempt(
  _recruiter_id uuid, _application_id uuid, _kind text, _channel text DEFAULT 'web')
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _uid uuid := auth.uid(); _a public.opportunity_applications%ROWTYPE;
  _allowed boolean;
BEGIN
  IF _uid IS NULL OR _kind NOT IN ('call','message') THEN RETURN false; END IF;
  SELECT EXISTS (SELECT 1 FROM public.recruiter_profiles rp
                  WHERE rp.id = _recruiter_id AND rp.user_id = _uid)
      OR EXISTS (SELECT 1 FROM public.recruiter_members m
                  WHERE m.recruiter_id = _recruiter_id
                    AND m.member_user_id = _uid AND m.status = 'active')
    INTO _allowed;
  IF NOT _allowed THEN RETURN false; END IF;
  SELECT * INTO _a FROM public.opportunity_applications
   WHERE id = _application_id AND recruiter_id = _recruiter_id;
  IF NOT FOUND THEN RETURN false; END IF;
  IF _kind = 'call' AND NOT (
       _a.contact_sharing_consent IS TRUE
       AND NULLIF(btrim(COALESCE(_a.driver_phone_snapshot,'')),'') IS NOT NULL
       AND COALESCE((SELECT cp.allow_calls FROM public.driver_contact_preferences cp
                      WHERE cp.user_id = _a.driver_user_id), true)) THEN
    RETURN false;
  END IF;
  INSERT INTO public.recruiter_contact_attempts
    (recruiter_id, actor_user_id, driver_user_id, application_id, kind, channel)
  VALUES (_recruiter_id, _uid, _a.driver_user_id, _a.id, _kind,
          CASE WHEN _channel IN ('web','mini_app','telegram') THEN _channel ELSE 'web' END);
  RETURN true;
END;
$function$;
REVOKE ALL ON FUNCTION public.log_recruiter_contact_attempt(uuid,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_recruiter_contact_attempt(uuid,uuid,text,text) TO authenticated, service_role;

COMMIT;
