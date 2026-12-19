-- Recruiter ask-the-bot + Call consent, driver relationship timeline,
-- sequential Quick Post essentials, bare-screenshot guidance state,
-- Active Load card dedupe, and Telegram group->supergroup migration.
-- Additive only. Bert approved Dec 18, 2026 night.

BEGIN;

-- ── 1. Active Load card dedupe state ────────────────────────────────────────
ALTER TABLE public.telegram_group_load_cards
  ADD COLUMN IF NOT EXISTS card_text_hash text NULL,
  ADD COLUMN IF NOT EXISTS pin_warning_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS last_card_at timestamptz NULL;

CREATE OR REPLACE FUNCTION public.telegram_group_card_get(_telegram_chat_id bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
  SELECT jsonb_build_object(
    'load_id', c.load_id,
    'pinned_message_id', c.pinned_message_id,
    'last_card_message_id', c.last_card_message_id,
    'card_text_hash', c.card_text_hash,
    'pin_warning_at', c.pin_warning_at,
    'last_card_at', c.last_card_at,
    'updated_at', c.updated_at)
  FROM public.telegram_group_load_cards c
  WHERE c.telegram_chat_id = _telegram_chat_id;
$function$;
REVOKE ALL ON FUNCTION public.telegram_group_card_get(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_group_card_get(bigint) TO service_role;

CREATE OR REPLACE FUNCTION public.telegram_group_card_record(
  _telegram_chat_id bigint, _load_id uuid,
  _pinned_message_id bigint, _last_card_message_id bigint,
  _card_text_hash text DEFAULT NULL, _pin_warned boolean DEFAULT false)
RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
  INSERT INTO public.telegram_group_load_cards
    (telegram_chat_id, load_id, pinned_message_id, last_card_message_id,
     card_text_hash, pin_warning_at, last_card_at)
  VALUES (_telegram_chat_id, _load_id, _pinned_message_id, _last_card_message_id,
     _card_text_hash, CASE WHEN _pin_warned THEN now() END, now())
  ON CONFLICT (telegram_chat_id) DO UPDATE SET
    load_id = EXCLUDED.load_id,
    pinned_message_id = EXCLUDED.pinned_message_id,
    last_card_message_id = COALESCE(EXCLUDED.last_card_message_id,
      public.telegram_group_load_cards.last_card_message_id),
    card_text_hash = COALESCE(EXCLUDED.card_text_hash,
      public.telegram_group_load_cards.card_text_hash),
    pin_warning_at = CASE WHEN _pin_warned THEN now()
      ELSE public.telegram_group_load_cards.pin_warning_at END,
    last_card_at = now(),
    updated_at = now();
$function$;
REVOKE ALL ON FUNCTION public.telegram_group_card_record(bigint,uuid,bigint,bigint,text,boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_group_card_record(bigint,uuid,bigint,bigint,text,boolean) TO service_role;

-- ── 2. Group -> supergroup migration auto-rebind ────────────────────────────
-- Telegram migrates a basic group to a supergroup when the bot is promoted;
-- the chat id changes. Move every live reference so /status keeps working.
CREATE OR REPLACE FUNCTION public.telegram_chat_migrate(_old_chat_id bigint, _new_chat_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _moved integer := 0; _n integer;
BEGIN
  IF _old_chat_id IS NULL OR _new_chat_id IS NULL
     OR _old_chat_id >= 0 OR _new_chat_id >= 0 OR _old_chat_id = _new_chat_id THEN
    RETURN jsonb_build_object('moved', 0, 'reason', 'invalid');
  END IF;
  -- If the new chat already has an active binding, keep it and retire the old.
  IF EXISTS (SELECT 1 FROM public.telegram_chat_bindings
              WHERE telegram_chat_id = _new_chat_id AND status = 'active') THEN
    UPDATE public.telegram_chat_bindings
       SET status = 'revoked', revoked_at = now()
     WHERE telegram_chat_id = _old_chat_id AND status = 'active';
    RETURN jsonb_build_object('moved', 0, 'reason', 'already_bound');
  END IF;
  UPDATE public.telegram_chat_bindings
     SET telegram_chat_id = _new_chat_id, chat_type = 'supergroup'
   WHERE telegram_chat_id = _old_chat_id AND status = 'active';
  GET DIAGNOSTICS _n = ROW_COUNT; _moved := _moved + _n;
  UPDATE public.telegram_group_load_cards SET telegram_chat_id = _new_chat_id
   WHERE telegram_chat_id = _old_chat_id
     AND NOT EXISTS (SELECT 1 FROM public.telegram_group_load_cards
                      WHERE telegram_chat_id = _new_chat_id);
  UPDATE public.telegram_load_reminders SET telegram_chat_id = _new_chat_id
   WHERE telegram_chat_id = _old_chat_id AND sent_at IS NULL;
  UPDATE public.telegram_load_documents SET telegram_chat_id = _new_chat_id
   WHERE telegram_chat_id = _old_chat_id;
  UPDATE public.telegram_drop_load_proposals SET telegram_chat_id = _new_chat_id
   WHERE telegram_chat_id = _old_chat_id;
  UPDATE public.telegram_load_alerts SET telegram_chat_id = _new_chat_id
   WHERE telegram_chat_id = _old_chat_id AND chat_kind = 'group';
  RETURN jsonb_build_object('moved', _moved);
END;
$function$;
REVOKE ALL ON FUNCTION public.telegram_chat_migrate(bigint,bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_chat_migrate(bigint,bigint) TO service_role;

-- ── 3. Receipt vocabulary ───────────────────────────────────────────────────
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
    'drop_load_undone','drop_load_undo_expired',
    'chat_migrated','chat_migration_ignored',
    'recruiter_query_card','recruiter_query_none','recruiter_query_ambiguous',
    'recruiter_query_denied','recruiter_message_pending','recruiter_message_sent',
    'recruiter_message_cancelled','recruiter_message_unavailable',
    'recruiter_call_card','recruiter_call_blocked','recruiter_action_invalid',
    'quick_post_essential_answered','quick_post_essential_skipped',
    'quick_post_photo_guidance','quick_post_photo_denied'
  ]));

-- ── 4. Pending bot actions (message confirm, disambiguation) ────────────────
CREATE TABLE IF NOT EXISTS public.telegram_pending_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  telegram_user_id bigint NOT NULL,
  telegram_chat_id bigint NOT NULL,
  kind text NOT NULL CHECK (kind IN ('message_driver')),
  application_id uuid NULL REFERENCES public.opportunity_applications(id) ON DELETE CASCADE,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','done','cancelled','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 minutes'
);
ALTER TABLE public.telegram_pending_actions ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.telegram_pending_actions TO service_role;

-- ── 5. Contact attempts audit + driver call preferences ─────────────────────
CREATE TABLE IF NOT EXISTS public.recruiter_contact_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  actor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  driver_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  application_id uuid NULL REFERENCES public.opportunity_applications(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('call','message','query')),
  channel text NOT NULL DEFAULT 'telegram' CHECK (channel IN ('telegram','web','mini_app')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_recruiter_contact_attempts_driver
  ON public.recruiter_contact_attempts (recruiter_id, driver_user_id, created_at DESC);
ALTER TABLE public.recruiter_contact_attempts ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.recruiter_contact_attempts TO service_role;

CREATE TABLE IF NOT EXISTS public.driver_contact_preferences (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  allow_calls boolean NOT NULL DEFAULT true,
  preferred_call_times text NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.driver_contact_preferences ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS driver_contact_preferences_own ON public.driver_contact_preferences;
CREATE POLICY driver_contact_preferences_own ON public.driver_contact_preferences
  FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT, UPDATE ON public.driver_contact_preferences TO authenticated;
GRANT ALL ON public.driver_contact_preferences TO service_role;

ALTER TABLE public.opportunity_applications
  ADD COLUMN IF NOT EXISTS follow_up_at timestamptz NULL,
  ADD COLUMN IF NOT EXISTS decline_reason text NULL;

-- ── 6. Quick Post essentials state ──────────────────────────────────────────
ALTER TABLE public.telegram_opportunity_drafts
  ADD COLUMN IF NOT EXISTS pending_field text NULL,
  ADD COLUMN IF NOT EXISTS source_file_id text NULL;
ALTER TABLE public.telegram_opportunity_drafts
  DROP CONSTRAINT IF EXISTS telegram_opportunity_drafts_state_check;
ALTER TABLE public.telegram_opportunity_drafts
  ADD CONSTRAINT telegram_opportunity_drafts_state_check CHECK (
    state = ANY (ARRAY['awaiting_input','extracting','review','awaiting_essential',
                       'confirmed','cancelled','expired','failed']));
DROP INDEX IF EXISTS public.uq_telegram_opportunity_drafts_live_actor_chat;
CREATE UNIQUE INDEX uq_telegram_opportunity_drafts_live_actor_chat
  ON public.telegram_opportunity_drafts (telegram_user_id, telegram_chat_id)
  WHERE state = ANY (ARRAY['awaiting_input','extracting','review','awaiting_essential']);

COMMIT;
