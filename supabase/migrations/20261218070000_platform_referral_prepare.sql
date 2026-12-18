-- Platform referral (Bert lock Dec 18, 2026). PREPARE ONLY.
-- All plan families. Credit toward next bill ONLY after referred account
-- pays, and issuing any Stripe credit needs Bert exact approval first.
-- This migration creates tracking and a credit_pending state. It creates
-- NO Stripe credit, coupon, price or balance change. Separate from the
-- hiring/driver referral program (driver_referrals).
CREATE TABLE IF NOT EXISTS public.platform_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id uuid NOT NULL,
  referred_email text NOT NULL,
  referred_user_id uuid,
  plan_family text NOT NULL CHECK (plan_family IN ('driver','recruiter','agency')),
  status text NOT NULL DEFAULT 'invited'
    CHECK (status IN ('invited','signed_up','paid','credit_pending','credit_applied','declined')),
  credit_amount_cents int CHECK (credit_amount_cents IS NULL OR credit_amount_cents >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  signed_up_at timestamptz,
  paid_at timestamptz,
  credit_applied_at timestamptz,
  UNIQUE (referrer_user_id, referred_email, plan_family)
);
ALTER TABLE public.platform_referrals ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.platform_referrals TO service_role;
DROP POLICY IF EXISTS "platform_referral_own_select" ON public.platform_referrals;
CREATE POLICY "platform_referral_own_select" ON public.platform_referrals
  FOR SELECT TO authenticated USING (auth.uid() = referrer_user_id);
GRANT SELECT ON public.platform_referrals TO authenticated;

CREATE OR REPLACE FUNCTION public.create_platform_referral(_email text, _plan_family text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid; v_email text := lower(btrim(COALESCE(_email,'')));
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated' USING ERRCODE='42501'; END IF;
  IF position('@' in v_email) = 0 OR length(v_email) > 255 THEN
    RAISE EXCEPTION 'valid email required' USING ERRCODE='22023';
  END IF;
  IF _plan_family NOT IN ('driver','recruiter','agency') THEN
    RAISE EXCEPTION 'unknown plan family' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.platform_referrals(referrer_user_id, referred_email, plan_family)
  VALUES (auth.uid(), v_email, _plan_family)
  ON CONFLICT (referrer_user_id, referred_email, plan_family) DO NOTHING
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN
    SELECT id INTO v_id FROM public.platform_referrals
     WHERE referrer_user_id = auth.uid() AND referred_email = v_email AND plan_family = _plan_family;
  END IF;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.create_platform_referral(text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_platform_referral(text,text) TO authenticated;

-- Service/admin only: mark referred paid -> credit_pending. Never applies
-- credit. Applying credit is a separate Bert-approved Stripe step.
CREATE OR REPLACE FUNCTION public.platform_referral_mark_paid(_referral_id uuid, _credit_amount_cents int)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status text;
BEGIN
  IF NOT public.is_admin(auth.uid()) AND auth.role() <> 'service_role' THEN
    RAISE EXCEPTION 'admin or service only' USING ERRCODE='42501';
  END IF;
  UPDATE public.platform_referrals
     SET status = 'credit_pending', paid_at = COALESCE(paid_at, now()),
         credit_amount_cents = _credit_amount_cents
   WHERE id = _referral_id AND status IN ('invited','signed_up','paid')
  RETURNING status INTO v_status;
  IF v_status IS NULL THEN RAISE EXCEPTION 'referral not found or already processed' USING ERRCODE='42501'; END IF;
  RETURN v_status;
END $$;
REVOKE ALL ON FUNCTION public.platform_referral_mark_paid(uuid,int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.platform_referral_mark_paid(uuid,int) TO service_role;
