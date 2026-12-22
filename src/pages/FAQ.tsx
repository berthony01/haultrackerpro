import { ArrowLeft, ArrowRight, FileText, AlertTriangle, BarChart3, Link2, Search, CheckCircle2, XCircle, Loader2, ExternalLink, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import SEOHead from '@/components/SEOHead';
import { MarketingHeader } from '@/components/marketing/MarketingHeader';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import { buildBreadcrumbSchema } from '@/lib/breadcrumbSchema';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type KeyboardEvent } from 'react';
import { CSV_HEADERS_LOADS, CSV_HEADERS_PROFIT, CSV_HEADERS_SCHEDULE_C } from '@/lib/loadUtils';
import { trackFaqShareLinkCopied } from '@/lib/analytics';

type Faq = { id: string; question: string; answer: ReactNode; keywords?: string };

const CSV_EXPORT_TYPES = {
  'weekly-loads':    { label: 'Weekly Loads (per-week export)',     headers: CSV_HEADERS_LOADS },
  'monthly-summary': { label: 'Monthly Summary',                    headers: CSV_HEADERS_LOADS },
  'all-loads':       { label: 'All Loads / Filtered Loads',         headers: CSV_HEADERS_LOADS },
  'profit-report':   { label: 'Profit Report',                      headers: CSV_HEADERS_PROFIT },
  'schedule-c':      { label: 'Schedule C Summary',                 headers: CSV_HEADERS_SCHEDULE_C },
} as const;

type ExportKey = keyof typeof CSV_EXPORT_TYPES;

const EXPECTED_HEADER_SNAPSHOT = {
  loads: ['Date','Pickup','Dropoff','Stops Summary','Pay Model','Loaded Miles','Deadhead Miles','Total Miles','Rate/Mile','Deadhead Rate/Mile','Flat Rate','Effective RPM','Wait Fee','Detention Fee','Other Fees','Estimated Pay','Actual Pay','Difference','Status','Notes','Company Name','Company Start Date'],
  profit: ['Date','Pickup','Dropoff','Status','Loaded Miles','Deadhead Miles','Total Miles','Contract Rate','Gross Revenue','Actual Pay Received','Difference','Expenses','Net Profit','Effective RPM','Net RPM','Notes'],
  scheduleC: ['Schedule C Line','Line Description','Categories','Total Amount'],
};

const eq = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((v, i) => v === b[i]);

const headersInSync = () =>
  eq(CSV_HEADERS_LOADS, EXPECTED_HEADER_SNAPSHOT.loads) &&
  eq(CSV_HEADERS_PROFIT, EXPECTED_HEADER_SNAPSHOT.profit) &&
  eq(CSV_HEADERS_SCHEDULE_C, EXPECTED_HEADER_SNAPSHOT.scheduleC);

const ColumnGroup = ({ title, columns }: { title: string; columns: { name: string; def: string }[] }) => (
  <div className="mb-4 last:mb-0">
    <p className="text-xs font-bold uppercase tracking-wider text-primary mb-2">{title}</p>
    <ul className="space-y-1.5 pl-0">
      {columns.map((c) => (
        <li key={c.name} className="text-xs leading-relaxed">
          <span className="font-semibold text-foreground">{c.name}</span>
          <span className="text-muted-foreground"> — {c.def}</span>
        </li>
      ))}
    </ul>
  </div>
);

const HeaderIntegrityBadge = () => {
  const ok = headersInSync();
  return ok ? (
    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-primary/10 border border-primary/30 text-xs">
      <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
      <div>
        <div className="font-bold text-foreground">Verified — preview matches the live CSV implementation</div>
        <div className="text-muted-foreground">Headers below are imported directly from the export code, not duplicated copy.</div>
      </div>
    </div>
  ) : (
    <div className="flex items-start gap-2 p-2.5 rounded-lg bg-destructive/10 border border-destructive/30 text-xs">
      <AlertTriangle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />
      <div>
        <div className="font-bold text-destructive">Heads up — preview headers may be out of date</div>
        <div className="text-muted-foreground">The export implementation has changed since this FAQ snapshot was taken. Verify by downloading a CSV from Reports.</div>
      </div>
    </div>
  );
};

const CsvHeaderPreview = () => {
  const [exportType, setExportType] = useState<ExportKey>('weekly-loads');
  const current = CSV_EXPORT_TYPES[exportType];

  return (
    <div className="mt-3 space-y-3">
      <HeaderIntegrityBadge />

      <div className="flex items-center gap-2 flex-wrap">
        <Label htmlFor="csv-export-type" className="text-xs font-bold text-foreground shrink-0">
          Export type
        </Label>
        <Select value={exportType} onValueChange={(v) => setExportType(v as ExportKey)}>
          <SelectTrigger id="csv-export-type" className="h-9 w-full sm:w-72 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.entries(CSV_EXPORT_TYPES) as [ExportKey, typeof CSV_EXPORT_TYPES[ExportKey]][]).map(([k, v]) => (
              <SelectItem key={k} value={k} className="text-xs">{v.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <p className="text-xs text-muted-foreground italic">
        Exact header row written to row 1 of the <strong className="text-foreground">{current.label}</strong> CSV.
      </p>

      <div className="rounded-xl border border-border bg-background overflow-hidden">
        <div className="flex items-center justify-between px-3 py-2 bg-muted/40 border-b border-border">
          <span className="text-xs font-bold text-foreground">{current.label}</span>
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{current.headers.length} columns</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] tabular-nums">
            <thead>
              <tr className="bg-primary/10">
                {current.headers.map((c) => (
                  <th key={c} className="px-2 py-1.5 text-left font-bold text-foreground whitespace-nowrap border-r border-border last:border-r-0">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="text-muted-foreground">
                {current.headers.map((c) => (
                  <td key={c} className="px-2 py-1.5 whitespace-nowrap border-r border-border last:border-r-0">…</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

const PdfMockPreview = () => {
  const [highlightOn, setHighlightOn] = useState(true);
  const [active, setActive] = useState<'totals' | 'variance' | 'lanes' | null>(null);

  type SectionKey = 'totals' | 'variance' | 'lanes';
  const sectionLabel: Record<SectionKey, string> = {
    totals: 'Totals strip',
    variance: 'Pay variance callout',
    lanes: 'Lane / Broker summary',
  };

  const ring = (key: SectionKey) =>
    highlightOn && active === key ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : '';

  const sectionProps = (key: SectionKey) => ({
    role: 'button' as const,
    tabIndex: highlightOn ? 0 : -1,
    'aria-pressed': active === key,
    'aria-label': `Highlight ${sectionLabel[key]}`,
    onMouseEnter: () => setActive(key),
    onMouseLeave: () => setActive((prev) => (prev === key ? null : prev)),
    onFocus: () => setActive(key),
    onBlur: () => setActive((prev) => (prev === key ? null : prev)),
    onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        setActive((prev) => (prev === key ? null : key));
      } else if (e.key === 'Escape') {
        setActive(null);
      }
    },
    className: `rounded-lg transition-shadow outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background ${ring(key)}`,
  });

  return (
    <div className="mt-3">
      <div className="flex items-center justify-between gap-3 mb-2 p-2 rounded-lg bg-muted/30 border border-border">
        <Label htmlFor="pdf-highlight" className="text-xs font-semibold text-foreground cursor-pointer">
          Matches your real PDF
          <span className="block text-[10px] text-muted-foreground font-normal">Hover, Tab + Enter, or Space to highlight a section · Esc to clear</span>
        </Label>
        <Switch id="pdf-highlight" checked={highlightOn} onCheckedChange={(v) => { setHighlightOn(v); if (!v) setActive(null); }} />
      </div>

      <div className="rounded-xl border border-border bg-background p-3 sm:p-4 text-[11px] leading-tight">
        <div className="flex items-start justify-between pb-2 mb-2 border-b border-border">
          <div>
            <div className="font-black text-foreground text-sm">Acme Trucking LLC</div>
            <div className="text-muted-foreground">Weekly Profit Report · Mar 17 – Mar 23, 2026</div>
          </div>
          <FileText className="h-4 w-4 text-primary shrink-0" />
        </div>

        <div {...sectionProps('totals')} style={{ marginBottom: '0.75rem' }}>
          <div className="grid grid-cols-3 gap-2 p-2 rounded-lg bg-muted/40">
            {[
              { l: 'Loads', v: '8' }, { l: 'Loaded Mi', v: '4,820' }, { l: 'Deadhead Mi', v: '610' },
              { l: 'Est. Pay', v: '$11,240' }, { l: 'Actual Pay', v: '$10,890' }, { l: 'Variance', v: '−$350' },
            ].map((t) => (
              <div key={t.l} className="text-center">
                <div className="text-[9px] uppercase tracking-wider text-muted-foreground">{t.l}</div>
                <div className="font-black text-foreground tabular-nums">{t.v}</div>
              </div>
            ))}
          </div>
          {highlightOn && active === 'totals' && (
            <div className="mt-1 text-[10px] font-bold text-primary uppercase tracking-wider text-center">↑ Totals strip</div>
          )}
        </div>

        <div className="rounded-lg border border-border overflow-hidden mb-3">
          <div className="grid grid-cols-5 gap-1 px-2 py-1.5 bg-muted/40 text-[9px] uppercase tracking-wider text-muted-foreground font-bold">
            <div>Date</div><div>Lane</div><div className="text-right">Mi</div><div className="text-right">Est</div><div className="text-right">Actual</div>
          </div>
          {[
            ['3/17', 'ATL → MIA', '650', '$1,430', '$1,430'],
            ['3/19', 'MIA → DAL', '1,310', '$2,750', '$2,400'],
            ['3/21', 'DAL → PHX', '1,065', '$2,130', '$2,130'],
          ].map((r, i) => (
            <div key={i} className="grid grid-cols-5 gap-1 px-2 py-1 text-foreground border-t border-border tabular-nums">
              <div>{r[0]}</div><div className="truncate">{r[1]}</div><div className="text-right">{r[2]}</div><div className="text-right">{r[3]}</div>
              <div className={`text-right ${r[3] !== r[4] ? 'text-destructive font-bold' : ''}`}>{r[4]}</div>
            </div>
          ))}
        </div>

        <div {...sectionProps('variance')} style={{ marginBottom: '0.75rem' }}>
          <div className="flex items-start gap-2 p-2 rounded-lg bg-destructive/10 border border-destructive/30">
            <AlertTriangle className="h-3 w-3 mt-0.5 text-destructive shrink-0" />
            <div>
              <div className="font-bold text-destructive text-[10px] uppercase tracking-wider">Pay Variance Highlight</div>
              <div className="text-foreground">MIA → DAL short-paid $350 · 1 load aging 18 days unpaid</div>
            </div>
          </div>
          {highlightOn && active === 'variance' && (
            <div className="mt-1 text-[10px] font-bold text-destructive uppercase tracking-wider text-center">↑ Pay variance callout</div>
          )}
        </div>

        <div {...sectionProps('lanes')}>
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2 rounded-lg bg-muted/40">
              <div className="flex items-center gap-1 mb-1">
                <BarChart3 className="h-3 w-3 text-primary" />
                <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold">Top Lanes</span>
              </div>
              <div className="text-foreground">ATL → MIA · $1.91/mi avg</div>
              <div className="text-foreground">DAL → PHX · $1.78/mi avg</div>
            </div>
            <div className="p-2 rounded-lg bg-muted/40">
              <div className="flex items-center gap-1 mb-1">
                <BarChart3 className="h-3 w-3 text-primary" />
                <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-bold">Brokers Watch</span>
              </div>
              <div className="text-foreground">RoadCo · 21d avg pay</div>
              <div className="text-muted-foreground">2 short-pays this period</div>
            </div>
          </div>
          {highlightOn && active === 'lanes' && (
            <div className="mt-1 text-[10px] font-bold text-primary uppercase tracking-wider text-center">↑ Lane / Broker summary</div>
          )}
        </div>

        <p className="text-[9px] text-muted-foreground italic mt-3 text-center">Mock layout — your real PDF uses your data and company name.</p>
      </div>
    </div>
  );
};

const AnchorValidator = () => {
  const [status, setStatus] = useState<'idle' | 'running' | 'pass' | 'fail'>('idle');
  const [detail, setDetail] = useState<string>('');
  const [lastRunAt, setLastRunAt] = useState<Date | null>(null);
  const location = useLocation();

  const run = useCallback(async () => {
    setStatus('running');
    setDetail('Loading /#profit-intelligence in a hidden frame…');
    try {
      const iframe = document.createElement('iframe');
      iframe.src = '/#profit-intelligence';
      iframe.style.cssText = 'position:fixed;left:-10000px;top:-10000px;width:600px;height:800px;border:0;';
      document.body.appendChild(iframe);

      const result = await new Promise<{ ok: boolean; msg: string }>((resolve) => {
        const timeout = setTimeout(
          () => resolve({ ok: false, msg: 'Timed out waiting for #profit-intelligence to render in the frame.' }),
          8000,
        );
        iframe.addEventListener('load', () => {
          let tries = 0;
          const poll = () => {
            tries++;
            try {
              const el = iframe.contentDocument?.getElementById('profit-intelligence');
              if (el) {
                clearTimeout(timeout);
                const rect = el.getBoundingClientRect();
                resolve({
                  ok: true,
                  msg: `Found #profit-intelligence (${Math.round(rect.width)}×${Math.round(rect.height)}px). Scroll target resolves on direct URL & refresh.`,
                });
                return;
              }
            } catch {
              /* same-origin only */
            }
            if (tries < 60) requestAnimationFrame(poll);
            else { clearTimeout(timeout); resolve({ ok: false, msg: 'Iframe loaded but #profit-intelligence never appeared in the DOM.' }); }
          };
          requestAnimationFrame(poll);
        });
      });

      iframe.remove();
      setStatus(result.ok ? 'pass' : 'fail');
      setDetail(result.msg);
      setLastRunAt(new Date());
    } catch (e) {
      setStatus('fail');
      setDetail(e instanceof Error ? e.message : 'Unknown error.');
      setLastRunAt(new Date());
    }
  }, []);

  useEffect(() => {
    run();
  }, [run, location.key]);

  useEffect(() => {
    const onFocus = () => run();
    const onVisibility = () => { if (document.visibilityState === 'visible') run(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [run]);

  return (
    <div className="mt-3 rounded-xl border border-border bg-background p-3 space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-xs font-bold text-foreground">Anchor self-test</p>
          <p className="text-[11px] text-muted-foreground">
            Verifies <code className="px-1 rounded bg-muted">/#profit-intelligence</code> resolves on direct nav & refresh.
            Auto-reruns on revisit, refresh, and tab focus.
          </p>
        </div>
        <Button size="sm" onClick={run} disabled={status === 'running'} className="h-8">
          {status === 'running' ? <><Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" /> Running…</> : 'Re-run test'}
        </Button>
      </div>

      {status !== 'idle' && (
        <div className={`flex items-start gap-2 p-2.5 rounded-lg text-xs ${
          status === 'pass' ? 'bg-primary/10 text-foreground border border-primary/30' :
          status === 'fail' ? 'bg-destructive/10 text-foreground border border-destructive/30' :
          'bg-muted/40 text-muted-foreground border border-border'
        }`}>
          {status === 'pass' && <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />}
          {status === 'fail' && <XCircle className="h-4 w-4 text-destructive shrink-0 mt-0.5" />}
          {status === 'running' && <Loader2 className="h-4 w-4 animate-spin shrink-0 mt-0.5" />}
          <div className="flex-1">
            <div className="font-bold">
              {status === 'pass' && 'Pass — anchor reachable'}
              {status === 'fail' && 'Fail — anchor not reachable'}
              {status === 'running' && 'Running…'}
            </div>
            <div className="text-muted-foreground">{detail}</div>
            {lastRunAt && status !== 'running' && (
              <div className="text-[10px] text-muted-foreground mt-1">Last checked {lastRunAt.toLocaleTimeString()}</div>
            )}
          </div>
        </div>
      )}

      <a
        href="/#profit-intelligence"
        target="_blank"
        rel="noopener"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
      >
        Open <code className="px-1 rounded bg-muted text-foreground">/#profit-intelligence</code> in new tab
        <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
};

const safeFaqSchema = (entries: { question: string; answer: string }[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: entries.map((f) => ({
    '@type': 'Question',
    name: f.question,
    acceptedAnswer: { '@type': 'Answer', text: f.answer },
  })),
});

const faqs: Faq[] = [
  {
    id: 'estimated-vs-actual',
    question: 'Why is estimated pay different from actual?',
    answer: 'Estimated pay follows the load pay model: loaded miles only, total miles, loaded plus deadhead at separate rates, flat rate, percentage of linehaul, hourly, or manual, plus fees. Actual pay is what the broker or carrier deposits into your account. Differences can occur due to deductions, adjustments, fuel surcharges, or billing corrections.',
  },
  {
    id: 'export-reports',
    question: 'How do I export reports?',
    answer: 'Go to Reports from the bottom navigation. CSV exports are free on every plan, and you can export all your own data as JSON from Settings → Export All My Data, also free. PDF summaries and full profit reports are Driver Pro.',
    keywords: 'export csv pdf reports download',
  },
  {
    id: 'csv-columns',
    question: 'CSV columns — exact header row preview for each export type',
    keywords: 'csv columns headers export preview live weekly monthly',
    answer: (
      <div>
        <p className="mb-2">Pick an export type below to see the exact header row written as row 1 of that CSV file — same names, same order, same count, imported live from the export code.</p>
        <CsvHeaderPreview />
        <div className="mt-4">
          <p className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Column definitions</p>
          <ColumnGroup
            title="All Loads / Filtered / Monthly / Per-Week (22 columns)"
            columns={[
              { name: 'Date', def: 'Load date in YYYY-MM-DD' },
              { name: 'Pickup', def: 'Origin city, state' },
              { name: 'Dropoff', def: 'Destination city, state' },
              { name: 'Stops Summary', def: 'Concatenated multi-stop list (empty for single-stop)' },
              { name: 'Pay Model', def: 'Loaded only, total miles, loaded plus deadhead, flat, percentage, hourly, or manual' },
              { name: 'Loaded Miles', def: 'Miles with freight on board' },
              { name: 'Deadhead Miles', def: 'Empty miles to pickup' },
              { name: 'Total Miles', def: 'Loaded plus deadhead miles' },
              { name: 'Rate/Mile', def: 'Negotiated rate per loaded mile' },
              { name: 'Deadhead Rate/Mile', def: 'Separate deadhead rate when the pay model uses one' },
              { name: 'Flat Rate', def: 'Flat amount when the pay model is flat rate' },
              { name: 'Effective RPM', def: 'Estimated or actual revenue divided by total miles' },
              { name: 'Wait Fee', def: 'Wait-time accessorial paid' },
              { name: 'Detention Fee', def: 'Detention accessorial paid' },
              { name: 'Other Fees', def: 'Lumper, fuel surcharge, layover, etc.' },
              { name: 'Estimated Pay', def: 'Pay-model estimate plus all fees' },
              { name: 'Actual Pay', def: 'What the broker actually deposited' },
              { name: 'Difference', def: 'Actual − Estimated (negative = short-pay)' },
              { name: 'Status', def: 'completed / cancelled / in-progress' },
              { name: 'Notes', def: 'Free-text notes on the load' },
              { name: 'Company Name', def: 'Your company name from Settings' },
              { name: 'Company Start Date', def: 'When you started operating' },
            ]}
          />
          <ColumnGroup
            title="Profit Report (16 columns)"
            columns={[
              { name: 'Date', def: 'Load date' },
              { name: 'Pickup', def: 'Origin city, state' },
              { name: 'Dropoff', def: 'Destination city, state' },
              { name: 'Status', def: 'Load status' },
              { name: 'Loaded Miles', def: 'Miles with freight on board' },
              { name: 'Deadhead Miles', def: 'Empty miles' },
              { name: 'Total Miles', def: 'Loaded plus deadhead miles' },
              { name: 'Contract Rate', def: 'Agreed rate or amount for the load' },
              { name: 'Gross Revenue', def: 'Revenue before expenses' },
              { name: 'Actual Pay Received', def: 'Cash actually received' },
              { name: 'Difference', def: 'Actual pay minus expected revenue' },
              { name: 'Expenses', def: 'Expenses counted for the load' },
              { name: 'Net Profit', def: 'Revenue minus expenses' },
              { name: 'Effective RPM', def: 'Revenue divided by total miles' },
              { name: 'Net RPM', def: 'Net profit divided by total miles' },
              { name: 'Notes', def: 'Free-text notes on the load' },
            ]}
          />
          <ColumnGroup
            title="Schedule C Summary (4 columns)"
            columns={[
              { name: 'Schedule C Line', def: 'IRS Schedule C line number (e.g. Line 9 — Car & truck expenses)' },
              { name: 'Line Description', def: 'Plain-English label for that line' },
              { name: 'Categories', def: 'Your in-app expense categories mapped to this line' },
              { name: 'Total Amount', def: 'Sum of expenses in those categories for the period' },
            ]}
          />
        </div>
      </div>
    ),
  },
  {
    id: 'pdf-mock',
    question: 'PDF mock — what\'s inside the weekly / monthly PDF report?',
    keywords: 'pdf mock preview report weekly monthly variance totals driver pro',
    answer: (
      <div>
        <p className="mb-1">Driver Pro PDF reports include an executive summary, performance snapshot, load breakdown, pay-model summary, expense, fuel and mileage summaries, disputed or unpaid loads, and a tax estimate, depending on report type and data in range. Toggle <strong>"Matches your real PDF"</strong> below and hover (or Tab + Enter) any section to highlight it.</p>
        <PdfMockPreview />
      </div>
    ),
  },
  {
    id: 'profit-intelligence-link',
    question: 'Profit Intelligence link — how does it work with direct URLs and refreshes?',
    keywords: 'profit intelligence link anchor pricing scroll refresh url',
    answer: (
      <div className="space-y-2">
        <p>The "Profit Intelligence" link on the Pricing page navigates to <code className="px-1.5 py-0.5 rounded bg-muted text-foreground text-[11px]">/#profit-intelligence</code> on the home page. The same URL works as a direct, shareable link or after a full page refresh — the home page reads the hash on mount and instantly anchors the viewport to the Profit Intelligence section.</p>
        <p>The scroll uses <code className="px-1.5 py-0.5 rounded bg-muted text-foreground text-[11px]">behavior: 'auto'</code> (instant) and polls for the section element across animation frames, so there is no top-flash, smooth-scroll jump, or flicker on first load.</p>
        <div className="flex items-center gap-1.5 text-xs text-primary font-semibold mt-2">
          <Link2 className="h-3 w-3" />
          <span>Direct link: <code className="px-1.5 py-0.5 rounded bg-muted text-foreground text-[11px]">https://haultrackerpro.com/#profit-intelligence</code></span>
        </div>
        <AnchorValidator />
      </div>
    ),
  },
  {
    id: 'use-my-numbers',
    question: '"Use My Numbers" — which demo inputs prefill the Load Entry form (and which fields stay empty)?',
    keywords: 'use my numbers demo prefill load entry empty manual',
    answer: (
      <div>
        <p className="mb-3">The Profit Intelligence demo on the home page sends the following values into the Load Entry form when you tap <strong className="text-foreground">"Use My Numbers in HaulTrackerPro"</strong>:</p>

        <p className="text-xs font-bold uppercase tracking-wider text-primary mb-2">Prefilled fields</p>
        <ul className="space-y-1.5 mb-4">
          {[
            { i: 'Load pays ($)', m: 'Gross Revenue + Estimated Pay (so the load reflects the rate you tested)' },
            { i: 'Loaded miles', m: 'Loaded Miles' },
            { i: 'Deadhead miles', m: 'Deadhead Miles' },
            { i: 'Load pays ÷ Loaded miles', m: 'Rate/Mile (auto-computed to 2 decimals)' },
            { i: 'Fuel cost ($) + Other expenses ($)', m: 'Mentioned in the auto-generated Notes field so you can log them as separate expenses' },
          ].map((r) => (
            <li key={r.i} className="text-xs leading-relaxed">
              <span className="font-semibold text-foreground">{r.i}</span>
              <span className="text-muted-foreground"> → {r.m}</span>
            </li>
          ))}
        </ul>

        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Empty — you must fill these manually</p>
        <ul className="space-y-1.5 mb-3">
          {[
            { f: 'Pickup location', why: 'City, ST of where you pick up the freight' },
            { f: 'Dropoff location', why: 'City, ST of where you deliver' },
            { f: 'Load date', why: 'Defaults to today; change to actual pickup day' },
            { f: 'Dropoff date', why: 'Optional but anchors the load to the right pay week' },
            { f: 'Broker', why: 'Pick from your brokers list or add a new one — drives broker reliability scoring' },
            { f: 'Wait Fee / Detention Fee / Other Fees', why: 'Itemized accessorials (the demo bundles them into one number)' },
            { f: 'Payment status & Actual Pay', why: 'Defaults to unpaid; update once you invoice and get paid' },
            { f: 'Multi-stop list', why: 'Add intermediate stops if the load isn\'t a single pickup → drop' },
          ].map((r) => (
            <li key={r.f} className="text-xs leading-relaxed">
              <span className="font-semibold text-foreground">{r.f}</span>
              <span className="text-muted-foreground"> — {r.why}</span>
            </li>
          ))}
        </ul>

        <p className="text-xs text-muted-foreground italic">Broker on-time % is demo-only and does not transfer — it would be derived from your real broker reliability data inside the app.</p>
      </div>
    ),
  },
  { id: 'edit-loads', question: 'Can I edit past loads?', answer: 'Yes for your own editable loads. Go to My Loads, tap a load, then use Edit. Company-assigned loads, assistant permission limits, and settled records can restrict which fields you can change; the company or record owner may need to correct those.' },
  {
    id: 'delete-account',
    question: 'How do I delete my account?',
    keywords: 'delete account remove close cancel deletion retention agency owner subscription',
    answer: (
      <div className="space-y-2 text-sm leading-relaxed">
        <p>
          Go to <span className="font-semibold">Settings → Your data → Delete Account</span> and type <span className="font-mono">DELETE</span> to confirm. Permanent deletion affects the full personal login and every capability it owns (driver, recruiter, assistant), not only the role you are viewing.
        </p>
        <p>
          Any driver and recruiter subscriptions owned by that login are cancelled as part of the permanent-deletion flow before database cleanup — this is different from a normal cancel-at-period-end from the billing portal. Personal operational data (loads, expenses, fuel logs, settings, and similar direct account records) is targeted for transactional cleanup.
        </p>
        <p>
          Some shared, audit, billing/payment, application, signature, security, fraud-prevention, dispute, legal, compliance, backup, or third-party-held records may remain, be detached from your identity, or be anonymized where operationally or lawfully necessary. If you own an agency, personal deletion is blocked until ownership is transferred. Archiving the agency does not unblock deletion or cancel billing.
        </p>
        <p>
          Export anything you need first — successful deletion has no self-service undo. See{' '}
          <Link to="/docs/account-deletion-data-retention" className="text-primary hover:underline font-medium">
            Account deletion &amp; data retention
          </Link>{' '}
          and{' '}
          <Link to="/docs/billing-cancellation" className="text-primary hover:underline font-medium">
            Cancellation vs. permanent deletion
          </Link>{' '}
          for the complete details.
        </p>
      </div>
    ),
  },
  { id: 'weekly-closeout', question: 'What is the Weekly Closeout?', answer: 'Weekly Closeout finalize is Driver Pro. It lets you finalize your week\'s data. It creates a snapshot of your earnings, miles, and deadhead percentage so you can track performance week over week.' },
  { id: 'multi-stop', question: 'How does multi-stop tracking work?', answer: 'Toggle "Multi-stop load?" to add route stops between pickup and final delivery. Each stop can have a type (Pickup, Stop, Drop), an optional stop date, and optional detention minutes. The top-level Pickup and Drop-off fields stay canonical — your manual Drop-off Date stays in control unless you enter a date on the final Drop stop, which then drives dashboard/reports/exports.' },
  { id: 'rate-con-scanner', question: 'How does the Rate Con Screenshot Scanner work?', answer: 'Open the load form and tap "Scan Rate Con Screenshot" (Pro feature). Choose a screenshot or snap a photo of your rate confirmation, confirm it is the right image, then tap Extract Info. The image is read on your device and is never uploaded, and no paid AI reads it; the first scan downloads the scanner files, so it needs a connection once. Closing or cancelling mid-scan stops the scan and saves nothing. The app extracts pickup, dropoff, miles, rate, and revenue for your review, and nothing is saved until you fill the form and save it. Accuracy depends on image quality and format, so check every field.' },
  { id: 'money-health', question: 'What does Money Health measure?', answer: 'Money Health is Driver Pro. It breaks down 4 money metrics from your own records: rate per mile, deadhead, expense control, and profit trend. Each metric includes a plain next action. It is not a driver score: no rank, no tiers, no medals, and no points system. Relatedly, Driver Free includes one settlement-short flag preview on your first short statement; Driver Pro flags every short statement.' },
  { id: 'free-plan', question: 'What\'s included in the Free plan?', answer: 'Driver Free includes unlimited load and expense logging, fuel, basic Money Alerts, 2 charts, basic tax estimate, Paste Load Parser 5 times per week, CSV and full JSON export, private parking and parking expense export, Company Connections, verified reviews, and Driver Report Card. Driver Pro ($19.99/month or $179.88/year) adds score-a-load, best and worst lanes, broker reliability, advanced Money Alerts, start-of-week recap, voice expenses, receipt and rate-con scanning, unlimited paste parsing, all 5 charts, Money Health, Weekly Closeout, smart weekly report, lane advice, tax tips, full tax breakdown with quarterly schedule, PDF reports, driver-referral submissions, advanced settlement tools, and one direct assistant invite. Money Alerts: Automatic money warnings from your numbers. No AI.' },
  { id: 'driver-settings', question: 'Do I need to fill in every driver setting?', answer: 'No. Smart defaults are already on and Settings opens grouped, with every group closed. Open Pay defaults only to pre-fill new loads, Telegram & assistants only to grant access, Notifications to choose what reaches you, and Your data to import, export or delete. Your money stays private unless you grant access.' },
  { id: 'upgrade-pro', question: 'How do I upgrade to Pro?', answer: 'Go to Settings → tap "Upgrade to Pro" or visit the Pricing page to see current plans. Driver Pro is $19.99/month or $179.88/year. Driver Pro has a preview and one 7-day no-card trial after Driver tools are on; the 7 days start when you activate it.' },
  { id: 'trial-preview', question: 'How do previews and the 7-day trial work?', answer: 'Driver Pro, Recruiter Starter, and Agency Starter each offer a preview plus one 7-day no-card trial. Prerequisites: turn on Driver tools, finish the recruiter profile, or create the agency first. Recruiter and Agency business trials cannot run at the same time. The 7 days start when you activate the trial, not when you first open the preview. No Growth, Fleet, Team, or Scale trial is offered.', keywords: 'trial preview 7 day no card free' },
  { id: 'existing-driver-free-month', question: 'I joined before Dec 20, 2026. Do I get a free month of Driver Pro?', answer: 'Yes, if your driver account was active before our Dec 20, 2026 domain move, you were not already on Pro, and you had not already used the 7-day Driver Pro trial. Sign in and look on your dashboard, the workspace page, or Settings under Plan and billing for "Claim your free month of Driver Pro". No card is required. The 30 days start when you tap Claim, and you must claim by Mar 20, 2027. When the month ends you return to the Free plan automatically, nothing is charged, and your data stays. This free month replaces the 7-day Driver Pro trial on those accounts. New accounts keep the regular 7-day no-card trial.', keywords: 'existing driver free month claim no card' },
  { id: 'telegram-group-loads', question: 'How do Telegram group loads work?', answer: 'Your company binds a Telegram group to you, and you and your dispatcher each need a HaulTrackerPro account and role first. The dispatcher drops the load in the group (no command needed; /load is optional), reviews it, and taps Confirm. The bot posts and pins the Active Load card. You tap Accept or Reject, then En Route, Arrived Pickup, Loaded, Arrived Delivery, Delivered, and Upload POD. BOL and POD photos can be posted in the group. Send /status in the bound driver group to refresh the existing pinned Active Load card. The bot edits that same card in place and updates its Checked time; it does not post a duplicate card while that pinned card can be edited, and it replies visibly: "Status updated. The pinned Active Load card is refreshed." If the card for the current load is not pinned yet, the bot edits that same card in place and pins it. A replacement Active Load card posts only when there is no pinned or current-load card it can edit, or the edit fails; then it pins the replacement and replies visibly: "Status updated. A new Active Load card is posted and pinned." If it cannot pin that replacement, the reply says it is posted but not pinned instead. If there is no active load, it replies, "Status checked. No active load in this group right now." If it cannot pin or refresh the card, the reply says so. Typing "arrived" is not a refresh: it records Arrived Pickup. Typing "arrived delivery" records Arrived Delivery. Reminders cover a load waiting for Accept, pickup approaching, delivery overdue, and missing POD. Nothing is auto-completed or cancelled. To call a load off, the dispatcher uses Cancel Load; there is no Undo button. Your private money never posts to the group, and safety can view loads, update status, confirm delivery, cancel a load, get alerts, and write fleet records, but the Safety preset does not grant dispatching or settlement access and agreed pay is not shown. Reports and team access are separate permissions not added by the Safety preset; if the owner separately grants them, that separate grant controls; view-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset.', keywords: 'telegram group load dispatch accept reject status pod bol pinned cancel' },
  { id: 'connect-telegram', question: 'How do I connect Telegram, and what if Open Inbox says not connected?', answer: 'Sign in at haultrackerpro.com in your Driver workspace (use Switch Workspace first if you land somewhere else). On a phone tap More at the bottom, then Settings; on a computer click Settings in the left menu. Open the Telegram & assistants group, find the Telegram card showing Not connected, and tap Connect Telegram (Reconnect Telegram if you connected before). Telegram opens the @HaulTrackerBot private chat with a one-time secure link already filled in: tap Start at the bottom of that bot chat, type nothing else, and never use a group chat for this step. Go back to Driver Settings: the card should show Connected with the connected date. If it says Waiting for Telegram confirmation, tap Refresh status. If Telegram did not open, tap Try Telegram Again and use the newest one-time link. You can also open the @HaulTrackerBot Mini App and sign in with the same account there; signing in inside Telegram links that Telegram account automatically, and Try linking again appears only if linking needs another tap. One Telegram account links to one HaulTracker account. Disconnect on that same card stops Telegram recognizing the account, deletes no HaulTracker data, and you can reconnect anytime. Recruiters and company owners use the Recruiter Settings Telegram card the same way. Invited dispatcher, safety, and assistant staff sign in inside the @HaulTrackerBot Mini App with the exact invited account to link automatically. Agency has no bot door and admin has no Admin Telegram connect or alert door. A driver bot alert names the actual sender, company, and job, for example: New message from Tyler at APEX VISION GROUP INC about Otr Dry Van. Open your inbox to read and reply. It never carries the message itself or any contact details, and the Open Inbox button under it opens that thread. A recruiter-side alert names only the job and never the driver. If tapping Open Inbox shows Connection needs attention and says this Telegram account is connected to a different HaulTracker account, read the email on that screen: it is the account signed in inside Telegram, never the connected account email. Tap Sign out and use the connected account, then sign in with the HaulTracker account that linked Telegram and received the alert; you land back on the same inbox and thread. Do not create a new account and do not disconnect or relink Telegram to fix this: website and Mini App sessions are separate, and relinking would move alerts to the wrong account. If the email shown is already the connected account and it still says not connected, stop, screenshot that exact screen, and send it through Send Feedback or support; do not relink.', keywords: 'telegram connect link open inbox not connected sign out connected account bot alert' },
  { id: 'mini-app-signup', question: 'Can I sign up inside the Telegram Mini App?', answer: 'In the Mini App, self-signup is for a driver or recruiter account. Email signup confirms your email first, then sign in with email and password. Google sign-in is available in the Mini App: it opens in your phone browser because Google blocks sign-in inside Telegram; finish there, return to the Mini App, and confirm your email to sign in and link your Telegram account automatically. For invite access, use the exact email on your invitation. Dispatcher, safety, assistant, and agency access comes from an invite. Paste the full invite link or sign in with the exact invited email. Joining a Telegram group grants nothing, and some recruiter surfaces open the website.', keywords: 'telegram mini app signup create account invite sign in' },
  { id: 'facility-memory', question: 'What is Facility Memory?', answer: 'After a load is Delivered, you can optionally rate the facility, add tags and a note, or mark do not send me again. There is no time cutoff. It stays private to your company, authorized dispatchers can see the warning, and do-not-send-again is a warning, not an automatic block.', keywords: 'facility memory rating tags note delivered' },
  { id: 'guided-help', question: 'Is Guided Help AI?', answer: 'No. Guided Help is free and uses built-in rules, not AI. It searches step-by-step help topics and links; it does not read your account numbers in the question box. Optional AI is off and not available yet, even on paid plans.', keywords: 'guided help ai rules free assistant' },
  { id: 'cancel-pro', question: 'Can I cancel my Pro subscription?', answer: 'Yes. Driver: Settings, Plan & billing, Manage Subscription. Recruiter with a Stripe subscription: Recruiter Settings, Manage billing. An included recruiter plan has no Stripe subscription attached, so there is no billing portal; contact support to change it. A recruiter no-card trial also has no Stripe billing yet, so there is nothing to cancel in Stripe; Keep plan after trial on the recruiter plan page starts Stripe checkout if you want to keep it. Agency owner: Agency, Overview, Manage Billing. In Stripe, cancel and read the status and effective date before closing the tab. Cancellation stops renewal and does not delete your account or data.' },
  { id: 'net-profit', question: 'How is net profit calculated?', answer: 'Net Profit = Gross Revenue − Total Expenses. Gross revenue uses actual pay received when available, and falls back to estimated pay using the pay model you chose (loaded miles, total miles, loaded plus deadhead, flat rate, percentage, hourly, or manual) plus applicable fees for unpaid loads. Expenses include everything you\'ve logged across all categories. Net $/Mile divides net profit by total miles to show your true earning rate.' },
  { id: 'tax-estimator', question: 'How does the tax estimator work?', answer: 'The Tax Set-Aside Planner uses the IRS method for self-employment tax: your income is first multiplied by 92.35%, then the SE tax rate (typically 15.3%) is applied. Half of SE tax is deducted from your income before calculating federal and state income tax. Pro users see a full breakdown by tax type. You can configure your federal rate, state rate, SE rate, and add a safety buffer in Settings. This is an estimate — always verify with a tax professional.' },
  { id: 'parking-private', question: 'How do private parking spots work?', answer: 'Save parking spots you trust and only you see them. HaulTrackerPro does not promise live public parking availability, so always confirm a spot is legal and safe before you stop.' },
  { id: 'parking-export', question: 'Can I export my parking expenses?', answer: 'Yes — every plan can export your own logged parking expenses as CSV or PDF for paperwork, free. Your data is yours. Your saved parking spots stay private and are never shared.' },
  { id: 'starter-kit', question: 'What\'s in the Free Trucker Starter Kit?', answer: 'Six free PDFs for new and aspiring truckers: CDL study notes, test-day checklist, owner-operator paperwork basics, expense tracker template, profit cheat sheet, and a load-board quickstart. No credit card, no spam — just enter your email at /starter-kit and download instantly.' },
  {
    id: 'what-are-opportunities',
    question: 'What are HaulTrackerPro Opportunities?',
    answer: 'Opportunities are structured trucking listings submitted by recruiters and carriers whose workspaces meet the current posting requirements. Drivers can review estimated pay, RPM, deadhead, deductions, and request more information.',
  },
  {
    id: 'opportunity-earnings-guaranteed',
    question: 'Are opportunity earnings guaranteed?',
    answer: 'No. Pay, deductions, miles, and Profit Intelligence are estimates based on recruiter-provided information. Drivers should verify details directly with the recruiter or carrier.',
  },
  {
    id: 'how-recruiters-post',
    question: 'How do recruiters post opportunities?',
    answer: 'Recruiter home opens on who is ready to hire and what job needs attention: pipeline numbers and the next hiring action first, then recent job posts, with pipeline stages, setup checklist, company workspace, and plan detail behind one tap, the same on phone and computer. On a phone, one bottom bar does all the moving around, Home, Dispatch, Postings, Applicants with a red badge for new driver requests, and More for Money, Team, Jobs and tools, and How recruiting works. The badge shows even when you open a recruiter section directly, and updates as requests arrive and are handled. To post, a recruiter completes the canonical readiness fields — recruiter name, company name, a valid recruiter email, a valid company phone, and company type (a company website is optional) — accepts the current posting terms, and keeps a non-suspended account. A DOT or MC number is required only when the company type is Carrier / Motor Carrier; third-party recruiters, staffing agencies, and independent recruiters do not need DOT or MC for standard posting. Standard posting is not gated on Verified Recruiter badge approval or on admin approval. Once ready, Recruiter Standard allows 1 active opportunity at a time with unlimited drafts. Paid recruiter plans raise the active-opportunity limit and add premium recruiting tools.',
  },
  {
    id: 'recruiter-paste-autofill',
    question: 'Can recruiters paste an existing job post to fill the opportunity form?',
    answer: 'Yes. With Quick Post, a recruiter taps Post Opportunity and pastes or forwards an existing job post, recruiter pitch, or rate sheet. The built-in extractor fills the structured fields, an example and checklist show what complete looks like, and any missing essentials (pay, home time, equipment, hiring area, route, title) are named so they can be fixed. Post strength shows how ready the post is, and publishing stays blocked until the essentials are complete. A screenshot with job text in its caption works in the bot; a bare screenshot starts a draft and points you to Scan screenshot in the Mini App, where scanning runs on your device for your review. Missing essentials are asked one at a time in the bot. Once published from a complete recruiter workspace, that one post appears in Find Work, in the Jobs Mini App, and on its public page. A valid company phone is required for a listing to show to drivers and the public (a company website is optional); if an active listing is not showing, Manage Opportunities names every exact reason, and it appears automatically once every named reason is fixed.',
    keywords: 'recruiter quick post paste opportunity auto-fill extract post strength',
  },
  {
    id: 'recruiter-plans',
    question: 'What are recruiter plans?',
    answer: 'Recruiter Standard is free and includes 1 active opportunity with unlimited drafts. Starter ($19/month) allows up to 5 active opportunities and adds applicant status history, a basic referral tracking view, and carrier settlement issuance. Growth ($49/month) allows up to 15 active opportunities and adds priority placement, featured listing eligibility, recruiter reports, the contract-management dashboard with rule-based risk checks, and pipeline analytics. Fleet ($149/month) allows up to 25 active opportunities for existing or included Fleet access — new standalone Fleet checkout is unavailable. Drafts are unlimited on every plan.',
  },
  {
    id: 'settlement-statements',
    question: 'What are settlement statements in HaulTrackerPro?',
    answer: 'A carrier or agency you have an accepted relationship with can issue you a finalized settlement statement listing pay, deductions, and other line items. Every driver plan — Free and Pro — can view finalized statements issued to them and use basic reconciliation.',
    keywords: 'settlement statement carrier agency pay',
  },
  {
    id: 'settlement-reconciliation',
    question: 'How does settlement reconciliation work?',
    answer: 'Open a statement and read the verdict first: expected gross, paid gross, accessorials, reimbursements, deductions, expected net, reported net, any short amount or No short amount found, and the next action. Then check the statement lines below it. A short verdict is informational, not proof of underpayment. Driver Free covers delivered statements, basic reconciliation — confirming or clearing the load match on a settlement line — and one settlement-short flag preview on your first short statement. Driver Pro adds ongoing settlement-short protection on every statement, advanced reconciliation (refreshing and rejecting suggested load matches) and driver-imported records for a settlement you received outside HaulTrackerPro. HaulTrackerPro also shows the net implied by the visible line items next to the reported net so a difference is visible.',
    keywords: 'settlement reconciliation load match pro import',
  },
  {
    id: 'settlement-assistant-access',
    question: 'Can my assistant work on my settlements?',
    answer: 'Only within the permissions you granted on an active delegation. Settlement view permission lets an assistant view your statements. Settlement management controls require settlement-management permission, and finalizing requires settlement-finalize permission plus your own Driver Pro entitlement. Advanced reconciliation and imported statements always follow your Pro entitlement as the recipient driver, never the assistant\'s own plan.',
    keywords: 'assistant settlement permission view manage finalize',
  },
  {
    id: 'settlement-agency-preparation',
    question: 'Can a paid agency prepare settlements for me?',
    answer: 'Yes. A paid Agency Starter, Team, Growth, or Scale workspace can prepare settlement statements for a delegated driver client when you granted settlement-management permission, and finalizing additionally requires settlement-finalize permission. Whether you are on Driver Free or Driver Pro does not gate paid agency preparation.',
    keywords: 'agency settlement preparation permission finalize',
  },
  {
    id: 'assistant-agency-plans',
    question: 'How do Driver Assistant and Agency plans work?',
    answer: 'A direct Driver Assistant pays no HaulTrackerPro fee and can help up to 3 drivers free; each inviting driver needs Driver Pro or an active Pro trial and approves the permissions. A 4th driver client needs a paid Agency Workspace: Agency Starter ($29/month) covers 2 members, 10 active driver clients, and 3 active packages; Team ($79/month) 5/25/25; Growth ($149/month) 15/100/100; Scale ($249/month) 25/250/250. Agency Starter includes Recruiter Starter recruiting access, Team includes Growth, and Growth/Scale include Fleet recruiting access, without carrier settlement authority or recruiter team seats. More than 250 driver clients needs a custom plan. Drivers managed by a paid agency can stay on Driver Free and keep their own dashboard.',
    keywords: 'assistant agency plans free 3 drivers starter team growth scale custom',
  },
  {
    id: 'agency-packages-share-link',
    question: 'How do agency packages and the share link work?',
    answer: 'Create a package in Agency, Packages: name, what is included, price drivers see, how often, and suggested access (Paperwork, Bookkeeper, or Full Office). Keep it Active so drivers can pick it. Then copy your link from Setup & Billing under Share with drivers who may hire you and post it on TikTok or Facebook, send it on WhatsApp, or turn it into a QR code for a flyer. The driver signs in, picks a package, and sends a request; a request alone grants no access. You assign a team member in Requests, the driver approves the exact access, and they can revoke it anytime. Package price is display text only; HaulTrackerPro does not charge the driver or process your service payment. Guided Help (free) on the Agency page is built-in help, not Optional AI.',
    keywords: 'agency packages share link drivers who may hire you tiktok facebook whatsapp qr request approve access',
  },
  {
    id: 'settlement-carrier-issuance',
    question: 'What does a carrier need to issue me a settlement?',
    answer: 'Carrier-issued settlement creation and finalization require an active standalone paid recruiter/carrier entitlement plus an active carrier↔driver relationship you accepted. An agency-included recruiter entitlement is a recruiting entitlement only and does not grant carrier-issued settlement authority.',
    keywords: 'carrier settlement issuance standalone paid relationship',
  },
  {
    id: 'settlement-line-net-difference',
    question: 'What does a difference between line total and reported net mean?',
    answer: 'It is informational only. A difference between the net implied by the visible line items and the reported net does not by itself prove underpayment or overpayment, and it does not block finalization. A difference can also come from lines you cannot see, rounding, or data entry. Confirm amounts against the original statement from the company.',
    keywords: 'settlement line net reported net difference informational',
  },
  {
    id: 'settlement-lifecycle-export',
    question: 'Can settlements be corrected, voided, or exported?',
    answer: 'Yes. A draft can be finalized, a finalized statement can be voided, and a correction can supersede an earlier statement so the version history stays visible to both sides. You can export a statement to CSV and print it from your browser.',
    keywords: 'settlement correction supersede void finalize version history csv print export',
  },
  {
    id: 'settlement-payments',
    question: 'Does HaulTrackerPro pay or guarantee settlement amounts?',
    answer: 'No. Settlement statements are recordkeeping only. HaulTrackerPro does not process payroll, send ACH or direct deposit, calculate or remit employer payroll taxes, issue or file employer tax forms, determine worker classification, or determine whether a deduction is lawful. It does not pay, hold, transfer, escrow, verify, or guarantee any settlement amount, and a settlement record is not proof that payment occurred. Payment happens outside the platform between you and the company that issued the statement.',
    keywords: 'settlement payment guarantee recordkeeping payroll ach',
  },

  {
    id: 'conversations-inbox',
    question: 'How do Conversations with recruiters work?',
    answer: 'Open Conversations and pick the Driver inbox, or the Recruiter inbox if you also recruit; each side shows its own unread count, plus unread, open, requested, and total counts. Requested means waiting for the other side to accept, Active means you can read and reply, and closed or declined threads stay in the closed archive. Search and the status filter find a thread, and Clear filters resets them. Recruiters see a neutral Driver label, your phone and email stay private until you approve a separate contact request, and Report and Block are inside every thread. View-only staff can read granted threads but cannot reply.',
    keywords: 'conversations inbox messages unread requested active closed archive report block neutral label',
  },
  {
    id: 'opportunities-saved-filters',
    question: 'How do I find and save Opportunities?',
    answer: 'Open Opportunities and read the top line first: openings, complete listings, and saved jobs, with Find Work, Opportunity Preferences, My Requests, and My Referrals tiles under it. Filter by employment, team setup, route, trailer, minimum weekly gross, paid deadhead, or Saved only; the header says Showing X of Y and Reset filters clears the filters. Saving only bookmarks a job for you and tells no recruiter; requesting info is what contacts the recruiter.',
    keywords: 'opportunities saved only showing reset filters find work request info preferences',
  },
  {
    id: 'public-find-work',
    question: 'Can I browse and share jobs without an account?',
    answer: 'Yes. Find Work and each eligible active job page are public: browse openings and open a job link without an account, with pay, home time, and equipment on the listing. A listing shows to drivers and the public only when the recruiter workspace is complete, including a valid company phone (a company website is optional). If an active listing is not showing, Manage Opportunities names every exact reason, and it appears automatically once every named reason is fixed, with no repost needed. Sharing a job publicly is generic; that link carries no referrer and no contact details, and it tracks nothing. Applying or messaging the recruiter takes a free account, and you come straight back to the same job to finish. A tracked referral also needs sign up or sign in, so the referral can be credited to you and you can track it; submitting a new driver referral remains a Pro feature. No phone or email is shown on a public job page.',
    keywords: 'public find work browse jobs no account share job generic tracked referral free account apply message',
  },
  {
    id: 'contract-ask-box',
    question: 'How do I ask a question about a contract?',
    answer: 'Use the Ask about this contract box under the contract summary, or Ask about this clause under a flagged clause. Your question is tagged to that exact contract version or clause and lands in the same private conversation with the recruiter, with quick approve, decline, request-change, and sign actions in the box. HaulTrackerPro does not answer contract questions, and the box is not legal advice.',
    keywords: 'contract ask box question clause tagged conversation approve decline request change sign',
  },
  {
    id: 'assistant-control-my-drivers',
    question: 'How do Assistant control and My drivers work?',
    answer: 'Drivers open Assistant control to see pending invites, active assistants, and past assistants; the verdict says Checking while it loads and never claims nobody has access before the check finishes. Invite by exact email with a preset or exact permissions and an expiry; cancel stops a pending invite and revoke ends active access right away. Assistants land on My drivers home with today\'s work queue first, driver rows next, and pending invitations below; Not now on an invite accepts nothing and leaves it waiting until it expires or the driver cancels it. Guided Help (free) on those pages is built-in rules help, not paid AI; Optional AI is off and not available yet.',
    keywords: 'assistant control my drivers not now checking invite revoke guided help free optional ai',
  },
  {
    id: 'driver-refer-driver',
    question: 'Can drivers refer other drivers to a recruiter opportunity?',
    answer: 'Yes. Submitting a new driver referral is a Pro driver feature. Pro drivers can refer another driver to a recruiter opportunity and track referral progress in their dashboard. Free drivers can still view their existing referral history. Recruiters see referrals in their pipeline and can move them through contacted, interviewed, hired, waiting-period started or completed, eligible for bonus, closed not hired, or marked paid externally from eligible.',
    keywords: 'driver referral refer friend',
  },
  {
    id: 'referral-payment-safety',
    question: 'Does HaulTrackerPro handle referral payments?',
    answer: 'No. HaulTrackerPro tracks referral progress only — it does not process, hold, or guarantee referral payments. Referral bonuses, if a recruiter offers them, are paid externally by the recruiter according to their own terms.',
    keywords: 'referral payment bonus external paid',
  },
  {
    id: 'verified-driver-reviews-scores',
    question: 'How do verified driver reviews and scores work?',
    answer: 'Reviews and scores are free for every verified driver; no paid plan is needed to write, update, or read them. Only a driver hired through HaulTrackerPro can review a recruiter and company, at 30, 60, and 90 days and after leaving, and only a driver who completed a dispatched load can review a dispatcher. Reviews are anonymous by default. Recruiter Score (the individual recruiter: honesty, communication, promises kept) and Company Score (the company after hire: pay, home time, equipment, dispatch, respect) are separate and never blended. A score shows only after at least 3 verified reviews, with the count and date range; below that it says not enough verified driver reviews yet.',
    keywords: 'verified review score recruiter score company score anonymous free 30 60 90',
  },
  {
    id: 'proof-profile-pdf-qr',
    question: 'What is a proof profile, PDF, and live QR code?',
    answer: 'Dispatcher and recruiter proof profiles are shareable pages built only from real records and verified driver reviews, with sample sizes and date ranges on every metric. They stay private until the owner shares them, and driver names, pay, and private money never show. The owner can export a dated PDF snapshot; it carries a live QR only when a private share link or published public page exists, and scanning that QR opens the current live profile. Regenerating or revoking stops the old private share link, and any QR code that encodes that private link, from opening the live profile. It does not unpublish a public page; turn off Publish public page and save to close that. A PDF already downloaded stays readable; only its live QR/link stops working. QR codes are generated on your device, never by an outside QR service.',
    keywords: 'dispatcher proof recruiter proof pdf qr live profile share',
  },
  {
    id: 'review-resolution-updates',
    question: 'Can a company delete or change a driver review?',
    answer: 'No. The recruiter, company, or dispatcher can respond and appeal to moderation, but can never edit, delete, or change a rating. After a response or a claimed resolution, only the driver who wrote the review can update it or mark it resolved, and only if the driver chooses to. The original review stays visible with an updated-by-driver note and date, and scores recompute from the rating the driver set. The driver can also withdraw their own review; a withdrawn review leaves every score and its words stop showing, and the company sees only a withdrawn-by-driver marker with the date.',
    keywords: 'delete review respond appeal resolution update driver only moderation',
  },
  {
    id: 'creator-referral-marketplace',
    question: 'How do creator referrals work?',
    answer: 'A creator shares a tracked link or QR code for a job, using a ready-made content kit with clear disclosure wording. If a driver applies through that link and consents, the referral is tracked, bonus terms are locked in a snapshot, and self-referrals and duplicates are blocked. When the company marks a bonus paid externally, the creator/referrer who shared the link confirms receipt or flags it not paid; the referred driver does not confirm payout. HaulTrackerPro tracks referrals only; bonuses are paid outside the platform by the company that offered them, and no income is guaranteed.',
    keywords: 'creator referral tracked link qr content kit disclosure bonus snapshot payout',
  },
  {
    id: 'driver-report-card',
    question: 'What is the Driver Report Card?',
    answer: 'The Driver Report Card belongs to the driver and is free for every verified driver. A company that actually worked with the driver can rate communication, safety, reliability, paperwork, and professionalism. The driver sees every rating, who gave it, when, and the factual basis. There is no secret blacklist, no hidden company-to-company notes, and no ranking. A category score shows only after at least 3 eligible verified ratings, with count and date range. The driver can dispute a factually wrong rating; disputed ratings are excluded from scores while under review, and ratings expire from scores after 12 months. Bonus criteria are shown in plain words before the period starts and locked; HaulTrackerPro tracks progress and any bonus is paid externally. The card is private by default and the driver chooses what the share link shows. A dated PDF snapshot carries a live QR only when a private share link or published public page exists.',
    keywords: 'driver report card proof communication safety reliability paperwork professionalism dispute expiry blacklist bonus criteria',
  },
  {
    id: 'company-connections-steps',
    question: 'How do Company Connections work?',
    answer: 'Open Company Connections, review the company request, then accept or decline. A company can assign loads and share settlements only after you accept. Authorized dispatchers see company loads, routes, mileage, and agreed pay; your personal loads, expenses, tax records, account, and private money stay private. You can disconnect any time, and disconnecting keeps your records. The same driver-owned area leads to assigned loads, settlements, your Driver Report Card, ratings, disputes, bonus criteria, sharing controls, dated PDF snapshot, and live QR when a share link or public page exists.',
    keywords: 'company connections accept decline disconnect assigned loads settlements report card',
  },
  {
    id: 'roles-and-limits',
    question: 'What can each HaulTrackerPro role do?',
    answer: 'Driver owns loads, money, reviews, and report card. Dispatcher is invite-only company staff who assigns and confirms loads for connected drivers. Safety is invite-only staff who can view loads, update status, confirm delivery, cancel a load, get alerts, and write fleet records, but the Safety preset does not grant dispatching or settlement access and agreed pay is not shown. Reports and team access are separate permissions not added by the Safety preset; if the owner separately grants them, that separate grant controls. View-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset. Recruiter posts jobs and manages applicants. Assistant uses only driver-granted permissions. Agency manages approved driver clients within member, active-client, and package limits. Creator shares tracked job links or QR codes with disclosure. Admin handles platform moderation and dispute review and is not a customer plan.',
    keywords: 'roles driver dispatcher safety view only recruiter assistant agency creator admin permissions',
  },
  {
    id: 'screenshot-paste-limits',
    question: 'What are the paste, screenshot, and voice limits?',
    answer: 'Driver Free includes Paste Load Parser 5 times per week. Driver Pro adds unlimited paste parsing, voice expense logging, receipt scanning, and rate-con screenshot scanning. Smart tools fill fields for your review; check every field before saving. For recruiter Quick Post, a screenshot with job text in its caption works in the bot; a bare screenshot starts a draft and points you to Scan screenshot in the Mini App, where scanning runs on your device for your review.',
    keywords: 'paste parser 5 per week screenshot ocr voice receipt rate con quick post',
  },
  {
    id: 'request-info-contact',
    question: 'What happens when a driver requests info?',
    answer: 'The application and the driver\'s submitted profile details go to the recruiter connected to that opportunity. Private phone and email details are disclosed to that recruiter only after the driver approves a separate contact request.',
  },
  {
    id: 'contract-protection-overview',
    question: 'What is Contract Protection?',
    answer: "Contract Protection helps drivers review contracts sent by Growth or Fleet recruiters using rule-based checks and risk flags. A driver cannot be marked hired until the offer is accepted and the current contract is approved; signature is optional. If the driver signs, HaulTrackerPro stores an in-app signature record.",
  },
  {
    id: 'contract-free-tools',
    question: 'What contract tools are free?',
    answer: 'Free drivers can view recruiter-sent contracts, see basic rule-based risk flags or summaries when available, approve, reject, request changes, and record approval/signature when required.',
    keywords: 'free contract tools driver',
  },
  {
    id: 'contract-pro-tools',
    question: 'What contract tools are included with Driver Pro?',
    answer: 'Driver Pro includes the Plain-English Clause Rewrite tool, which lets drivers paste a confusing clause and receive a plain-English explanation, concern points, and questions to ask the recruiter. Additional tools such as saved history, downloadable records, and follow-up help may be added later.',
    keywords: 'driver pro contract clause rewrite',
  },
  {
    id: 'contract-recruiter-needs-pro',
    question: 'Do recruiters need Driver Pro to upload contracts?',
    answer: 'No. Recruiter contract upload and management require Recruiter Growth or Fleet. Starter does not include it. Driver Pro is separate and adds driver-side Plain-English Clause Rewrite.',
    keywords: 'recruiter pro upload contract',
  },
  {
    id: 'contract-clause-rewrite-legal-advice',
    question: 'Is the Plain-English Clause Rewrite legal advice?',
    answer: 'No. It is informational only. HaulTrackerPro is not a law firm and does not provide legal advice. Drivers should read the full contract and consider speaking with a qualified attorney before signing important agreements.',
    keywords: 'plain english clause rewrite legal advice',
  },
  {
    id: 'contract-legal-advice',
    question: 'Does HaulTrackerPro give legal advice?',
    answer: 'No. contract checks are informational only. HaulTrackerPro is not a law firm and does not create an attorney-client relationship. Drivers should read the full contract and speak with a qualified attorney for legal advice.',
    keywords: 'contract legal advice attorney lawyer',
  },
  {
    id: 'contract-recruiter-upload',
    question: 'How do recruiters upload a contract?',
    answer: 'Recruiters can upload a contract as part of the opportunity workflow. The driver can then review the contract, see the rule-based check summary, and decide whether to approve, reject, or request changes.',
    keywords: 'contract upload recruiter',
  },
  {
    id: 'contract-hired-without-approval',
    question: 'Can a recruiter mark me hired without my approval?',
    answer: 'When a contract approval/signature is required, HaulTrackerPro\u2019s workflow is designed to block recruiters from marking a driver hired until the required contract step is completed.',
    keywords: 'hired status protection contract approval',
  },
  {
    id: 'contract-reject',
    question: 'What happens if I reject a contract?',
    answer: 'If a driver rejects a contract, the recruiter cannot move forward on that contract version. The recruiter may need to revise the terms or continue the conversation outside the platform.',
    keywords: 'reject contract',
  },
  {
    id: 'contract-request-changes',
    question: 'What does "request changes" mean?',
    answer: 'Request changes lets a driver ask the recruiter to revise contract terms before approval or signature. This creates a clearer record of what the driver wants changed.',
    keywords: 'request changes contract revision',
  },
  {
    id: 'contract-signature-vs-docusign',
    question: 'Is the in-app signature the same as DocuSign?',
    answer: 'No. HaulTrackerPro\u2019s in-app signature is a platform record of approval/consent. It is not a notarization, a qualified electronic signature, or a DocuSign-equivalent signature.',
    keywords: 'signature docusign electronic signature',
  },
  {
    id: 'contract-privacy',
    question: 'Is my contract private?',
    answer: 'Contract records are intended to be private between the assigned driver, the recruiter who uploaded the contract, and HaulTrackerPro admins when support, security, moderation, or dispute review is needed.',
    keywords: 'contract privacy private',
  },
  {
    id: 'contract-types-supported',
    question: 'What types of contracts can this help with?',
    answer: 'It is designed for trucking-related contracts such as 1099 independent contractor agreements, owner-operator agreements, lease-purchase terms, escrow language, and similar recruiter-driver documents.',
    keywords: 'contract types 1099 owner-operator lease purchase escrow',
  },
  {
    id: 'contract-ai-misses',
    question: 'Can the checks miss something important?',
    answer: 'Yes. Rule-based checks can miss contract terms. Drivers should always read the full document before signing and should consider legal help for important agreements.',
    keywords: 'contract check limitations miss',
  },
];

const nodeToText = (node: ReactNode): string => {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(nodeToText).join(' ');
  if (typeof node === 'object' && 'props' in (node as object)) {
    return nodeToText((node as { props: { children?: ReactNode } }).props.children);
  }
  return '';
};

export default function FAQ() {
  const navigate = useNavigate();
  const location = useLocation();
  const [query, setQuery] = useState('');
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const indexed = useMemo(
    () => faqs.map((f) => ({
      faq: f,
      text: `${f.question} ${f.keywords ?? ''} ${nodeToText(f.answer)}`.toLowerCase(),
    })),
    []
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return faqs;
    return indexed.filter((x) => x.text.includes(q)).map((x) => x.faq);
  }, [query, indexed]);

  const bestMatchId = filtered[0]?.id;
  const [openItem, setOpenItem] = useState<string | undefined>(undefined);
  const [showAllFaqs, setShowAllFaqs] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const q = params.get('q') ?? '';
    const open = params.get('open') ?? '';
    const hash = location.hash.replace('#', '');

    if (q) setQuery(q);

    let target = '';
    if (open && faqs.some((f) => f.id === open)) target = open;
    else if (hash && faqs.some((f) => f.id === hash)) target = hash;
    else if (q) {
      const lq = q.toLowerCase();
      const match = faqs.find((f) => `${f.question} ${f.keywords ?? ''} ${nodeToText(f.answer)}`.toLowerCase().includes(lq));
      if (match) target = match.id;
    }

    if (target) {
      if (faqs.findIndex((f) => f.id === target) >= 24) setShowAllFaqs(true);
      setOpenItem(target);
      requestAnimationFrame(() => {
        const el = itemRefs.current[target];
        if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
      });
    }
  }, [location.search, location.hash]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const current = params.get('q') ?? '';
    if (query === current) return;
    if (query) params.set('q', query); else params.delete('q');
    const search = params.toString();
    navigate({ pathname: location.pathname, search: search ? `?${search}` : '', hash: location.hash }, { replace: true });
  }, [query, navigate, location.pathname, location.search, location.hash]);

  useEffect(() => {
    if (query.trim() && bestMatchId) setOpenItem(bestMatchId);
  }, [query, bestMatchId]);

  const shareableLink = useMemo(() => {
    if (!query.trim() || !bestMatchId) return '';
    const url = new URL(window.location.href);
    url.searchParams.set('q', query);
    url.searchParams.set('open', bestMatchId);
    url.hash = '';
    return url.toString();
  }, [query, bestMatchId]);

  return (
    <div className="marketing-shell min-h-dvh">
      <SEOHead
        title="FAQ — Truck Driver Profit Tracking & Recruiter Platform | HaulTrackerPro"
        description="Answers about tracking load profit, fuel and expenses, RPM, reports, recruiter opportunities, and driver referral tracking on HaulTrackerPro."
        path="/faq"
        jsonLd={[
          safeFaqSchema(
            faqs
              .filter((f) =>
                [
                  'free-plan',
                  'net-profit',
                  'tax-estimator',
                  'what-are-opportunities',
                  'opportunity-earnings-guaranteed',
                  'how-recruiters-post',
                  'public-find-work',
                  'driver-refer-driver',
                  'referral-payment-safety',
                  'contract-legal-advice',
                ].includes(f.id) && typeof f.answer === 'string',
              )
              .map((f) => ({ question: f.question, answer: f.answer as string })),
          ),
          buildBreadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'FAQ', path: '/faq' }]),
        ]}
      />
      <MarketingHeader />
      <header className="border-b border-border">
        <div className="flex items-center gap-3 px-4 py-3 max-w-2xl mx-auto">
          <Button variant="ghost" size="icon" aria-label="Go back" className="rounded-xl h-11 w-11 shrink-0" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="text-lg font-bold font-heading">Frequently Asked Questions</h1>
        </div>
      </header>

      <main className="px-4 py-4 lg:py-6 max-w-2xl mx-auto">
        <h2 className="mb-3 text-xl font-black font-heading lg:mb-4 lg:text-2xl">FAQ</h2>

        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            type="search"
            placeholder='Try "CSV columns", "real RPM", or "free plan"…'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="pl-9 h-11 rounded-xl"
            aria-label="Search FAQ"
          />
        </div>
        <div className="flex items-center justify-between mb-3 text-xs text-muted-foreground gap-2 flex-wrap">
          <span>{filtered.length} of {faqs.length} {filtered.length === 1 ? 'answer' : 'answers'}</span>
          <div className="flex items-center gap-3">
            {shareableLink && (
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(shareableLink);
                  if (bestMatchId) trackFaqShareLinkCopied(bestMatchId);
                }}
                className="text-primary font-semibold hover:underline"
                title="Copy a shareable URL that opens this answer"
              >
                Copy share link
              </button>
            )}
            {query && (
              <button onClick={() => setQuery('')} className="text-primary font-semibold hover:underline">
                Clear search
              </button>
            )}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            No FAQ entries match <strong className="text-foreground">"{query}"</strong>. Try a different keyword.
          </div>
        ) : (
          <Accordion
            type="single"
            collapsible
            className="space-y-1.5 lg:space-y-2"
            value={openItem}
            onValueChange={(v) => setOpenItem(v || undefined)}
          >
            {filtered.map((faq, faqIndex) => (
              <AccordionItem
                key={faq.id}
                value={faq.id}
                className={`border rounded-xl px-3 lg:px-4 bg-card shadow-card scroll-mt-20 ${!showAllFaqs && !query.trim() && faqIndex >= 24 ? 'hidden lg:block' : ''}`}
                ref={(el) => { itemRefs.current[faq.id] = el as HTMLDivElement | null; }}
              >
                <AccordionTrigger className="min-h-[44px] py-2.5 lg:py-4 text-sm font-semibold text-left hover:no-underline">
                  {faq.question}
                </AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground leading-relaxed">
                  {faq.answer}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}

        {!showAllFaqs && !query.trim() && filtered.length > 24 && (
          <Button type="button" variant="outline" data-testid="faq-show-all" className="mt-4 min-h-12 w-full rounded-xl font-bold lg:hidden" onClick={() => setShowAllFaqs(true)}>
            Show all {filtered.length} answers
          </Button>
        )}
        <div className="mt-6 lg:mt-8 rounded-2xl border border-primary/20 bg-primary/5 p-4 lg:p-6 text-center space-y-3">
          <h3 className="text-lg font-black font-heading">Want a deeper breakdown?</h3>
          <p className="text-sm text-muted-foreground">
            Visit the HaulTrackerPro resource hub for guides on profit tracking, 1099 expenses, real RPM, contracts, referrals, and recruiter tools — or learn more about why we built it.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <Button size="sm" onClick={() => navigate('/resources')} className="rounded-xl gap-1">
              Explore Resources <ArrowRight className="h-3.5 w-3.5" />
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/about')} className="rounded-xl">
              Learn About HaulTrackerPro
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/auth?mode=signup')} className="rounded-xl">
              Start Tracking Free
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/pricing')} className="rounded-xl">
              View Pricing
            </Button>
          </div>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
