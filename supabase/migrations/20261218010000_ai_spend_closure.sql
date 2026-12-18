-- Batch 1 AI spend closure (Dec 18, 2026, Bert approved caps).
-- Additive only: ai_usage ledger, monthly budget circuit breaker config,
-- reserve/finalize RPCs, and a user-keyed recruiter resolver covering
-- owner + staff (mirrors telegram_resolve_recruiter_actor permission logic).
-- No prompt/reply bodies are stored. Service-role only.
BEGIN;

CREATE TABLE IF NOT EXISTS public.ai_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  workspace_id uuid,
  feature text NOT NULL,
  usage_day date NOT NULL DEFAULT (now() AT TIME ZONE 'utc')::date,
  input_chars integer NOT NULL DEFAULT 0 CHECK (input_chars >= 0),
  model text,
  status text NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'completed', 'failed')),
  idempotency_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finalized_at timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_usage_idempotency_uidx
  ON public.ai_usage (user_id, feature, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ai_usage_user_feature_day_idx
  ON public.ai_usage (user_id, feature, usage_day);
CREATE INDEX IF NOT EXISTS ai_usage_workspace_feature_day_idx
  ON public.ai_usage (workspace_id, feature, usage_day)
  WHERE workspace_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ai_usage_created_idx ON public.ai_usage (created_at);
ALTER TABLE public.ai_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_usage FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_usage TO service_role;

CREATE TABLE IF NOT EXISTS public.ai_budget_config (
  id integer PRIMARY KEY CHECK (id = 1),
  monthly_call_ceiling integer NOT NULL DEFAULT 5000 CHECK (monthly_call_ceiling > 0),
  alert_threshold_pct integer NOT NULL DEFAULT 80 CHECK (alert_threshold_pct BETWEEN 1 AND 100),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.ai_budget_config (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.ai_budget_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_budget_config FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.ai_budget_config TO service_role;

-- Reserve-then-call: atomic daily cap (per workspace when given, else per
-- user) + monthly budget circuit breaker. At 100% of ceiling the caller
-- must fall back to deterministic; alert_80 flags the 80% crossing.
CREATE OR REPLACE FUNCTION public.ai_reserve_usage(
  _user_id uuid,
  _workspace_id uuid,
  _feature text,
  _daily_cap integer,
  _input_chars integer,
  _model text,
  _idempotency_key text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $$
DECLARE
  _day date := (now() AT TIME ZONE 'utc')::date;
  _day_used integer;
  _month_used integer;
  _ceiling integer;
  _alert_pct integer;
  _existing public.ai_usage%ROWTYPE;
  _id uuid;
BEGIN
  IF _user_id IS NULL OR _feature IS NULL OR _daily_cap IS NULL OR _daily_cap <= 0 THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'invalid_request');
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      COALESCE(_workspace_id, _user_id)::text || ':' || _feature || ':' || _day::text, 0));

  IF _idempotency_key IS NOT NULL THEN
    SELECT * INTO _existing FROM public.ai_usage
     WHERE user_id = _user_id AND feature = _feature
       AND idempotency_key = _idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object('allowed', false, 'reason', 'duplicate',
        'duplicate', true, 'usage_id', _existing.id);
    END IF;
  END IF;

  SELECT monthly_call_ceiling, alert_threshold_pct INTO _ceiling, _alert_pct
    FROM public.ai_budget_config WHERE id = 1;
  _ceiling := COALESCE(_ceiling, 5000);
  _alert_pct := COALESCE(_alert_pct, 80);

  SELECT count(*)::integer INTO _month_used FROM public.ai_usage
   WHERE created_at >= date_trunc('month', now() AT TIME ZONE 'utc') AT TIME ZONE 'utc'
     AND status IN ('reserved', 'completed');
  IF _month_used >= _ceiling THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'budget_exhausted',
      'month_used', _month_used, 'month_ceiling', _ceiling, 'alert_80', true);
  END IF;

  IF _workspace_id IS NOT NULL THEN
    SELECT count(*)::integer INTO _day_used FROM public.ai_usage
     WHERE workspace_id = _workspace_id AND feature = _feature
       AND usage_day = _day AND status IN ('reserved', 'completed');
  ELSE
    SELECT count(*)::integer INTO _day_used FROM public.ai_usage
     WHERE user_id = _user_id AND feature = _feature
       AND usage_day = _day AND status IN ('reserved', 'completed');
  END IF;
  IF _day_used >= _daily_cap THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'daily_cap',
      'day_used', _day_used, 'month_used', _month_used, 'month_ceiling', _ceiling);
  END IF;

  INSERT INTO public.ai_usage (user_id, workspace_id, feature, usage_day,
    input_chars, model, status, idempotency_key)
  VALUES (_user_id, _workspace_id, _feature, _day,
    GREATEST(COALESCE(_input_chars, 0), 0), _model, 'reserved', _idempotency_key)
  RETURNING id INTO _id;

  RETURN jsonb_build_object('allowed', true, 'usage_id', _id,
    'day_used', _day_used + 1, 'month_used', _month_used + 1,
    'month_ceiling', _ceiling,
    'alert_80', (_month_used + 1) * 100 >= _ceiling * _alert_pct);
END;
$$;
REVOKE ALL ON FUNCTION public.ai_reserve_usage(uuid, uuid, text, integer, integer, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_reserve_usage(uuid, uuid, text, integer, integer, text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.ai_finalize_usage(_usage_id uuid, _status text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public'
AS $$
BEGIN
  IF _status NOT IN ('completed', 'failed') THEN RETURN false; END IF;
  UPDATE public.ai_usage
     SET status = _status, finalized_at = now()
   WHERE id = _usage_id AND status = 'reserved';
  RETURN FOUND;
END;
$$;
REVOKE ALL ON FUNCTION public.ai_finalize_usage(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_finalize_usage(uuid, text) TO service_role;

-- User-keyed recruiter resolver: same permission logic as
-- telegram_resolve_recruiter_actor, without requiring a Telegram link.
-- Covers workspace owner and active staff with opportunities permissions.
CREATE OR REPLACE FUNCTION public.resolve_recruiter_actor_for_user(_user_id uuid)
RETURNS TABLE(
  recruiter_id uuid,
  workspace_name text,
  role text,
  can_manage_opportunities boolean,
  active_opportunity_count integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog', 'public', 'auth'
AS $$
BEGIN
  IF _user_id IS NULL THEN
    RETURN;
  END IF;
  PERFORM pg_catalog.set_config('request.jwt.claim.sub', _user_id::text, true);
  RETURN QUERY
  SELECT
    rp.id,
    rp.company_name,
    CASE WHEN rp.user_id = _user_id THEN 'owner' ELSE m.role::text END,
    (
      public.recruiter_profile_can_manage_opportunities(rp.id)
      AND public.current_user_has_recruiter_permission(rp.id, 'opportunities_create')
    ),
    (
      SELECT count(*)::integer
        FROM public.opportunities o
       WHERE o.recruiter_id = rp.id
         AND o.status = 'active'
    )
  FROM public.recruiter_profiles rp
  LEFT JOIN public.recruiter_members m
    ON m.recruiter_id = rp.id
   AND m.member_user_id = _user_id
   AND m.status = 'active'
  WHERE rp.status = 'active'
    AND (
      rp.user_id = _user_id
      OR (
        m.id IS NOT NULL
        AND public.current_user_has_recruiter_permission(rp.id, 'opportunities_view')
      )
    )
  ORDER BY rp.company_name, rp.id;
END;
$$;
REVOKE ALL ON FUNCTION public.resolve_recruiter_actor_for_user(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_recruiter_actor_for_user(uuid) TO service_role;

COMMIT;
