-- HaulTrackerPro Locked Batch B1 (Bert approved Dec 18, 2026).
-- Dispatcher my-way + recruiter my-way. Additive and idempotent.
-- One load record center: every new table hangs off canonical loads /
-- applications. No paid AI. No real Telegram sends in this migration.
-- Honest trust: DOT/MC snapshot is server-copied from the recruiter profile
-- (clients cannot fake a verified badge); reviews only after a real hire.

-- ---------------------------------------------------------------------------
-- Driver accept / decline on dispatched loads
-- ---------------------------------------------------------------------------
ALTER TABLE public.loads ADD COLUMN IF NOT EXISTS driver_response_status text NULL
  CHECK (driver_response_status IN ('pending','accepted','declined'));
ALTER TABLE public.loads ADD COLUMN IF NOT EXISTS driver_responded_at timestamptz NULL;
ALTER TABLE public.loads ADD COLUMN IF NOT EXISTS driver_response_note text NULL;

CREATE OR REPLACE FUNCTION public.locked_batch_b1_load_response_default()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'pg_catalog','public','auth'
AS $function$
BEGIN
  IF NEW.carrier_driver_relationship_id IS NOT NULL AND NEW.status = 'pending'
     AND NEW.driver_response_status IS NULL THEN
    NEW.driver_response_status := 'pending';
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS locked_batch_b1_load_response_default ON public.loads;
CREATE TRIGGER locked_batch_b1_load_response_default
  BEFORE INSERT ON public.loads
  FOR EACH ROW EXECUTE FUNCTION public.locked_batch_b1_load_response_default();

CREATE OR REPLACE FUNCTION public.driver_respond_to_load(
  _load_id uuid, _accept boolean, _note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _uid uuid := auth.uid(); _load public.loads%ROWTYPE; _recruiter uuid;
BEGIN
  IF _uid IS NULL OR _load_id IS NULL OR _accept IS NULL THEN
    RAISE EXCEPTION 'load_response_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO _load FROM public.loads WHERE id = _load_id FOR UPDATE;
  IF NOT FOUND OR _load.user_id <> _uid OR _load.carrier_driver_relationship_id IS NULL THEN
    RAISE EXCEPTION 'load_response_not_authorized' USING ERRCODE='42501';
  END IF;
  IF _load.status <> 'pending' OR COALESCE(_load.driver_response_status,'pending') <> 'pending' THEN
    RAISE EXCEPTION 'load_response_already_decided' USING ERRCODE='P0001';
  END IF;
  UPDATE public.loads
     SET driver_response_status = CASE WHEN _accept THEN 'accepted' ELSE 'declined' END,
         driver_responded_at = now(),
         driver_response_note = NULLIF(left(btrim(COALESCE(_note,'')), 500), ''),
         updated_by_user_id = _uid
   WHERE id = _load_id RETURNING * INTO _load;
  SELECT r.recruiter_id INTO _recruiter FROM public.carrier_driver_relationships r
   WHERE r.id = _load.carrier_driver_relationship_id;
  INSERT INTO public.load_events (
    load_id, driver_user_id, recruiter_id, carrier_driver_relationship_id,
    actor_user_id, event_type, source_channel, from_status, to_status, metadata)
  VALUES (_load.id, _uid, _recruiter, _load.carrier_driver_relationship_id, _uid,
    CASE WHEN _accept THEN 'driver_accepted' ELSE 'driver_declined' END,
    'web', 'pending', _load.status,
    jsonb_build_object('producer','locked_batch_b1','note',_load.driver_response_note));
  RETURN jsonb_build_object('id',_load.id,'driver_response_status',_load.driver_response_status,
    'driver_responded_at',_load.driver_responded_at);
END;
$function$;

-- ---------------------------------------------------------------------------
-- Detention / accessorial capture (capture never auto-approves pay)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.load_accessorials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id uuid NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  carrier_driver_relationship_id uuid NULL,
  recruiter_id uuid NULL,
  driver_user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('detention','layover','wait','tarp','other')),
  minutes integer NULL CHECK (minutes IS NULL OR (minutes >= 0 AND minutes <= 10080)),
  amount numeric NOT NULL DEFAULT 0 CHECK (amount >= 0 AND amount <= 100000),
  status text NOT NULL DEFAULT 'captured'
    CHECK (status IN ('captured','approved','denied','included')),
  note text NULL,
  captured_by_user_id uuid NOT NULL,
  decided_by_user_id uuid NULL,
  decided_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS load_accessorials_load_idx ON public.load_accessorials (load_id, status);
CREATE INDEX IF NOT EXISTS load_accessorials_recruiter_idx ON public.load_accessorials (recruiter_id, status, created_at DESC);
REVOKE ALL ON public.load_accessorials FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.load_accessorials TO service_role;
ALTER TABLE public.load_accessorials ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.capture_load_accessorial(
  _recruiter_id uuid, _load_id uuid, _kind text,
  _minutes integer DEFAULT NULL, _amount numeric DEFAULT 0, _note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _uid uuid := auth.uid(); _load public.loads%ROWTYPE; _row public.load_accessorials%ROWTYPE;
BEGIN
  IF _uid IS NULL OR _load_id IS NULL OR _kind NOT IN ('detention','layover','wait','tarp','other')
     OR COALESCE(_amount,0) < 0 OR COALESCE(_amount,0) > 100000
     OR (_minutes IS NOT NULL AND (_minutes < 0 OR _minutes > 10080)) THEN
    RAISE EXCEPTION 'accessorial_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO _load FROM public.loads WHERE id = _load_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'accessorial_not_authorized' USING ERRCODE='42501'; END IF;
  -- Driver captures on own load; dispatcher captures with loads_dispatch.
  IF _load.user_id <> _uid AND NOT (
    _recruiter_id IS NOT NULL AND _load.carrier_driver_relationship_id IS NOT NULL
    AND public.current_user_can_dispatch_load_action(
      _recruiter_id, _load.carrier_driver_relationship_id, _load.user_id, 'loads_dispatch')
  ) THEN
    RAISE EXCEPTION 'accessorial_not_authorized' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.load_accessorials (
    load_id, carrier_driver_relationship_id, recruiter_id, driver_user_id,
    kind, minutes, amount, note, captured_by_user_id)
  VALUES (_load.id, _load.carrier_driver_relationship_id,
    COALESCE(_recruiter_id, (SELECT r.recruiter_id FROM public.carrier_driver_relationships r
                             WHERE r.id = _load.carrier_driver_relationship_id)),
    _load.user_id, _kind, _minutes, COALESCE(_amount,0),
    NULLIF(left(btrim(COALESCE(_note,'')),500),''), _uid)
  RETURNING * INTO _row;
  RETURN to_jsonb(_row);
END;
$function$;

CREATE OR REPLACE FUNCTION public.decide_load_accessorial(
  _recruiter_id uuid, _accessorial_id uuid, _approve boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _uid uuid := auth.uid(); _row public.load_accessorials%ROWTYPE;
BEGIN
  IF _uid IS NULL OR _recruiter_id IS NULL OR _accessorial_id IS NULL OR _approve IS NULL THEN
    RAISE EXCEPTION 'accessorial_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO _row FROM public.load_accessorials WHERE id = _accessorial_id FOR UPDATE;
  IF NOT FOUND OR _row.recruiter_id IS DISTINCT FROM _recruiter_id
     OR _row.carrier_driver_relationship_id IS NULL
     OR NOT public.current_user_can_dispatch_load_action(
          _recruiter_id, _row.carrier_driver_relationship_id, _row.driver_user_id, 'loads_dispatch') THEN
    RAISE EXCEPTION 'accessorial_not_authorized' USING ERRCODE='42501';
  END IF;
  IF _row.status <> 'captured' THEN
    RAISE EXCEPTION 'accessorial_already_decided' USING ERRCODE='P0001';
  END IF;
  UPDATE public.load_accessorials
     SET status = CASE WHEN _approve THEN 'approved' ELSE 'denied' END,
         decided_by_user_id = _uid, decided_at = now(), updated_at = now()
   WHERE id = _accessorial_id RETURNING * INTO _row;
  RETURN to_jsonb(_row);
END;
$function$;

-- ---------------------------------------------------------------------------
-- Rate confirmation attach (private storage + deterministic extract review)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.load_ratecons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id uuid NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  carrier_driver_relationship_id uuid NULL,
  recruiter_id uuid NULL,
  driver_user_id uuid NOT NULL,
  storage_path text NOT NULL,
  file_name text NOT NULL,
  mime_type text NULL,
  size_bytes bigint NULL CHECK (size_bytes IS NULL OR (size_bytes >= 0 AND size_bytes <= 26214400)),
  extracted jsonb NOT NULL DEFAULT '{}'::jsonb,
  review_status text NOT NULL DEFAULT 'pending_review'
    CHECK (review_status IN ('pending_review','confirmed','rejected')),
  uploaded_by_user_id uuid NOT NULL,
  reviewed_by_user_id uuid NULL,
  reviewed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS load_ratecons_load_idx ON public.load_ratecons (load_id, review_status);
REVOKE ALL ON public.load_ratecons FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.load_ratecons TO service_role;
ALTER TABLE public.load_ratecons ENABLE ROW LEVEL SECURITY;

INSERT INTO storage.buckets (id, name, public)
VALUES ('load-ratecons','load-ratecons', false)
ON CONFLICT (id) DO NOTHING;

-- Storage: uploader folder is the first path segment. The driver on the load
-- and the uploading dispatcher can read; nobody else. Metadata RPC below is
-- the authority for which load a file belongs to.
DROP POLICY IF EXISTS load_ratecons_storage_insert ON storage.objects;
CREATE POLICY load_ratecons_storage_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'load-ratecons'
    AND (storage.foldername(name))[1] = auth.uid()::text);
DROP POLICY IF EXISTS load_ratecons_storage_select ON storage.objects;
CREATE POLICY load_ratecons_storage_select ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'load-ratecons' AND (
    (storage.foldername(name))[1] = auth.uid()::text
    OR EXISTS (SELECT 1 FROM public.load_ratecons rc
                WHERE rc.storage_path = name AND rc.driver_user_id = auth.uid())
  ));
DROP POLICY IF EXISTS load_ratecons_storage_delete ON storage.objects;
CREATE POLICY load_ratecons_storage_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'load-ratecons'
    AND (storage.foldername(name))[1] = auth.uid()::text);

CREATE OR REPLACE FUNCTION public.attach_load_ratecon(
  _recruiter_id uuid, _load_id uuid, _storage_path text, _file_name text,
  _mime_type text DEFAULT NULL, _size_bytes bigint DEFAULT NULL,
  _extracted jsonb DEFAULT '{}'::jsonb, _confirmed boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _uid uuid := auth.uid(); _load public.loads%ROWTYPE; _row public.load_ratecons%ROWTYPE;
BEGIN
  IF _uid IS NULL OR _load_id IS NULL
     OR COALESCE(btrim(_storage_path),'') = '' OR COALESCE(btrim(_file_name),'') = ''
     OR split_part(_storage_path,'/',1) <> _uid::text THEN
    RAISE EXCEPTION 'ratecon_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO _load FROM public.loads WHERE id = _load_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'ratecon_not_authorized' USING ERRCODE='42501'; END IF;
  IF _load.user_id <> _uid AND NOT (
    _recruiter_id IS NOT NULL AND _load.carrier_driver_relationship_id IS NOT NULL
    AND public.current_user_can_dispatch_load_action(
      _recruiter_id, _load.carrier_driver_relationship_id, _load.user_id, 'loads_dispatch')
  ) THEN
    RAISE EXCEPTION 'ratecon_not_authorized' USING ERRCODE='42501';
  END IF;
  INSERT INTO public.load_ratecons (
    load_id, carrier_driver_relationship_id, recruiter_id, driver_user_id,
    storage_path, file_name, mime_type, size_bytes, extracted, review_status,
    uploaded_by_user_id, reviewed_by_user_id, reviewed_at)
  VALUES (_load.id, _load.carrier_driver_relationship_id,
    COALESCE(_recruiter_id, (SELECT r.recruiter_id FROM public.carrier_driver_relationships r
                             WHERE r.id = _load.carrier_driver_relationship_id)),
    _load.user_id, _storage_path, left(_file_name,200), _mime_type, _size_bytes,
    COALESCE(_extracted,'{}'::jsonb),
    CASE WHEN _confirmed THEN 'confirmed' ELSE 'pending_review' END,
    _uid, CASE WHEN _confirmed THEN _uid END, CASE WHEN _confirmed THEN now() END)
  RETURNING * INTO _row;
  RETURN to_jsonb(_row);
END;
$function$;

-- ---------------------------------------------------------------------------
-- Exceptions queue resolutions + shift handoff notes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.dispatch_exception_resolutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id uuid NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  recruiter_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('declined','late','missing_pod','pay_mismatch','awaiting_accept')),
  note text NULL,
  resolved_by_user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (load_id, kind)
);
REVOKE ALL ON public.dispatch_exception_resolutions FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.dispatch_exception_resolutions TO service_role;
ALTER TABLE public.dispatch_exception_resolutions ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.dispatch_shift_handoffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id uuid NOT NULL,
  author_user_id uuid NOT NULL,
  note text NOT NULL CHECK (length(btrim(note)) BETWEEN 1 AND 4000),
  open_items text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dispatch_handoffs_recruiter_idx
  ON public.dispatch_shift_handoffs (recruiter_id, created_at DESC);
REVOKE ALL ON public.dispatch_shift_handoffs FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.dispatch_shift_handoffs TO service_role;
ALTER TABLE public.dispatch_shift_handoffs ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.locked_batch_b1_can_view_dispatch(_recruiter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
  SELECT auth.uid() IS NOT NULL AND _recruiter_id IS NOT NULL
    AND public.current_user_has_recruiter_permission(_recruiter_id, 'loads_view');
$function$;
REVOKE ALL ON FUNCTION public.locked_batch_b1_can_view_dispatch(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.locked_batch_b1_can_view_dispatch(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.dispatch_ops_board(_recruiter_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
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
               AND abs(l.actual_pay_received - l.estimated_pay) > 1 THEN 'pay_mismatch' END, 'Pay mismatch')
      ) AS e(kind, label)
     WHERE e.kind IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.dispatch_exception_resolutions x
                        WHERE x.load_id = l.id AND x.kind = e.kind)
  )
  SELECT jsonb_build_object(
    'board', COALESCE((SELECT jsonb_agg(to_jsonb(board) ORDER BY display_name) FROM board), '[]'::jsonb),
    'exceptions', COALESCE((SELECT jsonb_agg(to_jsonb(exceptions)) FROM exceptions), '[]'::jsonb),
    'pending_accessorials', COALESCE((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.created_at)
      FROM public.load_accessorials a WHERE a.recruiter_id = _recruiter_id AND a.status='captured'), '[]'::jsonb),
    'ratecons', COALESCE((SELECT jsonb_agg(to_jsonb(rc) ORDER BY rc.created_at DESC)
      FROM (SELECT * FROM public.load_ratecons WHERE recruiter_id = _recruiter_id
             ORDER BY created_at DESC LIMIT 25) rc), '[]'::jsonb),
    'handoffs', COALESCE((SELECT jsonb_agg(to_jsonb(h) ORDER BY h.created_at DESC)
      FROM (SELECT * FROM public.dispatch_shift_handoffs WHERE recruiter_id = _recruiter_id
             ORDER BY created_at DESC LIMIT 5) h), '[]'::jsonb)
  ) INTO _result;
  RETURN _result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.dispatch_resolve_exception(
  _recruiter_id uuid, _load_id uuid, _kind text, _note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _uid uuid := auth.uid();
BEGIN
  IF NOT public.locked_batch_b1_can_view_dispatch(_recruiter_id)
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

CREATE OR REPLACE FUNCTION public.dispatch_add_handoff(
  _recruiter_id uuid, _note text, _open_items text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _uid uuid := auth.uid(); _row public.dispatch_shift_handoffs%ROWTYPE;
BEGIN
  IF NOT public.locked_batch_b1_can_view_dispatch(_recruiter_id)
     OR length(btrim(COALESCE(_note,''))) NOT BETWEEN 1 AND 4000 THEN
    RAISE EXCEPTION 'handoff_invalid' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.dispatch_shift_handoffs (recruiter_id, author_user_id, note, open_items)
  VALUES (_recruiter_id, _uid, btrim(_note), NULLIF(left(btrim(COALESCE(_open_items,'')),2000),''))
  RETURNING * INTO _row;
  RETURN to_jsonb(_row);
END;
$function$;

CREATE OR REPLACE FUNCTION public.dispatch_settlement_packet(
  _recruiter_id uuid, _relationship_id uuid, _from date, _to date)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _driver uuid; _name text; _result jsonb;
BEGIN
  IF NOT public.locked_batch_b1_can_view_dispatch(_recruiter_id)
     OR _from IS NULL OR _to IS NULL OR _from > _to THEN
    RAISE EXCEPTION 'dispatch_not_authorized' USING ERRCODE='42501';
  END IF;
  SELECT r.driver_user_id, COALESCE(NULLIF(btrim(p.display_name),''),'Connected driver')
    INTO _driver, _name
    FROM public.carrier_driver_relationships r
    LEFT JOIN public.profiles p ON p.user_id = r.driver_user_id
   WHERE r.id = _relationship_id AND r.recruiter_id = _recruiter_id;
  IF _driver IS NULL THEN RAISE EXCEPTION 'dispatch_not_authorized' USING ERRCODE='42501'; END IF;
  WITH loads AS (
    SELECT * FROM public.loads
     WHERE carrier_driver_relationship_id = _relationship_id AND status='completed'
       AND COALESCE(dropoff_date, load_date) BETWEEN _from AND _to
  )
  SELECT jsonb_build_object(
    'driver', _name, 'period', jsonb_build_object('from',_from,'to',_to),
    'loads', COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'id',l.id,'reference',l.load_reference,
        'lane',l.pickup_location || ' to ' || l.dropoff_location,
        'pickupDate',l.load_date,'deliveryDate',l.dropoff_date,
        'miles',COALESCE(l.loaded_miles,0)+COALESCE(l.deadhead_miles,0),
        'agreedPay',COALESCE(l.estimated_pay,0),
        'actualPayReceived',l.actual_pay_received,
        'podSubmitted',l.pod_submitted_date,
        'rateconConfirmed',EXISTS(SELECT 1 FROM public.load_ratecons rc
          WHERE rc.load_id=l.id AND rc.review_status='confirmed'))
        ORDER BY l.load_date) FROM loads l), '[]'::jsonb),
    'accessorials', COALESCE((SELECT jsonb_agg(to_jsonb(a))
      FROM public.load_accessorials a JOIN loads l ON l.id=a.load_id
     WHERE a.status IN ('approved','included')), '[]'::jsonb),
    'totals', jsonb_build_object(
      'agreedPay', COALESCE((SELECT sum(estimated_pay) FROM loads),0),
      'approvedAccessorials', COALESCE((SELECT sum(a.amount) FROM public.load_accessorials a
        JOIN loads l ON l.id=a.load_id WHERE a.status IN ('approved','included')),0),
      'actualPayReceived', COALESCE((SELECT sum(actual_pay_received) FROM loads),0)),
    'exceptions', jsonb_build_object(
      'missingPod', COALESCE((SELECT jsonb_agg(COALESCE(load_reference,id::text))
        FROM loads WHERE pod_submitted_date IS NULL), '[]'::jsonb),
      'missingConfirmedRatecon', COALESCE((SELECT jsonb_agg(COALESCE(l.load_reference,l.id::text))
        FROM loads l WHERE NOT EXISTS (SELECT 1 FROM public.load_ratecons rc
          WHERE rc.load_id=l.id AND rc.review_status='confirmed')), '[]'::jsonb))
  ) INTO _result;
  RETURN _result;
END;
$function$;

-- ---------------------------------------------------------------------------
-- Recruiter trust: DOT/MC verification state, snapshot, stale expiry
-- ---------------------------------------------------------------------------
ALTER TABLE public.recruiter_profiles ADD COLUMN IF NOT EXISTS dot_mc_verification_status text
  NOT NULL DEFAULT 'unverified'
  CHECK (dot_mc_verification_status IN ('unverified','verified','rejected'));
ALTER TABLE public.recruiter_profiles ADD COLUMN IF NOT EXISTS dot_mc_verified_at timestamptz NULL;
ALTER TABLE public.recruiter_profiles ADD COLUMN IF NOT EXISTS dot_mc_verification_note text NULL;
ALTER TABLE public.recruiter_profiles ADD COLUMN IF NOT EXISTS dot_mc_checked_by uuid NULL;

ALTER TABLE public.opportunities ADD COLUMN IF NOT EXISTS expires_at timestamptz NULL;
ALTER TABLE public.opportunities ADD COLUMN IF NOT EXISTS last_confirmed_at timestamptz NULL;
ALTER TABLE public.opportunities ADD COLUMN IF NOT EXISTS carrier_dot_number text NULL;
ALTER TABLE public.opportunities ADD COLUMN IF NOT EXISTS carrier_mc_number text NULL;
ALTER TABLE public.opportunities ADD COLUMN IF NOT EXISTS dot_mc_verification_status text NULL;

-- Snapshot is server-copied on every opportunity write; a client-supplied
-- badge value is overwritten, never trusted. Publishing stamps a 30-day
-- expiry. Pay transparency is enforced on the transition into active for
-- signed-in publishers (service/admin repair paths stay possible).
CREATE OR REPLACE FUNCTION public.locked_batch_b1_opportunity_trust()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _p public.recruiter_profiles%ROWTYPE;
BEGIN
  SELECT * INTO _p FROM public.recruiter_profiles WHERE id = NEW.recruiter_id;
  IF FOUND THEN
    NEW.carrier_dot_number := _p.dot_number;
    NEW.carrier_mc_number := _p.mc_number;
    NEW.dot_mc_verification_status := _p.dot_mc_verification_status;
  END IF;
  IF NEW.status = 'active' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'active') THEN
    IF auth.uid() IS NOT NULL AND NEW.transparency_confirmed THEN
      IF COALESCE(btrim(NEW.home_time),'') = ''
         OR COALESCE(btrim(NEW.detention_pay),'') = ''
         OR COALESCE(btrim(NEW.layover_pay),'') = ''
         OR (COALESCE(btrim(NEW.equipment_year),'') = '' AND COALESCE(btrim(NEW.trailer_type),'') = '')
         OR (NEW.pay_model = 'cpm' AND COALESCE(NEW.cpm,0) <= 0)
         OR (NEW.pay_model = 'flat_weekly' AND COALESCE(NEW.flat_weekly_pay,0) <= 0)
         OR (NEW.pay_model = 'percentage' AND COALESCE(NEW.percentage_pay,0) <= 0)
         OR (NEW.pay_model = 'salary' AND COALESCE(NEW.salary_amount,0) <= 0)
         OR (NEW.pay_model = 'other' AND COALESCE(NEW.other_weekly_gross,0) <= 0)
         OR COALESCE(NEW.pay_model,'unknown') NOT IN ('cpm','flat_weekly','percentage','salary','mixed','other') THEN
        RAISE EXCEPTION 'pay_transparency_required: publish requires exact pay, detention and layover terms, home time, and equipment details'
          USING ERRCODE='22023';
      END IF;
    END IF;
    NEW.expires_at := now() + interval '30 days';
    NEW.last_confirmed_at := now();
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS locked_batch_b1_opportunity_trust ON public.opportunities;
CREATE TRIGGER locked_batch_b1_opportunity_trust
  BEFORE INSERT OR UPDATE ON public.opportunities
  FOR EACH ROW EXECUTE FUNCTION public.locked_batch_b1_opportunity_trust();

-- Keep snapshots honest when the profile numbers or verification change.
CREATE OR REPLACE FUNCTION public.locked_batch_b1_profile_trust_sync()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
BEGIN
  IF NEW.dot_number IS DISTINCT FROM OLD.dot_number
     OR NEW.mc_number IS DISTINCT FROM OLD.mc_number
     OR NEW.dot_mc_verification_status IS DISTINCT FROM OLD.dot_mc_verification_status THEN
    -- A changed number is self-reported again until re-verified.
    IF (NEW.dot_number IS DISTINCT FROM OLD.dot_number
        OR NEW.mc_number IS DISTINCT FROM OLD.mc_number)
       AND NEW.dot_mc_verification_status = 'verified'
       AND NEW.dot_mc_checked_by IS NOT DISTINCT FROM OLD.dot_mc_checked_by THEN
      NEW.dot_mc_verification_status := 'unverified';
      NEW.dot_mc_verified_at := NULL;
    END IF;
    BEGIN
      UPDATE public.opportunities
         SET carrier_dot_number = NEW.dot_number, carrier_mc_number = NEW.mc_number,
             dot_mc_verification_status = NEW.dot_mc_verification_status
       WHERE recruiter_id = NEW.id;
    EXCEPTION WHEN insufficient_privilege THEN
      -- Staff guard rejected a non-owner context. Never block the profile
      -- save; the snapshot refreshes on the next opportunity write.
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS locked_batch_b1_profile_trust_sync ON public.recruiter_profiles;
CREATE TRIGGER locked_batch_b1_profile_trust_sync
  BEFORE UPDATE ON public.recruiter_profiles
  FOR EACH ROW EXECUTE FUNCTION public.locked_batch_b1_profile_trust_sync();

-- Backfill snapshots for existing listings (no status change, no expiry
-- stamp). The staff action guard rejects unauthenticated bulk updates, so
-- this is best-effort: listings that cannot backfill here refresh their
-- snapshot on the next owner opportunity write.
DO $backfill$
BEGIN
  UPDATE public.opportunities o
     SET carrier_dot_number = p.dot_number, carrier_mc_number = p.mc_number,
         dot_mc_verification_status = p.dot_mc_verification_status
    FROM public.recruiter_profiles p WHERE p.id = o.recruiter_id;
EXCEPTION WHEN insufficient_privilege THEN
  RAISE NOTICE 'locked_batch_b1 snapshot backfill skipped by staff guard; refreshes on next write';
END;
$backfill$;

CREATE OR REPLACE FUNCTION public.admin_set_dot_mc_verification(
  _recruiter_id uuid, _status text, _note text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _uid uuid := auth.uid(); _p public.recruiter_profiles%ROWTYPE;
BEGIN
  IF _uid IS NULL OR NOT public.is_admin(_uid)
     OR _status NOT IN ('verified','rejected','unverified') THEN
    RAISE EXCEPTION 'dot_mc_verification_not_authorized' USING ERRCODE='42501';
  END IF;
  SELECT * INTO _p FROM public.recruiter_profiles WHERE id = _recruiter_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'dot_mc_verification_not_found' USING ERRCODE='P0001'; END IF;
  IF _status = 'verified' AND COALESCE(btrim(_p.dot_number),'') = ''
     AND COALESCE(btrim(_p.mc_number),'') = '' THEN
    RAISE EXCEPTION 'dot_mc_numbers_missing' USING ERRCODE='22023';
  END IF;
  UPDATE public.recruiter_profiles
     SET dot_mc_verification_status = _status,
         dot_mc_verified_at = CASE WHEN _status='verified' THEN now() END,
         dot_mc_verification_note = NULLIF(left(btrim(COALESCE(_note,'')),500),''),
         dot_mc_checked_by = _uid
   WHERE id = _recruiter_id RETURNING * INTO _p;
  RETURN jsonb_build_object('recruiter_id',_p.id,'dot_mc_verification_status',_p.dot_mc_verification_status,
    'dot_number',_p.dot_number,'mc_number',_p.mc_number);
END;
$function$;

CREATE OR REPLACE FUNCTION public.renew_opportunity_listing(_opportunity_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _uid uuid := auth.uid(); _o public.opportunities%ROWTYPE;
BEGIN
  SELECT * INTO _o FROM public.opportunities WHERE id = _opportunity_id FOR UPDATE;
  IF NOT FOUND OR _uid IS NULL OR NOT (
    public.is_admin(_uid)
    OR EXISTS (SELECT 1 FROM public.recruiter_profiles p
                WHERE p.id = _o.recruiter_id AND p.user_id = _uid)
  ) THEN
    RAISE EXCEPTION 'listing_renew_not_authorized' USING ERRCODE='42501';
  END IF;
  UPDATE public.opportunities
     SET expires_at = now() + interval '30 days', last_confirmed_at = now()
   WHERE id = _opportunity_id RETURNING * INTO _o;
  RETURN jsonb_build_object('id',_o.id,'expires_at',_o.expires_at,'last_confirmed_at',_o.last_confirmed_at);
END;
$function$;

-- Stale listings stop reaching drivers. Same predicates as the live
-- definitions plus the expiry gate; QA fixture isolation preserved.
CREATE OR REPLACE FUNCTION public.list_driver_visible_opportunities(
  _state text DEFAULT NULL::text, _driver_type text DEFAULT NULL::text,
  _route_type text DEFAULT NULL::text)
RETURNS SETOF opportunities LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT o.* FROM public.opportunities o
  WHERE auth.uid() IS NOT NULL
    AND o.status = 'active'
    AND o.admin_review_status = 'approved'
    AND (o.expires_at IS NULL OR o.expires_at > now())
    AND public.recruiter_profile_can_manage_opportunities(o.recruiter_id)
    AND (NOT public.is_qa_fixture_root('recruiter_profile', o.recruiter_id)
      OR (auth.uid() IS NOT NULL AND public.is_qa_fixture_root('recruiter_profile', o.recruiter_id, auth.uid())))
    AND (_state IS NULL OR o.hiring_state = _state)
    AND (_driver_type IS NULL OR o.driver_type = _driver_type)
    AND (_route_type IS NULL OR o.route_type = _route_type)
  ORDER BY o.featured DESC NULLS LAST, o.published_at DESC NULLS LAST;
$function$;

CREATE OR REPLACE FUNCTION public.driver_can_access_opportunity(
  _opportunity_id uuid, _recruiter_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT EXISTS (
    SELECT 1 FROM public.opportunities o
    WHERE auth.uid() IS NOT NULL
      AND o.id = _opportunity_id AND o.recruiter_id = _recruiter_id
      AND o.status = 'active' AND o.admin_review_status = 'approved'
      AND (o.expires_at IS NULL OR o.expires_at > now())
      AND public.recruiter_profile_can_manage_opportunities(o.recruiter_id)
      AND (NOT public.is_qa_fixture_root('recruiter_profile', o.recruiter_id)
        OR (auth.uid() IS NOT NULL AND public.is_qa_fixture_root('recruiter_profile', o.recruiter_id, auth.uid())))
  );
$function$;

-- ---------------------------------------------------------------------------
-- Hire to dispatch / group / onboarding checklist
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hire_onboarding_checklists (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL UNIQUE REFERENCES public.opportunity_applications(id) ON DELETE CASCADE,
  recruiter_id uuid NOT NULL,
  driver_user_id uuid NOT NULL,
  relationship_id uuid NULL,
  invite_status text NULL,
  invite_error text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.hire_onboarding_checklists FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.hire_onboarding_checklists TO service_role;
ALTER TABLE public.hire_onboarding_checklists ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.refresh_hire_onboarding(_application_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE
  _uid uuid := auth.uid(); _app public.opportunity_applications%ROWTYPE;
  _is_recruiter boolean; _is_driver boolean;
  _rel public.carrier_driver_relationships%ROWTYPE;
  _check public.hire_onboarding_checklists%ROWTYPE;
  _invite jsonb; _invite_error text;
BEGIN
  SELECT * INTO _app FROM public.opportunity_applications WHERE id = _application_id;
  IF NOT FOUND OR _uid IS NULL THEN
    RAISE EXCEPTION 'onboarding_not_authorized' USING ERRCODE='42501';
  END IF;
  _is_driver := _app.driver_user_id = _uid;
  _is_recruiter := EXISTS (SELECT 1 FROM public.recruiter_profiles p
                            WHERE p.id = _app.recruiter_id AND p.user_id = _uid);
  IF NOT (_is_driver OR _is_recruiter OR public.is_admin(_uid)) THEN
    RAISE EXCEPTION 'onboarding_not_authorized' USING ERRCODE='42501';
  END IF;
  IF _app.status NOT IN ('hired','onboarding') THEN
    RAISE EXCEPTION 'onboarding_requires_hire' USING ERRCODE='P0001';
  END IF;
  SELECT * INTO _rel FROM public.carrier_driver_relationships r
   WHERE r.recruiter_id = _app.recruiter_id AND r.driver_user_id = _app.driver_user_id
   ORDER BY (r.status='active') DESC, r.created_at DESC LIMIT 1;
  IF _is_recruiter THEN
    INSERT INTO public.hire_onboarding_checklists (application_id, recruiter_id, driver_user_id, relationship_id)
    VALUES (_app.id, _app.recruiter_id, _app.driver_user_id, _rel.id)
    ON CONFLICT (application_id) DO UPDATE
      SET relationship_id = EXCLUDED.relationship_id, updated_at = now()
    RETURNING * INTO _check;
    -- Reuse the existing connection invite: the driver still approves.
    IF COALESCE(_rel.status,'') <> 'active'
       AND COALESCE(btrim(_app.driver_email_snapshot),'') <> '' THEN
      BEGIN
        _invite := public.company_driver_invite(_app.recruiter_id, _app.driver_email_snapshot);
        UPDATE public.hire_onboarding_checklists
           SET invite_status = _invite->>'status', invite_error = NULL, updated_at = now()
         WHERE id = _check.id RETURNING * INTO _check;
      EXCEPTION WHEN OTHERS THEN
        _invite_error := SQLERRM;
        UPDATE public.hire_onboarding_checklists
           SET invite_error = left(_invite_error,200), updated_at = now()
         WHERE id = _check.id RETURNING * INTO _check;
      END;
    END IF;
  ELSE
    SELECT * INTO _check FROM public.hire_onboarding_checklists
     WHERE application_id = _app.id;
  END IF;
  RETURN jsonb_build_object(
    'application_id', _app.id, 'application_status', _app.status,
    'relationship_id', _rel.id, 'relationship_status', _rel.status,
    'invite_status', _check.invite_status, 'invite_error', _check.invite_error,
    'telegram_group_bound', EXISTS (SELECT 1 FROM public.telegram_chat_bindings b
      WHERE b.carrier_driver_relationship_id = _rel.id AND b.status='active'),
    'first_load_assigned', EXISTS (SELECT 1 FROM public.loads l
      WHERE l.carrier_driver_relationship_id = _rel.id AND l.status <> 'cancelled'));
END;
$function$;

-- ---------------------------------------------------------------------------
-- Post-hire recruiter reviews: real hires only, one per application
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.recruiter_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL UNIQUE REFERENCES public.opportunity_applications(id) ON DELETE CASCADE,
  recruiter_id uuid NOT NULL,
  driver_user_id uuid NOT NULL,
  rating integer NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recruiter_reviews_recruiter_idx
  ON public.recruiter_reviews (recruiter_id, created_at DESC);
REVOKE ALL ON public.recruiter_reviews FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.recruiter_reviews TO service_role;
ALTER TABLE public.recruiter_reviews ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.submit_recruiter_review(
  _application_id uuid, _rating integer, _body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _uid uuid := auth.uid(); _app public.opportunity_applications%ROWTYPE;
        _row public.recruiter_reviews%ROWTYPE;
BEGIN
  IF _uid IS NULL OR _rating NOT BETWEEN 1 AND 5
     OR length(btrim(COALESCE(_body,''))) NOT BETWEEN 1 AND 2000 THEN
    RAISE EXCEPTION 'review_invalid' USING ERRCODE='22023';
  END IF;
  SELECT * INTO _app FROM public.opportunity_applications WHERE id = _application_id;
  IF NOT FOUND OR _app.driver_user_id <> _uid THEN
    RAISE EXCEPTION 'review_not_authorized' USING ERRCODE='42501';
  END IF;
  IF _app.status <> 'hired' THEN
    RAISE EXCEPTION 'review_requires_hire' USING ERRCODE='P0001';
  END IF;
  INSERT INTO public.recruiter_reviews (application_id, recruiter_id, driver_user_id, rating, body)
  VALUES (_app.id, _app.recruiter_id, _uid, _rating, btrim(_body))
  ON CONFLICT (application_id) DO UPDATE SET rating = EXCLUDED.rating, body = EXCLUDED.body
  RETURNING * INTO _row;
  RETURN to_jsonb(_row);
END;
$function$;

CREATE OR REPLACE FUNCTION public.list_recruiter_reviews(_recruiter_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth'
AS $function$
DECLARE _result jsonb;
BEGIN
  IF auth.uid() IS NULL OR _recruiter_id IS NULL THEN
    RAISE EXCEPTION 'reviews_not_authorized' USING ERRCODE='42501';
  END IF;
  SELECT jsonb_build_object(
    'count', count(*),
    'average_rating', CASE WHEN count(*) > 0 THEN round(avg(rating)::numeric, 2) END,
    'reviews', COALESCE(jsonb_agg(jsonb_build_object(
      'id', id, 'rating', rating, 'body', body, 'created_at', created_at,
      'source', 'Verified hire on HaulTrackerPro') ORDER BY created_at DESC), '[]'::jsonb))
  INTO _result FROM public.recruiter_reviews WHERE recruiter_id = _recruiter_id;
  RETURN _result;
END;
$function$;

-- Grants: authenticated RPC surface only, fail-closed inside each function.
REVOKE ALL ON FUNCTION public.driver_respond_to_load(uuid,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.driver_respond_to_load(uuid,boolean,text) TO authenticated;
REVOKE ALL ON FUNCTION public.capture_load_accessorial(uuid,uuid,text,integer,numeric,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.capture_load_accessorial(uuid,uuid,text,integer,numeric,text) TO authenticated;
REVOKE ALL ON FUNCTION public.decide_load_accessorial(uuid,uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_load_accessorial(uuid,uuid,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.attach_load_ratecon(uuid,uuid,text,text,text,bigint,jsonb,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.attach_load_ratecon(uuid,uuid,text,text,text,bigint,jsonb,boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.dispatch_ops_board(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_ops_board(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.dispatch_resolve_exception(uuid,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_resolve_exception(uuid,uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.dispatch_add_handoff(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_add_handoff(uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.dispatch_settlement_packet(uuid,uuid,date,date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatch_settlement_packet(uuid,uuid,date,date) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_set_dot_mc_verification(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_dot_mc_verification(uuid,text,text) TO authenticated;
REVOKE ALL ON FUNCTION public.renew_opportunity_listing(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.renew_opportunity_listing(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.refresh_hire_onboarding(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.refresh_hire_onboarding(uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.submit_recruiter_review(uuid,integer,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_recruiter_review(uuid,integer,text) TO authenticated;
REVOKE ALL ON FUNCTION public.list_recruiter_reviews(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_recruiter_reviews(uuid) TO authenticated;
