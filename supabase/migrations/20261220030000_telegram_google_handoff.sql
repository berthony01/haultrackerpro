-- Telegram Mini App Google sign-in handoff (Dec 20, 2026).
--
-- Google blocks OAuth inside embedded webviews (403 disallowed_useragent),
-- and a session created in the phone's real browser is invisible to the
-- Telegram Mini App webview. This table carries one short-lived, single-use,
-- server-verified handoff between the two:
--   1. Mini App (verified Telegram initData) starts a handoff. Only the
--      SHA-256 hash of the random code is stored.
--   2. The real browser completes Google sign-in and binds the authenticated
--      HaulTracker user to the handoff.
--   3. The Mini App (same verified Telegram identity) confirms the email,
--      redeems once, and receives a single-use Supabase magic-link token
--      hash minted by the edge function. No session or refresh token is
--      stored in this table.
-- Service-role only: RLS enabled with no policies, no anon/authenticated
-- grants. Rows expire in 10 minutes and are superseded by a newer start
-- for the same Telegram identity.

CREATE TABLE IF NOT EXISTS public.telegram_google_handoffs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code_hash text NOT NULL UNIQUE
    CONSTRAINT telegram_google_handoffs_code_hash_check
    CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  telegram_user_id bigint NOT NULL
    CONSTRAINT telegram_google_handoffs_telegram_positive_check
    CHECK (telegram_user_id > 0),
  user_id uuid NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  email text NULL,
  view text NOT NULL DEFAULT 'home'
    CONSTRAINT telegram_google_handoffs_view_check
    CHECK (view IN ('home','post','opportunities','applications','conversations','dispatch','account','today','loads','money','more','inbox','jobs','assistant')),
  purpose text NOT NULL DEFAULT 'sign-in'
    CONSTRAINT telegram_google_handoffs_purpose_check
    CHECK (purpose IN ('sign-in','sign-up')),
  intent text NOT NULL DEFAULT 'driver'
    CONSTRAINT telegram_google_handoffs_intent_check
    CHECK (intent IN ('driver','recruiter')),
  status text NOT NULL DEFAULT 'pending'
    CONSTRAINT telegram_google_handoffs_status_check
    CHECK (status IN ('pending','approved','redeeming','redeemed','superseded','expired')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  approved_at timestamptz NULL,
  redeemed_at timestamptz NULL
);

CREATE INDEX IF NOT EXISTS telegram_google_handoffs_telegram_created_idx
  ON public.telegram_google_handoffs (telegram_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS telegram_google_handoffs_expires_idx
  ON public.telegram_google_handoffs (expires_at);

ALTER TABLE public.telegram_google_handoffs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.telegram_google_handoffs FROM PUBLIC;
REVOKE ALL ON TABLE public.telegram_google_handoffs FROM anon, authenticated;
GRANT ALL ON TABLE public.telegram_google_handoffs TO service_role;
