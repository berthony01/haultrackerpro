-- Dec 21, 2026 (Bert): driver bot alert and conversation labels name the
-- recruiter, company, and job instead of a generic inbox / "Recruiter".
-- Display identity only: no message body, no email, no phone, no routing,
-- recipient, preference, link, or RLS change. Recruiter side stays neutral
-- about the driver. Safe to rerun.
BEGIN;

-- Name/company/job only. Rejects email-shaped, phone-shaped, control-char,
-- or overlong values so a profile field that fell back to an email can
-- never become a label or alert text.
CREATE OR REPLACE FUNCTION public.d_safe_display_label(_value text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN _value IS NULL THEN NULL
    WHEN btrim(regexp_replace(_value, '\s+', ' ', 'g')) = '' THEN NULL
    WHEN char_length(btrim(regexp_replace(_value, '\s+', ' ', 'g'))) > 80 THEN NULL
    WHEN _value ~ '[[:cntrl:]]' THEN NULL
    WHEN _value LIKE '%@%' THEN NULL
    WHEN length(regexp_replace(_value, '\D', '', 'g')) >= 7
         AND btrim(_value) ~ '^\+?[0-9\s().-]+$' THEN NULL
    ELSE btrim(regexp_replace(_value, '\s+', ' ', 'g'))
  END
$$;
REVOKE ALL ON FUNCTION public.d_safe_display_label(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.d_safe_display_label(text) TO service_role;

-- Driver labels for the caller's own threads only. The driver cannot read
-- recruiter_profiles under RLS (own/admin only, it carries contact fields),
-- so this returns exactly three public display fields per own thread.
CREATE OR REPLACE FUNCTION public.driver_conversation_labels()
RETURNS TABLE(thread_id uuid, recruiter_name text, company_name text, opportunity_title text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT t.id,
         public.d_safe_display_label(rp.recruiter_name),
         public.d_safe_display_label(COALESCE(o.company_name, rp.company_name)),
         public.d_safe_display_label(o.title)
    FROM public.conversation_threads t
    JOIN public.recruiter_profiles rp ON rp.id = t.recruiter_id
    LEFT JOIN public.opportunities o ON o.id = t.opportunity_id
   WHERE auth.uid() IS NOT NULL AND t.driver_user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.driver_conversation_labels() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.driver_conversation_labels() TO authenticated, service_role;

-- Actual sender label per recruiter-side sender in the caller's own driver
-- threads: workspace owner shows the public recruiter name, staff show
-- their own display name, never the owner by default.
CREATE OR REPLACE FUNCTION public.driver_conversation_sender_labels()
RETURNS TABLE(thread_id uuid, sender_user_id uuid, sender_name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT m.thread_id, m.sender_user_id,
         public.d_safe_display_label(
           CASE WHEN m.sender_user_id = rp.user_id THEN rp.recruiter_name
                ELSE p.display_name END)
    FROM public.conversation_messages m
    JOIN public.conversation_threads t ON t.id = m.thread_id
    JOIN public.recruiter_profiles rp ON rp.id = t.recruiter_id
    LEFT JOIN public.profiles p ON p.user_id = m.sender_user_id
   WHERE auth.uid() IS NOT NULL
     AND t.driver_user_id = auth.uid()
     AND m.sender_actor_type = 'recruiter'
$$;
REVOKE ALL ON FUNCTION public.driver_conversation_sender_labels() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.driver_conversation_sender_labels() TO authenticated, service_role;

-- Driver alert claim: same recipient/preference/link/recheck behavior as
-- 20261219130000, plus sender/company/job display fields for the alert
-- text. Return type changes, so drop first; grants restored below.
DROP FUNCTION IF EXISTS public.telegram_claim_driver_conversation_deliveries(integer);
CREATE FUNCTION public.telegram_claim_driver_conversation_deliveries(_limit integer DEFAULT 10)
RETURNS TABLE(delivery_id uuid, telegram_chat_id bigint, thread_id uuid,
              sender_name text, company_name text, opportunity_title text)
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
    SELECT d.id, d.thread_id, d.recipient_user_id,
           public.d_safe_display_label(
             CASE WHEN m.sender_user_id = rp.user_id THEN rp.recruiter_name
                  ELSE p.display_name END) AS sender_name,
           public.d_safe_display_label(COALESCE(o.company_name, rp.company_name)) AS company_name,
           public.d_safe_display_label(o.title) AS opportunity_title
      FROM public.telegram_driver_conversation_deliveries d
      JOIN public.conversation_threads t ON t.id = d.thread_id
      JOIN public.conversation_messages m ON m.id = d.conversation_message_id
      JOIN public.recruiter_profiles rp ON rp.id = t.recruiter_id
      LEFT JOIN public.opportunities o ON o.id = t.opportunity_id
      LEFT JOIN public.profiles p ON p.user_id = m.sender_user_id
     WHERE d.status = 'pending' AND t.status = 'active'
       AND t.driver_user_id = d.recipient_user_id
       AND m.sender_actor_type = 'recruiter'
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
    sender_name := _row.sender_name; company_name := _row.company_name;
    opportunity_title := _row.opportunity_title;
    RETURN NEXT;
  END LOOP;
  RETURN;
END $$;
REVOKE ALL ON FUNCTION public.telegram_claim_driver_conversation_deliveries(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_claim_driver_conversation_deliveries(integer)
  TO service_role;

COMMIT;
