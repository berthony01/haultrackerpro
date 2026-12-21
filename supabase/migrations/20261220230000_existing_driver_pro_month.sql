-- Existing-driver free Driver Pro month (Bert lock Dec 20, 2026).
--
-- Drivers who were on HaulTrackerPro before the domain move get one month
-- (30 days) of Driver Pro free, no card, then return to Free.
--
-- Decisions (see report existing-driver-pro-month-2026-12-20.md):
-- D1 Cutoff: auth.users.created_at strictly before 2026-12-20T21:09:00Z
--    (domain switch completed 2026-12-20 about 15:09 America/Chicago,
--    post-switch verification timestamp; 15:09 CST = 21:09 UTC).
-- D2 Cohort snapshot at migration time: pre-cutoff account AND active
--    driver capability at snapshot. Recruiter accounts with backfilled
--    active driver capability are included; pre-cutoff accounts that only
--    enable Driver tools later are not (no row is created for them).
-- D3 Claim-based, not auto-start, so inactive drivers do not burn the
--    month. Claim deadline 2027-03-20T21:09:00Z (90 days after cutoff).
--    Unclaimed after the deadline: grant lapses, never auto-starts.
-- D4 "One month" = exactly 30 days from the claim instant.
-- D5 Already Pro (paid, past_due, cancel-at-period-end, admin, manual
--    override incl. profiles.subscription_status='pro'): skipped, no
--    dormant grant row, existing rows untouched.
-- D6/D7/D8 No stacking in either direction, concurrent or sequential:
--    anyone with a driver plan_trials row ever is excluded from the
--    snapshot; claiming is blocked if a driver trial exists; starting
--    the 7-day driver trial is blocked while a grant is available,
--    active, expired, or converted. Only a lapsed (never claimed) grant
--    frees the 7-day trial again, so total free Pro never exceeds the
--    30-day grant for this cohort. Recruiter/agency trials unaffected.
-- D9 Subscribe during grant: paid wins immediately, grant is marked
--    converted and never resumes; grant expiry can never downgrade a
--    Stripe-backed or active subscription (guarded below).
-- D10 Test/owner exclusion: admin_users, active qa_fixture_roots
--    (root_kind='user'), test-pattern emails (berthonyxyz+htp-* or any
--    address containing "test"), display names starting with "test".
--
-- Entitlement shape: claim sets subscriptions to pro_monthly with the
-- same no-card shape the 7-day trial uses (status trialing, trial_start/
-- trial_end/current_period_* aligned, stripe_subscription_id must be
-- NULL), so driver_has_active_pro, the client resolver, and
-- check-subscription's no-card preservation all honor it with expiry.
-- profiles.subscription_status is never touched (no permanent mirror).
-- stripe_customer_id is preserved; a pre-existing stripe_subscription_id
-- blocks the claim instead of being cleared (billing state is never
-- destroyed by this grant).

CREATE TABLE IF NOT EXISTS public.driver_pro_grants (
  user_id uuid PRIMARY KEY,
  campaign text NOT NULL DEFAULT 'existing_driver_20261220',
  status text NOT NULL DEFAULT 'available'
    CHECK (status IN ('available','active','expired','converted','lapsed')),
  claim_deadline timestamptz NOT NULL,
  claimed_at timestamptz,
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.driver_pro_grants ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS driver_pro_grants_self_select ON public.driver_pro_grants;
CREATE POLICY driver_pro_grants_self_select ON public.driver_pro_grants
  FOR SELECT TO authenticated USING (auth.uid() = user_id);
REVOKE ALL ON public.driver_pro_grants FROM PUBLIC, anon;
GRANT SELECT ON public.driver_pro_grants TO authenticated;
GRANT ALL ON public.driver_pro_grants TO service_role;

-- Cohort snapshot. Idempotent: re-running inserts zero new rows and never
-- extends or resurrects an existing grant (ON CONFLICT DO NOTHING).
INSERT INTO public.driver_pro_grants (user_id, claim_deadline)
SELECT u.id, '2027-03-20T21:09:00Z'::timestamptz
FROM auth.users u
WHERE u.created_at < '2026-12-20T21:09:00Z'::timestamptz
  AND EXISTS (SELECT 1 FROM public.user_capabilities c
              WHERE c.user_id = u.id AND c.capability = 'driver' AND c.status = 'active')
  AND NOT EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM public.qa_fixture_roots q
                  WHERE q.root_kind = 'user' AND q.active AND q.root_id = u.id)
  AND u.email NOT ILIKE 'berthonyxyz+htp-%'
  AND u.email NOT ILIKE '%test%'
  AND NOT EXISTS (SELECT 1 FROM public.profiles p
                  WHERE p.user_id = u.id AND p.display_name ILIKE 'test%')
  AND NOT EXISTS (SELECT 1 FROM public.subscriptions s
                  WHERE s.user_id = u.id
                    AND s.plan_key IN ('pro_monthly','pro_yearly')
                    AND s.status IN ('active','trialing','past_due'))
  AND NOT EXISTS (SELECT 1 FROM public.profiles p
                  WHERE p.user_id = u.id AND p.subscription_status = 'pro')
  AND NOT EXISTS (SELECT 1 FROM public.plan_trials t
                  WHERE t.user_id = u.id AND t.family = 'driver')
ON CONFLICT (user_id) DO NOTHING;

-- Lazy state settling for the calling user (same pattern as plan trials).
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
    -- Paid took over during the grant: mark converted, touch nothing else.
    IF EXISTS (SELECT 1 FROM public.subscriptions s
               WHERE s.user_id = auth.uid() AND s.status = 'active'
                 AND s.stripe_subscription_id IS NOT NULL) THEN
      UPDATE public.driver_pro_grants SET status = 'converted', updated_at = now()
      WHERE user_id = auth.uid() AND status = 'active';
    ELSIF g.ends_at <= now() THEN
      UPDATE public.driver_pro_grants SET status = 'expired', updated_at = now()
      WHERE user_id = auth.uid() AND status = 'active';
      -- Downgrade ONLY the no-card grant row itself: still trialing, no
      -- Stripe subscription, trial end already past. A paying customer
      -- (active and/or Stripe-backed) can never be downgraded here.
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
  END IF;
END $$;
REVOKE ALL ON FUNCTION public.expire_my_driver_pro_grant() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_my_driver_pro_grant()
RETURNS SETOF public.driver_pro_grants
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  PERFORM public.expire_my_driver_pro_grant();
  RETURN QUERY SELECT * FROM public.driver_pro_grants WHERE user_id = auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.get_my_driver_pro_grant() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_driver_pro_grant() TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_my_driver_pro_grant()
RETURNS public.driver_pro_grants
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid := auth.uid(); g public.driver_pro_grants; result public.driver_pro_grants;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  -- Serialize double-taps / concurrent claims for this user.
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || '|driver_pro_grant', 0));
  -- Time-aware checks below (no expire call here: a raised error would
  -- roll back the settling update; get_my_driver_pro_grant settles).
  SELECT * INTO g FROM public.driver_pro_grants WHERE user_id = uid FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'grant_not_available'; END IF;
  IF g.status = 'active' THEN RAISE EXCEPTION 'grant_already_claimed'; END IF;
  IF g.status IN ('expired','converted') THEN RAISE EXCEPTION 'grant_already_used'; END IF;
  IF g.status = 'lapsed' OR now() > g.claim_deadline THEN
    RAISE EXCEPTION 'grant_claim_window_closed';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.user_capabilities
                 WHERE user_id = uid AND capability = 'driver' AND status = 'active') THEN
    RAISE EXCEPTION 'driver_workspace_required';
  END IF;
  IF EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = uid)
     OR EXISTS (SELECT 1 FROM public.qa_fixture_roots
                WHERE root_kind = 'user' AND active AND root_id = uid) THEN
    RAISE EXCEPTION 'grant_not_available';
  END IF;
  -- No stacking with the 7-day driver trial, in either order.
  IF EXISTS (SELECT 1 FROM public.plan_trials WHERE user_id = uid AND family = 'driver') THEN
    RAISE EXCEPTION 'driver_trial_already_used';
  END IF;
  IF EXISTS (SELECT 1 FROM public.subscriptions
             WHERE user_id = uid AND plan_key IN ('pro_monthly','pro_yearly')
               AND status IN ('active','trialing','past_due')) THEN
    RAISE EXCEPTION 'paid_plan_already_active';
  END IF;
  IF EXISTS (SELECT 1 FROM public.profiles
             WHERE user_id = uid AND subscription_status = 'pro') THEN
    RAISE EXCEPTION 'paid_plan_already_active';
  END IF;
  -- Never clear or orphan real Stripe linkage to make room for the grant.
  IF EXISTS (SELECT 1 FROM public.subscriptions
             WHERE user_id = uid AND stripe_subscription_id IS NOT NULL) THEN
    RAISE EXCEPTION 'grant_billing_review_needed';
  END IF;
  UPDATE public.driver_pro_grants
  SET status = 'active', claimed_at = now(), starts_at = now(),
      ends_at = now() + interval '30 days', updated_at = now()
  WHERE user_id = uid AND status = 'available'
  RETURNING * INTO result;
  IF result.user_id IS NULL THEN RAISE EXCEPTION 'grant_already_claimed'; END IF;
  INSERT INTO public.subscriptions
    (user_id, plan_key, status, trial_start, trial_end,
     current_period_start, current_period_end, cancel_at_period_end, updated_at)
  VALUES (uid, 'pro_monthly', 'trialing', result.starts_at, result.ends_at,
          result.starts_at, result.ends_at, false, now())
  ON CONFLICT (user_id) DO UPDATE
  SET plan_key = 'pro_monthly', status = 'trialing',
      trial_start = result.starts_at, trial_end = result.ends_at,
      current_period_start = result.starts_at,
      current_period_end = result.ends_at,
      cancel_at_period_end = false, updated_at = now();
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.claim_my_driver_pro_grant() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_my_driver_pro_grant() TO authenticated;

-- start_my_plan_trial: identical to 20261219010000 except the driver
-- branch first rejects when this grant blocks the 7-day trial (D8).
CREATE OR REPLACE FUNCTION public.start_my_plan_trial(_family text)
RETURNS public.plan_trials LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE uid uuid:=auth.uid(); result public.plan_trials; plan text; rid uuid; aid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF _family NOT IN ('driver','recruiter','agency') THEN RAISE EXCEPTION 'invalid_trial_family'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || '|plan_trial', 0));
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
