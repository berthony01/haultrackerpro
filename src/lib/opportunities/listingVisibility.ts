/**
 * Why an ACTIVE listing is not showing to drivers or the public
 * (Option A, Bert Dec 21, 2026: the company phone gate wins).
 *
 * The server visibility predicate is unchanged: active + admin approved +
 * unexpired + manageable recruiter workspace (the readiness rule, which
 * requires a valid company phone) + not a QA fixture. It does NOT require
 * published_at (that column only orders results), so this selector must
 * not invent a published_at reason either. This pure selector
 * mirrors that predicate so Manage Opportunities and Admin can name the
 * exact hidden reason instead of leaving an active listing silently
 * invisible. Once the recruiter saves the missing piece (for example a
 * valid company phone), the existing predicate shows the listing in the
 * public list, public detail, share link, and signed-in driver list
 * automatically. No repost is needed.
 */
import type { RecruiterProfile } from './recruiterEligibility';
import {
  resolveRecruiterReadiness,
  type ReadinessToken,
} from './resolveRecruiterReadiness';
import type { RecruiterQaPublicationContext } from './publicationStatus';

export interface ListingVisibilityInput {
  status: string;
  admin_review_status: string | null;
  published_at: string | null;
  expires_at?: string | null;
}

export interface HiddenReason {
  code: string;
  /** Plain reason, naming exactly what is missing or blocking. */
  label: string;
  /** True when the recruiter can fix it in the readiness/profile fields. */
  fixableInProfile: boolean;
}

export interface ListingVisibility {
  /** True only when every known visibility component passes. */
  isShowing: boolean;
  /** Empty when showing, or when the listing is not active. */
  hiddenReasons: HiddenReason[];
}

const READINESS_REASON: Record<ReadinessToken, string> = {
  suspended: 'recruiter access is suspended',
  recruiter_name: 'add your recruiter name',
  company_name: 'add your company name',
  recruiter_email_missing: 'add a recruiter email address',
  recruiter_email_invalid: 'enter a valid recruiter email address',
  company_phone:
    'add a valid company phone (a company website is optional)',
  company_type: 'choose your company type',
  dot_or_mc: 'add a DOT or MC number for your carrier account',
  posting_terms: 'review and accept the current posting terms',
};

/**
 * @param profile  The recruiter profile (null = no profile on file), or
 *                 undefined when the surface cannot read it (staff view).
 *                 Undefined never invents a reason; only listing-side
 *                 reasons are reported then.
 * @param qaContext QA fixture context when known; 'unknown' never invents
 *                 a QA reason (Admin does not check QA fixtures).
 */
export function listingVisibility(
  opportunity: ListingVisibilityInput,
  profile: RecruiterProfile | null | undefined,
  qaContext: RecruiterQaPublicationContext = 'unknown',
  now: number = Date.now(),
): ListingVisibility {
  if (opportunity.status !== 'active') {
    return { isShowing: false, hiddenReasons: [] };
  }
  const reasons: HiddenReason[] = [];
  if (qaContext === 'qa_only') {
    reasons.push({
      code: 'qa_fixture',
      label: 'QA listing, hidden from drivers and the public on purpose',
      fixableInProfile: false,
    });
  }
  if (opportunity.admin_review_status === 'rejected') {
    reasons.push({
      code: 'rejected',
      label: 'this opportunity was rejected in review',
      fixableInProfile: false,
    });
  } else if (opportunity.admin_review_status === 'pending') {
    reasons.push({
      code: 'pending',
      label: 'publication is still pending',
      fixableInProfile: false,
    });
  } else if (opportunity.admin_review_status !== 'approved') {
    reasons.push({
      code: 'not_approved',
      label: 'publication has not completed',
      fixableInProfile: false,
    });
  }
  // D4: no published_at reason. The server predicate (list_public_jobs,
  // get_public_job, list_driver_visible_opportunities) shows an active,
  // approved, unexpired listing from a manageable workspace even when
  // published_at is null; the column only orders results.
  const expires = opportunity.expires_at
    ? Date.parse(opportunity.expires_at)
    : NaN;
  if (Number.isFinite(expires) && expires <= now) {
    reasons.push({
      code: 'expired',
      label: 'the listing has expired; renew it to show drivers again',
      fixableInProfile: false,
    });
  }
  if (profile !== undefined) {
    const readiness = resolveRecruiterReadiness(profile);
    for (const token of readiness.missing) {
      reasons.push({
        code: token,
        label: READINESS_REASON[token],
        fixableInProfile: token !== 'suspended',
      });
    }
  }
  return { isShowing: reasons.length === 0, hiddenReasons: reasons };
}

/** Badge text for an active listing that is not showing, e.g.
 * "Active, not showing to drivers: add a valid company phone". */
export function hiddenBadgeLabel(reasons: HiddenReason[]): string {
  if (reasons.length === 0) return 'Active, not showing to drivers';
  const first = reasons[0].label;
  const rest =
    reasons.length > 1
      ? ` (+${reasons.length - 1} more below)`
      : '';
  return `Active, not showing to drivers: ${first}${rest}`;
}

/**
 * Conditional auto-appear copy (D3). Saving one piece only shows the
 * listing when it was the last remaining reason, so the copy must say
 * "every reason above" and, when a non-profile reason also blocks,
 * name that saving the profile alone will not show it yet.
 */
export function autoAppearCopy(
  reasons: HiddenReason[],
  audience: 'owner' | 'admin' = 'owner',
): string {
  const hasNonProfile = reasons.some((r) => !r.fixableInProfile);
  const surfaces =
    'Find Work, on its public page, and in the signed-in driver list';
  if (audience === 'admin') {
    return hasNonProfile
      ? 'Saving the profile pieces alone will not show it yet: every reason above must be resolved first. Once every reason above is resolved, it appears automatically. No repost needed.'
      : 'Once the recruiter saves every reason above, it appears automatically. No repost needed.';
  }
  return hasNonProfile
    ? `Saving the profile pieces alone will not show it yet: every reason above must be resolved first. Once every reason above is resolved, it appears in ${surfaces} automatically. No repost needed.`
    : `Once every reason above is saved, it appears in ${surfaces} automatically. No repost needed.`;
}
