-- Referral bonus fixes (Bert locked Dec 18, 2026, from
-- referral-bonus-audit-2026-12-18.md). Additive, idempotent.
-- Snapshot terms, due date, stage order, referrer receipt proof,
-- owner tier closure, consent, no paid notice to referred driver.

ALTER TABLE public.driver_referrals
  ADD COLUMN IF NOT EXISTS bonus_amount_snapshot numeric,
  ADD COLUMN IF NOT EXISTS payment_trigger_snapshot text,
  ADD COLUMN IF NOT EXISTS waiting_period_days_snapshot int,
  ADD COLUMN IF NOT EXISTS bonus_terms_snapshot text,
  ADD COLUMN IF NOT EXISTS hired_at timestamptz,
  ADD COLUMN IF NOT EXISTS bonus_due_at timestamptz,
  ADD COLUMN IF NOT EXISTS paid_marked_at timestamptz,
  ADD COLUMN IF NOT EXISTS referrer_receipt_status text NOT NULL DEFAULT 'pending'
    CHECK (referrer_receipt_status IN ('pending','confirmed','not_paid')),
  ADD COLUMN IF NOT EXISTS referrer_receipt_at timestamptz,
  ADD COLUMN IF NOT EXISTS consent_confirmed boolean NOT NULL DEFAULT false;

-- 1. Snapshot terms at submit. Future setting changes never rewrite history.
CREATE OR REPLACE FUNCTION public.c_referral_snapshot_terms()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE s record;
BEGIN
  SELECT * INTO s FROM public.recruiter_referral_settings WHERE recruiter_id = NEW.recruiter_id;
  IF FOUND AND s.referral_bonus_enabled THEN
    NEW.bonus_amount_snapshot := COALESCE(NEW.bonus_amount_snapshot, s.bonus_amount);
    NEW.payment_trigger_snapshot := COALESCE(NEW.payment_trigger_snapshot, s.payment_trigger);
    NEW.waiting_period_days_snapshot := COALESCE(NEW.waiting_period_days_snapshot, s.waiting_period_days);
    NEW.bonus_terms_snapshot := COALESCE(NEW.bonus_terms_snapshot, s.bonus_terms);
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_referral_snapshot ON public.driver_referrals;
CREATE TRIGGER trg_c_referral_snapshot BEFORE INSERT ON public.driver_referrals
  FOR EACH ROW EXECUTE FUNCTION public.c_referral_snapshot_terms();
REVOKE ALL ON FUNCTION public.c_referral_snapshot_terms() FROM PUBLIC, anon, authenticated;

-- 2+3. Stage order forward-only, paid only after eligible, due date on hire.
CREATE OR REPLACE FUNCTION public.c_referral_stage_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_rank jsonb := '{"referral_sent":0,"driver_viewed":1,"driver_requested_info":1,
    "recruiter_contacted":2,"application_started":3,"interview_scheduled":4,
    "offer_sent":5,"contract_sent":6,"hired":7,"waiting_period_started":8,
    "waiting_period_completed":9,"eligible_for_bonus":10,"marked_paid_externally":11}'::jsonb;
  v_old int; v_new int;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  IF public.is_admin(auth.uid()) THEN
    -- admin repair path stays open
  ELSIF NEW.status = 'closed_not_hired' THEN
    IF COALESCE((v_rank ->> OLD.status)::int, 0) >= 7 THEN
      RAISE EXCEPTION 'A hired referral cannot be closed as not hired without admin help.'
        USING ERRCODE = '42501';
    END IF;
  ELSE
    v_old := COALESCE((v_rank ->> OLD.status)::int, 0);
    v_new := COALESCE((v_rank ->> NEW.status)::int, -1);
    IF v_new < v_old THEN
      RAISE EXCEPTION 'Referral stages move forward only.' USING ERRCODE = '42501';
    END IF;
    IF NEW.status = 'marked_paid_externally' AND OLD.status <> 'eligible_for_bonus' THEN
      RAISE EXCEPTION 'Mark eligible for bonus before marking paid.' USING ERRCODE = '42501';
    END IF;
  END IF;
  IF NEW.status = 'hired' AND NEW.hired_at IS NULL THEN
    NEW.hired_at := now();
    NEW.bonus_due_at := now() + make_interval(days => COALESCE(NEW.waiting_period_days_snapshot, 0));
  END IF;
  IF NEW.status = 'marked_paid_externally' AND NEW.paid_marked_at IS NULL THEN
    NEW.paid_marked_at := now();
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_referral_stage_guard ON public.driver_referrals;
CREATE TRIGGER trg_c_referral_stage_guard BEFORE UPDATE OF status ON public.driver_referrals
  FOR EACH ROW EXECUTE FUNCTION public.c_referral_stage_guard();
REVOKE ALL ON FUNCTION public.c_referral_stage_guard() FROM PUBLIC, anon, authenticated;

-- 2b. Auto-eligible sweep when due date passes. Notify referrer + recruiter.
CREATE OR REPLACE FUNCTION public.c_referral_bonus_due_sweep()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n int := 0; v_owner uuid;
BEGIN
  FOR r IN
    SELECT * FROM public.driver_referrals
     WHERE status IN ('hired','waiting_period_started','waiting_period_completed')
       AND bonus_due_at IS NOT NULL AND bonus_due_at <= now()
  LOOP
    UPDATE public.driver_referrals SET status = 'eligible_for_bonus' WHERE id = r.id;
    SELECT user_id INTO v_owner FROM public.recruiter_profiles WHERE id = r.recruiter_id;
    PERFORM public.b2_notify(r.referring_driver_id, 'referral_bonus_due',
      'Referral bonus due',
      'The waiting period ended. Your referral bonus is due under the locked terms.',
      jsonb_build_object('referral_id', r.id, 'bonus_due_at', r.bonus_due_at),
      'referral_bonus_due:' || r.id);
    IF v_owner IS NOT NULL THEN
      PERFORM public.b2_notify(v_owner, 'referral_bonus_due',
        'Referral bonus due',
        'A referral bonus reached its due date under the locked terms.',
        jsonb_build_object('referral_id', r.id),
        'referral_bonus_due_recruiter:' || r.id);
    END IF;
    n := n + 1;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.c_referral_bonus_due_sweep() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.c_referral_bonus_due_sweep() TO service_role;

-- 4. Referrer confirms receipt or flags not paid (admin notified).
CREATE OR REPLACE FUNCTION public.confirm_referral_receipt(_referral_id uuid, _received boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status text; a record;
BEGIN
  UPDATE public.driver_referrals
     SET referrer_receipt_status = CASE WHEN _received THEN 'confirmed' ELSE 'not_paid' END,
         referrer_receipt_at = now()
   WHERE id = _referral_id AND referring_driver_id = auth.uid()
     AND status = 'marked_paid_externally'
  RETURNING referrer_receipt_status INTO v_status;
  IF v_status IS NULL THEN
    RAISE EXCEPTION 'Referral not found or not marked paid yet.' USING ERRCODE='42501';
  END IF;
  IF NOT _received THEN
    FOR a IN SELECT user_id FROM public.admin_users LOOP
      PERFORM public.b2_notify(a.user_id, 'referral_not_paid_flag',
        'Referrer says bonus not paid',
        'A recruiter marked a referral bonus paid externally and the referrer says it was not received.',
        jsonb_build_object('referral_id', _referral_id),
        'referral_not_paid:' || _referral_id || ':' || a.user_id);
    END LOOP;
  END IF;
  RETURN v_status;
END $$;
REVOKE ALL ON FUNCTION public.confirm_referral_receipt(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_referral_receipt(uuid,boolean) TO authenticated;

-- 5. Owner tier closure: same story as staff. View Starter+, manage Growth+.
DROP POLICY IF EXISTS "c_referral_owner_update_tier" ON public.driver_referrals;
CREATE POLICY "c_referral_owner_update_tier" ON public.driver_referrals
  AS RESTRICTIVE FOR UPDATE TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR referring_driver_id = auth.uid()
    OR public.effective_recruiter_tier(recruiter_id) IN ('growth','fleet')
  );
DROP POLICY IF EXISTS "c_referral_settings_tier" ON public.recruiter_referral_settings;
CREATE POLICY "c_referral_settings_tier" ON public.recruiter_referral_settings
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR public.effective_recruiter_tier(recruiter_id) IN ('starter','growth','fleet')
  )
  WITH CHECK (
    public.is_admin(auth.uid())
    OR public.effective_recruiter_tier(recruiter_id) IN ('growth','fleet')
  );

-- 6. Referred driver no longer learns about bonus stages.
CREATE OR REPLACE FUNCTION public.notify_referral_status_update()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _label text; _type text; _title text; _body text; _payload jsonb;
BEGIN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  _label := initcap(replace(NEW.status, '_', ' '));
  _payload := jsonb_build_object('referral_id', NEW.id, 'opportunity_id', NEW.opportunity_id,
    'recruiter_id', NEW.recruiter_id, 'previous_status', OLD.status, 'new_status', NEW.status,
    'bonus_due_at', NEW.bonus_due_at);
  IF NEW.status = 'marked_paid_externally' THEN
    _type := 'referral_paid_externally_marked';
    _title := 'Referral marked paid externally';
    _body := 'The recruiter marked this referral as paid externally. Confirm receipt in My Referrals, or flag not paid yet. HaulTrackerPro does not process or verify payment.';
  ELSE
    _type := 'referral_status_updated';
    _title := 'Referral status updated';
    _body := 'Your referral status changed to ' || _label || '.';
  END IF;
  IF NEW.referring_driver_id IS NOT NULL THEN
    PERFORM public.create_notification(NEW.referring_driver_id, _type, _title, _body, _payload);
  END IF;
  IF NEW.referred_driver_user_id IS NOT NULL
     AND NEW.referred_driver_user_id <> NEW.referring_driver_id
     AND NEW.status NOT IN ('eligible_for_bonus','marked_paid_externally',
                            'waiting_period_started','waiting_period_completed') THEN
    PERFORM public.create_notification(NEW.referred_driver_user_id, _type, _title, _body, _payload);
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.notify_referral_status_update() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.my_referral_bonus_terms(_referral_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'bonus_amount_snapshot', bonus_amount_snapshot,
    'payment_trigger_snapshot', payment_trigger_snapshot,
    'waiting_period_days_snapshot', waiting_period_days_snapshot,
    'bonus_terms_snapshot', bonus_terms_snapshot,
    'hired_at', hired_at, 'bonus_due_at', bonus_due_at,
    'paid_marked_at', paid_marked_at,
    'referrer_receipt_status', referrer_receipt_status)
  FROM public.driver_referrals
  WHERE id = _referral_id AND referring_driver_id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.my_referral_bonus_terms(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_referral_bonus_terms(uuid) TO authenticated;
