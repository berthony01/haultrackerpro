-- Facility Memory (Bert lock Dec 18 2026). Company-private verified-visit
-- ratings. No public/aggregate sharing in this phase.
CREATE TABLE IF NOT EXISTS public.facility_memory (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id uuid NOT NULL UNIQUE REFERENCES public.loads(id) ON DELETE CASCADE,
  driver_user_id uuid NOT NULL,
  recruiter_id uuid NULL,
  facility_key text NOT NULL,
  facility_label text NOT NULL,
  rating integer NULL CHECK (rating IS NULL OR rating BETWEEN 1 AND 5),
  tags text[] NOT NULL DEFAULT '{}',
  note text NULL CHECK (note IS NULL OR char_length(note) <= 500),
  dont_send_again boolean NOT NULL DEFAULT false,
  verified_visit boolean NOT NULL DEFAULT true,
  moderation_status text NOT NULL DEFAULT 'visible' CHECK (moderation_status IN ('visible','hidden','flagged')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.facility_memory ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.facility_memory TO service_role;
GRANT SELECT ON public.facility_memory TO authenticated;
DROP POLICY IF EXISTS "Driver reads own facility memory" ON public.facility_memory;
CREATE POLICY "Driver reads own facility memory" ON public.facility_memory
  FOR SELECT TO authenticated USING (driver_user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.driver_save_facility_memory(
  _load_id uuid, _rating integer, _tags text[], _note text, _dont_send_again boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public','auth' AS $f$
DECLARE _load public.loads%ROWTYPE; _recruiter uuid; _allowed text[] := ARRAY['parking','restroom','long_wait','rude_staff','safety_concern','hard_checkin','no_parking','good_experience'];
BEGIN
  SELECT * INTO _load FROM public.loads WHERE id=_load_id AND user_id=auth.uid();
  IF _load.id IS NULL THEN RETURN jsonb_build_object('ok',false,'reason','not_your_load'); END IF;
  IF _load.status <> 'completed' AND COALESCE(_load.lifecycle_stage,'') NOT IN ('delivered','pod_uploaded') THEN
    RETURN jsonb_build_object('ok',false,'reason','not_delivered'); END IF;
  IF _rating IS NOT NULL AND (_rating < 1 OR _rating > 5) THEN RETURN jsonb_build_object('ok',false,'reason','bad_rating'); END IF;
  IF EXISTS (SELECT 1 FROM unnest(COALESCE(_tags,'{}')) t WHERE t <> ALL(_allowed)) THEN
    RETURN jsonb_build_object('ok',false,'reason','bad_tag'); END IF;
  SELECT recruiter_id INTO _recruiter FROM public.carrier_driver_relationships WHERE id=_load.carrier_driver_relationship_id;
  INSERT INTO public.facility_memory(load_id,driver_user_id,recruiter_id,facility_key,facility_label,rating,tags,note,dont_send_again)
  VALUES (_load_id,auth.uid(),_recruiter,lower(trim(_load.dropoff_location)),_load.dropoff_location,_rating,COALESCE(_tags,'{}'),nullif(trim(COALESCE(_note,'')),''),COALESCE(_dont_send_again,false))
  ON CONFLICT (load_id) DO UPDATE SET rating=EXCLUDED.rating,tags=EXCLUDED.tags,note=EXCLUDED.note,
    dont_send_again=EXCLUDED.dont_send_again,updated_at=now();
  RETURN jsonb_build_object('ok',true);
END $f$;
REVOKE ALL ON FUNCTION public.driver_save_facility_memory(uuid,integer,text[],text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.driver_save_facility_memory(uuid,integer,text[],text,boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.dispatcher_facility_warnings(_recruiter_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public','auth' AS $f$
BEGIN
  IF NOT public.locked_batch_b1_can_view_dispatch(_recruiter_id) THEN
    RETURN jsonb_build_object('ok',false,'reason','no_permission'); END IF;
  RETURN jsonb_build_object('ok',true,'warnings',COALESCE((
    SELECT jsonb_agg(jsonb_build_object('facility',facility_label,'rating',rating,'tags',tags,
      'dont_send_again',dont_send_again,'driver_user_id',driver_user_id,'created_at',created_at) ORDER BY created_at DESC)
    FROM public.facility_memory WHERE recruiter_id=_recruiter_id AND moderation_status='visible'
      AND (dont_send_again OR rating <= 2 OR tags && ARRAY['safety_concern','long_wait','no_parking'])
  ),'[]'::jsonb));
END $f$;
REVOKE ALL ON FUNCTION public.dispatcher_facility_warnings(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.dispatcher_facility_warnings(uuid) TO authenticated, service_role;
