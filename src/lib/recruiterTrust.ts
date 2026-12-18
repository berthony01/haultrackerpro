/** Locked Batch B1 (Dec 18): recruiter my-way pure rules.
 * Honest verification only: a DOT/MC badge says exactly what was checked.
 * Numbers a recruiter typed are self-reported until an admin verifies them
 * against the carrier record. Reviews exist only after a real hire. */

export type DotMcState = 'verified' | 'self_reported' | 'not_provided' | 'rejected';
export interface DotMcBadge { state: DotMcState; label: string; detail: string }

export function dotMcBadge(profile: {
  dot_number?: string | null; mc_number?: string | null;
  dot_mc_verification_status?: string | null;
} | null | undefined): DotMcBadge {
  const dot = (profile?.dot_number ?? '').trim();
  const mc = (profile?.mc_number ?? '').trim();
  const numbers = [dot ? `DOT ${dot}` : '', mc ? `MC ${mc}` : ''].filter(Boolean).join(' · ');
  const status = profile?.dot_mc_verification_status ?? 'unverified';
  if (status === 'verified' && numbers)
    return { state: 'verified', label: 'DOT/MC verified', detail: `${numbers} checked by HaulTrackerPro.` };
  if (status === 'rejected')
    return { state: 'rejected', label: 'DOT/MC not verified', detail: 'The carrier numbers provided did not pass verification.' };
  if (numbers)
    return { state: 'self_reported', label: 'DOT/MC self-reported', detail: `${numbers} provided by the recruiter, not yet verified.` };
  return { state: 'not_provided', label: 'DOT/MC not provided', detail: 'This recruiter has not provided carrier DOT or MC numbers.' };
}

export interface PayTransparencyInput {
  pay_model?: string | null; cpm?: string | number | null;
  flat_weekly_pay?: string | number | null; percentage_rate?: string | number | null;
  salary_amount?: string | number | null; other_weekly_gross?: string | number | null;
  detention_pay?: string | null; layover_pay?: string | null;
  home_time?: string | null; equipment_year?: string | null; trailer_type?: string | null;
  title?: string | null; description?: string | null;
}

const num = (v: string | number | null | undefined) => {
  const n = Number(v); return Number.isFinite(n) ? n : 0;
};

/** Pay transparency required to publish: real pay basis, accessorial terms,
 * home time and equipment. Bait ranges in copy are blocked, not guessed. */
export function payTransparencyBlockers(input: PayTransparencyInput): string[] {
  const blockers: string[] = [];
  const model = input.pay_model ?? 'unknown';
  if (model === 'cpm' && num(input.cpm) <= 0) blockers.push('Publish requires the exact CPM rate drivers will be paid.');
  if (model === 'flat_weekly' && num(input.flat_weekly_pay) <= 0) blockers.push('Publish requires the exact flat weekly pay.');
  if (model === 'percentage' && num(input.percentage_rate) <= 0) blockers.push('Publish requires the exact percentage rate.');
  if (model === 'salary' && num(input.salary_amount) <= 0) blockers.push('Publish requires the exact salary amount.');
  if (model === 'other' && num(input.other_weekly_gross) <= 0) blockers.push('Publish requires the supported weekly gross for this pay method.');
  if (!['cpm', 'flat_weekly', 'percentage', 'salary', 'mixed', 'other'].includes(model))
    blockers.push('Publish requires a selected pay model with exact numbers.');
  if (!(input.detention_pay ?? '').trim())
    blockers.push('Publish requires detention pay terms. Write the rate, or write None if detention is not paid.');
  if (!(input.layover_pay ?? '').trim())
    blockers.push('Publish requires layover pay terms. Write the rate, or write None if layover is not paid.');
  if (!(input.home_time ?? '').trim()) blockers.push('Publish requires home time.');
  if (!(input.equipment_year ?? '').trim() && !(input.trailer_type ?? '').trim())
    blockers.push('Publish requires equipment details (trailer type or equipment year).');
  const copy = `${input.title ?? ''} ${input.description ?? ''}`;
  const range = copy.match(/\$\s?([\d,]+)\s*(?:-|to)\s*\$\s?([\d,]+)/i);
  if (range) {
    const lo = Number(range[1].replace(/,/g, '')), hi = Number(range[2].replace(/,/g, ''));
    if (lo > 0 && hi / lo >= 1.5)
      blockers.push('Remove the wide pay range from the listing copy. Publish the exact pay basis instead of a bait range.');
  }
  if (/\bup to\s+\$[\d,]+/i.test(copy))
    blockers.push('Remove "up to" pay claims from the listing copy. Publish the exact pay basis.');
  return blockers;
}

export const LISTING_LIFETIME_DAYS = 30;
export type StaleState = 'fresh' | 'expiring_soon' | 'expired' | 'no_expiry_recorded';
export function listingStaleState(expiresAt: string | null | undefined, now = new Date()): { state: StaleState; label: string } {
  if (!expiresAt) return { state: 'no_expiry_recorded', label: 'No expiry recorded. Renew to confirm this listing is still open.' };
  const ms = new Date(expiresAt).getTime() - now.getTime();
  if (!Number.isFinite(ms)) return { state: 'no_expiry_recorded', label: 'Expiry could not be read. Renew to confirm this listing.' };
  if (ms <= 0) return { state: 'expired', label: 'Expired. Drivers no longer see this listing until you renew it.' };
  const days = Math.ceil(ms / 86400000);
  if (days <= 5) return { state: 'expiring_soon', label: `Expires in ${days} day${days === 1 ? '' : 's'}. Renew if the seat is still open.` };
  return { state: 'fresh', label: `Confirmed open. Expires in ${days} days.` };
}

/** Response time from real application timestamps. First response is the
 * first status move away from new; still-new applications count as waiting,
 * never as a fast response. */
export function responseTimeStats(apps: { status: string; created_at: string; updated_at: string }[], now = new Date()) {
  const responded = apps.filter(a => a.status !== 'new');
  const hours = responded.map(a => (new Date(a.updated_at).getTime() - new Date(a.created_at).getTime()) / 3600000)
    .filter(h => Number.isFinite(h) && h >= 0);
  const waiting = apps.filter(a => a.status === 'new');
  const oldestWaitingHours = waiting.length
    ? Math.max(...waiting.map(a => (now.getTime() - new Date(a.created_at).getTime()) / 3600000)) : null;
  return {
    respondedCount: hours.length,
    avgFirstResponseHours: hours.length ? Math.round((hours.reduce((s, h) => s + h, 0) / hours.length) * 10) / 10 : null,
    waitingCount: waiting.length,
    oldestWaitingHours: oldestWaitingHours == null ? null : Math.round(oldestWaitingHours * 10) / 10,
    within48hPct: hours.length ? Math.round((hours.filter(h => h <= 48).length / hours.length) * 100) : null,
  };
}

export function canReviewRecruiter(applicationStatus: string | null | undefined): boolean {
  return applicationStatus === 'hired';
}

export interface OnboardingFacts {
  applicationStatus: string;
  relationshipStatus: string | null;
  telegramGroupBound: boolean;
  firstLoadAssigned: boolean;
  inviteStatus: string | null;
}
export function onboardingSteps(facts: OnboardingFacts) {
  return [
    { key: 'hired', label: 'Hire completed', done: facts.applicationStatus === 'hired', detail: facts.applicationStatus === 'hired' ? 'Application is marked hired.' : 'Complete the hire first.' },
    { key: 'dispatch_connect', label: 'Dispatch connection approved by driver', done: facts.relationshipStatus === 'active',
      detail: facts.relationshipStatus === 'active' ? 'Driver approved the connection.'
        : facts.inviteStatus === 'pending' ? 'Invite sent. The driver still approves the connection.'
        : 'Send the dispatch connection invite. The driver approves it.' },
    { key: 'telegram_group', label: 'Telegram driver group bound', done: facts.telegramGroupBound,
      detail: facts.telegramGroupBound ? 'Per-driver group is mapped.' : 'Bind the per-driver Telegram group after the connection is active.' },
    { key: 'first_load', label: 'First load assigned', done: facts.firstLoadAssigned,
      detail: facts.firstLoadAssigned ? 'A dispatched load exists for this driver.' : 'Assign the first load from Dispatch or the group.' },
  ];
}
