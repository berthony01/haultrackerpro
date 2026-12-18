import { useCallback, useEffect, useState } from 'react';
import { STATUS_COMPONENTS } from '@/lib/lockedBatchC';
import SEOHead from '@/components/SEOHead';

interface LiveCheck {
  label: string;
  detail: string;
  ok: boolean | null;
}

/**
 * Public status page. Honest by design: it runs the checks this browser can
 * actually run right now (published build fingerprint, app shell, manifest,
 * sitemap) and labels everything else as not independently monitored here,
 * instead of inventing green checks or an uptime claim.
 */
export default function Status() {
  const [checks, setChecks] = useState<LiveCheck[]>([
    { label: 'Published build', detail: 'Checking…', ok: null },
    { label: 'App shell', detail: 'This page loaded in your browser', ok: true },
    { label: 'Install manifest', detail: 'Checking…', ok: null },
    { label: 'Sitemap', detail: 'Checking…', ok: null },
  ]);
  const [checkedAt, setCheckedAt] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const runChecks = useCallback(async () => {
    setRunning(true);
    const next: LiveCheck[] = [
      { label: 'Published build', detail: 'Checking…', ok: null },
      { label: 'App shell', detail: 'This page loaded in your browser', ok: true },
      { label: 'Install manifest', detail: 'Checking…', ok: null },
      { label: 'Sitemap', detail: 'Checking…', ok: null },
    ];
    try {
      const r = await fetch('/version.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('bad');
      const v = await r.json();
      const sha = String(v.sha ?? '').slice(0, 7);
      const built = v.builtAt ? new Date(v.builtAt).toLocaleString() : null;
      next[0] = {
        label: 'Published build',
        detail: sha ? `Build ${sha}${built ? `, published ${built}` : ''}` : 'Build fingerprint missing',
        ok: Boolean(sha) && sha !== 'unknown',
      };
    } catch {
      next[0] = { label: 'Published build', detail: 'Could not read the published build from this browser', ok: false };
    }
    for (const [index, path, label] of [
      [2, '/manifest.webmanifest', 'Install manifest'],
      [3, '/sitemap.xml', 'Sitemap'],
    ] as const) {
      try {
        const r = await fetch(path, { cache: 'no-store' });
        next[index] = {
          label,
          detail: r.ok ? 'Reachable from this browser just now' : `Answered with HTTP ${r.status}`,
          ok: r.ok,
        };
      } catch {
        next[index] = { label, detail: 'Not reachable from this browser just now', ok: false };
      }
    }
    setChecks(next);
    setCheckedAt(new Date().toLocaleString());
    setRunning(false);
  }, []);

  useEffect(() => {
    void runChecks();
  }, [runChecks]);

  return (
    <main className="container mx-auto max-w-2xl px-4 py-8 space-y-4">
      <SEOHead
        title="HaulTrackerPro Status | Live Browser Checks"
        description="Check what your browser can reach right now. This page is not an uptime monitor and makes no uptime claim."
        path="/status"
      />
      <h1 className="text-2xl font-black">HaulTrackerPro status</h1>
      <p className="text-sm text-muted-foreground">
        This page checks what your browser can reach right now. It is not an uptime
        monitor and makes no uptime claim.
        {checkedAt ? ` Last checked ${checkedAt}.` : ''}
      </p>
      <button
        type="button"
        onClick={() => void runChecks()}
        disabled={running}
        className="min-h-11 rounded-xl border border-border px-4 text-sm font-bold disabled:opacity-60"
      >
        {running ? 'Checking…' : 'Check again'}
      </button>
      <section aria-label="Live checks from this browser" className="rounded-2xl border p-4 space-y-3">
        <h2 className="text-base font-black">Checked live from this browser</h2>
        {checks.map((c) => (
          <div key={c.label} className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold">{c.label}</p>
            <p className="text-sm text-muted-foreground">
              {c.ok === null ? c.detail : `${c.ok ? 'Reachable. ' : 'Problem. '}${c.detail}`}
            </p>
          </div>
        ))}
      </section>
      <section aria-label="Components" className="rounded-2xl border p-4 space-y-3">
        <h2 className="text-base font-black">Services</h2>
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
        Something broken? One help door: <a className="font-bold underline" href="mailto:support@haultrackerpro.com">support@haultrackerpro.com</a> or the <a className="font-bold underline" href="/contact">Contact page</a>. No response-time promise is made here.
        Your records export free on every plan, so keep a backup any time.
      </p>
    </main>
  );
}
