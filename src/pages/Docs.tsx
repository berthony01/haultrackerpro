import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Search, BookOpen, AlertTriangle, ExternalLink } from 'lucide-react';
import SEOHead from '@/components/SEOHead';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MobileCollapse } from '@/components/marketing/PublicCollapse';
import {
  DOCS_CATEGORY_LABELS,
  getDocsByCategory,
  isDocsEntryLinkable,
  searchDocs,
  type DocsCategory,
  type DocsEntry,
} from '@/lib/docs/docsRegistry';

const DocsEntryCard = ({ entry }: { entry: DocsEntry }) => {
  const linkable = isDocsEntryLinkable(entry);
  const badgeLabel = entry.route === '/terms' || entry.route === '/privacy'
    ? 'Legal'
    : entry.route === '/pricing'
      ? 'Pricing'
      : entry.route === '/agency' || entry.route === '/dispatch' || entry.route === '/find-work'
        ? 'Workspace'
        : 'Guide';
  const openLabel = badgeLabel === 'Guide' ? 'Open guide' : `Open ${badgeLabel.toLowerCase()}`;
  const inner = (
    <Card
      className={
        'h-full transition-shadow ' +
        (linkable ? 'hover:shadow-lg border-primary/20' : 'opacity-80 border-dashed')
      }
    >
      <CardHeader className="p-2.5 pb-2.5 lg:p-6 lg:pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-sm leading-snug lg:text-base">{entry.title}</CardTitle>
          {linkable ? (
            <Badge variant="secondary" className="shrink-0">{badgeLabel}</Badge>
          ) : (
            <Badge variant="outline" className="shrink-0">Coming soon</Badge>
          )}
        </div>
        <CardDescription className="text-xs leading-relaxed lg:text-sm">
          {entry.description}
        </CardDescription>
      </CardHeader>
      {linkable && (
        <CardContent className="p-2.5 pt-0 lg:p-6 lg:pt-0">
          <span className="inline-flex items-center text-sm font-medium text-primary">
            {openLabel} <ExternalLink className="ml-1 h-3.5 w-3.5" aria-hidden="true" />
          </span>
        </CardContent>
      )}
    </Card>
  );

  if (linkable && entry.route) {
    return (
      <Link to={entry.route} aria-label={`Open ${entry.title}`} className="block h-full">
        {inner}
      </Link>
    );
  }

  return (
    <div
      role="group"
      aria-label={`${entry.title} — coming soon`}
      aria-disabled="true"
      className="block h-full cursor-not-allowed"
    >
      {inner}
    </div>
  );
};

const Docs = () => {
  const [query, setQuery] = useState('');
  const results = useMemo(() => searchDocs(query), [query]);
  const grouped = useMemo(() => getDocsByCategory(), []);
  const isSearching = query.trim().length > 0;

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SEOHead
        title="Documentation & Help Center | HaulTrackerPro"
        description="Guides for drivers, recruiters, dispatchers, safety and view-only staff, assistants, agencies, and creators using HaulTrackerPro."
        path="/docs"
      />

      <header className="border-b border-border/60 bg-card/40">
        <div className="mx-auto max-w-6xl px-4 py-1 lg:py-4 flex items-center justify-between">
          <Link to="/" className="inline-flex min-h-[44px] items-center gap-2 text-sm text-muted-foreground hover:text-primary">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to home
          </Link>
          <Link to="/legal" className="inline-flex min-h-[44px] items-center text-sm text-muted-foreground hover:text-primary">
            Legal Center →
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-4 lg:py-14">
        <section className="mb-3 lg:mb-10">
          <div className="flex items-center gap-3 mb-1 lg:mb-3">
            <BookOpen className="h-6 w-6 text-primary" aria-hidden="true" />
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight">
              Documentation & Help Center
            </h1>
          </div>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground sm:text-lg">
            Guides are organized by workspace and audience — <strong>drivers</strong>,{' '}
            <strong>recruiters</strong>, <strong>dispatchers</strong>, <strong>safety</strong>,{' '}
            <strong>view-only staff</strong>, <strong>driver assistants</strong>,{' '}
            <strong>agencies</strong>, and <strong>creators</strong> — plus billing, account,
            smart tools and OCR, <strong>settlement statements and reconciliation</strong>,
            and opportunity topics. Live entries open the matching guide, workspace, pricing,
            or legal page. Items marked <em>Coming soon</em> are not clickable yet.
          </p>
        </section>

        <section className="mb-4 lg:mb-8">
          <label htmlFor="docs-search" className="sr-only">
            Search documentation
          </label>
          <div className="relative max-w-2xl">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <Input
              id="docs-search"
              type="search"
              placeholder="Search guide titles and topics…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9 h-11"
              autoComplete="off"
            />
          </div>
        </section>

        {isSearching ? (
          <section aria-label="Search results">
            <h2 className="text-lg font-semibold mb-4">
              {results.length} result{results.length === 1 ? '' : 's'} for “{query.trim()}”
            </h2>
            {results.length === 0 ? (
              <Card className="border-dashed">
                <CardContent className="py-10 text-center text-muted-foreground">
                  <p className="text-base">
                    No guides matched that search yet.
                  </p>
                  <p className="text-sm mt-2">
                    Try a different keyword, or{' '}
                    <button
                      type="button"
                      className="text-primary underline"
                      onClick={() => setQuery('')}
                    >
                      clear the search
                    </button>
                    .
                  </p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-1.5 lg:grid-cols-3 lg:gap-4">
                {results.map((entry) => (
                  <DocsEntryCard key={entry.id} entry={entry} />
                ))}
              </div>
            )}
          </section>
        ) : (
          (Object.keys(grouped) as DocsCategory[]).map((cat) => {
            const entries = grouped[cat];
            if (entries.length === 0) return null;
            return (
              <section key={cat} className="mb-4 lg:mb-10" aria-labelledby={`docs-cat-${cat}`}>
                <h2
                  id={`docs-cat-${cat}`}
                  className="text-base lg:text-xl font-semibold mb-1.5 lg:mb-4 text-primary"
                >
                  {DOCS_CATEGORY_LABELS[cat]}
                </h2>
                <MobileCollapse label={`${DOCS_CATEGORY_LABELS[cat]} guides`} testid={`docs-${cat}-toggle`} tone="light">
                <div className="grid grid-cols-1 gap-1.5 pt-2 lg:grid-cols-3 lg:gap-4 lg:pt-0">
                  {entries.map((entry) => (
                    <DocsEntryCard key={entry.id} entry={entry} />
                  ))}
                </div>
                </MobileCollapse>
              </section>
            );
          })
        )}

        <section
          aria-labelledby="docs-limitations"
          className="mt-5 lg:mt-14 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 lg:p-6"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-500 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="docs-limitations" className="text-base lg:text-lg font-semibold mb-1.5 lg:mb-2">
                Important limitations
              </h2>
              <p className="text-[13px] lg:text-sm text-muted-foreground leading-snug lg:leading-relaxed mb-2 lg:mb-3">
                HaulTrackerPro is a productivity and record-keeping tool. Calculations,
                Smart-tool and OCR output, extracted opportunities, contract check results,
                private saved parking spots and tax estimates are provided for convenience only; parking spots are not a public list or live availability, and estimates
                must be independently reviewed by you before you rely on them for
                financial, legal, safety or tax decisions.
              </p>
              <p className="text-[13px] lg:text-sm text-muted-foreground leading-snug lg:leading-relaxed mb-2 lg:mb-3">
                Settlement statements and reconciliation are documented product functionality,
                but HaulTrackerPro does not process payroll or settlement payments. The
                settlement tools are recordkeeping and reconciliation only — HaulTrackerPro
                does not pay, hold, transfer, verify or guarantee any settlement amount.
              </p>
              <p className="text-[13px] lg:text-sm text-muted-foreground leading-snug lg:leading-relaxed">
                For the terms governing use of the product, see the{' '}
                <Link to="/terms" className="inline-flex min-h-[44px] items-center text-primary underline">Terms of Service</Link>{' '}
                and the{' '}
                <Link to="/privacy" className="inline-flex min-h-[44px] items-center text-primary underline">Privacy Policy</Link>.
                Additional policies are being prepared — see the{' '}
                <Link to="/legal" className="inline-flex min-h-[44px] items-center text-primary underline">Legal Center</Link>.
              </p>
            </div>
          </div>
        </section>

        <div className="mt-4 lg:mt-10 flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link to="/">Back to home</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/legal">Legal Center</Link>
          </Button>
        </div>
      </main>
    </div>
  );
};

export default Docs;
