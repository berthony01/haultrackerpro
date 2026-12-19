import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import SEOHead from '@/components/SEOHead';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { MARKETING } from '@/lib/marketingTokens';

export interface ResourceCTA {
  label: string;
  to: string;
  variant?: 'default' | 'outline';
}

export interface ResourceSection {
  heading: string;
  body?: string;
  bullets?: string[];
}

export interface ResourceArticleProps {
  path: string;
  seoTitle: string;
  seoDescription: string;
  pageTitle: string;
  intro: string;
  sections: ResourceSection[];
  disclaimer?: string;
  ctas: ResourceCTA[];
  related?: { to: string; title: string }[];
  ctaTitle?: string;
  ctaDescription?: string;
}

export default function ResourceArticle({
  path,
  seoTitle,
  seoDescription,
  pageTitle,
  intro,
  sections,
  disclaimer,
  ctas,
  related,
  ctaTitle,
  ctaDescription,
}: ResourceArticleProps) {
  const navigate = useNavigate();

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: pageTitle,
      description: seoDescription,
      author: { '@type': 'Organization', name: 'HaulTrackerPro' },
      publisher: { '@type': 'Organization', name: 'HaulTrackerPro' },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://haultrackerpro.com/' },
        { '@type': 'ListItem', position: 2, name: 'Resources', item: 'https://haultrackerpro.com/resources/' },
        { '@type': 'ListItem', position: 3, name: pageTitle, item: `https://haultrackerpro.com${path}` },
      ],
    },
  ];

  return (
    <div className="min-h-dvh text-white" style={{ background: MARKETING.bg }}>
      <SEOHead title={seoTitle} description={seoDescription} path={path} jsonLd={jsonLd} />

      <MarketingHeader />

      <main className="mx-auto max-w-3xl space-y-10 px-4 py-12 sm:px-6">
        <nav className="text-xs text-white/70" aria-label="Breadcrumb">
          <Link to="/" className="hover:text-orange-400">Home</Link>
          <span className="mx-1">/</span>
          <Link to="/resources" className="hover:text-orange-400">Resources</Link>
          <span className="mx-1">/</span>
          <span className="text-white">{pageTitle}</span>
        </nav>

        <section className="space-y-3">
          <h2 className="text-3xl font-black font-heading">{pageTitle}</h2>
          <p className="text-white/70 leading-relaxed">{intro}</p>
        </section>

        {sections.map((s) => (
          <section key={s.heading} className="space-y-3">
            <h3 className="text-xl font-bold font-heading">{s.heading}</h3>
            {s.body && <p className="text-white/70 leading-relaxed">{s.body}</p>}
            {s.bullets && (
              <ul className="space-y-2">
                {s.bullets.map((b) => (
                  <li key={b} className="flex items-start gap-2 text-sm text-white/70">
                    <CheckCircle2 className="h-4 w-4 text-orange-400 mt-0.5 shrink-0" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}

        {disclaimer && (
          <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-5 text-xs leading-relaxed text-white/70">
            {disclaimer}
          </section>
        )}

        <section className="space-y-4 rounded-3xl border border-orange-500/30 bg-orange-500/[0.06] p-6 text-center sm:p-8">
          <h3 className="text-xl font-black font-heading">{ctaTitle ?? 'Get clearer numbers on every load'}</h3>
          {ctaDescription && (
            <p className="text-sm text-white/70 max-w-xl mx-auto">{ctaDescription}</p>
          )}
          <div className="flex flex-wrap justify-center gap-3">
            {ctas.map((c) => (
              <Button
                key={c.label}
                size="lg"
                variant={c.variant ?? 'default'}
                className="rounded-xl gap-2"
                onClick={() => navigate(c.to)}
              >
                {c.label} <ArrowRight className="h-4 w-4" />
              </Button>
            ))}
          </div>
        </section>

        {related && related.length > 0 && (
          <section className="space-y-3">
            <h3 className="text-lg font-bold font-heading">Related guides</h3>
            <div className="grid gap-2 sm:grid-cols-2">
              {related.map((r) => (
                <Link
                  key={r.to}
                  to={r.to}
                  className="flex h-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.04] p-4 transition hover:border-orange-500/60"
                >
                  <span className="text-sm font-semibold">{r.title}</span>
                  <ArrowRight className="h-4 w-4 text-white/70" />
                </Link>
              ))}
            </div>
            <div className="text-xs text-white/70 pt-2">
              See also: <Link to="/" className="text-orange-400 hover:underline">Home</Link> ·{' '}
              <Link to="/pricing" className="text-orange-400 hover:underline">Pricing</Link> ·{' '}
              <Link to="/faq" className="text-orange-400 hover:underline">FAQ</Link> ·{' '}
              <Link to="/recruiters" className="text-orange-400 hover:underline">For Recruiters</Link>
            </div>
          </section>
        )}
      </main>
      <MarketingFooter />
    </div>
  );
}
