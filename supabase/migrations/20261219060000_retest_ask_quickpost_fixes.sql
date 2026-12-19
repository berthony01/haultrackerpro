-- Retest fixes: ask-bot finds snapshot/profile names; job-like paste auto-starts Quick Post.
BEGIN;

-- Driver card descriptor for one application inside one workspace.
CREATE OR REPLACE FUNCTION public._recruiter_driver_card(
  _recruiter_id uuid, _application_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _a public.opportunity_applications%ROWTYPE; _name text; _title text;
  _contract text; _thread uuid; _thread_status text; _last_contact timestamptz;
  _allow_calls boolean; _call_times text; _apps integer;
BEGIN
  SELECT * INTO _a FROM public.opportunity_applications
   WHERE id = _application_id AND recruiter_id = _recruiter_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT COALESCE(NULLIF(btrim(_a.submission_snapshot->'driver_profile'->>'full_name'),''), NULLIF(btrim(dop.full_name),''), p.display_name) INTO _name FROM public.profiles p LEFT JOIN public.driver_opportunity_profiles dop ON dop.id = _a.driver_profile_id WHERE p.user_id = _a.driver_user_id;
  SELECT o.title INTO _title FROM public.opportunities o WHERE o.id = _a.opportunity_id;
  SELECT c.status::text INTO _contract FROM public.contracts c
   WHERE c.application_id = _a.id ORDER BY c.created_at DESC LIMIT 1;
  SELECT t.id, t.status INTO _thread, _thread_status
    FROM public.conversation_threads t
   WHERE t.recruiter_id = _recruiter_id AND t.driver_user_id = _a.driver_user_id
     AND t.status IN ('requested','active')
   ORDER BY t.updated_at DESC LIMIT 1;
  SELECT max(m.created_at) INTO _last_contact
    FROM public.conversation_messages m
    JOIN public.conversation_threads t ON t.id = m.thread_id
   WHERE t.recruiter_id = _recruiter_id AND t.driver_user_id = _a.driver_user_id;
  SELECT COALESCE(cp.allow_calls, true), cp.preferred_call_times
    INTO _allow_calls, _call_times
    FROM (SELECT 1) s
    LEFT JOIN public.driver_contact_preferences cp ON cp.user_id = _a.driver_user_id;
  SELECT count(*) INTO _apps FROM public.opportunity_applications
   WHERE recruiter_id = _recruiter_id AND driver_user_id = _a.driver_user_id;
  RETURN jsonb_build_object(
    'application_id', _a.id,
    'driver_user_id', _a.driver_user_id,
    'driver_name', COALESCE(NULLIF(btrim(_name), ''), 'Driver'),
    'opportunity_title', _title,
    'application_status', _a.status,
    'submitted_at', _a.submitted_at,
    'follow_up_at', _a.follow_up_at,
    'contract_status', _contract,
    'thread_id', _thread,
    'thread_status', _thread_status,
    'last_contact_at', _last_contact,
    'applications_in_workspace', _apps,
    'phone_released', (_a.contact_sharing_consent IS TRUE
      AND NULLIF(btrim(COALESCE(_a.driver_phone_snapshot,'')),'') IS NOT NULL),
    'phone', CASE WHEN _a.contact_sharing_consent IS TRUE
      THEN NULLIF(btrim(COALESCE(_a.driver_phone_snapshot,'')),'') END,
    'preferred_contact_method', _a.preferred_contact_method,
    'allow_calls', COALESCE(_allow_calls, true),
    'preferred_call_times', _call_times);
END;
$function$;
REVOKE ALL ON FUNCTION public._recruiter_driver_card(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._recruiter_driver_card(uuid,uuid) TO service_role;

-- Natural query: intent + name parsed in the pure adapter; this RPC only
-- resolves inside the recruiter's one workspace and records the receipt.
CREATE OR REPLACE FUNCTION public.telegram_process_recruiter_query_update(
  _lease_token uuid, _update_id bigint, _payload_hash text,
  _telegram_user_id bigint, _telegram_chat_id bigint, _chat_type text,
  _intent text, _name_query text, _message_body text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _existing public.telegram_update_receipts%ROWTYPE;
  _actor uuid; _recruiter uuid; _outcome text; _result jsonb;
  _matches uuid[]; _pending uuid;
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
  SELECT * INTO _existing FROM public.telegram_update_receipts
   WHERE update_id = _update_id FOR UPDATE;
  IF FOUND THEN
    IF _existing.payload_hash = _payload_hash AND _existing.status = 'processed'
       AND _existing.result_code LIKE 'recruiter_%' THEN
      RETURN jsonb_build_object('is_new', false, 'result_code', _existing.result_code);
    END IF;
    RAISE EXCEPTION 'telegram_update_conflict';
  END IF;

  _result := jsonb_build_object();
  IF _chat_type IS DISTINCT FROM 'private'
     OR _telegram_chat_id <> _telegram_user_id
     OR _intent NOT IN ('status','signed','message','call')
     OR length(btrim(COALESCE(_name_query,''))) < 2 THEN
    _outcome := 'recruiter_query_denied';
  ELSE
    SELECT l.user_id INTO _actor FROM public.telegram_user_links l
     WHERE l.telegram_user_id = _telegram_user_id AND l.status = 'active';
    _recruiter := public._telegram_quick_post_recruiter(_telegram_user_id);
    IF _actor IS NULL OR _recruiter IS NULL THEN
      _outcome := 'recruiter_query_denied';
    ELSE
      SELECT array_agg(a.id ORDER BY a.updated_at DESC) INTO _matches
        FROM public.opportunity_applications a
        JOIN public.profiles p ON p.user_id = a.driver_user_id
        LEFT JOIN public.driver_opportunity_profiles dop ON dop.id = a.driver_profile_id
       WHERE a.recruiter_id = _recruiter
         AND (p.display_name ILIKE '%' || btrim(_name_query) || '%'
           OR dop.full_name ILIKE '%' || btrim(_name_query) || '%'
           OR (a.submission_snapshot->'driver_profile'->>'full_name')
              ILIKE '%' || btrim(_name_query) || '%');
      IF _matches IS NULL OR array_length(_matches,1) = 0 THEN
        _outcome := 'recruiter_query_none';
      ELSIF array_length(_matches,1) > 1
            AND (SELECT count(DISTINCT driver_user_id)
                   FROM public.opportunity_applications WHERE id = ANY(_matches)) > 1 THEN
        _outcome := 'recruiter_query_ambiguous';
        _result := jsonb_build_object('candidates', (
          SELECT jsonb_agg(public._recruiter_driver_card(_recruiter, m))
            FROM unnest(_matches[1:5]) m));
      ELSE
        _result := jsonb_build_object('card',
          public._recruiter_driver_card(_recruiter, _matches[1]));
        IF _intent = 'message' THEN
          IF length(btrim(COALESCE(_message_body,''))) < 1
             OR length(btrim(_message_body)) > 4000 THEN
            _outcome := 'recruiter_message_unavailable';
          ELSE
            INSERT INTO public.telegram_pending_actions
              (actor_user_id, recruiter_id, telegram_user_id, telegram_chat_id,
               kind, application_id, payload)
            VALUES (_actor, _recruiter, _telegram_user_id, _telegram_chat_id,
               'message_driver', _matches[1],
               jsonb_build_object('body', btrim(_message_body)))
            RETURNING id INTO _pending;
            _outcome := 'recruiter_message_pending';
            _result := _result || jsonb_build_object('pending_id', _pending,
              'message_body', btrim(_message_body));
          END IF;
        ELSIF _intent = 'call' THEN
          _outcome := CASE
            WHEN (_result->'card'->>'phone_released')::boolean
             AND (_result->'card'->>'allow_calls')::boolean
            THEN 'recruiter_call_card' ELSE 'recruiter_call_blocked' END;
          IF _outcome = 'recruiter_call_card' THEN
            INSERT INTO public.recruiter_contact_attempts
              (recruiter_id, actor_user_id, driver_user_id, application_id, kind, channel)
            VALUES (_recruiter, _actor,
              (_result->'card'->>'driver_user_id')::uuid, _matches[1], 'call', 'telegram');
          END IF;
        ELSE
          _outcome := 'recruiter_query_card';
          INSERT INTO public.recruiter_contact_attempts
            (recruiter_id, actor_user_id, driver_user_id, application_id, kind, channel)
          VALUES (_recruiter, _actor,
            (_result->'card'->>'driver_user_id')::uuid, _matches[1], 'query', 'telegram');
        END IF;
      END IF;
    END IF;
  END IF;

  INSERT INTO public.telegram_update_receipts
    (update_id, payload_hash, update_type, telegram_user_id, telegram_chat_id, status, result_code)
  VALUES (_update_id, _payload_hash, 'message', _telegram_user_id, _telegram_chat_id,
          'processed', _outcome);
  RETURN _result || jsonb_build_object('is_new', true, 'result_code', _outcome,
    'intent', _intent);
END;
$function$;
REVOKE ALL ON FUNCTION public.telegram_process_recruiter_query_update(uuid,bigint,text,bigint,bigint,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_process_recruiter_query_update(uuid,bigint,text,bigint,bigint,text,text,text,text) TO service_role;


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
        -- Drop-anywhere Quick Post: a job-like paste starts its own draft,
        -- no /post command or button tap required first.
        SELECT l.user_id INTO _linked_user_id FROM public.telegram_user_links l
         WHERE l.telegram_user_id = _telegram_user_id AND l.status = 'active';
        _recruiter_id := public._telegram_quick_post_recruiter(_telegram_user_id);
        IF _linked_user_id IS NOT NULL AND _recruiter_id IS NOT NULL
           AND length(_trimmed) BETWEEN 30 AND 8000
           AND _trimmed ~* '(cdl|driver|hiring|dry van|reefer|flatbed|home time|cpm|per mile|weekly pay)' THEN
          INSERT INTO public.telegram_opportunity_drafts
            (actor_user_id, recruiter_id, telegram_user_id, telegram_chat_id,
             state, raw_source_text, source_update_id)
          VALUES (_linked_user_id, _recruiter_id, _telegram_user_id,
                  _telegram_chat_id, 'extracting', _trimmed, _update_id)
          RETURNING id INTO draft_id;
          actor_user_id := _linked_user_id;
          _outcome := 'quick_post_source_reserved';
        ELSE
          _outcome := 'non_start_message';
        END IF;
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


COMMIT;
