-- Opportunity message bot routing audit fix (Dec 21, 2026).
-- Independent strict audit of 20261221060000 found the routing/privacy core
-- sound but two shipped defects: (1) guide copy overstated bot privacy
-- (fixed in RecruiterGuide, not here); (2) telegram_claim_conversation_alerts
-- applied the answered-thread, 90-day, and preference checks only when
-- creating/reviving an alert, so a pending alert could still send after the
-- workspace answered on the web or the recipient turned the preference off.
-- This migration rechecks all three in the claim loop and sets the matching
-- skip code (already_answered / stale_thread / preference_off), all
-- revivable if the thread becomes eligible again. Minor audit items also
-- fixed: in-app fan-out now checks workspace manageability like the bot
-- gate; candidate scan is restricted to the workspace owner/active staff
-- instead of every active Telegram link; driver-alert coalescing takes a
-- per-thread advisory lock so simultaneous recruiter messages cannot queue
-- two alerts. Recipient gates and privacy are unchanged: recruiter alert
-- only to authorized owner/staff with conversations_view, driver alert only
-- to the thread driver, no message body or contact details in either alert.
-- No pricing, legal, domain, or outreach change.

-- 1. Conversation message -> counterparty alert. Driver message alerts the
-- posting recruiter owner AND every authorized staff member with
-- conversations_view (never the sender, never other bot/app users), and
-- only while the workspace can manage opportunities, matching the bot
-- gate, so a suspended workspace gets no bell it cannot open.
-- Recruiter-side message alerts only the thread's driver, as before.
CREATE OR REPLACE FUNCTION public.c_notify_conversation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_driver uuid;
  v_recruiter_id uuid;
  v_target uuid;
BEGIN
  SELECT t.driver_user_id, t.recruiter_id INTO v_driver, v_recruiter_id
    FROM public.conversation_threads t
   WHERE t.id = NEW.thread_id;
  IF v_driver IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.sender_actor_type = 'driver' AND NEW.sender_user_id = v_driver
     AND COALESCE(
           public.recruiter_profile_can_manage_opportunities(v_recruiter_id),
           false) THEN
    FOR v_target IN
      SELECT DISTINCT u.user_id FROM (
        SELECT rp.user_id FROM public.recruiter_profiles rp
         WHERE rp.id = v_recruiter_id
        UNION
        SELECT m.member_user_id FROM public.recruiter_members m
         WHERE m.recruiter_id = v_recruiter_id AND m.status = 'active'
      ) u
      WHERE u.user_id IS NOT NULL
        AND u.user_id <> NEW.sender_user_id
        AND u.user_id <> v_driver
        AND public.user_has_recruiter_permission(
              u.user_id, v_recruiter_id,
              'conversations_view'::public.recruiter_workspace_permission)
    LOOP
      PERFORM public.b2_notify(v_target, 'conversation_message',
        'New message', 'You have a new message. Open the conversation to reply.',
        jsonb_build_object('thread_id', NEW.thread_id, 'message_id', NEW.id),
        'conversation_message:' || NEW.id || ':' || v_target);
    END LOOP;
  ELSIF v_driver <> NEW.sender_user_id THEN
    PERFORM public.b2_notify(v_driver, 'conversation_message',
      'New message', 'You have a new message. Open the conversation to reply.',
      jsonb_build_object('thread_id', NEW.thread_id, 'message_id', NEW.id),
      'conversation_message:' || NEW.id || ':' || v_driver);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.c_notify_conversation() FROM PUBLIC, anon, authenticated;

-- 2. Recruiter bot alert claim: same recipient gate as before (linked owner /
-- staff with conversations_view, driver excluded, rechecked at send), plus:
--  - no new alert once the workspace already replied after the latest driver
--    message (already answered on web/Mini App; no stale Accept/Pass alert);
--  - a previously skipped alert revives to pending when the recipient is
--    linked, authorized, and preference-allowed again;
--  - active threads older than 90 days no longer create first alerts;
--    still-requested threads always can (driver still waiting);
--  - audit fix: the claim loop rechecks answered-thread, 90-day, and
--    preference on every pending row (including stale-claim recoveries), so
--    an alert created pending cannot send after the workspace answered or
--    the recipient turned the preference off; each skip sets its code
--    (already_answered / stale_thread / preference_off) and stays revivable;
--  - candidate scan restricted to the workspace owner and active staff
--    (the only users who can pass the gate), not every active Telegram link.
CREATE OR REPLACE FUNCTION public.telegram_claim_conversation_alerts(_limit integer DEFAULT 10)
RETURNS TABLE(alert_id uuid, thread_id uuid, telegram_chat_id bigint, opportunity_title text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog', 'public', 'auth' AS $$
DECLARE
  _max integer := LEAST(GREATEST(COALESCE(_limit, 10), 1), 25);
  _thread record;
  _candidate record;
  _row record;
  _chat_id bigint;
  _title text;
BEGIN
  FOR _thread IN
    SELECT DISTINCT th.id AS thread_id, th.recruiter_id, th.driver_user_id, th.created_at
      FROM public.conversation_events e
      JOIN public.conversation_threads th ON th.id = e.thread_id
     WHERE e.event_type = 'requested'
       AND th.status IN ('requested', 'active')
       AND (th.status = 'requested' OR th.created_at > now() - interval '90 days')
       AND EXISTS (
             SELECT 1 FROM public.conversation_messages dm
              WHERE dm.thread_id = th.id AND dm.sender_actor_type = 'driver')
       AND NOT EXISTS (
             SELECT 1 FROM public.conversation_messages rm
              WHERE rm.thread_id = th.id
                AND rm.sender_actor_type = 'recruiter'
                AND rm.created_at > (
                      SELECT max(dm2.created_at) FROM public.conversation_messages dm2
                       WHERE dm2.thread_id = th.id
                         AND dm2.sender_actor_type = 'driver'))
     ORDER BY th.created_at
     LIMIT _max
  LOOP
    FOR _candidate IN
      SELECT DISTINCT l.user_id
        FROM public.telegram_user_links l
        JOIN (
          SELECT rp.user_id FROM public.recruiter_profiles rp
           WHERE rp.id = _thread.recruiter_id
          UNION
          SELECT m.member_user_id FROM public.recruiter_members m
           WHERE m.recruiter_id = _thread.recruiter_id
             AND m.status = 'active'
        ) u ON u.user_id = l.user_id
       WHERE l.status = 'active'
         AND l.user_id <> _thread.driver_user_id
    LOOP
      IF public.telegram_user_can_receive_conversation_alert(
           _candidate.user_id, _thread.thread_id)
         AND public.d_telegram_conversation_allowed(_candidate.user_id) THEN
        INSERT INTO public.telegram_conversation_alerts (
          thread_id, recruiter_id, recipient_user_id, notification_kind
        )
        VALUES (
          _thread.thread_id, _thread.recruiter_id, _candidate.user_id,
          'conversation_requested'
        )
        ON CONFLICT (thread_id, recipient_user_id, notification_kind) DO UPDATE
          SET status = 'pending', last_error_code = NULL, attempts = 0,
              claimed_at = NULL, sent_at = NULL,
              telegram_message_id = NULL, telegram_chat_id = NULL,
              updated_at = now()
          WHERE public.telegram_conversation_alerts.status = 'skipped'
            AND public.telegram_conversation_alerts.last_error_code IN
                ('preference_off', 'telegram_link_inactive',
                 'not_authorized_at_send', 'already_answered',
                 'stale_thread');
      END IF;
    END LOOP;
  END LOOP;

  FOR _row IN
    SELECT p.id, p.thread_id, p.recipient_user_id,
           th.status AS thread_status, th.created_at AS thread_created_at
      FROM public.telegram_conversation_alerts p
      JOIN public.conversation_threads th ON th.id = p.thread_id
     WHERE p.status = 'pending'
     ORDER BY p.created_at
     FOR UPDATE OF p SKIP LOCKED
     LIMIT _max
  LOOP
    IF NOT public.telegram_user_can_receive_conversation_alert(
         _row.recipient_user_id, _row.thread_id) THEN
      UPDATE public.telegram_conversation_alerts
         SET status = 'skipped', last_error_code = 'not_authorized_at_send'
       WHERE id = _row.id;
      CONTINUE;
    END IF;

    -- Claim-time rechecks (audit Defect 2): a pending row must not send if
    -- the workspace already answered after the latest driver message, the
    -- active thread aged past 90 days, or the recipient turned Telegram
    -- conversation alerts off after the row was created.
    IF EXISTS (
         SELECT 1 FROM public.conversation_messages rm
          WHERE rm.thread_id = _row.thread_id
            AND rm.sender_actor_type = 'recruiter'
            AND rm.created_at > (
                  SELECT max(dm.created_at)
                    FROM public.conversation_messages dm
                   WHERE dm.thread_id = _row.thread_id
                     AND dm.sender_actor_type = 'driver')) THEN
      UPDATE public.telegram_conversation_alerts
         SET status = 'skipped', last_error_code = 'already_answered'
       WHERE id = _row.id;
      CONTINUE;
    END IF;

    IF _row.thread_status = 'active'
       AND _row.thread_created_at <= now() - interval '90 days' THEN
      UPDATE public.telegram_conversation_alerts
         SET status = 'skipped', last_error_code = 'stale_thread'
       WHERE id = _row.id;
      CONTINUE;
    END IF;

    IF NOT public.d_telegram_conversation_allowed(_row.recipient_user_id) THEN
      UPDATE public.telegram_conversation_alerts
         SET status = 'skipped', last_error_code = 'preference_off'
       WHERE id = _row.id;
      CONTINUE;
    END IF;

    SELECT l.telegram_user_id INTO _chat_id
      FROM public.telegram_user_links l
     WHERE l.user_id = _row.recipient_user_id
       AND l.status = 'active';

    IF _chat_id IS NULL THEN
      UPDATE public.telegram_conversation_alerts
         SET status = 'skipped', last_error_code = 'telegram_link_inactive'
       WHERE id = _row.id;
      CONTINUE;
    END IF;

    UPDATE public.telegram_conversation_alerts
       SET status = 'claimed', attempts = attempts + 1, claimed_at = now()
     WHERE id = _row.id;

    SELECT o.title INTO _title
      FROM public.conversation_threads th
      LEFT JOIN public.opportunities o ON o.id = th.opportunity_id
     WHERE th.id = _row.thread_id;

    alert_id := _row.id;
    thread_id := _row.thread_id;
    telegram_chat_id := _chat_id;
    opportunity_title := _title;
    RETURN NEXT;
  END LOOP;

  RETURN;
END;
$$;
REVOKE ALL ON FUNCTION public.telegram_claim_conversation_alerts(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_claim_conversation_alerts(integer) TO service_role;

-- 3. Driver bot alert: coalesce while an earlier alert for the same thread
-- and driver is still pending/claimed; one unsent alert covers the burst.
-- A per-thread/driver advisory transaction lock serializes the
-- check-then-insert so simultaneous recruiter messages cannot both queue.
-- Recipient, preference, link, and active-thread checks unchanged.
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
  PERFORM pg_advisory_xact_lock(
    hashtextextended(NEW.thread_id::text || ':' || _driver::text, 0));
  IF EXISTS (SELECT 1 FROM public.telegram_driver_conversation_deliveries d
              WHERE d.thread_id = NEW.thread_id
                AND d.recipient_user_id = _driver
                AND d.status IN ('pending', 'claimed')) THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.telegram_driver_conversation_deliveries
    (conversation_message_id, thread_id, recipient_user_id)
  VALUES (NEW.id, NEW.thread_id, _driver)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.d_enqueue_driver_telegram_alert() FROM PUBLIC, anon, authenticated;
