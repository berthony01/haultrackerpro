/**
 * Gate C item 15: calculator to signup to first-load carry-through.
 * Numbers only, stored locally for up to 7 days so an email-confirmation
 * round trip does not lose them. Index consumes and clears the prefill.
 */
export const CALCULATOR_PREFILL_KEY = 'htp_calculator_prefill';
const LEGACY_DEMO_KEY = 'htp_demo_prefill';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export interface CalculatorPrefill {
  rate: number;
  loadedMiles: number;
  deadheadMiles: number;
  fuelCost: number;
  otherCost: number;
  source: string;
  ts: number;
}

export function storeCalculatorPrefill(input: Omit<CalculatorPrefill, 'ts'>): void {
  try {
    localStorage.setItem(CALCULATOR_PREFILL_KEY, JSON.stringify({ ...input, ts: Date.now() }));
  } catch {
    // Storage unavailable: signup still works, numbers just do not carry.
  }
}

export function readCalculatorPrefill(now = Date.now()): CalculatorPrefill | null {
  const candidates: (string | null)[] = [];
  try {
    candidates.push(localStorage.getItem(CALCULATOR_PREFILL_KEY));
  } catch { /* ignore */ }
  try {
    candidates.push(sessionStorage.getItem(LEGACY_DEMO_KEY));
  } catch { /* ignore */ }
  for (const raw of candidates) {
    if (!raw) continue;
    try {
      const d = JSON.parse(raw) as Partial<CalculatorPrefill>;
      const rate = Number(d.rate) || 0;
      const loadedMiles = Number(d.loadedMiles) || 0;
      if (rate <= 0 || loadedMiles <= 0) continue;
      if (now - (Number(d.ts) || 0) > MAX_AGE_MS) continue;
      return {
        rate,
        loadedMiles,
        deadheadMiles: Math.max(0, Number(d.deadheadMiles) || 0),
        fuelCost: Math.max(0, Number(d.fuelCost) || 0),
        otherCost: Math.max(0, Number(d.otherCost) || 0),
        source: typeof d.source === 'string' ? d.source : 'calculator',
        ts: Number(d.ts) || now,
      };
    } catch {
      continue;
    }
  }
  return null;
}

export function clearCalculatorPrefill(): void {
  try { localStorage.removeItem(CALCULATOR_PREFILL_KEY); } catch { /* ignore */ }
  try { sessionStorage.removeItem(LEGACY_DEMO_KEY); } catch { /* ignore */ }
}

/** Signup URL that lands on the dashboard with the prefill ready. */
export const CALCULATOR_SIGNUP_URL =
  '/auth?mode=signup&intent=driver&next=' + encodeURIComponent('/dashboard?prefill=load');
