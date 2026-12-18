import { useEffect, useState } from 'react';
import { Database, HardDrive, Cloud, Mail } from 'lucide-react';

const SERVICES = [
  { label: 'Database', icon: Database },
  { label: 'Storage', icon: HardDrive },
  { label: 'API Services', icon: Cloud },
  { label: 'Email Service', icon: Mail },
];

/**
 * Fix Batch 2: honest health. This card used to claim every service was
 * "Operational" with a live pulse while measuring nothing. It now reports
 * only what this browser actually checked (the published build) and labels
 * the rest as not independently monitored, same as the public status page.
 */
export function AdminSystemHealth() {
  const [build, setBuild] = useState<string>('Checking published build…');
  useEffect(() => {
    let cancelled = false;
    fetch('/version.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('bad'))))
      .then((v) => {
        if (!cancelled) setBuild(`Published build ${String(v.sha ?? '').slice(0, 7) || 'unknown'}`);
      })
      .catch(() => {
        if (!cancelled) setBuild('Could not read the published build from this browser');
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <div className="rounded-2xl border border-white/[0.06] bg-[#0D111A] p-4" data-testid="admin-system-health">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-white/60">System Health</p>
        <span className="text-[10px] font-semibold uppercase text-white/40">Not independently monitored</span>
      </div>
      <p className="mb-3 text-sm font-medium text-white/85">{build}. This admin page loaded.</p>
      <div className="space-y-2">
        {SERVICES.map((s) => (
          <div
            key={s.label}
            className="flex items-center justify-between rounded-lg border border-white/[0.04] bg-white/[0.02] px-3 py-2"
          >
            <div className="flex items-center gap-2.5">
              <span className="rounded-md bg-white/[0.04] p-1.5 ring-1 ring-white/10">
                <s.icon className="h-3.5 w-3.5 text-white/60" />
              </span>
              <span className="text-sm font-medium text-white/85">{s.label}</span>
            </div>
            <span className="text-[11px] font-semibold text-white/40">Not monitored here</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-[10px] text-white/35">
        No uptime claim is made. Check the public status page and provider dashboards for incidents.
      </p>
    </div>
  );
}
