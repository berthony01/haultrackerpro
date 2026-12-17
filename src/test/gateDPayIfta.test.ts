import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { computeLoadPay } from '@/lib/computeLoadPay';
import { PAY_MODEL_VALUES, settlementPayMethodForLoad } from '@/lib/payModels';
import { getLoadExpectedPay, getLoadPaidMiles } from '@/lib/loadMetrics';
import { summarizeIftaByQuarter, countPerDiemDays, estimatePerDiem, IFTA_DISCLAIMER } from '@/lib/ifta';

describe('Gate D pay models', () => {
  it('percentage of linehaul with FSC separate', () => {
    const r = computeLoadPay({ payModel: 'percentage', loadedMiles: 600, deadheadMiles: 50, linehaulAmount: 2000, payPercentage: 75, fuelSurcharge: 300, accessorials: 100, perStopAmount: 50, paidStopCount: 2, fees: 25 });
    expect(r.breakdown.basePay).toBe(1500);
    expect(r.breakdown.fuelSurcharge).toBe(300);
    expect(r.breakdown.perStopPay).toBe(100);
    expect(r.expectedGrossPay).toBe(2025);
  });
  it('hourly regular plus overtime at 1.5x', () => {
    const r = computeLoadPay({ payModel: 'hourly', hourlyRate: 30, regularHours: 40, overtimeHours: 10 });
    expect(r.expectedGrossPay).toBe(1650);
  });
  it('legacy models unchanged when extra lines are zero', () => {
    expect(computeLoadPay({ payModel: 'loaded_miles_only', loadedMiles: 900, deadheadMiles: 100, loadedRpm: 2.85 }).expectedGrossPay).toBe(2565);
  });
  it('percentage over 100 is capped with warning', () => {
    const r = computeLoadPay({ payModel: 'percentage', linehaulAmount: 1000, payPercentage: 150 });
    expect(r.expectedGrossPay).toBe(1000); expect(r.warnings.length).toBeGreaterThan(0);
  });
  it('models registered and settlement mapping matches', () => {
    expect(PAY_MODEL_VALUES).toContain('percentage'); expect(PAY_MODEL_VALUES).toContain('hourly');
    expect(settlementPayMethodForLoad('percentage')).toBe('percentage');
    expect(settlementPayMethodForLoad('hourly')).toBe('manual');
    expect(settlementPayMethodForLoad('total_miles')).toBe('per_mile');
  });
  it('loadMetrics fallback recomputes percentage load without estimated_pay', () => {
    const load: any = { pay_model: 'percentage', loaded_miles: 500, deadhead_miles: 50, rate_per_mile: 0, wait_fee: 0, detention_fee: 0, other_fees: 0, estimated_pay: null, linehaul_amount: 1800, pay_percentage: 80, fuel_surcharge_amount: 200 };
    expect(getLoadExpectedPay(load)).toBe(1640);
    expect(getLoadPaidMiles(load)).toBe(550);
  });
  it('form and fuel form expose the new fields', () => {
    const form = readFileSync('src/components/LoadForm.tsx', 'utf8');
    for (const id of ['linehaul_amount','pay_percentage','fuel_surcharge_amount','accessorials_amount','per_stop_amount','paid_stop_count','hourly_rate','regular_hours','overtime_hours']) expect(form).toContain(id);
    const fuel = readFileSync('src/components/FuelLogForm.tsx', 'utf8');
    expect(fuel).toContain('fuel-jurisdiction-state');
    expect(fuel).toContain('jurisdiction_state');
  });
});
describe('Gate D IFTA and per-diem estimates', () => {
  it('groups gallons by quarter and jurisdiction, flags missing', () => {
    const q = summarizeIftaByQuarter([
      { date: '2026-01-10', gallons: 100, total_cost: 350, jurisdiction_state: 'tx', jurisdiction_country: 'US' },
      { date: '2026-02-01', gallons: 50, total_cost: 180, jurisdiction_state: 'OK' },
      { date: '2026-02-02', gallons: 20, total_cost: 70, jurisdiction_state: null },
      { date: '2026-05-01', gallons: 10, total_cost: 40, jurisdiction_state: 'TX' },
    ]);
    expect(q[0].quarterLabel).toBe('2026 Q2');
    expect(q[1].totalGallons).toBe(170);
    expect(q[1].missingJurisdictionPurchases).toBe(1);
    expect(q[1].rows[0].jurisdiction).toContain('TX');
    expect(IFTA_DISCLAIMER).toContain('not an IFTA filing');
  });
  it('per-diem counts unique completed days, excludes sample and pending', () => {
    const r = countPerDiemDays([
      { load_date: '2026-01-01', dropoff_date: '2026-01-03', status: 'completed' },
      { load_date: '2026-01-03', dropoff_date: '2026-01-04', status: 'completed' },
      { load_date: '2026-01-10', dropoff_date: '2026-01-12', status: 'pending' },
      { load_date: '2026-02-01', dropoff_date: '2026-02-02', status: 'completed', notes: '[sample_load]' },
    ]);
    expect(r.days).toBe(4); expect(estimatePerDiem(4, 50)).toBe(200);
  });
});
