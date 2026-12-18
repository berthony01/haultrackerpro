/**
 * Settlement-short flag: one free preview, Pro ongoing protection.
 *
 * Pure module. A statement looks short when (a) load-pay lines paid less
 * than their expected snapshot, or (b) the net implied by visible lines is
 * above the reported net. Informational only: a flag is not proof of
 * underpayment. Basic reconciliation and the driver's own records stay
 * free on every plan; only the prominent short flag is preview/Pro.
 *
 * Free preview rule (deterministic, no stored state): the driver's first
 * chronological short statement shows the full flag once as a preview.
 * Later short statements show a Pro prompt. Driver Pro always shows the
 * full flag on every statement.
 */
import { computeSettlementReconciliation } from './settlementReconciliation';

export interface ShortFlagItem {
  itemType?: string | null;
  amount?: number | null;
  expectedAmountSnapshot?: number | null;
}

export interface ShortFlagResult {
  isShort: boolean;
  /** Dollars the statement looks short by; 0 when not short. */
  shortAmount: number;
  basis: 'expected_lines' | 'line_net_vs_reported' | null;
}

const cents = (v: number | null | undefined): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) : null;

export function computeSettlementShortFlag(
  items: readonly ShortFlagItem[],
  reportedNetAmount: number | null | undefined,
): ShortFlagResult {
  let expectedShortCents = 0;
  for (const item of items) {
    const amount = cents(item.amount);
    const expected = cents(item.expectedAmountSnapshot);
    if (amount !== null && expected !== null && expected > amount) {
      expectedShortCents += expected - amount;
    }
  }
  if (expectedShortCents > 0) {
    return { isShort: true, shortAmount: expectedShortCents / 100, basis: 'expected_lines' };
  }
  const recon = computeSettlementReconciliation(
    items.map((i) => ({ itemType: i.itemType, amount: i.amount })),
    reportedNetAmount,
  );
  if (recon.status === 'ready' && recon.difference !== null && recon.difference > 0) {
    return { isShort: true, shortAmount: recon.difference, basis: 'line_net_vs_reported' };
  }
  return { isShort: false, shortAmount: 0, basis: null };
}

export type ShortFlagAccess = 'none' | 'free_preview' | 'pro' | 'locked_pro';

/**
 * @param shortSettlementIdsChronological ids of short statements, oldest first
 */
export function resolveShortFlagAccess(args: {
  isPro: boolean;
  settlementId: string;
  shortSettlementIdsChronological: readonly string[];
}): ShortFlagAccess {
  const { isPro, settlementId, shortSettlementIdsChronological } = args;
  if (!shortSettlementIdsChronological.includes(settlementId)) return 'none';
  if (isPro) return 'pro';
  return shortSettlementIdsChronological[0] === settlementId ? 'free_preview' : 'locked_pro';
}
