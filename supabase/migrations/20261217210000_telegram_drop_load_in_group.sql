-- HaulTrackerPro: drop-a-load-in-group (Bert approved Dec 17, 2026).
-- Additive and idempotent. A dispatcher drops load text in a driver-mapped
-- Telegram group; the deterministic parser (edge function, no paid AI) sends
-- structured fields here, a review proposal is stored, and NOTHING creates a
-- load until an authorized dispatcher (linked Telegram user with the
-- loads_dispatch permission in that workspace) taps Confirm. Confirm calls
-- the existing canonical telegram_dispatch_create_driver_load wrapper, so the
-- load lands on the mapped driver's board as the same single loads row the
-- Mini App dispatch creates (origin_channel='telegram', load_events audit).
--
-- Duplicate protection: one proposal per (chat, source update), one pending
-- proposal per (driver relationship, load reference), an existing canonical
-- load with the same reference for that driver blocks a new proposal, and
-- confirm is idempotent by proposal id (double-tap safe).
--
-- Telegram tables keep RLS enabled with zero client policies. Both RPCs are
-- security definer and granted to service_role only (the poller).

CREATE TABLE IF NOT EXISTS public.telegram_drop_load_proposals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  binding_id uuid NOT NULL REFERENCES public.telegram_chat_bindings(id) ON DELETE CASCADE,
  recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  carrier_driver_relationship_id uuid NOT NULL REFERENCES public.carrier_driver_relationships(id) ON DELETE CASCADE,
  telegram_chat_id bigint NOT NULL CHECK (telegram_chat_id <> 0),
  source_update_id bigint NOT NULL CHECK (source_update_id > 0),
  source_message_id bigint NULL CHECK (source_message_id IS NULL OR source_message_id > 0),
  source_payload_hash text NOT NULL CHECK (source_payload_hash ~ '^[0-9a-f]{64}$'),
  submitted_by_telegram_user_id bigint NOT NULL CHECK (submitted_by_telegram_user_id > 0),
  explicit_command boolean NOT NULL DEFAULT true,
  parsed jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(parsed) = 'object'),
  load_reference text NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','confirmed','cancelled','expired')),
  created_load_id uuid NULL REFERENCES public.loads(id) ON DELETE SET NULL,
  decided_by_user_id uuid NULL,
  decided_by_telegram_user_id bigint NULL,
  decision_update_id bigint NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 minutes'),
  decided_at timestamptz NULL,
  CONSTRAINT telegram_drop_load_proposals_chat_update_unique
    UNIQUE (telegram_chat_id, source_update_id),
  CONSTRAINT telegram_drop_load_proposals_window_check
    CHECK (expires_at > created_at AND expires_at <= created_at + interval '30 minutes'),
  CONSTRAINT telegram_drop_load_proposals_decision_check CHECK (
    (status = 'pending' AND decided_at IS NULL)
    OR (status IN ('confirmed','cancelled') AND decided_at IS NOT NULL
        AND decided_by_user_id IS NOT NULL
        AND decided_by_telegram_user_id > 0 AND decision_update_id > 0)
    OR (status = 'expired' AND decided_at IS NOT NULL)
  )
);

-- One live review per driver + reference at a time.
CREATE UNIQUE INDEX IF NOT EXISTS telegram_drop_load_proposals_one_pending_ref
  ON public.telegram_drop_load_proposals (carrier_driver_relationship_id, upper(load_reference))
  WHERE status = 'pending' AND load_reference IS NOT NULL;

CREATE INDEX IF NOT EXISTS telegram_drop_load_proposals_chat_status_idx
  ON public.telegram_drop_load_proposals (telegram_chat_id, status, created_at);

REVOKE ALL ON public.telegram_drop_load_proposals FROM PUBLIC;
REVOKE ALL ON public.telegram_drop_load_proposals FROM anon;
REVOKE ALL ON public.telegram_drop_load_proposals FROM authenticated;
GRANT ALL ON public.telegram_drop_load_proposals TO service_role;

ALTER TABLE public.telegram_drop_load_proposals ENABLE ROW LEVEL SECURITY;
-- Intentionally NO policies: fail-closed for every non-service role.

-- Additive receipt vocabulary: every existing value preserved exactly.
ALTER TABLE public.telegram_update_receipts
  DROP CONSTRAINT IF EXISTS telegram_update_receipts_result_code_check;
ALTER TABLE public.telegram_update_receipts
  ADD CONSTRAINT telegram_update_receipts_result_code_check
  CHECK (result_code = ANY (ARRAY[
    'link_success','link_rejected','non_private_message','non_start_message',
    'invalid_start_command','invalid_update_shape','bind_success','bind_rejected',
    'menu_recruiter','menu_linked_no_workspace','menu_unlinked','menu_driver',
    'menu_multi_role','menu_linked_unsupported',
    'conversation_accepted','conversation_passed','conversation_already_handled',
    'conversation_action_unavailable','conversation_action_denied','conversation_action_invalid',
    'conversation_reply_sent','conversation_reply_denied','conversation_reply_unavailable',
    'conversation_reply_invalid','conversation_reply_unroutable',
    'quick_post_started','quick_post_denied','quick_post_unavailable',
    'quick_post_source_reserved','quick_post_source_rejected','quick_post_created',
    'quick_post_already_completed','quick_post_create_blocked','quick_post_cancelled',
    'quick_post_restarted','quick_post_review_refreshed','quick_post_action_invalid',
    'quick_post_action_denied','quick_post_action_unavailable',
    'dispatch_review_proposed','dispatch_review_no_action','dispatch_review_accepted',
    'dispatch_review_rejected','dispatch_review_already_handled','dispatch_review_expired',
    'dispatch_review_stale','dispatch_review_denied','dispatch_review_invalid',
    'drop_load_proposed','drop_load_unmapped','drop_load_duplicate','drop_load_invalid',
    'drop_load_confirmed','drop_load_cancelled','drop_load_edit',
    'drop_load_already_handled','drop_load_expired','drop_load_denied','drop_load_incomplete'
  ]));

-- ---------------------------------------------------------------------------
-- Intake: receipt + proposal in ONE transaction; never creates a load.
-- `_parsed` is the deterministic parser output (structured fields only, no
-- raw group text). The driver is derived ONLY from the active group binding.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.telegram_process_drop_load_update(
  _lease_token uuid,
  _update_id bigint,
  _payload_hash text,
  _telegram_user_id bigint,
  _telegram_chat_id bigint,
  _chat_type text,
  _message_id bigint,
  _explicit_command boolean,
  _parsed jsonb
)
RETURNS TABLE(is_new boolean, result_code text, proposal_id uuid,
              driver_name text, parsed jsonb, expires_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
  _existing public.telegram_update_receipts%ROWTYPE;
  _binding public.telegram_chat_bindings%ROWTYPE;
  _driver_user_id uuid;
  _driver_name text;
  _ref text;
  _outcome text;
  _new_id uuid;
  _new_expires timestamptz;
  _clean jsonb;
BEGIN
  PERFORM pg_advisory_xact_lock(741030, 1);
  IF _update_id IS NULL OR _update_id <= 0
     OR _payload_hash IS NULL OR _payload_hash !~ '^[0-9a-f]{64}$'
     OR _telegram_user_id IS NULL OR _telegram_user_id <= 0
     OR _telegram_chat_id IS NULL OR _telegram_chat_id = 0
     OR _chat_type IS NULL OR _chat_type NOT IN ('group','supergroup')
     OR _parsed IS NULL OR jsonb_typeof(_parsed) <> 'object' THEN
    RAISE EXCEPTION 'telegram_update_invalid';
  END IF;

  IF _lease_token IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.telegram_poll_state s
     WHERE s.id = 1 AND s.lease_token = _lease_token
       AND s.lease_expires_at > clock_timestamp()
     FOR SHARE
  ) THEN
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
       AND _existing.result_code LIKE 'drop_load_%'
       AND _existing.result_code NOT IN ('drop_load_confirmed','drop_load_cancelled',
         'drop_load_edit','drop_load_already_handled','drop_load_expired',
         'drop_load_denied','drop_load_incomplete') THEN
      SELECT p.id, p.expires_at, p.parsed INTO _new_id, _new_expires, _clean
        FROM public.telegram_drop_load_proposals p
       WHERE p.telegram_chat_id = _telegram_chat_id
         AND p.source_update_id = _update_id;
      is_new := false;
      result_code := _existing.result_code;
      proposal_id := _new_id;
      driver_name := NULL;
      parsed := _clean;
      expires_at := _new_expires;
      RETURN NEXT;
      RETURN;
    END IF;
    RAISE EXCEPTION 'telegram_update_conflict';
  END IF;

  -- Whitelist the parser fields; anything else in the payload is dropped.
  _clean := jsonb_build_object(
    'pickup_location', _parsed->'pickup_location',
    'dropoff_location', _parsed->'dropoff_location',
    'pickup_date', _parsed->'pickup_date',
    'delivery_date', _parsed->'delivery_date',
    'pickup_time', _parsed->'pickup_time',
    'delivery_time', _parsed->'delivery_time',
    'load_reference', _parsed->'load_reference',
    'equipment', _parsed->'equipment',
    'loaded_miles', _parsed->'loaded_miles',
    'deadhead_miles', _parsed->'deadhead_miles',
    'total_miles', _parsed->'total_miles',
    'flat_rate_amount', _parsed->'flat_rate_amount',
    'rate_per_mile', _parsed->'rate_per_mile',
    'estimated_pay', _parsed->'estimated_pay',
    'pay_model', _parsed->'pay_model',
    'missing', COALESCE(_parsed->'missing', '[]'::jsonb),
    'warnings', COALESCE(_parsed->'warnings', '[]'::jsonb)
  );
  _ref := NULLIF(upper(btrim(COALESCE(_clean->>'load_reference', ''))), '');

  SELECT * INTO _binding FROM public.telegram_chat_bindings b
   WHERE b.telegram_chat_id = _telegram_chat_id AND b.status = 'active'
   FOR SHARE;

  IF _binding.id IS NULL OR _binding.carrier_driver_relationship_id IS NULL THEN
    _outcome := 'drop_load_unmapped';
  ELSE
    SELECT r.driver_user_id INTO _driver_user_id
      FROM public.carrier_driver_relationships r
     WHERE r.id = _binding.carrier_driver_relationship_id
       AND r.recruiter_id = _binding.recruiter_id
       AND r.status = 'active'
     FOR SHARE;
    IF _driver_user_id IS NULL THEN
      _outcome := 'drop_load_unmapped';
    END IF;
  END IF;

  IF _outcome IS NULL AND _ref IS NOT NULL THEN
    -- Same reference already on this driver's board: never duplicate.
    IF EXISTS (
      SELECT 1 FROM public.loads l
       WHERE l.carrier_driver_relationship_id = _binding.carrier_driver_relationship_id
         AND l.user_id = _driver_user_id
         AND upper(btrim(COALESCE(l.load_reference, ''))) = _ref
         AND l.status IN ('pending','en_route','completed')
    ) THEN
      _outcome := 'drop_load_duplicate';
    ELSE
      -- Retire expired reviews for this driver+ref, then dedupe live ones.
      UPDATE public.telegram_drop_load_proposals p
         SET status = 'expired', decided_at = now()
       WHERE p.carrier_driver_relationship_id = _binding.carrier_driver_relationship_id
         AND upper(COALESCE(p.load_reference, '')) = _ref
         AND p.status = 'pending' AND p.expires_at <= clock_timestamp();
      IF EXISTS (
        SELECT 1 FROM public.telegram_drop_load_proposals p
         WHERE p.carrier_driver_relationship_id = _binding.carrier_driver_relationship_id
           AND upper(COALESCE(p.load_reference, '')) = _ref
           AND p.status = 'pending'
      ) THEN
        _outcome := 'drop_load_duplicate';
      END IF;
    END IF;
  END IF;

  IF _outcome IS NULL THEN
    SELECT COALESCE(NULLIF(p.display_name, ''), 'Connected driver') INTO _driver_name
      FROM public.profiles p WHERE p.user_id = _driver_user_id;
    _driver_name := COALESCE(_driver_name, 'Connected driver');
    INSERT INTO public.telegram_drop_load_proposals (
      binding_id, recruiter_id, carrier_driver_relationship_id,
      telegram_chat_id, source_update_id, source_message_id, source_payload_hash,
      submitted_by_telegram_user_id, explicit_command, parsed, load_reference
    ) VALUES (
      _binding.id, _binding.recruiter_id, _binding.carrier_driver_relationship_id,
      _telegram_chat_id, _update_id, _message_id, _payload_hash,
      _telegram_user_id, COALESCE(_explicit_command, true), _clean, _ref
    )
    RETURNING id, telegram_drop_load_proposals.expires_at INTO _new_id, _new_expires;
    _outcome := 'drop_load_proposed';
  END IF;

  INSERT INTO public.telegram_update_receipts (
    update_id, payload_hash, update_type, telegram_user_id, telegram_chat_id,
    status, result_code
  ) VALUES (
    _update_id, _payload_hash, 'message', _telegram_user_id, _telegram_chat_id,
    'processed', _outcome
  );

  is_new := true;
  result_code := _outcome;
  proposal_id := _new_id;
  driver_name := _driver_name;
  parsed := _clean;
  expires_at := _new_expires;
  RETURN NEXT;
END;
$function$;

REVOKE ALL ON FUNCTION public.telegram_process_drop_load_update(uuid, bigint, text, bigint, bigint, text, bigint, boolean, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.telegram_process_drop_load_update(uuid, bigint, text, bigint, bigint, text, bigint, boolean, jsonb) FROM anon;
REVOKE ALL ON FUNCTION public.telegram_process_drop_load_update(uuid, bigint, text, bigint, bigint, text, bigint, boolean, jsonb) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_process_drop_load_update(uuid, bigint, text, bigint, bigint, text, bigint, boolean, jsonb) TO service_role;

-- ---------------------------------------------------------------------------
-- Review action: Confirm / Edit / Cancel. Confirm re-derives the reviewer
-- from the linked Telegram account, re-checks loads_dispatch in the bound
-- workspace, and creates the canonical load through the existing wrapper.
-- Edit is non-destructive guidance (resend corrected /load); Cancel discards.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.telegram_process_drop_load_action(
  _lease_token uuid,
  _update_id bigint,
  _payload_hash text,
  _telegram_user_id bigint,
  _telegram_chat_id bigint,
  _chat_type text,
  _action text,
  _proposal_id uuid
)
RETURNS TABLE(is_new boolean, result_code text, load_id uuid, load_reference text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
  _existing public.telegram_update_receipts%ROWTYPE;
  _p public.telegram_drop_load_proposals%ROWTYPE;
  _binding public.telegram_chat_bindings%ROWTYPE;
  _reviewer uuid;
  _driver_user_id uuid;
  _outcome text;
  _load public.loads%ROWTYPE;
  _notes text;
  _sqlstate text;
  _message text;
BEGIN
  PERFORM pg_advisory_xact_lock(741030, 1);
  IF _update_id IS NULL OR _update_id <= 0
     OR _payload_hash IS NULL OR _payload_hash !~ '^[0-9a-f]{64}$'
     OR _telegram_user_id IS NULL OR _telegram_user_id <= 0
     OR _telegram_chat_id IS NULL OR _telegram_chat_id = 0 THEN
    RAISE EXCEPTION 'telegram_update_invalid';
  END IF;

  IF _lease_token IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.telegram_poll_state s
     WHERE s.id = 1 AND s.lease_token = _lease_token
       AND s.lease_expires_at > clock_timestamp()
     FOR SHARE
  ) THEN
    RAISE EXCEPTION 'telegram_poll_lease_invalid';
  END IF;

  SELECT * INTO _existing FROM public.telegram_update_receipts r
   WHERE r.update_id = _update_id FOR UPDATE;
  IF FOUND THEN
    IF _existing.payload_hash = _payload_hash
       AND _existing.update_type = 'callback_query'
       AND _existing.telegram_user_id IS NOT DISTINCT FROM _telegram_user_id
       AND _existing.telegram_chat_id IS NOT DISTINCT FROM _telegram_chat_id
       AND _existing.status = 'processed'
       AND _existing.result_code IN ('drop_load_confirmed','drop_load_cancelled',
         'drop_load_edit','drop_load_already_handled','drop_load_expired',
         'drop_load_denied','drop_load_incomplete','drop_load_duplicate','drop_load_invalid') THEN
      is_new := false;
      result_code := _existing.result_code;
      load_id := NULL;
      load_reference := NULL;
      RETURN NEXT;
      RETURN;
    END IF;
    RAISE EXCEPTION 'telegram_update_conflict';
  END IF;

  IF _action IS NULL OR _action NOT IN ('confirm','edit','cancel')
     OR _proposal_id IS NULL
     OR _chat_type IS NULL OR _chat_type NOT IN ('group','supergroup') THEN
    _outcome := 'drop_load_invalid';
  END IF;

  IF _outcome IS NULL THEN
    SELECT * INTO _p FROM public.telegram_drop_load_proposals p
     WHERE p.id = _proposal_id FOR UPDATE;
    IF NOT FOUND OR _p.telegram_chat_id <> _telegram_chat_id THEN
      _outcome := 'drop_load_invalid';
    ELSIF _p.status <> 'pending' THEN
      _outcome := 'drop_load_already_handled';
      load_id := _p.created_load_id;
      load_reference := _p.load_reference;
    ELSIF _p.expires_at <= clock_timestamp() THEN
      UPDATE public.telegram_drop_load_proposals
         SET status = 'expired', decided_at = now() WHERE id = _p.id;
      _outcome := 'drop_load_expired';
    END IF;
  END IF;

  IF _outcome IS NULL THEN
    SELECT * INTO _binding FROM public.telegram_chat_bindings b
     WHERE b.telegram_chat_id = _telegram_chat_id AND b.status = 'active'
     FOR SHARE;
    SELECT l.user_id INTO _reviewer FROM public.telegram_user_links l
     WHERE l.telegram_user_id = _telegram_user_id AND l.status = 'active'
     FOR SHARE;
    SELECT r.driver_user_id INTO _driver_user_id
      FROM public.carrier_driver_relationships r
     WHERE r.id = _p.carrier_driver_relationship_id
       AND r.recruiter_id = _p.recruiter_id AND r.status = 'active'
     FOR SHARE;
    IF _binding.id IS NULL OR _binding.id <> _p.binding_id
       OR _binding.recruiter_id <> _p.recruiter_id
       OR _binding.carrier_driver_relationship_id IS DISTINCT FROM _p.carrier_driver_relationship_id
       OR _reviewer IS NULL OR _driver_user_id IS NULL THEN
      _outcome := 'drop_load_denied';
    END IF;
  END IF;

  IF _outcome IS NULL THEN
    PERFORM 1 FROM public.recruiter_profiles WHERE id = _p.recruiter_id FOR SHARE;
    PERFORM 1 FROM public.recruiter_members WHERE recruiter_id = _p.recruiter_id FOR SHARE;
    PERFORM pg_catalog.set_config('request.jwt.claim.sub', _reviewer::text, true);
    IF NOT public.current_user_can_dispatch_load_action(
         _p.recruiter_id, _p.carrier_driver_relationship_id, _driver_user_id,
         'loads_dispatch') THEN
      _outcome := 'drop_load_denied';
    END IF;
  END IF;

  IF _outcome IS NULL AND _action = 'edit' THEN
    -- Non-destructive: the card stays pending until cancelled, confirmed, or
    -- replaced by confirming a corrected resend. Guidance is sent by poller.
    _outcome := 'drop_load_edit';
  END IF;

  IF _outcome IS NULL AND _action = 'cancel' THEN
    UPDATE public.telegram_drop_load_proposals
       SET status = 'cancelled', decided_at = now(),
           decided_by_user_id = _reviewer,
           decided_by_telegram_user_id = _telegram_user_id,
           decision_update_id = _update_id
     WHERE id = _p.id;
    _outcome := 'drop_load_cancelled';
  END IF;

  IF _outcome IS NULL AND _action = 'confirm' THEN
    IF COALESCE(_p.parsed->>'pickup_location', '') = ''
       OR COALESCE(_p.parsed->>'dropoff_location', '') = ''
       OR COALESCE(_p.parsed->>'pickup_date', '') !~ '^\d{4}-\d{2}-\d{2}$'
       OR (COALESCE(_p.parsed->>'delivery_date', '') <> ''
           AND (_p.parsed->>'delivery_date') !~ '^\d{4}-\d{2}-\d{2}$')
       OR COALESCE(_p.parsed->>'load_reference', '') = ''
       OR _p.parsed->>'estimated_pay' IS NULL
       OR COALESCE(_p.parsed->>'pay_model', '') = '' THEN
      _outcome := 'drop_load_incomplete';
    ELSIF EXISTS (
      SELECT 1 FROM public.loads l
       WHERE l.carrier_driver_relationship_id = _p.carrier_driver_relationship_id
         AND l.user_id = _driver_user_id
         AND upper(btrim(COALESCE(l.load_reference, ''))) = upper(_p.load_reference)
         AND l.status IN ('pending','en_route','completed')
    ) THEN
      _outcome := 'drop_load_duplicate';
    ELSE
      _notes := NULLIF(btrim(concat_ws(' · ',
        CASE WHEN COALESCE(_p.parsed->>'equipment','') <> ''
             THEN 'Equipment: ' || (_p.parsed->>'equipment') END,
        CASE WHEN COALESCE(_p.parsed->>'pickup_time','') <> ''
             THEN 'Pickup time: ' || (_p.parsed->>'pickup_time') END,
        CASE WHEN COALESCE(_p.parsed->>'delivery_time','') <> ''
             THEN 'Delivery time: ' || (_p.parsed->>'delivery_time') END,
        'Dropped in driver Telegram group'
      )), '');
      BEGIN
        SELECT * INTO _load FROM public.telegram_dispatch_create_driver_load(
          _telegram_user_id,
          _telegram_chat_id,
          _p.carrier_driver_relationship_id,
          'tg-drop-load:v1:' || _p.id::text,
          (_p.parsed->>'pickup_date')::date,
          _p.parsed->>'pickup_location',
          _p.parsed->>'dropoff_location',
          _p.load_reference,
          NULLIF(_p.parsed->>'delivery_date', '')::date,
          COALESCE((_p.parsed->>'loaded_miles')::numeric, 0),
          COALESCE((_p.parsed->>'deadhead_miles')::numeric, 0),
          (_p.parsed->>'total_miles')::numeric,
          COALESCE((_p.parsed->>'rate_per_mile')::numeric, 0),
          _p.parsed->>'pay_model',
          (_p.parsed->>'flat_rate_amount')::numeric,
          NULL,
          0, 0, 0,
          (_p.parsed->>'estimated_pay')::numeric,
          _notes
        );
        UPDATE public.telegram_drop_load_proposals
           SET status = 'confirmed', decided_at = now(),
               decided_by_user_id = _reviewer,
               decided_by_telegram_user_id = _telegram_user_id,
               decision_update_id = _update_id,
               created_load_id = _load.id
         WHERE id = _p.id;
        load_id := _load.id;
        load_reference := _p.load_reference;
        _outcome := 'drop_load_confirmed';
      EXCEPTION
        WHEN OTHERS THEN
          GET STACKED DIAGNOSTICS _sqlstate = RETURNED_SQLSTATE, _message = MESSAGE_TEXT;
          IF _sqlstate = 'P0001' AND _message = ANY (ARRAY[
               'dispatch_not_authorized','telegram_actor_not_linked',
               'telegram_chat_not_bound','telegram_driver_relationship_not_available']) THEN
            _outcome := 'drop_load_denied';
          ELSIF _sqlstate = 'P0001' AND _message LIKE 'dispatch_invalid%' THEN
            _outcome := 'drop_load_incomplete';
          ELSE
            RAISE;
          END IF;
      END;
    END IF;
  END IF;

  INSERT INTO public.telegram_update_receipts (
    update_id, payload_hash, update_type, telegram_user_id, telegram_chat_id,
    status, result_code
  ) VALUES (
    _update_id, _payload_hash, 'callback_query', _telegram_user_id,
    _telegram_chat_id, 'processed', _outcome
  );

  is_new := true;
  result_code := _outcome;
  RETURN NEXT;
END;
$function$;

REVOKE ALL ON FUNCTION public.telegram_process_drop_load_action(uuid, bigint, text, bigint, bigint, text, text, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.telegram_process_drop_load_action(uuid, bigint, text, bigint, bigint, text, text, uuid) FROM anon;
REVOKE ALL ON FUNCTION public.telegram_process_drop_load_action(uuid, bigint, text, bigint, bigint, text, text, uuid) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_process_drop_load_action(uuid, bigint, text, bigint, bigint, text, text, uuid) TO service_role;
