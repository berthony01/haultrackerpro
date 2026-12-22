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
import { readHomeDeepLink } from '@/lib/home/homeDeepLink';
import HeroLoadCalculator from '@/components/home/HeroLoadCalculator';
import SEOHead from '@/components/SEOHead';
import { trackStarterKitCTAClicked } from '@/lib/analytics';
import { MARKETING } from '@/lib/marketingTokens';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';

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
  // Frontpage company redesign (Dec 21, 2026, Bert): same default setup on
  // phone and desktop, layout only changes. Live hero calculator instead of
  // the sample mockup, all-seat hero copy, framed sections, consistent
  // buttons, company voice. The full Find Work chapter and the duplicate
  // lower calculator chapter were removed from the frontpage; the Find
  // Work button, page, and route stay.

  /**
   * HP-3C — bounded deep-link context. `jobId` is a canonical UUID or null;
   * campaign values stay in memory only and are never persisted, sent to the
   * server, or added to the auth handoff in this phase.
   */
  const [deepLink] = useState(() =>
    readHomeDeepLink(typeof window === 'undefined' ? '' : window.location.search),
  );

  const goToDriver = () => navigate('/auth?mode=signup&intent=driver');

  const scrollToCalculator = useCallback(() => {
    const el = document.getElementById('load-calculator');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    const input = document.getElementById('hero-calc-gross');
    if (input && typeof (input as HTMLInputElement).focus === 'function') {
      (input as HTMLInputElement).focus({ preventScroll: true });
    }
  }, []);

  const scrollToAudiences = useCallback(() => {
    const el = document.getElementById('audiences');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  // A shared job link that lands on the homepage goes straight to the
  // Find Work page for that job; the frontpage no longer carries the
  // full Find Work chapter (Dec 21, 2026, Bert).
  useEffect(() => {
    if (deepLink.jobRequested && deepLink.jobId) {
      navigate(`/find-work?job=${encodeURIComponent(deepLink.jobId)}`, { replace: true });
    }
  }, [deepLink.jobRequested, deepLink.jobId, navigate]);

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
    { label: 'Find Work', href: '/find-work' },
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
                        if (item.kind === 'calculator') {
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
        {/* 1 — Hero: driver money headline, all-seat subline, live calculator */}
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
          <div className="relative max-w-6xl mx-auto px-4 sm:px-6 pt-2 pb-3 lg:pt-10 lg:pb-10 grid gap-4 lg:grid-cols-[1.02fr_0.98fr] lg:gap-12 lg:items-stretch">
            <div className="flex flex-col justify-center text-left">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
                For every seat in trucking
              </p>
              <h1 className="mt-1.5 text-[28px] leading-[1.1] sm:text-5xl lg:text-6xl font-black tracking-tight text-white">
                Gross pay is not profit. Know what every load really makes.
              </h1>
              <p
                className="mt-2 lg:mt-4 text-[13px] sm:text-sm lg:text-lg leading-snug lg:leading-[1.7] max-w-xl"
                style={{ color: TEXT_MUTED }}
              >
                Drivers see real profit after deadhead, fuel, and expenses. Recruiters hire
                faster. Dispatchers keep loads organized. Safety stays ahead of expirations.
                Assistants and agencies run the back office. Driver approval starts every
                connection.
              </p>
              <div className="mt-3 lg:mt-6 flex flex-wrap gap-2 lg:gap-3">
                <Button
                  onClick={scrollToCalculator}
                  data-testid="hero-primary-calculator"
                  className="min-h-[48px] h-auto whitespace-normal rounded-xl font-bold gap-2 px-5"
                  style={{ background: AMBER, color: CTA_INK }}
                >
                  Check a load free <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="secondary"
                  data-testid="hero-find-work"
                  onClick={() => navigate('/find-work')}
                  className="min-h-[48px] h-auto whitespace-normal rounded-xl border border-sidebar-border font-bold px-5"
                >
                  Find Work
                </Button>
                <Button
                  variant="ghost"
                  data-testid="hero-guide-link"
                  onClick={() => navigate('/how-to-use-haultrackerpro')}
                  className="min-h-[48px] h-auto whitespace-normal rounded-xl border font-bold px-5"
                  style={{ color: AMBER_BRIGHT, borderColor: NAVY_BORDER }}
                >
                  <BookOpen className="mr-1.5 h-4 w-4" aria-hidden="true" /> Read the Guide
                </Button>
              </div>
            </div>
            <HeroLoadCalculator />
          </div>
        </section>

        {/* 2 — Three money doors, framed, right after the hero */}
        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="money-doors">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 lg:py-10">
            <div
              className="rounded-3xl border p-4 text-center sm:p-6 lg:p-8"
              style={{
                background: 'hsl(220, 20%, 10%)',
                borderColor: 'hsl(25, 95%, 53%, 0.4)',
                boxShadow: '0 24px 48px -28px hsl(25, 95%, 53%, 0.4)',
              }}
            >
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>Build a business around trucking</p>
              <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">Three money doors. Limits up front.</h2>
              <div className="mt-4 grid gap-3 text-left lg:mt-6 lg:grid-cols-3 lg:gap-4">
                {[
                  { key: 'recruiting', label: 'Start a recruiting business', sub: 'Post opportunities and hire as an Independent Recruiter. No trucks or DOT/MC needed. First active opportunity free.', cta: 'Start recruiting', href: '/recruiters' },
                  { key: 'assistant', label: 'Driver-assistant or bookkeeping business', sub: 'Keep driver records straight, only with approval. Free for up to 3 drivers by invite.', cta: 'See back-office tools', href: '/assistants-agencies' },
                  { key: 'referral', label: 'Refer drivers to real opportunities', sub: 'Send drivers to real openings. Any bonus: the recruiter pays it externally on their terms.', cta: 'Refer a driver', href: '/recruiters' },
                ].map((o) => (
                  <article key={o.key} data-testid={`money-door-${o.key}`} className="flex h-full flex-col rounded-2xl border p-4 lg:rounded-3xl lg:p-5" style={{ borderColor: NAVY_BORDER, background: NAVY_SURFACE }}>
                    <h3 className="text-[15px] font-black leading-snug text-white lg:text-base">{o.label}</h3>
                    <p className="mt-1 flex-1 text-[13px] leading-relaxed lg:text-sm" style={{ color: TEXT_MUTED }}>{o.sub}</p>
                    <Button type="button" data-testid={`money-door-cta-${o.key}`} onClick={() => navigate(o.href)} className="mt-3 min-h-[48px] w-full whitespace-normal rounded-xl font-bold" style={{ background: AMBER, color: CTA_INK }}>
                      {o.cta} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </article>
                ))}
              </div>
              <p className="mt-3 text-[13px] leading-relaxed lg:mt-4" style={{ color: TEXT_DIM }}>Starting is free where stated. Plans and tools can cost money later. No income is guaranteed.</p>
            </div>
          </div>
        </section>

        {/* 3 — Pick your seat: problem, benefit, entry price, real buttons */}
        <section id="audiences" className="scroll-mt-20 border-t" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="role-doors">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 lg:py-10">
            <div className="rounded-3xl border p-4 sm:p-6 lg:p-8" style={{ background: 'hsl(220, 20%, 10%)', borderColor: NAVY_BORDER }}>
              <div className="text-center">
                <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>Who are you here as?</p>
                <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">Pick your seat. See your tools first.</h2>
              </div>
              {/* Seat polish (Dec 21, 2026, Bert screenshot): equal-height
                  cards in every multi-column row (auto-rows-fr), aligned
                  icon/title/body/price/button zones, a real secondary
                  button on every card (Dispatch and Safety open their guide
                  sections, Dec 21, 2026, Bert), and fixed-height
                  full-width buttons so labels never wrap unevenly. Same
                  seats, truth, prices, labels, and destinations. */}
              <div className="mt-4 grid grid-cols-1 min-[480px]:grid-cols-2 min-[480px]:auto-rows-fr items-stretch gap-3 md:grid-cols-3 lg:mt-6 lg:gap-4 xl:grid-cols-5">
                {[
                  { key:'driver', icon:Truck, title:'Drivers & Owner-Operators', body:'Gross pay hides deadhead and expenses. Know what every load really makes, with loads, expenses, fuel, profit, real RPM, weekly closeouts, and work that fits your numbers.', entry:'Free to start. Pro $19.99/month optional.', cta:'Check a load free', action:scrollToCalculator, secondary:{ testid:'hero-path-find-work', label:'Find Work', action:()=>navigate('/find-work') } },
                  { key:'recruiter', icon:Users, title:'Recruiters & Carriers', body:'Good drivers get lost in texts and spreadsheets. Put your opportunities in front of drivers, work every inquiry from one queue, and coordinate assigned loads in Dispatch.', entry:'First active opportunity free. Plans $19 to $149/month.', cta:'See recruiting tools', action:()=>navigate('/recruiters'), secondary:{ testid:'hero-path-hire-drivers', label:'Add Recruiter Workspace', action:()=>navigate('/auth?mode=signup&intent=recruiter') } },
                  { key:'dispatch', icon:Radio, title:'Dispatchers', body:'Loads scattered across calls and chats slow everyone down. Assign loads to connected drivers from one board, on web or Telegram.', entry:'Included in the authorized company Dispatch workspace. Invite only.', cta:'Dispatcher sign in', action:()=>navigate('/auth?mode=login&next=%2Fdispatch'), secondary:{ testid:'hero-path-dispatch-guide', label:'How Dispatch works', action:()=>navigate('/recruiter/guide#dispatch') } },
                  { key:'safety', icon:ShieldCheck, title:'Safety Teams', body:'Expirations sneak up and cost money. Watch active loads and follow up alerts first, with expiry dates and status only.', entry:'Included with an authorized company workspace. Invite only.', cta:'Safety sign in', action:()=>navigate('/auth?mode=login&next=%2Fsafety'), secondary:{ testid:'hero-path-safety-guide', label:'How Safety works', action:()=>navigate('/recruiter/guide#safety') } },
                  { key:'support', icon:Building2, title:'Assistants & Agencies', body:'Driver paperwork piles up fast. Help drivers keep records, settlements, and bookkeeping straight for each client, kept clearly separated and only with driver approval.', entry:'Assistants free for up to 3 drivers by invite. Agency from $29/month.', cta:'See back-office tools', action:()=>navigate('/assistants-agencies'), secondary:{ testid:'hero-path-agency-pricing', label:'See Agency Plans', action:()=>navigate('/pricing?audience=agency') } },
                ].map((door) => (
                  <article key={door.key} data-testid={`role-door-${door.key}`} className={`flex h-full flex-col rounded-2xl lg:rounded-3xl border p-5 ${door.key === 'support' ? 'min-[480px]:col-span-2 md:col-span-2 xl:col-span-1' : ''}`} style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER, boxShadow: '0 18px 36px -28px rgba(0,0,0,0.9)' }}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border" style={{ borderColor: NAVY_BORDER, background: 'hsl(25, 95%, 53%, 0.10)' }}>
                      <door.icon className="h-5 w-5" style={{ color: AMBER_BRIGHT }} aria-hidden="true" />
                    </span>
                    <h3 className="mt-3 text-base font-black leading-snug text-white min-[480px]:min-h-[2.75rem]">{door.title}</h3>
                    <p className="mt-1.5 flex-1 text-sm leading-relaxed" style={{ color: TEXT_MUTED }}>{door.body}</p>
                    <div className="mt-auto pt-4">
                      <p className="border-t pt-3 text-[13px] font-bold leading-[1.45] min-[480px]:min-h-[4.35rem]" style={{ color: AMBER_BRIGHT, borderColor: NAVY_BORDER }}>{door.entry}</p>
                      <Button type="button" data-testid={`role-door-cta-${door.key}`} onClick={door.action} className="mt-3 h-[52px] min-h-[48px] w-full whitespace-normal rounded-xl px-2 text-sm font-bold leading-tight" style={{ background: AMBER, color: CTA_INK }}>{door.cta}</Button>
                      {'secondary' in door && door.secondary ? (
                        <Button type="button" variant="ghost" data-testid={door.secondary.testid} onClick={door.secondary.action} className="mt-2 h-[48px] min-h-[48px] w-full whitespace-normal rounded-xl border px-1 text-xs font-bold leading-tight tracking-tight" style={{ color: AMBER_BRIGHT, borderColor: NAVY_BORDER }}>{door.secondary.label}</Button>
                      ) : (
                        <div aria-hidden="true" data-testid={`role-door-secondary-spacer-${door.key}`} className="mt-2 hidden h-[48px] min-[480px]:block" />
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 4 — How the work connects */}
        <section
          className="border-t"
          style={{ borderColor: 'hsl(220, 16%, 14%)' }}
          data-testid="role-overview-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 lg:py-10">
            <div className="rounded-3xl border p-4 sm:p-6 lg:p-8" style={{ borderColor: NAVY_BORDER }}>
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
                Separate steps. Driver approval in between.
              </p>
              <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">
                How the work connects
              </h2>
              <p className="mt-2 max-w-2xl text-sm sm:text-base leading-relaxed lg:mt-3" style={{ color: TEXT_MUTED }}>
                Recruiting and load assignments are separate. Nothing moves without driver approval.
              </p>
              <ol className="mt-4 grid grid-cols-1 min-[560px]:grid-cols-2 items-stretch gap-3 lg:mt-6 lg:gap-4 lg:grid-cols-4">
                {[
                  { key: 'recruit', icon: Users, title: 'Recruiting', body: 'Companies post job opportunities and answer inquiries. Jobs, not freight assignments.' },
                  { key: 'connect', icon: UserCheck, title: 'Driver approves a connection', body: 'A driver separately accepts a company connection. Applying or joining Telegram does not grant one.' },
                  { key: 'assign', icon: Navigation, title: 'Authorized staff assign loads', body: 'Only authorized staff assign loads, and only for drivers connected to them.' },
                  { key: 'track', icon: Truck, title: 'Driver sees the load', body: 'Loads and status appear in the driver account. Telegram is optional, for authorized Dispatch users.' },
                ].map((step, i) => (
                  <li
                    key={step.key}
                    data-testid={`connect-step-${step.key}`}
                    className="relative flex h-full flex-col rounded-2xl border p-4 lg:p-5"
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
                    <span aria-hidden="true" className="mt-3 h-1 w-10 rounded-full lg:mt-4" style={{ background: AMBER }} />
                  </li>
                ))}
              </ol>
              <div className="mt-4 flex flex-wrap gap-2 lg:mt-6 lg:gap-3">
                <Button
                  type="button"
                  onClick={() => navigate('/recruiter/guide')}
                  className="min-h-[48px] h-auto w-full sm:w-auto whitespace-normal rounded-xl px-5 font-bold"
                  style={{ background: AMBER, color: CTA_INK }}
                  data-testid="connect-guide-cta"
                >
                  Read the Recruiter &amp; Dispatch guide <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  data-testid="connect-help-center-cta"
                  onClick={() => navigate('/docs')}
                  className="min-h-[48px] h-auto w-full sm:w-auto whitespace-normal rounded-xl border px-5 font-bold"
                  style={{ color: AMBER_BRIGHT, borderColor: NAVY_BORDER }}
                >
                  Open the Help Center
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* 5 — Trust and data control, company proof */}
        <section
          className="border-t"
          style={{ borderColor: 'hsl(220, 16%, 14%)' }}
          data-testid="trust-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 lg:py-10">
            <div
              className="rounded-3xl border p-4 sm:p-6 lg:p-8"
              style={{
                background: 'hsl(220, 20%, 10%)',
                borderColor: 'hsl(25, 95%, 53%, 0.4)',
                boxShadow: '0 24px 48px -28px hsl(25, 95%, 53%, 0.4)',
              }}
            >
              <div
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold mb-3"
                style={{ background: 'hsl(25, 95%, 53%, 0.12)', color: AMBER_BRIGHT }}
              >
                <Lock className="h-3.5 w-3.5" /> Your information, your call
              </div>
              <h2 className="text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white">
                Your data. Your decisions.
              </h2>
              <p className="mt-2 max-w-2xl text-sm sm:text-base leading-relaxed lg:mt-3" style={{ color: TEXT_MUTED }}>
                HaulTrackerPro is built on driver approval: company, assistant, and agency
                access is granted by the driver, limited to the permissions granted, and
                reviewable later.
              </p>
              <div className="mt-4 grid items-stretch gap-3 text-sm leading-relaxed sm:grid-cols-2 lg:mt-6 lg:gap-4" style={{ color: TEXT_MUTED }}>
                {[
                  { key: 'approval', title: 'Driver approval first', body: 'A driver approves a company connection before that company can coordinate authorized load assignments. Joining a Telegram group or installing the bot does not by itself grant any company Dispatch or driver-record permission.' },
                  { key: 'permissions', title: 'Assistant & agency permissions', body: 'A separate approval from company connections. Each driver chooses what an assistant or agency may help with, and can review that access later.' },
                  { key: 'roles', title: 'Invite-only company roles', body: 'Dispatch and Safety are authorized company workspaces, not open sign-ups. Only staff a company has authorized can assign loads or follow up on them.' },
                  { key: 'support', title: 'Guides and support', body: 'The Help Center and the step-by-step Guide explain every workspace in plain language before you start, and the feedback button inside your account reaches the team.' },
                ].map((card) => (
                  <div key={card.key} data-testid={`trust-card-${card.key}`} className="h-full rounded-2xl border p-4 lg:p-5" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
                    <p className="text-xs font-bold uppercase tracking-wider text-white">{card.title}</p>
                    <p className="mt-2 text-[13px] leading-relaxed lg:text-sm">{card.body}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-2 lg:mt-6 lg:gap-3">
                <Button
                  type="button"
                  data-testid="trust-help-center-cta"
                  onClick={() => navigate('/docs')}
                  className="min-h-[48px] h-auto w-full sm:w-auto whitespace-normal rounded-xl px-5 font-bold"
                  style={{ background: AMBER, color: CTA_INK }}
                >
                  Open the Help Center <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  data-testid="trust-guide-cta"
                  onClick={() => navigate('/how-to-use-haultrackerpro')}
                  className="min-h-[48px] h-auto w-full sm:w-auto whitespace-normal rounded-xl border px-5 font-bold"
                  style={{ color: AMBER_BRIGHT, borderColor: NAVY_BORDER }}
                >
                  Read the Guide
                </Button>
              </div>
              <p className="mt-4 text-[13px] leading-relaxed" style={{ color: TEXT_DIM }}>
                Service payments between drivers and assistants or agencies are arranged outside
                HaulTrackerPro. HaulTrackerPro does not process service payments.
              </p>
            </div>
          </div>
        </section>

        {/* 6 — Free Starter Kit */}
        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="home-starter-kit-section">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 lg:py-10">
            <div
              className="flex flex-col gap-3 rounded-3xl border p-4 sm:flex-row sm:items-stretch sm:justify-between sm:p-6 lg:gap-6 lg:p-8"
              style={{
                background: NAVY_SURFACE,
                borderColor: 'hsl(25, 95%, 53%, 0.55)',
                boxShadow: '0 24px 48px -24px hsl(25, 95%, 53%, 0.45)',
              }}
            >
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
                className="min-h-[52px] h-auto w-full shrink-0 whitespace-normal rounded-xl px-6 font-bold sm:w-64 sm:self-center"
                style={{ background: AMBER, color: CTA_INK }}
              >
                Get free Starter Kit <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </section>

        {/* 7 — More tools, non-duplicative */}
        <section
          className="border-t"
          style={{ borderColor: 'hsl(220, 16%, 14%)' }}
          data-testid="secondary-tools-section"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 lg:py-10">
            <div className="rounded-3xl border p-4 sm:p-6 lg:p-8" style={{ borderColor: NAVY_BORDER }}>
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEXT_DIM }}>
                Also inside HaulTrackerPro
              </p>
              <h2 className="mt-1 text-[22px] leading-tight sm:text-4xl font-black tracking-tight text-white lg:mt-2">
                More tools for your work
              </h2>
              <div className="mt-4 grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 lg:mt-6 lg:gap-4 xl:grid-cols-4">
                {[
                  { key: 'calculators', icon: Calculator, label: 'Calculators & Tools', body: 'Estimate load profit, cost per mile and fuel cost before you commit.', cta: 'Open calculators', href: '/trucking-load-profit-calculator' },
                  { key: 'reports', icon: BarChart3, label: 'Reports & Taxes', body: 'Weekly closeouts, expense categories and tax planning estimates.', cta: 'See reports', href: '/features#reports-exports' },
                  { key: 'resources', icon: BookOpen, label: 'Resources', body: 'Practical guides on expenses, contracts, RPM and running a trucking business.', cta: 'Browse resources', href: '/resources' },
                  { key: 'telegram', icon: Send, label: 'Dispatch & Telegram', body: 'Use Telegram for load updates where a company has authorized you for Dispatch.', cta: 'See Telegram setup', href: '/telegram' },
                ].map((s) => (
                  <article
                    key={s.key}
                    data-testid={`secondary-tool-${s.key}`}
                    className="flex h-full flex-col rounded-2xl border p-4 lg:p-5"
                    style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}
                  >
                    <span
                      className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg"
                      style={{ background: 'hsl(25, 95%, 53%, 0.14)', color: TEAL }}
                    >
                      <s.icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="mt-2.5 text-base font-bold text-white">{s.label}</h3>
                    <p className="mt-1 flex-1 text-sm leading-relaxed" style={{ color: TEXT_MUTED }}>{s.body}</p>
                    <Button
                      type="button"
                      variant="ghost"
                      data-testid={`secondary-tool-cta-${s.key}`}
                      onClick={() => navigate(s.href)}
                      className="mt-3 min-h-[48px] w-full whitespace-normal rounded-xl border text-sm font-bold"
                      style={{ color: AMBER_BRIGHT, borderColor: NAVY_BORDER }}
                    >
                      {s.cta} <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </article>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 8 — Blunt N Uncut: a separate product on its own site */}
        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="home-blunt-door">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 lg:py-10">
            <div
              className="flex flex-col gap-3 rounded-3xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-6 lg:gap-6 lg:p-8"
              style={{
                background: NAVY_SURFACE,
                borderColor: 'hsl(25, 95%, 53%, 0.4)',
                boxShadow: '0 24px 48px -28px hsl(25, 95%, 53%, 0.4)',
              }}
            >
              <div className="text-left max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEXT_DIM }}>A separate product and site</p>
                <h2 className="mt-1 text-lg sm:text-2xl font-black tracking-tight text-white lg:mt-2">Blunt N Uncut: read the deal before you sign.</h2>
                <p className="mt-2 text-sm leading-relaxed" style={{ color: TEXT_MUTED }}>
                  Contract and money truth, on its own site with its own free
                  Starter Pack and products. It is separate from HaulTrackerPro: no shared
                  account, no merged list.
                </p>
              </div>
              <a
                href="https://bluntnuncut.com"
                target="_blank"
                rel="noopener noreferrer"
                data-testid="home-blunt-link"
                className="inline-flex min-h-[52px] w-full shrink-0 items-center justify-center gap-2 rounded-xl border px-5 font-bold text-white hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-64"
                style={{ borderColor: NAVY_BORDER }}
              >
                Visit Blunt N Uncut <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </section>

        {/* 9 — Closing call to action */}
        <section className="border-t" style={{ borderColor: 'hsl(220, 16%, 14%)' }} data-testid="closing-cta">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 lg:py-10">
            <div
              className="rounded-3xl border px-4 py-6 text-center sm:px-10 lg:px-6 lg:py-12"
              style={{
                background: NAVY_SURFACE,
                borderColor: 'hsl(25, 95%, 53%, 0.55)',
                boxShadow: '0 24px 48px -24px hsl(25, 95%, 53%, 0.45)',
              }}
            >
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: TEAL }}>
                One platform. Every seat in trucking, driver-approved.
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
                  className="min-h-[52px] h-auto flex-1 whitespace-normal rounded-xl font-bold gap-2 px-3 sm:w-56 sm:flex-none lg:px-6"
                  style={{ background: AMBER, color: CTA_INK }}
                >
                  Start Free <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => navigate('/pricing')}
                  className="min-h-[52px] h-auto flex-1 whitespace-normal rounded-xl border font-bold px-3 sm:w-56 sm:flex-none"
                  style={{ color: AMBER_BRIGHT, borderColor: NAVY_BORDER }}
                >
                  See pricing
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
