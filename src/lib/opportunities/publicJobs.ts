/**
 * Public job listings (Dec 21, 2026, Bert).
 *
 * Find Work and each eligible active opportunity page are public signed-out.
 * Eligible means the visibility predicate passes, including a valid
 * company phone on the recruiter workspace (website optional).
 * Rules locked with the feature:
 *  - Public view and public share are generic: the share link carries the
 *    job and the share source only, never a referrer and never contact
 *    details.
 *  - A tracked referral requires sign up / sign in, so the referrer can
 *    track it. The tracked link lives inside the signed-in job view.
 *  - Apply and message prompt a free account, then resume the exact
 *    intent (apply / message / refer) on the exact job after sign-in.
 *  - An incoming tracked link's ref is preserved through sign-up and is
 *    never erased by a later generic visit to the same job.
 */

import { formatCpmRate } from './cpmDisplay';

export type PublicJobIntent = 'apply' | 'message' | 'refer';

export interface PublicJob {
  id: string;
  title: string;
  company_name: string;
  description?: string | null;
  hiring_city?: string | null;
  hiring_state?: string | null;
  hiring_states?: string[] | null;
  route_type?: string | null;
  driver_type?: string | null;
  trailer_type?: string | null;
  home_time?: string | null;
  benefits?: string | null;
  requirements?: string | null;
  required_cdl_class?: string | null;
  required_endorsements?: string[] | null;
  min_years_experience?: number | null;
  pay_model?: string | null;
  cpm?: number | null;
  flat_weekly_pay?: number | null;
  percentage_pay?: number | null;
  salary_amount?: number | null;
  salary_frequency?: string | null;
  sign_on_bonus?: number | null;
  estimated_weekly_gross?: number | null;
  estimated_weekly_miles?: number | null;
  detention_pay?: string | null;
  layover_pay?: string | null;
  deadhead_paid?: boolean | null;
  pets_allowed?: boolean | null;
  riders_allowed?: boolean | null;
  forced_dispatch?: boolean | null;
  equipment_year?: string | null;
  employment_model?: string | null;
  team_configuration?: string | null;
  featured?: boolean | null;
  published_at?: string | null;
  expires_at?: string | null;
  verified_carrier?: boolean | null;
  dot_mc_verified?: boolean | null;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isJobId(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

export function parsePublicJobIntent(
  value: string | null | undefined,
): PublicJobIntent | null {
  return value === 'apply' || value === 'message' || value === 'refer'
    ? value
    : null;
}

/** Generic public share link: job + source only. No ref, no contact data. */
export function genericJobShareUrl(jobId: string, source: string): string {
  const params = new URLSearchParams({
    utm_source: source,
    utm_medium: 'share',
  });
  return `https://haultrackerpro.com/jobs/${jobId}?${params.toString()}`;
}

export function genericJobShareText(job: {
  title: string;
  company_name?: string | null;
}): string {
  return `${job.title}${job.company_name ? ` at ${job.company_name}` : ''} — see pay, home time, and equipment before you apply on HaulTrackerPro.`;
}

/**
 * Where a signed-out apply/message/refer tap lands after the free account
 * is created (or after sign-in): the signed-in Find Work view for the
 * exact job, with the intent to resume. An incoming tracked ref rides
 * along so referral tracking survives sign-up.
 */
export function publicJobResumePath(
  jobId: string,
  intent: PublicJobIntent,
  ref?: string | null,
): string {
  const params = new URLSearchParams({ job: jobId, intent });
  if (ref) params.set('ref', ref);
  return `/find-work?${params.toString()}`;
}

export function freeAccountUrl(
  jobId: string,
  intent: PublicJobIntent,
  ref?: string | null,
): string {
  const next = publicJobResumePath(jobId, intent, ref);
  return `/auth?mode=signup&intent=driver&next=${encodeURIComponent(next)}`;
}

export function signInResumeUrl(
  jobId: string,
  intent: PublicJobIntent,
  ref?: string | null,
): string {
  const next = publicJobResumePath(jobId, intent, ref);
  return `/auth?mode=login&next=${encodeURIComponent(next)}`;
}

export interface JobShareAttribution {
  source: string;
  ref: string | null;
  at: string;
}

const shareKey = (jobId: string) => `htp-job-share:${jobId}`;

export function readJobShareAttribution(
  jobId: string,
): JobShareAttribution | null {
  try {
    const raw = localStorage.getItem(shareKey(jobId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<JobShareAttribution>;
    return {
      source: typeof parsed.source === 'string' ? parsed.source : 'direct',
      ref: typeof parsed.ref === 'string' && parsed.ref ? parsed.ref : null,
      at: typeof parsed.at === 'string' ? parsed.at : '',
    };
  } catch {
    return null;
  }
}

/**
 * Remember how this job reached the driver. A tracked ref is sticky: a
 * later generic visit (no ref) never erases it, so the referrer keeps
 * their tracking. A newer tracked ref replaces the older one.
 */
export function rememberJobShareAttribution(
  jobId: string,
  source: string | null | undefined,
  ref: string | null | undefined,
): void {
  if (!isJobId(jobId)) return;
  try {
    const existing = readJobShareAttribution(jobId);
    const nextRef = ref && isJobId(ref) ? ref : existing?.ref ?? null;
    const next: JobShareAttribution = {
      source: source || existing?.source || 'direct',
      ref: nextRef,
      at: new Date().toISOString(),
    };
    localStorage.setItem(shareKey(jobId), JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
}

export function publicJobPayLabel(job: PublicJob): string {
  if (job.flat_weekly_pay)
    return `$${Number(job.flat_weekly_pay).toLocaleString()}/week`;
  if (job.cpm) return `${formatCpmRate(job.cpm)}/mile`;
  if (job.percentage_pay) return `${job.percentage_pay}% pay`;
  if (job.salary_amount) {
    const period =
      job.salary_frequency === 'monthly'
        ? '/month'
        : job.salary_frequency === 'annual' || job.salary_frequency === 'yearly'
          ? '/year'
          : '/week';
    return `$${Number(job.salary_amount).toLocaleString()}${period}`;
  }
  if (job.estimated_weekly_gross)
    return `About $${Number(job.estimated_weekly_gross).toLocaleString()}/week estimated`;
  return 'Pay details in the listing';
}

export function publicJobPlace(job: PublicJob): string {
  return (
    [job.hiring_city, job.hiring_state].filter(Boolean).join(', ') ||
    (job.hiring_states ?? []).filter(Boolean).join(', ')
  );
}

export const PUBLIC_FIND_WORK_TITLE =
  'Find Work — Truck Driving Jobs With Pay and Home Time Up Front | HaulTrackerPro';
export const PUBLIC_FIND_WORK_DESCRIPTION =
  'Browse active truck driving jobs without an account. Pay, home time, and equipment are on every listing. Apply or message the recruiter with a free HaulTrackerPro account.';
