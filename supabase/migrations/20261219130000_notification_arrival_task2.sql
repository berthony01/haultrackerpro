-- HaulTrackerPro Task 2 (Dec 19, 2026): notification arrival proof/fix.
-- Additive and idempotent. No price, Stripe, domain, or credential change.
-- Defects fixed:
-- 1. Bell realtime never fired: public.notifications was not in the
--    supabase_realtime publication, so arrival waited for the 60s poll.
-- 2. Claimed load/driver-conversation alerts were lost forever if the
--    poller died after claim (no lease recovery), and retries had no
--    backoff. Stale claims now recover after 10 minutes; failures back
--    off 1/4/9/16 minutes and stop at the existing attempt caps.
-- 3. Lifecycle reminders had no claim, no attempt cap, no backoff, and
--    unsent reminders for loads that moved on (or whose group binding
--    ended) stayed eligible forever, so a recovered bot could flood a
--    group with stale cards. Reminders are now claimed, capped,
--    backoff-spaced, suppressed when stale, and a pass-2 escalation
--    supersedes an unsent pass-1 instead of posting both.
-- 4. telegram_lifecycle_reminder_sent wrote a duplicate load_events row
--    on every call. It now records the event only on the real transition.
-- 5. Safety-private load alerts were collapsed to group wording with no
--    button. The claim now returns the real chat_kind.
-- 6. A driver changing their own load status in the app got a bell and a
--    private Telegram alert about their own tap. Self status changes skip
--    the driver bell/private alert; group and safety alerts still fire.

-- 1. Realtime publication for the bell.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
     WHERE pubname = 'supabase_realtime'
       AND schemaname = 'public' AND tablename = 'notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
  END IF;
END $$;

-- 2. Claim lease + backoff columns.
ALTER TABLE public.telegram_load_alerts
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NULL;
ALTER TABLE public.telegram_driver_conversation_deliveries
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NULL;
ALTER TABLE public.telegram_load_reminders
  ADD COLUMN IF NOT EXISTS attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS claimed_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS next_attempt_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS last_error_code text NULL,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending';
UPDATE public.telegram_load_reminders
   SET status = 'sent'
 WHERE sent_at IS NOT NULL AND status = 'pending';
ALTER TABLE public.telegram_load_reminders
  DROP CONSTRAINT IF EXISTS telegram_load_reminders_status_check;
ALTER TABLE public.telegram_load_reminders
  ADD CONSTRAINT telegram_load_reminders_status_check
  CHECK (status IN ('pending','claimed','sent','failed','suppressed'));

-- Load alert claim: preference/link recheck kept from Fix Batch 4, plus
-- stale-claim recovery, backoff, and the real chat_kind.
CREATE OR REPLACE FUNCTION public.telegram_claim_load_alerts(_limit integer DEFAULT 10)
RETURNS TABLE(alert_id uuid, telegram_chat_id bigint, chat_kind text,
              event_type text, load_reference text, pickup_location text,
              dropoff_location text, pickup_date text, status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
#variable_conflict use_column
BEGIN
  UPDATE public.telegram_load_alerts a
     SET status = 'failed', attempts = 5,
         last_error_code = 'suppressed_preference_or_link'
   WHERE a.status IN ('pending','failed') AND a.attempts < 5
     AND a.chat_kind IN ('driver_private','safety_private')
     AND NOT EXISTS (
       SELECT 1
         FROM public.telegram_user_links l
         LEFT JOIN public.notification_preferences p ON p.user_id = l.user_id
        WHERE l.telegram_user_id = a.telegram_chat_id
          AND l.status = 'active'
          AND COALESCE(p.telegram_enabled, true)
          AND COALESCE(p.load_events, true)
     );
  -- Group migrated since enqueue: retarget group alerts to the current
  -- active binding chat instead of failing against the dead chat id
  -- forever (TEST-001/TEST-002 alerts pointed at the pre-migration chat).
  UPDATE public.telegram_load_alerts a
     SET telegram_chat_id = b.telegram_chat_id
    FROM public.telegram_chat_bindings b
   WHERE a.chat_kind = 'group'
     AND a.status IN ('pending','failed') AND a.attempts < 5
     AND b.carrier_driver_relationship_id = a.carrier_driver_relationship_id
     AND b.status = 'active'
     AND b.telegram_chat_id <> a.telegram_chat_id;
  -- Recover claims whose poller died before mark sent/failed.
  UPDATE public.telegram_load_alerts a
     SET status = CASE WHEN a.attempts >= 5 THEN 'failed' ELSE 'pending' END,
         claimed_at = NULL,
         last_error_code = 'stale_claim_recovered'
   WHERE a.status = 'claimed'
     AND a.claimed_at IS NOT NULL
     AND a.claimed_at < now() - interval '10 minutes';
  RETURN QUERY
  WITH claimed AS (
    UPDATE public.telegram_load_alerts a
       SET status = 'claimed', attempts = a.attempts + 1, claimed_at = now()
     WHERE a.id IN (
       SELECT id FROM public.telegram_load_alerts
        WHERE status IN ('pending','failed') AND attempts < 5
          AND (next_attempt_at IS NULL OR next_attempt_at <= now())
        ORDER BY created_at
        LIMIT LEAST(GREATEST(COALESCE(_limit, 10), 1), 25)
        FOR UPDATE SKIP LOCKED
     )
    RETURNING a.*
  )
  SELECT c.id, c.telegram_chat_id, c.chat_kind,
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
     SET status = 'sent', sent_at = now(), claimed_at = NULL,
         telegram_message_id = _telegram_message_id, last_error_code = NULL
   WHERE id = _alert_id AND status = 'claimed';
$function$;

CREATE OR REPLACE FUNCTION public.telegram_mark_load_alert_failed(
  _alert_id uuid, _error_code text DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
  UPDATE public.telegram_load_alerts
     SET status = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'pending' END,
         claimed_at = NULL,
         next_attempt_at = CASE WHEN attempts >= 5 THEN NULL
           ELSE now() + make_interval(mins => attempts * attempts) END,
         last_error_code = left(COALESCE(_error_code, 'send_failed'), 80)
   WHERE id = _alert_id AND status = 'claimed';
$function$;

-- Driver conversation claim: stale-claim recovery + backoff.
CREATE OR REPLACE FUNCTION public.telegram_claim_driver_conversation_deliveries(_limit integer DEFAULT 10)
RETURNS TABLE(delivery_id uuid, telegram_chat_id bigint, thread_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _max integer := LEAST(GREATEST(COALESCE(_limit, 10), 1), 25); _row record; _chat bigint;
BEGIN
  UPDATE public.telegram_driver_conversation_deliveries d
     SET status = CASE WHEN d.attempts >= 3 THEN 'failed' ELSE 'pending' END,
         claimed_at = NULL, last_error_code = 'stale_claim_recovered',
         updated_at = now()
   WHERE d.status = 'claimed'
     AND d.claimed_at IS NOT NULL
     AND d.claimed_at < now() - interval '10 minutes';
  FOR _row IN
    SELECT d.id, d.thread_id, d.recipient_user_id
      FROM public.telegram_driver_conversation_deliveries d
      JOIN public.conversation_threads t ON t.id = d.thread_id
     WHERE d.status = 'pending' AND t.status = 'active'
       AND t.driver_user_id = d.recipient_user_id
       AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= now())
     ORDER BY d.created_at
     FOR UPDATE OF d SKIP LOCKED
     LIMIT _max
  LOOP
    IF NOT public.d_telegram_conversation_allowed(_row.recipient_user_id) THEN
      UPDATE public.telegram_driver_conversation_deliveries
         SET status = 'skipped', last_error_code = 'preference_off', updated_at = now()
       WHERE id = _row.id;
      CONTINUE;
    END IF;
    SELECT l.telegram_user_id INTO _chat FROM public.telegram_user_links l
     WHERE l.user_id = _row.recipient_user_id AND l.status = 'active';
    IF _chat IS NULL THEN
      UPDATE public.telegram_driver_conversation_deliveries
         SET status = 'skipped', last_error_code = 'telegram_link_inactive', updated_at = now()
       WHERE id = _row.id;
      CONTINUE;
    END IF;
    UPDATE public.telegram_driver_conversation_deliveries
       SET status = 'claimed', attempts = attempts + 1, claimed_at = now(),
           telegram_chat_id = _chat, updated_at = now()
     WHERE id = _row.id;
    delivery_id := _row.id; telegram_chat_id := _chat; thread_id := _row.thread_id;
    RETURN NEXT;
  END LOOP;
  RETURN;
END $$;

CREATE OR REPLACE FUNCTION public.telegram_mark_driver_conversation_delivery_failed(
  _delivery_id uuid, _error_code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _n integer;
BEGIN
  UPDATE public.telegram_driver_conversation_deliveries
     SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'pending' END,
         claimed_at = NULL,
         next_attempt_at = CASE WHEN attempts >= 3 THEN NULL
           ELSE now() + make_interval(mins => attempts * attempts) END,
         last_error_code = CASE WHEN _error_code ~ '^[a-z0-9_]{3,64}$'
           THEN _error_code ELSE 'telegram_gateway_error' END,
         updated_at = now()
   WHERE id = _delivery_id AND status = 'claimed';
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n = 1;
END $$;

-- Recruiter conversation alert/delivery stale claims: one recovery sweep
-- the poller runs before draining, so a dead poller cannot lose them.
CREATE OR REPLACE FUNCTION public.telegram_reclaim_stale_notification_claims()
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth' AS $$
DECLARE _n integer := 0; _m integer;
BEGIN
  UPDATE public.telegram_conversation_alerts
     SET status = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'pending' END,
         claimed_at = NULL, last_error_code = 'stale_claim_recovered',
         updated_at = now()
   WHERE status = 'claimed' AND claimed_at IS NOT NULL
     AND claimed_at < now() - interval '10 minutes';
  GET DIAGNOSTICS _m = ROW_COUNT; _n := _n + _m;
  UPDATE public.telegram_conversation_message_deliveries
     SET status = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'pending' END,
         claimed_at = NULL, last_error_code = 'stale_claim_recovered',
         updated_at = now()
   WHERE status = 'claimed' AND claimed_at IS NOT NULL
     AND claimed_at < now() - interval '10 minutes';
  GET DIAGNOSTICS _m = ROW_COUNT; _n := _n + _m;
  RETURN _n;
END $$;
REVOKE ALL ON FUNCTION public.telegram_reclaim_stale_notification_claims()
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_reclaim_stale_notification_claims()
  TO service_role;

-- 3/4. Reminders: claim, cap, backoff, stale suppression, pass-2 wins.
CREATE OR REPLACE FUNCTION public.telegram_lifecycle_reminders_due()
RETURNS TABLE (reminder_id uuid, load_id uuid, telegram_chat_id bigint,
  kind text, pass integer, reference text, pickup text, dropoff text,
  pickup_date date, delivery_date date, stage text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public','auth'
AS $function$
#variable_conflict use_column
BEGIN
  INSERT INTO public.telegram_load_reminders (load_id, telegram_chat_id, kind, pass)
  SELECT l.id, b.telegram_chat_id, k.kind, k.pass
  FROM public.loads l
  JOIN public.telegram_chat_bindings b
    ON b.carrier_driver_relationship_id = l.carrier_driver_relationship_id
   AND b.status = 'active'
  CROSS JOIN LATERAL (VALUES
    ('awaiting_accept', 1, COALESCE(l.lifecycle_stage,'awaiting_accept')='awaiting_accept'
       AND l.created_at <= now() - interval '15 minutes'),
    ('awaiting_accept', 2, COALESCE(l.lifecycle_stage,'awaiting_accept')='awaiting_accept'
       AND l.created_at <= now() - interval '45 minutes'),
    ('pickup_approaching', 1, COALESCE(l.lifecycle_stage,'awaiting_accept')
       IN ('awaiting_accept','accepted','en_route')
       AND now() >= (l.load_date + time '12:00') - interval '2 hours'),
    ('pickup_approaching', 2, COALESCE(l.lifecycle_stage,'awaiting_accept')
       IN ('awaiting_accept','accepted','en_route')
       AND now() >= (l.load_date + time '12:00') + interval '1 hour'),
    ('delivery_overdue', 1, l.dropoff_date IS NOT NULL
       AND COALESCE(l.lifecycle_stage,'') NOT IN ('delivered','pod_uploaded','rejected','cancelled')
       AND now() >= ((l.dropoff_date + 1) + time '12:00')),
    ('pod_missing', 1, l.lifecycle_stage='delivered'
       AND COALESCE(l.lifecycle_updated_at, l.updated_at) <= now() - interval '4 hours'),
    ('pod_missing', 2, l.lifecycle_stage='delivered'
       AND COALESCE(l.lifecycle_updated_at, l.updated_at) <= now() - interval '24 hours')
  ) AS k(kind, pass, due)
  WHERE l.carrier_driver_relationship_id IS NOT NULL AND k.due
  ON CONFLICT (load_id, kind, pass) DO NOTHING;

  -- Recover dead claims, then suppress anything stale: the load moved
  -- past the reminder, the binding ended, the row is over a week old,
  -- or a pass-2 escalation supersedes an unsent pass-1.
  UPDATE public.telegram_load_reminders r
     SET status = CASE WHEN r.attempts >= 5 THEN 'failed' ELSE 'pending' END,
         claimed_at = NULL, last_error_code = 'stale_claim_recovered'
   WHERE r.status = 'claimed' AND r.claimed_at IS NOT NULL
     AND r.claimed_at < now() - interval '10 minutes';

  UPDATE public.telegram_load_reminders r
     SET status = 'suppressed', last_error_code = 'stale_or_superseded'
    FROM public.loads l
   WHERE l.id = r.load_id
     AND r.status IN ('pending','claimed')
     AND r.sent_at IS NULL
     AND (
       r.created_at < now() - interval '7 days'
       OR NOT EXISTS (
         SELECT 1 FROM public.telegram_chat_bindings b
          WHERE b.telegram_chat_id = r.telegram_chat_id
            AND b.carrier_driver_relationship_id = l.carrier_driver_relationship_id
            AND b.status = 'active')
       OR (r.kind = 'awaiting_accept'
           AND COALESCE(l.lifecycle_stage,'awaiting_accept') <> 'awaiting_accept')
       OR (r.kind = 'pickup_approaching'
           AND COALESCE(l.lifecycle_stage,'awaiting_accept')
               NOT IN ('awaiting_accept','accepted','en_route'))
       OR (r.kind = 'delivery_overdue'
           AND COALESCE(l.lifecycle_stage,'')
               IN ('delivered','pod_uploaded','rejected','cancelled'))
       OR (r.kind = 'pod_missing' AND COALESCE(l.lifecycle_stage,'') <> 'delivered')
       OR (r.pass = 1 AND EXISTS (
             SELECT 1 FROM public.telegram_load_reminders r2
              WHERE r2.load_id = r.load_id AND r2.kind = r.kind AND r2.pass = 2
                AND r2.status IN ('pending','claimed','sent')))
     );

  RETURN QUERY
  WITH claimed AS (
    UPDATE public.telegram_load_reminders r
       SET status = 'claimed', attempts = r.attempts + 1, claimed_at = now()
     WHERE r.id IN (
       SELECT id FROM public.telegram_load_reminders
        WHERE status = 'pending' AND sent_at IS NULL AND attempts < 5
          AND (next_attempt_at IS NULL OR next_attempt_at <= now())
        ORDER BY created_at LIMIT 25
        FOR UPDATE SKIP LOCKED
     )
    RETURNING r.*
  )
  SELECT c.id, c.load_id, c.telegram_chat_id, c.kind, c.pass,
    l.load_reference, l.pickup_location, l.dropoff_location,
    l.load_date, l.dropoff_date, COALESCE(l.lifecycle_stage,'awaiting_accept')
  FROM claimed c
  JOIN public.loads l ON l.id = c.load_id;
END $function$;

CREATE OR REPLACE FUNCTION public.telegram_lifecycle_reminder_sent(_reminder_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _r public.telegram_load_reminders%ROWTYPE;
BEGIN
  UPDATE public.telegram_load_reminders
     SET sent_at = now(), status = 'sent', claimed_at = NULL,
         escalated_at = CASE WHEN pass = 2 THEN now() ELSE escalated_at END
   WHERE id = _reminder_id AND sent_at IS NULL
  RETURNING * INTO _r;
  IF _r.id IS NULL THEN RETURN; END IF;
  INSERT INTO public.load_events (load_id, driver_user_id, recruiter_id,
    carrier_driver_relationship_id, event_type, source_channel, metadata)
  SELECT _r.load_id, l.user_id, b.recruiter_id, l.carrier_driver_relationship_id,
    'reminder','telegram',
    jsonb_build_object('kind',_r.kind,'pass',_r.pass,'escalated',_r.pass=2)
  FROM public.loads l
  LEFT JOIN public.telegram_chat_bindings b
    ON b.telegram_chat_id = _r.telegram_chat_id AND b.status='active'
  WHERE l.id = _r.load_id;
END $function$;

CREATE OR REPLACE FUNCTION public.telegram_lifecycle_reminder_failed(
  _reminder_id uuid, _error_code text DEFAULT NULL)
RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
  UPDATE public.telegram_load_reminders
     SET status = CASE WHEN attempts >= 5 THEN 'failed' ELSE 'pending' END,
         claimed_at = NULL,
         next_attempt_at = CASE WHEN attempts >= 5 THEN NULL
           ELSE now() + make_interval(mins => attempts * attempts) END,
         last_error_code = left(COALESCE(_error_code, 'send_failed'), 80)
   WHERE id = _reminder_id AND status = 'claimed' AND sent_at IS NULL;
$function$;
REVOKE ALL ON FUNCTION public.telegram_lifecycle_reminder_failed(uuid, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_lifecycle_reminder_failed(uuid, text)
  TO service_role;

-- 7. ROOT CAUSE of zero Telegram load-alert/reminder arrival: the claim
--    and reminder-due functions' RETURNS TABLE output names (status,
--    load_id, kind, pass) collide with table columns, so every call
--    raised 42702 ambiguous-column and the drain logged claim_failed
--    with attempts stuck at 0 (TEST-001/TEST-002 group alerts pending
--    since Dec 18/19). #variable_conflict use_column resolves it.
-- 6. Self status change: no bell/private alert to the driver about
-- their own tap (auth.uid() is the acting app user; service-role
-- Telegram actions have no auth.uid() and keep prior behavior).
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
  _self_status boolean;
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
  _self_status := _event = 'status' AND auth.uid() IS NOT NULL
                  AND auth.uid() = NEW.user_id;

  SELECT r.recruiter_id INTO _recruiter_id
    FROM public.carrier_driver_relationships r
   WHERE r.id = NEW.carrier_driver_relationship_id;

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

  IF NOT _self_status THEN
    INSERT INTO public.notifications (user_id, type, title, body, payload)
    VALUES (
      NEW.user_id,
      CASE WHEN _event = 'assigned' THEN 'load_assigned' ELSE 'load_status' END,
      CASE WHEN _event = 'assigned' THEN 'Load assigned' ELSE 'Load status updated' END,
      COALESCE(NEW.load_reference || ' · ', '') || NEW.pickup_location || ' to ' ||
        NEW.dropoff_location || ' · ' || NEW.status,
      jsonb_build_object('load_id', NEW.id, 'status', NEW.status)
    );
  END IF;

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
  IF _driver_chat IS NOT NULL AND NOT _self_status THEN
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
