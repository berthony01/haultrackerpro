-- Platform dashboards controls audit fixes.
-- 1. Safety fleet records: write follows the safety status grant
--    (loads_update_status) or the workspace owner. A view-only grant
--    and a dispatch grant no longer write fleet records, and the
--    safety preset can finally maintain the records it is shown.
-- 2. Dispatch exception resolve is a dispatch action for every kind.
--    View or status staff can see the queue but cannot suppress an
--    exception in it.

CREATE OR REPLACE FUNCTION public.can_access_fleet(_recruiter_id uuid, _write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_recruiter_workspace_owner(_recruiter_id)
    OR (_write AND public.current_user_has_recruiter_permission(_recruiter_id, 'loads_update_status'::public.recruiter_workspace_permission))
    OR (NOT _write AND (
      public.current_user_has_recruiter_permission(_recruiter_id, 'loads_view'::public.recruiter_workspace_permission)
      OR public.current_user_has_recruiter_permission(_recruiter_id, 'loads_update_status'::public.recruiter_workspace_permission)
    ))
  );
$$;
REVOKE ALL ON FUNCTION public.can_access_fleet(uuid,boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.dispatch_resolve_exception(_recruiter_id uuid, _load_id uuid, _kind text, _note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF NOT public.locked_batch_b1_can_dispatch(_recruiter_id)
     OR _kind NOT IN ('declined','late','missing_pod','pay_mismatch','awaiting_accept')
     OR NOT EXISTS (SELECT 1 FROM public.loads l
                      JOIN public.carrier_driver_relationships r
                        ON r.id = l.carrier_driver_relationship_id
                     WHERE l.id = _load_id AND r.recruiter_id = _recruiter_id) THEN
    RAISE EXCEPTION 'dispatch_not_authorized' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.dispatch_exception_resolutions (load_id, recruiter_id, kind, note, resolved_by_user_id)
  VALUES (_load_id, _recruiter_id, _kind, NULLIF(left(btrim(COALESCE(_note,'')),500),''), _uid)
  ON CONFLICT (load_id, kind) DO UPDATE SET note = EXCLUDED.note,
    resolved_by_user_id = EXCLUDED.resolved_by_user_id, created_at = now();
  RETURN jsonb_build_object('load_id',_load_id,'kind',_kind,'resolved',true);
END;
$function$;
REVOKE ALL ON FUNCTION public.dispatch_resolve_exception(uuid,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_resolve_exception(uuid,uuid,text,text) TO authenticated;
