-- Gating/start fix batch (Bert authorized Dec 18, 2026). Idempotent.
-- 1. assistant_has_permission: restore driver-Pro / agency-operational
--    checks dropped by 20261218040000, keeping its expiry check.
-- 2. invite_assistant + both accept RPCs: driver_has_active_pro so an
--    unexpired Driver Pro trial counts.
-- 3. has_paid_agency_access: expiry-exact trialing.
-- 4. start_my_plan_trial: advisory lock, opposing paid business plan
--    blocks the other business trial, clear stripe_subscription_id on
--    trial upsert so a stale Stripe id cannot make a local trial look
--    Stripe-backed.
-- 5. Assistant one-driver trigger: advisory lock per assistant.
-- Grandfathering preserved: manual_beta and existing multi-driver
-- assistants are untouched.

-- 1 ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.assistant_has_permission(_assistant uuid, _driver uuid, _perm text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.driver_assistants da
    WHERE da.assistant_user_id = _assistant
      AND da.driver_user_id    = _driver
      AND da.status            = 'active'
      AND (da.expires_at IS NULL OR da.expires_at > now())
      AND COALESCE((da.permissions ->> _perm)::boolean, false) = true
      AND (
        CASE
          WHEN da.agency_delegation_id IS NULL
            THEN public.driver_has_active_pro(da.driver_user_id)
          ELSE public._agency_delegation_operationally_active(
                 da.agency_delegation_id, da.assistant_user_id, da.driver_user_id)
        END
      )
  );
$$;
REVOKE ALL ON FUNCTION public.assistant_has_permission(uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assistant_has_permission(uuid,uuid,text) TO authenticated, service_role;

-- 2 ---------------------------------------------------------------------
-- Patch the Pro check in place from each live definition so every other
-- guard in those functions (allowlist, caps, audit, email match) is kept.
DO $do$
DECLARE
  fname text;
  d text;
  patched text;
BEGIN
  FOREACH fname IN ARRAY ARRAY['invite_assistant','accept_assistant_invite','accept_my_pending_assistant_invite'] LOOP
    SELECT pg_get_functiondef(p.oid) INTO d
      FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = fname
     LIMIT 1;
    IF d IS NULL THEN
      RAISE EXCEPTION '% not found; aborting gating fix migration', fname;
    END IF;
    IF d LIKE '%driver_has_active_pro%' THEN
      CONTINUE; -- already patched (idempotent re-run)
    END IF;
    patched := regexp_replace(
      d,
      'public\.is_admin\((_uid|_row\.driver_user_id)\)\s+OR EXISTS \(\s+SELECT 1 FROM public\.subscriptions s\s+WHERE s\.user_id = \1\s+AND s\.status = ''active''\s+AND s\.plan_key IN \(''pro_monthly'',''pro_yearly''\)\s+\)',
      'public.driver_has_active_pro(\1)',
      'g'
    );
    IF patched = d OR patched NOT LIKE '%driver_has_active_pro%' THEN
      RAISE EXCEPTION '% Pro-check pattern not found; aborting gating fix migration', fname;
    END IF;
    EXECUTE patched;
  END LOOP;
END $do$;

-- 3 ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_paid_agency_access(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT _uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.agency_profiles ap
    JOIN public.agency_entitlements ae ON ae.agency_id=ap.id
    WHERE ap.status = 'active'
      AND ae.plan_key IN ('agency_starter','agency_team','agency_growth')
      AND (
        ae.status IN ('active','manual_beta')
        OR (ae.status = 'trialing' AND ae.current_period_end > now())
      )
      AND (ap.owner_user_id=_uid OR EXISTS (
        SELECT 1 FROM public.agency_members m
        WHERE m.agency_id=ap.id AND m.member_user_id=_uid AND m.status='active'))
  );
$$;
REVOKE ALL ON FUNCTION public.has_paid_agency_access(uuid) FROM PUBLIC, anon, authenticated;

-- 5 (trigger before trial RPC; order is not significant) ----------------
CREATE OR REPLACE FUNCTION public.c_assistant_one_driver_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  -- Serialize concurrent activations for the same assistant so two
  -- simultaneous accepts cannot both pass the one-driver check.
  IF NEW.assistant_user_id IS NOT NULL AND NEW.status='active' AND NEW.agency_delegation_id IS NULL THEN
    PERFORM pg_advisory_xact_lock(
      hashtextextended(NEW.assistant_user_id::text || '|assistant_one_driver', 0));
  END IF;
  IF NEW.status='active' AND NEW.agency_delegation_id IS NULL AND NEW.assistant_user_id IS NOT NULL
     AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM 'active' OR OLD.assistant_user_id IS DISTINCT FROM NEW.assistant_user_id)
     AND EXISTS (SELECT 1 FROM public.driver_assistants da
       WHERE da.assistant_user_id=NEW.assistant_user_id AND da.status='active'
         AND da.agency_delegation_id IS NULL AND da.driver_user_id <> NEW.driver_user_id AND da.id <> NEW.id)
     AND NOT public.has_paid_agency_access(NEW.assistant_user_id)
     AND NOT public.is_admin(NEW.assistant_user_id) THEN
    RAISE EXCEPTION 'Direct assistants help one driver free. Multiple driver clients need a paid Agency Workspace.'
      USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_assistant_one_driver ON public.driver_assistants;
CREATE TRIGGER trg_c_assistant_one_driver BEFORE INSERT OR UPDATE OF status, assistant_user_id
  ON public.driver_assistants FOR EACH ROW EXECUTE FUNCTION public.c_assistant_one_driver_guard();
REVOKE ALL ON FUNCTION public.c_assistant_one_driver_guard() FROM PUBLIC, anon, authenticated;

-- 4 ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.start_my_plan_trial(_family text)
RETURNS public.plan_trials LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid:=auth.uid(); result public.plan_trials; plan text; rid uuid; aid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF _family NOT IN ('driver','recruiter','agency') THEN RAISE EXCEPTION 'invalid_trial_family'; END IF;
  -- One trial start at a time per user: concurrent taps cannot race the
  -- already-used / business-mutex checks below.
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || '|plan_trial', 0));
  PERFORM public.expire_my_plan_trials();
  PERFORM set_config('app.plan_trial','1',true);
  IF EXISTS(SELECT 1 FROM public.plan_trials WHERE user_id=uid AND family=_family) THEN RAISE EXCEPTION 'trial_already_used'; END IF;
  IF _family IN ('recruiter','agency') AND EXISTS(SELECT 1 FROM public.plan_trials WHERE user_id=uid AND family IN ('recruiter','agency') AND family<>_family AND status='active' AND ends_at>now()) THEN RAISE EXCEPTION 'business_trial_already_active'; END IF;
  -- Opposing paid business plan blocks the other business trial. Paid =
  -- active/past_due, or Stripe-backed trialing. manual_beta grandfathering
  -- is not paid and does not block.
  IF _family='recruiter' AND EXISTS(
    SELECT 1 FROM public.agency_profiles ap
    JOIN public.agency_entitlements ae ON ae.agency_id=ap.id
    WHERE ap.owner_user_id=uid AND ap.status='active'
      AND ae.plan_key IN ('agency_starter','agency_team','agency_growth')
      AND (ae.status IN ('active','past_due')
           OR (ae.status='trialing' AND ae.stripe_subscription_id IS NOT NULL))
  ) THEN RAISE EXCEPTION 'business_plan_already_active'; END IF;
  IF _family='agency' AND EXISTS(
    SELECT 1 FROM public.recruiter_billing_profiles rbp
    WHERE rbp.user_id=uid
      AND rbp.plan IN ('starter','growth','fleet')
      AND (rbp.status IN ('active','past_due')
           OR (rbp.status='trialing' AND rbp.stripe_subscription_id IS NOT NULL))
  ) THEN RAISE EXCEPTION 'business_plan_already_active'; END IF;
  plan := CASE _family WHEN 'driver' THEN 'pro_monthly' WHEN 'recruiter' THEN 'starter' ELSE 'agency_starter' END;
  IF _family='driver' THEN
    IF NOT EXISTS(SELECT 1 FROM public.user_capabilities WHERE user_id=uid AND capability='driver' AND status='active') THEN RAISE EXCEPTION 'driver_workspace_required'; END IF;
    IF EXISTS(SELECT 1 FROM public.subscriptions WHERE user_id=uid AND status IN ('active','trialing','past_due') AND plan_key IN ('pro_monthly','pro_yearly')) THEN RAISE EXCEPTION 'paid_plan_already_active'; END IF;
    INSERT INTO public.subscriptions(user_id,plan_key,status,trial_start,trial_end,current_period_start,current_period_end,stripe_subscription_id)
    VALUES(uid,'pro_monthly','trialing',now(),now()+interval '7 days',now(),now()+interval '7 days',NULL)
    ON CONFLICT(user_id) DO UPDATE SET plan_key='pro_monthly',status='trialing',trial_start=now(),trial_end=now()+interval '7 days',current_period_start=now(),current_period_end=now()+interval '7 days',stripe_subscription_id=NULL;
  ELSIF _family='recruiter' THEN
    SELECT id INTO rid FROM public.recruiter_profiles WHERE user_id=uid AND status='active' LIMIT 1;
    IF rid IS NULL THEN RAISE EXCEPTION 'complete_recruiter_profile_first'; END IF;
    IF EXISTS(SELECT 1 FROM public.recruiter_billing_profiles WHERE recruiter_id=rid AND status IN ('active','trialing','past_due') AND plan IN ('starter','growth','fleet')) THEN RAISE EXCEPTION 'paid_plan_already_active'; END IF;
    INSERT INTO public.recruiter_billing_profiles(recruiter_id,user_id,plan,status,active_opportunity_limit,current_period_end,stripe_subscription_id)
    VALUES(rid,uid,'starter','trialing',5,now()+interval '7 days',NULL)
    ON CONFLICT(recruiter_id) DO UPDATE SET plan='starter',status='trialing',active_opportunity_limit=5,current_period_end=now()+interval '7 days',stripe_subscription_id=NULL;
  ELSE
    SELECT id INTO aid FROM public.agency_profiles WHERE owner_user_id=uid AND status='active' LIMIT 1;
    IF aid IS NULL THEN RAISE EXCEPTION 'create_agency_first'; END IF;
    IF EXISTS(SELECT 1 FROM public.agency_entitlements WHERE agency_id=aid AND status IN ('active','trialing','past_due','manual_beta') AND plan_key IN ('agency_starter','agency_team','agency_growth')) THEN RAISE EXCEPTION 'paid_plan_already_active'; END IF;
    INSERT INTO public.agency_entitlements(agency_id,plan_key,status,source,active_client_limit,member_limit,service_package_limit,current_period_end,stripe_subscription_id)
    VALUES(aid,'agency_starter','trialing','manual',5,2,3,now()+interval '7 days',NULL)
    ON CONFLICT(agency_id) DO UPDATE SET plan_key='agency_starter',status='trialing',source='manual',active_client_limit=5,member_limit=2,service_package_limit=3,current_period_end=now()+interval '7 days',stripe_subscription_id=NULL;
  END IF;
  INSERT INTO public.plan_trials(user_id,family,plan_key,ends_at) VALUES(uid,_family,plan,now()+interval '7 days') RETURNING * INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.start_my_plan_trial(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_my_plan_trial(text) TO authenticated;
