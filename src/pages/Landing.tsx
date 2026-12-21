import {
  ArrowRight,
  Truck,
  Users,
  Briefcase,
  Menu,
  X,
  Sparkles,
  BarChart3,
  Lock,
  Navigation,
  Calculator,
  BookOpen,
  Send,
  UserCheck,
  Radio,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect, useCallback } from 'react';
import HomeConversationHero, {
  HOME_CONVERSATION_NEXT_PATH,
} from '@/components/home/HomeConversationHero';
import HomeTargetedJobContext from '@/components/home/HomeTargetedJobContext';
import { buildTargetedOpeningNote, readHomeDeepLink } from '@/lib/home/homeDeepLink';
import type { PublicTeaserRow } from '@/lib/home/publicTeaserPresentation';
import { saveIntakeSnapshot, type IntakeAnswers } from '@/lib/home/conversationIntake';
import SEOHead from '@/components/SEOHead';
import { trackStarterKitCTAClicked } from '@/lib/analytics';
import { MARKETING } from '@/lib/marketingTokens';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import { LoadProfitCalculatorCard } from '@/components/calculators/SharedCalculators';

const NAVY_BG = MARKETING.bg;
const NAVY_SURFACE = 'hsl(220, 20%, 11%)';
const NAVY_BORDER = MARKETING.borderStrong;
const AMBER = MARKETING.amber;
const AMBER_BRIGHT = MARKETING.amberBright;
const CTA_INK = MARKETING.ctaInk;
const TEXT_MUTED = MARKETING.textMuted;
const TEXT_DIM = MARKETING.textDim;
const OFFWHITE = 'hsl(42, 33%, 96%)';
const INK = 'hsl(220, 25%, 14%)';
const INK_MUTED = 'hsl(220, 12%, 38%)';
const TEAL = MARKETING.amberBright;
const TEAL_ON_LIGHT = 'hsl(25, 100%, 33%)';
const AMBER_ON_LIGHT = 'hsl(25, 100%, 33%)';

export default function Landing() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  /**
   * HP-3C — bounded deep-link context. `jobId` is a canonical UUID or null;
   * campaign values stay in memory only and are never persisted, sent to the
   * server, or added to the auth handoff in this phase.
   */
  const [deepLink] = useState(() =>
    readHomeDeepLink(typeof window === 'undefined' ? '' : window.location.search),
  );
  const [targetedJob, setTargetedJob] = useState<PublicTeaserRow | null>(null);
  const openingNote = targetedJob
    ? buildTargetedOpeningNote(targetedJob.title, targetedJob.company_name)
    : undefined;

  const goToDriver = () => navigate('/auth?mode=signup&intent=driver');

  const focusConversation = useCallback(() => {
    const el = document.getElementById('home-conversation-input');
    if (!el) return;
    if (typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    (el as HTMLTextAreaElement).focus();
  }, []);

  const scrollToCalculator = useCallback(() => {
    const el = document.getElementById('load-calculator');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const scrollToAudiences = useCallback(() => {
    const el = document.getElementById('audiences');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  /**
   * Identity is requested only AFTER the driver has seen the summary of what
   * HaulTracker understood. The answers ride along in one bounded snapshot and
   * land on the existing Driver Opportunity Preferences review surface.
   */
  const continueToOpportunities = useCallback(
    (answers: IntakeAnswers) => {
      saveIntakeSnapshot(answers);
      navigate(`/auth?mode=signup&intent=driver&next=${encodeURIComponent(HOME_CONVERSATION_NEXT_PATH)}`);
    },
    [navigate],
  );

  useEffect(() => {
    if (!window.location.hash) return;
    const id = window.location.hash.slice(1);
    let attempts = 0;
    const tryScroll = () => {
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ behavior: 'auto', block: 'start' });
        return;
      }
      if (attempts++ < 20) requestAnimationFrame(tryScroll);
    };
    requestAnimationFrame(tryScroll);
  }, []);

  const desktopNav = [
    { label: 'Features', href: '/features' },
    { label: 'Pricing', href: '/pricing' },
    { label: 'For Recruiters', href: '/recruiters' },
    { label: 'Assistants & Agencies', href: '/assistants-agencies' },
    { label: 'Resources', href: '/resources' },
  ];

  const mobileNav: Array<{ label: string; kind: 'scroll' | 'link'; href?: string }> = [
    { label: 'Features', kind: 'link', href: '/features' },
    { label: 'Pricing', kind: 'link', href: '/pricing' },
    { label: 'Resources', kind: 'link', href: '/resources' },
    { label: 'For Recruiters', kind: 'link', href: '/recruiters' },
    { label: 'Assistants & Agencies', kind: 'link', href: '/assistants-agencies' },
    { label: 'Find Work', kind: 'link', href: '/find-work' },
    { label: 'Sign In', kind: 'link', href: '/auth?mode=login' },
  ];

  const audiences = [
    {
      key: 'drivers',
      icon: Truck,
      eyebrow: 'Drivers & Owner-Operators',
      heading: 'Find your next opportunity. Keep your numbers in view.',
      capabilities: [
        'Describe the work you want in a free guided conversation, then review your answers before saving.',
        'Organize loads, expenses, fuel, and profit in one place.',
        'See real RPM and weekly closeouts instead of guessing from gross pay.',
      ],
      workflow: ['Describe your preferences', 'Review your answers', 'Explore opportunities'],
      entry: 'Free to start. Pro $19.99/month optional.',
      actions: [
        { testid: 'hero-path-find-work', label: 'Find Work', onClick: focusConversation, primary: true },
        { testid: 'hero-path-my-trucking', label: 'Track My Trucking', onClick: goToDriver, primary: false },
      ],
      sectionTestId: 'my-trucking-section',
      ctaTestId: 'my-trucking-cta',
    },
    {
      key: 'recruiters',
      icon: Users,
      eyebrow: 'Carriers & Recruiters',
      heading: 'Put your opportunities in front of drivers.',
      capabilities: [
        'Post trucking opportunities from your recruiter workspace.',
        'Manage driver inquiries in one organized queue.',
        'Continue the conversation, then coordinate assigned loads with connected drivers in Dispatch.',
      ],
      workflow: ['Post an opportunity', 'Manage inquiries', 'Continue the conversation'],
      entry: 'First active opportunity free. Plans $19 to $149/month.',
      actions: [
        { testid: 'hero-path-hire-drivers', label: 'Add Recruiter Workspace', onClick: () => navigate('/auth?mode=signup&intent=recruiter'), primary: true },
        { testid: 'hero-path-recruiter-tools', label: 'See Recruiting Tools', onClick: () => navigate('/recruiters'), primary: false },
      ],
      sectionTestId: undefined,
      ctaTestId: undefined,
    },
    {
      key: 'assistants',
      icon: Briefcase,
      eyebrow: 'Assistants & Agencies',
      heading: 'Help drivers keep their business organized.',
      capabilities: [
        'Work with authorized client records after the driver approves access.',
        'Support records and paperwork within the permissions each driver grants.',
        'Keep every client relationship clearly separated.',
      ],
      workflow: ['Driver approves access', 'Support their records', 'Work within granted permissions'],
      entry: 'Assistant free for up to 3 drivers by invite. Agency from $29/month.',
      actions: [
        { testid: 'hero-path-assistants-agencies', label: 'Assistant & Agency Tools', onClick: () => navigate('/assistants-agencies'), primary: true },
        { testid: 'hero-path-agency-pricing', label: 'See Agency Plans', onClick: () => navigate('/pricing?audience=agency'), primary: false },
      ],
      sectionTestId: undefined,
      ctaTestId: undefined,
    },
  ];

  return (
    <div className="min-h-dvh overflow-x-hidden" style={{ background: NAVY_BG }}>
      <SEOHead
        title="HaulTrackerPro | Trucking Work, Recruiting & Business Tools"
        description="Find trucking opportunities, track loads and expenses, manage recruiter workflows, and support driver clients through approved assistant and agency access."
        path="/"
        jsonLd={[
          {
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'HaulTrackerPro',
            applicationCategory: 'BusinessApplication',
            applicationSubCategory: 'Trucking Software',
            operatingSystem: 'Web',
            description:
              'Find trucking opportunities, track loads and expenses, manage recruiter workflows, and support driver clients through approved assistant and agency access.',
            url: 'https://haultrackerpro.com',
            offers: [
              { '@type': 'Offer', price: '0', priceCurrency: 'USD', name: 'Driver Free' },
              { '@type': 'Offer', price: '19.99', priceCurrency: 'USD', name: 'Driver Pro Monthly' },
            ],
          },
        ]}
      />

      {/* NAV */}
      <nav
        className="sticky top-0 z-50 border-b safe-area-top"
        style={{ background: NAVY_BG, borderColor: 'hsl(220, 16%, 16%)' }}
        data-testid="landing-header"
      >
        <div className="max-w-6xl mx-auto flex items-center justify-between px-4 sm:px-6 h-16">
          <button
            onClick={() => navigate('/')}
            className="flex min-h-[44px] items-center gap-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="HaulTrackerPro home"
          >
            <Truck className="h-6 w-6" style={{ color: AMBER }} />
            <span className="text-lg font-black tracking-tight text-white">HaulTrackerPro</span>
          </button>

          <div
            className="hidden lg:flex items-center gap-1"
            data-testid="landing-header-desktop-nav"
          >
            {desktopNav.map((item) => (
              <Button
                key={item.href}
                variant="ghost"
                onClick={() => navigate(item.href)}
                className="min-h-[44px] text-sm px-2"
                style={{ color: TEXT_MUTED }}
              >
                {item.label}
              </Button>
            ))}
            <Button
              variant="ghost"
              onClick={() => navigate('/auth?mode=login')}
              className="min-h-[44px] text-sm px-2"
              style={{ color: TEXT_MUTED }}
            >
              Sign In
            </Button>
            <Button
              data-testid="landing-header-start-free"
              onClick={() => navigate('/auth?mode=signup')}
              className="min-h-[44px] text-sm font-bold rounded-xl px-4 ml-1"
              style={{ background: AMBER, color: CTA_INK }}
            >
              Start Free
            </Button>
          </div>

          <div className="flex lg:hidden items-center gap-2">
            <Button
              data-testid="landing-header-start-free-mobile"
              onClick={() => navigate('/auth?mode=signup')}
              className="min-h-[44px] text-xs font-bold rounded-xl px-3"
              style={{ background: AMBER, color: CTA_INK }}
            >
              Start Free
            </Button>
            <Button
              variant="ghost"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="h-11 w-11 p-2 rounded-lg"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              style={{ color: TEXT_MUTED }}
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </Button>
          </div>
        </div>
        {mobileMenuOpen && (
          <div
            className="lg:hidden border-t"
            style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}
            data-testid="landing-header-mobile-menu"
          >
            <div className="flex flex-col px-4 py-3 space-y-1">
              {mobileNav.map((item) => (
                <Button
                  variant="ghost"
                  key={item.label}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (item.kind === 'scroll') {
                      focusConversation();
                    } else {
                      if (item.href) navigate(item.href);
                    }
                  }}
                  className="w-full min-h-[44px] justify-start text-left px-3 py-3 rounded-lg text-sm font-medium"
                  style={{ color: TEXT_MUTED }}
                >
                  {item.label}
                </Button>
              ))}
            </div>
          </div>
        )}
      </nav>

      <main>
        {/* 1 — Asymmetric hero: editorial headline left, workspace visual right */}
        <section className="relative overflow-hidden" data-testid="landing-hero">
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'radial-gradient(ellipse 70% 55% at 20% -5%, hsl(25, 95%, 53%, 0.18) 0%, transparent 65%), radial-gradient(ellipse 45% 40% at 90% 30%, hsl(25, 95%, 53%, 0.06) 0%, transparent 70%)',
            }}
          />
          <div
            className="absolute inset-x-0 top-0 h-px pointer-events-none"
            style={{ background: 'linear-gradient(90deg, transparent, hsl(25, 95%, 53%, 0.5), transparent)' }}
          />
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-20 pb-8 sm:pb-20 grid gap-6 lg:gap-10 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12 lg:items-stretch">
            <div className="flex flex-col justify-center text-left">
              <div
                className="mb-4 inline-flex items-center gap-2 self-start rounded-full px-3 py-1.5 text-xs font-semibold"
                style={{ background: 'hsl(25, 95%, 53%, 0.12)', color: AMBER_BRIGHT }}
              >
                <Sparkles className="h-3.5 w-3.5" /> Built by a working truck driver
              </div>
              <h1 className="text-4xl leading-[1.08] sm:text-5xl lg:text-6xl font-black tracking-tight text-white">
                Gross pay is not profit. Know what every load really makes.
              </h1>
              <p
                className="mt-5 text-base sm:text-lg leading-[1.7] max-w-xl"
                style={{ color: TEXT_MUTED }}
              >
                Drivers see the real numbers after deadhead, fuel, and expenses. Recruiters post real opportunities, dispatchers assign loads to connected drivers, safety watches the fleet, and approved assistants and agencies keep paperwork straight. Driver approval controls every connection.
              </p>
              <div className="mt-7 flex flex-col sm:flex-row gap-3">
                <Button
                  onClick={scrollToCalculator}
                  data-testid="hero-primary-calculator"
                  className="min-h-[44px] h-auto whitespace-normal rounded-xl font-bold gap-2 px-6"
                  style={{ background: AMBER, color: CTA_INK }}
                >
                  Check a load free <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="secondary"
                  onClick={focusConversation}
                  className="min-h-[44px] h-auto whitespace-normal rounded-xl border border-sidebar-border font-bold"
                >
                  Find Work
                </Button>
              </div>
              <p className="mt-5 text-xs sm:text-sm" style={{ color: TEXT_DIM }}>
                Pick your seat below. Drivers and recruiters start free. Dispatch and safety join by company invite.
              </p>
              <div className="mt-5 grid gap-2 lg:hidden" data-testid="mobile-opportunity-strip">
                {[
                  { label: 'Start a recruiting business', sub: 'No trucks or DOT/MC needed to post as an Independent Recruiter. First active opportunity free.', href: '/recruiters' },
                  { label: 'Driver-assistant or bookkeeping business', sub: 'Help drivers with records and paperwork, only with their approval. Assistants free for up to 3 drivers by invite.', href: '/assistants-agencies' },
                  { label: 'Refer drivers to real opportunities', sub: 'If a recruiter offers a bonus, the recruiter pays it externally on their terms. No income is guaranteed.', href: '/recruiters' },
                ].map((o) => (
                  <button key={o.label} type="button" onClick={() => navigate(o.href)} className="min-h-[44px] rounded-xl border px-4 py-3 text-left" style={{ borderColor: NAVY_BORDER, background: NAVY_SURFACE }}>
                    <span className="block text-sm font-black text-white">{o.label}</span>
                    <span className="mt-0.5 block text-xs leading-relaxed" style={{ color: TEXT_MUTED }}>{o.sub}</span>
                  </button>
                ))}
              </div>
            </div>

            <div
              className="flex h-full flex-col rounded-3xl border p-5 text-left shadow-2xl sm:p-6"
              style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}
              aria-label="Sample HaulTrackerPro dashboard with sample numbers"
              data-testid="hero-product-visual"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
                  Your load, in real numbers
                </p>
                <span
                  className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold"
                  style={{ background: 'hsl(25, 95%, 53%, 0.15)', color: AMBER_BRIGHT }}
                >
                  Sample numbers
                </span>
              </div>
              <div className="mt-4 rounded-xl border p-4" style={{ background: 'hsl(220, 20%, 9%)', borderColor: NAVY_BORDER }}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="text-sm font-bold text-white">Sample load: Atlanta to Miami</p>
                  <p className="font-mono text-sm font-bold" style={{ color: AMBER_BRIGHT }}>$2.57 gross / all miles</p>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-xl border text-sm" style={{ background: NAVY_BORDER, borderColor: NAVY_BORDER }}>
                  <div className="flex min-h-[72px] flex-col justify-between p-3 lg:min-h-[96px] lg:p-4" style={{ background: 'hsl(220, 20%, 9%)' }}>
                    <dt style={{ color: TEXT_MUTED }}>Gross pay</dt>
                    <dd className="whitespace-nowrap font-mono text-lg font-black tabular-nums text-white">$2,565.00</dd>
                  </div>
                  <div className="flex min-h-[72px] flex-col justify-between p-3 lg:min-h-[96px] lg:p-4" style={{ background: 'hsl(220, 20%, 9%)' }}>
                    <dt style={{ color: TEXT_MUTED }}>All miles</dt>
                    <dd className="whitespace-nowrap font-mono text-lg font-black tabular-nums text-white">1,000 mi<span className="block text-xs font-bold" style={{ color: TEXT_MUTED }}>900 loaded + 100 empty</span></dd>
                  </div>
                  <div className="flex min-h-[72px] flex-col justify-between p-3 lg:min-h-[96px] lg:p-4" style={{ background: 'hsl(220, 20%, 9%)' }}>
                    <dt style={{ color: TEXT_MUTED }}>Sample expenses</dt>
                    <dd className="whitespace-nowrap font-mono text-lg font-black tabular-nums text-white">-$612.00</dd>
                  </div>
                  <div className="flex min-h-[72px] flex-col justify-between p-3 lg:min-h-[96px] lg:p-4" style={{ background: 'hsl(220, 20%, 9%)' }}>
                    <dt style={{ color: TEXT_MUTED }}>Sample net</dt>
                    <dd className="font-mono text-2xl font-black tabular-nums" style={{ color: AMBER_BRIGHT }}>$1,953.00 <span className="block text-xs font-bold" style={{ color: TEXT_MUTED }}>($1.95 net / all miles)</span></dd>
                  </div>
                </dl>
                <div className="mt-4" aria-hidden="true">
                  <div className="flex h-2 overflow-hidden rounded-full" style={{ background: NAVY_BORDER }}>
                    <span style={{ width: '76%', background: AMBER }} />
                    <span style={{ width: '24%', background: 'hsl(220, 16%, 32%)' }} />
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] font-bold" style={{ color: TEXT_MUTED }}>
                    <span>76% kept as sample net</span>
                    <span>24% sample expenses</span>
                  </div>
                </div>
                <p className="mt-3 text-xs leading-relaxed" style={{ color: TEXT_MUTED }}>
                  Sample only, not a real account and not a promise of earnings. Your dashboard
                  uses the loads, miles, and expenses you enter.
                </p>
              </div>
              <div className="mt-auto hidden grid-cols-2 gap-2 pt-4 text-center text-xs font-bold text-white sm:grid-cols-3 lg:grid">
                {[['Drivers','#audiences'],['Recruiters','/recruiters'],['Dispatch','/auth?mode=login&next=%2Fdispatch'],['Safety','/auth?mode=login&next=%2Fsafety'],['Assistants','/assistants-agencies'],['Agencies','/assistants-agencies']].map(([label,href]) => (
                  <button key={label} type="button" onClick={() => href.startsWith('#') ? scrollToAudiences() : navigate(href)} className="min-h-[44px] rounded-lg border px-2 py-2.5 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ borderColor: NAVY_BORDER }}>{label}</button>
                ))}
              </div>
              <p className="mt-3 hidden text-xs lg:block" style={{ color: TEXT_MUTED }}>
                One platform. Every seat in trucking, connected by driver approval.
              </p>
            </div>
          </div>
        </section>


        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)', background: 'hsl(220, 20%, 10%)' }} data-testid="role-doors">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-16">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>Who are you here as?</p>
            <h2 className="mt-2 text-2xl sm:text-4xl font-black tracking-tight text-white">Pick your seat. See your tools first.</h2>
            <div className="mt-5 grid items-stretch gap-3 lg:mt-8 lg:gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {[
                { key:'driver', icon:Truck, title:'Drivers & Owner-Operators', body:'Know what every load really makes and find work that fits your numbers.', entry:'Free to start. Pro $19.99/month optional.', cta:'Check a load free', action:scrollToCalculator },
                { key:'recruiter', icon:Users, title:'Recruiters & Carriers', body:'Post structured opportunities and manage driver inquiries in one queue.', entry:'First active opportunity free. Plans from $19/month.', cta:'See recruiting tools', action:()=>navigate('/recruiters') },
                { key:'dispatch', icon:Radio, title:'Dispatchers', body:'Assign and manage loads for connected drivers on web or Telegram.', entry:'Included in the authorized company Dispatch workspace. Invite only.', cta:'Dispatcher sign in', action:()=>navigate('/auth?mode=login&next=%2Fdispatch') },
                { key:'safety', icon:ShieldCheck, title:'Safety Teams', body:'Watch active loads, follow up alerts, and keep fleet records current.', entry:'Included with an authorized company workspace. Invite only.', cta:'Safety sign in', action:()=>navigate('/auth?mode=login&next=%2Fsafety') },
                { key:'support', icon:Building2, title:'Assistants & Agencies', body:'Keep driver records, paperwork, and settlements organized with approval.', entry:'Assistants free for up to 3 drivers by invite. Agency from $29/month.', cta:'See back-office tools', action:()=>navigate('/assistants-agencies') },
              ].map((door) => (
                <article key={door.key} data-testid={`role-door-${door.key}`} className="flex h-full flex-col rounded-3xl border p-4 lg:p-5" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
                  <door.icon className="hidden h-6 w-6 lg:block" style={{ color: AMBER_BRIGHT }} aria-hidden="true" />
                  <h3 className="text-base font-black leading-snug text-white lg:mt-4 lg:min-h-[3rem]">{door.title}</h3>
                  <p className="mt-2 hidden flex-1 text-sm leading-relaxed lg:block" style={{ color: TEXT_MUTED }}>{door.body}</p>
                  <p className="mt-2 text-xs font-bold leading-relaxed lg:mt-4 lg:min-h-[2.5rem]" style={{ color: AMBER_BRIGHT }}>{door.entry}</p>
                  <Button type="button" onClick={door.action} variant="secondary" className="mt-4 min-h-[48px] w-full whitespace-normal rounded-xl border border-sidebar-border font-bold">{door.cta} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Front door 1 — calculator result first, before any signup */}
        <section id="load-calculator" className="scroll-mt-20 border-t" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="home-calculator-section">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-20 grid gap-6 lg:gap-10 lg:grid-cols-[0.92fr_1.08fr] lg:gap-12 lg:items-stretch">
            <div className="flex flex-col text-left">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>Free load profit calculator</p>
              <h2 className="mt-2 text-2xl sm:text-4xl font-black tracking-tight text-white">See what a load really makes. No account needed.</h2>
              <p className="mt-3 text-sm sm:text-base leading-relaxed" style={{ color: TEXT_MUTED }}>
                Enter the pay and miles, include deadhead, and get your real rate per mile and
                estimated profit right here. The result comes first. Only if you want to keep it,
                save this load to a free account and your numbers carry into your first load form.
              </p>
              <ol className="mt-auto hidden space-y-0 pt-8 text-sm lg:block" style={{ color: TEXT_MUTED }}>
                <li className="flex min-h-[52px] items-center border-t py-3 font-medium" style={{ borderColor: NAVY_BORDER }}>1. Check the load and see the result.</li>
                <li className="flex min-h-[52px] items-center border-t py-3 font-medium" style={{ borderColor: NAVY_BORDER }}>2. Grab the free Starter Kit below.</li>
                <li className="flex min-h-[52px] items-center border-t py-3 font-medium" style={{ borderColor: NAVY_BORDER }}>3. Save the load to your free account when you are ready.</li>
              </ol>
            </div>
            <LoadProfitCalculatorCard variant="gross" source="homepage" allowVariantToggle />
          </div>
        </section>

        {/* Front door 2 — Starter Kit second */}
        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)', background: 'hsl(220, 20%, 10%)' }} data-testid="home-starter-kit-section">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-20">
            <div className="flex flex-col gap-4 rounded-3xl border p-5 lg:gap-6 lg:p-6 sm:flex-row sm:items-stretch sm:justify-between sm:p-8" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
            <div className="text-left max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: AMBER_BRIGHT }}>Free Trucker Starter Kit</p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight text-white">New driver? Start with the free kit.</h2>
              <p className="mt-2 text-sm sm:text-base leading-relaxed" style={{ color: TEXT_MUTED }}>
                CDL study companion, test day checklist, owner-operator paperwork list, and the
                first 30 days success guide. Free download, no card.
              </p>
            </div>
            <Button
              onClick={() => { trackStarterKitCTAClicked('homepage'); navigate('/starter-kit'); }}
              data-testid="home-starter-kit-cta"
              variant="secondary"
              className="min-h-[52px] h-auto w-full shrink-0 whitespace-normal rounded-xl border border-sidebar-border px-6 font-bold sm:w-64 sm:self-center"
            >
              Get the free Starter Kit <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            </div>
          </div>
        </section>

        {/* 3 — Driver guided conversation */}
        <section
          className="hidden border-t lg:block"
          style={{ borderColor: 'hsl(220, 16%, 14%)' }}
          data-testid="how-it-works-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20 grid gap-10 lg:grid-cols-[0.92fr_1.08fr] lg:gap-12 lg:items-stretch">
            <div className="flex flex-col text-left">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
                For drivers
              </p>
              <h2 className="mt-2 text-2xl sm:text-4xl font-black tracking-tight text-white">
                Find trucking work
              </h2>
              <p className="mt-3 text-sm sm:text-base leading-relaxed" style={{ color: TEXT_MUTED }}>
                Use the free guided Find Work conversation to describe your preferences, then
                review them before saving.
              </p>
              <h3 className="mt-8 text-lg font-bold text-white">How finding work works.</h3>
              <ol className="mt-auto space-y-3 pt-8">
                {[
                  { key: 'talk', text: 'Describe the trucking work you want.' },
                  { key: 'ask', text: 'Answer a few guided follow-up questions.' },
                  { key: 'continue', text: 'Review your preferences before saving.' },
                  { key: 'recruiter', text: 'Explore opportunities and contact recruiters.' },
                ].map((s, i) => (
                  <li
                    key={s.key}
                    data-testid={`how-it-works-step-${s.key}`}
                    className="flex min-h-[56px] items-center gap-3 rounded-xl border px-4 py-2 text-left"
                    style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}
                  >
                    <span
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-black"
                      style={{ background: 'hsl(25, 95%, 53%, 0.15)', color: AMBER_BRIGHT }}
                    >
                      {i + 1}
                    </span>
                    <p className="py-2 text-sm text-white/90">{s.text}</p>
                  </li>
                ))}
              </ol>
            </div>
            <div
              className="flex h-full flex-col rounded-3xl border p-4 sm:p-6"
              style={{ background: 'hsl(220, 20%, 10%)', borderColor: NAVY_BORDER, boxShadow: '0 20px 40px -24px hsl(25, 95%, 53%, 0.35)' }}
            >
              {deepLink.jobRequested && (
                <HomeTargetedJobContext
                  jobId={deepLink.jobId}
                  amber={AMBER}
                  surface={NAVY_SURFACE}
                  border={NAVY_BORDER}
                  textMuted={TEXT_MUTED}
                  onResolved={setTargetedJob}
                />
              )}
              <p
                data-testid="free-find-work-guide-label"
                className="mb-2 text-xs font-bold uppercase tracking-[0.16em]"
                style={{ color: AMBER_BRIGHT }}
              >
                Free Find Work Guide
              </p>
              <HomeConversationHero
                onContinue={continueToOpportunities}
                amber={AMBER}
                surface={NAVY_SURFACE}
                border={NAVY_BORDER}
                textMuted={TEXT_MUTED}
                textDim={TEXT_DIM}
                openingNote={openingNote}
              />
            </div>
          </div>
        </section>

        {/* 3 — Audience showcase: three equal cards, pinned workflow + CTA */}
        <section
          id="audiences"
          className="hidden lg:block"
          data-testid="hero-audience-paths"
          style={{ background: OFFWHITE }}
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL_ON_LIGHT }}>
              One platform, every seat
            </p>
            <h2 className="mt-2 text-3xl sm:text-4xl font-black tracking-tight" style={{ color: INK }}>
              Built around the work you do.
            </h2>
            <div className="mt-10 grid items-stretch gap-5 lg:grid-cols-3">
              {audiences.map((a) => (
                <article
                  key={a.key}
                  data-testid={a.sectionTestId}
                  className="flex h-full flex-col rounded-3xl border bg-white p-6 shadow-[0_18px_40px_-28px_rgba(20,26,38,0.35)] sm:p-7"
                  style={{ borderColor: 'hsl(42, 15%, 85%)' }}
                >
                  <span
                    className="inline-flex h-11 w-11 items-center justify-center rounded-2xl"
                    style={{ background: 'hsl(25, 95%, 53%, 0.14)', color: AMBER_ON_LIGHT }}
                  >
                    <a.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <p className="mt-5 text-xs font-bold uppercase tracking-widest" style={{ color: TEAL_ON_LIGHT }}>
                    {a.eyebrow}
                  </p>
                  <h3 className="mt-2 text-xl lg:min-h-[4.5rem] font-black leading-snug" style={{ color: INK }}>
                    {a.heading}
                  </h3>
                  <ul className="mt-3 space-y-2.5 pb-6">
                    {a.capabilities.map((c) => (
                      <li key={c} className="flex gap-2 text-sm leading-relaxed" style={{ color: INK_MUTED }}>
                        <span aria-hidden="true" className="mt-[0.55rem] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: AMBER_ON_LIGHT }} />
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-auto pb-4 text-sm font-bold" style={{ color: AMBER_ON_LIGHT }}>{a.entry}</p>
                  <div className="rounded-2xl border px-4 py-4" style={{ background: OFFWHITE, borderColor: 'hsl(42, 15%, 85%)' }}>
                    <p className="text-[11px] font-bold uppercase tracking-widest" style={{ color: INK_MUTED }}>
                      How it works
                    </p>
                    <ol className="mt-3 space-y-2.5">
                      {a.workflow.map((step, si) => (
                        <li key={step} className="flex min-h-[28px] items-center gap-2.5">
                          <span
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black"
                            style={{ background: 'hsl(25, 95%, 53%, 0.16)', color: AMBER_ON_LIGHT }}
                          >
                            {si + 1}
                          </span>
                          <span className="text-sm font-semibold leading-snug" style={{ color: INK }}>{step}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div className="mt-5 flex flex-col justify-end gap-2.5 lg:min-h-[106px]">
                    {a.actions.map((action) => {
                      const button = (
                        <Button
                          data-testid={action.testid}
                          onClick={action.onClick}
                          variant={action.primary ? 'default' : 'secondary'}
                          className="min-h-[48px] h-auto w-full whitespace-normal rounded-xl font-bold gap-2"
                          style={action.primary ? { background: AMBER, color: CTA_INK } : undefined}
                        >
                          {action.label} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Button>
                      );
                      return action.testid === 'hero-path-my-trucking' ? (
                        <span key={action.testid} data-testid="my-trucking-cta" className="block">{button}</span>
                      ) : (
                        <span key={action.testid} className="block">{button}</span>
                      );
                    })}
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 4 — How the work connects: four-stage process */}
        <section
          className="hidden lg:block border-t"
          style={{ borderColor: 'hsl(220, 16%, 14%)', background: 'hsl(220, 20%, 10%)' }}
          data-testid="role-overview-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
              Separate steps. Driver approval in between.
            </p>
            <h2 className="mt-2 text-2xl sm:text-4xl font-black tracking-tight text-white">
              How the work connects
            </h2>
            <p className="mt-3 max-w-2xl text-sm sm:text-base leading-relaxed" style={{ color: TEXT_MUTED }}>
              Recruiting and freight load assignments are separate workflows. Nothing moves from one
              to the next without the driver's approval.
            </p>
            <ol className="mt-10 grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { key: 'recruit', icon: Users, title: 'Recruiting', body: 'Companies post recruiting job opportunities and answer applicant inquiries. These are jobs, not freight assignments.' },
                { key: 'connect', icon: UserCheck, title: 'Driver approves a connection', body: 'A driver separately accepts a company connection. Applying to a job or joining a Telegram group does not grant one.' },
                { key: 'assign', icon: Navigation, title: 'Authorized staff assign loads', body: 'Only authorized company staff create, assign and manage loads, and only for drivers connected to them.' },
                { key: 'track', icon: Truck, title: 'Driver sees the load', body: 'Assigned loads and status appear in the driver\'s own account. Telegram is an optional Dispatch interface for authorized users only.' },
              ].map((step, i) => (
                <li
                  key={step.key}
                  data-testid={`connect-step-${step.key}`}
                  className="relative flex h-full flex-col rounded-2xl border p-6"
                  style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black"
                      style={{ background: AMBER_BRIGHT, color: 'hsl(220, 20%, 10%)' }}
                      aria-hidden="true"
                    >
                      {i + 1}
                    </span>
                    <step.icon className="h-5 w-5" style={{ color: TEAL }} aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 min-h-[3rem] text-base font-black leading-snug text-white">{step.title}</h3>
                  <p className="mt-1 flex-1 text-sm leading-relaxed" style={{ color: TEXT_MUTED }}>{step.body}</p>
                  <span aria-hidden="true" className="mt-5 h-1 w-10 rounded-full" style={{ background: AMBER }} />
                </li>
              ))}
            </ol>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button
                type="button"
                onClick={() => navigate('/recruiter/guide')}
                className="h-auto min-h-[44px] w-full sm:w-auto whitespace-normal py-3 font-bold"
                data-testid="connect-guide-cta"
              >
                Read the Recruiter &amp; Dispatch guide <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Button>
              <button
                type="button"
                onClick={() => navigate('/docs')}
                className="min-h-[44px] text-sm font-semibold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                style={{ color: TEXT_MUTED }}
              >
                More in the Help Center
              </button>
            </div>
          </div>
        </section>

        {/* 5 — Supporting tools: six cards */}
        <section
          className="hidden lg:block border-t"
          style={{ borderColor: 'hsl(220, 16%, 14%)' }}
          data-testid="secondary-tools-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEXT_DIM }}>
              Also inside HaulTrackerPro
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight text-white">
              More tools for your work
            </h2>
            <div className="mt-10 grid grid-cols-1 items-stretch gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[
                { key: 'assistants', icon: Briefcase, label: 'Assistants & Agencies', body: 'Approved support for driver records, within the permissions each driver grants.', href: '/assistants-agencies' },
                { key: 'calculators', icon: Calculator, label: 'Calculators & Tools', body: 'Estimate load profit, cost per mile and fuel cost before you commit.', href: '/trucking-load-profit-calculator' },
                { key: 'reports', icon: BarChart3, label: 'Reports & Taxes', body: 'Weekly closeouts, expense categories and tax planning estimates.', href: '/features#reports-exports' },
                { key: 'resources', icon: BookOpen, label: 'Resources', body: 'Practical guides on expenses, contracts, RPM and running a trucking business.', href: '/resources' },
                { key: 'telegram', icon: Send, label: 'Dispatch & Telegram', body: 'Use Telegram for load updates where a company has authorized you for Dispatch.', href: '/telegram' },
                { key: 'find-work', icon: Navigation, label: 'Find Work', body: 'Describe the work you want and explore opportunities that fit your numbers.', href: '/find-work' },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  data-testid={`secondary-tool-${s.key}`}
                  onClick={() => navigate(s.href)}
                  className="group flex h-full min-h-[146px] items-start gap-4 rounded-2xl border p-6 text-left transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}
                >
                  <span
                    className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
                    style={{ background: 'hsl(25, 95%, 53%, 0.14)', color: TEAL }}
                  >
                    <s.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="flex items-center gap-1.5 text-base font-bold text-white">
                      {s.label}
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" style={{ color: AMBER_BRIGHT }} aria-hidden="true" />
                    </span>
                    <span className="mt-1 block text-sm leading-relaxed" style={{ color: TEXT_MUTED }}>{s.body}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* 6 — Privacy / trust */}
        <section
          className="hidden lg:block border-t"
          style={{ borderColor: 'hsl(220, 16%, 14%)', background: 'hsl(220, 20%, 10%)' }}
          data-testid="trust-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold mb-4"
              style={{ background: 'hsl(25, 95%, 53%, 0.12)', color: AMBER_BRIGHT }}
            >
              <Lock className="h-3.5 w-3.5" /> Your information, your call
            </div>
            <h2 className="text-2xl sm:text-4xl font-black tracking-tight text-white">
              Your data. Your decisions.
            </h2>
            <p className="mt-3 max-w-2xl text-sm sm:text-base leading-relaxed" style={{ color: TEXT_MUTED }}>
              Review your Find Work answers before saving your preferences. Driver assistant and agency access requires driver approval and is limited to granted permissions.
            </p>
            <div className="mt-10 grid grid-cols-1 items-stretch gap-5 text-sm leading-relaxed md:grid-cols-2" style={{ color: TEXT_MUTED }}>
              <div className="h-full rounded-2xl border p-6" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
                <p className="text-xs font-bold uppercase tracking-wider text-white">Company connections</p>
                <p className="mt-2">
                  A driver approves a company connection before that company can coordinate authorized
                  load assignments. Joining a Telegram group or installing the bot does not by itself grant
                  any company Dispatch or driver-record permission.
                </p>
              </div>
              <div className="h-full rounded-2xl border p-6" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
                <p className="text-xs font-bold uppercase tracking-wider text-white">Assistant &amp; agency permissions</p>
                <p className="mt-2">
                  A separate approval from company connections. Each driver chooses what an assistant or
                  agency may help with, and can review that access later.
                </p>
              </div>
            </div>
            <p className="mt-6 text-xs" style={{ color: TEXT_DIM }}>
              Service payments between drivers and assistants or agencies are arranged outside
              HaulTrackerPro. HaulTrackerPro does not process service payments.
            </p>
          </div>
        </section>

        {/* Separate brand door: Blunt N Uncut is its own site and funnel.
            HaulTrackerPro only links to it; accounts, products and lists
            are not shared or merged. */}
        <section className="hidden border-t lg:block" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="home-blunt-door">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16"><div className="flex flex-col gap-6 rounded-3xl border p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
            <div className="text-left max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEXT_DIM }}>A separate site by the same driver</p>
              <h2 className="mt-2 text-xl sm:text-2xl font-black tracking-tight text-white">Blunt N Uncut: read the deal before you sign.</h2>
              <p className="mt-2 text-sm leading-relaxed" style={{ color: TEXT_MUTED }}>
                Contract and money truth for working men, on its own site with its own free
                Starter Pack and products. It is separate from HaulTrackerPro: no shared
                account, no merged list.
              </p>
            </div>
            <a
              href="https://bluntnuncut.com"
              target="_blank"
              rel="noopener noreferrer"
              data-testid="home-blunt-link"
              className="inline-flex min-h-[52px] w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-sidebar-border px-5 font-bold text-white hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-64"
            >
              Visit Blunt N Uncut <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            </div>
          </div>
        </section>

        {/* Closing call to action */}
        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="closing-cta">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-20"><div className="rounded-3xl border px-5 py-8 text-center lg:px-6 lg:py-12 sm:px-10 sm:py-14" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
              Built by a working Class A truck driver
            </p>
            <h2 className="mt-2 text-2xl sm:text-4xl font-black tracking-tight text-white">
              Pick your seat. Start in minutes.
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-sm sm:text-base leading-relaxed" style={{ color: TEXT_MUTED }}>
              Drivers track real profit. Recruiters hire. Dispatch assigns. Safety follows up. Assistants and agencies keep the back office straight. One account, separate workspaces, driver approval in between.
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Button
                onClick={goToDriver}
                className="min-h-[52px] h-auto w-full whitespace-normal rounded-xl font-bold gap-2 px-6 sm:w-56"
                style={{ background: AMBER, color: CTA_INK }}
              >
                Start Free <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                onClick={() => navigate('/about')}
                className="min-h-[52px] h-auto w-full whitespace-normal rounded-xl border border-sidebar-border font-bold sm:w-56"
                style={{ color: TEXT_MUTED }}
              >
                Why it was built
              </Button>
            </div>
            </div>
          </div>
        </section>
      </main>

      {/* FOOTER: shared premium footer, same as every marketing page */}
      <MarketingFooter
        onLinkClick={(href) => {
          if (href === '/starter-kit') trackStarterKitCTAClicked('footer');
        }}
      />
    </div>
  );
}
