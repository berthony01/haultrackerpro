import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, BookOpen, TrendingUp, Calculator, Gauge, Receipt, FileSignature, Users, Briefcase, Truck, FileText, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import SEOHead from '@/components/SEOHead';
import { buildBreadcrumbSchema } from '@/lib/breadcrumbSchema';
import { supabase } from '@/integrations/supabase/client';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { MARKETING } from '@/lib/marketingTokens';

interface PublishedArticle {
  id: string; slug: string; title: string; excerpt: string | null; topic_cluster: string;
}

export const RESOURCE_GUIDES = [
  { to: '/resources/truck-driver-profit-tracking', title: 'Truck Driver Profit Tracking', desc: 'Gross pay vs. real net profit — what to track on every load.', icon: TrendingUp },
  { to: '/resources/load-profit-calculator', title: 'Load Profit Calculator Guide', desc: 'Estimate if a load is worth taking before you accept it.', icon: Calculator },
  { to: '/resources/real-rpm-trucking', title: 'Real RPM in Trucking', desc: 'Loaded miles, deadhead, and expenses — your true rate per mile.', icon: Gauge },
  { to: '/resources/1099-truck-driver-expenses', title: '1099 Truck Driver Expenses', desc: 'Organize expenses and receipts for cleaner records.', icon: Receipt },
  { to: '/resources/trucking-contract-clarity', title: 'Trucking Contract Clarity', desc: 'Spot risks in carrier and lease contracts before signing.', icon: FileSignature },
  { to: '/resources/driver-referral-tracking', title: 'Driver Referral Tracking', desc: 'Track recruiter referrals and recruiter-stated terms.', icon: Users },
  { to: '/resources/trucking-recruiter-tools', title: 'Trucking Recruiter Tools', desc: 'Quick Post, applicants, Telegram dispatch, and premium visibility.', icon: Briefcase },
  { to: '/calculator', title: 'Load Profit Calculator', desc: 'Run the numbers before you accept the load.', icon: Calculator },
  { to: '/recruiter/guide#proof-scores', title: 'Proof Profiles, PDF & Live QR', desc: 'Private-until-shared proof, dated PDF snapshots, and conditional live QR.', icon: ShieldCheck },
  { to: '/how-to-use-haultrackerpro#company-connections', title: 'Driver Report Card & Reviews', desc: 'Driver-owned ratings, disputes, verified reviews, and no secret blacklist.', icon: FileText },
  { to: '/recruiter/guide#dispatch', title: 'Telegram Dispatch & /status', desc: 'Pinned Active Load card, visible /status reply, Checked time, reminders, and privacy-mode caveat.', icon: Truck },
  { to: '/faq', title: 'Facility Memory FAQ', desc: 'Company-private facility notes and do-not-send-again warnings.', icon: BookOpen },
];

export default function ResourcesHub() {
  const navigate = useNavigate();
  const [dynamicArticles, setDynamicArticles] = useState<PublishedArticle[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Phase 26: public RPC excludes ai_generation_prompt and other internal fields.
      const { data, error } = await (supabase as any).rpc(
        'list_public_resource_articles',
        { _limit: 24 },
      );
      if (!cancelled && !error && data) setDynamicArticles(data as PublishedArticle[]);
    })();
    return () => { cancelled = true; };
  }, []);

  return (
    <div className="min-h-dvh text-white" style={{ background: MARKETING.bg }}>
      <SEOHead
        title="Trucking Resources for Profit, Expenses, Contracts & Recruiting | HaulTrackerPro"
        description="Free trucking guides for owner-operators, 1099 drivers, and recruiters — load profit, real RPM, expenses, contracts and referral tracking."
        path="/resources"
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            headline: 'Trucking Resources for Profit, Expenses, Contracts, Referrals, and Recruiting',
            description: 'Guides that help truck drivers and recruiters understand trucking business workflows.',
            author: { '@type': 'Organization', name: 'HaulTrackerPro' },
          },
          buildBreadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'Resources', path: '/resources' }]),
        ]}
      />

      <MarketingHeader />

      <main className="mx-auto max-w-6xl space-y-6 lg:space-y-12 px-4 py-6 lg:py-16 sm:px-6">
        <section className="text-center space-y-3 lg:space-y-4 py-2 lg:py-4">
          <div className="hidden justify-center lg:flex">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl" style={{ background: 'hsl(25, 95%, 53%, 0.12)' }}><BookOpen className="h-6 w-6" style={{ color: MARKETING.amber }} /></div>
          </div>
          <h1 className="mx-auto max-w-3xl text-3xl lg:text-5xl font-black leading-tight tracking-tight">
            Trucking Resources for Profit, Expenses, Contracts, Referrals, and Recruiting
          </h1>
          <p className="hidden mx-auto max-w-2xl leading-relaxed lg:block" style={{ color: MARKETING.textMuted }}>
            Practical guides to help truck drivers and recruiters understand trucking business workflows — from load profit and real RPM to expenses, contracts and referral tracking.
          </p>
        </section>

        <section className="grid grid-cols-2 items-stretch gap-2 lg:gap-4 lg:grid-cols-4">
          {RESOURCE_GUIDES.map((g) => {
            const Icon = g.icon;
            return (
              <Link
                key={g.to}
                to={g.to}
                className="group flex h-full flex-col rounded-2xl lg:rounded-3xl border p-3 lg:p-5 transition hover:border-orange-500/60" style={{ background: MARKETING.surface, borderColor: MARKETING.border }}
              >
                <div className="mb-2 lg:mb-4 flex h-8 w-8 lg:h-10 lg:w-10 items-center justify-center rounded-xl" style={{ background: 'hsl(25, 95%, 53%, 0.12)' }}><Icon className="h-5 w-5" style={{ color: MARKETING.amber }} /></div>
                <div className="flex-1"><div className="text-sm lg:min-h-12 lg:text-base font-black leading-snug text-white">{g.title}</div><div className="mt-2 hidden text-sm leading-relaxed lg:block" style={{ color: MARKETING.textMuted }}>{g.desc}</div></div><span className="mt-2 lg:mt-4 inline-flex items-center gap-1 text-xs font-black" style={{ color: MARKETING.amberBright }}>Read guide <ArrowRight className="h-3.5 w-3.5" /></span>
              </Link>
            );
          })}
        </section>

        {dynamicArticles.length > 0 && (
          <section className="hidden space-y-3 border-t border-white/10 pt-6 lg:block">
            <h3 className="font-black font-heading text-lg text-center">More trucking articles</h3>
            <p className="mx-auto max-w-2xl text-center text-sm text-white/70">Additional resource articles may be published from the admin article manager. Those articles are database-managed, not stored in the code repository, so their claims must be audited from the live published article records before they are treated as verified guide content.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {dynamicArticles.map((a) => (
                <Link key={a.id} to={`/resources/${a.slug}`} className="flex items-start gap-3 p-4 rounded-xl border border-white/10 bg-white/[0.04] hover:border-orange-500/60 transition-colors">
                  <FileText className="h-5 w-5 text-orange-400 mt-0.5 shrink-0" />
                  <div className="flex-1">
                    <div className="font-semibold text-white text-sm">{a.title}</div>
                    {a.excerpt && <div className="text-xs text-white/70 mt-1 leading-relaxed">{a.excerpt}</div>}
                    <div className="text-[10px] text-white/50 mt-1 uppercase tracking-wider">{a.topic_cluster}</div>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}



        <section className="grid grid-cols-2 items-stretch gap-2 lg:gap-4">
          <div className="flex h-full flex-col rounded-2xl lg:rounded-3xl border border-orange-500/30 bg-orange-500/[0.06] p-3 lg:p-6 text-center">
            <Truck className="h-8 w-8 text-orange-400 mx-auto" />
            <h3 className="font-black font-heading">For Drivers</h3>
            <p className="text-sm text-white/70">Track loads, fuel, expenses, and real RPM in one place.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" className="rounded-xl" onClick={() => navigate('/auth')}>Start Tracking Free</Button>
              <Button size="sm" variant="outline" className="rounded-xl" onClick={() => navigate('/pricing')}>View Pricing</Button>
            </div>
          </div>
          <div className="flex h-full flex-col rounded-2xl lg:rounded-3xl border border-orange-500/30 bg-orange-500/[0.06] p-3 lg:p-6 text-center">
            <Briefcase className="h-8 w-8 text-orange-400 mx-auto" />
            <h3 className="font-black font-heading">For Recruiters</h3>
            <p className="text-sm text-white/70">Recruiter tools after profile completion, applicants, referral tracking, and premium tools. The Verified badge is a separate trust review.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button size="sm" className="rounded-xl" onClick={() => navigate('/recruiters')}>Add Recruiter Workspace</Button>
              <Button size="sm" variant="outline" className="rounded-xl" onClick={() => navigate('/recruiter/features')}>Explore Recruiter Tools</Button>
            </div>
          </div>
        </section>

        <section className="hidden space-y-3 border-t border-white/10 pt-6 lg:block">
          <h3 className="font-black font-heading text-lg text-center">Compare trucking profit tracking options</h3>
          <div className="grid items-stretch gap-4 sm:grid-cols-3">
            {[
              { to: '/haultrackerpro-vs-spreadsheets', title: 'HaulTrackerPro vs Spreadsheets', desc: 'Trucking profit tracker compared to spreadsheets.' },
              { to: '/haultrackerpro-vs-quickbooks', title: 'HaulTrackerPro vs QuickBooks', desc: 'Trucking-specific tracker vs general bookkeeping.' },
              { to: '/best-truck-driver-profit-tracker', title: 'Best Truck Driver Profit Tracker', desc: 'What owner-operators should look for.' },
            ].map((c) => (
              <Link key={c.to} to={c.to} className="block h-full rounded-2xl border border-white/10 bg-white/[0.04] p-5 transition hover:border-orange-500/60">
                <div className="font-semibold text-white text-sm">{c.title}</div>
                <div className="text-xs text-white/70 mt-1">{c.desc}</div>
              </Link>
            ))}
          </div>
        </section>

        <nav aria-label="More about HaulTrackerPro" className="hidden border-t border-white/10 pt-6 text-center space-y-3 lg:block">
          <p className="text-sm text-white/70">More about HaulTrackerPro</p>
          <div className="flex flex-wrap justify-center gap-2">
            <Button size="sm" variant="outline" className="rounded-xl" onClick={() => navigate('/about')}>About</Button>
            <Button size="sm" variant="outline" className="rounded-xl" onClick={() => navigate('/features')}>Features</Button>
            <Button size="sm" variant="outline" className="rounded-xl" onClick={() => navigate('/pricing')}>Pricing</Button>
            <Button size="sm" variant="outline" className="rounded-xl" onClick={() => navigate('/recruiters')}>For Recruiters</Button>
            <Button size="sm" variant="outline" className="rounded-xl" onClick={() => navigate('/faq')}>FAQ</Button>
          </div>
        </nav>
      </main>
      <MarketingFooter />
    </div>
  );
}
