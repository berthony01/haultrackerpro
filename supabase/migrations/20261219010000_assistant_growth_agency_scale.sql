-- Assistant growth + Agency Scale (Bert locked Dec 18, 2026). Idempotent.
-- Locked model: a direct assistant is free for up to 3 Pro/trial drivers;
-- the 4th driver client needs Agency Starter $29/mo (up to 10), then
-- Team $79 (11-25), Growth $149 (26-100), Scale $249 (101-250), and a
-- custom plan above 250 (manual). Existing assistants/agencies are
-- grandfathered: nothing existing is revoked or shrunk, only NEW distinct
-- driver activations past capacity are blocked.
-- Free direct assistance still requires the driver to have Driver Pro or an
-- active Pro trial (unchanged invite/accept checks); paid agency clients
-- may stay free (unchanged delegation path).

BEGIN;

-- 1. Plan-key CHECK constraints: add agency_scale -------------------------
DO $$
DECLARE conname text;
BEGIN
  FOR conname IN
    SELECT c.conname
      FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public'
       AND t.relname = 'agency_entitlements'
       AND c.contype = 'c'
       AND pg_get_constraintdef(c.oid) ILIKE '%plan_key%'
       AND pg_get_constraintdef(c.oid) NOT ILIKE '%agency_scale%'
  LOOP
    EXECUTE format('ALTER TABLE public.agency_entitlements DROP CONSTRAINT %I', conname);
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
      JOIN pg_class t ON t.oid = c.conrelid
      JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public' AND t.relname = 'agency_entitlements'
       AND c.conname = 'agency_entitlements_plan_key_check'
  ) THEN
    ALTER TABLE public.agency_entitlements
      ADD CONSTRAINT agency_entitlements_plan_key_check
      CHECK (plan_key IN ('agency_starter','agency_team','agency_growth','agency_scale'));
  END IF;

  -- Business checkout claim table (context/plan coherence).
  IF EXISTS (
    SELECT 1 FROM pg_class t JOIN pg_namespace n ON n.oid = t.relnamespace
     WHERE n.nspname = 'public' AND t.relname = 'business_checkout_claims'
  ) THEN
    FOR conname IN
      SELECT c.conname
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE n.nspname = 'public'
         AND t.relname = 'business_checkout_claims'
         AND c.contype = 'c'
         AND pg_get_constraintdef(c.oid) ILIKE '%agency_growth%'
         AND pg_get_constraintdef(c.oid) NOT ILIKE '%agency_scale%'
    LOOP
      EXECUTE format('ALTER TABLE public.business_checkout_claims DROP CONSTRAINT %I', conname);
    END LOOP;
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
       WHERE n.nspname = 'public' AND t.relname = 'business_checkout_claims'
         AND c.conname = 'business_checkout_claims_context_plan_chk'
    ) THEN
      ALTER TABLE public.business_checkout_claims
        ADD CONSTRAINT business_checkout_claims_context_plan_chk
        CHECK (
          (context = 'recruiter' AND plan_key IN ('starter','growth','fleet'))
          OR
          (context = 'agency' AND plan_key IN ('agency_starter','agency_team','agency_growth','agency_scale'))
        );
    END IF;
  END IF;
END $$;

-- 2. Plan defaults + label (must match src/lib/agencyPlans.ts) ------------
-- clients: starter 10, team 25, growth 100, scale 250
-- members: 2 / 5 / 15 / 25 ; packages: 3 / 25 / 100 / 250
CREATE OR REPLACE FUNCTION public._agency_plan_defaults(_plan_key text)
RETURNS TABLE(member_limit integer, active_client_limit integer, service_package_limit integer)
LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT
    CASE _plan_key WHEN 'agency_starter' THEN 2 WHEN 'agency_team' THEN 5 WHEN 'agency_growth' THEN 15 WHEN 'agency_scale' THEN 25 ELSE 2 END,
    CASE _plan_key WHEN 'agency_starter' THEN 10 WHEN 'agency_team' THEN 25 WHEN 'agency_growth' THEN 100 WHEN 'agency_scale' THEN 250 ELSE 10 END,
    CASE _plan_key WHEN 'agency_starter' THEN 3 WHEN 'agency_team' THEN 25 WHEN 'agency_growth' THEN 100 WHEN 'agency_scale' THEN 250 ELSE 3 END;
$$;
REVOKE ALL ON FUNCTION public._agency_plan_defaults(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._agency_plan_defaults(text) TO authenticated;

CREATE OR REPLACE FUNCTION public._agency_plan_label(_plan_key text)
RETURNS text LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE _plan_key
    WHEN 'agency_starter' THEN 'Agency Starter'
    WHEN 'agency_team'    THEN 'Agency Team'
    WHEN 'agency_growth'  THEN 'Agency Growth'
    WHEN 'agency_scale'   THEN 'Agency Scale'
    ELSE 'Agency' END;
$$;
REVOKE ALL ON FUNCTION public._agency_plan_label(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public._agency_plan_label(text) TO authenticated;

-- 3. Backfill stored Starter limits so existing rows get the new benefit --
-- Stored override 5 (old Starter client limit) on trialing/manual_beta rows
-- becomes NULL, so the plan default (10) applies. Active Stripe rows keep
-- their stored values (webhook writes NULL limits; nothing to fix there),
-- and any custom override other than the old default 5 is preserved.
UPDATE public.agency_entitlements
   SET active_client_limit = NULL
 WHERE plan_key = 'agency_starter'
   AND status IN ('trialing','manual_beta')
   AND active_client_limit = 5;
-- Stored trial member/package defaults likewise become NULL (plan default).
UPDATE public.agency_entitlements
   SET member_limit = NULL
 WHERE plan_key = 'agency_starter' AND status = 'trialing' AND member_limit = 2;
UPDATE public.agency_entitlements
   SET service_package_limit = NULL
 WHERE plan_key = 'agency_starter' AND status = 'trialing' AND service_package_limit = 3;

-- 4. Capacity resolver -----------------------------------------------------
-- How many distinct active driver clients this assistant may serve across
-- direct + agency-delegated rows. Floor of 3 free; otherwise the best
-- effective client limit among usable agencies they own or actively belong
-- to. Usable = active / manual_beta / past_due (grace, consistent with the
-- operational authority checks) or an unexpired trial. Effective limit is
-- the stored override, else the plan default; both NULL means unlimited.
CREATE OR REPLACE FUNCTION public.assistant_driver_capacity(_uid uuid)
RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN _uid IS NOT NULL AND public.is_admin(_uid) THEN 1000000
    ELSE GREATEST(3, COALESCE((
      SELECT max(COALESCE(COALESCE(ae.active_client_limit, d.active_client_limit), 1000000))
        FROM public.agency_profiles ap
        JOIN public.agency_entitlements ae ON ae.agency_id = ap.id
        CROSS JOIN LATERAL public._agency_plan_defaults(ae.plan_key) d
       WHERE ap.status = 'active'
         AND ae.plan_key IN ('agency_starter','agency_team','agency_growth','agency_scale')
         AND (
           ae.status IN ('active','manual_beta','past_due')
           OR (ae.status = 'trialing'
               AND (ae.stripe_subscription_id IS NOT NULL OR ae.current_period_end > now()))
         )
         AND (ap.owner_user_id = _uid OR EXISTS (
           SELECT 1 FROM public.agency_members m
            WHERE m.agency_id = ap.id AND m.member_user_id = _uid AND m.status = 'active'))
    ), 3))
  END;
$$;
REVOKE ALL ON FUNCTION public.assistant_driver_capacity(uuid) FROM PUBLIC, anon, authenticated;

-- 5. Capacity guard (same function/trigger names as the one-driver guard) --
-- Counts distinct active, non-expired drivers across direct AND delegated
-- rows. Blocks only a NEW distinct driver past capacity; existing rows
-- (grandfathered over-capacity assistants included) are untouched, and
-- re-activating a driver already counted for this assistant always passes.
CREATE OR REPLACE FUNCTION public.c_assistant_one_driver_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _capacity integer;
  _used integer;
  _next text;
BEGIN
  IF NEW.status <> 'active' OR NEW.assistant_user_id IS NULL
     OR (NEW.expires_at IS NOT NULL AND NEW.expires_at <= now()) THEN
    RETURN NEW;
  END IF;
  -- Serialize concurrent activations for the same assistant (same lock key
  -- as before) so two simultaneous accepts cannot both pass the count.
  PERFORM pg_advisory_xact_lock(
    hashtextextended(NEW.assistant_user_id::text || '|assistant_one_driver', 0));
  -- This row already counted (same assistant + driver, was active and
  -- unexpired): not a new distinct driver.
  IF TG_OP = 'UPDATE'
     AND OLD.status = 'active'
     AND OLD.assistant_user_id IS NOT DISTINCT FROM NEW.assistant_user_id
     AND OLD.driver_user_id IS NOT DISTINCT FROM NEW.driver_user_id
     AND (OLD.expires_at IS NULL OR OLD.expires_at > now()) THEN
    RETURN NEW;
  END IF;
  -- Driver already counted via another active row for this assistant.
  IF EXISTS (SELECT 1 FROM public.driver_assistants da
       WHERE da.assistant_user_id = NEW.assistant_user_id
         AND da.driver_user_id = NEW.driver_user_id
         AND da.status = 'active'
         AND (da.expires_at IS NULL OR da.expires_at > now())
         AND da.id <> NEW.id) THEN
    RETURN NEW;
  END IF;
  SELECT count(DISTINCT da.driver_user_id) INTO _used
    FROM public.driver_assistants da
   WHERE da.assistant_user_id = NEW.assistant_user_id
     AND da.status = 'active'
     AND (da.expires_at IS NULL OR da.expires_at > now())
     AND da.id <> NEW.id;
  _capacity := public.assistant_driver_capacity(NEW.assistant_user_id);
  IF _used >= _capacity THEN
    _next := CASE
      WHEN _capacity <= 3   THEN 'Agency Starter ($29/month, up to 10 driver clients)'
      WHEN _capacity <= 10  THEN 'Agency Team ($79/month, up to 25 driver clients)'
      WHEN _capacity <= 25  THEN 'Agency Growth ($149/month, up to 100 driver clients)'
      WHEN _capacity <= 100 THEN 'Agency Scale ($249/month, up to 250 driver clients)'
      ELSE 'a custom plan for more than 250 driver clients - contact us'
    END;
    RAISE EXCEPTION 'You already assist % driver clients, which is your current limit. Adding another driver needs %.', _used, _next
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_assistant_one_driver ON public.driver_assistants;
CREATE TRIGGER trg_c_assistant_one_driver
  BEFORE INSERT OR UPDATE OF status, assistant_user_id, driver_user_id, agency_delegation_id, expires_at
  ON public.driver_assistants FOR EACH ROW EXECUTE FUNCTION public.c_assistant_one_driver_guard();
REVOKE ALL ON FUNCTION public.c_assistant_one_driver_guard() FROM PUBLIC, anon, authenticated;

-- 6. has_paid_agency_access: Scale + past_due grace (matches resolver) ----
CREATE OR REPLACE FUNCTION public.has_paid_agency_access(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.agency_profiles ap
    JOIN public.agency_entitlements ae ON ae.agency_id = ap.id
    WHERE ap.status = 'active'
      AND ae.plan_key IN ('agency_starter','agency_team','agency_growth','agency_scale')
      AND (
        ae.status IN ('active','manual_beta','past_due')
        OR (ae.status = 'trialing' AND ae.current_period_end > now())
      )
      AND (ap.owner_user_id = _uid OR EXISTS (
        SELECT 1 FROM public.agency_members m
        WHERE m.agency_id = ap.id AND m.member_user_id = _uid AND m.status = 'active'))
  );
$$;
REVOKE ALL ON FUNCTION public.has_paid_agency_access(uuid) FROM PUBLIC, anon, authenticated;

-- 7. start_my_plan_trial: Scale in paid lists; agency trial limits NULL ---
-- (NULL = plan default, so trials automatically get Starter's 10 clients.)
-- Body otherwise identical to 20261218160000.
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

-- 8. agency_capacity: count approved delegations (distinct drivers), ------
-- aligned with assert_agency_limit('activate_client').
CREATE OR REPLACE FUNCTION public.agency_capacity(_agency_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'active_clients', (SELECT count(DISTINCT d.driver_user_id)
                         FROM public.agency_delegation_requests d
                        WHERE d.agency_id = _agency_id
                          AND d.status = 'approved'),
    'client_limit', (SELECT l.active_client_limit
                       FROM public.get_effective_agency_limits(_agency_id) l),
    'lifecycle_status', (SELECT lifecycle_status FROM public.agency_profiles WHERE id = _agency_id)
  );
$$;
REVOKE ALL ON FUNCTION public.agency_capacity(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.agency_capacity(uuid) TO anon, authenticated;

-- 9. Every other DB plan enumeration: add agency_scale in place -----------
-- Patches live definitions whose paid-plan list still ends at agency_growth
-- (settlement helpers, delegation operational check, checkout claim RPC,
-- QA persona lists, effective_recruiter_tier's IN list, ...). Only the
-- exact list literal is rewritten; everything else is preserved. Functions
-- redefined above already carry agency_scale and do not match.
DO $do$
DECLARE
  oids oid[];
  o oid;
  d text;
  patched text;
BEGIN
  SELECT array_agg(p.oid) INTO oids
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.prokind = 'f';
  FOREACH o IN ARRAY COALESCE(oids, ARRAY[]::oid[]) LOOP
    d := pg_get_functiondef(o);
    IF d LIKE '%''agency_starter'',''agency_team'',''agency_growth'')%'
       OR d LIKE '%''agency_starter'', ''agency_team'', ''agency_growth'')%' THEN
      patched := replace(d,
        '''agency_starter'',''agency_team'',''agency_growth'')',
        '''agency_starter'',''agency_team'',''agency_growth'',''agency_scale'')');
      patched := replace(patched,
        '''agency_starter'', ''agency_team'', ''agency_growth'')',
        '''agency_starter'', ''agency_team'', ''agency_growth'', ''agency_scale'')');
      IF patched <> d THEN
        EXECUTE patched;
      END IF;
    END IF;
  END LOOP;
END $do$;

-- 10. effective_recruiter_tier: Scale maps to fleet, ranked above Growth --
-- Patches the live body (preserving the Dec 18 expiry-exact trial patch).
DO $do$
DECLARE d text; patched text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO d
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'effective_recruiter_tier'
   LIMIT 1;
  IF d IS NULL THEN
    RAISE EXCEPTION 'effective_recruiter_tier not found; aborting assistant growth migration';
  END IF;
  IF d NOT LIKE '%agency_scale%' THEN
    patched := regexp_replace(d,
      '(WHEN ''agency_growth''\s+THEN ''fleet'')',
      E'\\1\n           WHEN ''agency_scale''  THEN ''fleet''');
    patched := regexp_replace(patched,
      '(WHEN ''agency_growth''\s+THEN 3)',
      E'\\1\n             WHEN ''agency_scale''   THEN 4');
    IF patched = d OR patched NOT LIKE '%agency_scale%' THEN
      RAISE EXCEPTION 'effective_recruiter_tier Scale patch pattern not found; aborting';
    END IF;
    EXECUTE patched;
  END IF;
END $do$;

-- 11. Race hardening (advisory locks, anchored in-place patches) -----------
-- driver_decide_delegation: lock the delegation row, then agency client
-- capacity + assistant capacity before assert_agency_limit / activation.
-- invite/accept: per-driver direct-assistant slot lock before the slot
-- count; token accept also locks the invite row FOR UPDATE.
DO $do$
DECLARE
  d text;
  patched text;
BEGIN
  -- driver_decide_delegation
  SELECT pg_get_functiondef(p.oid) INTO d
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'driver_decide_delegation' LIMIT 1;
  IF d IS NULL THEN RAISE EXCEPTION 'driver_decide_delegation not found; aborting'; END IF;
  IF d NOT LIKE '%agency_client_capacity%' THEN
    patched := replace(d,
      'SELECT * INTO _d FROM public.agency_delegation_requests WHERE id=_id;',
      'SELECT * INTO _d FROM public.agency_delegation_requests WHERE id=_id FOR UPDATE;');
    patched := replace(patched,
      'IF _d.status <> ''pending_driver_approval'' THEN RAISE EXCEPTION ''Already decided'' USING ERRCODE=''22023''; END IF;',
      'IF _d.status <> ''pending_driver_approval'' THEN RAISE EXCEPTION ''Already decided'' USING ERRCODE=''22023''; END IF;'
      || E'\n  PERFORM pg_advisory_xact_lock(hashtextextended(_d.agency_id::text || ''|agency_client_capacity'', 0));'
      || E'\n  PERFORM pg_advisory_xact_lock(hashtextextended(_d.member_user_id::text || ''|assistant_one_driver'', 0));');
    IF patched = d OR patched NOT LIKE '%agency_client_capacity%' OR patched NOT LIKE '%FOR UPDATE%' THEN
      RAISE EXCEPTION 'driver_decide_delegation lock patch pattern not found; aborting';
    END IF;
    EXECUTE patched;
  END IF;

  -- invite_assistant: driver slot lock before the slot count.
  SELECT pg_get_functiondef(p.oid) INTO d
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'invite_assistant' LIMIT 1;
  IF d IS NULL THEN RAISE EXCEPTION 'invite_assistant not found; aborting'; END IF;
  IF d NOT LIKE '%direct_assistant_slot%' THEN
    patched := replace(d,
      '-- Enforce direct-assistant slot limit',
      'PERFORM pg_advisory_xact_lock(hashtextextended(_uid::text || ''|direct_assistant_slot'', 0));'
      || E'\n  -- Enforce direct-assistant slot limit');
    IF patched = d OR patched NOT LIKE '%direct_assistant_slot%' THEN
      RAISE EXCEPTION 'invite_assistant lock patch pattern not found; aborting';
    END IF;
    EXECUTE patched;
  END IF;

  -- accept_assistant_invite (token): row FOR UPDATE + driver slot lock.
  SELECT pg_get_functiondef(p.oid) INTO d
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'accept_assistant_invite' LIMIT 1;
  IF d IS NULL THEN RAISE EXCEPTION 'accept_assistant_invite not found; aborting'; END IF;
  IF d NOT LIKE '%direct_assistant_slot%' THEN
    patched := replace(d,
      'WHERE invite_token_hash = _hash AND status = ''pending'''
      || E'\n   LIMIT 1;',
      'WHERE invite_token_hash = _hash AND status = ''pending'''
      || E'\n   LIMIT 1 FOR UPDATE;');
    patched := replace(patched,
      'IF _row.agency_delegation_id IS NULL THEN',
      'PERFORM pg_advisory_xact_lock(hashtextextended(_row.driver_user_id::text || ''|direct_assistant_slot'', 0));'
      || E'\n  IF _row.agency_delegation_id IS NULL THEN');
    IF patched = d OR patched NOT LIKE '%direct_assistant_slot%' OR patched NOT LIKE '%FOR UPDATE%' THEN
      RAISE EXCEPTION 'accept_assistant_invite lock patch pattern not found; aborting';
    END IF;
    EXECUTE patched;
  END IF;

  -- accept_my_pending_assistant_invite: row already FOR UPDATE; add slot lock.
  SELECT pg_get_functiondef(p.oid) INTO d
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'accept_my_pending_assistant_invite' LIMIT 1;
  IF d IS NULL THEN RAISE EXCEPTION 'accept_my_pending_assistant_invite not found; aborting'; END IF;
  IF d NOT LIKE '%direct_assistant_slot%' THEN
    patched := replace(d,
      'IF _row.agency_delegation_id IS NULL THEN',
      'PERFORM pg_advisory_xact_lock(hashtextextended(_row.driver_user_id::text || ''|direct_assistant_slot'', 0));'
      || E'\n  IF _row.agency_delegation_id IS NULL THEN');
    IF patched = d OR patched NOT LIKE '%direct_assistant_slot%' THEN
      RAISE EXCEPTION 'accept_my_pending_assistant_invite lock patch pattern not found; aborting';
    END IF;
    EXECUTE patched;
  END IF;
END $do$;

COMMIT;
