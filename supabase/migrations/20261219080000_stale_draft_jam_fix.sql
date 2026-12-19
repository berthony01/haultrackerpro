-- Stale live Quick Post draft jam fix (Dec 19, 2026).
-- An expired Nov 6 awaiting_input draft held the live-draft unique index;
-- every new Quick Post paste raised 23505, jammed the poller at that
-- update, and blocked all later updates including message Cancel taps.
-- New drafts now supersede/expire prior live drafts before insert on every
-- insert path (source, photo, command), and stale rows are swept.
BEGIN;

UPDATE public.telegram_opportunity_drafts
   SET state = 'expired', pending_field = NULL
 WHERE state = ANY (ARRAY['awaiting_input','extracting','review','awaiting_essential'])
   AND expires_at <= now();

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
      UPDATE public.telegram_opportunity_drafts
         SET state = CASE WHEN expires_at <= now() THEN 'expired' ELSE 'cancelled' END,
             pending_field = NULL
       WHERE telegram_user_id = _telegram_user_id
         AND telegram_chat_id = _telegram_chat_id
         AND state = ANY (ARRAY['awaiting_input','extracting','review','awaiting_essential']);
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

CREATE OR REPLACE FUNCTION public.telegram_process_quick_post_command_update(
  _lease_token uuid,
  _update_id bigint,
  _payload_hash text,
  _telegram_user_id bigint,
  _telegram_chat_id bigint,
  _chat_type text
)
RETURNS TABLE(is_new boolean, result_code text, draft_id uuid)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
  _existing public.telegram_update_receipts%ROWTYPE;
  _actor_user_id uuid;
  _linked_chat_id bigint;
  _recruiter_id uuid;
  _outcome text;
  _draft_id uuid;
BEGIN
  IF _update_id IS NULL
     OR _update_id <= 0
     OR _payload_hash IS NULL
     OR _payload_hash !~ '^[0-9a-f]{64}$'
     OR _telegram_user_id IS NULL
     OR _telegram_user_id <= 0
     OR _telegram_chat_id IS NULL
     OR _telegram_chat_id = 0 THEN
    RAISE EXCEPTION 'telegram_update_invalid';
  END IF;

  IF _lease_token IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.telegram_poll_state s
     WHERE s.id = 1 AND s.lease_token = _lease_token AND s.lease_expires_at > now()
  ) THEN
    RAISE EXCEPTION 'telegram_poll_lease_invalid';
  END IF;

  SELECT * INTO _existing
    FROM public.telegram_update_receipts r
   WHERE r.update_id = _update_id
   FOR UPDATE;

  IF FOUND THEN
    IF _existing.payload_hash = _payload_hash
       AND _existing.update_type = 'message'
       AND _existing.telegram_user_id IS NOT DISTINCT FROM _telegram_user_id
       AND _existing.telegram_chat_id IS NOT DISTINCT FROM _telegram_chat_id
       AND _existing.status = 'processed'
       AND _existing.result_code = ANY (ARRAY[
             'quick_post_started', 'quick_post_denied', 'quick_post_unavailable'
           ]) THEN
      is_new := false;
      result_code := _existing.result_code;
      draft_id := NULL;
      RETURN NEXT;
      RETURN;
    END IF;

    RAISE EXCEPTION 'telegram_update_conflict';
  END IF;

  IF _chat_type IS DISTINCT FROM 'private' THEN
    -- A group can never start a Quick Post.
    _outcome := 'quick_post_denied';
  ELSE
    SELECT l.user_id, l.telegram_user_id INTO _actor_user_id, _linked_chat_id
      FROM public.telegram_user_links l
     WHERE l.telegram_user_id = _telegram_user_id
       AND l.status = 'active';

    IF _actor_user_id IS NULL OR _linked_chat_id IS DISTINCT FROM _telegram_chat_id THEN
      _outcome := 'quick_post_denied';
    ELSE
      _recruiter_id := public._telegram_quick_post_recruiter(_telegram_user_id);

      IF _recruiter_id IS NULL THEN
        -- Not a recruiter with create capability, or more than one eligible
        -- workspace: this bot flow refuses to guess a tenant.
        _outcome := 'quick_post_unavailable';
      ELSE
        -- Starting again abandons any live draft for this account+chat. A
        -- confirmed draft is terminal and is never touched.
        UPDATE public.telegram_opportunity_drafts d
           SET state = 'cancelled'
         WHERE d.telegram_user_id = _telegram_user_id
           AND d.telegram_chat_id = _telegram_chat_id
           AND d.state = ANY (ARRAY['awaiting_input', 'extracting', 'review', 'awaiting_essential']);

        INSERT INTO public.telegram_opportunity_drafts (
          actor_user_id, recruiter_id, telegram_user_id, telegram_chat_id, state
        ) VALUES (
          _actor_user_id, _recruiter_id, _telegram_user_id, _telegram_chat_id,
          'awaiting_input'
        )
        RETURNING id INTO _draft_id;

        _outcome := 'quick_post_started';
      END IF;
    END IF;
  END IF;

  INSERT INTO public.telegram_update_receipts (
    update_id, payload_hash, update_type,
    telegram_user_id, telegram_chat_id, status, result_code
  ) VALUES (
    _update_id, _payload_hash, 'message',
    _telegram_user_id, _telegram_chat_id, 'processed', _outcome
  );

  is_new := true;
  result_code := _outcome;
  draft_id := _draft_id;
  RETURN NEXT;
END;
$function$;

REVOKE ALL ON FUNCTION public.telegram_process_quick_post_command_update(uuid, bigint, text, bigint, bigint, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.telegram_process_quick_post_command_update(uuid, bigint, text, bigint, bigint, text) FROM anon;
REVOKE ALL ON FUNCTION public.telegram_process_quick_post_command_update(uuid, bigint, text, bigint, bigint, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_process_quick_post_command_update(uuid, bigint, text, bigint, bigint, text) TO service_role;

COMMIT;
