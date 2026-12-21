-- Safety driver expiry dates only. No CDL image, number, DOB, or medical details.
CREATE TABLE IF NOT EXISTS public.safety_driver_expiry (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
 driver_name text NOT NULL CHECK(char_length(btrim(driver_name)) BETWEEN 1 AND 120),
 cdl_expiry date, medical_expiry date, annual_review_expiry date,
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','inactive')),
 created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(recruiter_id, driver_name)
);
ALTER TABLE public.safety_driver_expiry ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.safety_driver_expiry FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS public.safety_incidents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,
 incident_date date NOT NULL, driver_name text NOT NULL CHECK(char_length(btrim(driver_name)) BETWEEN 1 AND 120),
 incident_type text NOT NULL CHECK(incident_type IN ('accident','roadside','violation','near_miss','other')),
 summary text NOT NULL CHECK(char_length(btrim(summary)) BETWEEN 3 AND 1000),
 follow_up_due date, status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
 created_by uuid, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.safety_incidents ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.safety_incidents FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.can_access_safety_records(_recruiter_id uuid,_write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND (
  public.is_recruiter_workspace_owner(_recruiter_id)
  OR public.current_user_has_recruiter_permission(_recruiter_id,'loads_update_status'::public.recruiter_workspace_permission)
  OR (NOT _write AND public.current_user_has_recruiter_permission(_recruiter_id,'loads_view'::public.recruiter_workspace_permission))
 );
$$;
REVOKE ALL ON FUNCTION public.can_access_safety_records(uuid,boolean) FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.list_safety_driver_expiry(_recruiter_id uuid)
RETURNS SETOF public.safety_driver_expiry LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.can_access_safety_records(_recruiter_id) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT * FROM public.safety_driver_expiry WHERE recruiter_id=_recruiter_id ORDER BY LEAST(COALESCE(cdl_expiry,'infinity'::date),COALESCE(medical_expiry,'infinity'::date)),driver_name LIMIT 500; END $$;
CREATE OR REPLACE FUNCTION public.upsert_safety_driver_expiry(_recruiter_id uuid,_id uuid,_driver_name text,_cdl_expiry date,_medical_expiry date,_annual_review_expiry date,_status text)
RETURNS public.safety_driver_expiry LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.safety_driver_expiry; BEGIN
 IF NOT public.can_access_safety_records(_recruiter_id,true) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF _id IS NULL THEN INSERT INTO public.safety_driver_expiry(recruiter_id,driver_name,cdl_expiry,medical_expiry,annual_review_expiry,status,created_by)
  VALUES(_recruiter_id,btrim(_driver_name),_cdl_expiry,_medical_expiry,_annual_review_expiry,_status,auth.uid()) RETURNING * INTO r;
 ELSE UPDATE public.safety_driver_expiry SET driver_name=btrim(_driver_name),cdl_expiry=_cdl_expiry,medical_expiry=_medical_expiry,annual_review_expiry=_annual_review_expiry,status=_status,updated_at=now()
  WHERE id=_id AND recruiter_id=_recruiter_id RETURNING * INTO r; END IF;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Record not found' USING ERRCODE='P0002'; END IF; RETURN r; END $$;
CREATE OR REPLACE FUNCTION public.delete_safety_driver_expiry(_recruiter_id uuid,_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.can_access_safety_records(_recruiter_id,true) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 DELETE FROM public.safety_driver_expiry WHERE id=_id AND recruiter_id=_recruiter_id; RETURN FOUND; END $$;
CREATE OR REPLACE FUNCTION public.list_safety_incidents(_recruiter_id uuid)
RETURNS SETOF public.safety_incidents LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
BEGIN IF NOT public.can_access_safety_records(_recruiter_id) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT * FROM public.safety_incidents WHERE recruiter_id=_recruiter_id ORDER BY status,incident_date DESC LIMIT 500; END $$;
CREATE OR REPLACE FUNCTION public.upsert_safety_incident(_recruiter_id uuid,_id uuid,_incident_date date,_driver_name text,_incident_type text,_summary text,_follow_up_due date,_status text)
RETURNS public.safety_incidents LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE r public.safety_incidents; BEGIN
 IF NOT public.can_access_safety_records(_recruiter_id,true) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 IF _id IS NULL THEN INSERT INTO public.safety_incidents(recruiter_id,incident_date,driver_name,incident_type,summary,follow_up_due,status,created_by)
  VALUES(_recruiter_id,_incident_date,btrim(_driver_name),_incident_type,btrim(_summary),_follow_up_due,_status,auth.uid()) RETURNING * INTO r;
 ELSE UPDATE public.safety_incidents SET incident_date=_incident_date,driver_name=btrim(_driver_name),incident_type=_incident_type,summary=btrim(_summary),follow_up_due=_follow_up_due,status=_status,updated_at=now()
  WHERE id=_id AND recruiter_id=_recruiter_id RETURNING * INTO r; END IF;
 IF r.id IS NULL THEN RAISE EXCEPTION 'Record not found' USING ERRCODE='P0002'; END IF; RETURN r; END $$;
REVOKE ALL ON FUNCTION public.list_safety_driver_expiry(uuid),public.upsert_safety_driver_expiry(uuid,uuid,text,date,date,date,text),public.delete_safety_driver_expiry(uuid,uuid),public.list_safety_incidents(uuid),public.upsert_safety_incident(uuid,uuid,date,text,text,text,date,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.list_safety_driver_expiry(uuid),public.upsert_safety_driver_expiry(uuid,uuid,text,date,date,date,text),public.delete_safety_driver_expiry(uuid,uuid),public.list_safety_incidents(uuid),public.upsert_safety_incident(uuid,uuid,date,text,text,text,date,text) TO authenticated;

CREATE TABLE IF NOT EXISTS public.safety_cancel_notes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),recruiter_id uuid NOT NULL REFERENCES public.recruiter_profiles(id) ON DELETE CASCADE,load_id uuid NOT NULL,reason text NOT NULL CHECK(char_length(btrim(reason)) BETWEEN 3 AND 500),created_by uuid,created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.safety_cancel_notes ENABLE ROW LEVEL SECURITY; REVOKE ALL ON public.safety_cancel_notes FROM PUBLIC,anon,authenticated;
CREATE OR REPLACE FUNCTION public.record_safety_cancel_note(_recruiter_id uuid,_load_id uuid,_reason text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE v uuid; BEGIN IF NOT public.can_access_safety_records(_recruiter_id,true) THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF; INSERT INTO public.safety_cancel_notes(recruiter_id,load_id,reason,created_by) VALUES(_recruiter_id,_load_id,btrim(_reason),auth.uid()) RETURNING id INTO v; RETURN v; END $$;
REVOKE ALL ON FUNCTION public.record_safety_cancel_note(uuid,uuid,text) FROM PUBLIC,anon; GRANT EXECUTE ON FUNCTION public.record_safety_cancel_note(uuid,uuid,text) TO authenticated;
