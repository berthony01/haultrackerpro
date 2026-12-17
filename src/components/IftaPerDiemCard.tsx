import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCurrency } from '@/lib/loadUtils';
import { summarizeIftaByQuarter, countPerDiemDays, estimatePerDiem, IFTA_DISCLAIMER, PER_DIEM_DISCLAIMER } from '@/lib/ifta';

export function IftaPerDiemCard({ fuelLogs, loads }: { fuelLogs: any[]; loads: any[] }) {
  const [rate, setRate] = useState('');
  const quarters = useMemo(() => summarizeIftaByQuarter(fuelLogs ?? []), [fuelLogs]);
  const perdiem = useMemo(() => countPerDiemDays(loads ?? []), [loads]);
  const estimate = estimatePerDiem(perdiem.days, parseFloat(rate) || 0);
  return (
    <section aria-labelledby="ifta-heading" className="premium-card p-4 space-y-4" data-testid="ifta-perdiem-card">
      <div>
        <h2 id="ifta-heading" className="text-lg font-bold">IFTA fuel summary and per-diem days (estimates)</h2>
        <p className="text-xs text-muted-foreground mt-1">{IFTA_DISCLAIMER}</p>
      </div>
      {quarters.length === 0 ? (
        <p className="text-sm text-muted-foreground">No fuel logs in this range yet. Add the state or province where you bought fuel on each fuel log so this summary can group gallons by jurisdiction.</p>
      ) : quarters.map((q) => (
        <div key={q.quarterLabel} className="space-y-1">
          <p className="text-sm font-bold">{q.quarterLabel}: {q.totalGallons.toFixed(3)} gal, {formatCurrency(q.totalCost)}, {q.purchases} purchase{q.purchases === 1 ? '' : 's'}</p>
          {q.rows.map((r) => (
            <p key={r.jurisdiction} className="text-xs text-muted-foreground">{r.jurisdiction}: {r.gallons.toFixed(3)} gal purchased, {formatCurrency(r.totalCost)} ({r.purchases})</p>
          ))}
          {q.missingJurisdictionPurchases > 0 && (
            <p className="text-xs text-warning-foreground">{q.missingJurisdictionPurchases} purchase{q.missingJurisdictionPurchases === 1 ? '' : 's'} ({q.missingJurisdictionGallons.toFixed(3)} gal) have no jurisdiction recorded. Edit those fuel logs and add the state or province before relying on this summary.</p>
          )}
        </div>
      ))}
      <div className="border-t border-border/40 pt-3 space-y-2">
        <p className="text-sm font-bold">Per-diem day count: {perdiem.days} day{perdiem.days === 1 ? '' : 's'} from {perdiem.loadCount} completed load{perdiem.loadCount === 1 ? '' : 's'}</p>
        <div className="max-w-xs">
          <Label htmlFor="perdiem-rate" className="text-xs">Your per-diem rate ($/day, optional)</Label>
          <Input id="perdiem-rate" type="number" step="0.01" min="0" inputMode="decimal" placeholder="Enter current rate" value={rate} onChange={(e) => setRate(e.target.value)} />
        </div>
        {estimate > 0 && <p className="text-sm">Estimated per-diem total: <span className="font-mono font-bold">{formatCurrency(estimate)}</span></p>}
        <p className="text-xs text-muted-foreground">{PER_DIEM_DISCLAIMER}</p>
      </div>
    </section>
  );
}
