-- PART C LIVE PREVIEW. DO NOT APPLY without Bert separate approval.
-- Live ref pngptztxwbtozwxrtbwo only. Preserves live 7-day trial.
-- Guards abort if live shape differs from readback.

-- Pre-apply guards: abort whole transaction if live shape drifted.
DO $$
DECLARE v_def text; v_policies int;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO v_def
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='start_my_plan_trial';
  IF v_def IS NULL THEN RAISE EXCEPTION 'guard: start_my_plan_trial missing'; END IF;
  IF (length(v_def)-length(replace(v_def,'7 days','')))/6 <> 9 THEN RAISE EXCEPTION 'guard: expected exactly 9 7-day intervals'; END IF;
  IF v_def LIKE '%14 days%' THEN RAISE EXCEPTION 'guard: live trial has 14-day interval, stop'; END IF;
  IF EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='recruiter_effective_tier_in') THEN RAISE EXCEPTION 'guard: wrapper already exists'; END IF;
  IF has_function_privilege('authenticated','public.effective_recruiter_tier(uuid)','EXECUTE') THEN RAISE EXCEPTION 'guard: effective_recruiter_tier executable by authenticated, unexpected'; END IF;
  IF v_def LIKE '%v_plan_key%' THEN RAISE EXCEPTION 'guard: fix already applied'; END IF;
  SELECT count(*) INTO v_policies FROM pg_policies
  WHERE schemaname='public'
    AND (qual LIKE '%effective_recruiter_tier(%' OR with_check LIKE '%effective_recruiter_tier(%')
    AND policyname IN ('c_contracts_insert_growth','c_referral_settings_insert_tier',
      'c_referral_settings_update_tier','c_referral_settings_delete_tier',
      'c_referral_owner_update_tier');
  IF v_policies <> 5 THEN RAISE EXCEPTION 'guard: expected 5 direct-tier policies, found %', v_policies; END IF;
  SELECT count(*) INTO v_policies FROM pg_policies WHERE schemaname='public'
    AND (coalesce(qual,'') LIKE '%effective_recruiter_tier(%' OR coalesce(with_check,'') LIKE '%effective_recruiter_tier(%');
  IF v_policies <> 5 THEN RAISE EXCEPTION 'guard: total direct-tier policies %, expected 5', v_policies; END IF;
END $$;

-- Gate 4 fix: start_my_plan_trial declared a local variable named "plan",
-- which collides with recruiter_billing_profiles.plan in the recruiter
-- paid-plan check and raises 42702 (ambiguous column) on every recruiter
-- trial start. Rename the variable and qualify columns. Business rules
-- are unchanged from 20261221030000.

CREATE OR REPLACE FUNCTION public.start_my_plan_trial(_family text)
RETURNS public.plan_trials
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  uid uuid := auth.uid();
  result public.plan_trials;
  v_plan_key text;
  rid uuid;
  aid uuid;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated'; END IF;
  IF _family NOT IN ('driver','recruiter','agency') THEN
    RAISE EXCEPTION 'invalid_trial_family';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || '|plan_trial', 0));
  IF _family = 'driver' THEN
    PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || '|driver_pro_grant', 0));
  END IF;

  PERFORM public.expire_my_plan_trials();
  PERFORM set_config('app.plan_trial', '1', true);

  IF EXISTS (
    SELECT 1 FROM public.plan_trials pt
    WHERE pt.user_id = uid AND pt.family = _family
  ) THEN RAISE EXCEPTION 'trial_already_used'; END IF;

  IF _family = 'driver' THEN
    IF EXISTS (
      SELECT 1 FROM public.driver_pro_grants g
      WHERE g.user_id = uid AND (
        (g.status = 'available' AND g.claim_deadline > now())
        OR g.status IN ('active','expired','converted')
      )
    ) THEN RAISE EXCEPTION 'driver_pro_grant_blocks_trial'; END IF;
  END IF;

  IF _family IN ('recruiter','agency') AND EXISTS (
    SELECT 1 FROM public.plan_trials pt
    WHERE pt.user_id = uid
      AND pt.family IN ('recruiter','agency')
      AND pt.family <> _family
      AND pt.status = 'active'
      AND pt.ends_at > now()
  ) THEN RAISE EXCEPTION 'business_trial_already_active'; END IF;

  IF _family = 'recruiter' AND EXISTS (
    SELECT 1
    FROM public.agency_profiles ap
    JOIN public.agency_entitlements ae ON ae.agency_id = ap.id
    WHERE ap.owner_user_id = uid
      AND ap.status = 'active'
      AND ae.plan_key IN ('agency_starter','agency_team','agency_growth','agency_scale')
      AND (ae.status IN ('active','past_due')
           OR (ae.status = 'trialing' AND ae.stripe_subscription_id IS NOT NULL))
  ) THEN RAISE EXCEPTION 'business_plan_already_active'; END IF;

  IF _family = 'agency' AND EXISTS (
    SELECT 1 FROM public.recruiter_billing_profiles rbp
    WHERE rbp.user_id = uid
      AND rbp.plan IN ('starter','growth','fleet')
      AND (rbp.status IN ('active','past_due')
           OR (rbp.status = 'trialing' AND rbp.stripe_subscription_id IS NOT NULL))
  ) THEN RAISE EXCEPTION 'business_plan_already_active'; END IF;

  v_plan_key := CASE _family
    WHEN 'driver' THEN 'pro_monthly'
    WHEN 'recruiter' THEN 'starter'
    ELSE 'agency_starter'
  END;

  IF _family = 'driver' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.user_capabilities uc
      WHERE uc.user_id = uid AND uc.capability = 'driver' AND uc.status = 'active'
    ) THEN RAISE EXCEPTION 'driver_workspace_required'; END IF;

    IF EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.user_id = uid
        AND s.status IN ('active','trialing','past_due')
        AND s.plan_key IN ('pro_monthly','pro_yearly')
    ) THEN RAISE EXCEPTION 'paid_plan_already_active'; END IF;

    INSERT INTO public.subscriptions (
      user_id, plan_key, status, trial_start, trial_end,
      current_period_start, current_period_end, stripe_subscription_id
    ) VALUES (
      uid, 'pro_monthly', 'trialing', now(), now() + interval '7 days',
      now(), now() + interval '7 days', NULL
    )
    ON CONFLICT (user_id) DO UPDATE SET
      plan_key = 'pro_monthly',
      status = 'trialing',
      trial_start = now(),
      trial_end = now() + interval '7 days',
      current_period_start = now(),
      current_period_end = now() + interval '7 days',
      stripe_subscription_id = NULL;

  ELSIF _family = 'recruiter' THEN
    SELECT rp.id INTO rid
    FROM public.recruiter_profiles rp
    WHERE rp.user_id = uid AND rp.status = 'active'
    LIMIT 1;
    IF rid IS NULL THEN RAISE EXCEPTION 'complete_recruiter_profile_first'; END IF;

    IF EXISTS (
      SELECT 1 FROM public.recruiter_billing_profiles rbp
      WHERE rbp.recruiter_id = rid
        AND rbp.status IN ('active','trialing','past_due')
        AND rbp.plan IN ('starter','growth','fleet')
    ) THEN RAISE EXCEPTION 'paid_plan_already_active'; END IF;

    INSERT INTO public.recruiter_billing_profiles (
      recruiter_id, user_id, plan, status,
      active_opportunity_limit, current_period_end, stripe_subscription_id
    ) VALUES (
      rid, uid, 'starter', 'trialing', 5, now() + interval '7 days', NULL
    )
    ON CONFLICT (recruiter_id) DO UPDATE SET
      plan = 'starter',
      status = 'trialing',
      active_opportunity_limit = 5,
      current_period_end = now() + interval '7 days',
      stripe_subscription_id = NULL;

  ELSE
    SELECT ap.id INTO aid
    FROM public.agency_profiles ap
    WHERE ap.owner_user_id = uid AND ap.status = 'active'
    LIMIT 1;
    IF aid IS NULL THEN RAISE EXCEPTION 'create_agency_first'; END IF;

    IF EXISTS (
      SELECT 1 FROM public.agency_entitlements ae
      WHERE ae.agency_id = aid
        AND ae.status IN ('active','trialing','past_due','manual_beta')
        AND ae.plan_key IN ('agency_starter','agency_team','agency_growth','agency_scale')
    ) THEN RAISE EXCEPTION 'paid_plan_already_active'; END IF;

    INSERT INTO public.agency_entitlements (
      agency_id, plan_key, status, source,
      active_client_limit, member_limit, service_package_limit,
      current_period_end, stripe_subscription_id
    ) VALUES (
      aid, 'agency_starter', 'trialing', 'manual',
      NULL, NULL, NULL, now() + interval '7 days', NULL
    )
    ON CONFLICT (agency_id) DO UPDATE SET
      plan_key = 'agency_starter',
      status = 'trialing',
      source = 'manual',
      active_client_limit = NULL,
      member_limit = NULL,
      service_package_limit = NULL,
      current_period_end = now() + interval '7 days',
      stripe_subscription_id = NULL;
  END IF;

  INSERT INTO public.plan_trials (user_id, family, plan_key, ends_at)
  VALUES (uid, _family, v_plan_key, now() + interval '7 days')
  RETURNING * INTO result;

  RETURN result;
END;
$$;

REVOKE ALL ON FUNCTION public.start_my_plan_trial(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_my_plan_trial(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.recruiter_effective_tier_in(
  _recruiter_id uuid,
  _tiers text[]
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT _recruiter_id IS NOT NULL
     AND _tiers IS NOT NULL
     AND coalesce(public.effective_recruiter_tier(_recruiter_id) = ANY (_tiers), false);
$$;

REVOKE ALL ON FUNCTION public.recruiter_effective_tier_in(uuid, text[])
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.recruiter_effective_tier_in(uuid, text[])
  TO authenticated, service_role;

DROP POLICY IF EXISTS "c_contracts_insert_growth" ON public.contracts;
CREATE POLICY "c_contracts_insert_growth" ON public.contracts
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.recruiter_effective_tier_in(recruiter_id, ARRAY['growth','fleet'])
  );

DROP POLICY IF EXISTS "c_referral_settings_insert_tier" ON public.recruiter_referral_settings;
CREATE POLICY "c_referral_settings_insert_tier" ON public.recruiter_referral_settings
  AS RESTRICTIVE FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.recruiter_effective_tier_in(recruiter_id, ARRAY['growth','fleet'])
    OR (
      referral_bonus_enabled = false
      AND bonus_amount IS NULL
      AND bonus_terms IS NULL
      AND payment_trigger IS NULL
      AND waiting_period_days IS NULL
    )
  );

DROP POLICY IF EXISTS "c_referral_settings_update_tier" ON public.recruiter_referral_settings;
CREATE POLICY "c_referral_settings_update_tier" ON public.recruiter_referral_settings
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_recruiter_owner(auth.uid(), recruiter_id)
    OR public.recruiter_effective_tier_in(recruiter_id, ARRAY['starter','growth','fleet'])
  )
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.recruiter_effective_tier_in(recruiter_id, ARRAY['growth','fleet'])
    OR referral_bonus_enabled = false
  );

DROP POLICY IF EXISTS "c_referral_settings_delete_tier" ON public.recruiter_referral_settings;
CREATE POLICY "c_referral_settings_delete_tier" ON public.recruiter_referral_settings
  AS RESTRICTIVE FOR DELETE TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.is_recruiter_owner(auth.uid(), recruiter_id)
    OR public.recruiter_effective_tier_in(recruiter_id, ARRAY['starter','growth','fleet'])
  );

DROP POLICY IF EXISTS "c_referral_owner_update_tier" ON public.driver_referrals;
CREATE POLICY "c_referral_owner_update_tier" ON public.driver_referrals
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR referring_driver_id = auth.uid()
    OR public.recruiter_effective_tier_in(recruiter_id, ARRAY['growth','fleet'])
    OR (
      public.is_recruiter_owner(auth.uid(), recruiter_id)
      AND (bonus_amount_snapshot IS NOT NULL OR bonus_terms_snapshot IS NOT NULL)
    )
  );

