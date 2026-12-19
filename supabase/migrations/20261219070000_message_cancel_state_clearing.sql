-- Message-confirm Cancel state clearing.
-- Cancel is visible and idempotent, clears all pending message state for
-- the actor/chat, and a Quick Post draft or a newer pending message clears
-- stale message-confirm state so it never blocks a job paste.
BEGIN;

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

-- A newer message-confirm replaces any older pending one for the same
-- actor/chat. The new row is excluded by id.
CREATE OR REPLACE FUNCTION public._telegram_clear_older_pending_messages()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public' AS $function$
BEGIN
  UPDATE public.telegram_pending_actions
     SET state = 'cancelled'
   WHERE id <> NEW.id
     AND actor_user_id = NEW.actor_user_id
     AND telegram_user_id = NEW.telegram_user_id
     AND telegram_chat_id = NEW.telegram_chat_id
     AND kind = 'message_driver'
     AND state = 'pending';
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public._telegram_clear_older_pending_messages() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS telegram_pending_actions_clear_older ON public.telegram_pending_actions;
CREATE TRIGGER telegram_pending_actions_clear_older
AFTER INSERT ON public.telegram_pending_actions
FOR EACH ROW EXECUTE FUNCTION public._telegram_clear_older_pending_messages();

-- Starting or feeding a Quick Post draft clears stale message-confirm
-- state for the same actor/chat. This covers /post, a job-like paste,
-- screenshot draft creation, and essential-answer progress.
CREATE OR REPLACE FUNCTION public._telegram_quick_post_clears_pending_message()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public' AS $function$
BEGIN
  IF NEW.state IN ('awaiting_input','extracting','awaiting_essential','review') THEN
    UPDATE public.telegram_pending_actions
       SET state = 'cancelled'
     WHERE actor_user_id = NEW.actor_user_id
       AND telegram_user_id = NEW.telegram_user_id
       AND telegram_chat_id = NEW.telegram_chat_id
       AND kind = 'message_driver'
       AND state = 'pending';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION public._telegram_quick_post_clears_pending_message() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS telegram_quick_post_clears_pending_message ON public.telegram_opportunity_drafts;
CREATE TRIGGER telegram_quick_post_clears_pending_message
AFTER INSERT OR UPDATE OF state ON public.telegram_opportunity_drafts
FOR EACH ROW EXECUTE FUNCTION public._telegram_quick_post_clears_pending_message();

COMMIT;
