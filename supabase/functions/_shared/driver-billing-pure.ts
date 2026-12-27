// Phase 1A — canonical driver Stripe billing identity: pure decision logic.
// No Deno, no network, no Supabase/Stripe SDK imports. This file must stay
// import-clean so it can be unit-tested directly from Vitest with zero
// runtime shims.

export const DRIVER_PLAN_PRICE_ENV: Record<string, string> = {
  pro_monthly: "STRIPE_PRO_MONTHLY_PRICE_ID",
  pro_yearly: "STRIPE_PRO_YEARLY_PRICE_ID",
};

export class DriverBillingConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DriverBillingConflictError";
  }
}

export interface DriverPriceConfig {
  pro_monthly?: string | null;
  pro_yearly?: string | null;
}

/** Resolve a plan key from a Stripe price ID against an explicit price
 *  config. Returns null for any price that is not a configured driver
 *  price — callers MUST NOT grant Pro for a null result. Never defaults to
 *  "pro_monthly".
 */
export function resolveDriverPlanKeyFromConfig(
  priceId: string | null | undefined,
  config: DriverPriceConfig,
): string | null {
  if (!priceId) return null;
  if (config.pro_monthly && priceId === config.pro_monthly) return "pro_monthly";
  if (config.pro_yearly && priceId === config.pro_yearly) return "pro_yearly";
  return null;
}

export function isDriverPriceIdInConfig(
  priceId: string | null | undefined,
  config: DriverPriceConfig,
): boolean {
  return resolveDriverPlanKeyFromConfig(priceId, config) !== null;
}

export function getDriverPriceAllowlistFromConfig(config: DriverPriceConfig): string[] {
  return [config.pro_monthly, config.pro_yearly].filter((v): v is string => !!v);
}

export type SubscriptionRow =
  | { stripe_customer_id?: string | null; stripe_subscription_id?: string | null }
  | null
  | undefined;

export type StripeSubscriptionLike = {
  id: string;
  status: string;
  customer: string | { id: string };
  metadata?: Record<string, string> | null;
  items?: { data?: { price?: { id?: string | null } | null }[] };
};

export type DriverCustomerDecision =
  | { action: "use_existing"; customerId: string }
  | { action: "derive_from_subscription"; subscriptionId: string }
  | { action: "adopt_legacy_profile"; customerId: string; requiresSubscriptionValidation: string | null }
  | { action: "none_available" };

/**
 * Pure precedence decision for "which driver Stripe customer id should we
 * use", given already-fetched rows. Performs no I/O itself — callers
 * execute the indicated follow-up (e.g. retrieving a subscription from
 * Stripe, or checking cross-context tables).
 *
 * Precedence:
 *   1. subscriptions.stripe_customer_id (canonical) if present.
 *   2. subscriptions.stripe_subscription_id (canonical) with no customer id
 *      yet — derive from the live Stripe subscription.
 *   3. profiles.stripe_customer_id (legacy mirror) — only if nothing
 *      canonical exists yet.
 *   4. Nothing available.
 */
export function decideDriverCustomerResolution(
  subRow: SubscriptionRow,
  profileRow: SubscriptionRow,
): DriverCustomerDecision {
  if (subRow?.stripe_customer_id) {
    return { action: "use_existing", customerId: subRow.stripe_customer_id };
  }
  if (subRow?.stripe_subscription_id) {
    return { action: "derive_from_subscription", subscriptionId: subRow.stripe_subscription_id };
  }
  if (profileRow?.stripe_customer_id) {
    return {
      action: "adopt_legacy_profile",
      customerId: profileRow.stripe_customer_id,
      requiresSubscriptionValidation: profileRow.stripe_subscription_id ?? null,
    };
  }
  return { action: "none_available" };
}

/** Validate that a Stripe subscription is safely usable as the driver's
 *  canonical subscription: it must not be tagged recruiter/agency, and its
 *  price must be a configured driver price.
 */
export function validateDriverSubscription(
  sub: StripeSubscriptionLike,
  config: DriverPriceConfig,
): { valid: true; customerId: string; priceId: string } | { valid: false; reason: string } {
  const billingContext = sub.metadata?.billing_context;
  if (billingContext === "recruiter" || billingContext === "agency") {
    return { valid: false, reason: `subscription ${sub.id} is tagged billing_context="${billingContext}"` };
  }
  const priceId = sub.items?.data?.[0]?.price?.id ?? "";
  if (!isDriverPriceIdInConfig(priceId, config)) {
    return { valid: false, reason: `subscription ${sub.id} does not use a configured driver price` };
  }
  const customerId = typeof sub.customer === "string" ? sub.customer : sub.customer.id;
  return { valid: true, customerId, priceId };
}

// ---------------------------------------------------------------------------
// Manual override classification and check-subscription decision
// ---------------------------------------------------------------------------

export interface DriverSubscriptionRowLike {
  status?: string | null;
  plan_key?: string | null;
  stripe_subscription_id?: string | null;
  trial_end?: string | null;
  current_period_end?: string | null;
}

export interface DriverProfileBillingLike {
  subscription_status?: string | null;
  subscription_expires_at?: string | null;
  stripe_subscription_id?: string | null;
}

function isFutureIso(value: string | null | undefined, nowMs: number): boolean {
  if (!value) return false;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && parsed > nowMs;
}

function isPastOrInvalidIso(
  value: string | null | undefined,
  nowMs: number,
): boolean {
  if (!value) return false;
  const parsed = Date.parse(value);
  return !Number.isFinite(parsed) || parsed <= nowMs;
}

const DRIVER_PRO_PLAN_KEYS: ReadonlySet<string> = new Set([
  "pro_monthly",
  "pro_yearly",
]);

/**
 * A genuine manual override is Pro granted without a Stripe subscription:
 * a no-card trial or free-month grant (status trialing, no Stripe
 * subscription id, trial end in the future), an admin/manual active row
 * (status active on a Pro plan, no Stripe subscription id, and no period
 * end or a future period end), or a legacy profile-only Pro flag with no
 * subscription row and no Stripe subscription id anywhere.
 *
 * A stored status of active or a profile flag of pro is NOT a manual
 * override when the row carries a Stripe subscription id: that is simply
 * the last synced state of a Stripe subscription, and treating it as an
 * override is what previously made check-subscription unable to downgrade
 * a driver whose Stripe subscription had expired or been canceled. An
 * expired trial, an active row whose period end has passed, and a profile
 * flag whose expiry has passed are likewise not overrides.
 */
export function hasGenuineDriverManualOverride(
  row: DriverSubscriptionRowLike | null | undefined,
  profile: DriverProfileBillingLike | null | undefined,
  nowMs: number,
): boolean {
  const rowHasStripeSub = !!row?.stripe_subscription_id;
  const profileHasStripeSub = !!profile?.stripe_subscription_id;
  if (rowHasStripeSub || profileHasStripeSub) return false;

  if (row) {
    const onProPlan = !!row.plan_key && DRIVER_PRO_PLAN_KEYS.has(row.plan_key);
    if (
      row.status === "trialing" && onProPlan &&
      isFutureIso(row.trial_end, nowMs)
    ) {
      return true;
    }
    if (
      row.status === "active" && onProPlan &&
      !isPastOrInvalidIso(row.current_period_end, nowMs)
    ) {
      return true;
    }
    // A subscription row exists but is not itself a live manual grant
    // (free, canceled, expired trial, expired period). A leftover profile
    // flag in that state is a stale mirror, not an override.
    return false;
  }

  // No subscription row at all: a legacy profile-only Pro flag counts,
  // provided it has not expired.
  return profile?.subscription_status === "pro" &&
    !isPastOrInvalidIso(profile?.subscription_expires_at, nowMs);
}

/** Stripe statuses after which driver Pro must end. past_due is
 *  deliberately absent: existing past-due behavior is preserved by the
 *  sync path, not re-decided here. */
export const DRIVER_TERMINAL_STRIPE_STATUSES: ReadonlySet<string> = new Set([
  "canceled",
  "incomplete_expired",
  "unpaid",
]);

export type DriverCheckSubscriptionDecision =
  | { action: "preserve_manual"; subscribed: true }
  | { action: "downgrade"; subscribed: false }
  | { action: "sync_stripe"; subscribed: boolean }
  | { action: "preserve_stored_transient"; subscribed: boolean };

/**
 * Decide what check-subscription should do once it knows the stored row,
 * the profile mirror, and the live Stripe subscription status (null when
 * no Stripe subscription was found on the driver customer).
 *
 * - A terminal Stripe status downgrades unless a genuine manual override
 *   exists. The stored active status or profile pro flag left over from
 *   that same Stripe subscription never blocks the downgrade.
 * - No Stripe subscription at all preserves only a genuine manual
 *   override; anything else downgrades, including an expired no-card
 *   trial or an expired manual period.
 * - A non-terminal Stripe status syncs from Stripe. Active and trialing
 *   subscribe; past_due, incomplete, and paused keep the previously
 *   stored subscribed state (existing past-due behavior is preserved, no
 *   new grace policy is invented here).
 * - If a stored Stripe subscription id could not be retrieved, stored
 *   state is preserved untouched: a transient Stripe read failure must
 *   never downgrade a paying driver.
 */
export function decideDriverCheckSubscription(input: {
  row: DriverSubscriptionRowLike | null | undefined;
  profile: DriverProfileBillingLike | null | undefined;
  stripeStatus: string | null;
  storedSubscriptionRetrieveFailed: boolean;
  nowMs: number;
}): DriverCheckSubscriptionDecision {
  const { row, profile, stripeStatus, nowMs } = input;
  const genuineManual = hasGenuineDriverManualOverride(row, profile, nowMs);

  const storedSubscriptionId = row?.stripe_subscription_id ??
    profile?.stripe_subscription_id;
  if (input.storedSubscriptionRetrieveFailed && storedSubscriptionId) {
    const storedSubscribed = genuineManual ||
      (row?.status === "active" &&
        !!row.plan_key && DRIVER_PRO_PLAN_KEYS.has(row.plan_key)) ||
      profile?.subscription_status === "pro";
    return { action: "preserve_stored_transient", subscribed: storedSubscribed };
  }

  if (stripeStatus === null) {
    return genuineManual
      ? { action: "preserve_manual", subscribed: true }
      : { action: "downgrade", subscribed: false };
  }

  if (DRIVER_TERMINAL_STRIPE_STATUSES.has(stripeStatus)) {
    return genuineManual
      ? { action: "preserve_manual", subscribed: true }
      : { action: "downgrade", subscribed: false };
  }

  if (stripeStatus === "active" || stripeStatus === "trialing") {
    return { action: "sync_stripe", subscribed: true };
  }

  // past_due / incomplete / paused / unknown non-terminal: sync the row
  // from Stripe but keep the previously stored subscribed state.
  const previouslySubscribed = genuineManual ||
    row?.status === "active" ||
    profile?.subscription_status === "pro";
  return { action: "sync_stripe", subscribed: previouslySubscribed };
}
