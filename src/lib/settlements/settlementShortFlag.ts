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
import { computeSettlementVerdict } from './settlementVerdict';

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

export function computeSettlementShortFlag(
  items: readonly ShortFlagItem[],
  reportedNetAmount: number | null | undefined,
): ShortFlagResult {
  const verdict = computeSettlementVerdict(items, reportedNetAmount);
  if (!verdict.isShort) return { isShort: false, shortAmount: 0, basis: null };
  const hasExpected = items.some((i) => i.expectedAmountSnapshot !== null && i.expectedAmountSnapshot !== undefined);
  return {
    isShort: true,
    shortAmount: verdict.shortAmount,
    basis: hasExpected ? 'expected_lines' : 'line_net_vs_reported',
  };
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
