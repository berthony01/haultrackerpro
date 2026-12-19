/**
 * Verdict-first settlement math.
 *
 * Pure and deterministic. It answers, in order: what should the net have
 * been from the visible expected lines, what net do the paid lines imply,
 * what net was reported, and how much looks short. Informational only:
 * a short verdict is not proof of underpayment.
 */
export interface SettlementVerdictItem {
  itemType?: string | null;
  category?: string | null;
  description?: string | null;
  amount?: number | null;
  expectedAmountSnapshot?: number | null;
}

export interface SettlementVerdict {
  status: 'ready' | 'no_items' | 'invalid_lines';
  expectedGross: number | null;
  paidGross: number | null;
  accessorials: number | null;
  reimbursements: number | null;
  deductions: number | null;
  expectedNet: number | null;
  lineNet: number | null;
  reportedNet: number | null;
  shortAmount: number;
  isShort: boolean;
  nextAction: string;
}

const ADDITIONS = new Set(['load_pay', 'earning', 'reimbursement']);
const SUBTRACTIONS = new Set(['deduction', 'withholding']);
const cents = (v: number | null | undefined): number | null => {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  const c = Math.round(v * 100);
  return Number.isSafeInteger(c) ? c : null;
};
const dollars = (v: number) => v / 100;

export function computeSettlementVerdict(
  items: readonly SettlementVerdictItem[],
  reportedNetAmount: number | null | undefined,
): SettlementVerdict {
  const reportedCents = cents(reportedNetAmount);
  const base = {
    expectedGross: null,
    paidGross: null,
    accessorials: null,
    reimbursements: null,
    deductions: null,
    expectedNet: null,
    lineNet: null,
    reportedNet: reportedCents === null ? null : dollars(reportedCents),
    shortAmount: 0,
    isShort: false,
  };
  if (items.length === 0) {
    return { ...base, status: 'no_items', nextAction: 'Add or wait for statement lines, then compare them with your loads.' };
  }

  let expectedGross = 0;
  let paidGross = 0;
  let accessorials = 0;
  let reimbursements = 0;
  let deductions = 0;
  let expectedDeductions = 0;

  for (const item of items) {
    const type = item.itemType?.trim() ?? '';
    const amount = cents(item.amount);
    const expected = cents(item.expectedAmountSnapshot);
    if ((!ADDITIONS.has(type) && !SUBTRACTIONS.has(type)) || amount === null || amount < 0 || (expected !== null && expected < 0)) {
      return { ...base, status: 'invalid_lines', nextAction: 'Check the original statement. One line cannot be compared safely.' };
    }
    if (ADDITIONS.has(type)) {
      paidGross += amount;
      expectedGross += expected ?? amount;
      if (type === 'earning') accessorials += amount;
      if (type === 'reimbursement') reimbursements += amount;
    } else {
      deductions += amount;
      expectedDeductions += expected ?? amount;
    }
  }

  const expectedNet = expectedGross - expectedDeductions;
  const lineNet = paidGross - deductions;
  const comparisonNet = reportedCents ?? lineNet;
  const shortCents = Math.max(0, expectedNet - comparisonNet, lineNet - comparisonNet);
  const isShort = shortCents > 0;

  return {
    status: 'ready',
    expectedGross: dollars(expectedGross),
    paidGross: dollars(paidGross),
    accessorials: dollars(accessorials),
    reimbursements: dollars(reimbursements),
    deductions: dollars(deductions),
    expectedNet: dollars(expectedNet),
    lineNet: dollars(lineNet),
    reportedNet: reportedCents === null ? null : dollars(reportedCents),
    shortAmount: dollars(shortCents),
    isShort,
    nextAction: isShort
      ? 'Compare each flagged line with your rate confirmation and loads, then ask the company about the difference in writing.'
      : 'No short amount found from the visible lines. Keep the statement with your load records.',
  };
}
