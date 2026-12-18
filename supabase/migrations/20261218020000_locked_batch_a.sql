-- HaulTrackerPro Locked Batch A (Bert approved Dec 18, 2026).
-- Additive and idempotent. Driver Mini App support, safety preset alerts,
-- assigned/status notifications, audit-every-confirm, 10-minute undo.
-- Privacy: group alerts carry assignment/status only. No pay, expense or
-- net column exists in the alert outbox, so private money cannot leak.

-- Receipt vocabulary: add undo outcomes, preserve every existing value.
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
    'drop_load_already_handled','drop_load_expired','drop_load_denied','drop_load_incomplete',
    'drop_load_undone','drop_load_undo_expired'
  ]));

-- Assigned/status alert outbox. One row per recipient chat.
CREATE TABLE IF NOT EXISTS public.telegram_load_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id uuid NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  carrier_driver_relationship_id uuid NULL,
  telegram_chat_id bigint NOT NULL CHECK (telegram_chat_id <> 0),
  chat_kind text NOT NULL CHECK (chat_kind IN ('group','driver_private','safety_private')),
  event_type text NOT NULL CHECK (event_type IN ('assigned','status')),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','claimed','sent','failed')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  load_reference text NULL,
  pickup_location text NOT NULL DEFAULT '',
  dropoff_location text NOT NULL DEFAULT '',
  pickup_date text NOT NULL DEFAULT '',
  load_status text NOT NULL DEFAULT 'pending',
  telegram_message_id bigint NULL,
  last_error_code text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz NULL
);
CREATE INDEX IF NOT EXISTS telegram_load_alerts_pending_idx
  ON public.telegram_load_alerts (status, created_at) WHERE status IN ('pending','failed');
REVOKE ALL ON public.telegram_load_alerts FROM PUBLIC;
REVOKE ALL ON public.telegram_load_alerts FROM anon;
REVOKE ALL ON public.telegram_load_alerts FROM authenticated;
GRANT ALL ON public.telegram_load_alerts TO service_role;
ALTER TABLE public.telegram_load_alerts ENABLE ROW LEVEL SECURITY;
-- No policies: fail-closed for every non-service role.

-- Notification producer + audit-every-confirm.
-- Fires for dispatched loads only (relationship set): in-app notification to
-- the driver, group alert (assignment/status only), driver-private alert if
-- linked, safety-private alerts to linked staff holding loads_view +
-- loads_update_status without loads_dispatch, and a load_events audit row
-- for every create/status change not already audited by a dispatch RPC in
-- the same transaction window (dedupe: same load/event/status within 5s).
CREATE OR REPLACE FUNCTION public.locked_batch_a_load_notify()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
  _event text;
  _recruiter_id uuid;
  _binding_chat bigint;
  _driver_chat bigint;
BEGIN
  IF NEW.carrier_driver_relationship_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    _event := 'assigned';
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    _event := 'status';
  ELSE
    RETURN NEW;
  END IF;

  SELECT r.recruiter_id INTO _recruiter_id
    FROM public.carrier_driver_relationships r
   WHERE r.id = NEW.carrier_driver_relationship_id;

  -- Audit every confirm/status change (dedupe against RPC-written rows).
  IF NOT EXISTS (
    SELECT 1 FROM public.load_events e
     WHERE e.load_id = NEW.id
       AND e.event_type = CASE WHEN _event = 'assigned' THEN 'created' ELSE 'status_changed' END
       AND e.to_status IS NOT DISTINCT FROM NEW.status
       AND e.created_at > clock_timestamp() - interval '5 seconds'
  ) THEN
    INSERT INTO public.load_events (
      load_id, driver_user_id, recruiter_id, carrier_driver_relationship_id,
      actor_user_id, event_type, source_channel, from_status, to_status, metadata
    ) VALUES (
      NEW.id, NEW.user_id, _recruiter_id, NEW.carrier_driver_relationship_id,
      COALESCE(NEW.updated_by_user_id, NEW.created_by_user_id),
      CASE WHEN _event = 'assigned' THEN 'created' ELSE 'status_changed' END,
      CASE WHEN NEW.origin_channel = 'telegram' THEN 'telegram' ELSE 'web' END,
      CASE WHEN TG_OP = 'UPDATE' THEN OLD.status ELSE NULL END,
      NEW.status,
      jsonb_build_object('producer', 'locked_batch_a')
    );
  END IF;

  -- In-app notification for the driver (own data, pay allowed here only).
  INSERT INTO public.notifications (user_id, type, title, body, payload)
  VALUES (
    NEW.user_id,
    CASE WHEN _event = 'assigned' THEN 'load_assigned' ELSE 'load_status' END,
    CASE WHEN _event = 'assigned' THEN 'Load assigned' ELSE 'Load status updated' END,
    COALESCE(NEW.load_reference || ' · ', '') || NEW.pickup_location || ' to ' ||
      NEW.dropoff_location || ' · ' || NEW.status,
    jsonb_build_object('load_id', NEW.id, 'status', NEW.status)
  );

  SELECT b.telegram_chat_id INTO _binding_chat
    FROM public.telegram_chat_bindings b
   WHERE b.carrier_driver_relationship_id = NEW.carrier_driver_relationship_id
     AND b.status = 'active'
   LIMIT 1;
  IF _binding_chat IS NOT NULL THEN
    INSERT INTO public.telegram_load_alerts (
      load_id, carrier_driver_relationship_id, telegram_chat_id, chat_kind,
      event_type, load_reference, pickup_location, dropoff_location,
      pickup_date, load_status
    ) VALUES (
      NEW.id, NEW.carrier_driver_relationship_id, _binding_chat, 'group',
      _event, NEW.load_reference, NEW.pickup_location, NEW.dropoff_location,
      NEW.load_date::text, NEW.status
    );
  END IF;

  SELECT l.telegram_user_id INTO _driver_chat
    FROM public.telegram_user_links l
   WHERE l.user_id = NEW.user_id AND l.status = 'active'
   LIMIT 1;
  IF _driver_chat IS NOT NULL THEN
    INSERT INTO public.telegram_load_alerts (
      load_id, carrier_driver_relationship_id, telegram_chat_id, chat_kind,
      event_type, load_reference, pickup_location, dropoff_location,
      pickup_date, load_status
    ) VALUES (
      NEW.id, NEW.carrier_driver_relationship_id, _driver_chat, 'driver_private',
      _event, NEW.load_reference, NEW.pickup_location, NEW.dropoff_location,
      NEW.load_date::text, NEW.status
    );
  END IF;

  -- Safety preset alerts: linked staff with view+status, no dispatch.
  INSERT INTO public.telegram_load_alerts (
    load_id, carrier_driver_relationship_id, telegram_chat_id, chat_kind,
    event_type, load_reference, pickup_location, dropoff_location,
    pickup_date, load_status
  )
  SELECT NEW.id, NEW.carrier_driver_relationship_id, l.telegram_user_id,
         'safety_private', _event, NEW.load_reference, NEW.pickup_location,
         NEW.dropoff_location, NEW.load_date::text, NEW.status
    FROM public.recruiter_members m
    JOIN public.telegram_user_links l
      ON l.user_id = m.member_user_id AND l.status = 'active'
   WHERE m.recruiter_id = _recruiter_id
     AND m.status = 'active'
     AND COALESCE((m.permissions ->> 'loads_view')::boolean, false)
     AND COALESCE((m.permissions ->> 'loads_update_status')::boolean, false)
     AND NOT COALESCE((m.permissions ->> 'loads_dispatch')::boolean, false)
     AND l.telegram_user_id IS DISTINCT FROM _driver_chat;

  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS locked_batch_a_load_notify ON public.loads;
CREATE TRIGGER locked_batch_a_load_notify
  AFTER INSERT OR UPDATE OF status ON public.loads
  FOR EACH ROW EXECUTE FUNCTION public.locked_batch_a_load_notify();

-- Claim/mark RPCs for the poller drain (service_role only).
CREATE OR REPLACE FUNCTION public.telegram_claim_load_alerts(_limit integer DEFAULT 10)
RETURNS TABLE(alert_id uuid, telegram_chat_id bigint, chat_kind text,
              event_type text, load_reference text, pickup_location text,
              dropoff_location text, pickup_date text, status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
BEGIN
  RETURN QUERY
  WITH claimed AS (
    UPDATE public.telegram_load_alerts a
       SET status = 'claimed', attempts = a.attempts + 1
     WHERE a.id IN (
       SELECT id FROM public.telegram_load_alerts
        WHERE status IN ('pending','failed') AND attempts < 5
        ORDER BY created_at
        LIMIT LEAST(GREATEST(COALESCE(_limit, 10), 1), 25)
        FOR UPDATE SKIP LOCKED
     )
    RETURNING a.*
  )
  SELECT c.id, c.telegram_chat_id,
         CASE WHEN c.chat_kind = 'driver_private' THEN 'driver_private' ELSE 'group' END,
         c.event_type, c.load_reference, c.pickup_location,
         c.dropoff_location, c.pickup_date, c.load_status
    FROM claimed c;
END;
$function$;

CREATE OR REPLACE FUNCTION public.telegram_mark_load_alert_sent(
  _alert_id uuid, _telegram_message_id bigint DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
  UPDATE public.telegram_load_alerts
     SET status = 'sent', sent_at = now(),
         telegram_message_id = _telegram_message_id, last_error_code = NULL
   WHERE id = _alert_id;
$function$;

CREATE OR REPLACE FUNCTION public.telegram_mark_load_alert_failed(
  _alert_id uuid, _error_code text DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
  UPDATE public.telegram_load_alerts
     SET status = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'pending' END,
         last_error_code = left(COALESCE(_error_code, 'send_failed'), 80)
   WHERE id = _alert_id;
$function$;

REVOKE ALL ON FUNCTION public.telegram_claim_load_alerts(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.telegram_claim_load_alerts(integer) FROM anon;
REVOKE ALL ON FUNCTION public.telegram_claim_load_alerts(integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_claim_load_alerts(integer) TO service_role;
REVOKE ALL ON FUNCTION public.telegram_mark_load_alert_sent(uuid, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.telegram_mark_load_alert_sent(uuid, bigint) FROM anon;
REVOKE ALL ON FUNCTION public.telegram_mark_load_alert_sent(uuid, bigint) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_mark_load_alert_sent(uuid, bigint) TO service_role;
REVOKE ALL ON FUNCTION public.telegram_mark_load_alert_failed(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.telegram_mark_load_alert_failed(uuid, text) FROM anon;
REVOKE ALL ON FUNCTION public.telegram_mark_load_alert_failed(uuid, text) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_mark_load_alert_failed(uuid, text) TO service_role;

-- Drop-load action with the 10-minute undo window (replaces prior version;
-- confirm/edit/cancel behavior unchanged).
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
         'drop_load_denied','drop_load_incomplete','drop_load_duplicate','drop_load_invalid',
         'drop_load_undone','drop_load_undo_expired') THEN
      is_new := false;
      result_code := _existing.result_code;
      load_id := NULL;
      load_reference := NULL;
      RETURN NEXT;
      RETURN;
    END IF;
    RAISE EXCEPTION 'telegram_update_conflict';
  END IF;

  IF _action IS NULL OR _action NOT IN ('confirm','edit','cancel','undo')
     OR _proposal_id IS NULL
     OR _chat_type IS NULL OR _chat_type NOT IN ('group','supergroup') THEN
    _outcome := 'drop_load_invalid';
  END IF;

  IF _outcome IS NULL THEN
    SELECT * INTO _p FROM public.telegram_drop_load_proposals p
     WHERE p.id = _proposal_id FOR UPDATE;
    IF NOT FOUND OR _p.telegram_chat_id <> _telegram_chat_id THEN
      _outcome := 'drop_load_invalid';
    ELSIF _action = 'undo' AND _p.status <> 'confirmed' THEN
      _outcome := 'drop_load_already_handled';
      load_id := _p.created_load_id;
      load_reference := _p.load_reference;
    ELSIF _action <> 'undo' AND _p.status <> 'pending' THEN
      _outcome := 'drop_load_already_handled';
      load_id := _p.created_load_id;
      load_reference := _p.load_reference;
    ELSIF _action <> 'undo' AND _p.expires_at <= clock_timestamp() THEN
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

  -- Locked Batch A undo window: 10 minutes from Confirm, load still pending.
  -- Cancels (never deletes) so the audit log keeps the whole story.
  IF _outcome IS NULL AND _action = 'undo' THEN
    IF _p.decided_at IS NULL OR _p.decided_at < clock_timestamp() - interval '10 minutes'
       OR _p.created_load_id IS NULL THEN
      _outcome := 'drop_load_undo_expired';
    ELSE
      UPDATE public.loads l
         SET status = 'cancelled', updated_by_user_id = _reviewer
       WHERE l.id = _p.created_load_id AND l.status = 'pending'
       RETURNING l.id INTO load_id;
      IF load_id IS NULL THEN
        _outcome := 'drop_load_undo_expired';
      ELSE
        load_reference := _p.load_reference;
        _outcome := 'drop_load_undone';
      END IF;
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
