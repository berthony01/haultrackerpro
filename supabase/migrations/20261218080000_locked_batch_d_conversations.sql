-- Locked Batch D conversations (Bert approved Dec 18, 2026).
-- Ranked fixes from conversations-audit-2026-12-18.md. Batch C already added
-- the conversation_message notification producer (trg_c_notify_conversation,
-- verified live Dec 18); this batch does NOT add a second producer. It makes
-- that producer respect notification preferences and adds: report/block in
-- thread + admin moderation queue, server rate limits, unread state from
-- per-participant last_read_at, and a driver Telegram private alert into the
-- same thread (Mini App inbox). Additive/idempotent. No paid AI. No real
-- Telegram send happens from this migration; delivery is the poll drain.

-- ============ 1. Notification preferences: conversation + Telegram ====
ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS conversation_events boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS telegram_enabled boolean NOT NULL DEFAULT true;

CREATE OR REPLACE FUNCTION public.notification_category(_type text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN _type LIKE 'conversation_%' THEN 'conversation_events'
    WHEN _type LIKE 'application_%' THEN 'application_events'
    WHEN _type LIKE 'contact_request_%' OR _type LIKE 'company_connection_%'
      THEN 'contact_request_events'
    WHEN _type LIKE 'contract_%' OR _type LIKE 'settlement_%' THEN 'contract_events'
    WHEN _type LIKE 'recruiter_profile_%' OR _type LIKE 'opportunity_%'
      OR _type LIKE 'saved_opportunity_%' THEN 'recruiter_status_events'
    WHEN _type LIKE 'assistant_%' THEN 'assistant_events'
    WHEN _type LIKE 'agency_%' THEN 'agency_events'
    ELSE 'in_app'
  END
$$;
REVOKE ALL ON FUNCTION public.notification_category(text) FROM PUBLIC, anon, authenticated;

-- Single preference gate used by every in-app producer.
CREATE OR REPLACE FUNCTION public.d_in_app_notification_allowed(_user uuid, _type text)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _p public.notification_preferences; _cat text := public.notification_category(_type);
BEGIN
  IF _user IS NULL THEN RETURN false; END IF;
  SELECT * INTO _p FROM public.notification_preferences WHERE user_id = _user;
  IF NOT FOUND THEN RETURN true; END IF;
  IF NOT _p.in_app_enabled THEN RETURN false; END IF;
  RETURN CASE _cat
    WHEN 'conversation_events' THEN _p.conversation_events
    WHEN 'application_events' THEN _p.application_events
    WHEN 'contact_request_events' THEN _p.contact_request_events
    WHEN 'contract_events' THEN _p.contract_events
    WHEN 'recruiter_status_events' THEN _p.recruiter_status_events
    WHEN 'assistant_events' THEN _p.assistant_events
    WHEN 'agency_events' THEN _p.agency_events
    ELSE true END;
END $$;
REVOKE ALL ON FUNCTION public.d_in_app_notification_allowed(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.d_in_app_notification_allowed(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.d_telegram_conversation_allowed(_user uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _p public.notification_preferences;
BEGIN
  IF _user IS NULL THEN RETURN false; END IF;
  SELECT * INTO _p FROM public.notification_preferences WHERE user_id = _user;
  IF NOT FOUND THEN RETURN true; END IF;
  RETURN _p.telegram_enabled AND _p.conversation_events;
END $$;
REVOKE ALL ON FUNCTION public.d_telegram_conversation_allowed(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.d_telegram_conversation_allowed(uuid) TO service_role;

-- b2_notify now respects preferences BEFORE consuming the dedupe key, so
-- turning a preference back on does not lose a later distinct event and a
-- suppressed event is never half-written. This covers the Batch C
-- conversation producer and every other b2_notify family.
CREATE OR REPLACE FUNCTION public.b2_notify(_user uuid, _type text, _title text, _body text, _payload jsonb, _dedupe text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _user IS NULL THEN RETURN false; END IF;
  IF NOT public.d_in_app_notification_allowed(_user, _type) THEN RETURN false; END IF;
  INSERT INTO public.notification_dedupe(dedupe_key) VALUES (_dedupe)
  ON CONFLICT (dedupe_key) DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.notifications(user_id, type, title, body, payload)
  VALUES (_user, _type, _title, _body, COALESCE(_payload,'{}'::jsonb));
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.b2_notify(uuid,text,text,text,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.b2_notify(uuid,text,text,text,jsonb,text) TO service_role;

-- Legacy create_notification respects the same gate (incl. conversation).
CREATE OR REPLACE FUNCTION public.create_notification(
  _user_id uuid, _type text, _title text, _body text, _payload jsonb DEFAULT '{}'::jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF _user_id IS NULL OR NOT public.d_in_app_notification_allowed(_user_id, _type) THEN
    RETURN NULL;
  END IF;
  INSERT INTO public.notifications (user_id, type, title, body, payload)
  VALUES (_user_id, _type, _title, _body, COALESCE(_payload, '{}'::jsonb))
  RETURNING id INTO _id;
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.create_notification(uuid,text,text,text,jsonb) FROM PUBLIC, anon, authenticated;

-- Telegram conversation outbox rows for a recipient who turned Telegram or
-- conversation alerts off are skipped at enqueue, never claimed or sent.
CREATE OR REPLACE FUNCTION public.d_telegram_pref_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'pending'
     AND NOT public.d_telegram_conversation_allowed(NEW.recipient_user_id) THEN
    NEW.status := 'skipped';
    NEW.last_error_code := 'preference_off';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.d_telegram_pref_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_d_telegram_pref_alerts ON public.telegram_conversation_alerts;
CREATE TRIGGER trg_d_telegram_pref_alerts BEFORE INSERT ON public.telegram_conversation_alerts
  FOR EACH ROW EXECUTE FUNCTION public.d_telegram_pref_guard();
DROP TRIGGER IF EXISTS trg_d_telegram_pref_deliveries ON public.telegram_conversation_message_deliveries;
CREATE TRIGGER trg_d_telegram_pref_deliveries BEFORE INSERT ON public.telegram_conversation_message_deliveries
  FOR EACH ROW EXECUTE FUNCTION public.d_telegram_pref_guard();

-- ============ 2. Unread state: per-participant last_read_at ============
ALTER TABLE public.conversation_participants
  ADD COLUMN IF NOT EXISTS last_read_at timestamptz NULL;
CREATE INDEX IF NOT EXISTS idx_conversation_messages_sender_created
  ON public.conversation_messages (sender_user_id, created_at DESC);

-- Mark a thread read for the caller only. Counterparty messages up to now
-- stop counting as unread; the caller's conversation notifications for this
-- thread are marked read too (notifications.read_at stays the bell truth).
CREATE OR REPLACE FUNCTION public.conversation_mark_read(_thread_id uuid)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _t public.conversation_threads%ROWTYPE; _role text; _now timestamptz := now();
BEGIN
  IF _uid IS NULL OR _thread_id IS NULL
     OR NOT public.current_user_can_conversation_action(_thread_id, 'view') THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO _t FROM public.conversation_threads WHERE id = _thread_id;
  -- Admin moderation read never creates a participant or clears a badge.
  IF public.is_admin(_uid) AND _t.driver_user_id <> _uid
     AND NOT public.current_user_has_recruiter_permission(
       _t.recruiter_id, 'conversations_view'::public.recruiter_workspace_permission) THEN
    RETURN _now;
  END IF;
  _role := CASE WHEN _t.driver_user_id = _uid THEN 'driver' ELSE 'recruiter' END;
  INSERT INTO public.conversation_participants (thread_id, user_id, participant_role, last_read_at)
  VALUES (_thread_id, _uid, _role, _now)
  ON CONFLICT (thread_id, user_id)
  DO UPDATE SET last_read_at = GREATEST(COALESCE(public.conversation_participants.last_read_at, _now), _now);
  UPDATE public.notifications SET read_at = COALESCE(read_at, _now)
   WHERE user_id = _uid AND type = 'conversation_message'
     AND payload->>'thread_id' = _thread_id::text AND read_at IS NULL;
  RETURN _now;
END $$;
REVOKE ALL ON FUNCTION public.conversation_mark_read(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.conversation_mark_read(uuid) TO authenticated;

-- Unread counts for the caller: counterparty-actor messages after the
-- caller's last_read_at (never-read counts all counterparty messages).
-- _workspace 'driver' counts own driver threads; 'recruiter' counts threads
-- in workspaces where the caller currently holds conversations_view.
CREATE OR REPLACE FUNCTION public.conversation_unread_counts(_workspace text)
RETURNS TABLE(thread_id uuid, unread_count bigint)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL OR _workspace NOT IN ('driver','recruiter') THEN RETURN; END IF;
  RETURN QUERY
  SELECT t.id, count(m.id)
    FROM public.conversation_threads t
    JOIN public.conversation_messages m ON m.thread_id = t.id
    LEFT JOIN public.conversation_participants p
      ON p.thread_id = t.id AND p.user_id = _uid
   WHERE m.sender_actor_type = CASE WHEN _workspace = 'driver' THEN 'recruiter' ELSE 'driver' END
     AND (p.last_read_at IS NULL OR m.created_at > p.last_read_at)
     AND CASE WHEN _workspace = 'driver' THEN t.driver_user_id = _uid
              ELSE t.driver_user_id <> _uid AND public.current_user_has_recruiter_permission(
                     t.recruiter_id, 'conversations_view'::public.recruiter_workspace_permission)
         END
   GROUP BY t.id
  HAVING count(m.id) > 0;
END $$;
REVOKE ALL ON FUNCTION public.conversation_unread_counts(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.conversation_unread_counts(text) TO authenticated;

-- ============ 3. Report + block tables ============
CREATE TABLE IF NOT EXISTS public.conversation_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.conversation_threads(id) ON DELETE CASCADE,
  reporter_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reporter_actor_type text NOT NULL CHECK (reporter_actor_type IN ('driver','recruiter')),
  reported_actor_type text NOT NULL CHECK (reported_actor_type IN ('driver','recruiter')),
  recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  driver_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (reason IN
    ('harassment','spam','scam','inappropriate','threats','other')),
  details text NULL CHECK (details IS NULL OR char_length(btrim(details)) BETWEEN 1 AND 1000),
  status text NOT NULL DEFAULT 'open'
    CHECK (status IN ('open','reviewing','resolved','dismissed')),
  reviewed_by_user_id uuid NULL REFERENCES auth.users(id),
  reviewed_at timestamptz NULL,
  resolution text NULL CHECK (resolution IS NULL OR resolution IN
    ('dismissed','resolved_no_action','thread_closed','messaging_restricted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- One open report per reporter per thread; re-report after review is allowed.
CREATE UNIQUE INDEX IF NOT EXISTS uq_conversation_reports_open
  ON public.conversation_reports (thread_id, reporter_user_id)
  WHERE status IN ('open','reviewing');
CREATE INDEX IF NOT EXISTS idx_conversation_reports_queue
  ON public.conversation_reports (status, created_at);
REVOKE ALL ON public.conversation_reports FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.conversation_reports TO service_role;
ALTER TABLE public.conversation_reports ENABLE ROW LEVEL SECURITY;
-- No authenticated policy: reporters write via RPC, admins read via admin-api.

CREATE TABLE IF NOT EXISTS public.conversation_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocker_actor_type text NOT NULL CHECK (blocker_actor_type IN ('driver','recruiter')),
  driver_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  source_thread_id uuid NULL REFERENCES public.conversation_threads(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (blocker_user_id, driver_user_id, recruiter_id)
);
CREATE INDEX IF NOT EXISTS idx_conversation_blocks_pair
  ON public.conversation_blocks (driver_user_id, recruiter_id);
REVOKE ALL ON public.conversation_blocks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.conversation_blocks TO service_role;
ALTER TABLE public.conversation_blocks ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.d_conversation_pair_blocked(_driver uuid, _recruiter uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.conversation_blocks b
                  WHERE b.driver_user_id = _driver AND b.recruiter_id = _recruiter)
$$;
REVOKE ALL ON FUNCTION public.d_conversation_pair_blocked(uuid, uuid) FROM PUBLIC, anon, authenticated;

-- Report from inside a thread the caller can view. Reporter identity and
-- both sides are derived server-side; the client sends only reason/details.
CREATE OR REPLACE FUNCTION public.conversation_report_thread(
  _thread_id uuid, _reason text, _details text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _t public.conversation_threads%ROWTYPE;
        _actor text; _id uuid; _clean text := NULLIF(btrim(COALESCE(_details,'')), '');
BEGIN
  IF _uid IS NULL OR _thread_id IS NULL
     OR _reason NOT IN ('harassment','spam','scam','inappropriate','threats','other')
     OR (_clean IS NOT NULL AND char_length(_clean) > 1000)
     OR NOT public.current_user_can_conversation_action(_thread_id, 'view') THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO _t FROM public.conversation_threads WHERE id = _thread_id;
  IF public.is_admin(_uid) AND _t.driver_user_id <> _uid
     AND NOT public.current_user_has_recruiter_permission(
       _t.recruiter_id, 'conversations_view'::public.recruiter_workspace_permission) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  _actor := CASE WHEN _t.driver_user_id = _uid THEN 'driver' ELSE 'recruiter' END;
  INSERT INTO public.conversation_reports
    (thread_id, reporter_user_id, reporter_actor_type, reported_actor_type,
     recruiter_id, driver_user_id, reason, details)
  VALUES (_thread_id, _uid, _actor,
          CASE WHEN _actor = 'driver' THEN 'recruiter' ELSE 'driver' END,
          _t.recruiter_id, _t.driver_user_id, _reason, _clean)
  ON CONFLICT (thread_id, reporter_user_id) WHERE status IN ('open','reviewing')
  DO UPDATE SET reason = EXCLUDED.reason, details = EXCLUDED.details, updated_at = now()
  RETURNING id INTO _id;
  RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.conversation_report_thread(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.conversation_report_thread(uuid, text, text) TO authenticated;

-- Block the other side of a thread: closes every open thread between this
-- driver and this company, and the pair can never open a new thread or
-- exchange messages again (triggers below). Unblock is deliberately not a
-- client action in this batch; admin review owns reversal.
CREATE OR REPLACE FUNCTION public.conversation_block_thread(_thread_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _uid uuid := auth.uid(); _t public.conversation_threads%ROWTYPE; _actor text;
BEGIN
  IF _uid IS NULL OR _thread_id IS NULL
     OR NOT public.current_user_can_conversation_action(_thread_id, 'view') THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO _t FROM public.conversation_threads WHERE id = _thread_id FOR UPDATE;
  IF public.is_admin(_uid) AND _t.driver_user_id <> _uid
     AND NOT public.current_user_has_recruiter_permission(
       _t.recruiter_id, 'conversations_view'::public.recruiter_workspace_permission) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  _actor := CASE WHEN _t.driver_user_id = _uid THEN 'driver' ELSE 'recruiter' END;
  INSERT INTO public.conversation_blocks
    (blocker_user_id, blocker_actor_type, driver_user_id, recruiter_id, source_thread_id)
  VALUES (_uid, _actor, _t.driver_user_id, _t.recruiter_id, _thread_id)
  ON CONFLICT (blocker_user_id, driver_user_id, recruiter_id) DO NOTHING;
  UPDATE public.conversation_threads
     SET status = 'closed', closed_at = COALESCE(closed_at, now()), closed_by_user_id = _uid
   WHERE driver_user_id = _t.driver_user_id AND recruiter_id = _t.recruiter_id
     AND status IN ('requested','active');
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.conversation_block_thread(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.conversation_block_thread(uuid) TO authenticated;

-- ============ 4. Server rate limits + block enforcement (triggers) ====
-- Generous for humans, fatal for spam: 60 messages/hour/sender,
-- 10 new threads/hour/initiator. Applies to web, Mini App and Telegram
-- inserts alike because it sits on the tables. Idempotent retries of an
-- already-stored message never count against the sender.
CREATE OR REPLACE FUNCTION public.d_conversation_message_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _driver uuid; _recruiter uuid; _count bigint;
BEGIN
  SELECT driver_user_id, recruiter_id INTO _driver, _recruiter
    FROM public.conversation_threads WHERE id = NEW.thread_id;
  IF _driver IS NOT NULL AND public.d_conversation_pair_blocked(_driver, _recruiter) THEN
    RAISE EXCEPTION 'Conversation is blocked' USING ERRCODE = '42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.conversation_messages m
              WHERE m.thread_id = NEW.thread_id
                AND m.sender_user_id = NEW.sender_user_id
                AND m.client_message_id = NEW.client_message_id) THEN
    RETURN NEW;
  END IF;
  SELECT count(*) INTO _count FROM public.conversation_messages m
   WHERE m.sender_user_id = NEW.sender_user_id
     AND m.created_at >= now() - interval '1 hour';
  IF _count >= 60 THEN
    RAISE EXCEPTION 'Message rate limit reached. Try again later.' USING ERRCODE = '54000';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.d_conversation_message_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_d_conversation_message_guard ON public.conversation_messages;
CREATE TRIGGER trg_d_conversation_message_guard BEFORE INSERT ON public.conversation_messages
  FOR EACH ROW EXECUTE FUNCTION public.d_conversation_message_guard();

CREATE OR REPLACE FUNCTION public.d_conversation_thread_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _count bigint;
BEGIN
  IF public.d_conversation_pair_blocked(NEW.driver_user_id, NEW.recruiter_id) THEN
    RAISE EXCEPTION 'Conversation is blocked' USING ERRCODE = '42501';
  END IF;
  SELECT count(*) INTO _count FROM public.conversation_threads t
   WHERE t.initiated_by_user_id = NEW.initiated_by_user_id
     AND t.created_at >= now() - interval '1 hour';
  IF _count >= 10 THEN
    RAISE EXCEPTION 'Conversation rate limit reached. Try again later.' USING ERRCODE = '54000';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.d_conversation_thread_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_d_conversation_thread_guard ON public.conversation_threads;
CREATE TRIGGER trg_d_conversation_thread_guard BEFORE INSERT ON public.conversation_threads
  FOR EACH ROW EXECUTE FUNCTION public.d_conversation_thread_guard();

-- ============ 5. Driver Telegram private alert (same thread) ============
-- Recruiter message -> private bot alert to the thread's own driver only,
-- no message body in Telegram, button opens the Mini App inbox thread.
CREATE TABLE IF NOT EXISTS public.telegram_driver_conversation_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_message_id uuid NOT NULL REFERENCES public.conversation_messages(id) ON DELETE CASCADE,
  thread_id uuid NOT NULL REFERENCES public.conversation_threads(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  telegram_chat_id bigint NULL,
  telegram_message_id bigint NULL,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending','claimed','sent','failed','skipped')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error_code text NULL CHECK (last_error_code IS NULL OR last_error_code ~ '^[a-z0-9_]{3,64}$'),
  claimed_at timestamptz NULL,
  sent_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (conversation_message_id, recipient_user_id)
);
CREATE INDEX IF NOT EXISTS idx_telegram_driver_conv_pending
  ON public.telegram_driver_conversation_deliveries (created_at) WHERE status = 'pending';
REVOKE ALL ON public.telegram_driver_conversation_deliveries FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.telegram_driver_conversation_deliveries TO service_role;
ALTER TABLE public.telegram_driver_conversation_deliveries ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.d_enqueue_driver_telegram_alert()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _driver uuid; _status text;
BEGIN
  IF NEW.sender_actor_type <> 'recruiter' THEN RETURN NEW; END IF;
  SELECT driver_user_id, status INTO _driver, _status
    FROM public.conversation_threads WHERE id = NEW.thread_id;
  IF _driver IS NULL OR _driver = NEW.sender_user_id OR _status <> 'active' THEN
    RETURN NEW;
  END IF;
  IF NOT public.d_telegram_conversation_allowed(_driver) THEN RETURN NEW; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.telegram_user_links l
                  WHERE l.user_id = _driver AND l.status = 'active') THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.telegram_driver_conversation_deliveries
    (conversation_message_id, thread_id, recipient_user_id)
  VALUES (NEW.id, NEW.thread_id, _driver)
  ON CONFLICT (conversation_message_id, recipient_user_id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.d_enqueue_driver_telegram_alert() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_d_driver_telegram_alert ON public.conversation_messages;
CREATE TRIGGER trg_d_driver_telegram_alert AFTER INSERT ON public.conversation_messages
  FOR EACH ROW EXECUTE FUNCTION public.d_enqueue_driver_telegram_alert();

CREATE OR REPLACE FUNCTION public.telegram_claim_driver_conversation_deliveries(_limit integer DEFAULT 10)
RETURNS TABLE(delivery_id uuid, telegram_chat_id bigint, thread_id uuid)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _max integer := LEAST(GREATEST(COALESCE(_limit, 10), 1), 25); _row record; _chat bigint;
BEGIN
  FOR _row IN
    SELECT d.id, d.thread_id, d.recipient_user_id
      FROM public.telegram_driver_conversation_deliveries d
      JOIN public.conversation_threads t ON t.id = d.thread_id
     WHERE d.status = 'pending' AND t.status = 'active'
       AND t.driver_user_id = d.recipient_user_id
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
REVOKE ALL ON FUNCTION public.telegram_claim_driver_conversation_deliveries(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_claim_driver_conversation_deliveries(integer) TO service_role;

CREATE OR REPLACE FUNCTION public.telegram_mark_driver_conversation_delivery_sent(
  _delivery_id uuid, _telegram_message_id bigint DEFAULT NULL)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _n integer;
BEGIN
  UPDATE public.telegram_driver_conversation_deliveries
     SET status = 'sent', sent_at = now(), last_error_code = NULL, updated_at = now(),
         telegram_message_id = CASE WHEN _telegram_message_id > 0
           THEN _telegram_message_id ELSE telegram_message_id END
   WHERE id = _delivery_id AND status = 'claimed';
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n = 1;
END $$;
REVOKE ALL ON FUNCTION public.telegram_mark_driver_conversation_delivery_sent(uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_mark_driver_conversation_delivery_sent(uuid, bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.telegram_mark_driver_conversation_delivery_failed(
  _delivery_id uuid, _error_code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _n integer;
BEGIN
  UPDATE public.telegram_driver_conversation_deliveries
     SET status = CASE WHEN attempts >= 3 THEN 'failed' ELSE 'pending' END,
         last_error_code = CASE WHEN _error_code ~ '^[a-z0-9_]{3,64}$'
           THEN _error_code ELSE 'telegram_gateway_error' END,
         updated_at = now()
   WHERE id = _delivery_id AND status = 'claimed';
  GET DIAGNOSTICS _n = ROW_COUNT;
  RETURN _n = 1;
END $$;
REVOKE ALL ON FUNCTION public.telegram_mark_driver_conversation_delivery_failed(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_mark_driver_conversation_delivery_failed(uuid, text) TO service_role;

COMMENT ON TABLE public.conversation_reports IS
  'Batch D: in-thread reports for the admin moderation queue. Writes via conversation_report_thread RPC; admin reads via admin-api (moderator+).';
COMMENT ON TABLE public.conversation_blocks IS
  'Batch D: driver/company pair blocks. Enforced by triggers on thread and message insert; block closes open threads for the pair.';
