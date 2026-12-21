/**
 * Existing-driver free Driver Pro month (Bert lock Dec 20, 2026).
 *
 * Drivers who joined before the Dec 20, 2026 domain move were snapshotted
 * server-side into public.driver_pro_grants (migration
 * 20261220230000_existing_driver_pro_month.sql). The month is claim-based:
 * 30 days of Driver Pro from the claim tap, no card, then back to Free.
 * It replaces the 7-day driver trial for this cohort (no stacking in
 * either direction); only a grant that lapses unclaimed frees the trial.
 */
export type DriverProGrantStatus =
  | 'available'
  | 'active'
  | 'expired'
  | 'converted'
  | 'lapsed';

export interface DriverProGrant {
  user_id: string;
  campaign: string;
  status: DriverProGrantStatus;
  claim_deadline: string;
  claimed_at: string | null;
  starts_at: string | null;
  ends_at: string | null;
}

/** Claim-by instant shown in copy; server row is the source of truth. */
export const DRIVER_PRO_GRANT_CLAIM_DEADLINE = '2027-03-20T21:09:00Z';
export const DRIVER_PRO_GRANT_DAYS = 30;

export function grantIsClaimable(
  grant: DriverProGrant | null | undefined,
  now = Date.now(),
): boolean {
  return (
    !!grant &&
    grant.status === 'available' &&
    Date.parse(grant.claim_deadline) > now
  );
}

export function grantIsActive(
  grant: DriverProGrant | null | undefined,
  now = Date.now(),
): boolean {
  return (
    !!grant &&
    grant.status === 'active' &&
    !!grant.ends_at &&
    Date.parse(grant.ends_at) > now
  );
}

/**
 * While a grant is available, running, used, or converted to paid, the
 * 7-day driver trial must not be offered or started. A lapsed (never
 * claimed) grant is the only state that frees the trial again.
 */
export function grantBlocksDriverTrial(
  grant: DriverProGrant | null | undefined,
  now = Date.now(),
): boolean {
  if (!grant) return false;
  if (grant.status === 'available') return Date.parse(grant.claim_deadline) > now;
  return grant.status === 'active' || grant.status === 'expired' || grant.status === 'converted';
}

/** Subscription shape the grant surfaces need (from useSubscription). */
export interface GrantSubscriptionState {
  planKey?: string | null;
  status?: string | null;
  currentPeriodEnd?: string | null;
  isLoading?: boolean;
}

/**
 * Audit fix D-1 (Dec 20, 2026): a holder who already subscribed must not
 * be invited to claim. Mirrors the claim RPC blocker: a Pro plan key in
 * an active, preview, or past-due state. A claimable grant cannot be the
 * source of that state (the grant itself only starts at claim), so any
 * such row is a paid or Stripe-backed plan that wins over the offer.
 */
export function subscriptionBlocksGrantClaim(
  sub: GrantSubscriptionState | null | undefined,
): boolean {
  if (!sub) return false;
  const proPlan = sub.planKey === 'pro_monthly' || sub.planKey === 'pro_yearly';
  return proPlan && ['active', 'trialing', 'past_due'].includes(sub.status ?? ''); // trial-allowlist
}

/**
 * What a grant surface may show, given both the grant row and the live
 * subscription row. Audit fixes D-1/D-2: never offer a claim to an
 * already-Pro holder, and never say the free month is active when the
 * subscription row is no longer the no-card grant row (subscribe then
 * cancel inside the window: paid wins, the grant never resumes, and the
 * server settles it to converted on the next grant read). While the
 * subscription is still loading, show nothing rather than flash an
 * offer or an active-month claim that may be wrong.
 */
export function grantDisplayState(
  grant: DriverProGrant | null | undefined,
  sub: GrantSubscriptionState | null | undefined,
  now = Date.now(),
): 'claim' | 'active' | null {
  if (!grant || sub?.isLoading) return null;
  if (grantIsActive(grant, now) && grant.ends_at) {
    const grantRowShape =
      (sub?.planKey === 'pro_monthly' || sub?.planKey === 'pro_yearly') &&
      sub?.status === 'trialing' && // trial-allowlist
      !!sub?.currentPeriodEnd &&
      // Same instant; allow sub-second serialization differences.
      Math.abs(Date.parse(sub.currentPeriodEnd) - Date.parse(grant.ends_at)) < 1000;
    return grantRowShape ? 'active' : null;
  }
  if (grantIsClaimable(grant, now)) {
    return subscriptionBlocksGrantClaim(sub) ? null : 'claim';
  }
  return null;
}

export function grantDaysRemaining(endsAt: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((Date.parse(endsAt) - now) / 86400000));
}

const GRANT_ERROR_MESSAGES: Record<string, string> = {
  grant_not_available: 'This free month is not available on this account.',
  grant_already_claimed: 'Your free Driver Pro month is already running.',
  grant_already_used: 'You have already used your free Driver Pro month. Your data is preserved; continue at $19.99/month when ready.',
  grant_claim_window_closed: 'The claim window for the free Driver Pro month has closed.',
  driver_trial_already_used: 'You have already used the 7-day Driver Pro trial, so the free month cannot be added on top.',
  paid_plan_already_active: 'Driver Pro is already active on your account, so there is no free month to claim.',
  grant_billing_review_needed: 'We need to review your billing record before this can start. Contact support@haultrackerpro.com and we will sort it out.',
  driver_workspace_required: 'Turn on Driver tools first, then claim your free month.',
  not_authenticated: 'Please sign in again, then claim your free month.',
};

export function plainGrantError(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : String((error as { message?: unknown } | null)?.message ?? error ?? '');
  for (const [code, message] of Object.entries(GRANT_ERROR_MESSAGES)) {
    if (raw.includes(code)) return message;
  }
  return 'Could not claim your free month. Please try again in a moment.';
}

/** Fired after a successful claim so useSubscription refetches at once. */
export const DRIVER_PRO_GRANT_CLAIMED_EVENT = 'htp:driver-pro-grant-claimed';
