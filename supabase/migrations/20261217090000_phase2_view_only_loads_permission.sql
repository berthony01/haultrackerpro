-- Phase 2 Batch 1: view-only loads assistant permission (view_loads).
--
-- NOT APPLIED LIVE. Applying this migration is a separate Bert approval.
-- Until it is applied, the client can offer "Loads — view only" but the
-- server allowlists below will strip the key, so view-only invites will
-- not grant load visibility. Existing manage_loads behavior is unchanged.
--
-- Changes:
--   1. clean_assistant_permissions: allow view_loads.
--   2. update_assistant_permissions: allow view_loads.
--   3. invite_assistant: allow view_loads, patched in place from the live
--      definition so token generation and every other behavior stay
--      byte-for-byte identical.
--   4. loads_assistant_select policy: view_loads grants SELECT only.
--      INSERT/UPDATE policies still require manage_loads, and there is
--      still no assistant DELETE policy.

BEGIN;

CREATE OR REPLACE FUNCTION public.clean_assistant_permissions(_p jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
DECLARE
  _allowed text[] := ARRAY['view_loads','manage_loads','manage_expenses','manage_fuel',
    'view_reports','export_reports','view_dashboard','manage_settings_limited',
    'settlements_view','settlements_manage','settlements_finalize'];
  _out jsonb := '{}'::jsonb; _k text;
BEGIN
  IF _p IS NULL THEN RETURN _out; END IF;
  FOREACH _k IN ARRAY _allowed LOOP
    IF COALESCE((_p ->> _k)::boolean, false) THEN
      _out := _out || jsonb_build_object(_k, true);
    END IF;
  END LOOP;
  RETURN _out;
END $$;

CREATE OR REPLACE FUNCTION public.update_assistant_permissions(_id uuid, _permissions jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _allowed_keys text[] := ARRAY[
    'view_loads','manage_loads','manage_expenses','manage_fuel',
    'view_reports','export_reports','view_dashboard',
    'manage_settings_limited',
    'settlements_view','settlements_manage','settlements_finalize'
  ];
  _clean jsonb := '{}'::jsonb;
  _k text;
  _row public.driver_assistants;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  FOREACH _k IN ARRAY _allowed_keys LOOP
    IF COALESCE((_permissions ->> _k)::boolean, false) THEN
      _clean := _clean || jsonb_build_object(_k, true);
    END IF;
  END LOOP;

  UPDATE public.driver_assistants
     SET permissions = _clean,
         updated_at  = now()
   WHERE id = _id AND driver_user_id = _uid
     AND status IN ('pending','active')
  RETURNING * INTO _row;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Assistant not found or not editable' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.assistant_audit_log
    (delegate_id, driver_user_id, assistant_user_id, action, entity_type, entity_id, metadata)
  VALUES
    (_row.id, _uid, COALESCE(_row.assistant_user_id, _uid),
     'permissions_updated', 'driver_assistants', _row.id,
     jsonb_build_object('permissions', _clean));
END;
$$;

-- Patch invite_assistant's allowlist in place from its live definition.
DO $$
DECLARE
  _def text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO _def
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'invite_assistant';

  IF _def IS NULL THEN
    RAISE EXCEPTION 'invite_assistant not found; aborting view_loads migration';
  END IF;

  IF position('view_loads' IN _def) = 0 THEN
    _def := replace(
      _def,
      '''manage_loads'',''manage_expenses''',
      '''view_loads'',''manage_loads'',''manage_expenses'''
    );
    IF position('view_loads' IN _def) = 0 THEN
      RAISE EXCEPTION 'invite_assistant allowlist pattern not found; aborting';
    END IF;
    EXECUTE _def;
  END IF;
END $$;

-- View-only assistants can read loads; writes still require manage_loads.
DROP POLICY IF EXISTS loads_assistant_select ON public.loads;
CREATE POLICY loads_assistant_select ON public.loads
  FOR SELECT
  USING (
    public.assistant_has_permission(auth.uid(), user_id, 'view_loads')
    OR public.assistant_has_permission(auth.uid(), user_id, 'manage_loads')
    OR public.assistant_has_permission(auth.uid(), user_id, 'view_reports')
    OR public.assistant_has_permission(auth.uid(), user_id, 'view_dashboard')
    OR public.assistant_has_permission(auth.uid(), user_id, 'export_reports')
  );

COMMIT;
