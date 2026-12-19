/**
 * Verified hire anonymous reviews pure helpers.
 *
 * Reviews exist only after a real hire through HaulTrackerPro, one per
 * milestone. Anonymous is the default. The company can respond and can
 * never edit or delete a review; only moderation can hide one.
 */

export type ReviewMilestone = '30_day' | '60_day' | '90_day' | 'exit';
export type AnyReviewMilestone = ReviewMilestone | 'post_hire';

export const REVIEW_MILESTONES: {
  value: ReviewMilestone;
  label: string;
  days: number | null;
  hint: string;
}[] = [
  { value: '30_day', label: '30 days after hire', days: 30, hint: 'First month: pay accuracy, dispatch, home time.' },
  { value: '60_day', label: '60 days after hire', days: 60, hint: 'Second month: did the deal hold up?' },
  { value: '90_day', label: '90 days after hire', days: 90, hint: 'Third month: would you sign again?' },
  { value: 'exit', label: 'After leaving', days: null, hint: 'Exit review. Confirm you left the company.' },
];

export function reviewMilestoneLabel(milestone: string | null | undefined): string {
  if (milestone === 'post_hire') return 'Verified hire review';
  return REVIEW_MILESTONES.find((m) => m.value === milestone)?.label
    ?? 'Verified hire review';
}

export interface MilestoneEligibility {
  eligible: boolean;
  unlockAt: Date | null;
  reason: string;
}

/** Client-side mirror of the server rule, for honest UI only. The RPC
 * re-checks eligibility against the recorded hire date. */
export function milestoneEligibility(
  milestone: ReviewMilestone,
  hireStartedAt: string | Date | null | undefined,
  applicationStatus: string | null | undefined,
  now: Date = new Date(),
): MilestoneEligibility {
  if (applicationStatus !== 'hired') {
    return { eligible: false, unlockAt: null, reason: 'Reviews open after a completed hire.' };
  }
  const def = REVIEW_MILESTONES.find((m) => m.value === milestone);
  if (!def || def.days === null) {
    return { eligible: true, unlockAt: null, reason: 'Exit review needs your confirmation that you left.' };
  }
  const hired = hireStartedAt ? new Date(hireStartedAt) : null;
  if (!hired || Number.isNaN(hired.getTime())) {
    return { eligible: false, unlockAt: null, reason: 'Hire date not recorded yet. The server will confirm eligibility.' };
  }
  const unlockAt = new Date(hired.getTime() + def.days * 24 * 60 * 60 * 1000);
  if (now >= unlockAt) {
    return { eligible: true, unlockAt, reason: `${def.label} milestone reached.` };
  }
  return {
    eligible: false,
    unlockAt,
    reason: `Unlocks ${unlockAt.toLocaleDateString()} (${def.days} days after hire).`,
  };
}

export const REVIEW_REPORT_REASONS: { value: string; label: string }[] = [
  { value: 'personal_information', label: 'Contains personal information' },
  { value: 'harassment', label: 'Harassment or threats' },
  { value: 'false_claim', label: 'False claim' },
  { value: 'spam', label: 'Spam' },
  { value: 'other', label: 'Other' },
];

export function reviewAuthorLabel(review: {
  anonymous?: boolean | null;
  author_label?: string | null;
}): string {
  if (review.author_label) return review.author_label;
  return review.anonymous === false ? 'Verified driver' : 'Anonymous verified hire';
}

/** Separate scores, never blended. Each score needs 3+ verified
 * milestone reviews (30/60/90/exit) before a number shows. Below that,
 * show the count and date range with "not enough verified driver
 * reviews yet". Scores never carry driver names. */
export const DRIVER_SCORE_THRESHOLD = 3;

export interface DriverScore {
  score: number | null;
  review_count: number;
  threshold: number;
  insufficient_sample: boolean;
  date_from: string | null;
  date_to: string | null;
}

export const RECRUITER_SCORE_LABEL = 'Recruiter Score';
export const RECRUITER_SCORE_BLURB =
  'The individual recruiter: honesty of the pitch, communication, and whether pay and home-time promises matched.';
export const COMPANY_SCORE_LABEL = 'Company Score';
export const COMPANY_SCORE_BLURB =
  'The company or carrier after hire: pay, home time, equipment, dispatch and respect at 30, 60 and 90 days and after leaving.';

export const ANTI_COERCION_COPY =
  'Updating is your choice only. Nobody at the company can edit, delete or change your review or your ratings, and nobody should pressure you to change them. If anyone does, report the review and tell HaulTrackerPro. Your original review stays on record.';

export function scoreDateRangeLabel(score: DriverScore | null | undefined): string {
  if (!score || !score.date_from || !score.date_to) {
    return 'No verified milestone reviews yet.';
  }
  const fmt = (d: string) => new Date(d).toLocaleDateString(undefined, {
    month: 'short', day: 'numeric', year: 'numeric',
  });
  return score.date_from === score.date_to
    ? `Verified reviews on ${fmt(score.date_from)}.`
    : `Verified reviews ${fmt(score.date_from)} to ${fmt(score.date_to)}.`;
}

export function driverScoreHeadline(
  label: string,
  score: DriverScore | null | undefined,
): string {
  if (!score || score.insufficient_sample || score.score == null) {
    const count = score?.review_count ?? 0;
    return `${label}: not enough verified driver reviews yet (${count} of ${DRIVER_SCORE_THRESHOLD} needed).`;
  }
  return `${label}: ${score.score} from ${score.review_count} verified driver reviews.`;
}

/** Pure mirror of the server separation rule, for tests and honest UI.
 * A recruiter rating never moves the company score and vice versa.
 * Legacy post_hire reviews never move either score. */
export function computeSeparateScores(
  reviews: Array<{
    milestone: string;
    recruiter_rating: number | null;
    company_rating: number | null;
    created_at: string;
    moderation_status?: string | null;
    withdrawn?: boolean | null;
    withdrawn_at?: string | null;
  }>,
): { recruiter_score: DriverScore; company_score: DriverScore } {
  const scored = reviews.filter((r) =>
    ['30_day', '60_day', '90_day', 'exit'].includes(r.milestone)
    && r.moderation_status !== 'hidden'
    && r.withdrawn !== true && !r.withdrawn_at);
  const build = (pick: (r: typeof scored[number]) => number | null): DriverScore => {
    const rows = scored.filter((r) => pick(r) != null);
    const count = rows.length;
    const dates = rows.map((r) => r.created_at).sort();
    return {
      score: count >= DRIVER_SCORE_THRESHOLD
        ? Math.round((rows.reduce((sum, r) => sum + (pick(r) ?? 0), 0) / count) * 100) / 100
        : null,
      review_count: count,
      threshold: DRIVER_SCORE_THRESHOLD,
      insufficient_sample: count < DRIVER_SCORE_THRESHOLD,
      date_from: dates[0] ?? null,
      date_to: dates[dates.length - 1] ?? null,
    };
  };
  return {
    recruiter_score: build((r) => r.recruiter_rating),
    company_score: build((r) => r.company_rating),
  };
}

export function moderationOutcomeLabel(
  outcome: string | null | undefined,
  reasonCategory?: string | null,
): string | null {
  if (outcome === 'under_review') return 'Under review by moderation';
  if (outcome === 'kept') return 'Appeal reviewed: kept by moderation';
  if (outcome === 'removed') {
    return reasonCategory
      ? `Removed by moderation (${reasonCategory.replace(/_/g, ' ')})`
      : 'Removed by moderation';
  }
  return null;
}

export const RECRUITER_PROOF_SECTIONS = [
  { key: 'recruiter_score', label: 'Recruiter Score', blurb: 'Individual recruiter conduct from verified driver reviews. Needs 3 reviews.' },
  { key: 'company_score', label: 'Company Score', blurb: 'Company after hire from verified milestone reviews. Needs 3 reviews.' },
  { key: 'reviews', label: 'Anonymous verified reviews', blurb: 'Milestone review text with no driver names, plus company responses.' },
  { key: 'moderation', label: 'Moderation record', blurb: 'Counts of reviews under review, kept after appeal, and removed by moderation.' },
] as const;

export type RecruiterProofSectionKey = (typeof RECRUITER_PROOF_SECTIONS)[number]['key'];

export function recruiterProofShareUrl(
  origin: string,
  slug: string | null,
  token?: string | null,
): string {
  const path = slug ? `/proof/recruiter/${slug}` : '/proof/recruiter';
  return token ? `${origin}${path}?t=${encodeURIComponent(token)}` : `${origin}${path}`;
}

/** Plain-text lines for the premium PDF snapshot. The live profile is
 * the source of truth; the PDF carries its generated date and the live
 * link so a stale or revoked snapshot can always be checked. */
export function recruiterProofPdfLines(input: {
  recruiterName?: string | null;
  companyName?: string | null;
  headline?: string | null;
  recruiterScore?: DriverScore | null;
  companyScore?: DriverScore | null;
  // undefined = section hidden by the recruiter, omitted from the PDF.
  // null = section shown but no verified reviews yet.
  moderationSummary?: { under_review: number; kept: number; removed: number } | null;
  liveUrl: string;
  generatedAt: Date;
}): string[] {
  const lines = [
    'HaulTrackerPro Recruiter Proof',
    `${input.recruiterName ?? 'Recruiter'}${input.companyName ? ` · ${input.companyName}` : ''}`,
  ];
  if (input.headline) lines.push(input.headline);
  if (input.recruiterScore !== undefined) {
    lines.push(
      '',
      driverScoreHeadline(RECRUITER_SCORE_LABEL, input.recruiterScore),
      RECRUITER_SCORE_BLURB,
      scoreDateRangeLabel(input.recruiterScore),
    );
  }
  if (input.companyScore !== undefined) {
    lines.push(
      '',
      driverScoreHeadline(COMPANY_SCORE_LABEL, input.companyScore),
      COMPANY_SCORE_BLURB,
      scoreDateRangeLabel(input.companyScore),
    );
  }
  lines.push(
    '',
    'Scores are separate and never blended. Each needs 3 or more verified milestone driver reviews (30, 60, 90 days and after leaving). Anonymous by default; no driver names. Sections the recruiter kept private are not shown.',
  );
  if (input.moderationSummary) {
    lines.push(
      `Moderation record: ${input.moderationSummary.under_review} under review, ${input.moderationSummary.kept} kept after appeal, ${input.moderationSummary.removed} removed by moderation. The company can respond and appeal; it cannot edit or delete reviews.`,
    );
  }
  lines.push(
    '',
    `Generated ${input.generatedAt.toLocaleString()}. This PDF is a snapshot. The live profile is the source of truth: ${input.liveUrl}`,
    'If the private share link was regenerated or revoked, a QR encoding that old link stops opening the live profile. A published public page stays live until unpublished. This PDF stays readable as a dated snapshot.',
  );
  return lines;
}
