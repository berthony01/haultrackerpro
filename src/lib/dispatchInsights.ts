import type { DispatchLoad } from './dispatchWorkspace';

/** Own-workspace deterministic data value. No aggregate/other-company data. */
export function dispatchInsights(loads: DispatchLoad[], today = new Date()) {
  const usable = loads.filter(l => l.status !== 'cancelled');
  const lanes = new Map<string, { lane: string; count: number; pay: number; miles: number }>();
  for (const l of usable) {
    const lane = `${l.pickup_location} → ${l.dropoff_location}`;
    const row = lanes.get(lane) ?? { lane, count: 0, pay: 0, miles: 0 };
    row.count += 1; row.pay += Number(l.estimated_pay) || 0;
    row.miles += (Number(l.loaded_miles) || 0) + (Number(l.deadhead_miles) || 0);
    lanes.set(lane, row);
  }
  const topLanes = [...lanes.values()].sort((a, b) => b.count - a.count || b.pay - a.pay).slice(0, 5)
    .map(r => ({ ...r, rpm: r.miles > 0 ? r.pay / r.miles : null }));
  const loaded = usable.reduce((s, l) => s + (Number(l.loaded_miles) || 0), 0);
  const deadhead = usable.reduce((s, l) => s + (Number(l.deadhead_miles) || 0), 0);
  const todayKey = today.toISOString().slice(0, 10);
  const appointmentRisk = usable.filter(l =>
    (l.status === 'pending' && l.load_date <= todayKey) ||
    (l.status === 'en_route' && l.dropoff_date !== null && l.dropoff_date < todayKey)).length;
  const weekAgo = new Date(today.getTime() - 7 * 86400000).toISOString().slice(0, 10);
  const weekly = usable.filter(l => l.load_date >= weekAgo);
  return {
    topLanes,
    deadheadPct: loaded + deadhead > 0 ? (deadhead / (loaded + deadhead)) * 100 : null,
    appointmentRisk,
    weekly: {
      loads: weekly.length,
      completed: weekly.filter(l => l.status === 'completed').length,
      pay: weekly.reduce((s, l) => s + (Number(l.estimated_pay) || 0), 0),
    },
  };
}
