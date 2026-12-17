import { isSampleLoad } from '@/lib/sampleLoad';
/**
 * IFTA and per-diem ESTIMATES only. This module never files anything and
 * never claims a tax amount due. IFTA tax due also needs miles driven in
 * each jurisdiction and the current jurisdiction rates, which this app does
 * not collect or publish, so the summary reports fuel purchased by
 * jurisdiction and flags missing jurisdiction data instead of inventing tax.
 */
export const IFTA_DISCLAIMER =
  'Estimate only, not tax advice and not an IFTA filing. Fuel purchased by jurisdiction is shown from your fuel logs. Tax due also depends on miles driven in each jurisdiction and current jurisdiction rates, which are not calculated here. Confirm with your IFTA records or a tax professional before filing.';
export const PER_DIEM_DISCLAIMER =
  'Estimate only, not tax advice. Days are counted from your completed load dates. Whether per-diem applies to you, and at what rate, depends on your tax situation. Confirm the current rate and eligibility with a tax professional.';

export interface IftaFuelLog { date: string; gallons?: number | null; total_cost?: number | null; jurisdiction_state?: string | null; jurisdiction_country?: string | null }
export interface IftaJurisdictionRow { jurisdiction: string; gallons: number; totalCost: number; purchases: number }
export interface IftaQuarterSummary {
  quarterLabel: string; rows: IftaJurisdictionRow[];
  totalGallons: number; totalCost: number; purchases: number;
  missingJurisdictionPurchases: number; missingJurisdictionGallons: number;
}
export function quarterLabelForDate(ymd: string): string {
  const m = /^(\d{4})-(\d{2})-\d{2}/.exec(ymd ?? '');
  if (!m) return 'Unknown quarter';
  return `${m[1]} Q${Math.floor((Number(m[2]) - 1) / 3) + 1}`;
}
export function summarizeIftaByQuarter(logs: IftaFuelLog[]): IftaQuarterSummary[] {
  const byQuarter = new Map<string, IftaQuarterSummary & { map: Map<string, IftaJurisdictionRow> }>();
  for (const log of logs ?? []) {
    const label = quarterLabelForDate(log.date);
    let q = byQuarter.get(label);
    if (!q) { q = { quarterLabel: label, rows: [], totalGallons: 0, totalCost: 0, purchases: 0, missingJurisdictionPurchases: 0, missingJurisdictionGallons: 0, map: new Map() }; byQuarter.set(label, q); }
    const gallons = Number(log.gallons) || 0; const cost = Number(log.total_cost) || 0;
    q.totalGallons += gallons; q.totalCost += cost; q.purchases += 1;
    const state = (log.jurisdiction_state ?? '').trim().toUpperCase();
    if (!state) { q.missingJurisdictionPurchases += 1; q.missingJurisdictionGallons += gallons; continue; }
    const country = (log.jurisdiction_country ?? 'US').trim().toUpperCase() || 'US';
    const key = `${state} (${country})`;
    const row = q.map.get(key) ?? { jurisdiction: key, gallons: 0, totalCost: 0, purchases: 0 };
    row.gallons += gallons; row.totalCost += cost; row.purchases += 1; q.map.set(key, row);
  }
  return [...byQuarter.values()]
    .sort((a, b) => b.quarterLabel.localeCompare(a.quarterLabel))
    .map(({ map, ...q }) => ({ ...q, rows: [...map.values()].sort((a, b) => b.gallons - a.gallons) }));
}

export interface PerDiemLoad { load_date: string; dropoff_date?: string | null; status?: string | null; notes?: string | null }
const DAY = 86400000;
function parseYmd(ymd: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd ?? '');
  if (!m) return null;
  const t = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(t) ? t : null;
}
/** Unique calendar days covered by completed, non-sample loads, inclusive. */
export function countPerDiemDays(loads: PerDiemLoad[]): { days: number; loadCount: number } {
  const seen = new Set<number>(); let loadCount = 0;
  for (const load of loads ?? []) {
    if (load.status && load.status !== 'completed') continue;
    if (isSampleLoad(load)) continue;
    const start = parseYmd(load.load_date); if (start == null) continue;
    let end = parseYmd(load.dropoff_date ?? '') ?? start;
    if (end < start) end = start;
    // Cap a single load span at 366 days so a bad date cannot inflate days.
    end = Math.min(end, start + 365 * DAY);
    loadCount += 1;
    for (let t = start; t <= end; t += DAY) seen.add(t);
  }
  return { days: seen.size, loadCount };
}
export function estimatePerDiem(days: number, ratePerDay: number): number {
  if (!(days > 0) || !(ratePerDay > 0)) return 0;
  return Math.round(days * ratePerDay * 100) / 100;
}
