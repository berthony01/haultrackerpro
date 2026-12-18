-- HaulTrackerPro Fix Batch 2 (Bert approved fix ALL defects, Dec 18, 2026).
-- Notification preference gating for ALL producers, including the Batch A
-- load-assignment/status trigger and the assistant pay-edit request, which
-- inserted directly and bypassed preferences. Additive and idempotent.
-- No paid AI, no real Telegram send from this migration, no Stripe change.
--
-- Design: one category map (mirrored in src/lib/notificationCategories.ts),
-- one gate function, and a BEFORE INSERT trigger on public.notifications so
-- every current and future producer is gated even if it inserts directly.
-- Producer-side gates (b2_notify, create_notification) stay, so dedupe keys
-- are still not consumed by a suppressed event.

-- 1. New preference categories users can actually control.
ALTER TABLE public.notification_preferences
  ADD COLUMN IF NOT EXISTS load_events boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS settlement_events boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS job_match_events boolean NOT NULL DEFAULT true;

-- 2. One category map. Load/dispatch, settlement, and job-match families no
--    longer hide inside contract/recruiter categories or the master switch.
CREATE OR REPLACE FUNCTION public.notification_category(_type text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN _type LIKE 'conversation%' OR _type LIKE 'message%' OR _type = 'new_message'
      THEN 'conversation_events'
    WHEN _type LIKE 'load_%' OR _type LIKE 'dispatch%' OR _type LIKE 'assignment_%'
      THEN 'load_events'
    WHEN _type LIKE 'settlement%' THEN 'settlement_events'
    WHEN _type = 'opportunity_alert_match' OR _type LIKE 'saved_opportunity_%'
      OR _type LIKE 'job_search%' OR _type LIKE 'job-search%'
      OR _type = 'invitation_to_opportunity' OR _type LIKE 'opportunity_invite%'
      THEN 'job_match_events'
    WHEN _type LIKE 'application_%' THEN 'application_events'
    WHEN _type LIKE 'contact_request_%' OR _type LIKE 'company_connection_%'
      OR _type LIKE 'company_driver_%' OR _type LIKE 'connection_request%'
      THEN 'contact_request_events'
    WHEN _type LIKE 'contract_%' THEN 'contract_events'
    WHEN _type LIKE 'recruiter_profile_%' OR _type LIKE 'opportunity_%'
      OR _type LIKE 'referral_%' OR _type = 'referred_driver_linked'
      THEN 'recruiter_status_events'
    WHEN _type LIKE 'assistant_%' THEN 'assistant_events'
    WHEN _type LIKE 'agency_%' THEN 'agency_events'
    ELSE 'in_app'
  END
$$;
REVOKE ALL ON FUNCTION public.notification_category(text) FROM PUBLIC, anon, authenticated;

-- 3. Gate function covers the new categories.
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
    WHEN 'load_events' THEN _p.load_events
    WHEN 'settlement_events' THEN _p.settlement_events
    WHEN 'job_match_events' THEN _p.job_match_events
    ELSE true END;
END $$;
REVOKE ALL ON FUNCTION public.d_in_app_notification_allowed(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.d_in_app_notification_allowed(uuid, text) TO service_role;

-- 4. Universal producer gate: a suppressed notification is never written,
--    whoever inserts it (Batch A load trigger, pay-edit request, legacy
--    RPCs, future producers). Returning NULL skips the row silently.
CREATE OR REPLACE FUNCTION public.notifications_preference_gate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.d_in_app_notification_allowed(NEW.user_id, NEW.type) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notifications_preference_gate() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_notifications_preference_gate ON public.notifications;
CREATE TRIGGER trg_notifications_preference_gate
  BEFORE INSERT ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.notifications_preference_gate();

-- 5. Private Telegram load alerts respect the recipient's Telegram + load
--    preferences. Group alerts are the company channel the owner bound, not
--    a personal preference, so they are not gated here. The recipient is
--    resolved from the active Telegram link for that private chat.
CREATE OR REPLACE FUNCTION public.telegram_load_alert_preference_gate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _user uuid; _p public.notification_preferences;
BEGIN
  IF NEW.chat_kind NOT IN ('driver_private', 'safety_private') THEN
    RETURN NEW;
  END IF;
  SELECT l.user_id INTO _user
    FROM public.telegram_user_links l
   WHERE l.telegram_user_id = NEW.telegram_chat_id AND l.status = 'active'
   LIMIT 1;
  IF _user IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO _p FROM public.notification_preferences WHERE user_id = _user;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF NOT _p.telegram_enabled OR NOT _p.load_events THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.telegram_load_alert_preference_gate() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_telegram_load_alert_preference_gate ON public.telegram_load_alerts;
CREATE TRIGGER trg_telegram_load_alert_preference_gate
  BEFORE INSERT ON public.telegram_load_alerts
  FOR EACH ROW EXECUTE FUNCTION public.telegram_load_alert_preference_gate();
