-- 7-day no-card plan trials (Bert lock Dec 18 2026)
CREATE TABLE IF NOT EXISTS public.plan_trials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  family text NOT NULL CHECK (family IN ('driver','recruiter','agency')),
  plan_key text NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','expired','converted')),
  started_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, family)
);
ALTER TABLE public.plan_trials ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS plan_trials_self_select ON public.plan_trials;
CREATE POLICY plan_trials_self_select ON public.plan_trials FOR SELECT TO authenticated USING (auth.uid()=user_id);
REVOKE ALL ON public.plan_trials FROM PUBLIC, anon;
GRANT SELECT ON public.plan_trials TO authenticated;
GRANT ALL ON public.plan_trials TO service_role;

CREATE OR REPLACE FUNCTION public.expire_my_plan_trials()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t record;
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  PERFORM set_config('app.plan_trial','1',true);
  FOR t IN SELECT * FROM public.plan_trials WHERE user_id=auth.uid() AND status='active' AND ends_at<=now() LOOP
    UPDATE public.plan_trials SET status='expired' WHERE id=t.id;
    IF t.family='driver' THEN
      UPDATE public.subscriptions SET plan_key='free',status='free',cancel_at_period_end=false,current_period_end=NULL
      WHERE user_id=auth.uid() AND status='trialing' AND stripe_subscription_id IS NULL;
    ELSIF t.family='recruiter' THEN
      UPDATE public.recruiter_billing_profiles SET plan='none',status='inactive',active_opportunity_limit=1,current_period_end=NULL
      WHERE user_id=auth.uid() AND status='trialing' AND stripe_subscription_id IS NULL;
    ELSIF t.family='agency' THEN
      UPDATE public.agency_entitlements ae SET status='cancelled',current_period_end=NULL
      FROM public.agency_profiles ap
      WHERE ae.agency_id=ap.id AND ap.owner_user_id=auth.uid() AND ae.status='trialing' AND ae.stripe_subscription_id IS NULL;
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.get_my_plan_trials()
RETURNS SETOF public.plan_trials LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  PERFORM public.expire_my_plan_trials();
  RETURN QUERY SELECT * FROM public.plan_trials WHERE user_id=auth.uid() ORDER BY family;
END $$;

CREATE OR REPLACE FUNCTION public.start_my_plan_trial(_family text)
RETURNS public.plan_trials LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid:=auth.uid(); result public.plan_trials; plan text; rid uuid; aid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF _family NOT IN ('driver','recruiter','agency') THEN RAISE EXCEPTION 'invalid_trial_family'; END IF;
  PERFORM public.expire_my_plan_trials();
  PERFORM set_config('app.plan_trial','1',true);
  IF EXISTS(SELECT 1 FROM public.plan_trials WHERE user_id=uid AND family=_family) THEN RAISE EXCEPTION 'trial_already_used'; END IF;
  IF _family IN ('recruiter','agency') AND EXISTS(SELECT 1 FROM public.plan_trials WHERE user_id=uid AND family IN ('recruiter','agency') AND family<>_family AND status='active' AND ends_at>now()) THEN RAISE EXCEPTION 'business_trial_already_active'; END IF;
  plan := CASE _family WHEN 'driver' THEN 'pro_monthly' WHEN 'recruiter' THEN 'starter' ELSE 'agency_starter' END;
  IF _family='driver' THEN
    IF NOT EXISTS(SELECT 1 FROM public.user_capabilities WHERE user_id=uid AND capability='driver' AND status='active') THEN RAISE EXCEPTION 'driver_workspace_required'; END IF;
    IF EXISTS(SELECT 1 FROM public.subscriptions WHERE user_id=uid AND status IN ('active','trialing','past_due') AND plan_key IN ('pro_monthly','pro_yearly')) THEN RAISE EXCEPTION 'paid_plan_already_active'; END IF;
    INSERT INTO public.subscriptions(user_id,plan_key,status,trial_start,trial_end,current_period_start,current_period_end)
    VALUES(uid,'pro_monthly','trialing',now(),now()+interval '7 days',now(),now()+interval '7 days')
    ON CONFLICT(user_id) DO UPDATE SET plan_key='pro_monthly',status='trialing',trial_start=now(),trial_end=now()+interval '7 days',current_period_start=now(),current_period_end=now()+interval '7 days';
  ELSIF _family='recruiter' THEN
    SELECT id INTO rid FROM public.recruiter_profiles WHERE user_id=uid AND status='active' LIMIT 1;
    IF rid IS NULL THEN RAISE EXCEPTION 'complete_recruiter_profile_first'; END IF;
    IF EXISTS(SELECT 1 FROM public.recruiter_billing_profiles WHERE recruiter_id=rid AND status IN ('active','trialing','past_due') AND plan IN ('starter','growth','fleet')) THEN RAISE EXCEPTION 'paid_plan_already_active'; END IF;
    INSERT INTO public.recruiter_billing_profiles(recruiter_id,user_id,plan,status,active_opportunity_limit,current_period_end)
    VALUES(rid,uid,'starter','trialing',5,now()+interval '7 days')
    ON CONFLICT(recruiter_id) DO UPDATE SET plan='starter',status='trialing',active_opportunity_limit=5,current_period_end=now()+interval '7 days';
  ELSE
    SELECT id INTO aid FROM public.agency_profiles WHERE owner_user_id=uid AND status='active' LIMIT 1;
    IF aid IS NULL THEN RAISE EXCEPTION 'create_agency_first'; END IF;
    IF EXISTS(SELECT 1 FROM public.agency_entitlements WHERE agency_id=aid AND status IN ('active','trialing','past_due','manual_beta') AND plan_key IN ('agency_starter','agency_team','agency_growth')) THEN RAISE EXCEPTION 'paid_plan_already_active'; END IF;
    INSERT INTO public.agency_entitlements(agency_id,plan_key,status,source,active_client_limit,member_limit,service_package_limit,current_period_end)
    VALUES(aid,'agency_starter','trialing','manual',5,2,3,now()+interval '7 days')
    ON CONFLICT(agency_id) DO UPDATE SET plan_key='agency_starter',status='trialing',source='manual',active_client_limit=5,member_limit=2,service_package_limit=3,current_period_end=now()+interval '7 days';
  END IF;
  INSERT INTO public.plan_trials(user_id,family,plan_key,ends_at) VALUES(uid,_family,plan,now()+interval '7 days') RETURNING * INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.expire_my_plan_trials() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_my_plan_trials() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.start_my_plan_trial(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_plan_trials() TO authenticated;
GRANT EXECUTE ON FUNCTION public.start_my_plan_trial(text) TO authenticated;

-- Central expiry-aware entitlement checks (preserve QA branches by only
-- widening driver trialing with a future trial_end; recruiter/agency
-- trialing rows must have a future current_period_end unless Stripe-backed).
CREATE OR REPLACE FUNCTION public.driver_has_active_pro(_driver uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _qa_persona text;
BEGIN
  IF _driver IS NOT NULL AND _driver=auth.uid() THEN
    SELECT q.persona INTO _qa_persona FROM public._owner_qa_persona_for(auth.uid()) q WHERE q.domain='driver';
    IF _qa_persona IS NOT NULL THEN RETURN _qa_persona IN ('pro_monthly','pro_yearly'); END IF;
  END IF;
  IF _driver IS NOT NULL AND auth.uid() IS NOT NULL AND _driver<>auth.uid() AND public.is_qa_fixture_root('user',_driver,auth.uid()) THEN
    SELECT q.persona INTO _qa_persona FROM public._owner_qa_persona_for(auth.uid()) q WHERE q.domain='driver';
    IF _qa_persona IS NOT NULL THEN RETURN _qa_persona IN ('pro_monthly','pro_yearly'); END IF;
  END IF;
  RETURN _driver IS NOT NULL AND (public.is_admin(_driver) OR EXISTS(
    SELECT 1 FROM public.subscriptions s WHERE s.user_id=_driver AND s.plan_key IN ('pro_monthly','pro_yearly')
    AND (s.status='active' OR (s.status='trialing' AND s.trial_end>now()))));
END $$;

CREATE OR REPLACE FUNCTION public.recruiter_billing_field_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF current_setting('app.plan_trial', true)='1'
     OR current_setting('request.jwt.claim.role', true)='service_role'
     OR auth.role()='service_role' OR public.is_admin(auth.uid()) THEN RETURN NEW; END IF;
  IF TG_OP='INSERT' THEN
    NEW.stripe_customer_id:=NULL; NEW.stripe_subscription_id:=NULL; NEW.plan:='none'; NEW.status:='inactive'; NEW.active_opportunity_limit:=0; NEW.current_period_end:=NULL; RETURN NEW;
  END IF;
  NEW.stripe_customer_id:=OLD.stripe_customer_id; NEW.stripe_subscription_id:=OLD.stripe_subscription_id; NEW.plan:=OLD.plan; NEW.status:=OLD.status; NEW.active_opportunity_limit:=OLD.active_opportunity_limit; NEW.current_period_end:=OLD.current_period_end; NEW.recruiter_id:=OLD.recruiter_id; NEW.user_id:=OLD.user_id; RETURN NEW;
END $$;


-- Expiry-exact central resolvers: local (no Stripe subscription) trialing
-- rows grant access only before current_period_end.
DO $do$
DECLARE d text;
BEGIN
  SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='effective_recruiter_tier';
  d := replace(d, 'AND b.status IN (''active'', ''trialing'')', 'AND (b.status=''active'' OR (b.status=''trialing'' AND (b.stripe_subscription_id IS NOT NULL OR b.current_period_end>now())))');
  d := replace(d, 'AND ae.status IN (''active'', ''trialing'')', 'AND (ae.status=''active'' OR (ae.status=''trialing'' AND (ae.stripe_subscription_id IS NOT NULL OR ae.current_period_end>now())))');
  EXECUTE d;
  SELECT pg_get_functiondef(oid) INTO d FROM pg_proc WHERE pronamespace='public'::regnamespace AND proname='get_effective_agency_limits';
  d := replace(d, 'RETURN QUERY SELECT ent.plan_key, ent.status,', 'RETURN QUERY SELECT ent.plan_key, CASE WHEN ent.status=''trialing'' AND ent.stripe_subscription_id IS NULL AND ent.current_period_end<=now() THEN ''cancelled'' ELSE ent.status END,');
  EXECUTE d;
END $do$;
