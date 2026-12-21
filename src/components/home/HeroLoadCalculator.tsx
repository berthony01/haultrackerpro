import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Calculator } from 'lucide-react';
import { MARKETING } from '@/lib/marketingTokens';

/**
 * Frontpage hero Load Profit Calculator (Dec 21, 2026, Bert): dark, live,
 * no account needed, instant result. Replaces the static sample mockup in
 * the hero and the duplicate calculator chapter lower on the page; the
 * full calculator page keeps the detailed fields. Sample numbers are
 * prefilled and labeled as sample until the visitor changes them.
 */

export const HERO_CALCULATOR_SAMPLE = {
  grossPay: '2565',
  loadedMiles: '900',
  emptyMiles: '100',
  expenses: '612',
} as const;

export type HeroLoadProfit = {
  ok: boolean;
  allMiles: number;
  net: number | null;
  netRpm: number | null;
  grossRpm: number | null;
};

function parseField(raw: string): number | null {
  const cleaned = raw.replace(/[$,]/g, '').trim();
  if (cleaned === '') return 0;
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

export function computeHeroLoadProfit(input: {
  grossPay: string;
  loadedMiles: string;
  emptyMiles: string;
  expenses: string;
}): HeroLoadProfit {
  const gross = parseField(input.grossPay);
  const loaded = parseField(input.loadedMiles);
  const empty = parseField(input.emptyMiles);
  const expenses = parseField(input.expenses);
  if (gross === null || loaded === null || empty === null || expenses === null) {
    return { ok: false, allMiles: 0, net: null, netRpm: null, grossRpm: null };
  }
  const allMiles = loaded + empty;
  const net = gross - expenses;
  return {
    ok: true,
    allMiles,
    net,
    netRpm: allMiles > 0 ? net / allMiles : null,
    grossRpm: allMiles > 0 ? gross / allMiles : null,
  };
}

const money = (value: number) =>
  `${value < 0 ? '-' : ''}$${Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

// Round half up so the sample gross rate reads $2.57, not float-truncated $2.56.
const rpm = (value: number | null) =>
  value === null ? '—' : `$${(Math.round((value + 1e-9) * 100) / 100).toFixed(2)}`;

export default function HeroLoadCalculator() {
  const navigate = useNavigate();
  const [grossPay, setGrossPay] = useState<string>(HERO_CALCULATOR_SAMPLE.grossPay);
  const [loadedMiles, setLoadedMiles] = useState<string>(HERO_CALCULATOR_SAMPLE.loadedMiles);
  const [emptyMiles, setEmptyMiles] = useState<string>(HERO_CALCULATOR_SAMPLE.emptyMiles);
  const [expenses, setExpenses] = useState<string>(HERO_CALCULATOR_SAMPLE.expenses);

  const result = useMemo(
    () => computeHeroLoadProfit({ grossPay, loadedMiles, emptyMiles, expenses }),
    [grossPay, loadedMiles, emptyMiles, expenses],
  );
  const isSample =
    grossPay === HERO_CALCULATOR_SAMPLE.grossPay &&
    loadedMiles === HERO_CALCULATOR_SAMPLE.loadedMiles &&
    emptyMiles === HERO_CALCULATOR_SAMPLE.emptyMiles &&
    expenses === HERO_CALCULATOR_SAMPLE.expenses;

  const fields = [
    { key: 'gross', label: 'Gross pay ($)', value: grossPay, set: setGrossPay },
    { key: 'loaded', label: 'Loaded miles', value: loadedMiles, set: setLoadedMiles },
    { key: 'empty', label: 'Empty / deadhead miles', value: emptyMiles, set: setEmptyMiles },
    { key: 'expenses', label: 'Expenses ($)', value: expenses, set: setExpenses },
  ];

  return (
    <div
      id="load-calculator"
      data-testid="hero-load-calculator"
      className="flex h-full scroll-mt-24 flex-col rounded-2xl border p-3.5 text-left shadow-2xl lg:rounded-3xl lg:p-5"
      style={{
        background: 'hsl(220, 20%, 11%)',
        borderColor: 'hsl(25, 95%, 53%, 0.45)',
        boxShadow: '0 24px 48px -24px hsl(25, 95%, 53%, 0.35)',
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-white sm:text-sm sm:tracking-widest">
          <Calculator className="h-4 w-4" style={{ color: MARKETING.amberBright }} aria-hidden="true" />
          Load Profit Calculator
        </p>
        <span
          className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold"
          style={{ background: 'hsl(25, 95%, 53%, 0.15)', color: MARKETING.amberBright }}
        >
          No account needed
        </span>
      </div>
      <p className="mt-1 text-[13px] leading-snug" style={{ color: MARKETING.textMuted }}>
        {isSample
          ? 'Sample numbers prefilled. Change them; the result updates instantly.'
          : 'Your numbers. The result updates instantly as you type.'}
      </p>

      <div className="mt-2.5 grid grid-cols-2 gap-2 lg:mt-3 lg:gap-3">
        {fields.map((field) => (
          <div key={field.key}>
            <label
              htmlFor={`hero-calc-${field.key}`}
              className="block text-[13px] font-semibold leading-tight"
              style={{ color: MARKETING.textMuted }}
            >
              {field.label}
            </label>
            <input
              id={`hero-calc-${field.key}`}
              data-testid={`hero-calc-${field.key}`}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={field.value}
              onChange={(e) => field.set(e.target.value)}
              className="mt-1 h-11 w-full rounded-lg border px-3 text-base font-bold tabular-nums text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              style={{ background: 'hsl(220, 20%, 8%)', borderColor: MARKETING.borderStrong }}
            />
          </div>
        ))}
      </div>

      <div
        aria-live="polite"
        className="mt-2.5 rounded-xl border p-3 lg:mt-3 lg:p-4"
        style={{ background: 'hsl(220, 20%, 9%)', borderColor: MARKETING.borderStrong }}
      >
        {result.ok && result.net !== null ? (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <p className="text-sm font-bold text-white">
                {isSample ? 'Sample net profit' : 'Net profit'}{' '}
                <span
                  data-testid="hero-calc-net"
                  className="font-mono text-[22px] font-black tabular-nums lg:text-2xl"
                  style={{ color: MARKETING.amberBright }}
                >
                  {money(result.net)}
                </span>
              </p>
              <p className="text-[13px] font-semibold" style={{ color: MARKETING.textMuted }}>
                {result.allMiles.toLocaleString('en-US')} all miles
              </p>
            </div>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-[13px]" style={{ color: MARKETING.textMuted }}>
              <div>
                <dt>Net per mile (all miles)</dt>
                <dd data-testid="hero-calc-net-rpm" className="font-mono text-base font-black tabular-nums text-white">
                  {rpm(result.netRpm)}
                </dd>
              </div>
              <div>
                <dt>Gross per mile (all miles)</dt>
                <dd data-testid="hero-calc-gross-rpm" className="font-mono text-base font-black tabular-nums text-white">
                  {rpm(result.grossRpm)}
                </dd>
              </div>
            </dl>
          </>
        ) : (
          <p role="alert" className="text-sm font-semibold leading-relaxed text-white">
            Enter numbers of 0 or more in every field to see the result.
          </p>
        )}
        <p className="mt-2 text-[13px] leading-snug" style={{ color: MARKETING.textMuted }}>
          Estimate only, not a promise of earnings. Expenses are one total here.
        </p>
      </div>

      <button
        type="button"
        data-testid="hero-calc-full"
        onClick={() => navigate('/trucking-load-profit-calculator')}
        className="mt-2.5 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-4 text-sm font-bold text-white hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:mt-3"
        style={{ borderColor: MARKETING.borderStrong }}
      >
        Open the full calculator <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
      <p className="mt-1.5 text-[13px] lg:mt-2 lg:text-sm" style={{ color: MARKETING.textMuted }}>
        Every seat in trucking, driver-approved.
      </p>
    </div>
  );
}
