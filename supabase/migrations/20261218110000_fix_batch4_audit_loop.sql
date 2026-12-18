-- HaulTrackerPro Fix Batch 4 (Bert approved fix loop until audits pass,
-- Dec 18, 2026). Audit 1-5 defects. Additive/idempotent where possible.
-- No paid AI enablement, no real Telegram send, no Stripe, legal, or
-- domain change in this migration.

-- ============ 1. Parking: private spots only, own-only at RLS ============
-- Permissive policies OR together, so the old USING(true) policy made
-- every spot readable by every signed-in user. Drop it and the weaker
-- private-owner policy; one own-only SELECT remains (admin exception).
DROP POLICY IF EXISTS "Anyone authenticated can view parking locations" ON public.parking_locations;
DROP POLICY IF EXISTS "parking_locations_private_owner" ON public.parking_locations;
DROP POLICY IF EXISTS "parking_locations_own_only" ON public.parking_locations;
CREATE POLICY "parking_locations_own_only" ON public.parking_locations
  FOR SELECT TO authenticated
  USING (created_by = auth.uid() OR public.is_admin(auth.uid()));

-- Every saved spot is private regardless of what a client sends.
CREATE OR REPLACE FUNCTION public.fix4_parking_force_private()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  NEW.type := 'private';
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.fix4_parking_force_private() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_fix4_parking_force_private ON public.parking_locations;
CREATE TRIGGER trg_fix4_parking_force_private
  BEFORE INSERT OR UPDATE ON public.parking_locations
  FOR EACH ROW EXECUTE FUNCTION public.fix4_parking_force_private();
ALTER TABLE public.parking_locations ALTER COLUMN type SET DEFAULT 'private';

-- Community report/verification reads are gone with the community list:
-- own rows and admins only.
DROP POLICY IF EXISTS "Anyone authenticated can view parking reports" ON public.parking_reports;
DROP POLICY IF EXISTS "parking_reports_own_only" ON public.parking_reports;
CREATE POLICY "parking_reports_own_only" ON public.parking_reports
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "Anyone authenticated can view verifications" ON public.parking_verifications;
DROP POLICY IF EXISTS "parking_verifications_own_only" ON public.parking_verifications;
CREATE POLICY "parking_verifications_own_only" ON public.parking_verifications
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));
-- Aggregate signal exposed parking ids to every signed-in user; no client
-- uses it after community removal. Service role only now.
REVOKE ALL ON FUNCTION public.parking_aggregate_signal() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parking_aggregate_signal() TO service_role;

-- ============ 2. Referral: consent enforced + due sweep scheduled ======
-- Consent: a referral cannot be inserted without consent_confirmed.
-- Admin/service inserts (repair, seeds) stay possible.
CREATE OR REPLACE FUNCTION public.fix4_referral_consent_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin(auth.uid())
     AND COALESCE(NEW.consent_confirmed, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Confirm you have permission to share this driver contact before submitting a referral.'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.fix4_referral_consent_guard() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_fix4_referral_consent ON public.driver_referrals;
CREATE TRIGGER trg_fix4_referral_consent
  BEFORE INSERT ON public.driver_referrals
  FOR EACH ROW EXECUTE FUNCTION public.fix4_referral_consent_guard();

-- Snapshot terms always come from recruiter settings when a program is
-- enabled; a client-supplied snapshot is never trusted.
CREATE OR REPLACE FUNCTION public.c_referral_snapshot_terms()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record;
BEGIN
  SELECT * INTO s FROM public.recruiter_referral_settings WHERE recruiter_id = NEW.recruiter_id;
  IF FOUND AND s.referral_bonus_enabled THEN
    NEW.bonus_amount_snapshot := s.bonus_amount;
    NEW.payment_trigger_snapshot := s.payment_trigger;
    NEW.waiting_period_days_snapshot := s.waiting_period_days;
    NEW.bonus_terms_snapshot := s.bonus_terms;
  ELSE
    NEW.bonus_amount_snapshot := NULL;
    NEW.payment_trigger_snapshot := NULL;
    NEW.waiting_period_days_snapshot := NULL;
    NEW.bonus_terms_snapshot := NULL;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.c_referral_snapshot_terms() FROM PUBLIC, anon, authenticated;

-- Due sweep caller: hourly pg_cron (extension already present live).
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'fix4_referral_bonus_due_sweep';
    PERFORM cron.schedule(
      'fix4_referral_bonus_due_sweep',
      '7 * * * *',
      'SELECT public.c_referral_bonus_due_sweep()'
    );
  END IF;
END $$;

-- ============ 3. Applicant status history: real history ================
CREATE TABLE IF NOT EXISTS public.opportunity_application_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES public.opportunity_applications(id) ON DELETE CASCADE,
  status text NOT NULL,
  changed_by uuid NULL,
  changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_app_status_history_app
  ON public.opportunity_application_status_history (application_id, changed_at);
ALTER TABLE public.opportunity_application_status_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.opportunity_application_status_history FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.opportunity_application_status_history TO service_role;
-- No direct policies: the paid RPC below is the only read path.

CREATE OR REPLACE FUNCTION public.fix4_record_application_status()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.opportunity_application_status_history (application_id, status, changed_by)
    VALUES (NEW.id, NEW.status::text, auth.uid());
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.fix4_record_application_status() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_fix4_application_status_history ON public.opportunity_applications;
CREATE TRIGGER trg_fix4_application_status_history
  AFTER INSERT OR UPDATE OF status ON public.opportunity_applications
  FOR EACH ROW EXECUTE FUNCTION public.fix4_record_application_status();

-- Backfill current status for applications that predate history.
INSERT INTO public.opportunity_application_status_history (application_id, status, changed_at)
SELECT a.id, a.status::text, a.updated_at
  FROM public.opportunity_applications a
 WHERE NOT EXISTS (
   SELECT 1 FROM public.opportunity_application_status_history h
    WHERE h.application_id = a.id
 );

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
  RETURN QUERY
    SELECT h.status, h.changed_at
      FROM public.opportunity_application_status_history h
     WHERE h.application_id = _application_id
     ORDER BY h.changed_at ASC;
END $$;
REVOKE ALL ON FUNCTION public.c_applicant_status_history(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.c_applicant_status_history(uuid) TO authenticated;

-- ============ 4. AI monthly ceiling: one global lock ===================
-- The per-user/feature/day lock let concurrent users overshoot the
-- monthly ceiling. Take a single global advisory lock first; the daily
-- lock stays for cap accounting clarity.
CREATE OR REPLACE FUNCTION public.ai_reserve_usage(
  _user_id uuid,
  _workspace_id uuid,
  _feature text,
  _daily_cap integer,
  _input_chars integer,
  _model text,
  _idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  _day date := (now() AT TIME ZONE 'utc')::date;
  _day_used integer;
  _month_used integer;
  _ceiling integer;
  _alert_pct integer;
  _existing public.ai_usage%ROWTYPE;
  _id uuid;
BEGIN
  IF _user_id IS NULL OR _feature IS NULL OR _daily_cap IS NULL OR _daily_cap <= 0 THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'invalid_request');
  END IF;

  -- Global ceiling lock: every reservation serializes on the month count.
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('ai_monthly_ceiling', 0));
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      COALESCE(_workspace_id, _user_id)::text || ':' || _feature || ':' || _day::text, 0));

  IF _idempotency_key IS NOT NULL THEN
    SELECT * INTO _existing FROM public.ai_usage
     WHERE user_id = _user_id AND feature = _feature
       AND idempotency_key = _idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'duplicate',
        'duplicate', true, 'usage_id', _existing.id);
    END IF;
  END IF;

  SELECT monthly_call_ceiling, alert_threshold_pct INTO _ceiling, _alert_pct
    FROM public.ai_budget_config WHERE id = 1;
  _ceiling := COALESCE(_ceiling, 5000);
  _alert_pct := COALESCE(_alert_pct, 80);

  SELECT count(*)::integer INTO _month_used FROM public.ai_usage
   WHERE created_at >= date_trunc('month', now() AT TIME ZONE 'utc') AT TIME ZONE 'utc'
     AND status IN ('reserved', 'completed');
  IF _month_used >= _ceiling THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'budget_exhausted',
      'month_used', _month_used, 'month_ceiling', _ceiling, 'alert_80', true);
  END IF;

  IF _workspace_id IS NOT NULL THEN
    SELECT count(*)::integer INTO _day_used FROM public.ai_usage
     WHERE workspace_id = _workspace_id AND feature = _feature
       AND usage_day = _day AND status IN ('reserved', 'completed');
  ELSE
    SELECT count(*)::integer INTO _day_used FROM public.ai_usage
     WHERE user_id = _user_id AND feature = _feature
       AND usage_day = _day AND status IN ('reserved', 'completed');
  END IF;
  IF _day_used >= _daily_cap THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'daily_cap',
      'day_used', _day_used, 'month_used', _month_used, 'month_ceiling', _ceiling);
  END IF;

  INSERT INTO public.ai_usage (user_id, workspace_id, feature, usage_day,
    input_chars, model, status, idempotency_key)
  VALUES (_user_id, _workspace_id, _feature, _day,
    GREATEST(COALESCE(_input_chars, 0), 0), _model, 'reserved', _idempotency_key)
  RETURNING id INTO _id;

  RETURN jsonb_build_object('allowed', true, 'usage_id', _id,
    'day_used', _day_used + 1, 'month_used', _month_used + 1,
    'month_ceiling', _ceiling,
    'alert_80', (_month_used + 1) * 100 >= _ceiling * _alert_pct);
END;
$$;
REVOKE ALL ON FUNCTION public.ai_reserve_usage(uuid, uuid, text, integer, integer, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_reserve_usage(uuid, uuid, text, integer, integer, text, text) TO service_role;

-- ============ 5. Downgrade pause: log guard skips + DELETE ============
CREATE TABLE IF NOT EXISTS public.plan_pause_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id uuid NOT NULL,
  paused_count integer NOT NULL DEFAULT 0,
  skipped_count integer NOT NULL DEFAULT 0,
  skipped_opportunity_ids uuid[] NOT NULL DEFAULT '{}',
  plan_limit integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.plan_pause_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.plan_pause_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.plan_pause_events TO service_role;

CREATE OR REPLACE FUNCTION public.c_pause_excess_opportunities(_recruiter_id uuid)
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_limit int; v_owner uuid; r record; n int := 0; v_titles text := '';
  v_skipped int := 0; v_skipped_ids uuid[] := '{}';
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
      -- Guard rejected this row; billing write must not fail, but the
      -- skip is now counted, logged, and notified instead of silent.
      v_skipped := v_skipped + 1;
      v_skipped_ids := v_skipped_ids || r.id;
    END;
  END LOOP;
  PERFORM set_config('app.allow_plan_pause', 'false', true);
  BEGIN
    PERFORM set_config('app.allow_featured_sync', 'true', true);
    UPDATE public.opportunities
       SET featured = (public.effective_recruiter_tier(_recruiter_id) IN ('growth','fleet'))
     WHERE recruiter_id = _recruiter_id AND status = 'active'
       AND featured IS DISTINCT FROM (public.effective_recruiter_tier(_recruiter_id) IN ('growth','fleet'));
    PERFORM set_config('app.allow_featured_sync', 'false', true);
  EXCEPTION WHEN OTHERS THEN
    PERFORM set_config('app.allow_featured_sync', 'false', true);
    v_skipped := v_skipped + 1;
  END;
  IF n > 0 OR v_skipped > 0 THEN
    INSERT INTO public.plan_pause_events (recruiter_id, paused_count, skipped_count, skipped_opportunity_ids, plan_limit)
    VALUES (_recruiter_id, n, v_skipped, v_skipped_ids, v_limit);
  END IF;
  IF v_owner IS NOT NULL AND (n > 0 OR v_skipped > 0) THEN
    PERFORM public.b2_notify(v_owner, 'opportunity_paused_plan',
      'Listings paused after plan change',
      n || ' listing(s) paused to match your plan limit'
      || CASE WHEN v_titles <> '' THEN ': ' || left(v_titles, 300) ELSE '' END
      || '. Nothing was deleted. Reactivate within your limit any time.'
      || CASE WHEN v_skipped > 0 THEN ' ' || v_skipped || ' listing(s) could not be paused automatically and were logged for support.' ELSE '' END,
      jsonb_build_object('recruiter_id', _recruiter_id, 'paused_count', n, 'skipped_count', v_skipped, 'limit', v_limit),
      'plan_pause:' || _recruiter_id || ':' || v_limit || ':' || now()::date || ':' || n || ':' || v_skipped);
  END IF;
  IF v_skipped > 0 THEN
    INSERT INTO public.notifications (user_id, type, title, body, payload)
    SELECT a.user_id, 'plan_pause_skipped', 'Plan pause skipped rows',
           v_skipped || ' listing(s) could not be paused for recruiter ' || _recruiter_id || '. See plan_pause_events.',
           jsonb_build_object('recruiter_id', _recruiter_id, 'skipped_count', v_skipped)
      FROM public.admin_users a;
  END IF;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.c_pause_excess_opportunities(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.c_pause_excess_opportunities(uuid) TO service_role;

-- DELETE of a billing/entitlement row is a downgrade too.
CREATE OR REPLACE FUNCTION public.c_billing_delete_pause()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.c_pause_excess_opportunities(OLD.recruiter_id);
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.c_billing_delete_pause() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_c_billing_delete_pause ON public.recruiter_billing_profiles;
CREATE TRIGGER trg_c_billing_delete_pause
  AFTER DELETE ON public.recruiter_billing_profiles
  FOR EACH ROW EXECUTE FUNCTION public.c_billing_delete_pause();

CREATE OR REPLACE FUNCTION public.c_agency_entitlement_delete_pause()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_recruiter uuid;
BEGIN
  SELECT rp.id INTO v_recruiter
    FROM public.agency_profiles ap
    JOIN public.recruiter_profiles rp ON rp.user_id = ap.owner_user_id
   WHERE ap.id = OLD.agency_id LIMIT 1;
  IF v_recruiter IS NOT NULL THEN
    PERFORM public.c_pause_excess_opportunities(v_recruiter);
  END IF;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.c_agency_entitlement_delete_pause() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS trg_c_agency_entitlement_delete_pause ON public.agency_entitlements;
CREATE TRIGGER trg_c_agency_entitlement_delete_pause
  AFTER DELETE ON public.agency_entitlements
  FOR EACH ROW EXECUTE FUNCTION public.c_agency_entitlement_delete_pause();

-- ============ 6. Safety pay: packet RPC needs dispatch =================
-- Settlement packet carries agreed/accessorial/actual pay. View-only
-- safety staff must never build it, UI or RPC.
CREATE OR REPLACE FUNCTION public.locked_batch_b1_can_dispatch(_recruiter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND _recruiter_id IS NOT NULL
    AND public.current_user_has_recruiter_permission(_recruiter_id, 'loads_dispatch');
$$;
REVOKE ALL ON FUNCTION public.locked_batch_b1_can_dispatch(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.locked_batch_b1_can_dispatch(uuid) TO service_role;

-- Re-gate the packet by wrapping its permission check: replace the
-- function with the Batch B1 body and a dispatch gate. The body is
-- reproduced from 20261218030000 with only the gate changed.
DO $do$
DECLARE v_def text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'dispatch_settlement_packet';
  IF v_def IS NOT NULL AND position('locked_batch_b1_can_view_dispatch' IN v_def) > 0 THEN
    EXECUTE replace(v_def, 'locked_batch_b1_can_view_dispatch', 'locked_batch_b1_can_dispatch');
  END IF;
  -- Ops board: pay-mismatch exception is pay information. Strip it for
  -- view-only (safety) callers by gating that branch on dispatch.
  SELECT pg_get_functiondef(p.oid) INTO v_def
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'dispatch_ops_board';
  IF v_def IS NOT NULL AND position('pay_mismatch' IN v_def) > 0
     AND position('fix4_pay_mismatch_gate' IN v_def) = 0 THEN
    v_def := replace(v_def,
      'abs(l.actual_pay_received - l.estimated_pay) > 1',
      'abs(l.actual_pay_received - l.estimated_pay) > 1 AND public.locked_batch_b1_can_dispatch(_recruiter_id) /* fix4_pay_mismatch_gate */');
    EXECUTE v_def;
  END IF;
END $do$;

-- ============ 7. Load alert drain: recheck preference + link ===========
CREATE OR REPLACE FUNCTION public.telegram_claim_load_alerts(_limit integer DEFAULT 10)
RETURNS TABLE(alert_id uuid, telegram_chat_id bigint, chat_kind text,
              event_type text, load_reference text, pickup_location text,
              dropoff_location text, pickup_date text, status text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
BEGIN
  -- Drain-time recheck (Fix Batch 4): a private alert whose link was
  -- revoked or whose owner turned Telegram/load alerts off after enqueue
  -- is suppressed here and never claimed. Group alerts are the company
  -- channel the owner bound and stay ungated.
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
REVOKE ALL ON FUNCTION public.telegram_claim_load_alerts(integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.telegram_claim_load_alerts(integer) FROM anon;
REVOKE ALL ON FUNCTION public.telegram_claim_load_alerts(integer) FROM authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_claim_load_alerts(integer) TO service_role;

-- ============ 8. Admin scopes: seed super for existing super admins ====
-- Scope system was unused live (legacy fallback). Seed explicit rows so
-- adding a support admin later cannot silently inherit full access.
INSERT INTO public.admin_scopes (user_id, scope, reason)
SELECT user_id, 'super', 'Fix Batch 4 seed from existing super_admin role'
  FROM public.admin_users WHERE role = 'super_admin'
ON CONFLICT (user_id) DO NOTHING;

-- Referral creation RPC now carries the consent the dialog collects.
-- The old 6-argument form is dropped so it cannot bypass consent.
DROP FUNCTION IF EXISTS public.create_driver_referral_safe(uuid, uuid, text, text, text, text);
CREATE OR REPLACE FUNCTION public.create_driver_referral_safe(
  _opportunity_id uuid,
  _recruiter_id uuid,
  _referred_driver_name text DEFAULT NULL,
  _referred_driver_email text DEFAULT NULL,
  _referred_driver_phone text DEFAULT NULL,
  _referred_driver_note text DEFAULT NULL,
  _consent_confirmed boolean DEFAULT false
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _name text := NULLIF(btrim(coalesce(_referred_driver_name, '')), '');
  _email text := NULLIF(lower(btrim(coalesce(_referred_driver_email, ''))), '');
  _phone text := NULLIF(btrim(coalesce(_referred_driver_phone, '')), '');
  _note text := NULLIF(btrim(coalesce(_referred_driver_note, '')), '');
  _id uuid;
  _opp_ok boolean;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;
  IF COALESCE(_consent_confirmed, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'Confirm you have permission to share this driver contact before submitting a referral.'
      USING ERRCODE = '42501';
  END IF;
  IF _name IS NULL AND _email IS NULL AND _phone IS NULL THEN
    RAISE EXCEPTION 'Referral requires at least a name, email, or phone' USING ERRCODE = '22023';
  END IF;
  IF _email IS NOT NULL AND (length(_email) > 255 OR position('@' in _email) = 0) THEN
    RAISE EXCEPTION 'Invalid referred driver email' USING ERRCODE = '22023';
  END IF;
  IF _phone IS NOT NULL AND length(_phone) > 40 THEN
    RAISE EXCEPTION 'Invalid referred driver phone' USING ERRCODE = '22023';
  END IF;
  IF _note IS NOT NULL THEN _note := left(_note, 1000); END IF;
  IF _name IS NOT NULL THEN _name := left(_name, 200); END IF;
  SELECT EXISTS (
    SELECT 1
    FROM public.opportunities o
    JOIN public.recruiter_profiles rp ON rp.id = o.recruiter_id
    WHERE o.id = _opportunity_id
      AND o.recruiter_id = _recruiter_id
      AND o.status = 'active'
      AND o.admin_review_status = 'approved'
      AND rp.verification_status = 'approved'
      AND rp.status <> 'suspended'
  ) INTO _opp_ok;
  IF NOT _opp_ok THEN
    RAISE EXCEPTION 'Opportunity not available for referrals' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.driver_referrals (
    opportunity_id, recruiter_id, referring_driver_id,
    referred_driver_name, referred_driver_email, referred_driver_phone, referred_driver_note,
    consent_confirmed
  ) VALUES (
    _opportunity_id, _recruiter_id, _uid,
    _name, _email, _phone, _note,
    true
  )
  RETURNING id INTO _id;
  RETURN _id;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'A referral with this contact already exists for this opportunity'
      USING ERRCODE = '23505';
END;
$$;
REVOKE ALL ON FUNCTION public.create_driver_referral_safe(uuid, uuid, text, text, text, text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_driver_referral_safe(uuid, uuid, text, text, text, text, boolean) TO authenticated;
