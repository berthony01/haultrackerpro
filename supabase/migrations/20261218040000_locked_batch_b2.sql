-- Locked Batch B2 (Bert approved Dec 18, 2026). Additive, idempotent.
-- Assistant presets/expiry/pay-edit approval/digest, notification dedupe
-- producers, parking aggregate, admin scope, agency lifecycle.
-- No paid AI. No Stripe prices. No real Telegram sends.

ALTER TABLE public.driver_assistants
  ADD COLUMN IF NOT EXISTS preset text CHECK (preset IN ('paperwork','bookkeeper','full_office')),
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS bot_access boolean NOT NULL DEFAULT false;

-- Expiry enforced in the one permission helper every assistant policy uses.
CREATE OR REPLACE FUNCTION public.assistant_has_permission(_assistant uuid, _driver uuid, _perm text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.driver_assistants da
    WHERE da.assistant_user_id = _assistant
      AND da.driver_user_id = _driver
      AND da.status = 'active'
      AND (da.expires_at IS NULL OR da.expires_at > now())
      AND COALESCE((da.permissions ->> _perm)::boolean, false) = true
  );
$$;
REVOKE ALL ON FUNCTION public.assistant_has_permission(uuid,uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assistant_has_permission(uuid,uuid,text) TO authenticated, service_role;

-- Driver sets preset + expiry. Server owns the preset permission map.
CREATE OR REPLACE FUNCTION public.set_assistant_preset_expiry(_delegate_id uuid, _preset text, _expires_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_perms jsonb;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  v_perms := CASE _preset
    WHEN 'paperwork' THEN '{"view_loads":true,"manage_expenses":true,"manage_fuel":true,"view_reports":true}'::jsonb
    WHEN 'bookkeeper' THEN '{"view_loads":true,"manage_expenses":true,"manage_fuel":true,"view_reports":true,"export_reports":true,"settlements_view":true,"view_dashboard":true}'::jsonb
    WHEN 'full_office' THEN '{"view_loads":true,"manage_loads":true,"manage_expenses":true,"manage_fuel":true,"view_reports":true,"export_reports":true,"view_dashboard":true,"manage_settings_limited":true,"settlements_view":true,"settlements_manage":true}'::jsonb
    ELSE NULL END;
  IF v_perms IS NULL THEN RAISE EXCEPTION 'unknown preset'; END IF;
  UPDATE public.driver_assistants
     SET preset = _preset, expires_at = _expires_at, permissions = v_perms,
         bot_access = false, updated_at = now()
   WHERE id = _delegate_id AND driver_user_id = auth.uid()
     AND status IN ('pending','active');
  IF NOT FOUND THEN RAISE EXCEPTION 'assistant not found for this driver'; END IF;
  RETURN jsonb_build_object('preset', _preset, 'expires_at', _expires_at, 'bot_access', false);
END $$;
REVOKE ALL ON FUNCTION public.set_assistant_preset_expiry(uuid,text,timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_assistant_preset_expiry(uuid,text,timestamptz) TO authenticated;

-- Pay-affecting edits wait for driver approval.
CREATE TABLE IF NOT EXISTS public.assistant_pay_edit_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  delegate_id uuid NOT NULL REFERENCES public.driver_assistants(id) ON DELETE CASCADE,
  driver_user_id uuid NOT NULL,
  assistant_user_id uuid NOT NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  field text NOT NULL CHECK (field IN ('estimated_pay','actual_pay','rate_per_mile','pay_percentage','settlement_amount','accessorial_amount')),
  old_value text, new_value text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','declined','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
ALTER TABLE public.assistant_pay_edit_requests ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "pay_edit_driver_select" ON public.assistant_pay_edit_requests;
CREATE POLICY "pay_edit_driver_select" ON public.assistant_pay_edit_requests
  FOR SELECT TO authenticated USING (auth.uid() = driver_user_id OR auth.uid() = assistant_user_id);
GRANT SELECT ON public.assistant_pay_edit_requests TO authenticated;
GRANT ALL ON public.assistant_pay_edit_requests TO service_role;

CREATE OR REPLACE FUNCTION public.request_assistant_pay_edit(_driver uuid, _entity_type text, _entity_id uuid, _field text, _old text, _new text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_delegate uuid; v_id uuid;
BEGIN
  SELECT id INTO v_delegate FROM public.driver_assistants
   WHERE assistant_user_id = auth.uid() AND driver_user_id = _driver AND status = 'active'
     AND (expires_at IS NULL OR expires_at > now()) LIMIT 1;
  IF v_delegate IS NULL THEN RAISE EXCEPTION 'no active assistant access'; END IF;
  INSERT INTO public.assistant_pay_edit_requests(delegate_id, driver_user_id, assistant_user_id, entity_type, entity_id, field, old_value, new_value)
  VALUES (v_delegate, _driver, auth.uid(), _entity_type, _entity_id, _field, _old, _new) RETURNING id INTO v_id;
  INSERT INTO public.notifications(user_id, type, title, body, payload)
  VALUES (_driver, 'assistant_pay_edit_requested', 'Pay edit needs your OK',
          'Your assistant asked to change ' || _field || '. Review before it applies.',
          jsonb_build_object('request_id', v_id, 'field', _field));
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.request_assistant_pay_edit(uuid,text,uuid,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_assistant_pay_edit(uuid,text,uuid,text,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.decide_assistant_pay_edit(_request_id uuid, _approve boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_status text;
BEGIN
  UPDATE public.assistant_pay_edit_requests
     SET status = CASE WHEN _approve THEN 'approved' ELSE 'declined' END, decided_at = now()
   WHERE id = _request_id AND driver_user_id = auth.uid() AND status = 'pending'
  RETURNING status INTO v_status;
  IF v_status IS NULL THEN RAISE EXCEPTION 'request not found or already decided'; END IF;
  RETURN v_status;
END $$;
REVOKE ALL ON FUNCTION public.decide_assistant_pay_edit(uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_assistant_pay_edit(uuid,boolean) TO authenticated;

-- Activity digest for the driver (own assistants only).
CREATE OR REPLACE FUNCTION public.assistant_activity_digest(_days int DEFAULT 7)
RETURNS TABLE(action text, count bigint) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT a.action, count(*) FROM public.assistant_audit_log a
   WHERE a.driver_user_id = auth.uid()
     AND a.created_at >= now() - make_interval(days => LEAST(GREATEST(_days,1),90))
   GROUP BY a.action ORDER BY count(*) DESC;
$$;
REVOKE ALL ON FUNCTION public.assistant_activity_digest(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.assistant_activity_digest(int) TO authenticated;

-- Notification dedupe + producer helper (exactly once per key).
CREATE TABLE IF NOT EXISTS public.notification_dedupe (
  dedupe_key text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.notification_dedupe ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.notification_dedupe TO service_role;

CREATE OR REPLACE FUNCTION public.b2_notify(_user uuid, _type text, _title text, _body text, _payload jsonb, _dedupe text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _user IS NULL THEN RETURN false; END IF;
  INSERT INTO public.notification_dedupe(dedupe_key) VALUES (_dedupe)
  ON CONFLICT (dedupe_key) DO NOTHING;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO public.notifications(user_id, type, title, body, payload)
  VALUES (_user, _type, _title, _body, COALESCE(_payload,'{}'::jsonb));
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.b2_notify(uuid,text,text,text,jsonb,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.b2_notify(uuid,text,text,text,jsonb,text) TO service_role;

-- Saved-job expiry alert producer (driver saved it, listing expiring).
CREATE OR REPLACE FUNCTION public.b2_saved_opportunity_expiry_alerts()
RETURNS int LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r record; n int := 0;
BEGIN
  FOR r IN
    SELECT s.user_id, s.opportunity_id, o.expires_at
      FROM public.saved_opportunities s
      JOIN public.opportunities o ON o.id = s.opportunity_id
     WHERE o.expires_at IS NOT NULL
       AND o.expires_at > now() AND o.expires_at <= now() + interval '3 days'
  LOOP
    IF public.b2_notify(r.user_id, 'saved_opportunity_expiring', 'Saved job expiring soon',
        'A job you saved expires soon. Apply or let it go.',
        jsonb_build_object('opportunity_id', r.opportunity_id),
        'saved_expiring:' || r.user_id || ':' || r.opportunity_id || ':' || r.expires_at::date) THEN
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.b2_saved_opportunity_expiry_alerts() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.b2_saved_opportunity_expiry_alerts() TO service_role;

-- Parking aggregate only: counts and status, never notes/user/time.
CREATE OR REPLACE FUNCTION public.parking_aggregate_signal()
RETURNS TABLE(parking_id uuid, status text, reports bigint, confidence text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.parking_id,
         (array_agg(p.status ORDER BY p.created_at DESC))[1],
         count(*),
         CASE WHEN count(*) >= 3 THEN 'high' WHEN count(*) = 2 THEN 'medium' ELSE 'low' END
    FROM public.parking_reports p
   WHERE p.created_at >= now() - interval '24 hours'
   GROUP BY p.parking_id;
$$;
REVOKE ALL ON FUNCTION public.parking_aggregate_signal() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.parking_aggregate_signal() TO authenticated, service_role;

-- Private parking locations: owner only (fix USING(true) style exposure if present).
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns
              WHERE table_schema='public' AND table_name='parking_locations' AND column_name='created_by') THEN
    EXECUTE 'DROP POLICY IF EXISTS "parking_locations_private_owner" ON public.parking_locations';
    EXECUTE 'CREATE POLICY "parking_locations_private_owner" ON public.parking_locations
               FOR SELECT TO authenticated
               USING (type <> ''private'' OR created_by = auth.uid())';
  END IF;
END $$;

-- Admin scoped roles (support / moderator / super), server checked.
CREATE TABLE IF NOT EXISTS public.admin_scopes (
  user_id uuid PRIMARY KEY,
  scope text NOT NULL CHECK (scope IN ('support','moderator','super')),
  granted_by uuid, reason text, expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.admin_scopes ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.admin_scopes TO service_role;
CREATE OR REPLACE FUNCTION public.admin_has_scope(_scope text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_scopes s
    WHERE s.user_id = auth.uid() AND (s.expires_at IS NULL OR s.expires_at > now())
      AND (s.scope = 'super' OR s.scope = _scope));
$$;
REVOKE ALL ON FUNCTION public.admin_has_scope(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_has_scope(text) TO authenticated, service_role;

-- Agency lifecycle state (archive/transfer/leave/grace), owner controlled.
ALTER TABLE public.agency_profiles
  ADD COLUMN IF NOT EXISTS lifecycle_status text NOT NULL DEFAULT 'active'
    CHECK (lifecycle_status IN ('active','past_due_grace','archived','transferred','left')),
  ADD COLUMN IF NOT EXISTS lifecycle_changed_at timestamptz;

-- Opportunity alerts opt-in (saved/alerts consent), driver owned.
CREATE TABLE IF NOT EXISTS public.opportunity_alert_prefs (
  user_id uuid PRIMARY KEY,
  alerts_enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.opportunity_alert_prefs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "opp_alert_prefs_own" ON public.opportunity_alert_prefs;
CREATE POLICY "opp_alert_prefs_own" ON public.opportunity_alert_prefs
  FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.opportunity_alert_prefs TO authenticated;
GRANT ALL ON public.opportunity_alert_prefs TO service_role;
