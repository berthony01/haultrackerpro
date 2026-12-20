-- Accepted Dispatch/Safety seat vs unfinished personal recruiter setup,
-- 2026-12-20. The UI overlay fix (PR #236) opens the workspace, but loads
-- still failed server-side: dispatch_mini_assert_scope (live-only, body in
-- migration-candidates/20261108140123) denied ANY personal recruiter
-- capability status <> 'active', including unfinished 'setup'.
--
-- Audit of every dispatch read/ops/safety server gate:
--   * dispatch_mini_read/create/status -> dispatch_mini_assert_scope
--     (the only capability-status block; fixed here).
--   * dispatch_ops_board, dispatch_add_handoff, dispatch_resolve_exception,
--     dispatch_settlement_packet, dispatcher_facility_warnings ->
--     locked_batch_b1_can_view_dispatch / locked_batch_b1_can_dispatch ->
--     current_user_has_recruiter_permission (no capability check at all:
--     suspended/revoked staff passed; closed here for non-owners).
--   * capture/decide_load_accessorial, attach_load_ratecon ->
--     current_user_can_dispatch_load_action -> central helper (covered).
--   * Safety fleet records -> can_access_fleet -> central helper (covered).
--   * get_my_recruiter_permissions -> central helper (covered).
--   * telegram_granted_doors dispatcher/safety doors came from membership
--     alone (suspended/revoked still shown a door; closed here).
--   * Assistant access -> assistant_has_permission requires an ACTIVE
--     driver_assistants row; pending invites grant nothing. Untouched.
--
-- Rule after this migration: an accepted active staff seat works when the
-- person's own recruiter capability is absent, 'setup', or 'active'.
-- 'suspended'/'revoked' personal capability is never replaced by team
-- membership. A 'setup' capability grants no owner operations: the owner
-- branch of the central helper is unchanged, and assert_scope still denies
-- a setup-capability caller acting as workspace owner (status quo).

-- 1. Patch dispatch_mini_assert_scope in place from its live definition so
--    no other live behavior is dropped. Idempotent; aborts loudly if the
--    expected predicate is not found.
DO $do$
DECLARE
  d text;
  patched text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO d
    FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.proname = 'dispatch_mini_assert_scope'
   LIMIT 1;
  IF d IS NULL THEN
    RAISE EXCEPTION 'dispatch_mini_assert_scope not found; aborting dispatch setup staff migration';
  END IF;
  IF d LIKE '%status IN (''suspended'',''revoked'')%' THEN
    RETURN; -- already patched (idempotent re-run)
  END IF;
  patched := regexp_replace(
    d,
    'capability\s*=\s*''recruiter''\s+AND\s+status\s*<>\s*''active''',
    'capability=''recruiter'' AND (status IN (''suspended'',''revoked'') OR (status=''setup'' AND public.is_recruiter_workspace_owner(_recruiter_id)))',
    'g'
  );
  IF patched = d OR patched NOT LIKE '%status IN (''suspended'',''revoked'')%' THEN
    RAISE EXCEPTION 'dispatch_mini_assert_scope capability predicate not found; aborting dispatch setup staff migration';
  END IF;
  EXECUTE patched;
END $do$;

-- 2. Central staff authorization: non-owner staff with a suspended/revoked
--    personal recruiter capability fail closed everywhere the helper is
--    used (dispatch ops, safety fleet, accessorials, ratecons, and the
--    other staff surfaces). Setup/absent/active capability staff keep
--    exactly their granted seat permissions. Owner semantics unchanged.
CREATE OR REPLACE FUNCTION public.current_user_has_recruiter_permission(
  _recruiter_id uuid,
  _permission public.recruiter_workspace_permission
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT auth.uid() IS NOT NULL
     AND _recruiter_id IS NOT NULL
     AND _permission IS NOT NULL
     AND (
       -- Canonical workspace owner holds every permission implicitly.
       -- Unchanged: a staff seat never grants owner operations, and this
       -- migration grants the owner nothing new.
       public.is_recruiter_workspace_owner(_recruiter_id)
       OR (
         -- A suspended/revoked personal capability is not replaced by
         -- team membership. Unfinished 'setup' does not block an
         -- accepted seat.
         NOT EXISTS (
           SELECT 1
             FROM public.user_capabilities c
            WHERE c.user_id = auth.uid()
              AND c.capability = 'recruiter'
              AND c.status IN ('suspended', 'revoked')
         )
         -- Non-owner staff additionally require the workspace to be
         -- within its current team seat limit. Over limit => fail closed.
         AND public.recruiter_team_workspace_within_limit(_recruiter_id)
         AND EXISTS (
           -- Role is descriptive only: no role shortcut grants anything.
           SELECT 1
             FROM public.recruiter_members m
            WHERE m.recruiter_id = _recruiter_id
              AND m.member_user_id = auth.uid()
              AND m.status = 'active'
              AND jsonb_typeof(m.permissions) = 'object'
              AND (m.permissions -> (_permission::text)) = to_jsonb(true)
         )
       )
     );
$$;

-- 3. Telegram granted doors: dispatcher/safety staff doors require the
--    same capability rule (setup/absent/active ok, suspended/revoked no
--    door). Owner, driver, recruiter, assistant, and agency doors are
--    reproduced unchanged from 20261219020000.
CREATE OR REPLACE FUNCTION public.telegram_granted_doors(_telegram_user_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _uid uuid;
BEGIN
  SELECT user_id INTO _uid FROM public.telegram_user_links
   WHERE telegram_user_id = _telegram_user_id AND status = 'active';
  IF _uid IS NULL THEN RETURN jsonb_build_object('linked', false); END IF;
  RETURN jsonb_build_object('linked', true, 'user_id', _uid,
    'driver', EXISTS (SELECT 1 FROM public.user_capabilities
      WHERE user_id=_uid AND capability='driver' AND status='active'),
    'dispatcher', (EXISTS (SELECT 1 FROM public.recruiter_members m
      JOIN public.recruiter_profiles rp ON rp.id=m.recruiter_id AND rp.status='active'
      WHERE m.member_user_id=_uid AND m.status='active'
        AND COALESCE((m.permissions->>'loads_dispatch')::boolean,false))
      AND NOT EXISTS (SELECT 1 FROM public.user_capabilities c
        WHERE c.user_id=_uid AND c.capability='recruiter'
          AND c.status IN ('suspended','revoked')))
      OR EXISTS (SELECT 1 FROM public.recruiter_profiles
        WHERE owner_user_id=_uid AND status='active'),
    'recruiter', EXISTS (SELECT 1 FROM public.user_capabilities
        WHERE user_id=_uid AND capability='recruiter' AND status IN ('active','setup'))
      OR EXISTS (SELECT 1 FROM public.recruiter_profiles WHERE owner_user_id=_uid),
    'safety', EXISTS (SELECT 1 FROM public.recruiter_members m
      WHERE m.member_user_id=_uid AND m.status='active'
        AND COALESCE((m.permissions->>'loads_view')::boolean,false)
        AND COALESCE((m.permissions->>'loads_update_status')::boolean,false)
        AND NOT COALESCE((m.permissions->>'loads_dispatch')::boolean,false))
      AND NOT EXISTS (SELECT 1 FROM public.user_capabilities c
        WHERE c.user_id=_uid AND c.capability='recruiter'
          AND c.status IN ('suspended','revoked')),
    'assistant', EXISTS (SELECT 1 FROM public.driver_assistants
      WHERE assistant_user_id=_uid AND status='active'),
    'agency', EXISTS (SELECT 1 FROM public.agency_profiles WHERE owner_user_id=_uid)
      OR EXISTS (SELECT 1 FROM public.agency_members
        WHERE member_user_id=_uid AND status='active'));
END $function$;
REVOKE ALL ON FUNCTION public.telegram_granted_doors(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_granted_doors(bigint) TO service_role;
