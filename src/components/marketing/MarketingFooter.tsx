import { MARKETING } from '@/lib/marketingTokens';
import { ArrowRight, Shield, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  { title: 'Drivers', links: [
    { label: 'Start Free', href: '/auth?mode=signup&intent=driver' },
    { label: 'Find Work', href: '/find-work' },
    { label: 'Profit Calculator', href: '/trucking-load-profit-calculator' },
    { label: 'Starter Kit', href: '/starter-kit' },
    { label: 'Driver Pricing', href: '/pricing?audience=driver' },
  ]},
  { title: 'Recruiters & Carriers', links: [
    { label: 'For Recruiters', href: '/recruiters' },
    { label: 'Recruiter Features', href: '/recruiter/features' },
    { label: 'Recruiter Guide', href: '/recruiter/guide' },
    { label: 'Recruiter Pricing', href: '/pricing?audience=recruiter' },
    { label: 'Recruiter FAQ', href: '/recruiter/faq' },
  ]},
  { title: 'Company Operations', links: [
    { label: 'Dispatch Sign In', href: '/auth?mode=login&next=%2Fdispatch' },
    { label: 'Safety Sign In', href: '/auth?mode=login&next=%2Fsafety' },
    { label: 'Dispatch Guide', href: '/recruiter/guide#dispatch' },
    { label: 'Recruiter & Company Tools', href: '/recruiters' },
    { label: 'Help Center', href: '/docs' },
  ]},
  { title: 'Assistants & Agencies', links: [
    { label: 'Assistant & Agency Tools', href: '/assistants-agencies' },
    { label: 'Agency Pricing', href: '/pricing?audience=agency' },
    { label: 'Assistant Sign In', href: '/auth?mode=login&next=%2Fassistant' },
    { label: 'Agency Sign In', href: '/auth?mode=login&next=%2Fagency' },
    { label: 'Features', href: '/features' },
  ]},
  { title: 'Company', links: [
    { label: 'About', href: '/about' },
    { label: 'Resources', href: '/resources' },
    { label: 'Contact', href: '/contact' },
    { label: 'Status', href: '/status' },
    { label: 'Legal Center', href: '/legal' },
  ]},
];

export interface MarketingFooterProps { onLinkClick?: (href: string) => void; parityLinks?: boolean; }

export function MarketingFooter({ onLinkClick, parityLinks = true }: MarketingFooterProps = {}) {
  // Frontpage Option B (Dec 21, 2026, Bert): same footer setup on phone and
  // desktop. Every link column shows in full by default on both screens;
  // no tap-to-open columns. parityLinks kept for callers.
  // Premium footer polish (Dec 21, 2026, Bert): same 30 links and content
  // on phone and desktop, clearer brand row, aligned column headings,
  // roomy 44px link rows, and a clean legal row. Nothing removed.
  void parityLinks;
  return (
    <footer className="relative border-t pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:pb-[max(2.5rem,env(safe-area-inset-bottom))]" style={{ borderColor: MARKETING.border, background: 'radial-gradient(ellipse 90% 320px at 50% -80px, hsl(25, 95%, 53%, 0.10), transparent 70%), hsl(220, 20%, 6%)' }}>
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-px" style={{ background: 'linear-gradient(90deg, transparent, hsl(25, 95%, 53%, 0.65), transparent)' }} />
      <div className="mx-auto max-w-7xl px-5 sm:px-6 lg:px-8">
        {/* Brand row: stacked with equal full-width doors on phone,
            brand left and doors right on desktop. */}
        <div className="grid gap-5 border-b py-7 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-10 lg:py-10" style={{ borderColor: MARKETING.border }}>
          <div className="min-w-0">
            <Link to="/" aria-label="HaulTrackerPro home" className="inline-flex min-h-[48px] items-center gap-3 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <span className="flex h-11 w-11 lg:h-12 lg:w-12 shrink-0 items-center justify-center rounded-2xl border" style={{ borderColor: 'hsl(25, 95%, 53%, 0.45)', background: 'hsl(25, 95%, 53%, 0.10)' }}><Truck className="h-6 w-6" style={{ color: MARKETING.amber }} /></span>
              <span className="text-xl font-black tracking-tight text-white lg:text-2xl">HaulTrackerPro</span>
            </Link>
            <p className="mt-3 max-w-md text-sm leading-relaxed lg:text-[15px]" style={{ color: MARKETING.textMuted }}>One platform for drivers, recruiters, dispatch, safety, assistants, and agencies, connected by driver approval.</p>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:flex lg:shrink-0">
            <Link to="/auth?mode=signup" onClick={() => onLinkClick?.('/auth?mode=signup')} className="inline-flex h-[52px] min-h-[48px] items-center justify-center gap-2 rounded-xl px-5 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:min-w-[168px]" style={{ background: MARKETING.amber, color: MARKETING.ctaInk }}>Start Free <ArrowRight className="h-4 w-4 shrink-0" /></Link>
            <Link to="/auth?mode=login" className="inline-flex h-[52px] min-h-[48px] items-center justify-center rounded-xl border px-5 text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:min-w-[168px]" style={{ borderColor: MARKETING.borderStrong, background: MARKETING.surface }}>Sign In</Link>
          </div>
        </div>
        {/* Link columns: 2 on phone, 3 on tablet, all 5 in one aligned
            row on desktop. Every link shows on every screen. */}
        <nav aria-label="Footer" className="grid min-w-0 grid-cols-2 gap-x-6 gap-y-8 py-8 md:grid-cols-3 lg:grid-cols-5 lg:gap-x-8 lg:py-10">
          {COLUMNS.map((col) => (
            <div key={col.title} className="min-w-0">
              <p className="flex min-h-[2.5rem] items-start gap-2 text-xs font-black uppercase leading-tight tracking-[0.12em] text-white xl:min-h-[1.25rem]">
                <span aria-hidden="true" className="mt-0.5 h-4 w-1 shrink-0 rounded-full" style={{ background: MARKETING.amber }} />
                <span className="min-w-0">{col.title}</span>
              </p>
              <div className="mt-2 flex flex-col border-t pt-1" style={{ borderColor: MARKETING.border }}>
                {col.links.map((link) => (
                  <Link key={`${col.title}-${link.label}`} to={link.href} onClick={() => onLinkClick?.(link.href)} className="-mx-2.5 flex min-h-[44px] min-w-0 items-center rounded-lg px-2.5 text-sm leading-snug [overflow-wrap:anywhere] transition-colors hover:bg-white/5 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ color: MARKETING.textMuted }}>{link.label}</Link>
                ))}
              </div>
            </div>
          ))}
        </nav>
        {/* Legal row: copyright and legal doors on one line, the verify
            note on its own line so nothing is crammed. */}
        <div className="border-t py-6 lg:py-7" style={{ borderColor: MARKETING.border }}>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <Shield className="h-4 w-4 shrink-0" style={{ color: MARKETING.amber }} />
              <span className="text-[13px] font-semibold leading-relaxed" style={{ color: MARKETING.textMuted }}>© {new Date().getFullYear()} HaulTrackerPro.<span> All rights reserved.</span></span>
            </div>
            <div className="flex shrink-0 gap-2.5">
              <Link className="inline-flex min-h-[44px] items-center rounded-xl border px-4 text-[13px] font-bold hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ borderColor: MARKETING.borderStrong, color: MARKETING.textMuted }} to="/terms">Terms</Link>
              <Link className="inline-flex min-h-[44px] items-center rounded-xl border px-4 text-[13px] font-bold hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ borderColor: MARKETING.borderStrong, color: MARKETING.textMuted }} to="/privacy">Privacy</Link>
            </div>
          </div>
          <p className="mt-3 text-xs leading-relaxed" style={{ color: MARKETING.footerDim }}>Driver approval controls every connection. Always verify financial and tax information.</p>
        </div>
      </div>
    </footer>
  );
}
export default MarketingFooter;
