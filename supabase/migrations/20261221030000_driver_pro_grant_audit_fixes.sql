-- Existing-driver free Driver Pro month: strict-audit fix loop D-2/D-3/D-4
-- (Dec 20, 2026). No cohort snapshot in this migration: the snapshot ran
-- once in 20261220230000 and must never re-run (a re-run could grant
-- accounts that enabled Driver tools later or stopped being Pro).
--
-- D-2: subscribe then cancel inside the grant window left the grant
-- 'active' with no Pro behind it (displayed state lied, 7-day trial
-- stayed blocked). expire_my_driver_pro_grant now settles an active
-- grant to 'converted' whenever the subscription row is no longer the
-- no-card grant row (Pro plan, trialing, no Stripe subscription id,
-- trial_end = grant ends_at). Paid wins and never resumes (D9), whether
-- the paid row is still active, past due, or already cancelled to Free.
-- The untouched grant row still expires to Free at ends_at exactly as
-- before, and the downgrade guard is unchanged.
--
-- D-3: concurrent claim + 7-day driver trial could both pass their
-- cross-checks (different advisory locks), and expire_my_plan_trials
-- could then end the grant month at day 7. The driver trial start now
-- also takes the claim advisory lock before its checks, and the driver
-- branch of expire_my_plan_trials only downgrades a subscription whose
-- own trial_end has passed.
--
-- D-4: revoke the Supabase default full table privileges from
-- authenticated on driver_pro_grants, leaving SELECT only (RLS self
-- policy already blocked writes; this is defense in depth).

-- D-4 (revoke only; no snapshot, no data change).
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON public.driver_pro_grants FROM authenticated;
REVOKE ALL ON public.driver_pro_grants FROM PUBLIC, anon;
GRANT SELECT ON public.driver_pro_grants TO authenticated;
GRANT ALL ON public.driver_pro_grants TO service_role;

-- D-2: lazy state settling for the calling user.
CREATE OR REPLACE FUNCTION public.expire_my_driver_pro_grant()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE g public.driver_pro_grants;
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  SELECT * INTO g FROM public.driver_pro_grants WHERE user_id = auth.uid();
  IF NOT FOUND THEN RETURN; END IF;
  IF g.status = 'available' AND g.claim_deadline <= now() THEN
    UPDATE public.driver_pro_grants SET status = 'lapsed', updated_at = now()
    WHERE user_id = auth.uid() AND status = 'available';
  ELSIF g.status = 'active' THEN
    IF EXISTS (SELECT 1 FROM public.subscriptions s
               WHERE s.user_id = auth.uid()
                 AND s.plan_key IN ('pro_monthly','pro_yearly')
                 AND s.status = 'trialing'
                 AND s.stripe_subscription_id IS NULL
                 AND s.trial_end IS NOT NULL
                 AND g.ends_at IS NOT NULL
                 AND s.trial_end = g.ends_at) THEN
      -- Still the untouched no-card grant row: expire at ends_at only.
      IF g.ends_at <= now() THEN
        UPDATE public.driver_pro_grants SET status = 'expired', updated_at = now()
        WHERE user_id = auth.uid() AND status = 'active';
        -- Downgrade ONLY the no-card grant row itself (guard unchanged):
        -- still trialing, no Stripe subscription, trial end past. A
        -- paying customer can never be downgraded here.
        -- stripe_customer_id is preserved.
        UPDATE public.subscriptions
        SET plan_key = 'free', status = 'free', cancel_at_period_end = false,
            current_period_start = NULL, current_period_end = NULL,
            trial_start = NULL, trial_end = NULL, updated_at = now()
        WHERE user_id = auth.uid()
          AND status = 'trialing'
          AND stripe_subscription_id IS NULL
          AND trial_end IS NOT NULL AND trial_end <= now();
      END IF;
    ELSE
      -- The subscription row is no longer the grant row: paid took over
      -- (still active, past due, or already cancelled back to Free).
      -- Paid wins, the grant never resumes; settle to converted so no
      -- surface can claim a free month is active with no Pro behind it.
      -- Touch nothing else: the subscription row is never modified here.
      UPDATE public.driver_pro_grants SET status = 'converted', updated_at = now()
      WHERE user_id = auth.uid() AND status = 'active';
    END IF;
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.expire_my_driver_pro_grant() FROM PUBLIC, anon, authenticated;

-- D-3: trial expiry with the driver trial_end guard (recruiter/agency
-- branches unchanged from 20261218150000).
CREATE OR REPLACE FUNCTION public.expire_my_plan_trials()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE t record;
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  PERFORM set_config('app.plan_trial','1',true);
  FOR t IN SELECT * FROM public.plan_trials WHERE user_id=auth.uid() AND status='active' AND ends_at<=now() LOOP
    UPDATE public.plan_trials SET status='expired' WHERE id=t.id;
    IF t.family='driver' THEN
      -- D-3 audit fix: only end the subscription row when its own trial
      -- end has passed. A grant month row (trial_end = grant ends_at,
      -- weeks out) can never be cut short by a 7-day trial expiry.
      UPDATE public.subscriptions SET plan_key='free',status='free',cancel_at_period_end=false,current_period_end=NULL
      WHERE user_id=auth.uid() AND status='trialing' AND stripe_subscription_id IS NULL
        AND trial_end IS NOT NULL AND trial_end<=now();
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

REVOKE ALL ON FUNCTION public.expire_my_plan_trials() FROM PUBLIC, anon, authenticated;

-- D-3: start_my_plan_trial identical to 20261220230000 except the driver
-- branch takes the grant claim lock before its cross-checks.
CREATE OR REPLACE FUNCTION public.start_my_plan_trial(_family text)
RETURNS public.plan_trials LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid:=auth.uid(); result public.plan_trials; plan text; rid uuid; aid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF _family NOT IN ('driver','recruiter','agency') THEN RAISE EXCEPTION 'invalid_trial_family'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || '|plan_trial', 0));
  -- D-3 audit fix: a driver trial start and a grant claim for the same
  -- user serialize on the claim lock too, so the cross-checks below and
  -- in claim_my_driver_pro_grant can never both pass concurrently.
  -- Lock order is plan_trial then driver_pro_grant; the claim path takes
  -- only driver_pro_grant and never waits on plan_trial, so no deadlock.
  IF _family='driver' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || '|driver_pro_grant', 0));
  END IF;
  PERFORM public.expire_my_plan_trials();
  PERFORM set_config('app.plan_trial','1',true);
  IF EXISTS(SELECT 1 FROM public.plan_trials WHERE user_id=uid AND family=_family) THEN RAISE EXCEPTION 'trial_already_used'; END IF;
  IF _family='driver' THEN
    -- Time-aware: an available grant past its deadline counts as lapsed
    -- (trial freed); an active grant past its end counts as used.
    IF EXISTS(SELECT 1 FROM public.driver_pro_grants WHERE user_id=uid AND (
        (status='available' AND claim_deadline>now())
        OR status IN ('active','expired','converted'))) THEN
      RAISE EXCEPTION 'driver_pro_grant_blocks_trial';
    END IF;
  END IF;
  IF _family IN ('recruiter','agency') AND EXISTS(SELECT 1 FROM public.plan_trials WHERE user_id=uid AND family IN ('recruiter','agency') AND family<>_family AND status='active' AND ends_at>now()) THEN RAISE EXCEPTION 'business_trial_already_active'; END IF;
  IF _family='recruiter' AND EXISTS(
    SELECT 1 FROM public.agency_profiles ap
    JOIN public.agency_entitlements ae ON ae.agency_id=ap.id
    WHERE ap.owner_user_id=uid AND ap.status='active'
      AND ae.plan_key IN ('agency_starter','agency_team','agency_growth','agency_scale')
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
    IF EXISTS(SELECT 1 FROM public.agency_entitlements WHERE agency_id=aid AND status IN ('active','trialing','past_due','manual_beta') AND plan_key IN ('agency_starter','agency_team','agency_growth','agency_scale')) THEN RAISE EXCEPTION 'paid_plan_already_active'; END IF;
    INSERT INTO public.agency_entitlements(agency_id,plan_key,status,source,active_client_limit,member_limit,service_package_limit,current_period_end,stripe_subscription_id)
    VALUES(aid,'agency_starter','trialing','manual',NULL,NULL,NULL,now()+interval '7 days',NULL)
    ON CONFLICT(agency_id) DO UPDATE SET plan_key='agency_starter',status='trialing',source='manual',active_client_limit=NULL,member_limit=NULL,service_package_limit=NULL,current_period_end=now()+interval '7 days',stripe_subscription_id=NULL;
  END IF;
  INSERT INTO public.plan_trials(user_id,family,plan_key,ends_at) VALUES(uid,_family,plan,now()+interval '7 days') RETURNING * INTO result;
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.start_my_plan_trial(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_my_plan_trial(text) TO authenticated;
