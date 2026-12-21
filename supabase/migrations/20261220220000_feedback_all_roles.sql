-- Feedback for all roles (Dec 20, 2026). Additive only.
-- Deploy order: frontend first (new client retries, then falls back to the
-- legacy insert while submit_feedback is missing), then this migration,
-- then the edge functions promptly. Bug rows submitted in the gap are
-- covered by the daily digest (alert_sent_at stays null), never buried.
-- After this migration, direct INSERT into feedback_responses is revoked for
-- authenticated users; submit_feedback (server-validated) is the only path.
-- Internal status/notes/reply live in feedback_admin_state, which has no
-- user-facing policies and no grants to anon/authenticated, so a user's own
-- data export can never leak admin notes. Screenshot attachments are
-- deliberately deferred (no storage bucket in this change).

BEGIN;

-- 1. Source columns on the user-owned row (safe for the user to read/export).
ALTER TABLE public.feedback_responses
  ADD COLUMN IF NOT EXISTS source_role text,
  ADD COLUMN IF NOT EXISTS source_channel text,
  ADD COLUMN IF NOT EXISTS source_workspace_id uuid,
  ADD COLUMN IF NOT EXISTS source_company_name text,
  ADD COLUMN IF NOT EXISTS source_page text,
  ADD COLUMN IF NOT EXISTS app_version text,
  ADD COLUMN IF NOT EXISTS device_class text,
  ADD COLUMN IF NOT EXISTS reply_email text,
  ADD COLUMN IF NOT EXISTS source_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS idempotency_key text;

-- Unify the legacy milestone bug value into the bug category.
UPDATE public.feedback_responses SET category = 'bug'
 WHERE category = 'found_bug' OR (category IS NULL AND response = 'found_bug');

-- DB checks for every new row. NOT VALID so unknown legacy rows cannot block
-- the migration; the checks still enforce all inserts/updates from now on.
DO $$ BEGIN
  ALTER TABLE public.feedback_responses ADD CONSTRAINT feedback_category_check
    CHECK (category IS NULL OR category IN
      ('bug','suggestion','question','billing','other','great','needs_improvement')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.feedback_responses ADD CONSTRAINT feedback_response_length_check
    CHECK (char_length(btrim(response)) BETWEEN 1 AND 2000) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.feedback_responses ADD CONSTRAINT feedback_source_role_check
    CHECK (source_role IS NULL OR source_role IN
      ('driver','recruiter','dispatcher','safety','assistant','agency','unknown')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.feedback_responses ADD CONSTRAINT feedback_source_channel_check
    CHECK (source_channel IS NULL OR source_channel IN ('web','telegram')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE UNIQUE INDEX IF NOT EXISTS feedback_idempotency_idx
  ON public.feedback_responses (user_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS feedback_created_idx
  ON public.feedback_responses (created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS feedback_source_role_idx
  ON public.feedback_responses (source_role, created_at DESC);

-- 2. Admin-only workflow state. Never user-readable.
CREATE TABLE IF NOT EXISTS public.feedback_admin_state (
  feedback_id uuid PRIMARY KEY REFERENCES public.feedback_responses(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'new'
    CHECK (status IN ('new','read','replied','resolved')),
  admin_notes text,
  admin_reply text,
  replied_at timestamptz,
  replied_by uuid,
  read_at timestamptz,
  resolved_at timestamptz,
  alert_sent_at timestamptz,
  digest_sent_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
ALTER TABLE public.feedback_admin_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.feedback_admin_state FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.feedback_admin_state TO service_role;
CREATE INDEX IF NOT EXISTS feedback_admin_state_status_idx
  ON public.feedback_admin_state (status);
CREATE INDEX IF NOT EXISTS feedback_admin_state_digest_idx
  ON public.feedback_admin_state (digest_sent_at) WHERE digest_sent_at IS NULL;

-- Legacy rows from before this migration's timestamp are already-seen
-- history, not a flood of new unread items, and are never
-- alerted/digested retroactively. Rows at/after the migration timestamp
-- arrived during the deploy window through the legacy fallback: nobody
-- has seen them and no alert fired, so they start 'new' with
-- alert/digest null and the digest surfaces them (bugs included).
INSERT INTO public.feedback_admin_state (feedback_id, status, read_at, alert_sent_at, digest_sent_at)
SELECT id,
       CASE WHEN created_at < '2026-12-20 22:00:00+00'::timestamptz THEN 'read' ELSE 'new' END,
       CASE WHEN created_at < '2026-12-20 22:00:00+00'::timestamptz THEN now() END,
       CASE WHEN created_at < '2026-12-20 22:00:00+00'::timestamptz THEN now() END,
       CASE WHEN created_at < '2026-12-20 22:00:00+00'::timestamptz THEN now() END
  FROM public.feedback_responses
ON CONFLICT (feedback_id) DO NOTHING;

-- 3. New rows get admin state + a private bug alert (minimal: no message
-- body and no sender email in the alert; details stay in Admin).
CREATE OR REPLACE FUNCTION public.feedback_after_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _secret text;
BEGIN
  INSERT INTO public.feedback_admin_state (feedback_id, status)
  VALUES (NEW.id, 'new')
  ON CONFLICT (feedback_id) DO NOTHING;

  IF NEW.category = 'bug' THEN
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
        SELECT decrypted_secret INTO _secret
          FROM vault.decrypted_secrets WHERE name = 'internal_function_secret' LIMIT 1;
        IF _secret IS NOT NULL AND _secret <> '' THEN
          PERFORM net.http_post(
            url := 'https://pngptztxwbtozwxrtbwo.supabase.co/functions/v1/feedback-notify',
            headers := jsonb_build_object(
              'Content-Type', 'application/json',
              'x-internal-secret', _secret
            ),
            body := jsonb_build_object('mode', 'alert', 'feedback_id', NEW.id)
          );
        END IF;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Alerting must never block or lose the feedback itself. The daily
      -- digest picks up bug rows whose alert never went out.
      NULL;
    END;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.feedback_after_insert() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_feedback_after_insert ON public.feedback_responses;
CREATE TRIGGER trg_feedback_after_insert
  AFTER INSERT ON public.feedback_responses
  FOR EACH ROW EXECUTE FUNCTION public.feedback_after_insert();

-- 4. Server-validated submission. The client role/company is only a hint:
-- role and company are re-derived from capabilities/memberships here.
CREATE OR REPLACE FUNCTION public.submit_feedback(
  _category text,
  _message text,
  _source_role_hint text DEFAULT 'driver',
  _source_channel text DEFAULT 'web',
  _workspace_id uuid DEFAULT NULL,
  _page text DEFAULT NULL,
  _app_version text DEFAULT NULL,
  _device_class text DEFAULT NULL,
  _idempotency_key text DEFAULT NULL,
  _loads_count integer DEFAULT 0
)
RETURNS TABLE (id uuid, duplicate boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
  _category text := lower(btrim(COALESCE(_category, '')));
  _message text := btrim(COALESCE(_message, ''));
  _hint text := lower(btrim(COALESCE(_source_role_hint, 'driver')));
  _channel text := CASE WHEN _source_channel = 'telegram' THEN 'telegram' ELSE 'web' END;
  _role text := 'unknown';
  _company text := NULL;
  _workspace uuid := NULL;
  _verified boolean := false;
  _existing uuid;
  _page_clean text;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'Sign in to send feedback.' USING ERRCODE = '42501';
  END IF;
  IF _category = 'found_bug' THEN _category := 'bug'; END IF;
  IF _category NOT IN ('bug','suggestion','question','billing','other','great','needs_improvement') THEN
    RAISE EXCEPTION 'Choose a feedback category.' USING ERRCODE = '22023';
  END IF;
  IF char_length(_message) < 1 OR char_length(_message) > 1000 THEN
    RAISE EXCEPTION 'Feedback message must be 1 to 1000 characters.' USING ERRCODE = '22023';
  END IF;

  -- Idempotent retry: same key returns the original row, never a copy.
  IF _idempotency_key IS NOT NULL AND btrim(_idempotency_key) <> '' THEN
    SELECT f.id INTO _existing FROM public.feedback_responses f
     WHERE f.user_id = _uid AND f.idempotency_key = left(btrim(_idempotency_key), 80);
    IF _existing IS NOT NULL THEN
      RETURN QUERY SELECT _existing, true; RETURN;
    END IF;
  END IF;

  -- Rate limit + exact-duplicate dedupe (double taps, retry storms).
  IF (SELECT count(*) FROM public.feedback_responses f
       WHERE f.user_id = _uid AND f.created_at > now() - interval '1 hour') >= 10 THEN
    RAISE EXCEPTION 'Too many feedback messages in the last hour. Please wait and try again.'
      USING ERRCODE = '54000';
  END IF;
  SELECT f.id INTO _existing FROM public.feedback_responses f
   WHERE f.user_id = _uid AND f.category = _category AND f.response = _message
     AND f.created_at > now() - interval '5 minutes'
   ORDER BY f.created_at DESC LIMIT 1;
  IF _existing IS NOT NULL THEN
    RETURN QUERY SELECT _existing, true; RETURN;
  END IF;

  -- Role/company derivation. A hint that cannot be verified is stored as
  -- unknown/unverified, never trusted as typed. Channel, app version,
  -- device and page are device-reported and unverified by design;
  -- source_verified covers only the role/company derived here.
  -- Permission checks use exact jsonb booleans (a truthy string or number
  -- in the map grants nothing).
  IF _hint = 'driver' THEN
    -- Active driver capability only. Self-declared intent
    -- (profiles.intended_role) alone never verifies a driver.
    IF EXISTS (SELECT 1 FROM public.user_capabilities uc
                WHERE uc.user_id = _uid AND uc.capability = 'driver' AND uc.status = 'active') THEN
      _role := 'driver'; _verified := true;
    END IF;
  ELSIF _hint IN ('recruiter','dispatcher','safety') THEN
    -- Qualifying workspaces for the hint:
    --   recruiter:  the named workspace as owner with an ACTIVE recruiter
    --               capability, or as an active member of that workspace;
    --               with no workspace named, owner + active capability
    --               only (a member must name their workspace).
    --   dispatcher: workspace owner, or active member whose permissions
    --               include loads_dispatch exactly. Status-only or
    --               view-only seats are not dispatchers.
    --   safety:     workspace owner, or active member matching the
    --               Safety preset distinctly: loads_view +
    --               loads_update_status, and none of the never-grants
    --               (dispatch, settlements, reports_export, team_manage).
    -- Pending invites verify nothing for any role.
    DECLARE
      _matches integer;
    BEGIN
      SELECT count(*) INTO _matches
        FROM public.recruiter_profiles rp
       WHERE (_workspace_id IS NULL OR rp.id = _workspace_id)
         AND CASE
           WHEN rp.user_id = _uid THEN
             _hint <> 'recruiter' OR EXISTS (
               SELECT 1 FROM public.user_capabilities uc
                WHERE uc.user_id = _uid AND uc.capability = 'recruiter'
                  AND uc.status = 'active')
           WHEN _workspace_id IS NULL THEN false
           ELSE EXISTS (
             SELECT 1 FROM public.recruiter_members m
              WHERE m.recruiter_id = rp.id AND m.member_user_id = _uid
                AND m.status = 'active'
                AND CASE _hint
                  WHEN 'recruiter' THEN true
                  WHEN 'dispatcher' THEN
                    m.permissions->'loads_dispatch' = 'true'::jsonb
                  WHEN 'safety' THEN
                    m.permissions->'loads_view' = 'true'::jsonb
                    AND m.permissions->'loads_update_status' = 'true'::jsonb
                    AND COALESCE(m.permissions->'loads_dispatch', 'false'::jsonb) <> 'true'::jsonb
                    AND COALESCE(m.permissions->'settlements_view', 'false'::jsonb) <> 'true'::jsonb
                    AND COALESCE(m.permissions->'settlements_prepare', 'false'::jsonb) <> 'true'::jsonb
                    AND COALESCE(m.permissions->'settlements_finalize', 'false'::jsonb) <> 'true'::jsonb
                    AND COALESCE(m.permissions->'reports_export', 'false'::jsonb) <> 'true'::jsonb
                    AND COALESCE(m.permissions->'team_manage', 'false'::jsonb) <> 'true'::jsonb
                END)
         END;
      IF _matches = 1 THEN
        SELECT rp.id, rp.company_name INTO _workspace, _company
            FROM public.recruiter_profiles rp
         WHERE (_workspace_id IS NULL OR rp.id = _workspace_id)
           AND CASE
             WHEN rp.user_id = _uid THEN
               _hint <> 'recruiter' OR EXISTS (
                 SELECT 1 FROM public.user_capabilities uc
                  WHERE uc.user_id = _uid AND uc.capability = 'recruiter'
                    AND uc.status = 'active')
             WHEN _workspace_id IS NULL THEN false
             ELSE EXISTS (
               SELECT 1 FROM public.recruiter_members m
                WHERE m.recruiter_id = rp.id AND m.member_user_id = _uid
                  AND m.status = 'active'
                  AND CASE _hint
                    WHEN 'recruiter' THEN true
                    WHEN 'dispatcher' THEN
                      m.permissions->'loads_dispatch' = 'true'::jsonb
                    WHEN 'safety' THEN
                      m.permissions->'loads_view' = 'true'::jsonb
                      AND m.permissions->'loads_update_status' = 'true'::jsonb
                      AND COALESCE(m.permissions->'loads_dispatch', 'false'::jsonb) <> 'true'::jsonb
                      AND COALESCE(m.permissions->'settlements_view', 'false'::jsonb) <> 'true'::jsonb
                      AND COALESCE(m.permissions->'settlements_prepare', 'false'::jsonb) <> 'true'::jsonb
                      AND COALESCE(m.permissions->'settlements_finalize', 'false'::jsonb) <> 'true'::jsonb
                      AND COALESCE(m.permissions->'reports_export', 'false'::jsonb) <> 'true'::jsonb
                      AND COALESCE(m.permissions->'team_manage', 'false'::jsonb) <> 'true'::jsonb
                  END)
           END;
        _role := _hint; _verified := true;
      ELSIF _matches > 1 THEN
        -- Ambiguous company: the role is verified, but no arbitrary
        -- LIMIT 1 company is attached.
        _role := _hint; _verified := true; _workspace := NULL; _company := NULL;
      ELSE
        _workspace := NULL; _company := NULL;
      END IF;
    END;
  ELSIF _hint = 'assistant' THEN
    -- Active, unexpired assistant grant only. A pending invite (even one
    -- addressed to this account's email) verifies nothing.
    IF EXISTS (SELECT 1 FROM public.driver_assistants da
                WHERE da.assistant_user_id = _uid AND da.status = 'active'
                  AND (da.expires_at IS NULL OR da.expires_at > now())) THEN
      _role := 'assistant'; _verified := true;
      -- Company name only when the assistant also belongs to that agency;
      -- the assisted driver's identity is never attached.
      IF _workspace_id IS NOT NULL THEN
        SELECT ap.id, ap.name INTO _workspace, _company
          FROM public.agency_profiles ap
         WHERE ap.id = _workspace_id
           AND (ap.owner_user_id = _uid OR EXISTS (
             SELECT 1 FROM public.agency_members am
              WHERE am.agency_id = ap.id AND am.member_user_id = _uid AND am.status = 'active'));
        IF _workspace IS NULL THEN _company := NULL; END IF;
      END IF;
    END IF;
  ELSIF _hint = 'agency' THEN
    -- Agency owner or ACTIVE member only; a pending agency invite
    -- verifies nothing. No arbitrary LIMIT 1 company when unnamed and
    -- several agencies qualify.
    DECLARE
      _matches integer;
    BEGIN
      SELECT count(*) INTO _matches
        FROM public.agency_profiles ap
       WHERE (_workspace_id IS NULL OR ap.id = _workspace_id)
         AND (ap.owner_user_id = _uid OR EXISTS (
           SELECT 1 FROM public.agency_members am
            WHERE am.agency_id = ap.id AND am.member_user_id = _uid AND am.status = 'active'));
      IF _matches = 1 THEN
        SELECT ap.id, ap.name INTO _workspace, _company
          FROM public.agency_profiles ap
         WHERE (_workspace_id IS NULL OR ap.id = _workspace_id)
           AND (ap.owner_user_id = _uid OR EXISTS (
             SELECT 1 FROM public.agency_members am
              WHERE am.agency_id = ap.id AND am.member_user_id = _uid AND am.status = 'active'));
        _role := 'agency'; _verified := true;
      ELSIF _matches > 1 THEN
        _role := 'agency'; _verified := true; _workspace := NULL; _company := NULL;
      ELSE
        _workspace := NULL; _company := NULL;
      END IF;
    END;
  END IF;

  -- Page: path plus allowlisted sub-page params only, nothing else.
  _page_clean := left(COALESCE(_page, ''), 220);
  IF _page_clean !~ '^/[A-Za-z0-9/_.-]*(\?(page|view|tab)=[A-Za-z0-9:_.-]+(&(page|view|tab)=[A-Za-z0-9:_.-]+)*)?$' THEN
    -- Rebuild from path + allowlisted sub-page params only; every other
    -- query value (tokens, emails, ids) is dropped.
    DECLARE
      _path text := left(split_part(_page_clean, '?', 1), 160);
      _kept text;
    BEGIN
      SELECT string_agg(m[1], '&') INTO _kept
        FROM regexp_matches(_page_clean, '((?:page|view|tab)=[A-Za-z0-9:_.-]{1,60})', 'g') AS m;
      _page_clean := CASE
        WHEN _path !~ '^/[A-Za-z0-9/_.-]*$' THEN NULL
        WHEN _kept IS NULL THEN _path
        ELSE _path || '?' || _kept
      END;
    END;
  END IF;

  INSERT INTO public.feedback_responses (
    user_id, response, category, loads_count,
    source_role, source_channel, source_workspace_id, source_company_name,
    source_page, app_version, device_class, reply_email, source_verified,
    idempotency_key
  ) VALUES (
    _uid, _message, _category, GREATEST(0, LEAST(COALESCE(_loads_count, 0), 100000)),
    _role, _channel, _workspace, left(_company, 160),
    NULLIF(_page_clean, ''), left(NULLIF(btrim(COALESCE(_app_version,'')), ''), 64),
    left(NULLIF(btrim(COALESCE(_device_class,'')), ''), 40),
    (SELECT lower(u.email::text) FROM auth.users u WHERE u.id = _uid),
    _verified,
    NULLIF(left(btrim(COALESCE(_idempotency_key,'')), 80), '')
  )
  RETURNING feedback_responses.id INTO _existing;

  RETURN QUERY SELECT _existing, false;
END $$;
REVOKE ALL ON FUNCTION public.submit_feedback(text,text,text,text,uuid,text,text,text,text,integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_feedback(text,text,text,text,uuid,text,text,text,text,integer)
  TO authenticated, service_role;

-- 4b. Admin inbox list. Every filter/cursor value arrives as a bound
-- parameter (no PostgREST or-string interpolation, so no cursor or
-- search injection), search wildcards are escaped, legacy rows are
-- normalized (found_bug / NULL category with a found_bug response count
-- as bug; NULL source_role is unknown; a row with no admin state yet is
-- 'new', never silently 'read'). Service-role only: the edge function
-- enforces admin scope and strips user_id below super scope.
CREATE OR REPLACE FUNCTION public.list_feedback_admin(
  _category text DEFAULT NULL,
  _status text DEFAULT NULL,
  _role text DEFAULT NULL,
  _channel text DEFAULT NULL,
  _search text DEFAULT NULL,
  _cursor_at timestamptz DEFAULT NULL,
  _cursor_id uuid DEFAULT NULL,
  _limit integer DEFAULT 26
)
RETURNS TABLE (
  id uuid, user_id uuid, response text, category text, loads_count integer,
  created_at timestamptz, source_role text, source_channel text,
  source_company_name text, source_page text, app_version text,
  device_class text, reply_email text, source_verified boolean,
  status text, admin_notes text, admin_reply text, replied_at timestamptz,
  read_at timestamptz, resolved_at timestamptz, alert_sent_at timestamptz,
  digest_sent_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT f.id, f.user_id, f.response,
         CASE WHEN f.category = 'found_bug'
                OR (f.category IS NULL AND f.response = 'found_bug')
              THEN 'bug' ELSE f.category END,
         f.loads_count, f.created_at,
         COALESCE(f.source_role, 'unknown'), f.source_channel,
         f.source_company_name, f.source_page, f.app_version,
         f.device_class, f.reply_email, f.source_verified,
         COALESCE(s.status, 'new'), s.admin_notes, s.admin_reply,
         s.replied_at, s.read_at, s.resolved_at, s.alert_sent_at,
         s.digest_sent_at
    FROM public.feedback_responses f
    LEFT JOIN public.feedback_admin_state s ON s.feedback_id = f.id
   WHERE (_category IS NULL OR _category = ''
          OR CASE WHEN _category IN ('bug', 'found_bug') THEN
               f.category IN ('bug', 'found_bug')
               OR (f.category IS NULL AND f.response = 'found_bug')
             ELSE f.category = _category END)
     AND (_status IS NULL OR _status = '' OR COALESCE(s.status, 'new') = _status)
     AND (_role IS NULL OR _role = ''
          OR COALESCE(f.source_role, 'unknown') = _role)
     AND (_channel IS NULL OR _channel = ''
          OR CASE WHEN _channel = 'unknown' THEN f.source_channel IS NULL
                  ELSE f.source_channel = _channel END)
     AND (_search IS NULL OR btrim(_search) = ''
          OR f.response ILIKE '%' || replace(replace(replace(btrim(_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' ESCAPE '\'
          OR COALESCE(f.source_company_name, '') ILIKE '%' || replace(replace(replace(btrim(_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' ESCAPE '\'
          OR COALESCE(f.source_page, '') ILIKE '%' || replace(replace(replace(btrim(_search), '\', '\\'), '%', '\%'), '_', '\_') || '%' ESCAPE '\')
     AND (_cursor_at IS NULL OR _cursor_id IS NULL
          OR (f.created_at, f.id) < (_cursor_at, _cursor_id))
   ORDER BY f.created_at DESC, f.id DESC
   LIMIT GREATEST(1, LEAST(COALESCE(_limit, 26), 51));
$$;
REVOKE ALL ON FUNCTION public.list_feedback_admin(text,text,text,text,text,timestamptz,uuid,integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_feedback_admin(text,text,text,text,text,timestamptz,uuid,integer)
  TO service_role;

-- Unread count matching the list RPC: state 'new' plus stateless rows.
CREATE OR REPLACE FUNCTION public.feedback_unread_count()
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT count(*)::integer
    FROM public.feedback_responses f
    LEFT JOIN public.feedback_admin_state s ON s.feedback_id = f.id
   WHERE COALESCE(s.status, 'new') = 'new';
$$;
REVOKE ALL ON FUNCTION public.feedback_unread_count() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.feedback_unread_count() TO service_role;

-- 4c. Atomic bug-alert claim under the hourly cap. An advisory
-- transaction lock serializes claimants, so a concurrent burst cannot
-- count-then-claim past the cap. Returns 'claimed', 'cap', or
-- 'already_alerted' (including a missing state row, which the digest
-- then covers). Service-role only.
CREATE OR REPLACE FUNCTION public.claim_feedback_alert(
  _feedback_id uuid,
  _cap_per_hour integer DEFAULT 5
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _recent integer;
  _claimed integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('feedback_alert_cap'));
  IF NOT EXISTS (SELECT 1 FROM public.feedback_admin_state
                  WHERE feedback_id = _feedback_id AND alert_sent_at IS NULL) THEN
    RETURN 'already_alerted';
  END IF;
  SELECT count(*) INTO _recent FROM public.feedback_admin_state
   WHERE alert_sent_at >= now() - interval '1 hour';
  IF _recent >= GREATEST(1, COALESCE(_cap_per_hour, 5)) THEN
    RETURN 'cap';
  END IF;
  UPDATE public.feedback_admin_state
     SET alert_sent_at = now()
   WHERE feedback_id = _feedback_id AND alert_sent_at IS NULL;
  GET DIAGNOSTICS _claimed = ROW_COUNT;
  IF _claimed = 1 THEN RETURN 'claimed'; END IF;
  RETURN 'already_alerted';
END $$;
REVOKE ALL ON FUNCTION public.claim_feedback_alert(uuid, integer)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_feedback_alert(uuid, integer)
  TO service_role;

-- 5. Constrain direct writes: users keep reading their own rows (export),
-- but inserts go through submit_feedback only. No update/delete policy
-- exists for authenticated, and none is added.
REVOKE INSERT, UPDATE, DELETE ON public.feedback_responses FROM authenticated, anon;
DROP POLICY IF EXISTS "Users can insert own feedback" ON public.feedback_responses;

-- 6. Daily digest (non-bug feedback, plus any bug whose alert never went
-- out) to the private support inbox. 14:00 UTC is about 8 AM Central.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname = 'feedback_daily_digest';
    PERFORM cron.schedule(
      'feedback_daily_digest',
      '0 14 * * *',
      $cron$
      SELECT net.http_post(
        url := 'https://pngptztxwbtozwxrtbwo.supabase.co/functions/v1/feedback-notify',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-internal-secret', COALESCE(
            (SELECT decrypted_secret FROM vault.decrypted_secrets
              WHERE name = 'internal_function_secret' LIMIT 1), '')
        ),
        body := jsonb_build_object('mode', 'digest')
      );
      $cron$
    );
  END IF;
END $$;

COMMIT;
