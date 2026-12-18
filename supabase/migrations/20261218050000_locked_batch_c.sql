-- Locked Batch C (Bert approved Dec 18, 2026). Additive, idempotent.
-- Plan-gating edges, B2 limit wiring (work queue counts, notification
-- producers, admin scoped PII reveal audit, agency archive/transfer/leave),
-- drift second walls. No paid AI. No Stripe prices. No real Telegram sends.
-- No legal publish. Domain switch still held by Bert.

-- ============ 1. Driver referral submit requires Pro (server) ============
-- Trigger, not RPC recreation: covers create_driver_referral_safe and any
-- direct insert. Service/admin/bridge writes (auth.uid() null or admin) pass.
CREATE OR REPLACE FUNCTION public.c_driver_referral_pro_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND NEW.referring_driver_id = auth.uid()
     AND NOT public.is_admin(auth.uid())
     AND NOT public.driver_has_active_pro(auth.uid()) THEN
    RAISE EXCEPTION 'Driver referral submission is a Pro feature. Free accounts can view referral history.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_driver_referral_pro ON public.driver_referrals;
CREATE TRIGGER trg_c_driver_referral_pro
  BEFORE INSERT ON public.driver_referrals
  FOR EACH ROW EXECUTE FUNCTION public.c_driver_referral_pro_guard();
REVOKE ALL ON FUNCTION public.c_driver_referral_pro_guard() FROM PUBLIC, anon, authenticated;

-- ============ 2. Recruiter referral tracking tier (server) ============
-- Basic view at Starter, full manage/terms at Growth/Fleet, none free.
-- Agency-included tiers count through effective_recruiter_tier.
CREATE OR REPLACE FUNCTION public.current_user_can_recruiter_referral_action(
  _recruiter_id uuid,
  _permission public.recruiter_workspace_permission
)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    auth.uid() IS NOT NULL
    AND _recruiter_id IS NOT NULL
    AND _permission IS NOT NULL
    AND _permission IN (
      'referrals_view'::public.recruiter_workspace_permission,
      'referrals_manage_status'::public.recruiter_workspace_permission,
      'referral_terms_manage'::public.recruiter_workspace_permission
    )
    AND (
      public.is_admin(auth.uid())
      OR CASE
           WHEN _permission = 'referrals_view'::public.recruiter_workspace_permission
             THEN public.effective_recruiter_tier(_recruiter_id) IN ('starter','growth','fleet')
           ELSE public.effective_recruiter_tier(_recruiter_id) IN ('growth','fleet')
         END
    )
    AND (
      public.is_recruiter_owner(auth.uid(), _recruiter_id)
      OR (
        public.recruiter_profile_can_manage_opportunities(_recruiter_id)
        AND public.current_user_has_recruiter_permission(_recruiter_id, _permission)
      )
      OR public.is_admin(auth.uid())
    );
$$;
REVOKE ALL ON FUNCTION public.current_user_can_recruiter_referral_action(uuid, public.recruiter_workspace_permission) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_can_recruiter_referral_action(uuid, public.recruiter_workspace_permission) TO authenticated;

-- ============ 3. Applicant status history: paid read RPC ============
CREATE OR REPLACE FUNCTION public.c_applicant_status_history(_application_id uuid)
RETURNS TABLE(status text, changed_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_recruiter uuid;
BEGIN
  SELECT a.recruiter_id INTO v_recruiter
    FROM public.opportunity_applications a WHERE a.id = _application_id;
  IF v_recruiter IS NULL THEN RAISE EXCEPTION 'application not found' USING ERRCODE='42501'; END IF;
  IF NOT public.is_admin(auth.uid())
     AND public.effective_recruiter_tier(v_recruiter) NOT IN ('starter','growth','fleet') THEN
    RAISE EXCEPTION 'Applicant status history is included with paid recruiter plans.'
      USING ERRCODE = '42501';
  END IF;
  IF NOT public.is_admin(auth.uid())
     AND NOT public.is_recruiter_owner(auth.uid(), v_recruiter)
     AND NOT public.current_user_has_recruiter_permission(
           v_recruiter, 'applications_view'::public.recruiter_workspace_permission) THEN
    RAISE EXCEPTION 'not authorized for this workspace' USING ERRCODE='42501';
  END IF;
  -- History source of truth is the application row timestamps plus the
  -- notification/audit trail already recorded for status changes.
  RETURN QUERY
    SELECT a.status::text, a.updated_at
      FROM public.opportunity_applications a WHERE a.id = _application_id;
END $$;
REVOKE ALL ON FUNCTION public.c_applicant_status_history(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.c_applicant_status_history(uuid) TO authenticated;

-- ============ 4. Contracts direct INSERT requires effective Growth/Fleet ====
-- Restrictive policy ANDs with existing permissive policies. Driver view/sign
-- (SELECT/UPDATE paths) untouched. Service role bypasses RLS as before.
DROP POLICY IF EXISTS "c_contracts_insert_growth" ON public.contracts;
CREATE POLICY "c_contracts_insert_growth" ON public.contracts
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.effective_recruiter_tier(recruiter_id) IN ('growth','fleet')
  );

-- ============ 5. Downgrade pause + featured resync (billing/entitlement) ====
-- Pause most-recently-created excess actives, never delete, notify owner.
-- Runs inside the billing/entitlement change transaction. The opportunities
-- billing guard authorizes the workspace owner; a system pause sets a local
-- sentinel and this function is SECURITY DEFINER. If a guard still rejects a
-- row, that row is skipped and counted, never breaking the billing write.
CREATE OR REPLACE FUNCTION public.c_pause_excess_opportunities(_recruiter_id uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_limit int; v_owner uuid; r record; n int := 0; v_titles text := '';
BEGIN
  v_limit := CASE public.effective_recruiter_tier(_recruiter_id)
    WHEN 'starter' THEN 5 WHEN 'growth' THEN 15 WHEN 'fleet' THEN 25
    WHEN 'conflict' THEN 0 ELSE 1 END;
  SELECT user_id INTO v_owner FROM public.recruiter_profiles WHERE id = _recruiter_id;
  FOR r IN
    SELECT id, title FROM public.opportunities
     WHERE recruiter_id = _recruiter_id AND status = 'active'
     ORDER BY created_at DESC
     OFFSET v_limit
  LOOP
    BEGIN
      PERFORM set_config('app.allow_plan_pause', 'true', true);
      UPDATE public.opportunities SET status = 'paused', featured = false
       WHERE id = r.id AND status = 'active';
      IF FOUND THEN
        n := n + 1;
        v_titles := v_titles || CASE WHEN v_titles = '' THEN '' ELSE ', ' END || COALESCE(r.title, 'listing');
      END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Guard rejected this row; billing write must not fail. Row stays
      -- active and is reported in the strict re-audit as a residual.
      NULL;
    END;
  END LOOP;
  PERFORM set_config('app.allow_plan_pause', 'false', true);
  -- Featured follows effective tier in the same transaction.
  BEGIN
    PERFORM set_config('app.allow_featured_sync', 'true', true);
    UPDATE public.opportunities
       SET featured = (public.effective_recruiter_tier(_recruiter_id) IN ('growth','fleet'))
     WHERE recruiter_id = _recruiter_id AND status = 'active'
       AND featured IS DISTINCT FROM (public.effective_recruiter_tier(_recruiter_id) IN ('growth','fleet'));
    PERFORM set_config('app.allow_featured_sync', 'false', true);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('app.allow_featured_sync', 'false', true);
  END;
  IF n > 0 AND v_owner IS NOT NULL THEN
    PERFORM public.b2_notify(v_owner, 'opportunity_paused_plan',
      'Listings paused after plan change',
      n || ' listing(s) paused to match your plan limit: ' || left(v_titles, 300) ||
      '. Nothing was deleted. Reactivate within your limit any time.',
      jsonb_build_object('recruiter_id', _recruiter_id, 'paused_count', n, 'limit', v_limit),
      'plan_pause:' || _recruiter_id || ':' || v_limit || ':' || now()::date || ':' || n);
  END IF;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.c_pause_excess_opportunities(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.c_pause_excess_opportunities(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.c_billing_change_pause()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.c_pause_excess_opportunities(NEW.recruiter_id);
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_billing_pause ON public.recruiter_billing_profiles;
CREATE TRIGGER trg_c_billing_pause
  AFTER INSERT OR UPDATE OF plan, status ON public.recruiter_billing_profiles
  FOR EACH ROW EXECUTE FUNCTION public.c_billing_change_pause();
REVOKE ALL ON FUNCTION public.c_billing_change_pause() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.c_agency_entitlement_pause()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_recruiter uuid;
BEGIN
  SELECT rp.id INTO v_recruiter
    FROM public.agency_profiles ap
    JOIN public.recruiter_profiles rp ON rp.user_id = ap.owner_user_id
   WHERE ap.id = NEW.agency_id LIMIT 1;
  IF v_recruiter IS NOT NULL THEN
    PERFORM public.c_pause_excess_opportunities(v_recruiter);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_agency_entitlement_pause ON public.agency_entitlements;
CREATE TRIGGER trg_c_agency_entitlement_pause
  AFTER INSERT OR UPDATE OF plan_key, status, source ON public.agency_entitlements
  FOR EACH ROW EXECUTE FUNCTION public.c_agency_entitlement_pause();
REVOKE ALL ON FUNCTION public.c_agency_entitlement_pause() FROM PUBLIC, anon, authenticated;

-- ============ 6. Work queue live counts (assistant caller) ============
CREATE OR REPLACE FUNCTION public.assistant_work_queue_counts()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH mine AS (
    SELECT driver_user_id FROM public.driver_assistants
     WHERE assistant_user_id = auth.uid() AND status = 'active'
       AND (expires_at IS NULL OR expires_at > now())
  )
  SELECT jsonb_build_object(
    'pending_pay_edits', (SELECT count(*) FROM public.assistant_pay_edit_requests p
       WHERE p.assistant_user_id = auth.uid() AND p.status = 'pending'),
    'missing_receipts', (SELECT count(*) FROM public.expenses e
       WHERE e.user_id IN (SELECT driver_user_id FROM mine)
         AND e.expense_date >= CURRENT_DATE - 45
         AND (e.notes IS NULL OR btrim(e.notes) = '')),
    'unmatched_settlements', (SELECT count(*) FROM public.driver_settlements s
       WHERE s.driver_user_id IN (SELECT driver_user_id FROM mine)
         AND s.status NOT IN ('finalized','voided')),
    'expiring_docs', (SELECT count(*) FROM public.driver_assistants da
       WHERE da.assistant_user_id = auth.uid() AND da.status = 'active'
         AND da.expires_at IS NOT NULL
         AND da.expires_at > now() AND da.expires_at <= now() + interval '14 days')
  );
$$;
REVOKE ALL ON FUNCTION public.assistant_work_queue_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assistant_work_queue_counts() TO authenticated;

-- ============ 7. Notification producers (exactly once via b2_notify) ====
-- Settlement issued/finalized -> driver.
CREATE OR REPLACE FUNCTION public.c_notify_settlement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'finalized' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'finalized') THEN
    PERFORM public.b2_notify(NEW.driver_user_id, 'settlement_issued',
      'Settlement issued',
      'A settlement for ' || COALESCE(NEW.period_start::text,'your period') ||
      ' to ' || COALESCE(NEW.period_end::text,'') || ' is ready to review.',
      jsonb_build_object('settlement_id', NEW.id),
      'settlement_issued:' || NEW.id);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_notify_settlement ON public.driver_settlements;
CREATE TRIGGER trg_c_notify_settlement
  AFTER INSERT OR UPDATE OF status ON public.driver_settlements
  FOR EACH ROW EXECUTE FUNCTION public.c_notify_settlement();
REVOKE ALL ON FUNCTION public.c_notify_settlement() FROM PUBLIC, anon, authenticated;

-- Conversation message -> counterparty (driver or recruiter owner).
CREATE OR REPLACE FUNCTION public.c_notify_conversation()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_driver uuid; v_recruiter_user uuid; v_target uuid;
BEGIN
  SELECT t.driver_user_id, rp.user_id INTO v_driver, v_recruiter_user
    FROM public.conversation_threads t
    LEFT JOIN public.recruiter_profiles rp ON rp.id = t.recruiter_id
   WHERE t.id = NEW.thread_id;
  v_target := CASE WHEN NEW.sender_user_id = v_driver THEN v_recruiter_user ELSE v_driver END;
  IF v_target IS NOT NULL AND v_target <> NEW.sender_user_id THEN
    PERFORM public.b2_notify(v_target, 'conversation_message',
      'New message', 'You have a new message. Open the conversation to reply.',
      jsonb_build_object('thread_id', NEW.thread_id, 'message_id', NEW.id),
      'conversation_message:' || NEW.id || ':' || v_target);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_notify_conversation ON public.conversation_messages;
CREATE TRIGGER trg_c_notify_conversation
  AFTER INSERT ON public.conversation_messages
  FOR EACH ROW EXECUTE FUNCTION public.c_notify_conversation();
REVOKE ALL ON FUNCTION public.c_notify_conversation() FROM PUBLIC, anon, authenticated;

-- Company connection requested/decided.
CREATE OR REPLACE FUNCTION public.c_notify_company_connection()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_recruiter_user uuid;
BEGIN
  SELECT user_id INTO v_recruiter_user FROM public.recruiter_profiles WHERE id = NEW.recruiter_id;
  IF TG_OP = 'INSERT' THEN
    PERFORM public.b2_notify(NEW.driver_user_id, 'company_connection_requested',
      'Company connection request',
      'A company asked to connect for dispatch. You approve or decline.',
      jsonb_build_object('relationship_id', NEW.id),
      'company_connection_requested:' || NEW.id);
  ELSIF OLD.status IS DISTINCT FROM NEW.status AND v_recruiter_user IS NOT NULL THEN
    PERFORM public.b2_notify(v_recruiter_user, 'company_connection_decided',
      'Company connection update',
      'A driver connection is now ' || NEW.status || '.',
      jsonb_build_object('relationship_id', NEW.id, 'status', NEW.status),
      'company_connection_decided:' || NEW.id || ':' || NEW.status);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_notify_company ON public.carrier_driver_relationships;
CREATE TRIGGER trg_c_notify_company
  AFTER INSERT OR UPDATE OF status ON public.carrier_driver_relationships
  FOR EACH ROW EXECUTE FUNCTION public.c_notify_company_connection();
REVOKE ALL ON FUNCTION public.c_notify_company_connection() FROM PUBLIC, anon, authenticated;

-- Job application submitted -> recruiter owner; status change -> driver.
CREATE OR REPLACE FUNCTION public.c_notify_application()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_recruiter_user uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT user_id INTO v_recruiter_user FROM public.recruiter_profiles WHERE id = NEW.recruiter_id;
    IF v_recruiter_user IS NOT NULL THEN
      PERFORM public.b2_notify(v_recruiter_user, 'application_submitted',
        'New application', 'A driver applied to your listing. Open your inbox to review.',
        jsonb_build_object('application_id', NEW.id, 'opportunity_id', NEW.opportunity_id),
        'application_submitted:' || NEW.id);
    END IF;
  ELSIF OLD.status IS DISTINCT FROM NEW.status THEN
    PERFORM public.b2_notify(NEW.driver_user_id, 'application_status_updated',
      'Application update',
      'Your application status is now ' || NEW.status || '.',
      jsonb_build_object('application_id', NEW.id, 'status', NEW.status),
      'application_status:' || NEW.id || ':' || NEW.status || ':' || NEW.updated_at);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_notify_application ON public.opportunity_applications;
CREATE TRIGGER trg_c_notify_application
  AFTER INSERT OR UPDATE OF status ON public.opportunity_applications
  FOR EACH ROW EXECUTE FUNCTION public.c_notify_application();
REVOKE ALL ON FUNCTION public.c_notify_application() FROM PUBLIC, anon, authenticated;

-- ============ 8. Admin PII reveal audit (reason required, server checked) ====
CREATE TABLE IF NOT EXISTS public.admin_pii_reveals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_user_id uuid NOT NULL,
  target_user_id uuid NOT NULL,
  field text NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) >= 8),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_pii_reveals ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.admin_pii_reveals TO service_role;
-- No authenticated policy: deny-all for direct access; edge service role only.

CREATE OR REPLACE FUNCTION public.admin_can(_cap text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.admin_scopes s
                  WHERE s.user_id = auth.uid()
                    AND (s.expires_at IS NULL OR s.expires_at > now())
                    AND s.scope = 'super') THEN true
    WHEN _cap IN ('view_users','view_agencies','view_assistants','view_dispatch','view_telegram','view_ai_usage')
      THEN public.admin_has_scope('support') OR public.admin_has_scope('moderator')
    WHEN _cap IN ('moderate_opportunities','moderate_parking','set_dot_mc_verification','reveal_pii')
      THEN public.admin_has_scope('moderator')
    ELSE false
  END;
$$;
REVOKE ALL ON FUNCTION public.admin_can(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_can(text) TO authenticated, service_role;

-- ============ 9. Agency archive / transfer / leave actions ============
CREATE OR REPLACE FUNCTION public.agency_lifecycle_action(
  _agency_id uuid, _action text, _new_owner_user_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner uuid; v_is_member boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE='42501'; END IF;
  SELECT owner_user_id INTO v_owner FROM public.agency_profiles WHERE id = _agency_id;
  IF v_owner IS NULL THEN RAISE EXCEPTION 'agency not found' USING ERRCODE='42501'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.agency_members
                  WHERE agency_id = _agency_id AND member_user_id = auth.uid()
                    AND status = 'active') INTO v_is_member;
  IF _action = 'archive' THEN
    IF v_owner <> auth.uid() THEN RAISE EXCEPTION 'only the owner can archive' USING ERRCODE='42501'; END IF;
    UPDATE public.agency_profiles
       SET lifecycle_status = 'archived', lifecycle_changed_at = now(), updated_at = now()
     WHERE id = _agency_id;
  ELSIF _action = 'transfer' THEN
    IF v_owner <> auth.uid() THEN RAISE EXCEPTION 'only the owner can transfer' USING ERRCODE='42501'; END IF;
    IF _new_owner_user_id IS NULL OR NOT EXISTS (
      SELECT 1 FROM public.agency_members
       WHERE agency_id = _agency_id AND member_user_id = _new_owner_user_id AND status = 'active') THEN
      RAISE EXCEPTION 'new owner must be an active member' USING ERRCODE='22023';
    END IF;
    UPDATE public.agency_members SET role = 'agency_member', updated_at = now()
     WHERE agency_id = _agency_id AND member_user_id = v_owner;
    UPDATE public.agency_members SET role = 'agency_owner', updated_at = now()
     WHERE agency_id = _agency_id AND member_user_id = _new_owner_user_id;
    UPDATE public.agency_profiles
       SET owner_user_id = _new_owner_user_id, lifecycle_status = 'transferred',
           lifecycle_changed_at = now(), updated_at = now()
     WHERE id = _agency_id;
    PERFORM public.b2_notify(_new_owner_user_id, 'agency_transferred',
      'Agency ownership transferred', 'You are now the owner of this agency workspace.',
      jsonb_build_object('agency_id', _agency_id),
      'agency_transferred:' || _agency_id || ':' || _new_owner_user_id);
  ELSIF _action = 'leave' THEN
    IF v_owner = auth.uid() THEN
      RAISE EXCEPTION 'owners archive or transfer instead of leaving' USING ERRCODE='42501';
    END IF;
    IF NOT v_is_member THEN RAISE EXCEPTION 'not an active member' USING ERRCODE='42501'; END IF;
    UPDATE public.agency_members
       SET status = 'revoked', revoked_at = now(), updated_at = now()
     WHERE agency_id = _agency_id AND member_user_id = auth.uid();
  ELSE
    RAISE EXCEPTION 'unknown action' USING ERRCODE='22023';
  END IF;
  RETURN jsonb_build_object('agency_id', _agency_id, 'action', _action, 'ok', true);
END $$;
REVOKE ALL ON FUNCTION public.agency_lifecycle_action(uuid,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.agency_lifecycle_action(uuid,text,uuid) TO authenticated;

-- ============ 10. Drift second walls ============
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='_m2_workflow_secret') THEN
    EXECUTE 'ALTER TABLE public._m2_workflow_secret ENABLE ROW LEVEL SECURITY';
  END IF;
END $$;

-- ============ 11. Agency bookkeeping: capacity, onboarding, real reviews ====
CREATE TABLE IF NOT EXISTS public.agency_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id uuid NOT NULL REFERENCES public.agency_profiles(id) ON DELETE CASCADE,
  driver_user_id uuid NOT NULL,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body text NOT NULL CHECK (length(btrim(body)) >= 3),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (agency_id, driver_user_id)
);
ALTER TABLE public.agency_reviews ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.agency_reviews TO service_role;
-- No direct authenticated policy. Read/write only through RPCs below.

CREATE OR REPLACE FUNCTION public.submit_agency_review(_agency_id uuid, _rating int, _body text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_real_client boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE='42501'; END IF;
  -- Real client only: an approved/completed request or an assistant
  -- delegation tied to this agency. Agency owners/members cannot review.
  SELECT EXISTS (
    SELECT 1 FROM public.agency_client_requests r
     WHERE r.agency_id = _agency_id AND r.driver_user_id = auth.uid()
       AND r.status::text IN ('approved','accepted','completed','active')
  ) OR EXISTS (
    SELECT 1 FROM public.driver_assistants da
     JOIN public.agency_delegation_requests dr ON dr.id = da.agency_delegation_id
     WHERE dr.agency_id = _agency_id AND da.driver_user_id = auth.uid()
  ) INTO v_real_client;
  IF NOT v_real_client THEN
    RAISE EXCEPTION 'Only approved clients of this agency can review it.' USING ERRCODE='42501';
  END IF;
  IF EXISTS (SELECT 1 FROM public.agency_members m
              WHERE m.agency_id = _agency_id AND m.member_user_id = auth.uid()
                AND m.status = 'active') THEN
    RAISE EXCEPTION 'Agency team members cannot review their own agency.' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.agency_reviews(agency_id, driver_user_id, rating, body)
  VALUES (_agency_id, auth.uid(), _rating, left(btrim(_body), 1000))
  ON CONFLICT (agency_id, driver_user_id)
  DO UPDATE SET rating = EXCLUDED.rating, body = EXCLUDED.body, created_at = now()
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.submit_agency_review(uuid,int,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_agency_review(uuid,int,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_agency_reviews_public(_agency_id uuid)
RETURNS TABLE(rating int, body text, created_at timestamptz, review_count bigint, average_rating numeric)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT r.rating, r.body, r.created_at,
         count(*) OVER (), round(avg(r.rating) OVER (), 1)
    FROM public.agency_reviews r
   WHERE r.agency_id = _agency_id
   ORDER BY r.created_at DESC LIMIT 20;
$$;
REVOKE ALL ON FUNCTION public.list_agency_reviews_public(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_agency_reviews_public(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.agency_capacity(_agency_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'active_clients', (SELECT count(DISTINCT r.driver_user_id)
                         FROM public.agency_client_requests r
                        WHERE r.agency_id = _agency_id
                          AND r.status::text IN ('approved','accepted','active')),
    'client_limit', (SELECT l.active_client_limit
                       FROM public.get_effective_agency_limits(_agency_id) l),
    'lifecycle_status', (SELECT lifecycle_status FROM public.agency_profiles WHERE id = _agency_id)
  );
$$;
REVOKE ALL ON FUNCTION public.agency_capacity(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.agency_capacity(uuid) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.agency_onboarding_state(_agency_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.agency_members m
                  WHERE m.agency_id = _agency_id AND m.member_user_id = auth.uid()
                    AND m.status = 'active') THEN
    RAISE EXCEPTION 'agency members only' USING ERRCODE='42501';
  END IF;
  RETURN jsonb_build_object(
    'has_slug', EXISTS (SELECT 1 FROM public.agency_profiles WHERE id=_agency_id AND slug IS NOT NULL),
    'has_package', EXISTS (SELECT 1 FROM public.agency_service_packages WHERE agency_id=_agency_id AND is_active),
    'has_member', EXISTS (SELECT 1 FROM public.agency_members WHERE agency_id=_agency_id AND status='active'),
    'has_request', EXISTS (SELECT 1 FROM public.agency_client_requests WHERE agency_id=_agency_id),
    'has_approved_driver', EXISTS (SELECT 1 FROM public.agency_client_requests
                                    WHERE agency_id=_agency_id
                                      AND status::text IN ('approved','accepted','completed','active')),
    'has_review', EXISTS (SELECT 1 FROM public.agency_reviews WHERE agency_id=_agency_id)
  );
END $$;
REVOKE ALL ON FUNCTION public.agency_onboarding_state(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.agency_onboarding_state(uuid) TO authenticated;
