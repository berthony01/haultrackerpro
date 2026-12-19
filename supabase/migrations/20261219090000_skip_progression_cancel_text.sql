-- Skip progression + cancel/skip text (Dec 19 2026 retest defects).
-- 1. essential_skip now records the skipped field in
--    extracted_payload._skipped_essentials and returns the updated payload,
--    so the adapter asks the NEXT essential instead of looping on pay.
-- 2. Plain "cancel"/"skip" text while awaiting an essential cancels/skips
--    instead of being swallowed as an answer with no acknowledgement.
-- Idempotent CREATE OR REPLACE of the two live functions; no schema change.
BEGIN;

CREATE OR REPLACE FUNCTION public.telegram_process_recruiter_action_update(
  _lease_token uuid, _update_id bigint, _payload_hash text,
  _telegram_user_id bigint, _telegram_chat_id bigint, _chat_type text,
  _action text, _target_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _existing public.telegram_update_receipts%ROWTYPE; _payload jsonb;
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
  ELSIF _action = 'message_cancel' THEN
    -- Cancel is idempotent and clears every pending message for this actor
    -- and chat, including an expired or already-cancelled target. A stale
    -- confirm card can never leave state behind or block Quick Post.
    UPDATE public.telegram_pending_actions
       SET state = 'cancelled'
     WHERE actor_user_id = _actor
       AND telegram_user_id = _telegram_user_id
       AND telegram_chat_id = _telegram_chat_id
       AND kind = 'message_driver'
       AND state = 'pending';
    _outcome := 'recruiter_message_cancelled';
  ELSIF _action = 'message_confirm' THEN
    SELECT * INTO _pending FROM public.telegram_pending_actions
     WHERE id = _target_id AND actor_user_id = _actor AND recruiter_id = _recruiter
       AND telegram_user_id = _telegram_user_id AND state = 'pending'
       AND expires_at > now() FOR UPDATE;
    IF NOT FOUND THEN
      UPDATE public.telegram_pending_actions SET state = 'cancelled'
       WHERE actor_user_id = _actor AND telegram_user_id = _telegram_user_id
         AND telegram_chat_id = _telegram_chat_id
         AND kind = 'message_driver' AND state = 'pending';
      _outcome := 'recruiter_message_unavailable';
    ELSE
      _card := public._recruiter_driver_card(_recruiter, _pending.application_id);
      _thread := NULLIF(_card->>'thread_id','')::uuid;
      IF _thread IS NULL OR _card->>'thread_status' <> 'active' THEN
        UPDATE public.telegram_pending_actions SET state = 'cancelled'
         WHERE id = _pending.id AND state = 'pending';
        _outcome := 'recruiter_message_unavailable';
        _result := jsonb_build_object('card', _card);
      ELSE
        PERFORM pg_catalog.set_config('request.jwt.claim.sub', _actor::text, true);
        IF NOT public.current_user_can_conversation_action(_thread, 'reply') THEN
          UPDATE public.telegram_pending_actions SET state = 'cancelled'
           WHERE id = _pending.id AND state = 'pending';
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
            UPDATE public.telegram_pending_actions SET state = 'cancelled'
             WHERE id = _pending.id AND state = 'pending';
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
      -- Record the skipped field so the next prompt advances instead of
      -- re-asking the same essential (live retest: Skip looped on pay).
      UPDATE public.telegram_opportunity_drafts
         SET state = 'review', pending_field = NULL,
             extracted_payload = jsonb_set(
               COALESCE(extracted_payload, '{}'::jsonb),
               '{_skipped_essentials}',
               COALESCE(extracted_payload->'_skipped_essentials', '[]'::jsonb)
                 || to_jsonb(_draft.pending_field))
       WHERE id = _draft.id
      RETURNING extracted_payload INTO _payload;
      _outcome := 'quick_post_essential_skipped';
      _result := jsonb_build_object('draft_id', _draft.id,
        'payload', COALESCE(_payload, '{}'::jsonb));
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
             'quick_post_essential_answered','quick_post_essential_skipped',
             'quick_post_cancelled','non_start_message']) THEN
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
      ELSIF lower(_trimmed) IN ('cancel','cancel draft','stop') THEN
        UPDATE public.telegram_opportunity_drafts
           SET state = 'cancelled', pending_field = NULL WHERE id = _draft.id;
        draft_id := _draft.id;
        _outcome := 'quick_post_cancelled';
      ELSIF lower(_trimmed) IN ('skip','skip for now') THEN
        UPDATE public.telegram_opportunity_drafts
           SET state = 'review', pending_field = NULL,
               extracted_payload = jsonb_set(
                 COALESCE(extracted_payload, '{}'::jsonb),
                 '{_skipped_essentials}',
                 COALESCE(extracted_payload->'_skipped_essentials', '[]'::jsonb)
                   || to_jsonb(_draft.pending_field))
         WHERE id = _draft.id
        RETURNING extracted_payload INTO payload;
        draft_id := _draft.id;
        _outcome := 'quick_post_essential_skipped';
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
          -- A stale or superseded live draft must never jam the poller on
          -- the live-draft unique index (Dec 19 jam: expired Nov draft).
          UPDATE public.telegram_opportunity_drafts
             SET state = CASE WHEN expires_at <= now() THEN 'expired' ELSE 'cancelled' END,
                 pending_field = NULL
           WHERE telegram_user_id = _telegram_user_id
             AND telegram_chat_id = _telegram_chat_id
             AND state = ANY (ARRAY['awaiting_input','extracting','review','awaiting_essential']);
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
