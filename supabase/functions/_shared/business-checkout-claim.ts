// Phase 1R-D2-B3 — shared atomic business checkout claim coordinator.
//
// Runtime-neutral: no Deno globals, no Supabase import, no Stripe SDK, no env
// reads, no timers, no React. All I/O flows through the injected narrow RPC
// client so this module is directly importable by Vitest.
//
// This module owns ONLY the coordination contract around the Phase 1R-D2-B2
// PostgreSQL state machine (`claim_business_checkout`,
// `complete_business_checkout_claim`, `release_business_checkout_claim`).
// It never talks to Stripe and never inspects entitlement rows directly.

// ---------------------------------------------------------------------------
// A1. Exact vocabularies
// ---------------------------------------------------------------------------

export type BusinessCheckoutContext = "recruiter" | "agency";

export type BusinessCheckoutPlanKey =
  | "starter"
  | "growth"
  | "fleet"
  | "agency_starter"
  | "agency_team"
  | "agency_growth"
  | "agency_scale";

export const BUSINESS_CHECKOUT_CONTEXTS: readonly BusinessCheckoutContext[] = [
  "recruiter",
  "agency",
];

export const BUSINESS_CHECKOUT_PLAN_KEYS: readonly BusinessCheckoutPlanKey[] = [
  "starter",
  "growth",
  "fleet",
  "agency_starter",
  "agency_team",
  "agency_growth",
  "agency_scale",
];

/** Stable internal error thrown when an RPC transport/DB error occurs. */
export const BUSINESS_CLAIM_RPC_FAILED = "business_claim_rpc_failed";

// ---------------------------------------------------------------------------
// A2. Narrow RPC client and store
// ---------------------------------------------------------------------------

export interface BusinessCheckoutRpcClient {
  rpc(
    name: string,
    args: Record<string, unknown>,
  ): Promise<{ data: unknown; error: unknown }>;
}

export interface BusinessCheckoutClaimRow {
  outcome: string;
  reason: string | null;
  claim_context: string | null;
  claim_subject_id: string | null;
  claim_plan_key: string | null;
  generation: number | null;
  claim_token: string | null;
  claim_state: string | null;
  stripe_checkout_session_id: string | null;
  checkout_expires_at: string | null;
}

export interface BusinessCheckoutSimpleRow {
  outcome: string;
  reason: string | null;
}

export interface BusinessCheckoutClaimStore {
  claim(input: {
    userId: string;
    context: BusinessCheckoutContext;
    subjectId: string;
    planKey: BusinessCheckoutPlanKey;
    requestKey: string;
  }): Promise<BusinessCheckoutClaimRow>;
  complete(input: {
    userId: string;
    context: BusinessCheckoutContext;
    claimToken: string;
    sessionId: string;
    checkoutExpiresAt: string;
  }): Promise<BusinessCheckoutSimpleRow>;
  release(input: {
    userId: string;
    context: BusinessCheckoutContext;
    claimToken: string;
    errorCode: string;
    terminal: boolean;
  }): Promise<BusinessCheckoutSimpleRow>;
  invalidateReady(input: {
    userId: string;
    context: BusinessCheckoutContext;
    subjectId: string;
    planKey: BusinessCheckoutPlanKey;
    generation: number;
    sessionId: string;
    errorCode: string;
  }): Promise<BusinessCheckoutSimpleRow>;
}

export const BUSINESS_CLAIM_RPC_NAMES = {
  claim: "claim_business_checkout",
  complete: "complete_business_checkout_claim",
  release: "release_business_checkout_claim",
  invalidateReady: "invalidate_business_checkout_ready_claim",
} as const;

function str(v: unknown): string | null {
  return typeof v === "string" && v !== "" ? v : null;
}

function intOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && Number.isInteger(v)
    ? v
    : null;
}

/**
 * Fail-closed row normalization. Phase 1R-D2-B3-R1 removes the permissive
 * "first row wins" behavior: an array is accepted ONLY when it holds exactly
 * one element and that element is a plain object. Empty arrays, multi-row
 * arrays, primitives, null, and unknown shapes all normalize to null so the
 * caller sees `outcome: "unknown"` and fails closed. Raw RPC payloads are
 * never surfaced.
 */
function singleRow(data: unknown): Record<string, unknown> | null {
  if (Array.isArray(data)) {
    if (data.length !== 1) return null;
    const only = data[0];
    if (!only || typeof only !== "object" || Array.isArray(only)) return null;
    return only as Record<string, unknown>;
  }
  if (!data || typeof data !== "object") return null;
  return data as Record<string, unknown>;
}

function normalizeClaimRow(data: unknown): BusinessCheckoutClaimRow {
  const row = singleRow(data);
  return {
    outcome: str(row?.outcome) ?? "unknown",
    reason: str(row?.reason),
    claim_context: str(row?.claim_context),
    claim_subject_id: str(row?.claim_subject_id),
    claim_plan_key: str(row?.claim_plan_key),
    generation: intOrNull(row?.generation),
    claim_token: str(row?.claim_token),
    claim_state: str(row?.claim_state),
    stripe_checkout_session_id: str(row?.stripe_checkout_session_id),
    checkout_expires_at: str(row?.checkout_expires_at),
  };
}

function normalizeSimpleRow(data: unknown): BusinessCheckoutSimpleRow {
  const row = singleRow(data);
  return {
    outcome: str(row?.outcome) ?? "unknown",
    reason: str(row?.reason),
  };
}

export function createBusinessCheckoutClaimStore(
  client: BusinessCheckoutRpcClient,
): BusinessCheckoutClaimStore {
  return {
    async claim({ userId, context, subjectId, planKey, requestKey }) {
      const { data, error } = await client.rpc(BUSINESS_CLAIM_RPC_NAMES.claim, {
        _user_id: userId,
        _context: context,
        _subject_id: subjectId,
        _plan_key: planKey,
        _request_key: requestKey,
      });
      if (error) throw new Error(BUSINESS_CLAIM_RPC_FAILED);
      return normalizeClaimRow(data);
    },
    async complete({ userId, context, claimToken, sessionId, checkoutExpiresAt }) {
      const { data, error } = await client.rpc(
        BUSINESS_CLAIM_RPC_NAMES.complete,
        {
          _user_id: userId,
          _context: context,
          _claim_token: claimToken,
          _session_id: sessionId,
          _checkout_expires_at: checkoutExpiresAt,
        },
      );
      if (error) throw new Error(BUSINESS_CLAIM_RPC_FAILED);
      return normalizeSimpleRow(data);
    },
    async invalidateReady({
      userId,
      context,
      subjectId,
      planKey,
      generation,
      sessionId,
      errorCode,
    }) {
      const { data, error } = await client.rpc(
        BUSINESS_CLAIM_RPC_NAMES.invalidateReady,
        {
          _user_id: userId,
          _context: context,
          _subject_id: subjectId,
          _plan_key: planKey,
          _generation: generation,
          _session_id: sessionId,
          _error_code: errorCode,
        },
      );
      if (error) throw new Error(BUSINESS_CLAIM_RPC_FAILED);
      return normalizeSimpleRow(data);
    },
    async release({ userId, context, claimToken, errorCode, terminal }) {
      const { data, error } = await client.rpc(
        BUSINESS_CLAIM_RPC_NAMES.release,
        {
          _user_id: userId,
          _context: context,
          _claim_token: claimToken,
          _error_code: errorCode,
          _terminal: terminal,
        },
      );
      if (error) throw new Error(BUSINESS_CLAIM_RPC_FAILED);
      return normalizeSimpleRow(data);
    },
  };
}

// ---------------------------------------------------------------------------
// A3. Deterministic request key (never client supplied)
// ---------------------------------------------------------------------------

export function businessCheckoutRequestKey(input: {
  context: BusinessCheckoutContext;
  subjectId: string;
  planKey: BusinessCheckoutPlanKey;
}): string {
  return `htp:business-checkout:${input.context}:${input.subjectId}:${input.planKey}`;
}

// ---------------------------------------------------------------------------
// A4. Start-decision API
// ---------------------------------------------------------------------------

export type BusinessCheckoutStartDecision =
  | { kind: "acquired"; claimToken: string; generation: number }
  | {
      kind: "ready";
      generation: number;
      sessionId: string;
      checkoutExpiresAt: string;
    }
  | { kind: "in_progress"; generation: number }
  | { kind: "blocked"; reason: string }
  | { kind: "not_owner" }
  | { kind: "transient" };

export interface BeginBusinessCheckoutInput {
  userId: string;
  context: BusinessCheckoutContext;
  subjectId: string;
  planKey: BusinessCheckoutPlanKey;
}

const TRANSIENT: BusinessCheckoutStartDecision = { kind: "transient" };

function identityMatches(
  row: BusinessCheckoutClaimRow,
  input: BeginBusinessCheckoutInput,
): boolean {
  return (
    row.claim_context === input.context &&
    row.claim_subject_id === input.subjectId &&
    row.claim_plan_key === input.planKey
  );
}

/**
 * Phase 1R-D2-B3-R1 — strict exact-integer epoch-second parsing.
 *
 * A stored checkout expiry MUST round-trip to a whole epoch second. Any value
 * carrying sub-second precision (or an unparseable/non-finite timestamp) is
 * rejected instead of being silently floored, because the floored value would
 * then be compared for exact equality against Stripe's integer `expires_at`
 * and could accept a session whose real expiry differs from the claim.
 */
function exactEpochSecondsFromIso(raw: unknown): number | null {
  if (typeof raw !== "string" || raw === "") return null;
  const ms = new Date(raw).getTime();
  if (typeof ms !== "number" || !Number.isFinite(ms)) return null;
  if (ms % 1000 !== 0) return null;
  const seconds = ms / 1000;
  if (!Number.isFinite(seconds) || !Number.isInteger(seconds)) return null;
  return seconds;
}

export async function beginBusinessCheckout(
  input: BeginBusinessCheckoutInput,
  store: BusinessCheckoutClaimStore,
  nowSeconds: number,
): Promise<BusinessCheckoutStartDecision> {
  const requestKey = businessCheckoutRequestKey({
    context: input.context,
    subjectId: input.subjectId,
    planKey: input.planKey,
  });

  let row: BusinessCheckoutClaimRow;
  try {
    row = await store.claim({
      userId: input.userId,
      context: input.context,
      subjectId: input.subjectId,
      planKey: input.planKey,
      requestKey,
    });
  } catch {
    return TRANSIENT;
  }

  const generationValid =
    typeof row.generation === "number" && row.generation > 0;

  switch (row.outcome) {
    case "acquired": {
      if (!identityMatches(row, input)) return TRANSIENT;
      if (row.claim_state !== "processing") return TRANSIENT;
      if (!row.claim_token) return TRANSIENT;
      if (!generationValid) return TRANSIENT;
      return {
        kind: "acquired",
        claimToken: row.claim_token,
        generation: row.generation as number,
      };
    }
    case "reused": {
      if (!identityMatches(row, input)) return TRANSIENT;
      if (!generationValid) return TRANSIENT;
      if (row.claim_state === "processing") {
        return { kind: "in_progress", generation: row.generation as number };
      }
      if (row.claim_state === "ready") {
        const sessionId = row.stripe_checkout_session_id;
        if (!sessionId) return TRANSIENT;
        const expiry = exactEpochSecondsFromIso(row.checkout_expires_at);
        if (expiry === null) return TRANSIENT;
        if (!(expiry > nowSeconds)) return TRANSIENT;
        return {
          kind: "ready",
          generation: row.generation as number,
          sessionId,
          checkoutExpiresAt: row.checkout_expires_at as string,
        };
      }
      return TRANSIENT;
    }
    case "blocked": {
      return { kind: "blocked", reason: row.reason ?? "unknown" };
    }
    case "not_owner":
      return { kind: "not_owner" };
    default:
      return TRANSIENT;
  }
}

// ---------------------------------------------------------------------------
// A5. Completion wrapper
// ---------------------------------------------------------------------------

export type BusinessCheckoutCompleteOutcome =
  | "completed"
  | "rejected"
  | "transient";

export async function completeBusinessCheckout(
  input: {
    userId: string;
    context: BusinessCheckoutContext;
    claimToken: string;
    sessionId: string;
    checkoutExpiresAt: string;
  },
  store: BusinessCheckoutClaimStore,
): Promise<BusinessCheckoutCompleteOutcome> {
  try {
    const row = await store.complete(input);
    return row.outcome === "completed" ? "completed" : "rejected";
  } catch {
    return "transient";
  }
}

// ---------------------------------------------------------------------------
// A6. Best-effort release wrapper — never throws
// ---------------------------------------------------------------------------

export async function releaseBusinessCheckout(
  input: {
    userId: string;
    context: BusinessCheckoutContext;
    claimToken: string;
    errorCode: string;
    terminal: boolean;
  },
  store: BusinessCheckoutClaimStore,
): Promise<boolean> {
  try {
    const row = await store.release(input);
    return row.outcome === "released" || row.outcome === "failed";
  } catch {
    return false;
  }
}

/**
 * Terminally invalidate a ready claim whose stored Checkout Session is
 * proven invalid, so the next attempt can claim fresh instead of
 * reusing the same invalid session until expiry. Exact identity (user,
 * context, subject, plan, generation, session) is checked server-side.
 * Best-effort: never throws. A transient read failure must NOT call
 * this; the ready claim stays intact then. When the session may still
 * be payable, callers must expire it and confirm expiry first (see
 * expireCheckoutSessionAndConfirm) and skip this clear if that fails.
 */
export async function invalidateReadyBusinessCheckout(
  input: {
    userId: string;
    context: BusinessCheckoutContext;
    subjectId: string;
    planKey: BusinessCheckoutPlanKey;
    generation: number;
    sessionId: string;
    errorCode: string;
  },
  store: BusinessCheckoutClaimStore,
): Promise<boolean> {
  try {
    const row = await store.invalidateReady(input);
    return row.outcome === "failed" || row.outcome === "invalidated";
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// A7. Strict error-code helper
// ---------------------------------------------------------------------------

const STRICT_SNAKE_CASE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;

export function businessCheckoutFailureCode(
  context: BusinessCheckoutContext,
  publicCode: unknown,
): string {
  const fallback = `${context}_checkout_error`;
  if (typeof publicCode !== "string" || publicCode === "") return fallback;
  if (!STRICT_SNAKE_CASE.test(publicCode)) return fallback;
  const candidate = `${context}_${publicCode}`;
  if (candidate.length > 64) return fallback;
  if (!STRICT_SNAKE_CASE.test(candidate)) return fallback;
  return candidate;
}

// ---------------------------------------------------------------------------
// A8. Retryability helper
// ---------------------------------------------------------------------------

export const RETRYABLE_CHECKOUT_CODES: readonly string[] = [
  "transient_error",
  "in_progress",
  "checkout_processing",
];

export function isRetryableCheckoutCode(code: unknown): boolean {
  return typeof code === "string" && RETRYABLE_CHECKOUT_CODES.includes(code);
}

// ---------------------------------------------------------------------------
// A9. Session-capture resolution
// ---------------------------------------------------------------------------

export interface CapturedCheckoutSession {
  id: string;
  status: string;
  url: string | null;
  customer: string | null;
  expiresAtSeconds: number;
  metadata: Record<string, string>;
}

export interface CapturedSessionIdentity {
  sessionId: string;
  checkoutExpiresAt: string;
}

export function resolveCapturedCheckoutSession(
  sessions: readonly CapturedCheckoutSession[],
  expectedUrl: unknown,
  nowSeconds: number,
): CapturedSessionIdentity | null {
  if (typeof expectedUrl !== "string" || expectedUrl === "") return null;
  const matches = sessions.filter(
    (s) =>
      typeof s?.id === "string" &&
      s.id !== "" &&
      s.status === "open" &&
      typeof s.url === "string" &&
      s.url === expectedUrl &&
      typeof s.expiresAtSeconds === "number" &&
      Number.isFinite(s.expiresAtSeconds) &&
      Number.isInteger(s.expiresAtSeconds) &&
      s.expiresAtSeconds > nowSeconds,
  );
  if (matches.length !== 1) return null;
  const only = matches[0];
  return {
    sessionId: only.id,
    checkoutExpiresAt: new Date(only.expiresAtSeconds * 1000).toISOString(),
  };
}

// ---------------------------------------------------------------------------
// A10. Ready-claim exact-session revalidation
// ---------------------------------------------------------------------------

export type ReadySessionInvalidReason =
  | "session_missing"
  | "session_id_mismatch"
  | "expected_customer_missing"
  | "customer_mismatch"
  | "metadata_mismatch"
  | "claim_expiry_invalid"
  | "session_expiry_invalid"
  | "expiry_mismatch"
  | "session_expired"
  | "session_complete_identity_mismatch"
  | "status_invalid"
  | "url_invalid";

/**
 * What a proven-invalid ready session may safely do next.
 * - expire_then_clear: the session may still be payable, so it must be
 *   expired in Stripe and confirmed expired before any stored claim or
 *   intent is cleared. If expiring fails, nothing is cleared and no
 *   second payable session may be created.
 * - clear_only: the session is already expired or past its expiry, so
 *   it cannot be paid and stored state may be cleared directly.
 * - none: identity is not proven, or the session completed, so stored
 *   state is left untouched for support or webhook reconciliation.
 */
export type ReadySessionRecovery =
  | "expire_then_clear"
  | "clear_only"
  | "none";

export type ReadySessionValidation =
  | { kind: "ready"; url: string }
  | { kind: "processing" }
  | {
      kind: "invalid";
      reason: ReadySessionInvalidReason;
      recovery: ReadySessionRecovery;
    };

export interface ValidateReadySessionInput {
  session: CapturedCheckoutSession | null;
  expectedSessionId: string;
  claimExpiresAt: string;
  expectedCustomerId: string;
  expectedMetadata: Record<string, string>;
  nowSeconds: number;
  isSafeUrl: (raw: unknown) => boolean;
}

function invalid(
  reason: ReadySessionInvalidReason,
  recovery: ReadySessionRecovery,
): ReadySessionValidation {
  return { kind: "invalid", reason, recovery };
}

export function validateReadyBusinessCheckoutSession(
  input: ValidateReadySessionInput,
): ReadySessionValidation {
  const s = input.session;
  if (!s) return invalid("session_missing", "none");
  if (typeof s.id !== "string" || s.id === "") {
    return invalid("session_id_mismatch", "none");
  }
  if (typeof input.expectedSessionId !== "string" || input.expectedSessionId === "") {
    return invalid("session_id_mismatch", "none");
  }
  if (s.id !== input.expectedSessionId) {
    return invalid("session_id_mismatch", "none");
  }

  // From here the stored session identity is proven. A completed session
  // is never expired or cleared by recovery, even when another field
  // mismatches, because payment may already have happened.
  const complete = s.status === "complete";
  const expired = s.status === "expired";
  const payableRecovery: ReadySessionRecovery = complete
    ? "none"
    : expired
      ? "clear_only"
      : "expire_then_clear";
  const mismatch = (
    reason: ReadySessionInvalidReason,
  ): ReadySessionValidation =>
    complete
      ? invalid("session_complete_identity_mismatch", "none")
      : invalid(reason, payableRecovery);

  if (typeof input.expectedCustomerId !== "string" || input.expectedCustomerId === "") {
    return invalid("expected_customer_missing", "none");
  }
  if (s.customer !== input.expectedCustomerId) {
    return mismatch("customer_mismatch");
  }

  const meta = s.metadata ?? {};
  for (const [k, v] of Object.entries(input.expectedMetadata)) {
    if (meta[k] !== v) return mismatch("metadata_mismatch");
  }

  const claimExpiry = exactEpochSecondsFromIso(input.claimExpiresAt);
  if (claimExpiry === null) return mismatch("claim_expiry_invalid");

  const sessionExpiry = s.expiresAtSeconds;
  if (
    typeof sessionExpiry !== "number" ||
    !Number.isFinite(sessionExpiry) ||
    !Number.isInteger(sessionExpiry)
  ) {
    return mismatch("session_expiry_invalid");
  }
  if (sessionExpiry !== claimExpiry) return mismatch("expiry_mismatch");
  if (!(sessionExpiry > input.nowSeconds)) {
    if (complete) return { kind: "processing" };
    return invalid("session_expired", "clear_only");
  }

  if (complete) return { kind: "processing" };
  if (expired) return invalid("session_expired", "clear_only");
  if (s.status === "open") {
    if (typeof s.url !== "string" || s.url === "") {
      return invalid("url_invalid", "expire_then_clear");
    }
    if (!input.isSafeUrl(s.url)) {
      return invalid("url_invalid", "expire_then_clear");
    }
    return { kind: "ready", url: s.url };
  }
  return invalid("status_invalid", "expire_then_clear");
}

// ---------------------------------------------------------------------------
// A11. Proven-invalid session expiry (shared recovery helper)
// ---------------------------------------------------------------------------

export {
  expireCheckoutSessionAndConfirm,
  type ExpirableCheckoutSession,
} from "./checkout-session-recovery.ts";
