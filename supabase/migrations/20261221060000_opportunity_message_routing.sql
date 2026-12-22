-- Opportunity message routing/privacy fix (Dec 21, 2026).
-- Trace finding: bot alerts were already scoped (recruiter alert only to the
-- posting workspace owner / staff with conversations_view who linked
-- Telegram; driver alert only to the thread's own driver), and alert copy
-- carries no message body or contact details. Three routing defects fixed:
--  1. In-app conversation notification went only to the recruiter owner;
--     authorized staff (conversations_view) had inbox access but no alert.
--  2. A recruiter bot alert skipped once (preference off / link inactive /
--     not authorized at send) could never revive, because alert creation
--     required no alert row ever; and a stale "new conversation" alert could
--     fire after the workspace already answered on the web.
--  3. Driver bot alerts queued one row per recruiter message even while an
--     earlier alert for the same thread was still unsent.
-- No pricing, legal, domain, or outreach change. Auto-live opportunities,
-- Admin Active default, website-optional, and phone gate untouched.

-- Per-user mirror of current_user_has_recruiter_permission (which reads
-- auth.uid()); notification fan-out runs in a trigger with no acting user.
CREATE OR REPLACE FUNCTION public.user_has_recruiter_permission(
  _user uuid, _recruiter_id uuid, _permission public.recruiter_workspace_permission)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _user IS NOT NULL
     AND _recruiter_id IS NOT NULL
     AND _permission IS NOT NULL
     AND (
       EXISTS (
         SELECT 1 FROM public.recruiter_profiles rp
          WHERE rp.id = _recruiter_id AND rp.user_id = _user
       )
       OR (
         NOT EXISTS (
           SELECT 1 FROM public.user_capabilities c
            WHERE c.user_id = _user
              AND c.capability = 'recruiter'
              AND c.status IN ('suspended', 'revoked')
         )
         AND public.recruiter_team_workspace_within_limit(_recruiter_id)
         AND EXISTS (
           SELECT 1 FROM public.recruiter_members m
            WHERE m.recruiter_id = _recruiter_id
              AND m.member_user_id = _user
              AND m.status = 'active'
              AND jsonb_typeof(m.permissions) = 'object'
              AND (m.permissions -> (_permission::text)) = to_jsonb(true)
         )
       )
     );
$$;
REVOKE ALL ON FUNCTION public.user_has_recruiter_permission(uuid, uuid, public.recruiter_workspace_permission)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.user_has_recruiter_permission(uuid, uuid, public.recruiter_workspace_permission)
  TO service_role;

-- 1. Conversation message -> counterparty alert. Driver message alerts the
-- posting recruiter owner AND every authorized staff member with
-- conversations_view (never the sender, never other bot/app users).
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

  IF NEW.sender_actor_type = 'driver' AND NEW.sender_user_id = v_driver THEN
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
--    still-requested threads always can (driver still waiting).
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
      SELECT l.user_id
        FROM public.telegram_user_links l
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
                ('preference_off', 'telegram_link_inactive', 'not_authorized_at_send');
      END IF;
    END LOOP;
  END LOOP;

  FOR _row IN
    SELECT p.id, p.thread_id, p.recipient_user_id
      FROM public.telegram_conversation_alerts p
     WHERE p.status = 'pending'
     ORDER BY p.created_at
     FOR UPDATE SKIP LOCKED
     LIMIT _max
  LOOP
    IF NOT public.telegram_user_can_receive_conversation_alert(
         _row.recipient_user_id, _row.thread_id) THEN
      UPDATE public.telegram_conversation_alerts
         SET status = 'skipped', last_error_code = 'not_authorized_at_send'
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
  IF EXISTS (SELECT 1 FROM public.telegram_driver_conversation_deliveries d
              WHERE d.thread_id = NEW.thread_id
                AND d.recipient_user_id = _driver
                AND d.status IN ('pending', 'claimed')) THEN
    RETURN NEW;
  END IF;
  INSERT INTO public.telegram_driver_conversation_deliveries
    (conversation_message_id, thread_id, recipient_user_id)
  VALUES (NEW.id, NEW.thread_id, _driver)
  ON CONFLICT (conversation_message_id, recipient_user_id) DO NOTHING;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.d_enqueue_driver_telegram_alert() FROM PUBLIC, anon, authenticated;
