-- Gaps fix (Bert approved Dec 18, 2026): assistant one-driver enforcement,
-- safety fleet records, public job page, share attribution/referral chain.
-- Additive. Existing multi-driver assistants grandfathered (only new
-- activations blocked). Domain switch held.

-- 1. Assistant enforcement: direct assistant = one driver free.
CREATE OR REPLACE FUNCTION public.has_paid_agency_access(_uid uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT _uid IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.agency_profiles ap
    JOIN public.agency_entitlements ae ON ae.agency_id=ap.id
    WHERE ae.plan_key IN ('agency_starter','agency_team','agency_growth')
      AND ae.status IN ('active','trialing','manual_beta')
      AND (ap.owner_user_id=_uid OR EXISTS (
        SELECT 1 FROM public.agency_members m
        WHERE m.agency_id=ap.id AND m.member_user_id=_uid AND m.status='active'))
  );
$$;
REVOKE ALL ON FUNCTION public.has_paid_agency_access(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.c_assistant_one_driver_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NEW.status='active' AND NEW.agency_delegation_id IS NULL AND NEW.assistant_user_id IS NOT NULL
     AND (TG_OP='INSERT' OR OLD.status IS DISTINCT FROM 'active' OR OLD.assistant_user_id IS DISTINCT FROM NEW.assistant_user_id)
     AND EXISTS (SELECT 1 FROM public.driver_assistants da
       WHERE da.assistant_user_id=NEW.assistant_user_id AND da.status='active'
         AND da.agency_delegation_id IS NULL AND da.driver_user_id <> NEW.driver_user_id AND da.id <> NEW.id)
     AND NOT public.has_paid_agency_access(NEW.assistant_user_id)
     AND NOT public.is_admin(NEW.assistant_user_id) THEN
    RAISE EXCEPTION 'Direct assistants help one driver free. Multiple driver clients need a paid Agency Workspace.'
      USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_c_assistant_one_driver ON public.driver_assistants;
CREATE TRIGGER trg_c_assistant_one_driver BEFORE INSERT OR UPDATE OF status, assistant_user_id
  ON public.driver_assistants FOR EACH ROW EXECUTE FUNCTION public.c_assistant_one_driver_guard();
REVOKE ALL ON FUNCTION public.c_assistant_one_driver_guard() FROM PUBLIC, anon, authenticated;

-- 2. Safety fleet records: trucks, trailers, document expiry.
CREATE TABLE IF NOT EXISTS public.carrier_fleet_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
  asset_type text NOT NULL CHECK (asset_type IN ('truck','trailer')),
  unit_number text NOT NULL CHECK (char_length(btrim(unit_number)) BETWEEN 1 AND 40),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','maintenance','out_of_service','retired')),
  assigned_driver_name text CHECK (assigned_driver_name IS NULL OR char_length(assigned_driver_name) <= 120),
  registration_expiry date,
  inspection_expiry date,
  insurance_expiry date,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 1000),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (recruiter_id, asset_type, unit_number)
);
ALTER TABLE public.carrier_fleet_assets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.carrier_fleet_assets FROM PUBLIC, anon, authenticated;
CREATE INDEX IF NOT EXISTS idx_fleet_assets_recruiter ON public.carrier_fleet_assets(recruiter_id, status);

CREATE OR REPLACE FUNCTION public.can_access_fleet(_recruiter_id uuid, _write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.is_recruiter_workspace_owner(_recruiter_id)
    OR public.current_user_has_recruiter_permission(_recruiter_id, 'loads_view'::public.recruiter_workspace_permission)
    OR (NOT _write AND public.current_user_has_recruiter_permission(_recruiter_id, 'loads_update_status'::public.recruiter_workspace_permission))
    OR (_write AND public.current_user_has_recruiter_permission(_recruiter_id, 'loads_dispatch'::public.recruiter_workspace_permission))
  );
$$;
REVOKE ALL ON FUNCTION public.can_access_fleet(uuid,boolean) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.list_fleet_assets(_recruiter_id uuid)
RETURNS SETOF public.carrier_fleet_assets LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.can_access_fleet(_recruiter_id,false) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT * FROM public.carrier_fleet_assets WHERE recruiter_id=_recruiter_id
    ORDER BY CASE status WHEN 'out_of_service' THEN 0 WHEN 'maintenance' THEN 1 ELSE 2 END,
      LEAST(COALESCE(registration_expiry,'infinity'::date),COALESCE(inspection_expiry,'infinity'::date),COALESCE(insurance_expiry,'infinity'::date)),
      asset_type, unit_number LIMIT 500;
END $$;
REVOKE ALL ON FUNCTION public.list_fleet_assets(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_fleet_assets(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.upsert_fleet_asset(_recruiter_id uuid,_id uuid,_asset_type text,_unit_number text,_status text,_assigned_driver_name text,_registration_expiry date,_inspection_expiry date,_insurance_expiry date,_notes text)
RETURNS public.carrier_fleet_assets LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.carrier_fleet_assets;
BEGIN
  IF NOT public.can_access_fleet(_recruiter_id,true) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
  IF _asset_type NOT IN ('truck','trailer') OR _status NOT IN ('active','maintenance','out_of_service','retired')
     OR char_length(btrim(coalesce(_unit_number,''))) NOT BETWEEN 1 AND 40 THEN
    RAISE EXCEPTION 'Invalid fleet asset' USING ERRCODE='22023'; END IF;
  IF _id IS NULL THEN
    INSERT INTO public.carrier_fleet_assets(recruiter_id,asset_type,unit_number,status,assigned_driver_name,registration_expiry,inspection_expiry,insurance_expiry,notes,created_by)
    VALUES(_recruiter_id,_asset_type,btrim(_unit_number),_status,NULLIF(btrim(coalesce(_assigned_driver_name,'')),''),_registration_expiry,_inspection_expiry,_insurance_expiry,NULLIF(btrim(coalesce(_notes,'')),''),auth.uid())
    RETURNING * INTO r;
  ELSE
    UPDATE public.carrier_fleet_assets SET asset_type=_asset_type,unit_number=btrim(_unit_number),status=_status,
      assigned_driver_name=NULLIF(btrim(coalesce(_assigned_driver_name,'')),''),registration_expiry=_registration_expiry,
      inspection_expiry=_inspection_expiry,insurance_expiry=_insurance_expiry,notes=NULLIF(btrim(coalesce(_notes,'')),''),updated_at=now()
    WHERE id=_id AND recruiter_id=_recruiter_id RETURNING * INTO r;
    IF r.id IS NULL THEN RAISE EXCEPTION 'Fleet asset not found' USING ERRCODE='P0002'; END IF;
  END IF;
  RETURN r;
END $$;
REVOKE ALL ON FUNCTION public.upsert_fleet_asset(uuid,uuid,text,text,text,text,date,date,date,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.upsert_fleet_asset(uuid,uuid,text,text,text,text,date,date,date,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.delete_fleet_asset(_recruiter_id uuid,_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
  IF NOT public.can_access_fleet(_recruiter_id,true) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
  DELETE FROM public.carrier_fleet_assets WHERE id=_id AND recruiter_id=_recruiter_id;
  RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION public.delete_fleet_asset(uuid,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_fleet_asset(uuid,uuid) TO authenticated;

-- 3. Share attribution on applications.
ALTER TABLE public.opportunity_applications
  ADD COLUMN IF NOT EXISTS share_source text,
  ADD COLUMN IF NOT EXISTS share_ref_user_id uuid,
  ADD COLUMN IF NOT EXISTS referral_id uuid REFERENCES public.driver_referrals(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS referral_consent boolean NOT NULL DEFAULT false;
CREATE INDEX IF NOT EXISTS idx_applications_share_ref ON public.opportunity_applications(share_ref_user_id) WHERE share_ref_user_id IS NOT NULL;

DROP FUNCTION IF EXISTS public.submit_opportunity_application(uuid,text,text,boolean,boolean,boolean,text,boolean);
CREATE OR REPLACE FUNCTION public.submit_opportunity_application(_opportunity_id uuid, _idempotency_key text, _message text, _availability_confirmed boolean, _requirements_confirmed boolean, _truth_attestation boolean, _preferred_contact_method text, _contact_sharing_consent boolean, _share_source text DEFAULT NULL, _share_ref uuid DEFAULT NULL, _referral_consent boolean DEFAULT false)
 RETURNS TABLE(application_id uuid, application_status text, result_code text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_recruiter_id uuid;
  v_existing public.opportunity_applications%ROWTYPE;
  v_new_id uuid;
  v_snapshot jsonb;
  v_profile public.driver_opportunity_profiles%ROWTYPE;
  v_message text;
  v_method text := lower(coalesce(_preferred_contact_method, ''));
  v_email_snap text;
  v_phone_snap text;
  v_consent_at timestamptz;
  v_share_source text;
  v_share_ref uuid;
  v_referral_id uuid;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'authentication required' USING ERRCODE = '28000'; END IF;
  IF _opportunity_id IS NULL THEN RETURN QUERY SELECT NULL::uuid, NULL::text, 'invalid_input'::text; RETURN; END IF;
  IF _idempotency_key IS NULL OR btrim(_idempotency_key) = ''
     OR char_length(_idempotency_key) < 8 OR char_length(_idempotency_key) > 200 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'invalid_input'::text; RETURN;
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended(v_uid::text || '|' || _opportunity_id::text || '|apply', 0));

  SELECT * INTO v_existing FROM public.opportunity_applications oa
   WHERE oa.driver_user_id = v_uid AND oa.opportunity_id = _opportunity_id
     AND oa.application_type = 'apply' AND oa.idempotency_key = _idempotency_key LIMIT 1;
  IF FOUND THEN RETURN QUERY SELECT v_existing.id, v_existing.status, 'idempotent_replay'::text; RETURN; END IF;

  IF _message IS NOT NULL AND char_length(_message) > 4000 THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'invalid_input'::text; RETURN; END IF;
  v_message := NULLIF(btrim(coalesce(_message, '')), '');

  IF _availability_confirmed IS DISTINCT FROM TRUE
     OR _requirements_confirmed IS DISTINCT FROM TRUE
     OR _truth_attestation IS DISTINCT FROM TRUE THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'invalid_input'::text; RETURN; END IF;

  IF v_method NOT IN ('phone','email','sms','in_app') THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'invalid_input'::text; RETURN; END IF;
  IF _contact_sharing_consent IS NULL THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'invalid_input'::text; RETURN; END IF;

  IF public.user_is_marketplace_blocked(v_uid, 'applications') THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'restricted'::text; RETURN; END IF;

  SELECT o.recruiter_id INTO v_recruiter_id FROM public.opportunities o WHERE o.id = _opportunity_id;
  IF v_recruiter_id IS NULL THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'opportunity_unavailable'::text; RETURN; END IF;

  IF EXISTS (SELECT 1 FROM public.recruiter_profiles rp WHERE rp.id = v_recruiter_id AND rp.user_id = v_uid) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'self_opportunity'::text; RETURN; END IF;

  IF NOT public.driver_can_access_opportunity(_opportunity_id, v_recruiter_id) THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'opportunity_unavailable'::text; RETURN; END IF;

  SELECT * INTO v_profile FROM public.driver_opportunity_profiles dop
    WHERE dop.user_id = v_uid AND dop.profile_completed = true LIMIT 1;
  IF NOT FOUND THEN RETURN QUERY SELECT NULL::uuid, NULL::text, 'profile_required'::text; RETURN; END IF;

  v_snapshot := public.build_application_submission_snapshot(
    v_uid, _opportunity_id,
    jsonb_build_object(
      'availability_confirmed', _availability_confirmed,
      'requirements_confirmed', _requirements_confirmed,
      'truth_attestation', _truth_attestation,
      'preferred_contact_method', v_method,
      'contact_sharing_consent', _contact_sharing_consent
    )
  );
  IF v_snapshot IS NULL OR v_snapshot = '{}'::jsonb THEN
    RETURN QUERY SELECT NULL::uuid, NULL::text, 'profile_required'::text; RETURN; END IF;

  IF _contact_sharing_consent THEN
    v_email_snap := v_profile.email; v_phone_snap := v_profile.phone; v_consent_at := now();
  END IF;

  SELECT * INTO v_existing FROM public.opportunity_applications oa
   WHERE oa.driver_user_id = v_uid AND oa.opportunity_id = _opportunity_id
     AND oa.application_type = 'apply' AND oa.status NOT IN ('rejected','withdrawn') LIMIT 1;
  IF FOUND THEN RETURN QUERY SELECT v_existing.id, v_existing.status, 'duplicate_same_type'::text; RETURN; END IF;

  v_share_source := CASE WHEN lower(coalesce(_share_source,'')) IN ('facebook','x','linkedin','whatsapp','telegram','email','copy','native','qr','direct') THEN lower(_share_source) ELSE NULL END;
  IF _share_ref IS NOT NULL AND _share_ref <> v_uid
     AND EXISTS (SELECT 1 FROM public.profiles p WHERE p.user_id = _share_ref)
     AND NOT EXISTS (SELECT 1 FROM public.recruiter_profiles rp WHERE rp.id = v_recruiter_id AND rp.user_id = _share_ref) THEN
    v_share_ref := _share_ref;
  END IF;
  IF COALESCE(_referral_consent,false) AND v_share_ref IS NOT NULL THEN
    SELECT id INTO v_referral_id FROM public.driver_referrals
     WHERE opportunity_id=_opportunity_id AND referring_driver_id=v_share_ref AND referred_driver_user_id=v_uid LIMIT 1;
    IF v_referral_id IS NULL THEN
      INSERT INTO public.driver_referrals (opportunity_id, recruiter_id, referring_driver_id, referred_driver_user_id, referred_driver_name, consent_confirmed, status)
      VALUES (_opportunity_id, v_recruiter_id, v_share_ref, v_uid, v_profile.full_name, true, 'application_started')
      ON CONFLICT (opportunity_id, referring_driver_id, referred_driver_user_id) WHERE referred_driver_user_id IS NOT NULL DO UPDATE SET status=CASE WHEN public.driver_referrals.status='referral_sent' THEN 'application_started' ELSE public.driver_referrals.status END
      RETURNING id INTO v_referral_id;
    END IF;
  END IF;

  INSERT INTO public.opportunity_applications (
    opportunity_id, driver_user_id, recruiter_id, driver_profile_id,
    application_type, status, submission_snapshot, snapshot_version, idempotency_key,
    preferred_contact_method, driver_email_snapshot, driver_phone_snapshot,
    contact_sharing_consent, contact_sharing_consent_at, message, submitted_at, is_legacy, share_source, share_ref_user_id, referral_id, referral_consent
  ) VALUES (
    _opportunity_id, v_uid, v_recruiter_id, v_profile.id,
    'apply', 'new', v_snapshot, 1, _idempotency_key,
    v_method, v_email_snap, v_phone_snap,
    _contact_sharing_consent, v_consent_at, v_message, now(), false, v_share_source, v_share_ref, v_referral_id, COALESCE(_referral_consent,false) AND v_referral_id IS NOT NULL
  ) RETURNING id INTO v_new_id;

  RETURN QUERY SELECT v_new_id, 'new'::text, 'created'::text;
END;
$function$;

REVOKE ALL ON FUNCTION public.submit_opportunity_application(uuid,text,text,boolean,boolean,boolean,text,boolean,text,uuid,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_opportunity_application(uuid,text,text,boolean,boolean,boolean,text,boolean,text,uuid,boolean) TO authenticated;


CREATE OR REPLACE FUNCTION public.list_recruiter_applications_safe(_recruiter_id uuid)
 RETURNS SETOF jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _can_see_contact boolean;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated' USING ERRCODE = '42501';
  END IF;

  IF NOT public.current_user_can_recruiter_application_action(
    _recruiter_id, 'applications_view'::public.recruiter_workspace_permission
  ) THEN
    RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501';
  END IF;

  _can_see_contact := public.current_user_can_recruiter_application_action(
    _recruiter_id, 'applications_request_contact'::public.recruiter_workspace_permission
  );

  RETURN QUERY
  SELECT jsonb_build_object(
    'id', oa.id,
    'opportunity_id', oa.opportunity_id,
    'recruiter_id', oa.recruiter_id,
    'driver_user_id', oa.driver_user_id,
    'driver_profile_id', oa.driver_profile_id,
    'application_type', oa.application_type,
    'status', oa.status,
    'message', oa.message,
    'preferred_contact_method', oa.preferred_contact_method,
    'share_source', oa.share_source,
    'share_ref_user_id', oa.share_ref_user_id,
    'share_ref_name', (SELECT COALESCE(p.display_name, dop2.full_name) FROM public.profiles p LEFT JOIN public.driver_opportunity_profiles dop2 ON dop2.user_id=p.user_id WHERE p.user_id=oa.share_ref_user_id LIMIT 1),
    'referral_id', oa.referral_id,
    'referral_consent', oa.referral_consent,
    'created_at', oa.created_at,
    'updated_at', oa.updated_at,
    'driver_phone_snapshot',
      CASE
        WHEN _can_see_contact
          AND COALESCE(dop.allow_verified_recruiter_contact, false)
          AND dop.contact_preference = 'phone'
          AND EXISTS (
            SELECT 1 FROM public.recruiter_contact_requests rcr
             WHERE rcr.application_id = oa.id AND rcr.status = 'approved'
          )
        THEN oa.driver_phone_snapshot
        ELSE NULL
      END,
    'driver_email_snapshot',
      CASE
        WHEN _can_see_contact
          AND COALESCE(dop.allow_verified_recruiter_contact, false)
          AND dop.contact_preference = 'email'
          AND EXISTS (
            SELECT 1 FROM public.recruiter_contact_requests rcr
             WHERE rcr.application_id = oa.id AND rcr.status = 'approved'
          )
        THEN oa.driver_email_snapshot
        ELSE NULL
      END,
    'opportunities', CASE WHEN o.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', o.id, 'title', o.title, 'company_name', o.company_name,
      'hiring_city', o.hiring_city, 'hiring_state', o.hiring_state,
      'status', o.status, 'admin_review_status', o.admin_review_status,
      'route_type', o.route_type, 'driver_type', o.driver_type,
      'trailer_type', o.trailer_type, 'deadhead_paid', o.deadhead_paid,
      'lease_payment', o.lease_payment, 'insurance_deductions', o.insurance_deductions,
      'maintenance_deductions', o.maintenance_deductions,
      'other_deductions', o.other_deductions, 'escrow_amount', o.escrow_amount,
      'escrow_required', o.escrow_required,
      'estimated_weekly_gross', o.estimated_weekly_gross,
      'flat_weekly_pay', o.flat_weekly_pay, 'cpm', o.cpm,
      'percentage_pay', o.percentage_pay,
      'estimated_weekly_miles', o.estimated_weekly_miles,
      'estimated_loaded_miles', o.estimated_loaded_miles,
      'estimated_deadhead_miles', o.estimated_deadhead_miles
    ) END,
    'driver_profile', CASE WHEN dop.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', dop.id, 'full_name', dop.full_name, 'city', dop.city,
      'state', dop.state, 'cdl_class', dop.cdl_class,
      'years_experience', dop.years_experience,
      'preferred_driver_type', dop.preferred_driver_type,
      'preferred_route_type', dop.preferred_route_type,
      'endorsements', dop.endorsements,
      'trailer_experience', dop.trailer_experience,
      'min_weekly_gross', dop.min_weekly_gross,
      'min_weekly_net', dop.min_weekly_net,
      'min_effective_rpm', dop.min_effective_rpm
    ) END
  )
  FROM public.opportunity_applications oa
  LEFT JOIN public.opportunities o ON o.id = oa.opportunity_id
  LEFT JOIN public.driver_opportunity_profiles dop ON dop.id = oa.driver_profile_id
  WHERE oa.recruiter_id = _recruiter_id
  ORDER BY oa.created_at DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.list_recruiter_applications_safe(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_recruiter_applications_safe(uuid) TO authenticated;


-- 4. Public SEO job page: anon-safe, approved active jobs only, no contact PII.
CREATE OR REPLACE FUNCTION public.get_public_job(_opportunity_id uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
  SELECT jsonb_build_object(
    'id',o.id,'title',o.title,'company_name',o.company_name,'description',o.description,
    'hiring_city',o.hiring_city,'hiring_state',o.hiring_state,'hiring_states',o.hiring_states,
    'route_type',o.route_type,'driver_type',o.driver_type,'trailer_type',o.trailer_type,
    'home_time',o.home_time,'benefits',o.benefits,'requirements',o.requirements,
    'required_cdl_class',o.required_cdl_class,'required_endorsements',o.required_endorsements,
    'min_years_experience',o.min_years_experience,'pay_model',o.pay_model,'cpm',o.cpm,
    'flat_weekly_pay',o.flat_weekly_pay,'percentage_pay',o.percentage_pay,
    'estimated_weekly_gross',o.estimated_weekly_gross,'estimated_weekly_miles',o.estimated_weekly_miles,
    'detention_pay',o.detention_pay,'layover_pay',o.layover_pay,'deadhead_paid',o.deadhead_paid,
    'pets_allowed',o.pets_allowed,'riders_allowed',o.riders_allowed,'forced_dispatch',o.forced_dispatch,
    'equipment_year',o.equipment_year,'published_at',o.published_at,'expires_at',o.expires_at,
    'verified_carrier', (rp.verification_status='approved'),
    'dot_mc_verified', (COALESCE(o.dot_mc_verification_status,rp.dot_mc_verification_status)='verified')
  )
  FROM public.opportunities o JOIN public.recruiter_profiles rp ON rp.id=o.recruiter_id
  WHERE o.id=_opportunity_id AND o.status='active' AND o.admin_review_status='approved'
    AND (o.expires_at IS NULL OR o.expires_at>now())
    AND public.recruiter_profile_can_manage_opportunities(o.recruiter_id)
    AND NOT public.is_qa_fixture_root('recruiter_profile',o.recruiter_id);
$$;
REVOKE ALL ON FUNCTION public.get_public_job(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_job(uuid) TO anon, authenticated;
