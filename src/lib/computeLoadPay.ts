import { PayModel } from '@/lib/payModels';
import { resolveOperatingMiles } from '@/lib/mileageMath';

export interface ComputeLoadPayInput {
  payModel: PayModel;
  loadedMiles?: number | null;
  deadheadMiles?: number | null;
  totalMiles?: number | null;
  loadedRpm?: number | null;            // $/mi for loaded
  dhRpm?: number | null;                // $/mi for deadhead (loaded_plus_deadhead model)
  flatRate?: number | null;
  manualGross?: number | null;
  fees?: number;                         // wait + detention + other (already summed)
  linehaulAmount?: number | null;        // percentage basis, excludes fuel surcharge
  payPercentage?: number | null;         // 0 to 100, for percentage model
  fuelSurcharge?: number | null;         // separate line, added on every model
  accessorials?: number | null;          // layover, tarp and similar, separate line
  perStopAmount?: number | null;         // dollars per paid stop
  paidStopCount?: number | null;
  hourlyRate?: number | null;
  regularHours?: number | null;
  overtimeHours?: number | null;         // paid at 1.5x hourlyRate
  /** For 'loaded_miles_only', adds DH revenue layer when paid same/custom (legacy behaviour). */
  legacyDhPayMode?: 'unpaid' | 'same' | 'custom';
  legacyDhPayRate?: number | null;
}

export interface ComputeLoadPayResult {
  paidMiles: number;
  totalOperatingMiles: number;
  expectedGrossPay: number;       // what client should write to estimated_pay
  effectiveRpm: number;           // gross / total operating miles
  paidRpm: number;                // gross / paid miles (==effective for total_miles)
  deadheadPct: number;            // deadhead / total_operating_miles * 100
  warnings: string[];
  breakdown: { basePay: number; fuelSurcharge: number; accessorials: number; perStopPay: number; fees: number };
}

const num = (v: unknown): number => {
  const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
  return Number.isFinite(n) && n >= 0 ? n : 0;
};

/**
 * Pure pay/profit calculator. Single source of truth for the form preview, the
 * value persisted to `estimated_pay`, and downstream "effective RPM" displays.
 *
 * Backward compatibility: when `payModel === 'loaded_miles_only'` and a legacy
 * deadhead-pay mode is supplied, the result matches the historical formula
 * `(loaded * rate) + fees + dhRevenueLayer`.
 */
export function computeLoadPay(input: ComputeLoadPayInput): ComputeLoadPayResult {
  const loaded = num(input.loadedMiles);
  const deadhead = num(input.deadheadMiles);
  const totalRaw = num(input.totalMiles);
  const fees = num(input.fees);
  const warnings: string[] = [];

  // Phase 6C.4: use shared sanity helper so a stale/corrupted totalMiles
  // can't override valid loaded+deadhead components. Mismatch warnings still
  // fire so the user sees the inconsistency in the form preview.
  const totalOperatingMiles = resolveOperatingMiles({
    loadedMiles: loaded,
    deadheadMiles: deadhead,
    totalMiles: totalRaw,
  });
  if (totalRaw > 0) {
    if (loaded > 0 && deadhead >= 0 && Math.abs(loaded + deadhead - totalRaw) > 2) {
      warnings.push(
        `Mileage mismatch: loaded (${loaded}) + deadhead (${deadhead}) = ${loaded + deadhead}, but total miles = ${totalRaw}.`,
      );
    }
    if (loaded > 0 && totalRaw < loaded) {
      warnings.push('Total miles is less than loaded miles.');
    }
    if (deadhead > 0 && deadhead > totalRaw) {
      warnings.push('Deadhead miles is greater than total miles.');
    }
  }

  let expectedGrossPay = 0;
  let paidMiles = 0;
  const fuelSurcharge = num(input.fuelSurcharge);
  const accessorials = num(input.accessorials);
  const perStopPay = num(input.perStopAmount) * num(input.paidStopCount);
  const extraLines = fuelSurcharge + accessorials + perStopPay;

  switch (input.payModel) {
    case 'loaded_miles_only': {
      const rate = num(input.loadedRpm);
      if (loaded === 0) warnings.push('Loaded Miles Only: enter loaded miles to estimate pay.');
      paidMiles = loaded;
      let dhRevenue = 0;
      if (deadhead > 0 && input.legacyDhPayMode === 'same') {
        dhRevenue = deadhead * rate;
        paidMiles += deadhead;
      } else if (deadhead > 0 && input.legacyDhPayMode === 'custom') {
        dhRevenue = deadhead * num(input.legacyDhPayRate);
        paidMiles += deadhead;
      }
      expectedGrossPay = loaded * rate + dhRevenue + fees;
      break;
    }
    case 'total_miles': {
      const rate = num(input.loadedRpm); // rate field reused for "rate per mile"
      // Phase 6C.4: use sanity-resolved operating miles so a corrupted
      // totalMiles (e.g. stale "1") can't underprice the load when valid
      // loaded+deadhead components prove the real distance.
      const miles = totalOperatingMiles;
      if (miles === 0) warnings.push('Total Miles Paid: enter total miles (or loaded + deadhead) to estimate pay.');
      paidMiles = miles;
      expectedGrossPay = miles * rate + fees;
      break;
    }
    case 'loaded_plus_deadhead': {
      const rL = num(input.loadedRpm);
      const rD = num(input.dhRpm);
      if (loaded === 0 && deadhead === 0) warnings.push('Loaded + Deadhead Pay: enter loaded and/or deadhead miles.');
      paidMiles = loaded + deadhead;
      expectedGrossPay = loaded * rL + deadhead * rD + fees;
      break;
    }
    case 'flat_rate': {
      const flat = num(input.flatRate);
      if (flat === 0) warnings.push('Flat Rate: enter the flat-rate amount for this load.');
      if (totalOperatingMiles === 0) warnings.push('Flat Rate: enter loaded and/or deadhead miles to compute effective RPM.');
      paidMiles = totalOperatingMiles; // flat covers all miles
      expectedGrossPay = flat + fees;
      break;
    }
    case 'percentage': {
      const linehaul = num(input.linehaulAmount);
      const pct = num(input.payPercentage);
      if (linehaul === 0) warnings.push('Percentage of Linehaul: enter the linehaul amount (fuel surcharge stays separate).');
      if (pct === 0 || pct > 100) warnings.push('Percentage of Linehaul: enter your pay percentage between 0 and 100.');
      paidMiles = totalOperatingMiles;
      expectedGrossPay = linehaul * Math.min(pct, 100) / 100 + fees;
      break;
    }
    case 'hourly': {
      const rate = num(input.hourlyRate);
      const regular = num(input.regularHours);
      const overtime = num(input.overtimeHours);
      if (rate === 0) warnings.push('Hourly: enter your hourly rate.');
      if (regular === 0 && overtime === 0) warnings.push('Hourly: enter regular and/or overtime hours.');
      paidMiles = totalOperatingMiles;
      expectedGrossPay = regular * rate + overtime * rate * 1.5 + fees;
      break;
    }
    case 'manual': {
      const m = num(input.manualGross);
      paidMiles = totalOperatingMiles;
      expectedGrossPay = m + fees;
      break;
    }
  }
  const basePay = Math.max(0, expectedGrossPay - fees);
  expectedGrossPay += extraLines;

  const effectiveRpm = totalOperatingMiles > 0 ? expectedGrossPay / totalOperatingMiles : 0;
  const paidRpm = paidMiles > 0 ? expectedGrossPay / paidMiles : 0;
  const deadheadPct = totalOperatingMiles > 0 ? (deadhead / totalOperatingMiles) * 100 : 0;

  return {
    paidMiles,
    totalOperatingMiles,
    expectedGrossPay: Math.max(0, expectedGrossPay),
    effectiveRpm,
    paidRpm,
    deadheadPct,
    warnings,
    breakdown: { basePay, fuelSurcharge, accessorials, perStopPay, fees },
  };
}
