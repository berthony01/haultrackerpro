// Shared Stripe billing catalog and pure helpers.
//
// Runtime-neutral: no Deno globals, no URL imports, no Stripe SDK imports,
// no environment reads. Edge function adapters read Deno.env themselves and
// pass values in. This module is directly importable by Vitest.
//
// The catalog below is the amount authority for checkout. Environment
// variables name WHICH Stripe price object to use; they are never trusted
// for WHAT it charges. Before any checkout session is created (or a ready
// session is handed back), the configured price is retrieved from Stripe
// and checked against this catalog. A mismatch fails closed so the amount
// charged can never silently differ from the amount displayed.
//
// Price identity is authoritative: the price itself must carry metadata
// app=haultrackerpro and plan_key equal to the catalog plan key below
// (pro_monthly, recruiter_growth, agency_team, and so on). That metadata
// was set on all nine Stripe prices on 2026-12-27. A same-amount price
// from another plan therefore fails closed instead of charging under the
// wrong identity. The expanded product may be shared across plans, so a
// differing product plan_key never overrides exact price identity; a
// product app value, when present, must still match.
//
// Amounts verified against live Stripe and the website on 2026-12-27:
// Driver Pro $19.99/mo and $179.88/yr; Recruiter Starter $19, Growth $49,
// Fleet $149 (existing or agency-included access only, new standalone
// checkout stays blocked in create-recruiter-checkout); Agency Starter $29,
// Team $79, Growth $149, Scale $249. All USD, recurring, interval_count 1.

export type StripeCatalogPlanKey =
  | "pro_monthly"
  | "pro_yearly"
  | "recruiter_starter"
  | "recruiter_growth"
  | "recruiter_fleet"
  | "agency_starter"
  | "agency_team"
  | "agency_growth"
  | "agency_scale";

export interface ExpectedStripePrice {
  unitAmountCents: number;
  currency: "usd";
  interval: "month" | "year";
  intervalCount: 1;
}

export const EXPECTED_STRIPE_PRICES: Readonly<
  Record<StripeCatalogPlanKey, ExpectedStripePrice>
> = {
  pro_monthly: { unitAmountCents: 1999, currency: "usd", interval: "month", intervalCount: 1 },
  pro_yearly: { unitAmountCents: 17988, currency: "usd", interval: "year", intervalCount: 1 },
  recruiter_starter: { unitAmountCents: 1900, currency: "usd", interval: "month", intervalCount: 1 },
  recruiter_growth: { unitAmountCents: 4900, currency: "usd", interval: "month", intervalCount: 1 },
  recruiter_fleet: { unitAmountCents: 14900, currency: "usd", interval: "month", intervalCount: 1 },
  agency_starter: { unitAmountCents: 2900, currency: "usd", interval: "month", intervalCount: 1 },
  agency_team: { unitAmountCents: 7900, currency: "usd", interval: "month", intervalCount: 1 },
  agency_growth: { unitAmountCents: 14900, currency: "usd", interval: "month", intervalCount: 1 },
  agency_scale: { unitAmountCents: 24900, currency: "usd", interval: "month", intervalCount: 1 },
};

/** Structural shape of the Stripe Price fields this module reads. */
export interface StripePriceLike {
  id?: string | null;
  active?: boolean | null;
  type?: string | null;
  currency?: string | null;
  unit_amount?: number | null;
  metadata?: Record<string, string> | null;
  product?:
    | string
    | {
        id?: string | null;
        metadata?: Record<string, string> | null;
      }
    | null;
  recurring?: {
    interval?: string | null;
    interval_count?: number | null;
  } | null;
}

function metadataIdentityMatches(
  planKey: StripeCatalogPlanKey,
  metadata: Record<string, string> | null | undefined,
): boolean {
  return metadata?.["app"] === "haultrackerpro" &&
    metadata?.["plan_key"] === planKey;
}

function priceMetadataIdentityConflicts(
  planKey: StripeCatalogPlanKey,
  metadata: Record<string, string> | null | undefined,
): boolean {
  if (!metadata) return false;
  const app = metadata["app"];
  const plan = metadata["plan_key"];
  return (app !== undefined && app !== "haultrackerpro") ||
    (plan !== undefined && plan !== planKey);
}

function productAppConflicts(
  metadata: Record<string, string> | null | undefined,
): boolean {
  if (!metadata) return false;
  const app = metadata["app"];
  return app !== undefined && app !== "haultrackerpro";
}

export type StripePriceValidation =
  | { ok: true }
  | { ok: false; reason: string };

/**
 * Check a retrieved Stripe price against the catalog entry for a plan.
 * Every field must match exactly; anything missing or different is a
 * mismatch. The reason is a stable code, safe to log, and never contains
 * IDs or amounts from Stripe.
 */
export function validateStripePriceAgainstCatalog(
  planKey: StripeCatalogPlanKey,
  configuredPriceId: string,
  price: StripePriceLike | null | undefined,
): StripePriceValidation {
  const expected = EXPECTED_STRIPE_PRICES[planKey];
  if (!expected) return { ok: false, reason: "unknown_plan" };
  if (!price || typeof price !== "object") {
    return { ok: false, reason: "price_missing" };
  }
  if (price.id !== configuredPriceId) {
    return { ok: false, reason: "price_id_mismatch" };
  }
  if (price.active !== true) return { ok: false, reason: "price_inactive" };
  if (price.type !== "recurring") {
    return { ok: false, reason: "price_not_recurring" };
  }
  if (price.unit_amount !== expected.unitAmountCents) {
    return { ok: false, reason: "price_amount_mismatch" };
  }
  if (
    typeof price.currency !== "string" ||
    price.currency.toLowerCase() !== expected.currency
  ) {
    return { ok: false, reason: "price_currency_mismatch" };
  }
  if (price.recurring?.interval !== expected.interval) {
    return { ok: false, reason: "price_interval_mismatch" };
  }
  if (price.recurring?.interval_count !== expected.intervalCount) {
    return { ok: false, reason: "price_interval_count_mismatch" };
  }
  const productMetadata = price.product && typeof price.product === "object"
    ? price.product.metadata
    : null;
  if (
    priceMetadataIdentityConflicts(planKey, price.metadata) ||
    productAppConflicts(productMetadata)
  ) {
    return { ok: false, reason: "price_identity_mismatch" };
  }
  // Price-level identity is required. Matching product metadata alone is
  // never enough, because a shared product cannot name one exact plan.
  if (!metadataIdentityMatches(planKey, price.metadata)) {
    return { ok: false, reason: "price_identity_missing" };
  }
  return { ok: true };
}

export type ConfiguredPriceCheck =
  | { ok: true }
  | { ok: false; kind: "mismatch"; reason: string }
  | { ok: false; kind: "transient"; reason: string };

/**
 * Retrieve the configured price through the injected gateway and validate
 * it against the catalog. A retrieval failure is transient (fail closed,
 * retryable); a retrieved price that does not match the catalog is a
 * configuration mismatch (fail closed, needs an operator fix). Callers
 * must not create or hand back a checkout session unless this returns ok.
 */
export async function validateConfiguredStripePrice(input: {
  planKey: StripeCatalogPlanKey;
  priceId: string;
  retrievePrice: (priceId: string) => Promise<StripePriceLike | null>;
}): Promise<ConfiguredPriceCheck> {
  let price: StripePriceLike | null;
  try {
    price = await input.retrievePrice(input.priceId);
  } catch {
    return { ok: false, kind: "transient", reason: "price_retrieve_failed" };
  }
  const validation = validateStripePriceAgainstCatalog(
    input.planKey,
    input.priceId,
    price,
  );
  if (validation.ok === false) {
    return { ok: false, kind: "mismatch", reason: validation.reason };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Subscription period fields (Stripe basil API)
// ---------------------------------------------------------------------------

export interface StripeSubscriptionPeriodLike {
  current_period_start?: number | null;
  current_period_end?: number | null;
  items?: {
    data?: Array<{
      current_period_start?: number | null;
      current_period_end?: number | null;
    } | null> | null;
  } | null;
}

function validEpochSeconds(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v) && v > 0;
}

/**
 * Read the current period from a Stripe subscription. The basil API
 * (2025-08-27.basil, pinned in the edge functions) moved
 * current_period_start/current_period_end from the subscription onto its
 * items; older webhook endpoint versions still send them at the top
 * level. Items win when present, top level is the fallback, and a missing
 * or malformed value yields null instead of throwing or producing an
 * invalid date. With several items the period spans the earliest start
 * to the latest end.
 */
export function getStripeSubscriptionPeriod(
  subscription: StripeSubscriptionPeriodLike | null | undefined,
): { startSeconds: number | null; endSeconds: number | null } {
  const itemStarts: number[] = [];
  const itemEnds: number[] = [];
  for (const item of subscription?.items?.data ?? []) {
    if (validEpochSeconds(item?.current_period_start)) {
      itemStarts.push(item.current_period_start);
    }
    if (validEpochSeconds(item?.current_period_end)) {
      itemEnds.push(item.current_period_end);
    }
  }
  const startSeconds = itemStarts.length > 0
    ? Math.min(...itemStarts)
    : validEpochSeconds(subscription?.current_period_start)
      ? subscription.current_period_start
      : null;
  const endSeconds = itemEnds.length > 0
    ? Math.max(...itemEnds)
    : validEpochSeconds(subscription?.current_period_end)
      ? subscription.current_period_end
      : null;
  return { startSeconds, endSeconds };
}

export function epochSecondsToIso(seconds: number | null): string | null {
  return validEpochSeconds(seconds)
    ? new Date(seconds * 1000).toISOString()
    : null;
}

// ---------------------------------------------------------------------------
// Billing portal configuration
// ---------------------------------------------------------------------------

export type PortalConfigurationResolution =
  | { kind: "omit" }
  | { kind: "use"; configurationId: string }
  | { kind: "invalid" };

/**
 * Resolve an optional Stripe billing portal configuration ID from an
 * environment value supplied by the caller. Unset or blank means omit the
 * parameter (Stripe account default configuration). A set value must look
 * like a portal configuration ID (bpc_ prefix); anything else is invalid
 * and callers fail closed rather than silently falling back to a default
 * configuration that may expose the wrong products. This only supports
 * passing a configuration; it does not prove any live configuration
 * exists or what it allows.
 */
export function resolvePortalConfiguration(
  envValue: string | null | undefined,
): PortalConfigurationResolution {
  if (envValue == null || envValue.trim() === "") return { kind: "omit" };
  const configurationId = envValue.trim();
  if (!/^bpc_[A-Za-z0-9]+$/.test(configurationId)) return { kind: "invalid" };
  return { kind: "use", configurationId };
}

// ---------------------------------------------------------------------------
// Webhook ordering: always apply the latest subscription state
// ---------------------------------------------------------------------------

export interface StripeSubscriptionIdentityLike {
  id?: string | null;
  customer?: string | { id?: string | null } | null;
}

function customerIdOf(
  subscription: StripeSubscriptionIdentityLike | null | undefined,
): string | null {
  const customer = subscription?.customer;
  if (typeof customer === "string" && customer !== "") return customer;
  if (customer && typeof customer === "object" && typeof customer.id === "string") {
    return customer.id;
  }
  return null;
}

/**
 * Stripe does not guarantee webhook delivery order, and an event payload
 * is a snapshot from when the event was created. Applying snapshots in
 * arrival order lets a stale event overwrite newer billing state. The
 * guard used here re-retrieves the subscription from Stripe at processing
 * time and applies that latest state, so an out-of-order older event
 * re-applies current truth instead of rolling it back. The retrieved
 * subscription must be the same subscription on the same customer as the
 * event snapshot; anything else throws a stable error so the idempotency
 * ledger marks the event failed and Stripe retries. Residual risk: two
 * deliveries racing inside the retrieve-to-write window can still
 * interleave; a durable per-subscription event timestamp would need a
 * schema change and is not claimed here.
 */
export async function resolveLatestStripeSubscription<
  T extends StripeSubscriptionIdentityLike,
>(input: {
  eventSubscription: T;
  retrieveSubscription: (subscriptionId: string) => Promise<T | null>;
}): Promise<T> {
  const eventSub = input.eventSubscription;
  const subscriptionId = typeof eventSub?.id === "string" ? eventSub.id : "";
  if (subscriptionId === "") {
    throw new Error("webhook_subscription_id_missing");
  }
  const latest = await input.retrieveSubscription(subscriptionId);
  if (!latest || latest.id !== subscriptionId) {
    throw new Error("webhook_subscription_retrieve_mismatch");
  }
  const eventCustomer = customerIdOf(eventSub);
  const latestCustomer = customerIdOf(latest);
  if (!eventCustomer || !latestCustomer || eventCustomer !== latestCustomer) {
    throw new Error("webhook_subscription_customer_mismatch");
  }
  return latest;
}

/**
 * Extract the subscription ID from an invoice object across API versions:
 * legacy top-level `subscription`, and basil
 * `parent.subscription_details.subscription`. Returns null for invoices
 * with no subscription (one-off invoices are never billing state here).
 */
export function invoiceSubscriptionId(
  invoice: unknown,
): string | null {
  if (!invoice || typeof invoice !== "object") return null;
  const inv = invoice as Record<string, unknown>;
  const legacy = inv["subscription"];
  if (typeof legacy === "string" && legacy !== "") return legacy;
  if (
    legacy && typeof legacy === "object" &&
    typeof (legacy as Record<string, unknown>)["id"] === "string"
  ) {
    return (legacy as Record<string, unknown>)["id"] as string;
  }
  const parent = inv["parent"];
  if (parent && typeof parent === "object") {
    const details = (parent as Record<string, unknown>)["subscription_details"];
    if (details && typeof details === "object") {
      const sub = (details as Record<string, unknown>)["subscription"];
      if (typeof sub === "string" && sub !== "") return sub;
      if (
        sub && typeof sub === "object" &&
        typeof (sub as Record<string, unknown>)["id"] === "string"
      ) {
        return (sub as Record<string, unknown>)["id"] as string;
      }
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Checkout and portal return origins
// ---------------------------------------------------------------------------

/**
 * Exact origins allowed as checkout success/cancel and portal return
 * targets. Includes the rehearsal preview origin so checkout proof can
 * run there; authentication and payment gates are unchanged, and no
 * wildcard or lookalike origin is permitted.
 */
export const BILLING_ALLOWED_ORIGINS: readonly string[] = [
  "https://haultrackerpro.com",
  "https://www.haultrackerpro.com",
  "https://haultrackerpro.pages.dev",
  "https://rehearsal.haultrackerpro.pages.dev",
];

export function isAllowedBillingOrigin(origin: unknown): origin is string {
  return typeof origin === "string" &&
    BILLING_ALLOWED_ORIGINS.includes(origin);
}
