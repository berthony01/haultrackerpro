-- Admin queue for driver report card disputes. The moderate RPC already
-- exists (20261219040500); admins had no way to discover open disputes.
-- Idempotent: CREATE OR REPLACE plus guarded grants.
CREATE OR REPLACE FUNCTION public.admin_list_driver_report_disputes()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth','extensions' AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin(auth.uid()) THEN
    RAISE EXCEPTION 'driver_report_dispute_not_authorized' USING ERRCODE='42501';
  END IF;
  RETURN COALESCE((SELECT jsonb_agg(
      public.driver_report_rating_json(r) || jsonb_build_object(
        'driver_user_id', r.driver_user_id,
        'driver_name', COALESCE(NULLIF(btrim(p.display_name),''), 'Verified driver'))
      ORDER BY r.disputed_at ASC NULLS LAST)
    FROM (SELECT * FROM public.driver_report_ratings
          WHERE dispute_status IN ('open','company_responded')
          ORDER BY disputed_at ASC NULLS LAST LIMIT 100) r
    LEFT JOIN public.profiles p ON p.user_id = r.driver_user_id), '[]'::jsonb);
END $function$;
REVOKE ALL ON FUNCTION public.admin_list_driver_report_disputes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_list_driver_report_disputes() TO authenticated;
