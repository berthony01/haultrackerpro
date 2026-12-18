/** Locked Batch A (Dec 18): pure driver Mini App logic. No React, no network.
 * Privacy rule: group-safe text carries assignment/status only, never pay,
 * expenses or net. Money math is deterministic and own-data only. */

export interface DriverLoadLike {
  id: string;
  status: string;
  load_date: string;
  pickup_location: string;
  dropoff_location: string;
  load_reference?: string | null;
  estimated_pay?: number | null;
  actual_pay_received?: number | null;
  loaded_miles?: number | null;
  deadhead_miles?: number | null;
  total_miles?: number | null;
  payment_status?: string | null;
  dropoff_date?: string | null;
  created_at?: string;
}

export interface DriverExpenseLike {
  expense_date: string;
  amount: number;
}

export const DRIVER_ACTIVE_STATUSES = ['pending', 'en_route'] as const;

/** Next status a driver may set with one tap, or null. Confirm-before-post:
 * the UI asks once, then writes with expectedStatus so a stale tap fails. */
export function driverNextStatus(status: string): 'en_route' | 'completed' | null {
  if (status === 'pending') return 'en_route';
  if (status === 'en_route') return 'completed';
  return null;
}

export function driverStatusLabel(status: string): string {
  return { pending: 'Assigned', en_route: 'On the road', completed: 'Delivered', cancelled: 'Cancelled' }[status] ?? status.replace('_', ' ');
}

export function loadMiles(load: DriverLoadLike): number {
  const total = load.total_miles ?? ((load.loaded_miles ?? 0) + (load.deadhead_miles ?? 0));
  return Number.isFinite(total) ? total : 0;
}

export function loadAgreedPay(load: DriverLoadLike): number {
  const pay = load.actual_pay_received ?? load.estimated_pay ?? 0;
  return Number.isFinite(pay) ? pay : 0;
}

export function loadRpm(load: DriverLoadLike): number | null {
  const miles = loadMiles(load);
  if (miles <= 0) return null;
  return Math.round((loadAgreedPay(load) / miles) * 100) / 100;
}

/** Next load = earliest active by pickup date, then creation order. */
export function nextDriverLoad<T extends DriverLoadLike>(loads: readonly T[]): T | null {
  const active = loads.filter(l => (DRIVER_ACTIVE_STATUSES as readonly string[]).includes(l.status));
  active.sort((a, b) => a.load_date.localeCompare(b.load_date) || (a.created_at ?? '').localeCompare(b.created_at ?? ''));
  return active[0] ?? null;
}

export function splitDriverLoads<T extends DriverLoadLike>(loads: readonly T[]) {
  return {
    assigned: loads.filter(l => l.status === 'pending'),
    active: loads.filter(l => l.status === 'en_route'),
    history: loads.filter(l => l.status === 'completed' || l.status === 'cancelled'),
  };
}

/** Monday-start week containing `today` (YYYY-MM-DD), local dates only. */
export function weekRange(today: string): { from: string; to: string } {
  const d = new Date(`${today}T12:00:00`);
  const dow = (d.getDay() + 6) % 7; // Monday = 0
  const from = new Date(d); from.setDate(d.getDate() - dow);
  const to = new Date(from); to.setDate(from.getDate() + 6);
  const fmt = (x: Date) => x.toISOString().slice(0, 10);
  return { from: fmt(from), to: fmt(to) };
}

export interface DriverMoneySummary {
  weekGross: number;
  weekExpenses: number;
  weekNet: number;
  settlementPending: number;
  settlementPendingCount: number;
}

const cents = (n: number) => Math.round(n * 100) / 100;

export function driverMoneySummary(
  loads: readonly DriverLoadLike[],
  expenses: readonly DriverExpenseLike[],
  today: string,
): DriverMoneySummary {
  const { from, to } = weekRange(today);
  const inWeek = (date: string) => date >= from && date <= to;
  const weekGross = cents(loads
    .filter(l => l.status === 'completed' && inWeek(l.dropoff_date ?? l.load_date))
    .reduce((sum, l) => sum + loadAgreedPay(l), 0));
  const weekExpenses = cents(expenses
    .filter(e => inWeek(e.expense_date))
    .reduce((sum, e) => sum + (Number.isFinite(e.amount) ? e.amount : 0), 0));
  const pending = loads.filter(l => l.status === 'completed' && (l.payment_status ?? 'unpaid') !== 'paid');
  return {
    weekGross,
    weekExpenses,
    weekNet: cents(weekGross - weekExpenses),
    settlementPending: cents(pending.reduce((sum, l) => sum + loadAgreedPay(l), 0)),
    settlementPendingCount: pending.length,
  };
}

/** Group-safe assignment/status card. Deliberately has no pay, expense or
 * net field to leak; tests assert money strings never appear. */
export function groupSafeLoadText(load: DriverLoadLike, event: 'assigned' | 'status'): string {
  const ref = load.load_reference ? ` ${load.load_reference}` : '';
  const lane = `${load.pickup_location} to ${load.dropoff_location}`;
  return event === 'assigned'
    ? `Load${ref} assigned: ${lane}, pickup ${load.load_date}. Status: ${driverStatusLabel(load.status)}.`
    : `Load${ref} status: ${driverStatusLabel(load.status)} (${lane}).`;
}
