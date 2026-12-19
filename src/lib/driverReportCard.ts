/** Driver Report Card: driver-owned proof, pure types + honest formatting.
 *
 * Server rules live in 20261219040500_driver_report_card.sql. Ratings come
 * only from verified relationships (completed dispatched loads or verified
 * hires), the rating company is always identified to the driver, a category
 * score shows only at 3+ eligible verified ratings with count and date
 * range, disputed ratings are excluded while under review, and ratings
 * expire from scores after 12 months. Private by default; the driver
 * chooses what their share link shows. Free for every verified driver,
 * no Pro gate anywhere. No secret blacklist, no ranking.
 */

export const REPORT_CATEGORIES = [
  { key: 'communication', label: 'Communication', blurb: 'Clear, timely updates with dispatch and customers.' },
  { key: 'safety', label: 'Safety', blurb: 'Safe driving, equipment checks and incident-free work.' },
  { key: 'reliability', label: 'Reliability', blurb: 'Shows up, delivers as agreed, honors commitments.' },
  { key: 'paperwork', label: 'Paperwork', blurb: 'BOL, POD and logs turned in complete and on time.' },
  { key: 'professionalism', label: 'Professionalism', blurb: 'Respectful conduct with customers, staff and other drivers.' },
] as const;

export type ReportCategoryKey = (typeof REPORT_CATEGORIES)[number]['key'];
export type ReportSectionKey = ReportCategoryKey | 'rating_details';

export const REPORT_SECTIONS: { key: ReportSectionKey; label: string; blurb: string }[] = [
  ...REPORT_CATEGORIES.map(c => ({ key: c.key as ReportSectionKey, label: c.label, blurb: c.blurb })),
  { key: 'rating_details', label: 'Rating details', blurb: 'Individual ratings with the company name, date, factual basis and any dispute note. Expired ratings never show.' },
];

export const REPORT_SCORE_THRESHOLD = 3;
export const REPORT_EXPIRY_MONTHS = 12;

export const ANTI_BLACKLIST_COPY =
  'This report card belongs to the driver. There is no secret blacklist: ' +
  'no hidden company-to-company notes, no do-not-hire flags, and no ranking. ' +
  'The driver sees every rating, who gave it, when, and the factual basis. ' +
  'Nothing is shared with other companies except what the driver chooses ' +
  'to show on their own share link.';

export interface ReportCategoryScore {
  category: ReportCategoryKey;
  score: number | null;
  threshold: number;
  eligible_count: number;
  total_count: number;
  disputed_count: number;
  expired_count: number;
  insufficient_sample: boolean;
  date_from: string | null;
  date_to: string | null;
}

export type DisputeStatus = 'none' | 'open' | 'company_responded' | 'upheld' | 'rejected';

export interface ReportRating {
  id: string;
  category: ReportCategoryKey;
  score: number;
  factual_basis: string;
  company_name: string;
  basis_type: 'dispatched_load' | 'verified_hire';
  basis_label: string;
  created_at: string;
  expires_at: string;
  is_expired: boolean;
  dispute_status: DisputeStatus;
  dispute_note: string | null;
  disputed_at: string | null;
  company_response: string | null;
  company_responded_at: string | null;
  moderation_status: 'visible' | 'hidden';
  moderation_outcome: string | null;
  moderation_note: string | null;
  moderated_at: string | null;
  driver_user_id?: string;
  driver_name?: string;
}

export interface BonusCriteria {
  id: string;
  recruiter_id: string;
  driver_user_id: string;
  company_name: string;
  category: ReportCategoryKey;
  threshold_score: number;
  amount: number;
  currency: string;
  period_start: string;
  period_end: string;
  plain_terms: string;
  status: string;
  snapshot: Record<string, unknown>;
  created_at: string;
  progress: { rating_count: number; current_average: number | null; threshold_met: boolean };
}

export interface ReportCardSettings {
  is_public: boolean;
  share_slug: string | null;
  share_enabled: boolean;
  has_share_link: boolean;
  headline: string | null;
  sections: Partial<Record<ReportSectionKey, boolean>>;
  show_name: boolean;
}

export interface MyReportCard {
  driver_name: string | null;
  threshold: number;
  expiry_months: number;
  settings: ReportCardSettings;
  categories: Partial<Record<ReportCategoryKey, ReportCategoryScore>>;
  ratings: ReportRating[];
  bonuses: BonusCriteria[];
}

export interface PublicReportCard {
  driver_name: string;
  headline: string | null;
  sections: Partial<Record<ReportSectionKey, boolean>>;
  threshold: number;
  expiry_months: number;
  categories: Partial<Record<ReportCategoryKey, ReportCategoryScore>>;
  ratings: ReportRating[];
}

export interface EligibleDriver {
  driver_user_id: string;
  driver_name: string;
  basis_type: 'dispatched_load' | 'verified_hire';
  load_id: string | null;
  application_id: string | null;
  completed_loads: number;
  latest_completed_at: string | null;
}

export const categoryLabel = (key: string): string =>
  REPORT_CATEGORIES.find(c => c.key === key)?.label ?? key;

const fmtDate = (iso: string): string =>
  new Date(iso.length === 10 ? `${iso}T00:00:00` : iso)
    .toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });

export const ratingDateLabel = (iso: string): string => fmtDate(iso);

/** Score only at/above threshold; below it, plain words, never a number. */
export function categoryScoreLabel(c: ReportCategoryScore | undefined): { value: string; detail: string } {
  if (!c || c.score == null) {
    const count = c?.eligible_count ?? 0;
    return {
      value: 'Not enough verified ratings yet',
      detail: `${count} eligible verified rating${count === 1 ? '' : 's'} so far. The score shows at ${REPORT_SCORE_THRESHOLD} so one rating never defines it.`,
    };
  }
  const range = c.date_from
    ? ` Ratings recorded ${fmtDate(c.date_from)}${c.date_to && c.date_to !== c.date_from ? ` to ${fmtDate(c.date_to)}` : ''}.`
    : '';
  return {
    value: `${c.score} / 5`,
    detail: `From ${c.eligible_count} verified ratings.${range}`,
  };
}

/** A rating counts toward scores only when visible, unexpired, and not
 * under dispute review or upheld. Mirrors the server aggregate. */
export function ratingCountsTowardScore(r: ReportRating, now = new Date()): boolean {
  return r.moderation_status === 'visible'
    && new Date(r.expires_at).getTime() > now.getTime()
    && (r.dispute_status === 'none' || r.dispute_status === 'rejected');
}

export function computeCategories(
  ratings: ReportRating[], now = new Date(),
): Record<ReportCategoryKey, ReportCategoryScore> {
  const out = {} as Record<ReportCategoryKey, ReportCategoryScore>;
  for (const { key } of REPORT_CATEGORIES) {
    const rows = ratings.filter(r => r.category === key);
    const eligible = rows.filter(r => ratingCountsTowardScore(r, now));
    const dates = eligible.map(r => r.created_at.slice(0, 10)).sort();
    out[key] = {
      category: key,
      score: eligible.length >= REPORT_SCORE_THRESHOLD
        ? Math.round((eligible.reduce((s, r) => s + r.score, 0) / eligible.length) * 100) / 100
        : null,
      threshold: REPORT_SCORE_THRESHOLD,
      eligible_count: eligible.length,
      total_count: rows.length,
      disputed_count: rows.filter(r => r.dispute_status === 'open' || r.dispute_status === 'company_responded').length,
      expired_count: rows.filter(r => new Date(r.expires_at).getTime() <= now.getTime()).length,
      insufficient_sample: eligible.length < REPORT_SCORE_THRESHOLD,
      date_from: dates[0] ?? null,
      date_to: dates[dates.length - 1] ?? null,
    };
  }
  return out;
}

export function disputeLabel(r: ReportRating): string | null {
  switch (r.dispute_status) {
    case 'open': return 'Disputed by driver. Excluded from scores while under review.';
    case 'company_responded': return 'Disputed by driver. The company responded; still excluded from scores while under review.';
    case 'upheld': return 'Dispute upheld by moderation. This rating does not count and does not show on the shared page.';
    case 'rejected': return 'Dispute reviewed and not upheld. The rating counts again; the driver note stays visible.';
    default: return null;
  }
}

/** Top verdict, plain words. Never invents strength the data cannot back. */
export function reportCardVerdict(card: {
  categories: Partial<Record<ReportCategoryKey, ReportCategoryScore>>;
  ratings: ReportRating[];
}): { headline: string; nextAction: string } {
  const total = card.ratings.length;
  const scored = REPORT_CATEGORIES.filter(c => card.categories[c.key]?.score != null);
  if (total === 0) {
    return {
      headline: 'No verified ratings yet. Your report card is private and empty.',
      nextAction: 'Ratings can only come from companies you actually worked with: a completed dispatched load or a verified hire. Nothing can be added behind your back.',
    };
  }
  if (scored.length === 0) {
    return {
      headline: `${total} verified rating${total === 1 ? '' : 's'} recorded. Category scores show at ${REPORT_SCORE_THRESHOLD} eligible ratings each, so small samples never mislead.`,
      nextAction: 'Review every rating below. You can dispute any rating that is factually wrong, and you choose if and what to share.',
    };
  }
  return {
    headline: `${scored.length} of 5 categories scored from verified ratings: ${scored.map(c => `${c.label} ${card.categories[c.key]?.score}/5`).join(', ')}.`,
    nextAction: 'Share only the sections you choose with your link or PDF. You can rotate or revoke the link at any time.',
  };
}

export const reportSlugProblem = (slug: string): string | null => {
  const s = slug.trim().toLowerCase();
  if (!s) return null;
  if (!/^[a-z0-9][a-z0-9-]{2,47}$/.test(s)) {
    return 'Use 3 to 48 lowercase letters, numbers or dashes, starting with a letter or number.';
  }
  if (['admin', 'api', 'auth', 'dashboard', 'dispatch', 'driver', 'login', 'proof', 'recruiter', 'settings', 'support'].includes(s)) {
    return 'That name is reserved. Pick another.';
  }
  return null;
};

export const reportShareUrl = (origin: string, slug: string | null, token?: string | null): string => {
  const path = slug ? `/proof/driver/${slug}` : '/proof/driver';
  return token ? `${origin}${path}?t=${encodeURIComponent(token)}` : `${origin}${path}`;
};

export function bonusProgressLabel(b: BonusCriteria): string {
  const p = b.progress;
  const terms = `${categoryLabel(b.category)} average of ${b.threshold_score}/5 or higher between ${fmtDate(b.period_start)} and ${fmtDate(b.period_end)} for a $${Number(b.amount).toLocaleString()} bonus from ${b.company_name}.`;
  if (p.rating_count === 0) {
    return `${terms} No eligible ratings in this period yet.`;
  }
  return `${terms} So far: ${p.current_average}/5 from ${p.rating_count} eligible rating${p.rating_count === 1 ? '' : 's'}${p.threshold_met ? ', at or above the threshold right now' : ', below the threshold right now'}. HaulTrackerPro tracks progress only; any bonus is paid externally by the company and is not guaranteed.`;
}
