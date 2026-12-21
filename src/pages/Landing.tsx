import {
  ArrowRight,
  Truck,
  Users,
  Menu,
  X,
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
import { useState, useEffect, useCallback, useRef } from 'react';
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
const TEAL = MARKETING.amberBright;

export default function Landing() {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [mobileMenuOpen]);
  // Frontpage Option B (Dec 21, 2026, Bert): same default setup on phone
  // and desktop. Repeated chapters were cut on both screens; what remains
  // shows in full by default on both. No phone-only Show taps.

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
    const go = () => {
      const el = document.getElementById('home-conversation-input');
      if (!el) return;
      if (typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      (el as HTMLTextAreaElement).focus();
    };
    go();
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go);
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

  // Grouped menu (Dec 21, 2026): same links as before, plus Guide and the
  // calculator, sorted so the phone menu is scannable instead of a flat list.
  type MobileNavItem = { label: string; kind: 'scroll' | 'calculator' | 'link'; href?: string };
  const mobileNavGroups: Array<{ title: string; items: MobileNavItem[] }> = [
    {
      title: 'Start here',
      items: [
        { label: 'Guide: How to use HaulTrackerPro', kind: 'link', href: '/how-to-use-haultrackerpro' },
        { label: 'Check a load free', kind: 'calculator' },
        { label: 'Find Work', kind: 'link', href: '/find-work' },
      ],
    },
    {
      title: 'Build a business',
      items: [
        { label: 'For Recruiters', kind: 'link', href: '/recruiters' },
        { label: 'Assistants & Agencies', kind: 'link', href: '/assistants-agencies' },
      ],
    },
    {
      title: 'Explore',
      items: [
        { label: 'Features', kind: 'link', href: '/features' },
        { label: 'Pricing', kind: 'link', href: '/pricing' },
        { label: 'Resources', kind: 'link', href: '/resources' },
      ],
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
              data-testid="landing-header-guide"
              onClick={() => navigate('/how-to-use-haultrackerpro')}
              className="min-h-[44px] rounded-xl border text-sm font-bold px-3"
              style={{ color: AMBER_BRIGHT, borderColor: NAVY_BORDER }}
            >
              <BookOpen className="mr-1.5 h-4 w-4" aria-hidden="true" /> Guide
            </Button>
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
              ref={menuButtonRef}
              variant="ghost"
              data-testid="landing-header-menu-button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="h-11 w-11 p-2 rounded-lg"
              aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="landing-mobile-menu"
              style={{ color: TEXT_MUTED }}
            >
              {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
            </Button>
          </div>
        </div>
        {mobileMenuOpen && (
          <div
            id="landing-mobile-menu"
            className="lg:hidden max-h-[calc(100dvh-4rem)] overflow-y-auto border-t"
            style={{ background: 'hsl(220, 20%, 10%)', borderColor: 'hsl(220, 16%, 16%)' }}
            data-testid="landing-header-mobile-menu"
          >
            <div className="px-4 py-2">
              {mobileNavGroups.map((group) => (
                <div key={group.title} className="border-b py-2 last:border-b-0" style={{ borderColor: 'hsl(220, 16%, 16%)' }}>
                  <p className="px-3 pb-1 pt-1 text-xs font-black uppercase tracking-widest" style={{ color: AMBER_BRIGHT }}>
                    {group.title}
                  </p>
                  {group.items.map((item) => (
                    <Button
                      variant="ghost"
                      key={item.label}
                      onClick={() => {
                        setMobileMenuOpen(false);
                        if (item.kind === 'scroll') {
                          focusConversation();
                        } else if (item.kind === 'calculator') {
                          scrollToCalculator();
                        } else if (item.href) {
                          navigate(item.href);
                        }
                      }}
                      className="w-full min-h-[48px] justify-start text-left px-3 py-2 rounded-lg text-[15px] font-semibold text-white"
                    >
                      {item.label}
                    </Button>
                  ))}
                </div>
              ))}
              <Button
                variant="ghost"
                onClick={() => {
                  setMobileMenuOpen(false);
                  navigate('/auth?mode=login');
                }}
                className="mt-2 mb-2 w-full min-h-[48px] justify-start rounded-xl border px-3 py-2 text-left text-[15px] font-bold"
                style={{ color: AMBER_BRIGHT, borderColor: NAVY_BORDER }}
              >
                Sign In
              </Button>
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
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-2 pb-3 lg:pt-10 lg:pb-10 grid gap-3 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12 lg:items-stretch">
            <div className="flex flex-col justify-center text-left">
              <h1 className="text-[28px] leading-[1.1] sm:text-5xl lg:text-6xl font-black tracking-tight text-white">
                Gross pay is not profit. Know what every load really makes.
              </h1>
              <p
                className="mt-2 lg:mt-4 text-sm lg:text-lg leading-snug lg:leading-[1.7] max-w-xl"
                style={{ color: TEXT_MUTED }}
              >
                Drivers: real profit after deadhead, fuel, and expenses. Everyone else connects only with driver approval.
              </p>
              <div className="mt-3 lg:mt-6 flex flex-row gap-2 lg:gap-3">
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
              <div className="mt-0 lg:mt-3 flex flex-wrap items-center gap-x-3 gap-y-0">
                <button
                  type="button"
                  data-testid="hero-guide-link"
                  onClick={() => navigate('/how-to-use-haultrackerpro')}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg text-sm font-bold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  style={{ color: AMBER_BRIGHT }}
                >
                  <BookOpen className="h-4 w-4" aria-hidden="true" /> New here? Read the Guide
                </button>
              </div>
            </div>

            <div
              className="flex h-full flex-col rounded-2xl lg:rounded-3xl border p-3 lg:p-5 text-left shadow-2xl"
              style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}
              aria-label="Sample HaulTrackerPro dashboard with sample numbers"
              id="profit-intelligence" data-testid="hero-product-visual"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
                  Your load, real numbers
                </p>
                <span
                  className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold"
                  style={{ background: 'hsl(25, 95%, 53%, 0.15)', color: AMBER_BRIGHT }}
                >
                  Sample numbers
                </span>
              </div>
              <div className="mt-2 lg:mt-3 rounded-xl border p-2.5 lg:p-4" style={{ background: 'hsl(220, 20%, 9%)', borderColor: NAVY_BORDER }}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <p className="text-sm font-bold text-white">Sample load: Atlanta to Miami</p>
                  <p className="font-mono text-[13px] font-bold" style={{ color: AMBER_BRIGHT }}>$2.57 gross / all miles</p>
                </div>
                <p className="mt-2 text-sm font-bold text-white">
                  Sample net{' '}
                  <span className="font-mono text-xl lg:text-2xl font-black tabular-nums" style={{ color: AMBER_BRIGHT }}>$1,953.00</span>{' '}
                  <span className="text-[13px] font-semibold" style={{ color: TEXT_MUTED }}>($1.95 net / all miles)</span>
                </p>
                <dl className="mt-2 grid grid-cols-3 gap-2 text-[13px]" style={{ color: TEXT_MUTED }}>
                  <div><dt>Gross pay</dt><dd className="font-mono font-bold text-white">$2,565.00</dd></div>
                  <div><dt>All miles</dt><dd className="font-mono font-bold text-white">1,000 mi</dd><dd className="text-xs">900 loaded + 100 empty</dd></div>
                  <div><dt>Sample expenses</dt><dd className="font-mono font-bold text-white">-$612.00</dd></div>
                </dl>
                <div className="mt-2.5" aria-hidden="true">
                  <div className="flex h-2 overflow-hidden rounded-full" style={{ background: NAVY_BORDER }}>
                    <span style={{ width: '76%', background: AMBER }} />
                    <span style={{ width: '24%', background: 'hsl(220, 16%, 32%)' }} />
                  </div>
                </div>
                <p className="mt-2 text-xs leading-relaxed" style={{ color: TEXT_MUTED }}>
                  Sample only, not a real account or a promise of earnings.
                </p>
              </div>
              <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center text-xs font-bold leading-tight text-white lg:gap-2">
                {[['Drivers','#audiences'],['Recruiters','/recruiters'],['Dispatch','/auth?mode=login&next=%2Fdispatch'],['Safety','/auth?mode=login&next=%2Fsafety'],['Assistants','/assistants-agencies'],['Agencies','/assistants-agencies']].map(([label,href]) => (
                  <button key={label} type="button" onClick={() => href.startsWith('#') ? scrollToAudiences() : navigate(href)} className="min-h-[44px] rounded-lg border px-1 py-2 hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ borderColor: NAVY_BORDER }}>{label}</button>
                ))}
              </div>
              <p className="mt-2 text-[13px] lg:text-sm" style={{ color: TEXT_MUTED }}>
                One platform. Every seat in trucking, driver-approved.
              </p>
            </div>
          </div>
        </section>


        {/* Three money doors: same on phone and desktop, right under the hero */}
        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)', background: 'hsl(220, 20%, 10%)' }} data-testid="money-doors">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 lg:py-8">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>Build a business around trucking</p>
            <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">Three money doors. Limits up front.</h2>
            <div className="mt-3 grid gap-2 lg:mt-5 lg:grid-cols-3 lg:gap-4">
              {[
                { key: 'recruiting', label: 'Start a recruiting business', sub: 'Post opportunities and hire as an Independent Recruiter. No trucks or DOT/MC needed. First active opportunity free.', href: '/recruiters' },
                { key: 'assistant', label: 'Driver-assistant or bookkeeping business', sub: 'Keep driver records straight, only with approval. Free for up to 3 drivers by invite.', href: '/assistants-agencies' },
                { key: 'referral', label: 'Refer drivers to real opportunities', sub: 'Send drivers to real openings. Any bonus: the recruiter pays it externally on their terms.', href: '/recruiters' },
              ].map((o) => (
                <button key={o.key} type="button" data-testid={`money-door-${o.key}`} onClick={() => navigate(o.href)} className="min-h-[44px] rounded-2xl border px-3.5 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:rounded-3xl lg:p-5" style={{ borderColor: NAVY_BORDER, background: NAVY_SURFACE }}>
                  <span className="block text-[15px] font-black leading-snug text-white lg:text-base">{o.label}</span>
                  <span className="mt-1 block text-[13px] leading-relaxed lg:text-sm" style={{ color: TEXT_MUTED }}>{o.sub}</span>
                </button>
              ))}
            </div>
            <p className="mt-2.5 text-[13px] leading-relaxed lg:mt-3" style={{ color: TEXT_DIM }}>Starting is free where stated. Plans and tools can cost money later. No income is guaranteed.</p>
          </div>
        </section>

        <section id="audiences" className="scroll-mt-20 border-t" style={{ borderColor: 'hsl(220, 16%, 14%)', background: 'hsl(220, 20%, 10%)' }} data-testid="role-doors">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 lg:py-12">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>Who are you here as?</p>
            <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">Pick your seat. See your tools first.</h2>
            <div className="mt-3 grid grid-cols-1 min-[480px]:grid-cols-2 items-stretch gap-2.5 md:grid-cols-3 lg:mt-6 lg:gap-4 xl:grid-cols-5">
              {[
                { key:'driver', icon:Truck, title:'Drivers & Owner-Operators', body:'Know what every load really makes. Organize loads, expenses, fuel, and profit, see real RPM and weekly closeouts, and find work that fits your numbers.', entry:'Free to start. Pro $19.99/month optional.', cta:'Check a load free', action:scrollToCalculator, secondary:{ testid:'hero-path-find-work', label:'Find Work', action:focusConversation } },
                { key:'recruiter', icon:Users, title:'Recruiters & Carriers', body:'Put your opportunities in front of drivers. Post opportunities, work every driver inquiry from one queue, then coordinate assigned loads with connected drivers in Dispatch.', entry:'First active opportunity free. Plans $19 to $149/month.', cta:'See recruiting tools', action:()=>navigate('/recruiters'), secondary:{ testid:'hero-path-hire-drivers', label:'Add Recruiter Workspace', action:()=>navigate('/auth?mode=signup&intent=recruiter') } },
                { key:'dispatch', icon:Radio, title:'Dispatchers', body:'Assign loads to connected drivers, on web or Telegram.', entry:'Included in the authorized company Dispatch workspace. Invite only.', cta:'Dispatcher sign in', action:()=>navigate('/auth?mode=login&next=%2Fdispatch') },
                { key:'safety', icon:ShieldCheck, title:'Safety Teams', body:'Watch active loads. Follow up alerts before they cost you.', entry:'Included with an authorized company workspace. Invite only.', cta:'Safety sign in', action:()=>navigate('/auth?mode=login&next=%2Fsafety') },
                { key:'support', icon:Building2, title:'Assistants & Agencies', body:'Help drivers keep their business organized. Records, settlements, and bookkeeping straight for each client, kept clearly separated and only with driver approval.', entry:'Assistants free for up to 3 drivers by invite. Agency from $29/month.', cta:'See back-office tools', action:()=>navigate('/assistants-agencies'), secondary:{ testid:'hero-path-agency-pricing', label:'See Agency Plans', action:()=>navigate('/pricing?audience=agency') } },
              ].map((door) => (
                <article key={door.key} data-testid={`role-door-${door.key}`} className={`flex h-full flex-col rounded-2xl lg:rounded-3xl border p-4 lg:p-5 ${door.key === 'support' ? 'min-[480px]:col-span-2 md:col-span-2 xl:col-span-1' : ''}`} style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
                  <door.icon className="h-5 w-5 lg:h-6 lg:w-6" style={{ color: AMBER_BRIGHT }} aria-hidden="true" />
                  <h3 className="mt-2 text-base font-black leading-snug text-white lg:mt-3 xl:min-h-[3rem]">{door.title}</h3>
                  <p className="mt-1.5 flex-1 text-[13px] leading-relaxed lg:text-sm" style={{ color: TEXT_MUTED }}>{door.body}</p>
                  <p className="mt-2.5 text-[13px] font-bold leading-relaxed lg:mt-3 xl:min-h-[2.5rem]" style={{ color: AMBER_BRIGHT }}>{door.entry}</p>
                  <Button type="button" data-testid={`role-door-cta-${door.key}`} onClick={door.action} variant="secondary" className="mt-3 min-h-[48px] w-full whitespace-normal rounded-xl border border-sidebar-border text-sm lg:text-base font-bold px-2">{door.cta} <ArrowRight className="h-4 w-4" aria-hidden="true" /></Button>
                  {'secondary' in door && door.secondary && (
                    <button type="button" data-testid={door.secondary.testid} onClick={door.secondary.action} className="mt-1 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl text-sm font-bold underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ color: AMBER_BRIGHT }}>{door.secondary.label}</button>
                  )}
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Front door 1 — calculator result first, before any signup */}
        <section id="load-calculator" className="scroll-mt-20 border-t" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="home-calculator-section">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 lg:py-12 grid gap-4 lg:grid-cols-[0.92fr_1.08fr] lg:gap-12 lg:items-stretch">
            <div className="flex flex-col text-left">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>Free load profit calculator</p>
              <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">See what a load really makes. No account needed.</h2>
              <p className="mt-2 lg:mt-3 text-sm lg:text-base leading-relaxed" style={{ color: TEXT_MUTED }}>Enter pay and miles, include deadhead, and see your real rate per mile and estimated profit. Save it to a free account only if you want to keep it.</p>
              <ol className="mt-3 space-y-0 text-[13px] lg:mt-auto lg:pt-8 lg:text-sm" style={{ color: TEXT_MUTED }}>
                <li className="flex items-center border-t py-2.5 font-medium lg:min-h-[52px] lg:py-3" style={{ borderColor: NAVY_BORDER }}>1. Check the load and see the result.</li>
                <li className="flex items-center border-t py-2.5 font-medium lg:min-h-[52px] lg:py-3" style={{ borderColor: NAVY_BORDER }}>2. Grab the free Starter Kit below.</li>
                <li className="flex items-center border-t py-2.5 font-medium lg:min-h-[52px] lg:py-3" style={{ borderColor: NAVY_BORDER }}>3. Save the load to your free account when you are ready.</li>
              </ol>
            </div>
            <LoadProfitCalculatorCard variant="gross" source="homepage" allowVariantToggle compact />
          </div>
        </section>

        {/* Front door 2 — Starter Kit second */}
        <section
          className="border-t"
          style={{ borderColor: 'hsl(220, 16%, 14%)', background: 'hsl(220, 20%, 10%)' }}
          data-testid="role-overview-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 lg:py-12">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
              Separate steps. Driver approval in between.
            </p>
            <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">
              How the work connects
            </h2>
            <p className="mt-2 max-w-2xl text-sm sm:text-base leading-relaxed lg:mt-3" style={{ color: TEXT_MUTED }}>
              Recruiting and load assignments are separate. Nothing moves without driver approval.
            </p>
            <ol className="mt-4 grid grid-cols-1 min-[560px]:grid-cols-2 items-stretch gap-2.5 lg:mt-8 lg:gap-5 lg:grid-cols-4">
              {[
                { key: 'recruit', icon: Users, title: 'Recruiting', body: 'Companies post job opportunities and answer inquiries. Jobs, not freight assignments.' },
                { key: 'connect', icon: UserCheck, title: 'Driver approves a connection', body: 'A driver separately accepts a company connection. Applying or joining Telegram does not grant one.' },
                { key: 'assign', icon: Navigation, title: 'Authorized staff assign loads', body: 'Only authorized staff assign loads, and only for drivers connected to them.' },
                { key: 'track', icon: Truck, title: 'Driver sees the load', body: 'Loads and status appear in the driver account. Telegram is optional, for authorized Dispatch users.' },
              ].map((step, i) => (
                <li
                  key={step.key}
                  data-testid={`connect-step-${step.key}`}
                  className="relative flex h-full flex-col rounded-2xl border p-4 lg:p-6"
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
                  <h3 className="mt-2.5 text-base font-black leading-snug text-white lg:mt-4 lg:min-h-[3rem]">{step.title}</h3>
                  <p className="mt-1.5 flex-1 text-[13px] leading-relaxed lg:text-sm" style={{ color: TEXT_MUTED }}>{step.body}</p>
                  <span aria-hidden="true" className="mt-3 h-1 w-10 rounded-full lg:mt-5" style={{ background: AMBER }} />
                </li>
              ))}
            </ol>
            <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 lg:mt-6 lg:gap-y-3">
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
          className="border-t"
          style={{ borderColor: 'hsl(220, 16%, 14%)', background: 'hsl(220, 20%, 10%)' }}
          data-testid="trust-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 lg:py-12">
            <div
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold mb-3 lg:mb-4"
              style={{ background: 'hsl(25, 95%, 53%, 0.12)', color: AMBER_BRIGHT }}
            >
              <Lock className="h-3.5 w-3.5" /> Your information, your call
            </div>
            <h2 className="text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white">
              Your data. Your decisions.
            </h2>
            <p className="mt-2 max-w-2xl text-sm sm:text-base leading-relaxed lg:mt-3" style={{ color: TEXT_MUTED }}>
              Review your Find Work answers before saving your preferences. Driver assistant and agency access requires driver approval and is limited to granted permissions.
            </p>
            <div className="mt-4 grid items-stretch gap-3 text-sm leading-relaxed sm:grid-cols-2 lg:mt-8 lg:gap-5" style={{ color: TEXT_MUTED }}>
              <div className="h-full rounded-2xl border p-4 lg:p-6" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
                <p className="text-xs font-bold uppercase tracking-wider text-white">Company connections</p>
                <p className="mt-2">
                  A driver approves a company connection before that company can coordinate authorized
                  load assignments. Joining a Telegram group or installing the bot does not by itself grant
                  any company Dispatch or driver-record permission.
                </p>
              </div>
              <div className="h-full rounded-2xl border p-4 lg:p-6" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
                <p className="text-xs font-bold uppercase tracking-wider text-white">Assistant &amp; agency permissions</p>
                <p className="mt-2">
                  A separate approval from company connections. Each driver chooses what an assistant or
                  agency may help with, and can review that access later.
                </p>
              </div>
            </div>
            <p className="mt-4 text-[13px] leading-relaxed lg:mt-6" style={{ color: TEXT_DIM }}>
              Service payments between drivers and assistants or agencies are arranged outside
              HaulTrackerPro. HaulTrackerPro does not process service payments.
            </p>
          </div>
        </section>

        {/* Separate brand door: Blunt N Uncut is its own site and funnel.
            HaulTrackerPro only links to it; accounts, products and lists
            are not shared or merged. */}
        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)', background: 'hsl(220, 20%, 10%)' }} data-testid="home-starter-kit-section">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 lg:py-12">
            <div className="flex flex-col gap-3 rounded-3xl border p-4 lg:gap-6 lg:p-6 sm:flex-row sm:items-stretch sm:justify-between sm:p-8" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
            <div className="text-left max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: AMBER_BRIGHT }}>Free Trucker Starter Kit</p>
              <h2 className="mt-1 text-xl sm:text-3xl font-black tracking-tight text-white lg:mt-2">New driver? Start with the free kit.</h2>
              <p className="mt-1.5 text-sm sm:text-base leading-relaxed lg:mt-2" style={{ color: TEXT_MUTED }}>
                CDL study companion, test day checklist, paperwork list, and first 30 days guide. Free, no card.
              </p>
            </div>
            <Button
              onClick={() => { trackStarterKitCTAClicked('homepage'); navigate('/starter-kit'); }}
              data-testid="home-starter-kit-cta"
              variant="secondary"
              className="min-h-[48px] lg:min-h-[52px] h-auto w-full shrink-0 whitespace-normal rounded-xl border border-sidebar-border px-6 font-bold sm:w-64 sm:self-center"
            >
              Get the free Starter Kit <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
            </div>
          </div>
        </section>

        {/* 3 — Driver guided conversation */}
        <section
          className="border-t"
          style={{ borderColor: 'hsl(220, 16%, 14%)' }}
          data-testid="how-it-works-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 lg:py-12 grid gap-4 lg:grid-cols-[0.92fr_1.08fr] lg:gap-12 lg:items-stretch">
            <div className="flex flex-col text-left">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
                For drivers
              </p>
              <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">
                Find trucking work
              </h2>
              <p className="mt-2 text-sm sm:text-base leading-relaxed lg:mt-3" style={{ color: TEXT_MUTED }}>
                Use the free guided Find Work conversation to describe your preferences, then
                review them before saving.
              </p>
              <h3 className="mt-3 text-base font-bold text-white lg:mt-8 lg:text-lg">How finding work works.</h3>
              <ol className="mt-3 space-y-2 lg:mt-auto lg:space-y-3 lg:pt-8">
                {[
                  { key: 'talk', text: 'Describe the trucking work you want.' },
                  { key: 'ask', text: 'Answer a few guided follow-up questions.' },
                  { key: 'continue', text: 'Review your preferences before saving.' },
                  { key: 'recruiter', text: 'Explore opportunities and contact recruiters.' },
                ].map((s, i) => (
                  <li
                    key={s.key}
                    data-testid={`how-it-works-step-${s.key}`}
                    className="flex min-h-[48px] lg:min-h-[56px] items-center gap-3 rounded-xl border px-4 py-2 text-left"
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
              className="flex h-full flex-col rounded-3xl border p-3.5 sm:p-6"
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

        {/* 4 — How the work connects: four-stage process */}
        <section
          className="border-t"
          style={{ borderColor: 'hsl(220, 16%, 14%)' }}
          data-testid="secondary-tools-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 lg:py-12">
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEXT_DIM }}>
              Also inside HaulTrackerPro
            </p>
            <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">
              More tools for your work
            </h2>
            <div className="mt-4 grid grid-cols-1 items-stretch gap-2.5 sm:grid-cols-2 lg:mt-8 lg:gap-5 xl:grid-cols-4">
              {[
                { key: 'calculators', icon: Calculator, label: 'Calculators & Tools', body: 'Estimate load profit, cost per mile and fuel cost before you commit.', href: '/trucking-load-profit-calculator' },
                { key: 'reports', icon: BarChart3, label: 'Reports & Taxes', body: 'Weekly closeouts, expense categories and tax planning estimates.', href: '/features#reports-exports' },
                { key: 'resources', icon: BookOpen, label: 'Resources', body: 'Practical guides on expenses, contracts, RPM and running a trucking business.', href: '/resources' },
                { key: 'telegram', icon: Send, label: 'Dispatch & Telegram', body: 'Use Telegram for load updates where a company has authorized you for Dispatch.', href: '/telegram' },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  data-testid={`secondary-tool-${s.key}`}
                  onClick={() => navigate(s.href)}
                  className="group flex h-full min-h-[44px] items-start gap-3.5 rounded-2xl border p-4 lg:p-5 text-left transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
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
        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="home-blunt-door">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 lg:py-12"><div className="flex flex-col gap-3 rounded-3xl border p-4 lg:gap-6 sm:flex-row sm:items-center sm:justify-between sm:p-8" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
            <div className="text-left max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEXT_DIM }}>A separate site by the same driver</p>
              <h2 className="mt-1 text-lg sm:text-2xl font-black tracking-tight text-white lg:mt-2">Blunt N Uncut: read the deal before you sign.</h2>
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
              className="inline-flex min-h-[48px] lg:min-h-[52px] w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-sidebar-border px-5 font-bold text-white hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-64"
            >
              Visit Blunt N Uncut <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
            </div>
          </div>
        </section>

        {/* Closing call to action */}
        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="closing-cta">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 lg:py-12"><div className="rounded-3xl border px-4 py-5 text-center lg:px-6 lg:py-12 sm:px-10" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
              Built by a working Class A truck driver
            </p>
            <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">
              Pick your seat. Start in minutes.
            </h2>
            <p className="mx-auto mt-2 max-w-2xl text-sm sm:text-base leading-relaxed lg:mt-3" style={{ color: TEXT_MUTED }}>
              Drivers track profit. Recruiters hire. Dispatch assigns. Safety follows up. Assistants keep the back office straight. Driver approval in between.
            </p>
            <div className="mt-4 flex flex-row justify-center gap-2 lg:mt-7 lg:gap-3">
              <Button
                onClick={goToDriver}
                className="min-h-[48px] lg:min-h-[52px] h-auto flex-1 whitespace-normal rounded-xl font-bold gap-2 px-3 sm:w-56 sm:flex-none lg:px-6"
                style={{ background: AMBER, color: CTA_INK }}
              >
                Start Free <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                onClick={() => navigate('/about')}
                className="min-h-[48px] lg:min-h-[52px] h-auto flex-1 whitespace-normal rounded-xl border border-sidebar-border font-bold px-3 sm:w-56 sm:flex-none"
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
        parityLinks
        onLinkClick={(href) => {
          if (href === '/starter-kit') trackStarterKitCTAClicked('footer');
        }}
      />
    </div>
  );
}
