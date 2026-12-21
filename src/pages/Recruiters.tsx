import { ArrowRight, Truck, Users, ShieldCheck, ClipboardList, Search, Handshake, BarChart3, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import SEOHead from '@/components/SEOHead';
import { buildBreadcrumbSchema } from '@/lib/breadcrumbSchema';
import { useAuth } from '@/hooks/useAuth';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { MobileCollapse } from '@/components/marketing/PublicCollapse';


export default function Recruiters() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const goRecruiterAccess = () => {
    if (user) navigate('/recruiter');
    else navigate('/auth?intent=recruiter');
  };

  const ctaLabel = user ? 'Open Recruiter Workspace' : 'Add Recruiter Workspace';

  const why = [
    { icon: Search, title: 'Reach financially serious drivers', desc: 'HaulTrackerPro drivers track real profit, RPM, and deductions — they evaluate opportunities by the numbers.' },
    { icon: ClipboardList, title: 'Post structured opportunities', desc: 'Required fields for pay, lanes, equipment, and deductions create clear, comparable listings.' },
    { icon: Handshake, title: 'Manage driver requests', desc: 'A built-in applications dashboard lets you review interest and respond from one place.' },
    { icon: Users, title: 'Company Dispatch and Telegram Mini App', desc: 'An authorized company can connect drivers with consent, assign real loads, and manage Dispatch through the website or the signed Telegram Mini App. Recruiter job listings and Dispatch assignments remain separate.' },
    { icon: ShieldCheck, title: 'Build trust through transparency', desc: 'Complete, active recruiter workspaces post standard opportunities. Verified Recruiter badge review is a separate trust-display process, and platform moderation still applies to opportunities.' },
    { icon: Users, title: 'Driver-to-driver referral tracking', desc: 'Drivers can refer other drivers to your opportunities. Track referral progress and set your external referral terms — HaulTrackerPro tracks referral progress only, bonuses are paid externally by you.' },
  ];

  const steps = [
    'Add the recruiter workspace',
    'Complete required recruiter details and accept posting terms',
    'Publish 1 standard opportunity free, with unlimited drafts',
    'Request separate Verified Recruiter badge review if desired',
    'Manage driver requests',
    'Upgrade for premium tools when needed',
  ];

  const plans = [
    { name: 'Recruiter Standard', price: 'Free', tagline: '1 active opportunity, unlimited drafts' },
    { name: 'Starter', price: '$19', tagline: 'Up to 5 active opportunities plus enhanced applicant tracking' },
    { name: 'Growth', price: '$49', tagline: 'Up to 15 active opportunities, reports, and contract-management + rule-based risk checks', highlight: true },
    { name: 'Fleet', price: '$149', tagline: 'Up to 25 active opportunities for existing or included Fleet access. New standalone Fleet checkout unavailable.' },
  ];


  const driverSees = [
    'Estimated gross & net pay',
    'Effective RPM',
    'Deadhead disclosure',
    'Deductions breakdown',
    'Profit Intelligence context',
    'Deterministic match score',
  ];

  return (
    <div className="min-h-dvh" style={{ background: 'hsl(220, 20%, 8%)' }}>
      <SEOHead
        title="For Recruiters — Truck Driver Recruiter Platform | HaulTrackerPro"
        description="Trucking recruiter platform: complete, active recruiter workspaces can post 1 active standard driver opportunity free with unlimited drafts, without badge approval. Verified Recruiter badge review is separate. Paid plans add premium visibility, recruiter reports, and contract-management with rule-based risk checks."
        path="/recruiters"
        jsonLd={buildBreadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'For Recruiters', path: '/recruiters' }])}
      />


      <MarketingHeader />


      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none" style={{
          background: 'radial-gradient(ellipse 80% 60% at 50% 0%, hsl(25, 95%, 53%, 0.08) 0%, transparent 70%)'
        }} />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-8 lg:pt-24 pb-6 lg:pb-10 text-center relative">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold mb-3 lg:mb-6" style={{ background: 'hsl(25, 95%, 53%, 0.12)', color: 'hsl(25, 95%, 60%)' }}>
            <Users className="h-3.5 w-3.5" /> For Recruiters &amp; Carriers
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight" style={{ color: 'hsl(0, 0%, 100%)' }}>
            Recruit Drivers Through a{' '}
            <span style={{ color: 'hsl(25, 95%, 53%)' }}>Profit-First Trucking Platform</span>
          </h1>
          <p className="mt-3 lg:mt-5 text-sm lg:text-lg max-w-2xl mx-auto" style={{ color: 'hsl(220, 10%, 60%)' }}>
            Post structured opportunities and manage driver requests. Authorized companies can also connect drivers with consent and manage real loads through Dispatch and the Telegram Mini App.
          </p>
          <div className="mt-5 lg:mt-8 flex flex-col sm:flex-row items-center justify-center gap-2 lg:gap-3">
            <Button onClick={goRecruiterAccess} size="lg" className="text-base font-bold rounded-xl min-h-12 w-full px-8 sm:w-auto gap-2" style={{ background: 'hsl(25, 95%, 53%)', color: 'hsl(220, 20%, 10%)', boxShadow: '0 4px 20px -4px hsl(25, 95%, 53%, 0.5)' }}>
              {ctaLabel} <ArrowRight className="h-5 w-5" />
            </Button>
            <Button onClick={() => navigate('/pricing#for-recruiters')} variant="outline" size="lg" className="text-base font-semibold rounded-xl min-h-12 w-full px-8 sm:w-auto" style={{ borderColor: 'hsl(220, 16%, 22%)', color: 'hsl(220, 10%, 70%)', background: 'transparent' }}>
              View Recruiter Plans
            </Button>
          </div>
          <p data-testid="recruiter-price-first" className="mx-auto mt-4 max-w-xl rounded-xl border px-4 py-3 text-sm font-bold text-white" style={{ borderColor: 'hsl(25, 95%, 53%, 0.45)', background: 'hsl(25, 95%, 53%, 0.10)' }}>
            First active opportunity free. Starter $19/month for up to 5 active opportunities.
          </p>
          <p className="mx-auto mt-4 max-w-xl text-[11px] leading-relaxed lg:mt-6" style={{ color: 'hsl(220, 10%, 62%)' }}>
            Profile completion and posting terms are required to unlock standard posting. Verified Recruiter badge review is separate. Pay and match details shown to drivers are estimates based on recruiter-provided data — no job or income is guaranteed.
          </p>
        </div>
      </section>


      <section className="mx-auto grid max-w-5xl grid-cols-2 gap-2 px-4 pb-6 lg:gap-3 lg:pb-12 sm:px-6 lg:grid-cols-4">
        {[['Free to start','1 active opportunity'],['Unlimited drafts','Prepare before you publish'],['No badge gate','Verified badge is separate'],['Dispatch included later','Paid workspace, invite-only staff']].map(([t,d])=>(
          <div key={t} className="flex h-full flex-col rounded-2xl border p-3 lg:p-4 text-left" style={{ background:'hsl(220, 22%, 12%)', borderColor:'hsl(220, 16%, 17%)' }}>
            <div className="font-black text-white">{t}</div><div className="mt-1 text-sm" style={{color:'hsl(220, 14%, 68%)'}}>{d}</div>
          </div>))}
      </section>
      <section className="px-4 sm:px-6 py-4 lg:py-6 text-center" style={{ background: 'hsl(220, 20%, 6%)' }}>
        <p className="text-sm max-w-2xl mx-auto mb-2" style={{ color: 'hsl(220, 10%, 70%)' }}>
          Starting an independent trucking recruiting business? You do not need trucks or a DOT/MC number to post standard opportunities as an Independent Recruiter.
        </p>
        <button type="button" onClick={() => navigate('/recruiter/guide')} className="inline-flex min-h-[44px] items-center underline text-sm font-bold" style={{ color: 'hsl(25, 95%, 60%)' }}>
          Read the Recruiter Business Starter Guide
        </button>
      </section>

      {/* Why */}
      <section className="py-6 lg:py-20" style={{ background: 'hsl(220, 20%, 6%)' }}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-center mb-5 lg:mb-10" style={{ color: 'hsl(0, 0%, 100%)' }}>
            Why Recruiters Use HaulTrackerPro
          </h2>
          <MobileCollapse label="why recruiters use HaulTrackerPro" testid="recruiters-why-toggle">
          <div className="grid grid-cols-2 items-stretch gap-2 pt-3 lg:gap-5 lg:pt-0">
            {why.map((w) => (
              <div key={w.title} className="flex h-full flex-col rounded-2xl border p-3 lg:p-5" style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}>
                <div className="hidden h-10 w-10 lg:flex rounded-lg items-center justify-center mb-3" style={{ background: 'hsl(25, 95%, 53%, 0.12)' }}>
                  <w.icon className="h-5 w-5" style={{ color: 'hsl(25, 95%, 53%)' }} />
                </div>
                <h3 className="mb-2 text-sm lg:min-h-12 lg:text-base font-black leading-snug text-white">{w.title}</h3>
                <p className="text-xs leading-relaxed lg:text-sm" style={{ color: 'hsl(220, 10%, 55%)' }}>{w.desc}</p>
              </div>
            ))}
          </div>
          </MobileCollapse>
        </div>
      </section>

      {/* How it works */}
      <section className="py-6 lg:py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-center mb-5 lg:mb-10" style={{ color: 'hsl(0, 0%, 100%)' }}>
            How It Works
          </h2>
          <ol className="grid grid-cols-2 items-stretch gap-2 lg:gap-3">
            {steps.map((s, i) => (
              <li key={s} className="flex h-full items-start gap-2 lg:gap-3 rounded-2xl border p-3 lg:p-4" style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}>
                <span className="h-7 w-7 shrink-0 rounded-full flex items-center justify-center text-xs font-bold" style={{ background: 'hsl(25, 95%, 53%, 0.15)', color: 'hsl(25, 95%, 60%)' }}>{i + 1}</span>
                <span className="text-sm font-medium" style={{ color: 'hsl(220, 10%, 75%)' }}>{s}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Plans preview */}
      <section className="py-6 lg:py-20" style={{ background: 'hsl(220, 20%, 6%)' }}>
        <div className="max-w-5xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-center mb-2" style={{ color: 'hsl(0, 0%, 100%)' }}>
            Recruiter Plans
          </h2>
          <p className="mx-auto mb-5 max-w-2xl text-center text-xs leading-relaxed lg:mb-10 lg:text-sm" style={{ color: 'hsl(220, 10%, 55%)' }}>
            Complete, active recruiter workspaces can keep 1 standard opportunity active for free, with unlimited drafts. Paid plans increase active limits: Starter 5, Growth 15; Fleet 25 for existing or included access only. New standalone Fleet checkout is unavailable.
          </p>
          <div className="grid grid-cols-2 items-stretch gap-2 lg:gap-5 lg:grid-cols-4">

            {plans.map((p) => (
              <div key={p.name} className="relative flex h-full flex-col rounded-2xl border p-3 lg:p-6" style={{
                background: 'hsl(220, 20%, 10%)',
                borderColor: p.highlight ? 'hsl(25, 95%, 53%)' : 'hsl(220, 16%, 16%)',
                boxShadow: p.highlight ? '0 0 30px -8px hsl(25, 95%, 53%, 0.2), 0 0 0 1px hsl(25, 95%, 53%, 0.15)' : undefined,
              }}>
                {p.highlight && (
                  <div className="absolute -top-3 right-6 px-3 py-1 rounded-full text-[10px] font-bold" style={{ background: 'hsl(25, 95%, 53%)', color: 'hsl(220, 20%, 10%)' }}>
                    RECOMMENDED
                  </div>
                )}
                <h3 className="text-base font-bold mb-1" style={{ color: 'hsl(0, 0%, 100%)' }}>{p.name}</h3>
                <p className="mb-3 lg:mb-5 lg:min-h-16 text-xs lg:text-sm leading-relaxed" style={{ color: 'hsl(220, 14%, 68%)' }}>{p.tagline}</p>
                <div className="mt-auto">
                  <span className="text-3xl font-black" style={{ color: 'hsl(0, 0%, 100%)' }}>{p.price}</span>
                  {p.price !== 'Free' && (
                    <span className="text-xs ml-1" style={{ color: 'hsl(220, 10%, 55%)' }}>/month</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 lg:mt-8 flex justify-center">
            <Button onClick={() => navigate('/pricing#for-recruiters')} variant="outline" className="rounded-xl font-bold gap-2" style={{ borderColor: 'hsl(25, 95%, 53%)', color: 'hsl(25, 95%, 60%)', background: 'transparent' }}>
              See Full Pricing <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </section>

      {/* What drivers see */}
      <section className="py-6 lg:py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-center gap-2 mb-3">
            <BarChart3 className="h-5 w-5" style={{ color: 'hsl(25, 95%, 53%)' }} />
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-center" style={{ color: 'hsl(0, 0%, 100%)' }}>
              What Drivers See
            </h2>
          </div>
          <p className="mx-auto mb-5 max-w-xl text-center text-xs leading-relaxed lg:mb-8 lg:text-sm" style={{ color: 'hsl(220, 10%, 55%)' }}>
            Each opportunity is rendered with the same profit-first context drivers use to evaluate any load.
          </p>
          <div className="mx-auto grid max-w-2xl grid-cols-2 items-stretch gap-2 lg:gap-3">
            {driverSees.map((d) => (
              <div key={d} className="flex h-full items-center gap-2 rounded-xl border p-3 lg:p-4" style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}>
                <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'hsl(152, 60%, 42%)' }} />
                <span className="text-sm" style={{ color: 'hsl(220, 10%, 75%)' }}>{d}</span>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-center mt-6 max-w-xl mx-auto" style={{ color: 'hsl(220, 10%, 62%)' }}>
            Pay and match details are estimates based on recruiter-provided data. No job or income is guaranteed.
          </p>
        </div>
      </section>

      {/* Trust & Eligibility */}
      <section className="py-6 lg:py-20" style={{ background: 'hsl(220, 20%, 6%)' }}>
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="p-4 lg:p-8 rounded-2xl border" style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}>
            <div className="flex items-center gap-2 mb-4">
              <ShieldCheck className="h-5 w-5" style={{ color: 'hsl(25, 95%, 53%)' }} />
              <h2 className="text-xl sm:text-2xl font-black tracking-tight" style={{ color: 'hsl(0, 0%, 100%)' }}>Trust &amp; Eligibility</h2>
            </div>
            <ul className="space-y-2.5 text-sm" style={{ color: 'hsl(220, 10%, 70%)' }}>
              {[
                'Complete, active recruiter profiles can use standard posting — no admin approval or paid plan required',
                'Verified Recruiter badge review controls the Verified Recruiter badge only, not the right to post',
                'Opportunity moderation and review remain available to the platform',
                'Misleading or non-compliant posts may be removed',
                'Drivers remain protected — their data is never sold',
              ].map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" style={{ color: 'hsl(152, 60%, 42%)' }} />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-8 lg:py-24">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 text-center">
          <h2 className="text-2xl sm:text-4xl font-black tracking-tight mb-5" style={{ color: 'hsl(0, 0%, 100%)' }}>
            Ready to recruit through a profit-first platform?
          </h2>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button onClick={goRecruiterAccess} size="lg" className="text-base font-bold rounded-xl min-h-12 w-full px-8 sm:w-auto gap-2" style={{ background: 'hsl(25, 95%, 53%)', color: 'hsl(220, 20%, 10%)' }}>
              {ctaLabel} <ArrowRight className="h-5 w-5" />
            </Button>
            <Button onClick={() => navigate('/pricing#for-recruiters')} variant="outline" size="lg" className="text-base font-semibold rounded-xl min-h-12 w-full px-8 sm:w-auto" style={{ borderColor: 'hsl(220, 16%, 22%)', color: 'hsl(220, 10%, 70%)', background: 'transparent' }}>
              View Recruiter Plans
            </Button>
          </div>
          <p className="text-sm mt-5" style={{ color: 'hsl(220, 10%, 55%)' }}>
            Want the full breakdown?{' '}
            <button onClick={() => navigate('/resources/trucking-recruiter-tools')} className="inline-flex min-h-[44px] items-center font-semibold hover:underline" style={{ color: 'hsl(25, 95%, 60%)' }}>
              Read the trucking recruiter tools guide →
            </button>
          </p>
        </div>
      </section>

      {/* Footer */}
      <MarketingFooter />
    </div>
  );
}
