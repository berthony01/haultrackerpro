/** Locked Batch B1 (Dec 18): dispatcher my-way pure rules.
 * One load record center: these helpers only derive board, exception and
 * packet views from canonical loads. They never invent a second store. */
import { parseLoadText, type ParsedLoadData } from './parseLoadText';

export type DriverBoardStatus = 'available' | 'assigned' | 'en_route' | 'delivered' | 'attention';
export const BOARD_COLUMNS: { key: DriverBoardStatus; label: string }[] = [
  { key: 'available', label: 'Available' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'en_route', label: 'En route' },
  { key: 'delivered', label: 'Delivered' },
  { key: 'attention', label: 'Needs attention' },
];

export interface BoardLoad {
  id: string; relationship_id?: string | null; status: string;
  load_date?: string | null; dropoff_date?: string | null;
  driver_response_status?: string | null; load_reference?: string | null;
  pickup_location?: string | null; dropoff_location?: string | null;
  estimated_pay?: number | null; actual_pay_received?: number | null;
  pod_submitted_date?: string | null; payment_status?: string | null;
  display_name?: string | null;
}

/** Honest board status from real loads only. No presence data exists, so a
 * driver with no active load is "available", never claimed "off duty". */
export function driverBoardStatus(loads: BoardLoad[], today: string): DriverBoardStatus {
  if (loads.some(l => l.status === 'pending' && l.driver_response_status === 'declined')) return 'attention';
  if (loads.some(l => l.status === 'en_route')) return 'en_route';
  if (loads.some(l => l.status === 'pending')) return 'assigned';
  if (loads.some(l => l.status === 'completed' && (l.dropoff_date === today || l.load_date === today))) return 'delivered';
  return 'available';
}

export type ExceptionKind = 'declined' | 'late' | 'missing_pod' | 'pay_mismatch' | 'awaiting_accept';
export interface DispatchException { loadId: string; kind: ExceptionKind; label: string; detail: string }

export function deriveExceptions(loads: BoardLoad[], today: string): DispatchException[] {
  const out: DispatchException[] = [];
  for (const l of loads) {
    const ref = l.load_reference || 'Load';
    if (l.status === 'pending' && l.driver_response_status === 'declined')
      out.push({ loadId: l.id, kind: 'declined', label: 'Driver declined', detail: `${ref} needs reassignment.` });
    else if (l.status === 'pending' && l.driver_response_status === 'pending')
      out.push({ loadId: l.id, kind: 'awaiting_accept', label: 'Awaiting driver accept', detail: `${ref} has not been accepted yet.` });
    if (['pending', 'en_route'].includes(l.status) && l.dropoff_date && l.dropoff_date < today)
      out.push({ loadId: l.id, kind: 'late', label: 'Past scheduled delivery', detail: `${ref} was scheduled ${l.dropoff_date}.` });
    if (l.status === 'completed' && !l.pod_submitted_date)
      out.push({ loadId: l.id, kind: 'missing_pod', label: 'Missing POD', detail: `${ref} is delivered with no POD date recorded.` });
    if (l.status === 'completed' && l.actual_pay_received != null && l.estimated_pay != null
      && Math.abs(Number(l.actual_pay_received) - Number(l.estimated_pay)) > 1)
      out.push({ loadId: l.id, kind: 'pay_mismatch', label: 'Pay mismatch', detail: `${ref} agreed $${Number(l.estimated_pay).toFixed(2)}, received $${Number(l.actual_pay_received).toFixed(2)}.` });
  }
  return out;
}

export const ACCESSORIAL_KINDS = ['detention', 'layover', 'wait', 'tarp', 'other'] as const;
export type AccessorialKind = typeof ACCESSORIAL_KINDS[number];

/** Detention math: free minutes first, then hourly rate, rounded to cents.
 * Deterministic and reviewable; capture never auto-approves pay. */
export function detentionAmount(minutes: number, freeMinutes: number, hourlyRate: number): number {
  const billable = Math.max(0, Math.floor(minutes) - Math.max(0, Math.floor(freeMinutes)));
  if (!Number.isFinite(hourlyRate) || hourlyRate < 0) return 0;
  return Math.round((billable / 60) * hourlyRate * 100) / 100;
}

export interface PacketLoad extends BoardLoad { loaded_miles?: number | null; deadhead_miles?: number | null }
export interface PacketAccessorial { load_id: string; kind: string; amount: number; status: string; minutes?: number | null }
export interface PacketRatecon { load_id: string; file_name: string; review_status: string; storage_path: string }

export function buildSettlementPacket(args: {
  driverName: string; from: string; to: string;
  loads: PacketLoad[]; accessorials: PacketAccessorial[]; ratecons: PacketRatecon[];
}) {
  const completed = args.loads.filter(l => l.status === 'completed');
  const approved = args.accessorials.filter(a => a.status === 'approved' || a.status === 'included');
  const agreed = completed.reduce((s, l) => s + Number(l.estimated_pay ?? 0), 0);
  const received = completed.reduce((s, l) => s + Number(l.actual_pay_received ?? 0), 0);
  const accessorialTotal = approved.reduce((s, a) => s + Number(a.amount ?? 0), 0);
  const missingPod = completed.filter(l => !l.pod_submitted_date).map(l => l.load_reference || l.id);
  const missingRatecon = completed
    .filter(l => !args.ratecons.some(r => r.load_id === l.id && r.review_status === 'confirmed'))
    .map(l => l.load_reference || l.id);
  return {
    driver: args.driverName, period: { from: args.from, to: args.to },
    generatedFrom: 'canonical loads, approved accessorials and confirmed rate confirmations',
    loads: completed.map(l => ({
      reference: l.load_reference, lane: `${l.pickup_location ?? ''} to ${l.dropoff_location ?? ''}`,
      pickupDate: l.load_date, deliveryDate: l.dropoff_date,
      miles: Number(l.loaded_miles ?? 0) + Number(l.deadhead_miles ?? 0),
      agreedPay: Number(l.estimated_pay ?? 0),
      actualPayReceived: l.actual_pay_received == null ? null : Number(l.actual_pay_received),
      podSubmitted: l.pod_submitted_date ?? null,
      rateconConfirmed: args.ratecons.some(r => r.load_id === l.id && r.review_status === 'confirmed'),
    })),
    accessorials: approved,
    totals: {
      agreedPay: Math.round(agreed * 100) / 100,
      approvedAccessorials: Math.round(accessorialTotal * 100) / 100,
      settlementReadyTotal: Math.round((agreed + accessorialTotal) * 100) / 100,
      actualPayReceived: Math.round(received * 100) / 100,
      difference: Math.round((received - agreed - accessorialTotal) * 100) / 100,
    },
    exceptions: { missingPod, missingConfirmedRatecon: missingRatecon },
    ready: missingPod.length === 0 && missingRatecon.length === 0 && completed.length > 0,
  };
}

/** Deterministic ratecon extract review. No paid AI: parseLoadText over
 * pasted text or local OCR text. The dispatcher reviews every field and
 * confirms before anything is attached. */
export function rateconExtractReview(text: string): { extracted: ParsedLoadData; fields: { label: string; value: string }[]; warnings: string[] } {
  const extracted = parseLoadText(text);
  const pick: [string, unknown][] = [
    ['Load reference', extracted.load_reference], ['Pickup', extracted.pickup_location],
    ['Delivery', extracted.dropoff_location], ['Pickup date', extracted.load_date],
    ['Delivery date', extracted.dropoff_date], ['Loaded miles', extracted.loaded_miles],
    ['Deadhead miles', extracted.deadhead_miles], ['Rate per mile', extracted.rate_per_mile],
    ['Flat rate', extracted.flat_rate], ['Gross revenue', extracted.gross_revenue],
    ['Wait fee', extracted.wait_fee], ['Detention fee', extracted.detention_fee],
  ];
  const fields = pick.filter(([, v]) => v != null && String(v).trim() !== '')
    .map(([label, v]) => ({ label, value: String(v) }));
  const warnings = [...(extracted.review_warnings ?? [])];
  if (fields.length === 0) warnings.push('No fields could be read deterministically. Paste the rate confirmation text or enter details manually. Nothing was guessed.');
  if (!extracted.load_reference) warnings.push('No load reference found. Check it against the load before confirming.');
  return { extracted, fields, warnings };
}
