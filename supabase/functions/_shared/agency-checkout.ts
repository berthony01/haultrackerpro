// Phase 1R-D1 — Runtime-neutral Agency Checkout orchestrator.
//
// This module has NO Deno globals, NO URL imports, NO Stripe SDK imports, NO
// Supabase imports, NO environment reads, NO React, and NO timers. It is
// directly importable by Vitest. All I/O flows through injected interfaces.
//
// Public errors NEVER leak Stripe IDs, URLs, emails, tokens, stacks, or raw
// dependency messages.

import { expireCheckoutSessionAndConfirm } from "./checkout-session-recovery.ts";
import {
  evaluateAgencyCheckoutCrossContext,
  isCrossContextBlock,
  type CrossContextDecision,
  type RecruiterBillingFacts,
} from "./business-checkout-guard.ts";

export {
  evaluateAgencyCheckoutCrossContext,
  isCrossContextBlock,
  type CrossContextDecision,
  type RecruiterBillingFacts,
};

// ---------------------------------------------------------------------------
// Plan vocabulary
// ---------------------------------------------------------------------------

export type AgencyPlanKey =
  | "agency_starter"
  | "agency_team"
  | "agency_growth"
  | "agency_scale";

export const AGENCY_PLAN_KEYS: readonly AgencyPlanKey[] = [
  "agency_starter",
  "agency_team",
  "agency_growth",
  "agency_scale",
] as const;

export function isAgencyPlanKey(v: unknown): v is AgencyPlanKey {
  return (
    typeof v === "string" && (AGENCY_PLAN_KEYS as readonly string[]).includes(v)
  );
}

// ---------------------------------------------------------------------------
// Public result surface
// ---------------------------------------------------------------------------

export type AgencyCheckoutPublicCode =
  | "checkout_ready"
  | "in_progress"
  | "previous_checkout_open"
  | "checkout_processing"
  | "not_owner"
  | "not_eligible"
  | "invalid_plan"
  | "invalid_origin"
  | "invalid_price"
  | "recruiter_subscription_exists"
  | "opposing_entitlement_unknown"
  | "customer_conflict"
  | "customer_not_found"
  | "customer_ambiguous"
  | "subscription_exists"
  | "unknown_subscription_status"
  | "session_invalid"
  | "transient_error"
  | "support_required"
  | "internal_error";

export interface AgencyCheckoutResult {
  status: number;
  code: AgencyCheckoutPublicCode;
  message: string;
  url?: string;
}

// ---------------------------------------------------------------------------
// Dependency interfaces (narrow)
// ---------------------------------------------------------------------------

export interface AgencyCustomerLike {
  id: string;
  deleted?: boolean;
  metadata: Record<string, string>;
}

export interface AgencySubscriptionLike {
  id: string;
  status: string;
}

export interface AgencySessionLike {
  id: string;
  status: string; // "open" | "complete" | "expired" | other
  url: string | null;
  customer: string | null;
  expires_at: number; // epoch seconds
  metadata: Record<string, string>;
}

export interface AgencyEntitlementStore {
  loadCustomerId(input: {
    agencyId: string;
  }): Promise<{ stripeCustomerId: string | null }>;
  saveCustomerId(input: {
    agencyId: string;
    customerId: string;
  }): Promise<void>;
}

export interface AgencySessionLineItemLike {
  priceId: string | null;
  quantity: number | null;
}

export interface AgencyStripeGateway {
  retrieveCustomer(id: string): Promise<AgencyCustomerLike | null>;
  searchCustomersByMetadata(q: {
    agencyId: string;
    ownerUserId: string;
  }): Promise<AgencyCustomerLike[]>;
  createCustomer(input: {
    agencyId: string;
    ownerUserId: string;
    idempotencyKey: string;
    metadata: Record<string, string>;
  }): Promise<AgencyCustomerLike>;
  listAllSubscriptions(customerId: string): Promise<AgencySubscriptionLike[]>;
  listAllSessions(customerId: string): Promise<AgencySessionLike[]>;
  listSessionLineItems(
    sessionId: string,
  ): Promise<AgencySessionLineItemLike[]>;
  expireSession(sessionId: string): Promise<AgencySessionLike>;
  createSession(input: {
    customerId: string;
    priceId: string;
    metadata: Record<string, string>;
    successUrl: string;
    cancelUrl: string;
    expiresAt: number;
    idempotencyKey: string;
  }): Promise<AgencySessionLike>;
}

export interface AgencyClock {
  nowSeconds(): number;
}

export interface AgencyCheckoutDeps {
  store: AgencyEntitlementStore;
  stripe: AgencyStripeGateway;
  clock: AgencyClock;
}

export interface AgencyCheckoutInput {
  agencyId: string;
  ownerUserId: string;
  planKey: AgencyPlanKey;
  priceId: string;
  origin: string;
  /** Pre-evaluated opposing-context decision from the edge adapter. */
  crossContext?: CrossContextDecision;
}

// ---------------------------------------------------------------------------
// Policy tables
// ---------------------------------------------------------------------------

export const AGENCY_BLOCKING_SUBSCRIPTION_STATUSES: ReadonlySet<string> =
  new Set([
    "active",
    "trialing", // trial-allowlist: Stripe subscription status literal
    "past_due",
    "unpaid",
    "incomplete",
    "paused",
  ]);

export const AGENCY_TERMINAL_SUBSCRIPTION_STATUSES: ReadonlySet<string> =
  new Set(["canceled", "incomplete_expired"]);

// 30 minutes: within Stripe's allowed Checkout expiration bounds.
export const AGENCY_CHECKOUT_TTL_SECONDS = 30 * 60;

// ---------------------------------------------------------------------------
// Metadata contract
// ---------------------------------------------------------------------------

/** Customer-level identity metadata (plan independent). */
export function agencyCanonicalMetadata(input: {
  agencyId: string;
  ownerUserId: string;
}): Record<string, string> {
  return {
    billing_context: "agency",
    billing_type: "agency",
    agency_id: input.agencyId,
    owner_user_id: input.ownerUserId,
  };
}

/** Session + subscription metadata (adds the plan). */
export function agencySessionMetadata(input: {
  agencyId: string;
  ownerUserId: string;
  planKey: AgencyPlanKey;
}): Record<string, string> {
  return {
    ...agencyCanonicalMetadata(input),
    plan_key: input.planKey,
  };
}

// ---------------------------------------------------------------------------
// Stale ready-claim recovery (different plan chosen)
// ---------------------------------------------------------------------------

export interface StaleAgencyClaimLike {
  context: string | null;
  subjectId: string | null;
  planKey: string | null;
  generation: number | null;
  state: string | null;
  sessionId: string | null;
  checkoutExpiresAt: string | null;
}

export type StaleAgencyClaimDecision =
  | { kind: "expire_then_clear"; planKey: AgencyPlanKey; generation: number; sessionId: string }
  | { kind: "clear_only"; planKey: AgencyPlanKey; generation: number; sessionId: string }
  | { kind: "keep"; reason: string };

/**
 * A ready agency claim for a DIFFERENT plan blocks a new plan choice for
 * the full 30-minute checkout TTL, even after the owner cancelled out of
 * Stripe and picked another plan. That lock is stale once the owner makes
 * a new explicit plan choice, but it may only be cleared when every
 * identity field proves the stored session is this agency owner's prior
 * agency checkout: exact claim context/subject/plan/generation/session,
 * exact session metadata and customer, and claim expiry equal to the
 * session expiry. A completed session is never cleared here (payment may
 * have happened; webhook reconciliation owns it). Any doubt keeps the
 * lock and the caller reports in_progress.
 */
export function classifyStaleAgencyReadyClaim(input: {
  claim: StaleAgencyClaimLike;
  agencyId: string;
  ownerUserId: string;
  requestedPlanKey: AgencyPlanKey;
  session: AgencySessionLike | null;
  expectedCustomerId: string;
}): StaleAgencyClaimDecision {
  const { claim, session } = input;
  const keep = (reason: string): StaleAgencyClaimDecision => ({ kind: "keep", reason });
  if (claim.context !== "agency") return keep("context_mismatch");
  if (claim.subjectId !== input.agencyId) return keep("subject_mismatch");
  if (!isAgencyPlanKey(claim.planKey)) return keep("plan_invalid");
  if (claim.planKey === input.requestedPlanKey) return keep("same_plan_reuse");
  if (claim.state !== "ready") return keep("not_ready");
  if (typeof claim.generation !== "number" || !Number.isInteger(claim.generation) || claim.generation <= 0) return keep("generation_invalid");
  if (!claim.sessionId) return keep("session_missing");
  if (!session || session.id !== claim.sessionId) return keep("session_mismatch");
  if (!input.expectedCustomerId || session.customer !== input.expectedCustomerId) return keep("customer_mismatch");
  const expectedMeta = agencySessionMetadata({
    agencyId: input.agencyId,
    ownerUserId: input.ownerUserId,
    planKey: claim.planKey,
  });
  for (const [k, v] of Object.entries(expectedMeta)) {
    if (session.metadata?.[k] !== v) return keep("metadata_mismatch");
  }
  const claimExpiryMs = claim.checkoutExpiresAt ? Date.parse(claim.checkoutExpiresAt) : NaN;
  if (!Number.isFinite(claimExpiryMs) || claimExpiryMs % 1000 !== 0) return keep("claim_expiry_invalid");
  if (session.expires_at !== claimExpiryMs / 1000) return keep("expiry_mismatch");
  const identity = { planKey: claim.planKey, generation: claim.generation, sessionId: claim.sessionId };
  if (session.status === "expired") return { kind: "clear_only", ...identity };
  if (session.status === "open") return { kind: "expire_then_clear", ...identity };
  return keep("status_not_clearable");
}

// ---------------------------------------------------------------------------
// Idempotency keys
// ---------------------------------------------------------------------------

export function agencyCustomerIdempotencyKey(agencyId: string): string {
  return `htp:agency:customer:${agencyId}`;
}

export function agencyCheckoutBucket(nowSeconds: number): number {
  return Math.floor(nowSeconds / AGENCY_CHECKOUT_TTL_SECONDS);
}

export function agencyCheckoutIdempotencyKey(
  agencyId: string,
  planKey: AgencyPlanKey,
  nowSeconds: number,
  afterSessionId?: string | null,
): string {
  const base = `htp:agency:checkout:${agencyId}:${planKey}:${agencyCheckoutBucket(
    nowSeconds,
  )}`;
  // After a proven-invalid session is expired, the bucket key alone
  // would replay that expired session (or clash with its different
  // price parameters) for the rest of the bucket. Naming the terminal
  // session the fresh checkout follows keeps the retry deterministic
  // without ever reusing the invalid session's key.
  return afterSessionId ? `${base}:after:${afterSessionId}` : base;
}

// ---------------------------------------------------------------------------
// Origins + URLs
// ---------------------------------------------------------------------------

export const AGENCY_ALLOWED_ORIGINS: readonly string[] = [
  "https://haultrackerpro.com",
  "https://www.haultrackerpro.com",
  "https://haultrackerpro.pages.dev",
  // Rehearsal preview, exact origin only, so checkout proof can run there.
  // Authentication and payment gates are unchanged.
  "https://rehearsal.haultrackerpro.pages.dev",
];

export function isAllowedAgencyOrigin(origin: unknown): origin is string {
  return typeof origin === "string" && AGENCY_ALLOWED_ORIGINS.includes(origin);
}

export function agencySuccessUrl(origin: string): string {
  return `${origin}/agency?billing=success`;
}
export function agencyCancelUrl(origin: string): string {
  return `${origin}/agency?billing=cancelled`;
}

/** Exact-host validator for a returned Stripe Checkout URL. */
export function isSafeAgencyCheckoutUrl(raw: unknown): raw is string {
  if (typeof raw !== "string" || raw.trim() === "") return false;
  const m = /^https:\/\/([^/?#]+)(?:[/?#]|$)/.exec(raw);
  if (!m) return false;
  return m[1].toLowerCase() === "checkout.stripe.com";
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

function customerMetadataMatches(
  customer: AgencyCustomerLike,
  input: { agencyId: string; ownerUserId: string },
): boolean {
  const m = customer?.metadata;
  if (!m) return false;
  return (
    m["billing_context"] === "agency" &&
    m["billing_type"] === "agency" &&
    m["agency_id"] === input.agencyId &&
    m["owner_user_id"] === input.ownerUserId
  );
}

function sessionMetadataMatches(
  session: AgencySessionLike,
  expected: Record<string, string>,
): boolean {
  for (const [k, v] of Object.entries(expected)) {
    if (session.metadata?.[k] !== v) return false;
  }
  return true;
}

async function safeCall<T>(
  fn: () => Promise<T>,
): Promise<{ ok: true; value: T } | { ok: false }> {
  try {
    return { ok: true, value: await fn() };
  } catch {
    return { ok: false };
  }
}

// ---------------------------------------------------------------------------
// Result constructors — safe, stable, dependency-free messages
// ---------------------------------------------------------------------------

function r(
  status: number,
  code: AgencyCheckoutPublicCode,
  message: string,
  url?: string,
): AgencyCheckoutResult {
  return url ? { status, code, message, url } : { status, code, message };
}

const resultReady = (url: string) =>
  r(200, "checkout_ready", "Checkout session ready.", url);
const resultCheckoutProcessing = () =>
  r(409, "checkout_processing", "Checkout is finalizing. Try again shortly.");
const resultSubscriptionExists = () =>
  r(
    409,
    "subscription_exists",
    "This agency already has an active subscription.",
  );
const resultUnknownSubStatus = () =>
  r(
    409,
    "unknown_subscription_status",
    "Subscription in an unrecognized state. Contact support.",
  );
const resultCustomerConflict = () =>
  r(409, "customer_conflict", "Billing identity conflict. Contact support.");
const resultCustomerNotFound = () =>
  r(409, "customer_not_found", "Billing profile is out of date. Contact support.");
const resultCustomerAmbiguous = () =>
  r(409, "customer_ambiguous", "Multiple billing profiles found. Contact support.");
const resultSessionInvalid = () =>
  r(
    409,
    "session_invalid",
    "Existing checkout is no longer valid. Try again shortly.",
  );
const resultTransient = () =>
  r(503, "transient_error", "Temporary billing error. Please try again.");
const resultSupport = () =>
  r(409, "support_required", "Billing requires support intervention.");
const resultInvalidPlan = () => r(400, "invalid_plan", "Unknown agency plan.");
const resultInvalidPrice = () =>
  r(400, "invalid_price", "Plan price is not configured.");
const resultInvalidOrigin = () =>
  r(400, "invalid_origin", "Request origin is not permitted.");
const resultNotOwner = () =>
  r(403, "not_owner", "Only the agency owner can manage billing.");

function resultFromCrossContext(
  decision: CrossContextDecision,
): AgencyCheckoutResult | null {
  if (!isCrossContextBlock(decision)) return null;
  if (decision.code === "recruiter_subscription_exists") {
    return r(decision.status, "recruiter_subscription_exists", decision.message);
  }
  // Any other opposing-context block is surfaced as the fail-closed code.
  return r(decision.status, "opposing_entitlement_unknown", decision.message);
}

// ---------------------------------------------------------------------------
// Subscription guard
// ---------------------------------------------------------------------------

export type AgencySubscriptionGuardOutcome =
  | { kind: "ok" }
  | { kind: "blocking" }
  | { kind: "unknown" }
  | { kind: "transient" };

export async function evaluateAgencySubscriptionGuard(
  deps: AgencyCheckoutDeps,
  customerId: string,
): Promise<AgencySubscriptionGuardOutcome> {
  const call = await safeCall(() => deps.stripe.listAllSubscriptions(customerId));
  if (!call.ok) return { kind: "transient" };
  for (const sub of call.value) {
    const s = sub?.status;
    if (typeof s !== "string") return { kind: "unknown" };
    if (AGENCY_BLOCKING_SUBSCRIPTION_STATUSES.has(s)) return { kind: "blocking" };
    if (AGENCY_TERMINAL_SUBSCRIPTION_STATUSES.has(s)) continue;
    return { kind: "unknown" };
  }
  return { kind: "ok" };
}

// ---------------------------------------------------------------------------
// Customer resolution
// ---------------------------------------------------------------------------

type CustomerOk = { kind: "ok"; customer: AgencyCustomerLike };
type CustomerErr = { kind: "err"; result: AgencyCheckoutResult };

async function resolveOrProvisionCustomer(
  input: AgencyCheckoutInput,
  deps: AgencyCheckoutDeps,
): Promise<CustomerOk | CustomerErr> {
  const loadCall = await safeCall(() =>
    deps.store.loadCustomerId({ agencyId: input.agencyId }),
  );
  if (!loadCall.ok) return { kind: "err", result: resultTransient() };

  const canonicalId = loadCall.value?.stripeCustomerId ?? null;

  // Case 1 — canonical customer already stored. It is authoritative and is
  // never silently replaced.
  if (canonicalId) {
    const cust = await safeCall(() => deps.stripe.retrieveCustomer(canonicalId));
    if (!cust.ok) return { kind: "err", result: resultTransient() };
    const c = cust.value;
    if (!c || c.deleted) {
      return { kind: "err", result: resultCustomerNotFound() };
    }
    if (!customerMetadataMatches(c, input)) {
      return { kind: "err", result: resultCustomerConflict() };
    }
    return { kind: "ok", customer: c };
  }

  // Case 2 — exact metadata search. Never email.
  const search = await safeCall(() =>
    deps.stripe.searchCustomersByMetadata({
      agencyId: input.agencyId,
      ownerUserId: input.ownerUserId,
    }),
  );
  if (!search.ok) return { kind: "err", result: resultTransient() };

  const exact = (search.value ?? []).filter(
    (c) => !!c && !c.deleted && customerMetadataMatches(c, input),
  );
  if (exact.length > 1) {
    return { kind: "err", result: resultCustomerAmbiguous() };
  }
  if (exact.length === 1) {
    const persisted = await persistCustomer(deps, input.agencyId, exact[0].id);
    if (persisted) return { kind: "err", result: persisted };
    return { kind: "ok", customer: exact[0] };
  }

  // Case 3 — create with a stable idempotency key.
  const created = await safeCall(() =>
    deps.stripe.createCustomer({
      agencyId: input.agencyId,
      ownerUserId: input.ownerUserId,
      idempotencyKey: agencyCustomerIdempotencyKey(input.agencyId),
      metadata: agencyCanonicalMetadata(input),
    }),
  );
  if (!created.ok) return { kind: "err", result: resultTransient() };
  const c = created.value;
  if (
    !c ||
    typeof c.id !== "string" ||
    c.id === "" ||
    c.deleted ||
    !customerMetadataMatches(c, input)
  ) {
    return { kind: "err", result: resultCustomerConflict() };
  }
  const persisted = await persistCustomer(deps, input.agencyId, c.id);
  if (persisted) return { kind: "err", result: persisted };
  return { kind: "ok", customer: c };
}

/** Returns a safe transient result on failure, or null on success. */
async function persistCustomer(
  deps: AgencyCheckoutDeps,
  agencyId: string,
  customerId: string,
): Promise<AgencyCheckoutResult | null> {
  const save = await safeCall(() =>
    deps.store.saveCustomerId({ agencyId, customerId }),
  );
  return save.ok ? null : resultTransient();
}

// ---------------------------------------------------------------------------
// Open-session reuse
// ---------------------------------------------------------------------------

type SessionScan =
  | { kind: "reuse"; url: string }
  | { kind: "processing" }
  | { kind: "none"; afterSessionId: string | null }
  | { kind: "support" }
  | { kind: "invalid" }
  | { kind: "transient" };

async function scanExistingSessions(
  input: AgencyCheckoutInput,
  deps: AgencyCheckoutDeps,
  customerId: string,
): Promise<SessionScan> {
  const list = await safeCall(() => deps.stripe.listAllSessions(customerId));
  if (!list.ok) return { kind: "transient" };

  const expected = agencySessionMetadata(input);
  const now = deps.clock.nowSeconds();

  const exact = (list.value ?? []).filter(
    (s) => !!s && sessionMetadataMatches(s, expected),
  );

  const openValid: AgencySessionLike[] = [];
  let sawComplete = false;
  // Latest terminal exact session for this customer. A fresh create
  // after it uses an idempotency key naming it, so Stripe can never
  // replay the terminal session inside the same bucket.
  let terminal: { id: string; expiresAt: number } | null = null;
  const noteTerminal = (s: AgencySessionLike) => {
    if (typeof s.id !== "string" || s.id.trim() === "") return;
    if (s.customer !== customerId) return;
    const expiresAt =
      typeof s.expires_at === "number" && Number.isFinite(s.expires_at)
        ? s.expires_at
        : 0;
    if (
      !terminal ||
      expiresAt > terminal.expiresAt ||
      (expiresAt === terminal.expiresAt && s.id > terminal.id)
    ) {
      terminal = { id: s.id, expiresAt };
    }
  };

  // Single safe recovery for a proven-invalid exact session that may
  // still be payable: expire it in Stripe first. This attempt always
  // returns invalid and creates nothing, whether expiring succeeded
  // or failed, so no second payable session is ever created beside
  // it. On retry the expired session is terminal and a fresh
  // catalog-validated session can be created. A completed session is
  // never expired here.
  const recoverInvalid = async (
    s: AgencySessionLike,
  ): Promise<SessionScan> => {
    if (
      typeof s.id === "string" &&
      s.id.trim() !== "" &&
      s.status !== "complete" &&
      s.status !== "expired"
    ) {
      await expireCheckoutSessionAndConfirm(
        (id) => deps.stripe.expireSession(id),
        s.id,
      );
    }
    return { kind: "invalid" };
  };

  for (const s of exact) {
    const status = typeof s.status === "string" ? s.status : "";
    if (status === "complete") {
      // A completed session only represents an in-flight finalization while it
      // is still current. Malformed identity/expiry or a foreign customer fails
      // closed, and a completed session is never expired by recovery.
      if (typeof s.id !== "string" || s.id.trim() === "") {
        return { kind: "invalid" };
      }
      if (!Number.isFinite(s.expires_at) || (s.expires_at as number) <= 0) {
        return { kind: "invalid" };
      }
      if (s.customer !== customerId) return { kind: "invalid" };

      // Historical completed session (expired): ignore it so a later billing
      // restart is never permanently blocked.
      if (s.expires_at > now) sawComplete = true;
      else noteTerminal(s);
      continue;
    }
    if (status === "expired") {
      noteTerminal(s);
      continue;
    }
    if (status !== "open") {
      // Unknown / malformed exact session state fails closed after
      // expiring the session when it has a usable identity.
      return recoverInvalid(s);
    }
    // Open session: it must be fully well-formed to be considered at all.
    if (typeof s.id !== "string" || s.id.trim() === "") {
      return { kind: "invalid" };
    }
    if (typeof s.expires_at !== "number" || !Number.isFinite(s.expires_at) || s.expires_at <= 0) {
      return recoverInvalid(s);
    }
    if (s.customer !== customerId) return recoverInvalid(s);
    if (s.expires_at <= now) {
      // Expired in practice: not payable, ignore it for reuse.
      noteTerminal(s);
      continue;
    }
    if (!isSafeAgencyCheckoutUrl(s.url)) return recoverInvalid(s);
    openValid.push(s);
  }


  if (openValid.length > 1) return { kind: "support" };
  if (openValid.length === 1) {
    // The reused session must charge the currently configured,
    // catalog-validated price. A session created under an older or wrong
    // price is never handed back, even when its metadata still matches.
    // A transient line-item read failure expires nothing.
    const lineItemsCall = await safeCall(() =>
      deps.stripe.listSessionLineItems(openValid[0].id),
    );
    if (!lineItemsCall.ok) return { kind: "transient" };
    const lineItems = lineItemsCall.value;
    if (
      !Array.isArray(lineItems) ||
      lineItems.length !== 1 ||
      lineItems[0]?.priceId !== input.priceId ||
      lineItems[0]?.quantity !== 1
    ) {
      return recoverInvalid(openValid[0]);
    }
    return { kind: "reuse", url: openValid[0].url as string };
  }
  if (sawComplete) return { kind: "processing" };
  return { kind: "none", afterSessionId: terminal?.id ?? null };
}

// ---------------------------------------------------------------------------
// Orchestrator
// ---------------------------------------------------------------------------

export async function runAgencyCheckout(
  input: AgencyCheckoutInput,
  deps: AgencyCheckoutDeps,
): Promise<AgencyCheckoutResult> {
  // 0. Cross-context guard first — zero dependency work when blocked.
  if (input.crossContext) {
    const blocked = resultFromCrossContext(input.crossContext);
    if (blocked) return blocked;
  }

  // 1. Static validation before any dependency call.
  if (!input.agencyId || !input.ownerUserId) return resultNotOwner();
  if (!isAgencyPlanKey(input.planKey)) return resultInvalidPlan();
  if (typeof input.priceId !== "string" || input.priceId.trim() === "") {
    return resultInvalidPrice();
  }
  if (!isAllowedAgencyOrigin(input.origin)) return resultInvalidOrigin();

  // 2. Canonical customer identity.
  const customer = await resolveOrProvisionCustomer(input, deps);
  if (customer.kind !== "ok") return customer.result;
  const customerId = customer.customer.id;

  // 3. Same-context subscription guard.
  const guard = await evaluateAgencySubscriptionGuard(deps, customerId);
  if (guard.kind === "blocking") return resultSubscriptionExists();
  if (guard.kind === "unknown") return resultUnknownSubStatus();
  if (guard.kind === "transient") return resultTransient();

  // 4. Reuse an existing open Checkout Session when exactly one is valid.
  const scan = await scanExistingSessions(input, deps, customerId);
  if (scan.kind === "transient") return resultTransient();
  if (scan.kind === "support") return resultSupport();
  if (scan.kind === "invalid") return resultSessionInvalid();
  if (scan.kind === "processing") return resultCheckoutProcessing();
  if (scan.kind === "reuse") return resultReady(scan.url);

  // 5. Create a new session with a deterministic idempotency key.
  const nowSec = deps.clock.nowSeconds();
  const expiresAt = nowSec + AGENCY_CHECKOUT_TTL_SECONDS;
  const metadata = agencySessionMetadata(input);
  const idempotencyKey = agencyCheckoutIdempotencyKey(
    input.agencyId,
    input.planKey,
    nowSec,
    scan.kind === "none" ? scan.afterSessionId : null,
  );

  const createCall = await safeCall(() =>
    deps.stripe.createSession({
      customerId,
      priceId: input.priceId,
      metadata,
      successUrl: agencySuccessUrl(input.origin),
      cancelUrl: agencyCancelUrl(input.origin),
      expiresAt,
      idempotencyKey,
    }),
  );
  if (!createCall.ok) return resultTransient();

  const session = createCall.value;
  const returnedOk =
    !!session &&
    typeof session.id === "string" &&
    session.id !== "" &&
    session.status === "open" &&
    isSafeAgencyCheckoutUrl(session.url) &&
    session.customer === customerId &&
    typeof session.expires_at === "number" &&
    session.expires_at === expiresAt &&
    sessionMetadataMatches(session, metadata);
  if (!returnedOk) {
    // A returned session that fails identity validation may still be
    // payable. Expire it before reporting invalid so a retry never
    // creates a second payable session beside it. If expiring cannot
    // be confirmed, report transient and create nothing further.
    if (
      session &&
      typeof session.id === "string" &&
      session.id !== "" &&
      session.status !== "complete" &&
      session.status !== "expired"
    ) {
      const expired = await expireCheckoutSessionAndConfirm(
        (id) => deps.stripe.expireSession(id),
        session.id,
      );
      if (!expired) return resultTransient();
    }
    return resultSessionInvalid();
  }

  return resultReady(session.url as string);
}
