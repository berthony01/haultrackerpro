import { describe, expect, it } from 'vitest';
import {
  computeSettlementShortFlag,
  resolveShortFlagAccess,
} from '@/lib/settlements/settlementShortFlag';

describe('settlement short flag', () => {
  it('flags expected-vs-paid shortfall', () => {
    const r = computeSettlementShortFlag(
      [{ itemType: 'load_pay', amount: 700, expectedAmountSnapshot: 750 }],
      700,
    );
    expect(r).toEqual({ isShort: true, shortAmount: 50, basis: 'expected_lines' });
  });

  it('flags line net above reported net when no expected snapshot', () => {
    const r = computeSettlementShortFlag(
      [
        { itemType: 'load_pay', amount: 750 },
        { itemType: 'deduction', amount: 50 },
      ],
      650,
    );
    expect(r.isShort).toBe(true);
    expect(r.shortAmount).toBe(50);
    expect(r.basis).toBe('line_net_vs_reported');
  });

  it('no flag when paid as expected and lines match reported', () => {
    const r = computeSettlementShortFlag(
      [{ itemType: 'load_pay', amount: 750, expectedAmountSnapshot: 750 }],
      750,
    );
    expect(r.isShort).toBe(false);
  });

  it('free driver: first short statement is the one preview, later ones locked', () => {
    const ids = ['s1', 's2'];
    expect(resolveShortFlagAccess({ isPro: false, settlementId: 's1', shortSettlementIdsChronological: ids })).toBe('free_preview');
    expect(resolveShortFlagAccess({ isPro: false, settlementId: 's2', shortSettlementIdsChronological: ids })).toBe('locked_pro');
    expect(resolveShortFlagAccess({ isPro: false, settlementId: 's3', shortSettlementIdsChronological: ids })).toBe('none');
  });

  it('pro driver: every short statement flagged', () => {
    const ids = ['s1', 's2'];
    expect(resolveShortFlagAccess({ isPro: true, settlementId: 's2', shortSettlementIdsChronological: ids })).toBe('pro');
  });
});
