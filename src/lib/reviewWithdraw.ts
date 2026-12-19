/**
 * Driver-only review withdraw: shared copy for verified hire reviews
 * and dispatcher reviews.
 *
 * Only the driver who wrote a review can withdraw it. The company,
 * recruiter, or dispatcher can never withdraw, edit, or delete it.
 * Withdrawing is free for every verified driver and final. A withdrawn
 * review leaves every score and public proof surface; where the
 * company lists reviews it sees only the plain marker below with the
 * date, so it is clear the driver withdrew it and the company did not
 * erase it. The original is kept for moderation/audit only.
 */

export const WITHDRAWN_BY_DRIVER_LABEL = 'Withdrawn by driver';

export const REVIEW_WITHDRAW_BUTTON = 'Withdraw my review';

export const REVIEW_WITHDRAW_CONFIRM_TITLE = 'Withdraw your review?';

export const REVIEW_WITHDRAW_CONFIRM_BODY =
  'Your review and ratings will stop showing publicly and to the company, ' +
  'and they will no longer count in any score. The company will see only ' +
  '"Withdrawn by driver" with the date, so it is clear you withdrew it and ' +
  'they did not erase it. Withdrawing is free and final. It cannot be undone.';

export const REVIEW_WITHDRAWN_OWN_NOTE =
  'You withdrew this review. It no longer shows publicly or to the company ' +
  'and does not count in any score. The company sees only ' +
  '"Withdrawn by driver" with the date.';

export function withdrawnByDriverLabel(
  withdrawnAt: string | null | undefined,
  mine = false,
): string {
  const base = mine ? 'Withdrawn by you' : WITHDRAWN_BY_DRIVER_LABEL;
  if (!withdrawnAt) return base;
  const date = new Date(withdrawnAt);
  if (Number.isNaN(date.getTime())) return base;
  return `${base} · ${date.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  })}`;
}

export function isWithdrawnReview(review: {
  withdrawn?: boolean | null;
  withdrawn_at?: string | null;
} | null | undefined): boolean {
  return review?.withdrawn === true || !!review?.withdrawn_at;
}
