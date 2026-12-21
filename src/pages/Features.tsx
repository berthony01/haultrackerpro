import { ArrowLeft, ArrowRight, Briefcase, Download, ShieldCheck, Truck, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { featureList, downloadFeatureSheet } from '@/lib/featureList';
import SEOHead from '@/components/SEOHead';
import { buildBreadcrumbSchema } from '@/lib/breadcrumbSchema';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const CATEGORY_ANCHORS: Record<string, string> = {
  'Tax Planning': 'tax-planning',
  'Reports & Exports': 'reports-exports',
  'Team & Agency Workflow': 'team-agency',
  'Contract Protection': 'contract-protection',
};
const categoryAnchor = (category: string) =>
  CATEGORY_ANCHORS[category] ?? category.toLowerCase().replace(/[^a-z0-9]+/g, '-');

// Category intros render from this one source on phone and desktop, so the
// collapsed phone categories carry the exact same words as the desktop grid.
const CATEGORY_INTROS: Record<string, { text: string; className: string; color: string }> = {
  'Team & Agency Workflow': {
    text: 'Use HaulTrackerPro as a private operating system for trucking back-office services. Drivers stay in control while assistants and agencies manage only what they are approved to manage. Submitting an agency request never grants account access — a driver must explicitly approve each delegation.',
    className: 'text-sm',
    color: 'hsl(220, 10%, 60%)',
  },
  'Contract Protection': {
    text: 'Review recruiter-sent contracts before you approve an opportunity, sign, or get marked hired. Contract checks are rule-based and informational only and does not replace reading the full agreement or speaking with a qualified attorney.',
    className: 'text-xs',
    color: 'hsl(220, 10%, 50%)',
  },
};

export default function Features() {
  const navigate = useNavigate();
  const location = useLocation();

  // SPA fragment links do not scroll natively after client-side navigation.
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const candidates = document.querySelectorAll(`[data-feature-anchor="${id}"]`);
    const el = [...candidates].find((c) => (c as HTMLElement).offsetParent !== null) ?? candidates[0];
    if (!el) return;
    if (el instanceof HTMLDetailsElement) el.open = true;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [location.hash]);

  return (
    <div className="min-h-dvh" style={{ background: 'hsl(220, 20%, 8%)' }}>
      <SEOHead title="Features — Truck Driver Profit, Expense, RPM & Back-Office Agency Tools | HaulTrackerPro" description="Track loads, fuel, expenses, real RPM, profit, contracts, referrals, and settlement statements. Money Alerts: automatic money warnings from your numbers, no AI. Plus driver assistants and a back-office agency workflow." path="/features" jsonLd={buildBreadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'Features', path: '/features' }])} />
      <MarketingHeader />


      {/* Header */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse 75% 55% at 50% 0%, hsl(25, 95%, 53%, 0.10) 0%, transparent 70%)' }} />
        <div className="relative mx-auto max-w-6xl px-4 pb-6 pt-6 lg:pb-12 sm:px-6 sm:pt-16">
          <button onClick={() => navigate(-1)} className="mb-4 flex min-h-11 items-center gap-1.5 text-xs font-semibold lg:mb-8" style={{ color: 'hsl(220, 12%, 64%)' }}>
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <div className="grid items-end gap-8 lg:grid-cols-[1.35fr_0.65fr]">
            <div>
              <p className="mb-3 text-xs font-black uppercase tracking-[0.18em]" style={{ color: 'hsl(25, 95%, 60%)' }}>One platform. Every seat in trucking.</p>
              <h1 className="max-w-3xl text-4xl font-black leading-[1.02] tracking-tight text-white sm:text-6xl">
                Every tool, organized around <span style={{ color: 'hsl(25, 95%, 53%)' }}>the work.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed sm:text-lg" style={{ color: 'hsl(220, 14%, 72%)' }}>
                Drivers protect their money. Recruiters hire with clear numbers. Dispatch and safety run the board. Assistants and agencies handle paperwork with driver-approved access.
              </p>
              <div className="mt-5 flex flex-col gap-2 lg:mt-7 lg:gap-3 sm:flex-row">
                <Button onClick={() => navigate('/auth?mode=signup')} className="min-h-12 rounded-xl px-6 font-black" style={{ background: 'hsl(25, 95%, 53%)', color: 'hsl(220, 20%, 10%)' }}>Start free <ArrowRight className="ml-2 h-4 w-4" /></Button>
                <Button onClick={() => navigate('/pricing')} variant="outline" className="min-h-12 rounded-xl px-6 font-bold" style={{ borderColor: 'hsl(220, 16%, 24%)', color: 'white', background: 'transparent' }}>See pricing by role</Button>
                <Button onClick={downloadFeatureSheet} variant="ghost" className="min-h-12 rounded-xl px-4 font-bold" style={{ color: 'hsl(220, 14%, 72%)' }}><Download className="mr-2 h-4 w-4" /> Feature sheet</Button>
              </div>
            </div>
            <div className="grid grid-cols-3 overflow-hidden rounded-3xl border" style={{ background: 'hsl(220, 22%, 12%)', borderColor: 'hsl(220, 16%, 18%)' }}>
              {[[String(featureList.reduce((n,c)=>n+c.features.length,0)),'tools listed'],[String(featureList.length),'work areas'],['5','role doors']].map(([n,l],i)=>(
                <div key={l} className="p-4 text-center sm:p-5" style={{ borderLeft: i ? '1px solid hsl(220, 16%, 18%)' : undefined }}>
                  <div className="text-2xl font-black tabular-nums text-white sm:text-3xl">{n}</div>
                  <div className="mt-1 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'hsl(220, 12%, 64%)' }}>{l}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-2 lg:mt-10 lg:gap-3 lg:grid-cols-5">
            {[
              { icon: Truck, title: 'Drivers', text: 'Loads, expenses, settlement protection.', to: '/pricing?audience=driver' },
              { icon: Users, title: 'Recruiters', text: 'Post, applicants, contracts, referrals.', to: '/recruiters' },
              { icon: Truck, title: 'Dispatchers', text: 'Invite-only board and Telegram loads.', to: '/pricing?audience=recruiter' },
              { icon: ShieldCheck, title: 'Safety teams', text: 'Status, alerts, documents, no pay edits.', to: '/pricing?audience=recruiter' },
              { icon: Briefcase, title: 'Assistants & agencies', text: 'Paperwork help with approved access.', to: '/assistants-agencies' },
            ].map((r) => (
              <button key={r.title} onClick={() => navigate(r.to)} className="group flex h-full flex-col rounded-2xl border p-3 text-left transition hover:border-orange-500/60 lg:p-4" style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}>
                <r.icon className="mb-2 h-5 w-5 lg:mb-3" style={{ color: 'hsl(25, 95%, 53%)' }} />
                <span className="text-sm font-black text-white lg:text-base">{r.title}</span>
                <span className="mt-1 flex-1 text-xs leading-relaxed lg:text-sm" style={{ color: 'hsl(220, 14%, 68%)' }}>{r.text}</span>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-black" style={{ color: 'hsl(25, 95%, 60%)' }}>Open door <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" /></span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Phone: collapsed categories, tap to open. Nothing expanded by default. */}
      <section className="mx-auto max-w-6xl space-y-2 px-4 pb-8 lg:hidden" data-testid="features-mobile-categories">
        {featureList.map((cat) => (
          <details key={cat.category} data-feature-anchor={categoryAnchor(cat.category)} className="scroll-mt-24 rounded-2xl border" style={{ background: 'hsl(220, 20%, 9%)', borderColor: 'hsl(220, 16%, 15%)' }}>
            <summary className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 px-4 py-3">
              <h2 className="text-sm font-black text-white">{cat.category}</h2>
              <span className="shrink-0 text-xs font-bold" style={{ color: 'hsl(220, 12%, 58%)' }}>{cat.features.length} tools</span>
            </summary>
            {CATEGORY_INTROS[cat.category] && (
              <p className={`${CATEGORY_INTROS[cat.category].className} px-4 pb-3 leading-relaxed`} style={{ color: CATEGORY_INTROS[cat.category].color }}>
                {CATEGORY_INTROS[cat.category].text}
              </p>
            )}
            <ul className="space-y-3 px-4 pb-4">
              {cat.features.map((f) => (
                <li key={f.title}>
                  <h3 className="inline text-sm font-bold text-white">{f.title}</h3> <span className="text-[10px] font-black uppercase tracking-wider" style={{ color: f.pro ? 'hsl(25, 95%, 60%)' : 'hsl(152, 60%, 55%)' }}>{f.pro ? 'Driver Pro' : 'See plan'}</span>
                  <p className="mt-0.5 text-sm leading-relaxed" style={{ color: 'hsl(220, 14%, 68%)' }}>{f.description}</p>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </section>

      {/* Feature Categories */}
      <section className="mx-auto hidden max-w-6xl space-y-6 px-4 pb-16 sm:px-6 lg:block">
        {featureList.map((cat) => (
          <div key={cat.category} id={categoryAnchor(cat.category)} data-feature-anchor={categoryAnchor(cat.category)} className="scroll-mt-24 rounded-3xl border p-4 sm:p-7" style={{ background: 'hsl(220, 20%, 9%)', borderColor: 'hsl(220, 16%, 15%)' }}>
            <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
              <h2 className="text-xl font-black tracking-tight text-white sm:text-2xl">{cat.category}</h2>
              <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'hsl(220, 12%, 58%)' }}>{cat.features.length} tools</span>
            </div>
            {CATEGORY_INTROS[cat.category] && (
              <p className={`${CATEGORY_INTROS[cat.category].className} mb-5 max-w-3xl`} style={{ color: CATEGORY_INTROS[cat.category].color }}>
                {CATEGORY_INTROS[cat.category].text}
              </p>
            )}
            <div className="grid items-stretch gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {cat.features.map((f) => (
                <div key={f.title} className="flex h-full flex-col rounded-2xl border p-5" style={{ background: 'hsl(220, 22%, 12%)', borderColor: 'hsl(220, 16%, 17%)' }}>
                  <div className="mb-4 flex items-start justify-between gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: 'hsl(25, 95%, 53%, 0.12)' }}>
                      <f.icon className="h-5 w-5" style={{ color: 'hsl(25, 95%, 53%)' }} />
                    </div>
                    <span className="rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider" style={{ background: f.pro ? 'hsl(25, 95%, 53%, 0.15)' : 'hsl(152, 60%, 42%, 0.14)', color: f.pro ? 'hsl(25, 95%, 60%)' : 'hsl(152, 60%, 55%)' }}>{f.pro ? 'Driver Pro' : 'See plan'}</span>
                  </div>
                  <h3 className="mb-2 sm:min-h-10 text-[15px] font-black leading-snug text-white">{f.title}</h3>
                  <p className="text-sm leading-relaxed" style={{ color: 'hsl(220, 14%, 68%)' }}>{f.description}</p>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* Opportunities / Recruiter ecosystem */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-8 lg:pb-16">
        <div className="rounded-3xl border p-5 lg:p-6 sm:p-8" style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight mb-2" style={{ color: 'hsl(0, 0%, 100%)' }}>
            Opportunities Built Around Real Numbers
          </h2>
          <p className="text-sm mb-6 max-w-2xl" style={{ color: 'hsl(220, 10%, 55%)' }}>
            HaulTrackerPro connects drivers and recruiters through a structured, profit-first opportunity ecosystem. Standard posting opens when a recruiter profile is complete; the Verified Recruiter badge is a separate, optional trust review.
          </p>
          <div className="grid sm:grid-cols-2 gap-3 mb-6">
            {[
              'Opportunity Preferences for accurate matching',
              'Profit Intelligence applied to every opportunity',
              'Deterministic match scores (no black-box AI claims)',
              'Recruiter posting after profile completion; Verified badge review is separate',
              'Applications & request-info dashboard',
              'Estimates only — no guaranteed jobs or income',
            ].map((t) => (
              <div key={t} className="text-sm flex items-start gap-2" style={{ color: 'hsl(220, 10%, 75%)' }}>
                <span className="mt-1 h-1.5 w-1.5 rounded-full shrink-0" style={{ background: 'hsl(25, 95%, 53%)' }} />
                {t}
              </div>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <Button onClick={() => navigate('/recruiters')} className="min-h-12 rounded-xl font-bold gap-2" style={{ background: 'hsl(25, 95%, 53%)', color: 'hsl(220, 20%, 10%)' }}>
              Explore Recruiter Access
            </Button>
            <Button onClick={() => navigate('/pricing')} variant="outline" className="min-h-12 rounded-xl font-bold" style={{ borderColor: 'hsl(220, 16%, 22%)', color: 'hsl(220, 10%, 70%)', background: 'transparent' }}>
              View Pricing
            </Button>
          </div>
        </div>
      </section>

      {/* Resource Hub CTA */}
      <section className="mx-auto max-w-6xl px-4 pb-8 sm:px-6 lg:pb-16">
        <div className="rounded-3xl border p-5 sm:p-8" style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight mb-2" style={{ color: 'hsl(0, 0%, 100%)' }}>
            Want a deeper breakdown?
          </h2>
          <p className="text-sm mb-4 max-w-2xl" style={{ color: 'hsl(220, 10%, 55%)' }}>
            Explore trucking resources on profit tracking, real RPM, load profit calculators, 1099 expenses, contract clarity, referrals, and recruiter tools.
          </p>
          <div className="flex flex-col sm:flex-row gap-3">
            <Button onClick={() => navigate('/resources')} className="min-h-12 rounded-xl font-bold gap-2" style={{ background: 'hsl(25, 95%, 53%)', color: 'hsl(220, 20%, 10%)' }}>
              Explore trucking resources <ArrowRight className="h-4 w-4" />
            </Button>
            <Button onClick={() => navigate('/resources/truck-driver-profit-tracking')} variant="outline" className="min-h-12 rounded-xl font-bold" style={{ borderColor: 'hsl(220, 16%, 22%)', color: 'hsl(220, 10%, 70%)', background: 'transparent' }}>
              Profit Tracking Guide
            </Button>
            <Button onClick={() => navigate('/best-truck-driver-profit-tracker')} variant="outline" className="min-h-12 rounded-xl font-bold" style={{ borderColor: 'hsl(220, 16%, 22%)', color: 'hsl(220, 10%, 70%)', background: 'transparent' }}>
              Best Truck Driver Profit Tracker
            </Button>
          </div>
        </div>
      </section>

      <MarketingFooter />
    </div>
  );
}
