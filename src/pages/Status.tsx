import { useEffect, useState } from 'react';
import { STATUS_COMPONENTS } from '@/lib/lockedBatchC';

/**
 * Public status page. Honest by design: it reports what this browser can
 * actually check (the published build fingerprint) and labels the rest as
 * not independently monitored here, instead of inventing green checks.
 */
export default function Status() {
  const [build, setBuild] = useState<string>('checking');
  useEffect(() => {
    fetch('/version.json', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('bad'))))
      .then((v) => setBuild(`Published build ${String(v.sha ?? '').slice(0, 7)}`))
      .catch(() => setBuild('Could not read the published build from this browser'));
  }, []);
  return (
    <main className="container mx-auto max-w-2xl px-4 py-8 space-y-4">
      <h1 className="text-2xl font-black">HaulTrackerPro status</h1>
      <p className="text-sm text-muted-foreground">{build}</p>
      <section aria-label="Components" className="rounded-2xl border p-4 space-y-3">
        {STATUS_COMPONENTS.map((c) => (
          <div key={c.key} className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold">{c.label}</p>
            <p className="text-sm text-muted-foreground">
              {c.key === 'app' ? 'This page loaded' : 'Not independently monitored on this page'}
            </p>
          </div>
        ))}
      </section>
      <p className="text-sm text-muted-foreground">
        Something broken? One help door: support@haultrackerpro.com or the Contact page.
        Your records export free on every plan, so keep a backup any time.
      </p>
    </main>
  );
}
