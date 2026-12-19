-- Group-first Telegram load lifecycle + first-access role discovery.
-- Bert lock Dec 18 2026. Additive only; canonical loads.status unchanged
-- (pending/en_route/completed/cancelled mirror), lifecycle_stage carries
-- the plain group buttons. Authorization is server-side on every action:
-- mapped driver for driver actions, loads_dispatch for cancel, safety
-- view/status/documents with no pay edit and no private money.

ALTER TABLE public.loads ADD COLUMN IF NOT EXISTS lifecycle_stage text NULL
  CHECK (lifecycle_stage IS NULL OR lifecycle_stage IN
    ('awaiting_accept','accepted','en_route','arrived_pickup','loaded',
     'arrived_delivery','delivered','pod_uploaded','rejected','cancelled'));
ALTER TABLE public.loads ADD COLUMN IF NOT EXISTS lifecycle_updated_at timestamptz NULL;

UPDATE public.loads SET lifecycle_stage = CASE
  WHEN status = 'cancelled' THEN 'cancelled'
  WHEN status = 'completed' THEN 'delivered'
  WHEN status = 'en_route' THEN 'en_route'
  WHEN driver_response_status = 'declined' THEN 'rejected'
  WHEN driver_response_status = 'accepted' THEN 'accepted'
  ELSE 'awaiting_accept' END
WHERE carrier_driver_relationship_id IS NOT NULL AND lifecycle_stage IS NULL;

-- Timeline: widen event vocabulary (who/when/what, append-only).
ALTER TABLE public.load_events DROP CONSTRAINT IF EXISTS load_events_event_type_check;
ALTER TABLE public.load_events ADD CONSTRAINT load_events_event_type_check
  CHECK (event_type IN ('created','status_changed','updated','confirmed',
    'accepted','rejected','cancelled','lifecycle','reminder','document',
    'detention','settlement'));

CREATE TABLE IF NOT EXISTS public.telegram_load_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id uuid NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('bol','pod','rate_confirmation','other')),
  status text NOT NULL DEFAULT 'pending_confirm'
    CHECK (status IN ('pending_confirm','confirmed','rejected')),
  telegram_chat_id bigint NOT NULL,
  telegram_message_id bigint NULL,
  telegram_file_id text NOT NULL,
  file_unique_id text NULL,
  caption text NULL,
  uploaded_by_user_id uuid NULL,
  uploaded_by_telegram_user_id bigint NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz NULL,
  UNIQUE (telegram_chat_id, telegram_file_id)
);
ALTER TABLE public.telegram_load_documents ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.telegram_load_documents TO service_role;
GRANT SELECT ON public.telegram_load_documents TO authenticated;
DROP POLICY IF EXISTS "Drivers read own load documents" ON public.telegram_load_documents;
CREATE POLICY "Drivers read own load documents" ON public.telegram_load_documents
  FOR SELECT TO authenticated USING (EXISTS (
    SELECT 1 FROM public.loads l WHERE l.id = load_id AND l.user_id = auth.uid()));

CREATE TABLE IF NOT EXISTS public.telegram_load_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id uuid NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  telegram_chat_id bigint NOT NULL,
  kind text NOT NULL CHECK (kind IN
    ('awaiting_accept','pickup_approaching','delivery_overdue','pod_missing')),
  pass integer NOT NULL DEFAULT 1 CHECK (pass IN (1,2)),
  due_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz NULL,
  escalated_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (load_id, kind, pass)
);
ALTER TABLE public.telegram_load_reminders ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.telegram_load_reminders TO service_role;

CREATE TABLE IF NOT EXISTS public.telegram_group_load_cards (
  telegram_chat_id bigint PRIMARY KEY,
  load_id uuid NOT NULL REFERENCES public.loads(id) ON DELETE CASCADE,
  pinned_message_id bigint NULL,
  last_card_message_id bigint NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.telegram_group_load_cards ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.telegram_group_load_cards TO service_role;

-- Active load for a mapped group + actor lanes. Service-role only.
CREATE OR REPLACE FUNCTION public.telegram_lifecycle_context(
  _telegram_chat_id bigint, _telegram_user_id bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _b public.telegram_chat_bindings%ROWTYPE; _actor uuid; _driver uuid;
  _load public.loads%ROWTYPE; _can_dispatch boolean := false; _safety boolean := false;
BEGIN
  SELECT * INTO _b FROM public.telegram_chat_bindings
   WHERE telegram_chat_id = _telegram_chat_id AND status = 'active';
  IF _b.id IS NULL OR _b.carrier_driver_relationship_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'unmapped_group');
  END IF;
  SELECT user_id INTO _actor FROM public.telegram_user_links
   WHERE telegram_user_id = _telegram_user_id AND status = 'active';
  SELECT driver_user_id INTO _driver FROM public.carrier_driver_relationships
   WHERE id = _b.carrier_driver_relationship_id AND status = 'active';
  SELECT * INTO _load FROM public.loads
   WHERE carrier_driver_relationship_id = _b.carrier_driver_relationship_id
     AND status IN ('pending','en_route')
   ORDER BY created_at DESC LIMIT 1;
  IF _actor IS NOT NULL AND _driver IS NOT NULL THEN
    PERFORM pg_catalog.set_config('request.jwt.claim.sub', _actor::text, true);
    _can_dispatch := public.current_user_can_dispatch_load_action(
      _b.recruiter_id, _b.carrier_driver_relationship_id, _driver, 'loads_dispatch');
    _safety := public.current_user_can_dispatch_load_action(
      _b.recruiter_id, _b.carrier_driver_relationship_id, _driver, 'loads_view')
      AND public.current_user_can_dispatch_load_action(
      _b.recruiter_id, _b.carrier_driver_relationship_id, _driver, 'loads_update_status')
      AND NOT _can_dispatch;
  END IF;
  RETURN jsonb_build_object('ok', true, 'recruiter_id', _b.recruiter_id,
    'relationship_id', _b.carrier_driver_relationship_id,
    'actor_user_id', _actor, 'driver_user_id', _driver,
    'is_driver', _actor IS NOT NULL AND _actor = _driver,
    'can_dispatch', _can_dispatch, 'is_safety', _safety,
    'load', CASE WHEN _load.id IS NULL THEN NULL ELSE jsonb_build_object(
      'id', _load.id, 'reference', _load.load_reference,
      'pickup', _load.pickup_location, 'dropoff', _load.dropoff_location,
      'pickup_date', _load.load_date, 'delivery_date', _load.dropoff_date,
      'stage', COALESCE(_load.lifecycle_stage, 'awaiting_accept'),
      'status', _load.status, 'created_at', _load.created_at) END);
END $function$;

-- One authorized lifecycle action. Returns result_code + fresh card payload.
CREATE OR REPLACE FUNCTION public.telegram_lifecycle_action(
  _telegram_chat_id bigint, _telegram_user_id bigint,
  _action text, _load_id uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _ctx jsonb; _load public.loads%ROWTYPE; _stage text; _next text;
  _mirror text; _actor uuid;
BEGIN
  _ctx := public.telegram_lifecycle_context(_telegram_chat_id, _telegram_user_id);
  IF NOT (_ctx->>'ok')::boolean THEN
    RETURN jsonb_build_object('result_code','lifecycle_unmapped');
  END IF;
  _actor := NULLIF(_ctx->>'actor_user_id','')::uuid;
  IF _load_id IS NOT NULL THEN
    SELECT * INTO _load FROM public.loads WHERE id = _load_id
      AND carrier_driver_relationship_id = (_ctx->>'relationship_id')::uuid
      FOR UPDATE;
  ELSE
    SELECT * INTO _load FROM public.loads
     WHERE carrier_driver_relationship_id = (_ctx->>'relationship_id')::uuid
       AND status IN ('pending','en_route')
     ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  END IF;
  IF _load.id IS NULL THEN
    RETURN jsonb_build_object('result_code','lifecycle_no_active_load','context',_ctx);
  END IF;
  _stage := COALESCE(_load.lifecycle_stage, 'awaiting_accept');
  IF _action = 'status' THEN
    RETURN jsonb_build_object('result_code','lifecycle_card','context',
      public.telegram_lifecycle_context(_telegram_chat_id,_telegram_user_id));
  END IF;
  -- Authorization lanes. Driver actions: mapped driver only. Cancel:
  -- dispatcher only. Safety may advance status, never accept/reject/cancel.
  IF _action = 'cancel' THEN
    IF NOT (_ctx->>'can_dispatch')::boolean THEN
      RETURN jsonb_build_object('result_code','lifecycle_denied');
    END IF;
  ELSIF _action IN ('accept','reject') THEN
    IF NOT (_ctx->>'is_driver')::boolean THEN
      RETURN jsonb_build_object('result_code','lifecycle_denied');
    END IF;
  ELSIF NOT ((_ctx->>'is_driver')::boolean OR (_ctx->>'is_safety')::boolean
             OR (_ctx->>'can_dispatch')::boolean) THEN
    RETURN jsonb_build_object('result_code','lifecycle_denied');
  END IF;
  _next := CASE
    WHEN _action='cancel' AND _stage NOT IN ('rejected','cancelled','delivered','pod_uploaded') THEN 'cancelled'
    WHEN _stage='awaiting_accept' AND _action='accept' THEN 'accepted'
    WHEN _stage='awaiting_accept' AND _action='reject' THEN 'rejected'
    WHEN _stage='accepted' AND _action='en_route' THEN 'en_route'
    WHEN _stage='en_route' AND _action='arrived_pickup' THEN 'arrived_pickup'
    WHEN _stage='arrived_pickup' AND _action='loaded' THEN 'loaded'
    WHEN _stage='loaded' AND _action='arrived_delivery' THEN 'arrived_delivery'
    WHEN _stage='arrived_delivery' AND _action='delivered' THEN 'delivered'
    WHEN _stage='delivered' AND _action='upload_pod' THEN 'pod_uploaded'
    ELSE NULL END;
  IF _next IS NULL THEN
    RETURN jsonb_build_object('result_code','lifecycle_wrong_stage','stage',_stage,
      'context', public.telegram_lifecycle_context(_telegram_chat_id,_telegram_user_id));
  END IF;
  _mirror := CASE WHEN _next IN ('cancelled','rejected') THEN 'cancelled'
    WHEN _next IN ('delivered','pod_uploaded') THEN 'completed'
    WHEN _next IN ('awaiting_accept','accepted') THEN 'pending' ELSE 'en_route' END;
  UPDATE public.loads SET lifecycle_stage = _next, lifecycle_updated_at = now(),
    status = _mirror,
    driver_response_status = CASE WHEN _next='accepted' THEN 'accepted'
      WHEN _next='rejected' THEN 'declined' ELSE driver_response_status END,
    driver_responded_at = CASE WHEN _next IN ('accepted','rejected')
      THEN now() ELSE driver_responded_at END,
    pod_submitted_date = CASE WHEN _next='pod_uploaded'
      THEN CURRENT_DATE ELSE pod_submitted_date END
   WHERE id = _load.id;
  INSERT INTO public.load_events (load_id, driver_user_id, recruiter_id,
    carrier_driver_relationship_id, actor_user_id, event_type, source_channel,
    from_status, to_status, metadata)
  VALUES (_load.id, _load.user_id, (_ctx->>'recruiter_id')::uuid,
    _load.carrier_driver_relationship_id, _actor,
    CASE WHEN _next IN ('accepted','rejected','cancelled') THEN _next ELSE 'lifecycle' END,
    'telegram', _load.status, _mirror,
    jsonb_build_object('from_stage',_stage,'to_stage',_next,'action',_action,
      'telegram_chat_id',_telegram_chat_id));
  RETURN jsonb_build_object('result_code','lifecycle_updated','stage',_next,
    'context', public.telegram_lifecycle_context(_telegram_chat_id,_telegram_user_id));
END $function$;

-- Photo/document dropped in the mapped group.
CREATE OR REPLACE FUNCTION public.telegram_lifecycle_document(
  _telegram_chat_id bigint, _telegram_user_id bigint, _message_id bigint,
  _file_id text, _file_unique_id text, _caption text, _kind text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _ctx jsonb; _load_id uuid; _doc public.telegram_load_documents%ROWTYPE;
BEGIN
  _ctx := public.telegram_lifecycle_context(_telegram_chat_id, _telegram_user_id);
  IF NOT (_ctx->>'ok')::boolean THEN
    RETURN jsonb_build_object('result_code','lifecycle_unmapped');
  END IF;
  IF NOT ((_ctx->>'is_driver')::boolean OR (_ctx->>'is_safety')::boolean
          OR (_ctx->>'can_dispatch')::boolean) THEN
    RETURN jsonb_build_object('result_code','lifecycle_denied');
  END IF;
  _load_id := NULLIF(_ctx->'load'->>'id','')::uuid;
  IF _load_id IS NULL THEN
    -- Delivered load may already be completed; attach POD to latest load.
    SELECT id INTO _load_id FROM public.loads
     WHERE carrier_driver_relationship_id = (_ctx->>'relationship_id')::uuid
       AND status = 'completed' ORDER BY updated_at DESC LIMIT 1;
  END IF;
  IF _load_id IS NULL OR _file_id IS NULL OR _file_id = '' THEN
    RETURN jsonb_build_object('result_code','lifecycle_no_active_load');
  END IF;
  INSERT INTO public.telegram_load_documents (load_id, kind, status,
    telegram_chat_id, telegram_message_id, telegram_file_id, file_unique_id,
    caption, uploaded_by_user_id, uploaded_by_telegram_user_id)
  VALUES (_load_id, COALESCE(NULLIF(_kind,''),'other'),
    CASE WHEN _kind IS NULL OR _kind='' THEN 'pending_confirm' ELSE 'confirmed' END,
    _telegram_chat_id, _message_id, _file_id, _file_unique_id, _caption,
    NULLIF(_ctx->>'actor_user_id','')::uuid, _telegram_user_id)
  ON CONFLICT (telegram_chat_id, telegram_file_id) DO NOTHING
  RETURNING * INTO _doc;
  IF _doc.id IS NULL THEN
    RETURN jsonb_build_object('result_code','document_duplicate','load_id',_load_id);
  END IF;
  INSERT INTO public.load_events (load_id, driver_user_id, recruiter_id,
    carrier_driver_relationship_id, actor_user_id, event_type, source_channel, metadata)
  SELECT _load_id, l.user_id, (_ctx->>'recruiter_id')::uuid,
    l.carrier_driver_relationship_id, NULLIF(_ctx->>'actor_user_id','')::uuid,
    'document','telegram',
    jsonb_build_object('document_id',_doc.id,'kind',_doc.kind,'status',_doc.status)
  FROM public.loads l WHERE l.id = _load_id;
  IF _doc.kind = 'pod' AND _doc.status = 'confirmed' THEN
    PERFORM public.telegram_lifecycle_action(
      _telegram_chat_id, _telegram_user_id, 'upload_pod', _load_id);
  END IF;
  RETURN jsonb_build_object('result_code',
    CASE WHEN _doc.status='pending_confirm' THEN 'document_needs_kind' ELSE 'document_attached' END,
    'document_id',_doc.id,'kind',_doc.kind,'load_id',_load_id,
    'context', public.telegram_lifecycle_context(_telegram_chat_id,_telegram_user_id));
END $function$;

-- Confirm document kind from bot buttons (BOL / POD / Other).
CREATE OR REPLACE FUNCTION public.telegram_lifecycle_document_kind(
  _telegram_chat_id bigint, _telegram_user_id bigint,
  _document_id uuid, _kind text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _ctx jsonb; _doc public.telegram_load_documents%ROWTYPE;
BEGIN
  _ctx := public.telegram_lifecycle_context(_telegram_chat_id, _telegram_user_id);
  IF NOT (_ctx->>'ok')::boolean OR NOT ((_ctx->>'is_driver')::boolean
      OR (_ctx->>'is_safety')::boolean OR (_ctx->>'can_dispatch')::boolean)
      OR _kind NOT IN ('bol','pod','rate_confirmation','other') THEN
    RETURN jsonb_build_object('result_code','lifecycle_denied');
  END IF;
  UPDATE public.telegram_load_documents
     SET kind = _kind, status = 'confirmed', decided_at = now()
   WHERE id = _document_id AND telegram_chat_id = _telegram_chat_id
     AND status = 'pending_confirm'
   RETURNING * INTO _doc;
  IF _doc.id IS NULL THEN
    RETURN jsonb_build_object('result_code','document_already_handled');
  END IF;
  IF _kind = 'pod' THEN
    PERFORM public.telegram_lifecycle_action(
      _telegram_chat_id, _telegram_user_id, 'upload_pod', _doc.load_id);
  END IF;
  RETURN jsonb_build_object('result_code','document_attached','kind',_kind,
    'load_id',_doc.load_id,
    'context', public.telegram_lifecycle_context(_telegram_chat_id,_telegram_user_id));
END $function$;

-- Reminder candidates (idempotent insert, pass 2 = dispatcher escalation).
CREATE OR REPLACE FUNCTION public.telegram_lifecycle_reminders_due()
RETURNS TABLE (reminder_id uuid, load_id uuid, telegram_chat_id bigint,
  kind text, pass integer, reference text, pickup text, dropoff text,
  pickup_date date, delivery_date date, stage text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog','public','auth'
AS $function$
BEGIN
  INSERT INTO public.telegram_load_reminders (load_id, telegram_chat_id, kind, pass)
  SELECT l.id, b.telegram_chat_id, k.kind, k.pass
  FROM public.loads l
  JOIN public.telegram_chat_bindings b
    ON b.carrier_driver_relationship_id = l.carrier_driver_relationship_id
   AND b.status = 'active'
  CROSS JOIN LATERAL (VALUES
    ('awaiting_accept', 1, COALESCE(l.lifecycle_stage,'awaiting_accept')='awaiting_accept'
       AND l.created_at <= now() - interval '15 minutes'),
    ('awaiting_accept', 2, COALESCE(l.lifecycle_stage,'awaiting_accept')='awaiting_accept'
       AND l.created_at <= now() - interval '45 minutes'),
    ('pickup_approaching', 1, COALESCE(l.lifecycle_stage,'awaiting_accept')
       IN ('awaiting_accept','accepted','en_route')
       AND now() >= (l.load_date + time '12:00') - interval '2 hours'),
    ('pickup_approaching', 2, COALESCE(l.lifecycle_stage,'awaiting_accept')
       IN ('awaiting_accept','accepted','en_route')
       AND now() >= (l.load_date + time '12:00') + interval '1 hour'),
    ('delivery_overdue', 1, l.dropoff_date IS NOT NULL
       AND COALESCE(l.lifecycle_stage,'') NOT IN ('delivered','pod_uploaded','rejected','cancelled')
       AND now() >= ((l.dropoff_date + 1) + time '12:00')),
    ('pod_missing', 1, l.lifecycle_stage='delivered'
       AND COALESCE(l.lifecycle_updated_at, l.updated_at) <= now() - interval '4 hours'),
    ('pod_missing', 2, l.lifecycle_stage='delivered'
       AND COALESCE(l.lifecycle_updated_at, l.updated_at) <= now() - interval '24 hours')
  ) AS k(kind, pass, due)
  WHERE l.carrier_driver_relationship_id IS NOT NULL AND k.due
  ON CONFLICT (load_id, kind, pass) DO NOTHING;

  RETURN QUERY
  SELECT r.id, r.load_id, r.telegram_chat_id, r.kind, r.pass,
    l.load_reference, l.pickup_location, l.dropoff_location,
    l.load_date, l.dropoff_date, COALESCE(l.lifecycle_stage,'awaiting_accept')
  FROM public.telegram_load_reminders r
  JOIN public.loads l ON l.id = r.load_id
  WHERE r.sent_at IS NULL
  ORDER BY r.created_at LIMIT 25;
END $function$;

CREATE OR REPLACE FUNCTION public.telegram_lifecycle_reminder_sent(_reminder_id uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
  UPDATE public.telegram_load_reminders
     SET sent_at = now(),
         escalated_at = CASE WHEN pass = 2 THEN now() ELSE escalated_at END
   WHERE id = _reminder_id AND sent_at IS NULL;
  INSERT INTO public.load_events (load_id, driver_user_id, recruiter_id,
    carrier_driver_relationship_id, event_type, source_channel, metadata)
  SELECT r.load_id, l.user_id, b.recruiter_id, l.carrier_driver_relationship_id,
    'reminder','telegram',
    jsonb_build_object('kind',r.kind,'pass',r.pass,'escalated',r.pass=2)
  FROM public.telegram_load_reminders r
  JOIN public.loads l ON l.id = r.load_id
  LEFT JOIN public.telegram_chat_bindings b
    ON b.telegram_chat_id = r.telegram_chat_id AND b.status='active'
  WHERE r.id = _reminder_id;
$function$;

CREATE OR REPLACE FUNCTION public.telegram_group_card_record(
  _telegram_chat_id bigint, _load_id uuid,
  _pinned_message_id bigint, _last_card_message_id bigint)
RETURNS void LANGUAGE sql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
  INSERT INTO public.telegram_group_load_cards
    (telegram_chat_id, load_id, pinned_message_id, last_card_message_id)
  VALUES (_telegram_chat_id, _load_id, _pinned_message_id, _last_card_message_id)
  ON CONFLICT (telegram_chat_id) DO UPDATE SET
    load_id = EXCLUDED.load_id,
    pinned_message_id = COALESCE(EXCLUDED.pinned_message_id,
      public.telegram_group_load_cards.pinned_message_id),
    last_card_message_id = COALESCE(EXCLUDED.last_card_message_id,
      public.telegram_group_load_cards.last_card_message_id),
    updated_at = now();
$function$;

-- Granted doors for first bot access. Never self-declared.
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
    'dispatcher', EXISTS (SELECT 1 FROM public.recruiter_members m
      JOIN public.recruiter_profiles rp ON rp.id=m.recruiter_id AND rp.status='active'
      WHERE m.member_user_id=_uid AND m.status='active'
        AND COALESCE((m.permissions->>'loads_dispatch')::boolean,false))
      OR EXISTS (SELECT 1 FROM public.recruiter_profiles
        WHERE owner_user_id=_uid AND status='active'),
    'recruiter', EXISTS (SELECT 1 FROM public.user_capabilities
        WHERE user_id=_uid AND capability='recruiter' AND status IN ('active','setup'))
      OR EXISTS (SELECT 1 FROM public.recruiter_profiles WHERE owner_user_id=_uid),
    'safety', EXISTS (SELECT 1 FROM public.recruiter_members m
      WHERE m.member_user_id=_uid AND m.status='active'
        AND COALESCE((m.permissions->>'loads_view')::boolean,false)
        AND COALESCE((m.permissions->>'loads_update_status')::boolean,false)
        AND NOT COALESCE((m.permissions->>'loads_dispatch')::boolean,false)),
    'assistant', EXISTS (SELECT 1 FROM public.driver_assistants
      WHERE assistant_user_id=_uid AND status='active'),
    'agency', EXISTS (SELECT 1 FROM public.agency_profiles WHERE owner_user_id=_uid)
      OR EXISTS (SELECT 1 FROM public.agency_members
        WHERE member_user_id=_uid AND status='active'));
END $function$;

REVOKE ALL ON FUNCTION public.telegram_lifecycle_context(bigint,bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.telegram_lifecycle_action(bigint,bigint,text,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.telegram_lifecycle_document(bigint,bigint,bigint,text,text,text,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.telegram_lifecycle_document_kind(bigint,bigint,uuid,text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.telegram_lifecycle_reminders_due() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.telegram_lifecycle_reminder_sent(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.telegram_group_card_record(bigint,uuid,bigint,bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.telegram_granted_doors(bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.telegram_lifecycle_context(bigint,bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.telegram_lifecycle_action(bigint,bigint,text,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.telegram_lifecycle_document(bigint,bigint,bigint,text,text,text,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.telegram_lifecycle_document_kind(bigint,bigint,uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.telegram_lifecycle_reminders_due() TO service_role;
GRANT EXECUTE ON FUNCTION public.telegram_lifecycle_reminder_sent(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.telegram_group_card_record(bigint,uuid,bigint,bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.telegram_granted_doors(bigint) TO service_role;

-- Driver Mini App / website lifecycle advance (own load only).
CREATE OR REPLACE FUNCTION public.driver_advance_lifecycle(_load_id uuid, _action text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
SET search_path TO 'pg_catalog','public','auth' AS $function$
DECLARE _load public.loads%ROWTYPE; _stage text; _next text; _mirror text;
BEGIN
  SELECT * INTO _load FROM public.loads
   WHERE id = _load_id AND user_id = auth.uid() FOR UPDATE;
  IF _load.id IS NULL THEN RETURN jsonb_build_object('result_code','denied'); END IF;
  _stage := COALESCE(_load.lifecycle_stage, 'awaiting_accept');
  _next := CASE
    WHEN _stage='awaiting_accept' AND _action='accept' THEN 'accepted'
    WHEN _stage='awaiting_accept' AND _action='reject' THEN 'rejected'
    WHEN _stage='accepted' AND _action='en_route' THEN 'en_route'
    WHEN _stage='en_route' AND _action='arrived_pickup' THEN 'arrived_pickup'
    WHEN _stage='arrived_pickup' AND _action='loaded' THEN 'loaded'
    WHEN _stage='loaded' AND _action='arrived_delivery' THEN 'arrived_delivery'
    WHEN _stage='arrived_delivery' AND _action='delivered' THEN 'delivered'
    WHEN _stage='delivered' AND _action='upload_pod' THEN 'pod_uploaded'
    ELSE NULL END;
  IF _next IS NULL THEN
    RETURN jsonb_build_object('result_code','wrong_stage','stage',_stage);
  END IF;
  _mirror := CASE WHEN _next='rejected' THEN 'cancelled'
    WHEN _next IN ('delivered','pod_uploaded') THEN 'completed'
    WHEN _next IN ('awaiting_accept','accepted') THEN 'pending' ELSE 'en_route' END;
  UPDATE public.loads SET lifecycle_stage=_next, lifecycle_updated_at=now(),
    status=_mirror,
    driver_response_status = CASE WHEN _next='accepted' THEN 'accepted'
      WHEN _next='rejected' THEN 'declined' ELSE driver_response_status END,
    driver_responded_at = CASE WHEN _next IN ('accepted','rejected')
      THEN now() ELSE driver_responded_at END
   WHERE id=_load.id;
  INSERT INTO public.load_events (load_id, driver_user_id, recruiter_id,
    carrier_driver_relationship_id, actor_user_id, event_type, source_channel,
    from_status, to_status, metadata)
  SELECT _load.id, _load.user_id, r.recruiter_id,
    _load.carrier_driver_relationship_id, auth.uid(),
    CASE WHEN _next IN ('accepted','rejected') THEN _next ELSE 'lifecycle' END,
    'web', _load.status, _mirror,
    jsonb_build_object('from_stage',_stage,'to_stage',_next,'action',_action)
  FROM (SELECT 1) x
  LEFT JOIN public.carrier_driver_relationships r
    ON r.id = _load.carrier_driver_relationship_id;
  RETURN jsonb_build_object('result_code','updated','stage',_next);
END $function$;
REVOKE ALL ON FUNCTION public.driver_advance_lifecycle(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.driver_advance_lifecycle(uuid,text) TO authenticated;
