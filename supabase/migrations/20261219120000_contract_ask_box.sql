-- Queue item 5: Contract Ask box (Bert locked Dec 19, 2026).
-- Ask under the contract summary or a flagged clause lands in the SAME
-- recruiter-driver conversation thread for that opportunity, tagged to the
-- exact contract version (and clause when chosen). The existing producers
-- then do their jobs unchanged: in-app conversation_message notification,
-- recruiter Telegram alert + reply-to-alert, driver Telegram private alert
-- + Mini App inbox. Quick driver actions (request change / approve /
-- decline / sign) keep their existing server paths and additionally post a
-- tagged message through this RPC so both sides see them in the thread.
-- Deterministic only: no paid AI, no legal-advice claim.
-- Additive/idempotent. Writes only through the SECURITY DEFINER RPC.

-- ============ 1. Structured contract/clause tag on a message ============
CREATE TABLE IF NOT EXISTS public.contract_conversation_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL UNIQUE REFERENCES public.conversation_messages(id) ON DELETE CASCADE,
  thread_id uuid NOT NULL REFERENCES public.conversation_threads(id) ON DELETE CASCADE,
  contract_id uuid NOT NULL REFERENCES public.contracts(id) ON DELETE CASCADE,
  version_id uuid NOT NULL REFERENCES public.contract_versions(id) ON DELETE CASCADE,
  clause_id uuid NULL REFERENCES public.contract_clauses(id) ON DELETE SET NULL,
  application_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('summary', 'clause', 'quick_action')),
  quick_action text NULL CHECK (quick_action IS NULL OR quick_action IN
    ('question', 'request_change', 'approve', 'decline', 'sign')),
  clause_type text NULL,
  version_number integer NOT NULL,
  created_by_user_id uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_contract_conv_links_contract
  ON public.contract_conversation_links (contract_id, created_at);
CREATE INDEX IF NOT EXISTS idx_contract_conv_links_thread
  ON public.contract_conversation_links (thread_id, created_at);
REVOKE ALL ON public.contract_conversation_links FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.contract_conversation_links TO authenticated;
GRANT ALL ON public.contract_conversation_links TO service_role;
ALTER TABLE public.contract_conversation_links ENABLE ROW LEVEL SECURITY;

-- A tag is visible exactly when its thread is: same authority function as
-- threads/messages, so staff view/reply permissions and driver ownership
-- are preserved and nothing leaks to a third party.
DROP POLICY IF EXISTS "Thread viewers view contract conversation links"
  ON public.contract_conversation_links;
CREATE POLICY "Thread viewers view contract conversation links"
  ON public.contract_conversation_links
  FOR SELECT TO authenticated
  USING (public.current_user_can_conversation_action(thread_id, 'view'));

-- ============ 2. Ask RPC ============
-- Identity, parties, opportunity and thread are all derived server-side
-- from the application contract. The client sends only the application,
-- the version it is looking at, an optional clause, text, an idempotency
-- key, and the quick-action kind. A stale version is rejected so a
-- question can never be tagged to a version the asker did not see.
CREATE OR REPLACE FUNCTION public.contract_ask_question(
  _application_id uuid,
  _version_id uuid,
  _clause_id uuid,
  _body text,
  _client_message_id uuid,
  _quick_action text DEFAULT 'question'
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _c public.contracts%ROWTYPE;
  _v public.contract_versions%ROWTYPE;
  _clause public.contract_clauses%ROWTYPE;
  _app_status text;
  _actor text;
  _clean text := btrim(COALESCE(_body, ''));
  _action text := COALESCE(NULLIF(btrim(COALESCE(_quick_action, '')), ''), 'question');
  _thread_id uuid;
  _thread_status text;
  _created_thread boolean := false;
  _tag text;
  _full_body text;
  _message_id uuid;
  _link_id uuid;
BEGIN
  IF _uid IS NULL OR _application_id IS NULL OR _version_id IS NULL
     OR _client_message_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  IF _action NOT IN ('question', 'request_change', 'approve', 'decline', 'sign') THEN
    RAISE EXCEPTION 'Invalid request' USING ERRCODE = '22023';
  END IF;
  IF char_length(_clean) < 1 OR char_length(_clean) > 3600 THEN
    RAISE EXCEPTION 'Message must be between 1 and 3600 characters' USING ERRCODE = '22023';
  END IF;
  IF public.user_has_blocking_messaging_restriction(_uid) THEN
    RAISE EXCEPTION 'Messaging is not available for this account' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO _c FROM public.contracts
   WHERE application_id = _application_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;

  -- Version binding + expiry: only the current uploaded version of a
  -- non-expired, non-archived contract can be asked about.
  IF _c.current_version_id IS DISTINCT FROM _version_id
     OR _c.status IN ('expired', 'archived') THEN
    RAISE EXCEPTION 'This contract version is no longer current. Refresh to see the latest version.'
      USING ERRCODE = '22023';
  END IF;
  SELECT * INTO _v FROM public.contract_versions
   WHERE id = _version_id AND contract_id = _c.id AND upload_status = 'uploaded';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This contract version is no longer current. Refresh to see the latest version.'
      USING ERRCODE = '22023';
  END IF;

  -- Consent boundary: a withdrawn application ends contract questions.
  SELECT status INTO _app_status FROM public.opportunity_applications
   WHERE id = _application_id;
  IF _app_status = 'withdrawn' THEN
    RAISE EXCEPTION 'This application was withdrawn, so contract questions are closed.'
      USING ERRCODE = '42501';
  END IF;

  -- Actor authority, derived server-side. Driver: the contract's own
  -- driver. Recruiter side: contracts_manage AND conversations_reply
  -- (owner implicit in both), so view-only staff can read but never ask.
  IF _c.driver_user_id = _uid THEN
    _actor := 'driver';
  ELSIF public.current_user_has_recruiter_permission(
          _c.recruiter_id, 'contracts_manage'::public.recruiter_workspace_permission)
        AND public.current_user_has_recruiter_permission(
          _c.recruiter_id, 'conversations_reply'::public.recruiter_workspace_permission) THEN
    _actor := 'recruiter';
  ELSE
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;
  -- Quick driver decisions are driver-only tags; the decision itself is
  -- still recorded only by review-contract / sign-contract.
  IF _action <> 'question' AND _actor <> 'driver' THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;

  IF _clause_id IS NOT NULL THEN
    SELECT * INTO _clause FROM public.contract_clauses
     WHERE id = _clause_id AND version_id = _v.id AND contract_id = _c.id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'That flagged clause is not part of this contract version.'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  -- Same recruiter-driver thread for this opportunity (the open-thread
  -- unique index is the canonical key). A requested thread is activated:
  -- the recruiter already engaged this applicant by sending the contract,
  -- and the driver asking here is the consent to converse about it. The
  -- requested event is still recorded so the recruiter Telegram alert
  -- producer fires exactly as it does for a normal conversation.
  SELECT t.id, t.status INTO _thread_id, _thread_status
    FROM public.conversation_threads t
   WHERE t.driver_user_id = _c.driver_user_id
     AND t.recruiter_id = _c.recruiter_id
     AND t.opportunity_id = _c.opportunity_id
     AND t.status IN ('requested', 'active')
   FOR UPDATE;

  IF _thread_id IS NULL THEN
    INSERT INTO public.conversation_threads (
      driver_user_id, recruiter_id, opportunity_id, status,
      initiated_by_user_id, accepted_at
    ) VALUES (
      _c.driver_user_id, _c.recruiter_id, _c.opportunity_id, 'active',
      _uid, now()
    )
    ON CONFLICT (driver_user_id, recruiter_id, opportunity_id)
      WHERE opportunity_id IS NOT NULL AND status IN ('requested', 'active')
      DO NOTHING
    RETURNING id INTO _thread_id;
    IF _thread_id IS NULL THEN
      SELECT t.id, t.status INTO _thread_id, _thread_status
        FROM public.conversation_threads t
       WHERE t.driver_user_id = _c.driver_user_id
         AND t.recruiter_id = _c.recruiter_id
         AND t.opportunity_id = _c.opportunity_id
         AND t.status IN ('requested', 'active')
       FOR UPDATE;
    ELSE
      _created_thread := true;
      _thread_status := 'active';
      INSERT INTO public.conversation_events (thread_id, actor_user_id, actor_type, event_type, metadata)
      VALUES (_thread_id, _uid, _actor, 'requested',
              jsonb_build_object('source', 'contract_ask', 'contract_id', _c.id,
                                 'version_number', _v.version_number));
      INSERT INTO public.conversation_events (thread_id, actor_user_id, actor_type, event_type, metadata)
      VALUES (_thread_id, NULL, 'system', 'accepted',
              jsonb_build_object('source', 'contract_ask', 'contract_id', _c.id,
                                 'version_number', _v.version_number));
    END IF;
  END IF;

  IF _thread_id IS NULL THEN
    RAISE EXCEPTION 'Unable to open conversation' USING ERRCODE = '55000';
  END IF;

  IF _thread_status = 'requested' THEN
    UPDATE public.conversation_threads
       SET status = 'active', accepted_at = COALESCE(accepted_at, now())
     WHERE id = _thread_id;
    INSERT INTO public.conversation_events (thread_id, actor_user_id, actor_type, event_type, metadata)
    VALUES (_thread_id, NULL, 'system', 'accepted',
            jsonb_build_object('source', 'contract_ask', 'contract_id', _c.id,
                               'version_number', _v.version_number));
    _thread_status := 'active';
  END IF;

  INSERT INTO public.conversation_participants (thread_id, user_id, participant_role)
  VALUES (_thread_id, _c.driver_user_id, 'driver')
  ON CONFLICT (thread_id, user_id) DO NOTHING;
  INSERT INTO public.conversation_participants (thread_id, user_id, participant_role)
  VALUES (_thread_id, _uid, _actor)
  ON CONFLICT (thread_id, user_id) DO NOTHING;

  -- Human-readable tag in the body too, so the inbox, bot alert and Mini
  -- App show what the question is about even without the structured row.
  _tag := '[Contract v' || _v.version_number ||
          CASE WHEN _clause_id IS NOT NULL
               THEN ' · ' || replace(COALESCE(_clause.clause_type, 'clause'), '_', ' ') || ' clause'
               WHEN _action <> 'question' THEN ' · ' || replace(_action, '_', ' ')
               ELSE '' END || '] ';
  _full_body := left(_tag || _clean, 4000);

  INSERT INTO public.conversation_messages (
    thread_id, sender_user_id, sender_actor_type, source, message_type, body, client_message_id
  ) VALUES (_thread_id, _uid, _actor, 'web', 'text', _full_body, _client_message_id)
  ON CONFLICT (thread_id, sender_user_id, client_message_id) DO NOTHING
  RETURNING id INTO _message_id;

  IF _message_id IS NULL THEN
    -- Idempotent retry: return the canonical message and its tag.
    SELECT m.id INTO _message_id FROM public.conversation_messages m
     WHERE m.thread_id = _thread_id AND m.sender_user_id = _uid
       AND m.client_message_id = _client_message_id;
    SELECT l.id INTO _link_id FROM public.contract_conversation_links l
     WHERE l.message_id = _message_id;
    RETURN jsonb_build_object(
      'thread_id', _thread_id, 'message_id', _message_id, 'link_id', _link_id,
      'thread_status', _thread_status, 'created_thread', false, 'duplicate', true);
  END IF;

  INSERT INTO public.contract_conversation_links (
    message_id, thread_id, contract_id, version_id, clause_id, application_id,
    kind, quick_action, clause_type, version_number, created_by_user_id
  ) VALUES (
    _message_id, _thread_id, _c.id, _v.id, _clause_id, _application_id,
    CASE WHEN _action <> 'question' THEN 'quick_action'
         WHEN _clause_id IS NOT NULL THEN 'clause' ELSE 'summary' END,
    _action, CASE WHEN _clause_id IS NOT NULL THEN _clause.clause_type ELSE NULL END,
    _v.version_number, _uid
  ) RETURNING id INTO _link_id;

  -- Audit trail on the contract itself (append-only log, both parties and
  -- contracts_view staff already read it under existing policies).
  INSERT INTO public.contract_audit_log (
    contract_id, version_id, actor_user_id, actor_role, action, metadata
  ) VALUES (
    _c.id, _v.id, _uid, _actor,
    CASE WHEN _action = 'question' THEN 'contract_question_asked'
         ELSE 'contract_quick_action' END,
    jsonb_build_object(
      'thread_id', _thread_id, 'message_id', _message_id, 'link_id', _link_id,
      'clause_id', _clause_id, 'clause_type',
      CASE WHEN _clause_id IS NOT NULL THEN _clause.clause_type ELSE NULL END,
      'quick_action', _action, 'version_number', _v.version_number)
  );

  UPDATE public.conversation_threads SET updated_at = now() WHERE id = _thread_id;

  RETURN jsonb_build_object(
    'thread_id', _thread_id, 'message_id', _message_id, 'link_id', _link_id,
    'thread_status', _thread_status, 'created_thread', _created_thread,
    'duplicate', false);
END;
$function$;
REVOKE ALL ON FUNCTION public.contract_ask_question(uuid, uuid, uuid, text, uuid, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contract_ask_question(uuid, uuid, uuid, text, uuid, text)
  TO authenticated;

-- ============ 3. Bot delivery for the first contract question ============
-- telegram_claim_conversation_message_deliveries only delivered driver
-- messages created AFTER accepted_at, which excluded a first message sent
-- in the same transaction that activated the thread (the contract Ask
-- case). Contract-tagged messages are now eligible from accepted_at on;
-- every other eligibility rule (sent alert, active thread, driver sender,
-- authorization re-check at claim) is unchanged.
CREATE OR REPLACE FUNCTION public.telegram_claim_conversation_message_deliveries(
  _limit integer DEFAULT 10
)
RETURNS TABLE(
  delivery_id uuid,
  telegram_chat_id bigint,
  message_body text
)
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
  _max integer := LEAST(GREATEST(COALESCE(_limit, 10), 1), 25);
  _eligible record;
  _row record;
  _chat_id bigint;
  _body text;
BEGIN
  FOR _eligible IN
    SELECT m.id AS conversation_message_id,
           m.thread_id,
           a.recipient_user_id
      FROM public.conversation_messages m
      JOIN public.conversation_threads th ON th.id = m.thread_id
      JOIN public.telegram_conversation_alerts a
        ON a.thread_id = th.id
       AND a.status = 'sent'
     WHERE th.status = 'active'
       AND th.accepted_at IS NOT NULL
       AND (m.created_at > th.accepted_at
            OR (m.created_at >= th.accepted_at
                AND EXISTS (SELECT 1 FROM public.contract_conversation_links l
                             WHERE l.message_id = m.id)))
       AND m.sender_user_id = th.driver_user_id
       AND m.sender_actor_type = 'driver'
       AND a.recipient_user_id <> th.driver_user_id
       AND NOT EXISTS (
             SELECT 1
               FROM public.telegram_conversation_message_deliveries d
              WHERE d.conversation_message_id = m.id
                AND d.recipient_user_id = a.recipient_user_id)
     ORDER BY m.created_at
     LIMIT _max
  LOOP
    IF public.telegram_user_can_receive_conversation_alert(
         _eligible.recipient_user_id, _eligible.thread_id) THEN
      INSERT INTO public.telegram_conversation_message_deliveries (
        conversation_message_id, thread_id, recipient_user_id
      )
      VALUES (
        _eligible.conversation_message_id, _eligible.thread_id,
        _eligible.recipient_user_id
      )
      ON CONFLICT (conversation_message_id, recipient_user_id) DO NOTHING;
    END IF;
  END LOOP;

  FOR _row IN
    SELECT p.id, p.thread_id, p.recipient_user_id, p.conversation_message_id
      FROM public.telegram_conversation_message_deliveries p
     WHERE p.status = 'pending'
     ORDER BY p.created_at
     FOR UPDATE SKIP LOCKED
     LIMIT _max
  LOOP
    IF NOT public.telegram_user_can_receive_conversation_alert(
         _row.recipient_user_id, _row.thread_id) THEN
      UPDATE public.telegram_conversation_message_deliveries
         SET status = 'skipped', last_error_code = 'not_authorized_at_send'
       WHERE id = _row.id;
      CONTINUE;
    END IF;

    SELECT l.telegram_user_id INTO _chat_id
      FROM public.telegram_user_links l
     WHERE l.user_id = _row.recipient_user_id
       AND l.status = 'active';

    IF _chat_id IS NULL THEN
      UPDATE public.telegram_conversation_message_deliveries
         SET status = 'skipped', last_error_code = 'telegram_link_inactive'
       WHERE id = _row.id;
      CONTINUE;
    END IF;

    SELECT m.body INTO _body
      FROM public.conversation_messages m
     WHERE m.id = _row.conversation_message_id;

    IF _body IS NULL OR btrim(_body) = '' THEN
      UPDATE public.telegram_conversation_message_deliveries
         SET status = 'skipped', last_error_code = 'message_unavailable'
       WHERE id = _row.id;
      CONTINUE;
    END IF;

    UPDATE public.telegram_conversation_message_deliveries
       SET status = 'claimed',
           attempts = attempts + 1,
           claimed_at = now(),
           telegram_chat_id = _chat_id
     WHERE id = _row.id;

    delivery_id := _row.id;
    telegram_chat_id := _chat_id;
    message_body := _body;
    RETURN NEXT;
  END LOOP;

  RETURN;
END;
$function$;
REVOKE ALL ON FUNCTION public.telegram_claim_conversation_message_deliveries(integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_claim_conversation_message_deliveries(integer)
  TO service_role;

COMMENT ON TABLE public.contract_conversation_links IS
  'Queue item 5: structured contract version/clause tag for a conversation message. Writes only via contract_ask_question; reads follow thread view authority.';
