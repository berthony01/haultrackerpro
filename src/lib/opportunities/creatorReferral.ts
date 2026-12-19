/**
 * Creator referral marketplace (basic) pure helpers.
 *
 * Truth locks: a tracked link only credits a creator when the driver
 * applies through it and consents to credit the referrer. Bonus terms
 * shown in the marketplace are the recruiter's current settings; the
 * locked snapshot is taken when the credited referral is created.
 * HaulTrackerPro does not process or guarantee referral payments, and
 * no caption may promise income or a bonus.
 */

export const CREATOR_DISCLOSURE =
  '#ad I may earn a referral bonus from the company if you apply through my link, consent to credit me, and get hired. Bonus terms are set by the company and locked when your referral is created. Nothing is guaranteed.';

export const CREATOR_BONUS_SNAPSHOT_WARNING =
  'Terms shown here are the company\u2019s current referral settings. The terms that count are the locked snapshot saved when a credited referral is created. If the company changes its settings later, your existing referrals keep their locked terms.';

export const CREATOR_PAYOUT_NOTE =
  'HaulTrackerPro does not process referral payments. The company pays externally, marks it paid here, and you confirm receipt or flag not paid.';

const RESERVED_HANDLES = new Set([
  'admin', 'support', 'official', 'haultrackerpro', 'haultracker',
  'moderator', 'system', 'verified',
]);

export function normalizeCreatorHandle(raw: string): string {
  return raw.trim().toLowerCase().replace(/^@+/, '');
}

export function creatorHandleError(raw: string): string | null {
  const handle = normalizeCreatorHandle(raw);
  if (!/^[a-z0-9][a-z0-9_-]{2,29}$/.test(handle)) {
    return 'Use 3 to 30 lowercase letters, numbers, dashes or underscores.';
  }
  if (RESERVED_HANDLES.has(handle)) return 'That handle is reserved.';
  return null;
}

/** Tracked creator link. Reuses the existing share_ref chain: the ref is
 * the creator's user id, the source is recorded on the application. */
export function creatorShareUrl(
  jobId: string,
  creatorUserId: string,
  source = 'creator',
): string {
  const params = new URLSearchParams({
    job: jobId,
    utm_source: source,
    utm_medium: 'creator_referral',
    ref: creatorUserId,
  });
  return `https://haultrackerpro.com/jobs/${jobId}?${params.toString()}`;
}

export interface CreatorCaptionInput {
  title: string;
  companyName?: string | null;
  link: string;
  bonusAmount?: number | string | null;
  waitingPeriodDays?: number | null;
}

function bonusLine(input: CreatorCaptionInput): string {
  const amount = Number(input.bonusAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return 'Check the listing for the company\u2019s current referral terms before you apply.';
  }
  const wait = Number(input.waitingPeriodDays);
  const waitText = Number.isFinite(wait) && wait > 0
    ? ` after the company\u2019s ${wait}-day waiting period`
    : '';
  return `The company currently lists a $${amount.toLocaleString()} referral bonus${waitText}. Terms are locked when a credited referral is created and can change for future referrals.`;
}

export interface CreatorCaptionTemplate {
  id: string;
  label: string;
  build: (input: CreatorCaptionInput) => string;
}

export const CREATOR_CAPTION_TEMPLATES: CreatorCaptionTemplate[] = [
  {
    id: 'straight',
    label: 'Straight talk',
    build: (input) => [
      `${input.title}${input.companyName ? ` at ${input.companyName}` : ''}. Read the pay, home time and equipment on the listing before you apply.`,
      bonusLine(input),
      `Apply here: ${input.link}`,
      CREATOR_DISCLOSURE,
    ].join('\n\n'),
  },
  {
    id: 'checklist',
    label: 'Read the deal',
    build: (input) => [
      `Before you sign with anybody, read the deal. This ${input.title} listing${input.companyName ? ` from ${input.companyName}` : ''} puts pay and home time up front on HaulTrackerPro.`,
      bonusLine(input),
      `See it and decide for yourself: ${input.link}`,
      CREATOR_DISCLOSURE,
    ].join('\n\n'),
  },
  {
    id: 'short',
    label: 'Short post',
    build: (input) => [
      `Drivers: ${input.title}${input.companyName ? ` at ${input.companyName}` : ''} is open. Details first, application second: ${input.link}`,
      CREATOR_DISCLOSURE,
    ].join('\n\n'),
  },
];

export function buildCreatorCaption(
  templateId: string,
  input: CreatorCaptionInput,
): string {
  const template = CREATOR_CAPTION_TEMPLATES.find((t) => t.id === templateId)
    ?? CREATOR_CAPTION_TEMPLATES[0];
  return template.build(input);
}

/** Plain-language payout state for a credited referral. External payment
 * only: "marked paid" is the recruiter's claim until the creator
 * confirms receipt. */
export function creatorPayoutLabel(referral: {
  status: string;
  referrer_receipt_status?: string | null;
}): string {
  if (referral.status === 'marked_paid_externally') {
    if (referral.referrer_receipt_status === 'confirmed') {
      return 'Paid externally, receipt confirmed by you';
    }
    if (referral.referrer_receipt_status === 'not_paid') {
      return 'Marked paid by the company, you flagged not paid';
    }
    return 'Marked paid externally, confirm receipt';
  }
  if (referral.status === 'eligible_for_bonus') {
    return 'Eligible under locked terms, waiting on company payment';
  }
  if (referral.status === 'closed_not_hired') return 'Closed, not hired';
  return 'In progress, no payout due yet';
}

export function needsPayoutConfirm(referral: {
  status: string;
  referrer_receipt_status?: string | null;
}): boolean {
  return referral.status === 'marked_paid_externally'
    && (referral.referrer_receipt_status ?? 'pending') === 'pending';
}
