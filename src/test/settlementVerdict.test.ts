import { describe, expect, it } from 'vitest';
import { computeSettlementVerdict } from '@/lib/settlements/settlementVerdict';
import { computeSettlementShortFlag, resolveShortFlagAccess } from '@/lib/settlements/settlementShortFlag';
import { buildSettlementCsv, buildSettlementPrintHtml } from '@/lib/settlements/settlementExport';

const synthetic = [
  { itemType: 'load_pay', description: 'TEST load', amount: 900, expectedAmountSnapshot: 1000 },
  { itemType: 'earning', category: 'detention', description: 'TEST detention', amount: 0, expectedAmountSnapshot: 100 },
  { itemType: 'reimbursement', category: 'fuel', description: 'TEST fuel', amount: 50, expectedAmountSnapshot: 50 },
  { itemType: 'deduction', description: 'TEST escrow', amount: 100, expectedAmountSnapshot: 50 },
  { itemType: 'withholding', description: 'TEST withholding', amount: 50, expectedAmountSnapshot: 50 },
];

describe('settlement verdict synthetic end-to-end math', () => {
  it('counts load, accessorial, reimbursement, extra deduction, and reported-net gap once', () => {
    const v = computeSettlementVerdict(synthetic, 700);
    expect(v).toMatchObject({ status: 'ready', expectedGross: 1150, paidGross: 950, accessorials: 0, reimbursements: 50, deductions: 150, expectedNet: 1050, lineNet: 800, reportedNet: 700, shortAmount: 350, isShort: true });
    expect(v.nextAction).toContain('in writing');
    expect(computeSettlementShortFlag(synthetic, 700).shortAmount).toBe(350);
  });
  it('no short when expected, lines, and reported net agree', () => {
    expect(computeSettlementVerdict([{ itemType: 'load_pay', amount: 750, expectedAmountSnapshot: 750 }, { itemType: 'deduction', amount: 50, expectedAmountSnapshot: 50 }], 700).isShort).toBe(false);
  });
  it('free preview first, locked later, Pro every time', () => {
    const ids = ['s1', 's2'];
    expect(resolveShortFlagAccess({ isPro: false, settlementId: 's1', shortSettlementIdsChronological: ids })).toBe('free_preview');
    expect(resolveShortFlagAccess({ isPro: false, settlementId: 's2', shortSettlementIdsChronological: ids })).toBe('locked_pro');
    expect(resolveShortFlagAccess({ isPro: true, settlementId: 's2', shortSettlementIdsChronological: ids })).toBe('pro');
  });
  it('export and print carry verdict without identifiers', () => {
    const statement = { sourceLabel: 'TEST carrier', payerLabel: 'TEST carrier', status: 'finalized', versionNumber: 1, periodStart: '2026-12-14', periodEnd: '2026-12-20', payDate: '2026-12-21', statementReference: 'TEST-ONLY', reportedGrossAmount: 950, reportedNetAmount: 700, notes: null };
    const items = synthetic.map((i) => ({ itemType: i.itemType, category: i.category ?? null, description: i.description, amount: i.amount, expectedAmount: i.expectedAmountSnapshot }));
    expect(buildSettlementCsv(statement, items)).toContain('Short amount,350');
    expect(buildSettlementPrintHtml(statement, items)).toContain('Looks short by 350');
    const lockedCsv = buildSettlementCsv(statement, items, { showShortAmount: false });
    expect(lockedCsv).not.toContain('Short amount');
    expect(lockedCsv).not.toContain('Expected net');
    expect(lockedCsv).toContain('May be short');
    expect(buildSettlementPrintHtml(statement, items, { showShortAmount: false })).not.toContain('Looks short by');
  });
});
