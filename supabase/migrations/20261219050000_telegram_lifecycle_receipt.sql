-- Fix: lifecycle updates (/status, accept, arrived, documents...) never wrote
-- a terminal receipt, so telegram_advance_poll_cursor raised
-- telegram_poll_update_not_terminal forever and the poll queue jammed on the
-- first lifecycle update, repeating its card and blocking every later update.
-- This wrapper runs the existing lifecycle RPCs and writes the terminal
-- receipt in the same transaction, matching every other processor.
BEGIN;

CREATE OR REPLACE FUNCTION public.telegram_process_lifecycle_update(
  _lease_token uuid, _update_id bigint, _payload_hash text,
  _telegram_user_id bigint, _telegram_chat_id bigint, _update_type text,
  _action text, _load_id uuid DEFAULT NULL,
  _message_id bigint DEFAULT NULL, _file_id text DEFAULT NULL,
  _file_unique_id text DEFAULT NULL, _caption text DEFAULT NULL,
  _kind text DEFAULT NULL, _document_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _existing public.telegram_update_receipts%ROWTYPE; _result jsonb;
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
    IF _existing.payload_hash = _payload_hash AND _existing.status IN ('processed','ignored') THEN
      RETURN jsonb_build_object('is_new', false, 'result_code', _existing.result_code);
    END IF;
    RAISE EXCEPTION 'telegram_update_conflict';
  END IF;
  IF _action = 'document' THEN
    _result := public.telegram_lifecycle_document(
      _telegram_chat_id, _telegram_user_id, _message_id,
      _file_id, _file_unique_id, _caption, _kind);
  ELSIF _action = 'document_kind' THEN
    _result := public.telegram_lifecycle_document_kind(
      _telegram_chat_id, _telegram_user_id, _document_id, _kind);
  ELSE
    _result := public.telegram_lifecycle_action(
      _telegram_chat_id, _telegram_user_id, _action, _load_id);
  END IF;
  INSERT INTO public.telegram_update_receipts
    (update_id, payload_hash, update_type, telegram_user_id, telegram_chat_id, status, result_code)
  VALUES (_update_id, _payload_hash,
          CASE WHEN _update_type = 'callback_query' THEN 'callback_query' ELSE 'message' END,
          _telegram_user_id, _telegram_chat_id, 'processed',
          COALESCE(NULLIF(_result->>'result_code',''), 'lifecycle_denied'));
  RETURN _result || jsonb_build_object('is_new', true);
END;
$function$;
REVOKE ALL ON FUNCTION public.telegram_process_lifecycle_update(uuid,bigint,text,bigint,bigint,text,text,uuid,bigint,text,text,text,text,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_process_lifecycle_update(uuid,bigint,text,bigint,bigint,text,text,uuid,bigint,text,text,text,text,uuid) TO service_role;

COMMIT;

-- Receipt result_code whitelist must include lifecycle codes.
DO $do$
DECLARE _def text;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO _def FROM pg_constraint
   WHERE conname='telegram_update_receipts_result_code_check'
     AND conrelid='public.telegram_update_receipts'::regclass;
  IF _def IS NOT NULL AND _def NOT LIKE '%lifecycle_card%' THEN
    ALTER TABLE public.telegram_update_receipts
      DROP CONSTRAINT telegram_update_receipts_result_code_check;
    EXECUTE 'ALTER TABLE public.telegram_update_receipts ADD CONSTRAINT telegram_update_receipts_result_code_check '
      || replace(_def, ']))', ',''lifecycle_card''::text,''lifecycle_updated''::text,''lifecycle_denied''::text,''lifecycle_unmapped''::text,''lifecycle_no_active_load''::text,''lifecycle_wrong_stage''::text,''document_needs_kind''::text,''document_attached''::text,''document_duplicate''::text,''document_already_handled''::text]))');
  END IF;
END $do$;
