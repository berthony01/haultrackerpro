-- HaulTrackerPro: Telegram dispatch group-to-driver mapping (Bert approved Dec 17, 2026).
-- Additive and idempotent. One active Telegram group per connected driver
-- (carrier_driver_relationships row); existing unmapped bindings keep working
-- with a NULL relationship. No table is dropped, no row is rewritten except
-- attaching a driver to a previously unmapped active binding on re-bind.

ALTER TABLE public.telegram_chat_bindings
  ADD COLUMN IF NOT EXISTS carrier_driver_relationship_id uuid
  REFERENCES public.carrier_driver_relationships(id) ON DELETE SET NULL;

ALTER TABLE public.telegram_dispatch_bind_tokens
  ADD COLUMN IF NOT EXISTS carrier_driver_relationship_id uuid
  REFERENCES public.carrier_driver_relationships(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS telegram_chat_bindings_active_relationship_unique
  ON public.telegram_chat_bindings (carrier_driver_relationship_id)
  WHERE status = 'active' AND carrier_driver_relationship_id IS NOT NULL;

-- Bind with an optional driver relationship. The 4-argument version below
-- delegates here with NULL so existing callers keep their exact behavior.
CREATE OR REPLACE FUNCTION public.telegram_bind_dispatch_chat(
  _telegram_user_id bigint,
  _telegram_chat_id bigint,
  _chat_type text,
  _recruiter_id uuid,
  _carrier_driver_relationship_id uuid
)
 RETURNS telegram_chat_bindings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
  _actor_user_id uuid;
  _existing public.telegram_chat_bindings%ROWTYPE;
  _row public.telegram_chat_bindings%ROWTYPE;
BEGIN
  IF _telegram_user_id IS NULL
     OR _telegram_user_id <= 0
     OR _telegram_chat_id IS NULL
     OR _telegram_chat_id = 0
     OR _recruiter_id IS NULL
     OR _chat_type IS NULL
     OR _chat_type NOT IN ('group', 'supergroup') THEN
    RAISE EXCEPTION 'telegram_bind_invalid_input';
  END IF;

  SELECT l.user_id INTO _actor_user_id
    FROM public.telegram_user_links l
   WHERE l.telegram_user_id = _telegram_user_id
     AND l.status = 'active';

  IF _actor_user_id IS NULL THEN
    RAISE EXCEPTION 'telegram_actor_not_linked';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.recruiter_profiles rp
    WHERE rp.id = _recruiter_id
      AND rp.status = 'active'
  ) THEN
    RAISE EXCEPTION 'telegram_workspace_not_available';
  END IF;

  PERFORM pg_catalog.set_config('request.jwt.claim.sub', _actor_user_id::text, true);

  IF NOT public.current_user_has_recruiter_permission(_recruiter_id, 'loads_dispatch') THEN
    RAISE EXCEPTION 'telegram_dispatch_not_authorized';
  END IF;

  IF _carrier_driver_relationship_id IS NOT NULL AND NOT EXISTS (
    SELECT 1
    FROM public.carrier_driver_relationships r
    WHERE r.id = _carrier_driver_relationship_id
      AND r.recruiter_id = _recruiter_id
      AND r.status = 'active'
  ) THEN
    RAISE EXCEPTION 'telegram_dispatch_driver_not_connected';
  END IF;

  SELECT * INTO _existing
    FROM public.telegram_chat_bindings b
   WHERE b.telegram_chat_id = _telegram_chat_id
     AND b.status = 'active'
   FOR UPDATE;

  IF FOUND THEN
    IF _existing.recruiter_id <> _recruiter_id OR _existing.chat_type <> _chat_type THEN
      RAISE EXCEPTION 'telegram_chat_already_bound';
    END IF;
    IF _carrier_driver_relationship_id IS NULL
       OR _existing.carrier_driver_relationship_id = _carrier_driver_relationship_id THEN
      RETURN _existing;
    END IF;
    IF _existing.carrier_driver_relationship_id IS NOT NULL THEN
      RAISE EXCEPTION 'telegram_chat_already_bound';
    END IF;
    -- Attach the driver to a previously unmapped group in the same workspace.
    IF EXISTS (
      SELECT 1 FROM public.telegram_chat_bindings b
       WHERE b.carrier_driver_relationship_id = _carrier_driver_relationship_id
         AND b.status = 'active'
         AND b.id <> _existing.id
    ) THEN
      RAISE EXCEPTION 'telegram_driver_group_already_connected';
    END IF;
    UPDATE public.telegram_chat_bindings b
       SET carrier_driver_relationship_id = _carrier_driver_relationship_id
     WHERE b.id = _existing.id
    RETURNING * INTO _row;
    RETURN _row;
  END IF;

  IF _carrier_driver_relationship_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.telegram_chat_bindings b
     WHERE b.carrier_driver_relationship_id = _carrier_driver_relationship_id
       AND b.status = 'active'
  ) THEN
    RAISE EXCEPTION 'telegram_driver_group_already_connected';
  END IF;

  INSERT INTO public.telegram_chat_bindings (
    telegram_chat_id, recruiter_id, chat_type, bound_by_user_id, status, bound_at, revoked_at,
    carrier_driver_relationship_id
  ) VALUES (
    _telegram_chat_id, _recruiter_id, _chat_type, _actor_user_id, 'active', now(), NULL,
    _carrier_driver_relationship_id
  )
  RETURNING * INTO _row;

  RETURN _row;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'telegram_chat_bind_conflict';
END;
$function$;

CREATE OR REPLACE FUNCTION public.telegram_bind_dispatch_chat(
  _telegram_user_id bigint,
  _telegram_chat_id bigint,
  _chat_type text,
  _recruiter_id uuid
)
 RETURNS telegram_chat_bindings
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
  SELECT public.telegram_bind_dispatch_chat(
    _telegram_user_id, _telegram_chat_id, _chat_type, _recruiter_id, NULL::uuid
  );
$function$;

-- Consume now carries the relationship stored on the token into the binding.
CREATE OR REPLACE FUNCTION public.consume_telegram_dispatch_bind_token(_telegram_user_id bigint, _telegram_chat_id bigint, _chat_type text, _raw_token text)
 RETURNS telegram_chat_bindings
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'extensions'
AS $function$
DECLARE
  _token_hash text;
  _token public.telegram_dispatch_bind_tokens%ROWTYPE;
  _binding public.telegram_chat_bindings%ROWTYPE;
BEGIN
  IF _telegram_user_id IS NULL
     OR _telegram_user_id <= 0
     OR _telegram_chat_id IS NULL
     OR _telegram_chat_id = 0
     OR _chat_type IS NULL
     OR _chat_type NOT IN ('group', 'supergroup') THEN
    RAISE EXCEPTION 'telegram_dispatch_bind_invalid_input';
  END IF;

  IF _raw_token IS NULL OR _raw_token !~ '^[0-9a-f]{64}$' THEN
    RAISE EXCEPTION 'telegram_dispatch_bind_token_invalid';
  END IF;

  _token_hash := encode(extensions.digest(_raw_token, 'sha256'), 'hex');

  SELECT * INTO _token
    FROM public.telegram_dispatch_bind_tokens t
   WHERE t.token_hash = _token_hash
     AND t.consumed_at IS NULL
     AND t.invalidated_at IS NULL
     AND t.expires_at > now()
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'telegram_dispatch_bind_token_invalid';
  END IF;

  _binding := public.telegram_bind_dispatch_chat(
    _telegram_user_id,
    _telegram_chat_id,
    _chat_type,
    _token.recruiter_id,
    _token.carrier_driver_relationship_id
  );

  UPDATE public.telegram_dispatch_bind_tokens t
     SET consumed_at = now()
   WHERE t.id = _token.id;

  RETURN _binding;
END;
$function$;

-- Issue a bind token for one connected driver. The existing 1-argument
-- function is untouched, so older clients keep working (unmapped group).
CREATE OR REPLACE FUNCTION public.issue_telegram_dispatch_bind_token(
  _recruiter_id uuid,
  _carrier_driver_relationship_id uuid
)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth', 'extensions'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _raw_token text;
  _token_hash text;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'telegram_not_authenticated';
  END IF;

  IF _recruiter_id IS NULL OR _carrier_driver_relationship_id IS NULL THEN
    RAISE EXCEPTION 'telegram_dispatch_bind_invalid_input';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.recruiter_profiles rp
    WHERE rp.id = _recruiter_id
      AND rp.status = 'active'
  ) THEN
    RAISE EXCEPTION 'telegram_workspace_not_available';
  END IF;

  IF NOT public.current_user_has_recruiter_permission(_recruiter_id, 'loads_dispatch') THEN
    RAISE EXCEPTION 'telegram_dispatch_not_authorized';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.carrier_driver_relationships r
    WHERE r.id = _carrier_driver_relationship_id
      AND r.recruiter_id = _recruiter_id
      AND r.status = 'active'
  ) THEN
    RAISE EXCEPTION 'telegram_dispatch_driver_not_connected';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.telegram_chat_bindings b
     WHERE b.carrier_driver_relationship_id = _carrier_driver_relationship_id
       AND b.status = 'active'
  ) THEN
    RAISE EXCEPTION 'telegram_driver_group_already_connected';
  END IF;

  UPDATE public.telegram_dispatch_bind_tokens t
     SET invalidated_at = now()
   WHERE t.recruiter_id = _recruiter_id
     AND t.issued_by_user_id = _uid
     AND t.consumed_at IS NULL
     AND t.invalidated_at IS NULL;

  _raw_token := encode(extensions.gen_random_bytes(32), 'hex');
  _token_hash := encode(extensions.digest(_raw_token, 'sha256'), 'hex');

  INSERT INTO public.telegram_dispatch_bind_tokens (
    recruiter_id, issued_by_user_id, token_hash, expires_at, carrier_driver_relationship_id
  ) VALUES (
    _recruiter_id, _uid, _token_hash, now() + interval '15 minutes',
    _carrier_driver_relationship_id
  );

  RETURN _raw_token;
END;
$function$;

-- Connected groups + connected drivers for Recruiter Settings. The telegram
-- tables have RLS enabled with zero client policies, so reads go through
-- this security definer RPC with the same loads_dispatch permission check.
CREATE OR REPLACE FUNCTION public.list_telegram_dispatch_groups(_recruiter_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _groups jsonb;
  _drivers jsonb;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'telegram_not_authenticated';
  END IF;
  IF _recruiter_id IS NULL THEN
    RAISE EXCEPTION 'telegram_dispatch_bind_invalid_input';
  END IF;
  IF NOT public.current_user_has_recruiter_permission(_recruiter_id, 'loads_dispatch') THEN
    RAISE EXCEPTION 'telegram_dispatch_not_authorized';
  END IF;

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'binding_id', b.id,
           'telegram_chat_id', b.telegram_chat_id::text,
           'chat_type', b.chat_type,
           'bound_at', b.bound_at,
           'relationship_id', b.carrier_driver_relationship_id,
           'driver_name', CASE WHEN b.carrier_driver_relationship_id IS NULL THEN NULL
                               ELSE coalesce(nullif(p.display_name, ''), 'Connected driver') END,
           'driver_connected', coalesce(r.status = 'active', false)
         ) ORDER BY b.bound_at DESC), '[]'::jsonb)
    INTO _groups
    FROM public.telegram_chat_bindings b
    LEFT JOIN public.carrier_driver_relationships r
      ON r.id = b.carrier_driver_relationship_id
    LEFT JOIN public.profiles p ON p.user_id = r.driver_user_id
   WHERE b.recruiter_id = _recruiter_id
     AND b.status = 'active';

  SELECT coalesce(jsonb_agg(jsonb_build_object(
           'relationship_id', r.id,
           'driver_name', coalesce(nullif(p.display_name, ''), 'Connected driver'),
           'has_group', EXISTS (
             SELECT 1 FROM public.telegram_chat_bindings b
              WHERE b.carrier_driver_relationship_id = r.id
                AND b.status = 'active'
           )
         ) ORDER BY coalesce(nullif(p.display_name, ''), 'Connected driver')), '[]'::jsonb)
    INTO _drivers
    FROM public.carrier_driver_relationships r
    LEFT JOIN public.profiles p ON p.user_id = r.driver_user_id
   WHERE r.recruiter_id = _recruiter_id
     AND r.status = 'active';

  RETURN jsonb_build_object('groups', _groups, 'drivers', _drivers);
END;
$function$;

-- Web unbind. The existing telegram_revoke_dispatch_chat derives its actor
-- from a Telegram user id and cannot be called from the website, so this
-- auth.uid() version applies the same permission check and history rule.
CREATE OR REPLACE FUNCTION public.revoke_telegram_dispatch_group(
  _recruiter_id uuid,
  _binding_id uuid
)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
  _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'telegram_not_authenticated';
  END IF;
  IF _recruiter_id IS NULL OR _binding_id IS NULL THEN
    RAISE EXCEPTION 'telegram_dispatch_bind_invalid_input';
  END IF;
  IF NOT public.current_user_has_recruiter_permission(_recruiter_id, 'loads_dispatch') THEN
    RAISE EXCEPTION 'telegram_dispatch_not_authorized';
  END IF;

  UPDATE public.telegram_chat_bindings b
     SET status = 'revoked',
         revoked_at = now()
   WHERE b.id = _binding_id
     AND b.recruiter_id = _recruiter_id
     AND b.status = 'active';

  RETURN FOUND;
END;
$function$;

-- Honest driver preselect for the dispatch form. When the Mini App carries
-- group context (telegram chat id), the group mapped to that chat wins.
-- Without group context, preselect only when the workspace has exactly one
-- mapped group, so the guess can never pick between drivers.
CREATE OR REPLACE FUNCTION public.telegram_dispatch_preselect(
  _recruiter_id uuid,
  _telegram_chat_id bigint DEFAULT NULL
)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'auth'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _relationship_id uuid;
  _driver_name text;
  _source text;
  _mapped_count integer;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'telegram_not_authenticated';
  END IF;
  IF _recruiter_id IS NULL THEN
    RAISE EXCEPTION 'telegram_dispatch_bind_invalid_input';
  END IF;
  IF NOT public.current_user_has_recruiter_permission(_recruiter_id, 'loads_dispatch') THEN
    RAISE EXCEPTION 'telegram_dispatch_not_authorized';
  END IF;

  IF _telegram_chat_id IS NOT NULL AND _telegram_chat_id <> 0 THEN
    SELECT b.carrier_driver_relationship_id,
           coalesce(nullif(p.display_name, ''), 'Connected driver')
      INTO _relationship_id, _driver_name
      FROM public.telegram_chat_bindings b
      JOIN public.carrier_driver_relationships r
        ON r.id = b.carrier_driver_relationship_id AND r.status = 'active'
      LEFT JOIN public.profiles p ON p.user_id = r.driver_user_id
     WHERE b.recruiter_id = _recruiter_id
       AND b.telegram_chat_id = _telegram_chat_id
       AND b.status = 'active'
       AND b.carrier_driver_relationship_id IS NOT NULL;
    IF _relationship_id IS NOT NULL THEN
      _source := 'group';
    END IF;
  END IF;

  IF _relationship_id IS NULL THEN
    SELECT count(*) INTO _mapped_count
      FROM public.telegram_chat_bindings b
      JOIN public.carrier_driver_relationships r
        ON r.id = b.carrier_driver_relationship_id AND r.status = 'active'
     WHERE b.recruiter_id = _recruiter_id
       AND b.status = 'active'
       AND b.carrier_driver_relationship_id IS NOT NULL;
    IF _mapped_count = 1 THEN
      SELECT b.carrier_driver_relationship_id,
             coalesce(nullif(p.display_name, ''), 'Connected driver')
        INTO _relationship_id, _driver_name
        FROM public.telegram_chat_bindings b
        JOIN public.carrier_driver_relationships r
          ON r.id = b.carrier_driver_relationship_id AND r.status = 'active'
        LEFT JOIN public.profiles p ON p.user_id = r.driver_user_id
       WHERE b.recruiter_id = _recruiter_id
         AND b.status = 'active'
         AND b.carrier_driver_relationship_id IS NOT NULL;
      _source := 'single_mapped';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'relationship_id', _relationship_id,
    'driver_name', _driver_name,
    'source', _source
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.issue_telegram_dispatch_bind_token(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_telegram_dispatch_groups(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.revoke_telegram_dispatch_group(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.telegram_dispatch_preselect(uuid, bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.issue_telegram_dispatch_bind_token(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.list_telegram_dispatch_groups(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.revoke_telegram_dispatch_group(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.telegram_dispatch_preselect(uuid, bigint) TO authenticated, service_role;

-- Teach the poll intake that the two new mapping rejections are a clean
-- bind_rejected outcome, not a poller error. Done by rewriting the live
-- definition in place so nothing else in the function can drift.
DO $do$
DECLARE
  _def text;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO _def
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.proname = 'telegram_process_bind_update';
  IF _def IS NULL THEN
    RAISE EXCEPTION 'telegram_process_bind_update missing';
  END IF;
  IF _def NOT LIKE '%telegram_driver_group_already_connected%' THEN
    _def := replace(
      _def,
      '''telegram_chat_bind_conflict''',
      '''telegram_chat_bind_conflict'', ''telegram_dispatch_driver_not_connected'', ''telegram_driver_group_already_connected'''
    );
    IF _def NOT LIKE '%telegram_driver_group_already_connected%' THEN
      RAISE EXCEPTION 'telegram_process_bind_update rewrite failed';
    END IF;
    EXECUTE _def;
  END IF;
END;
$do$;
