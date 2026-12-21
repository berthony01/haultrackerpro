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
