-- Recruiter ask-the-bot RPCs. Service-role only; identity from Telegram link,
-- workspace from the same exactly-one resolver Quick Post uses. Driver data
-- is scoped to that workspace's applications only. Phone leaves the database
-- only when the driver consented to contact sharing on that application and
-- has not opted out of calls.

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
  SELECT p.display_name INTO _name FROM public.profiles p WHERE p.user_id = _a.driver_user_id;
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
       WHERE a.recruiter_id = _recruiter
         AND p.display_name ILIKE '%' || btrim(_name_query) || '%';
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

-- r1: callbacks — message confirm/cancel, call, disambiguation pick,
-- essential skip/cancel. Payload ids are locators; everything re-authorized.
CREATE OR REPLACE FUNCTION public.telegram_process_recruiter_action_update(
  _lease_token uuid, _update_id bigint, _payload_hash text,
  _telegram_user_id bigint, _telegram_chat_id bigint, _chat_type text,
  _action text, _target_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _existing public.telegram_update_receipts%ROWTYPE;
  _actor uuid; _recruiter uuid; _outcome text; _result jsonb := '{}'::jsonb;
  _pending public.telegram_pending_actions%ROWTYPE;
  _card jsonb; _thread uuid; _draft public.telegram_opportunity_drafts%ROWTYPE;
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
       AND (_existing.result_code LIKE 'recruiter_%'
            OR _existing.result_code LIKE 'quick_post_essential_%'
            OR _existing.result_code = 'quick_post_cancelled') THEN
      RETURN jsonb_build_object('is_new', false, 'result_code', _existing.result_code);
    END IF;
    RAISE EXCEPTION 'telegram_update_conflict';
  END IF;

  SELECT l.user_id INTO _actor FROM public.telegram_user_links l
   WHERE l.telegram_user_id = _telegram_user_id AND l.status = 'active';
  _recruiter := public._telegram_quick_post_recruiter(_telegram_user_id);

  IF _chat_type IS DISTINCT FROM 'private' OR _telegram_chat_id <> _telegram_user_id
     OR _actor IS NULL OR _recruiter IS NULL OR _target_id IS NULL THEN
    _outcome := 'recruiter_action_invalid';
  ELSIF _action IN ('message_confirm','message_cancel') THEN
    SELECT * INTO _pending FROM public.telegram_pending_actions
     WHERE id = _target_id AND actor_user_id = _actor AND recruiter_id = _recruiter
       AND telegram_user_id = _telegram_user_id AND state = 'pending'
       AND expires_at > now() FOR UPDATE;
    IF NOT FOUND THEN
      _outcome := 'recruiter_message_unavailable';
    ELSIF _action = 'message_cancel' THEN
      UPDATE public.telegram_pending_actions SET state = 'cancelled' WHERE id = _pending.id;
      _outcome := 'recruiter_message_cancelled';
    ELSE
      _card := public._recruiter_driver_card(_recruiter, _pending.application_id);
      _thread := NULLIF(_card->>'thread_id','')::uuid;
      IF _thread IS NULL OR _card->>'thread_status' <> 'active' THEN
        _outcome := 'recruiter_message_unavailable';
        _result := jsonb_build_object('card', _card);
      ELSE
        PERFORM pg_catalog.set_config('request.jwt.claim.sub', _actor::text, true);
        IF NOT public.current_user_can_conversation_action(_thread, 'reply') THEN
          _outcome := 'recruiter_message_unavailable';
        ELSE
          BEGIN
            PERFORM public.conversation_post_message(_thread,
              _pending.payload->>'body',
              (md5('telegram-ask:' || _pending.id::text))::uuid);
            UPDATE public.telegram_pending_actions SET state = 'done' WHERE id = _pending.id;
            INSERT INTO public.recruiter_contact_attempts
              (recruiter_id, actor_user_id, driver_user_id, application_id, kind, channel)
            VALUES (_recruiter, _actor, (_card->>'driver_user_id')::uuid,
              _pending.application_id, 'message', 'telegram');
            _outcome := 'recruiter_message_sent';
            _result := jsonb_build_object('card', _card);
          EXCEPTION WHEN OTHERS THEN
            _outcome := 'recruiter_message_unavailable';
          END;
        END IF;
      END IF;
    END IF;
  ELSIF _action = 'call' THEN
    _card := public._recruiter_driver_card(_recruiter, _target_id);
    IF _card IS NULL THEN
      _outcome := 'recruiter_action_invalid';
    ELSIF (_card->>'phone_released')::boolean AND (_card->>'allow_calls')::boolean THEN
      INSERT INTO public.recruiter_contact_attempts
        (recruiter_id, actor_user_id, driver_user_id, application_id, kind, channel)
      VALUES (_recruiter, _actor, (_card->>'driver_user_id')::uuid, _target_id, 'call', 'telegram');
      _outcome := 'recruiter_call_card';
      _result := jsonb_build_object('card', _card);
    ELSE
      _outcome := 'recruiter_call_blocked';
      _result := jsonb_build_object('card', _card);
    END IF;
  ELSIF _action = 'pick' THEN
    _card := public._recruiter_driver_card(_recruiter, _target_id);
    IF _card IS NULL THEN
      _outcome := 'recruiter_action_invalid';
    ELSE
      _outcome := 'recruiter_query_card';
      _result := jsonb_build_object('card', _card);
    END IF;
  ELSIF _action IN ('essential_skip','essential_cancel') THEN
    SELECT * INTO _draft FROM public.telegram_opportunity_drafts
     WHERE id = _target_id AND actor_user_id = _actor AND recruiter_id = _recruiter
       AND telegram_user_id = _telegram_user_id
       AND state = 'awaiting_essential' AND expires_at > now() FOR UPDATE;
    IF NOT FOUND THEN
      _outcome := 'recruiter_action_invalid';
    ELSIF _action = 'essential_cancel' THEN
      UPDATE public.telegram_opportunity_drafts
         SET state = 'cancelled', pending_field = NULL WHERE id = _draft.id;
      _outcome := 'quick_post_cancelled';
    ELSE
      UPDATE public.telegram_opportunity_drafts
         SET state = 'review', pending_field = NULL WHERE id = _draft.id;
      _outcome := 'quick_post_essential_skipped';
      _result := jsonb_build_object('draft_id', _draft.id,
        'payload', COALESCE(_draft.extracted_payload, '{}'::jsonb));
    END IF;
  ELSE
    _outcome := 'recruiter_action_invalid';
  END IF;

  INSERT INTO public.telegram_update_receipts
    (update_id, payload_hash, update_type, telegram_user_id, telegram_chat_id, status, result_code)
  VALUES (_update_id, _payload_hash, 'callback_query', _telegram_user_id,
          _telegram_chat_id, 'processed', _outcome);
  RETURN _result || jsonb_build_object('is_new', true, 'result_code', _outcome);
END;
$function$;
REVOKE ALL ON FUNCTION public.telegram_process_recruiter_action_update(uuid,bigint,text,bigint,bigint,text,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_process_recruiter_action_update(uuid,bigint,text,bigint,bigint,text,text,uuid) TO service_role;

-- Begin sequential essentials: adapter computed the first missing field.
CREATE OR REPLACE FUNCTION public.telegram_quick_post_begin_essentials(
  _draft_id uuid, _field text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _draft public.telegram_opportunity_drafts%ROWTYPE;
BEGIN
  IF _field NOT IN ('exact_pay','home_time','trailer_type','hiring_area','route_type','title') THEN
    RETURN jsonb_build_object('state','unavailable');
  END IF;
  UPDATE public.telegram_opportunity_drafts
     SET state = 'awaiting_essential', pending_field = _field
   WHERE id = _draft_id AND state = 'review' AND expires_at > now()
  RETURNING * INTO _draft;
  IF NOT FOUND THEN RETURN jsonb_build_object('state','unavailable'); END IF;
  RETURN jsonb_build_object('state','awaiting_essential','draft_id',_draft.id,
    'pending_field',_field,'payload',COALESCE(_draft.extracted_payload,'{}'::jsonb));
END;
$function$;
REVOKE ALL ON FUNCTION public.telegram_quick_post_begin_essentials(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_quick_post_begin_essentials(uuid,text) TO service_role;

-- Bare screenshot: auto-start/resume draft, remember file, guidance reply.
-- No OCR in the bot (no paid AI, token-safe gateway); Mini App scans on-device.
CREATE OR REPLACE FUNCTION public.telegram_process_quick_post_photo_update(
  _lease_token uuid, _update_id bigint, _payload_hash text,
  _telegram_user_id bigint, _telegram_chat_id bigint, _chat_type text,
  _file_id text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _existing public.telegram_update_receipts%ROWTYPE;
  _actor uuid; _recruiter uuid; _outcome text; _draft_id uuid;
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
       AND _existing.result_code LIKE 'quick_post_photo_%' THEN
      RETURN jsonb_build_object('is_new', false, 'result_code', _existing.result_code);
    END IF;
    RAISE EXCEPTION 'telegram_update_conflict';
  END IF;
  SELECT l.user_id INTO _actor FROM public.telegram_user_links l
   WHERE l.telegram_user_id = _telegram_user_id AND l.status = 'active';
  _recruiter := public._telegram_quick_post_recruiter(_telegram_user_id);
  IF _chat_type IS DISTINCT FROM 'private' OR _telegram_chat_id <> _telegram_user_id
     OR _actor IS NULL OR _recruiter IS NULL THEN
    _outcome := 'quick_post_photo_denied';
  ELSE
    SELECT id INTO _draft_id FROM public.telegram_opportunity_drafts
     WHERE telegram_user_id = _telegram_user_id AND telegram_chat_id = _telegram_chat_id
       AND state IN ('awaiting_input','review','awaiting_essential')
       AND expires_at > now()
     ORDER BY created_at DESC LIMIT 1;
    IF _draft_id IS NULL THEN
      INSERT INTO public.telegram_opportunity_drafts
        (actor_user_id, recruiter_id, telegram_user_id, telegram_chat_id,
         state, source_file_id)
      VALUES (_actor, _recruiter, _telegram_user_id, _telegram_chat_id,
         'awaiting_input', _file_id)
      RETURNING id INTO _draft_id;
    ELSE
      UPDATE public.telegram_opportunity_drafts
         SET source_file_id = _file_id WHERE id = _draft_id;
    END IF;
    _outcome := 'quick_post_photo_guidance';
  END IF;
  INSERT INTO public.telegram_update_receipts
    (update_id, payload_hash, update_type, telegram_user_id, telegram_chat_id, status, result_code)
  VALUES (_update_id, _payload_hash, 'message', _telegram_user_id, _telegram_chat_id,
          'processed', _outcome);
  RETURN jsonb_build_object('is_new', true, 'result_code', _outcome, 'draft_id', _draft_id);
END;
$function$;
REVOKE ALL ON FUNCTION public.telegram_process_quick_post_photo_update(uuid,bigint,text,bigint,bigint,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_process_quick_post_photo_update(uuid,bigint,text,bigint,bigint,text,text) TO service_role;

-- Chat migration with lease + terminal receipt (idempotent redelivery).
CREATE OR REPLACE FUNCTION public.telegram_process_chat_migration_update(
  _lease_token uuid, _update_id bigint, _payload_hash text,
  _telegram_user_id bigint, _old_chat_id bigint, _new_chat_id bigint)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _existing public.telegram_update_receipts%ROWTYPE;
  _move jsonb; _outcome text;
BEGIN
  IF _update_id IS NULL OR _update_id <= 0
     OR _payload_hash IS NULL OR _payload_hash !~ '^[0-9a-f]{64}$' THEN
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
       AND _existing.result_code LIKE 'chat_migrat%' THEN
      RETURN jsonb_build_object('is_new', false, 'result_code', _existing.result_code);
    END IF;
    RAISE EXCEPTION 'telegram_update_conflict';
  END IF;
  _move := public.telegram_chat_migrate(_old_chat_id, _new_chat_id);
  _outcome := CASE WHEN COALESCE((_move->>'moved')::integer,0) > 0
                     OR _move->>'reason' = 'already_bound'
                   THEN 'chat_migrated' ELSE 'chat_migration_ignored' END;
  INSERT INTO public.telegram_update_receipts
    (update_id, payload_hash, update_type, telegram_user_id, telegram_chat_id, status, result_code)
  VALUES (_update_id, _payload_hash, 'message', _telegram_user_id, _new_chat_id,
          'processed', _outcome);
  RETURN jsonb_build_object('is_new', true, 'result_code', _outcome);
END;
$function$;
REVOKE ALL ON FUNCTION public.telegram_process_chat_migration_update(uuid,bigint,text,bigint,bigint,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_process_chat_migration_update(uuid,bigint,text,bigint,bigint,bigint) TO service_role;

COMMIT;
