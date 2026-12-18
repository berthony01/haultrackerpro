-- Fix Batch 5 audit loop, 2026-12-18.
-- Safety pay server strip, dispatch gates, dispatch_mini_read brought into
-- repo migrations (was live-only), applicant history tier-oracle order,
-- admin table grant hardening. Function bodies below start from the live
-- definitions read 2026-12-18 so no live behavior is silently dropped.

CREATE OR REPLACE FUNCTION public.dispatch_ops_board(_recruiter_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE _today date := CURRENT_DATE; _result jsonb;
BEGIN
  IF NOT public.locked_batch_b1_can_view_dispatch(_recruiter_id) THEN
    RAISE EXCEPTION 'dispatch_not_authorized' USING ERRCODE='42501';
  END IF;
  WITH rels AS (
    SELECT r.id AS relationship_id, r.driver_user_id,
           COALESCE(NULLIF(btrim(p.display_name),''), 'Connected driver') AS display_name
      FROM public.carrier_driver_relationships r
      LEFT JOIN public.profiles p ON p.user_id = r.driver_user_id
     WHERE r.recruiter_id = _recruiter_id AND r.status = 'active'
  ), loads AS (
    SELECT l.* FROM public.loads l
      JOIN rels ON rels.relationship_id = l.carrier_driver_relationship_id
     WHERE l.created_at > now() - interval '90 days'
  ), board AS (
    SELECT rels.relationship_id, rels.display_name,
      CASE
        WHEN EXISTS (SELECT 1 FROM loads l WHERE l.carrier_driver_relationship_id = rels.relationship_id
                      AND l.status='pending' AND l.driver_response_status='declined') THEN 'attention'
        WHEN EXISTS (SELECT 1 FROM loads l WHERE l.carrier_driver_relationship_id = rels.relationship_id
                      AND l.status='en_route') THEN 'en_route'
        WHEN EXISTS (SELECT 1 FROM loads l WHERE l.carrier_driver_relationship_id = rels.relationship_id
                      AND l.status='pending') THEN 'assigned'
        WHEN EXISTS (SELECT 1 FROM loads l WHERE l.carrier_driver_relationship_id = rels.relationship_id
                      AND l.status='completed' AND (l.dropoff_date=_today OR l.load_date=_today)) THEN 'delivered'
        ELSE 'available' END AS board_status,
      (SELECT count(*) FROM loads l WHERE l.carrier_driver_relationship_id = rels.relationship_id
        AND l.status IN ('pending','en_route')) AS active_loads
    FROM rels
  ), exceptions AS (
    SELECT l.id AS load_id, l.load_reference, l.carrier_driver_relationship_id,
           rels.display_name, e.kind, e.label
      FROM loads l JOIN rels ON rels.relationship_id = l.carrier_driver_relationship_id
      CROSS JOIN LATERAL (VALUES
        (CASE WHEN l.status='pending' AND l.driver_response_status='declined' THEN 'declined' END, 'Driver declined'),
        (CASE WHEN l.status='pending' AND l.driver_response_status='pending' THEN 'awaiting_accept' END, 'Awaiting driver accept'),
        (CASE WHEN l.status IN ('pending','en_route') AND l.dropoff_date IS NOT NULL AND l.dropoff_date < _today THEN 'late' END, 'Past scheduled delivery'),
        (CASE WHEN l.status='completed' AND l.pod_submitted_date IS NULL THEN 'missing_pod' END, 'Missing POD'),
        (CASE WHEN l.status='completed' AND l.actual_pay_received IS NOT NULL AND l.estimated_pay IS NOT NULL
               AND abs(l.actual_pay_received - l.estimated_pay) > 1 AND public.locked_batch_b1_can_dispatch(_recruiter_id) /* fix4_pay_mismatch_gate */ THEN 'pay_mismatch' END, 'Pay mismatch')
      ) AS e(kind, label)
     WHERE e.kind IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.dispatch_exception_resolutions x
                        WHERE x.load_id = l.id AND x.kind = e.kind)
  )
  SELECT jsonb_build_object(
    'board', COALESCE((SELECT jsonb_agg(to_jsonb(board) ORDER BY display_name) FROM board), '[]'::jsonb),
    'exceptions', COALESCE((SELECT jsonb_agg(to_jsonb(exceptions)) FROM exceptions), '[]'::jsonb),
    -- Fix Batch 5 safety pay lock: accessorial amounts, rate confirmation
    -- extracts/storage paths, and free-text handoffs are dispatch-only at
    -- the network level. View/status-only staff receive empty arrays.
    'pending_accessorials', CASE WHEN public.locked_batch_b1_can_dispatch(_recruiter_id)
      THEN COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at)
        FROM public.load_accessorials a WHERE a.recruiter_id = _recruiter_id AND a.status='captured'), '[]'::jsonb)
      ELSE '[]'::jsonb END,
    'ratecons', CASE WHEN public.locked_batch_b1_can_dispatch(_recruiter_id)
      THEN COALESCE((SELECT jsonb_agg(to_jsonb(rc) ORDER BY rc.created_at DESC)
        FROM (SELECT * FROM public.load_ratecons WHERE recruiter_id = _recruiter_id
               ORDER BY created_at DESC LIMIT 25) rc), '[]'::jsonb)
      ELSE '[]'::jsonb END,
    'handoffs', CASE WHEN public.locked_batch_b1_can_dispatch(_recruiter_id)
      THEN COALESCE((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.created_at DESC)
        FROM (SELECT * FROM public.dispatch_shift_handoffs WHERE recruiter_id = _recruiter_id
               ORDER BY created_at DESC LIMIT 5) h), '[]'::jsonb)
      ELSE '[]'::jsonb END
  ) INTO _result;
  RETURN _result;
END;
$function$;
CREATE OR REPLACE FUNCTION public.dispatch_resolve_exception(_recruiter_id uuid, _load_id uuid, _kind text, _note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF NOT public.locked_batch_b1_can_view_dispatch(_recruiter_id)
     -- Fix Batch 5: resolving a pay mismatch is a dispatch action. Safety
     -- (view/status) staff cannot suppress an exception they cannot see.
     OR (_kind = 'pay_mismatch' AND NOT public.locked_batch_b1_can_dispatch(_recruiter_id))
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
CREATE OR REPLACE FUNCTION public.dispatch_add_handoff(_recruiter_id uuid, _note text, _open_items text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE _uid uuid := auth.uid(); _row public.dispatch_shift_handoffs%ROWTYPE;
BEGIN
  -- Fix Batch 5: handoffs are free text that may carry pay details, so
  -- reading (ops board) and writing them both require dispatch permission.
  IF NOT public.locked_batch_b1_can_dispatch(_recruiter_id)
     OR length(btrim(COALESCE(_note,''))) NOT BETWEEN 1 AND 4000 THEN
    RAISE EXCEPTION 'handoff_invalid' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.dispatch_shift_handoffs (recruiter_id, author_user_id, note, open_items)
  VALUES (_recruiter_id, _uid, btrim(_note), NULLIF(left(btrim(COALESCE(_open_items,'')),2000),''))
  RETURNING * INTO _row;
  RETURN to_jsonb(_row);
END;
$function$;
CREATE OR REPLACE FUNCTION public.dispatch_mini_read(_recruiter_id uuid, _relationship_id uuid DEFAULT NULL::uuid, _bucket text DEFAULT 'active'::text, _status text DEFAULT NULL::text, _offset integer DEFAULT 0, _limit integer DEFAULT 25, _as_of date DEFAULT CURRENT_DATE, _driver_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE _week_day text; _week date; _result jsonb;
BEGIN
 PERFORM public.dispatch_mini_assert_scope(_recruiter_id,_relationship_id,'loads_view');
 IF _bucket IS NULL OR _bucket NOT IN ('active','history') OR _offset IS NULL OR _offset<0 OR _driver_offset IS NULL OR _driver_offset<0 OR _limit IS NULL OR _limit NOT BETWEEN 1 AND 50 OR _as_of IS NULL OR (_status IS NOT NULL AND _status NOT IN ('pending','en_route','completed','cancelled')) THEN RAISE EXCEPTION 'dispatch_invalid_filter'; END IF;
 SELECT dispatch_week_start_day INTO _week_day FROM public.recruiter_profiles WHERE id=_recruiter_id;
 _week := _as_of - ((extract(dow FROM _as_of)::int - array_position(ARRAY['sunday','monday','tuesday','wednesday','thursday','friday','saturday'],_week_day)+1+7)%7);
 IF _week IS NULL THEN RAISE EXCEPTION 'dispatch_invalid_week_start_day'; END IF;
 WITH roster AS (
  SELECT r.id relationship_id,r.driver_user_id,coalesce(nullif(p.display_name,''),'Connected driver') display_name
  FROM public.carrier_driver_relationships r LEFT JOIN public.profiles p ON p.user_id=r.driver_user_id
  WHERE r.recruiter_id=_recruiter_id AND r.status='active'
   AND public.current_user_can_dispatch_load_action(_recruiter_id,r.id,r.driver_user_id,'loads_view')
 ), roster_page AS (SELECT * FROM roster ORDER BY display_name,relationship_id LIMIT 50 OFFSET _driver_offset),
 scoped AS (
  SELECT l.id,r.relationship_id,r.display_name,l.load_reference,l.pickup_location,l.dropoff_location,l.load_date,l.dropoff_date,l.status,l.loaded_miles,l.deadhead_miles,l.total_miles,
   -- Fix Batch 5: agreed pay is stripped server-side for view/status-only
   -- staff (safety preset). It never reaches their device.
   CASE WHEN public.locked_batch_b1_can_dispatch(_recruiter_id) THEN l.estimated_pay ELSE NULL END AS estimated_pay,
   (SELECT (e.metadata->>'actual_delivery_date')::date FROM public.load_events e WHERE e.load_id=l.id AND e.driver_user_id=l.user_id AND e.recruiter_id=_recruiter_id AND e.carrier_driver_relationship_id=r.relationship_id AND e.event_type='updated' AND e.source_channel='web' AND e.metadata->>'dispatch_mini_version'='1' AND e.metadata->>'action'='update_status' AND e.to_status='completed' AND e.metadata->>'actual_delivery_date' ~ '^\d{4}-\d{2}-\d{2}$' ORDER BY e.created_at DESC,e.id DESC LIMIT 1) actual_delivery_date,
   -- Same symmetric two-mile rule as the shared client mileage helper; do not repair rows.
   CASE WHEN coalesce(l.loaded_miles,0)+coalesce(l.deadhead_miles,0)>0 AND (coalesce(l.total_miles,0)<=0 OR abs(l.total_miles-(coalesce(l.loaded_miles,0)+coalesce(l.deadhead_miles,0)))>2) THEN coalesce(l.loaded_miles,0)+coalesce(l.deadhead_miles,0) ELSE coalesce(l.total_miles,coalesce(l.loaded_miles,0)+coalesce(l.deadhead_miles,0)) END miles
  FROM public.loads l JOIN roster r ON r.relationship_id=l.carrier_driver_relationship_id AND r.driver_user_id=l.user_id
  WHERE _relationship_id IS NULL OR r.relationship_id=_relationship_id
 ), filtered AS (
  SELECT * FROM scoped WHERE ((_bucket='active' AND status IN ('pending','en_route')) OR (_bucket='history' AND status IN ('completed','cancelled'))) AND (_status IS NULL OR status=_status)
 ), page AS (SELECT * FROM filtered ORDER BY load_date DESC,id DESC LIMIT _limit OFFSET _offset), summaries AS (
  SELECT r.relationship_id,r.display_name,
   count(s.id) FILTER(WHERE s.status='completed' AND s.actual_delivery_date=_as_of) daily_count,
   coalesce(sum(s.miles) FILTER(WHERE s.status='completed' AND s.actual_delivery_date=_as_of),0) daily_miles,
   count(s.id) FILTER(WHERE s.status='completed' AND s.actual_delivery_date BETWEEN _week AND _week+6) weekly_count,
   coalesce(sum(s.miles) FILTER(WHERE s.status='completed' AND s.actual_delivery_date BETWEEN _week AND _week+6),0) weekly_miles,
   count(s.id) FILTER(WHERE s.status='completed') completed_count,
   coalesce(sum(s.miles) FILTER(WHERE s.status='completed'),0) completed_miles,
   count(s.id) FILTER(WHERE s.status='completed' AND s.actual_delivery_date IS NULL) unconfirmed_count,
   coalesce(sum(s.miles) FILTER(WHERE s.status='completed' AND s.actual_delivery_date IS NULL),0) unconfirmed_miles,
   count(s.id) FILTER(WHERE s.status IN ('pending','en_route')) active_count,
   coalesce(sum(s.miles) FILTER(WHERE s.status IN ('pending','en_route')),0) active_miles,
   count(s.id) FILTER(WHERE s.status='cancelled') cancelled_count,
   coalesce(sum(s.miles) FILTER(WHERE s.status='cancelled'),0) cancelled_miles
  FROM roster r LEFT JOIN scoped s ON s.relationship_id=r.relationship_id
  WHERE (_relationship_id IS NOT NULL AND r.relationship_id=_relationship_id) OR (_relationship_id IS NULL AND r.relationship_id IN (SELECT relationship_id FROM roster_page))
  GROUP BY r.relationship_id,r.display_name
 ) SELECT jsonb_build_object('loads',coalesce((SELECT jsonb_agg(to_jsonb(page)-'miles') FROM page),'[]'::jsonb),'total',(SELECT count(*) FROM filtered),'drivers',coalesce((SELECT jsonb_agg(to_jsonb(roster_page)-'driver_user_id') FROM roster_page),'[]'::jsonb),'driver_total',(SELECT count(*) FROM roster),'summaries',coalesce((SELECT jsonb_agg(to_jsonb(summaries)) FROM summaries),'[]'::jsonb),'week_start',_week) INTO _result;
 RETURN _result;
END $function$;

-- ============ Admin table grant hardening ============
-- admin_scopes and admin_pii_reveals have RLS with no policies and are
-- service-role only through admin-api. Default anon/authenticated grants
-- (including TRUNCATE) are revoked outright.
REVOKE ALL ON TABLE public.admin_scopes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.admin_pii_reveals FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.admin_scopes TO service_role;
GRANT ALL ON TABLE public.admin_pii_reveals TO service_role;
-- admin_users and admin_audit_log keep only the authenticated privileges
-- their RLS policies use. Anon gets nothing on any admin table.
REVOKE ALL ON TABLE public.admin_users FROM PUBLIC, anon;
REVOKE ALL ON TABLE public.admin_audit_log FROM PUBLIC, anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER, UPDATE ON TABLE public.admin_users FROM authenticated;
REVOKE TRUNCATE, REFERENCES, TRIGGER, UPDATE, DELETE ON TABLE public.admin_audit_log FROM authenticated;

-- ============ Applicant status history: authorization before tier ============
-- Checking tier first leaked paid status to unauthorized callers through
-- error text. Workspace authorization now comes first.
CREATE OR REPLACE FUNCTION public.c_applicant_status_history(_application_id uuid)
RETURNS TABLE(status text, changed_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE v_recruiter uuid;
BEGIN
  SELECT a.recruiter_id INTO v_recruiter
    FROM public.opportunity_applications a WHERE a.id = _application_id;
  IF v_recruiter IS NULL THEN RAISE EXCEPTION 'application not found' USING ERRCODE='42501'; END IF;
  IF NOT public.is_admin(auth.uid())
     AND NOT public.is_recruiter_owner(auth.uid(), v_recruiter)
     AND NOT public.current_user_has_recruiter_permission(
           v_recruiter, 'applications_view'::public.recruiter_workspace_permission) THEN
    RAISE EXCEPTION 'not authorized for this workspace' USING ERRCODE='42501';
  END IF;
  IF NOT public.is_admin(auth.uid())
     AND public.effective_recruiter_tier(v_recruiter) NOT IN ('starter','growth','fleet') THEN
    RAISE EXCEPTION 'Applicant status history is included with paid recruiter plans.'
      USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT h.status, h.changed_at
      FROM public.opportunity_application_status_history h
     WHERE h.application_id = _application_id
     ORDER BY h.changed_at ASC;
END $$;
REVOKE ALL ON FUNCTION public.c_applicant_status_history(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.c_applicant_status_history(uuid) TO authenticated;
