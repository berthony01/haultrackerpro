import { MARKETING } from '@/lib/marketingTokens';
import { ArrowRight, Shield, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState } from 'react';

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
  // Public-pages parity: same key links on phone and desktop; phone collapses
  // each column behind its title instead of deleting columns or links.
  const [openCols, setOpenCols] = useState<Record<string, boolean>>({});
  return (
    <footer className="border-t pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-[max(2.5rem,env(safe-area-inset-bottom))]" style={{ borderColor: MARKETING.border, background: 'hsl(220, 20%, 6%)' }}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className={`flex flex-row flex-wrap items-center justify-between gap-2 border-b lg:gap-6 lg:py-10 lg:items-end ${parityLinks ? 'py-2' : 'py-3 gap-3'}`} style={{ borderColor: MARKETING.border }}>
          <div className="min-w-0">
            <Link to="/" aria-label="HaulTrackerPro home" className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
              <span className="flex h-8 w-8 lg:h-10 lg:w-10 shrink-0 items-center justify-center rounded-xl border" style={{ borderColor: MARKETING.borderStrong, background: MARKETING.surface }}><Truck className="h-5 w-5" style={{ color: MARKETING.amber }} /></span>
              <span className="text-sm lg:text-lg font-black tracking-tight text-white">HaulTrackerPro</span>
            </Link>
            <p className={`mt-2 max-w-xl text-xs leading-relaxed lg:mt-3 lg:text-sm ${parityLinks ? 'block' : 'hidden lg:block'}`} style={{ color: MARKETING.textMuted }}>Built by a working truck driver. Drivers, recruiters, dispatch, safety, assistants, and agencies, connected by driver approval.</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2 lg:gap-3">
            <Link to="/auth?mode=signup" onClick={() => onLinkClick?.('/auth?mode=signup')} className="inline-flex min-h-[44px] lg:min-h-[48px] items-center gap-1.5 lg:gap-2 rounded-xl px-3 lg:px-5 text-xs lg:text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" style={{ background: MARKETING.amber, color: MARKETING.ctaInk }}>Start Free <ArrowRight className="h-4 w-4" /></Link>
            <Link to="/auth?mode=login" className={`${parityLinks ? 'inline-flex' : 'hidden lg:inline-flex'} min-h-[44px] lg:min-h-[48px] items-center rounded-xl border px-3 lg:px-5 text-xs lg:text-sm font-bold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`} style={{ borderColor: MARKETING.borderStrong }}>Sign In</Link>
          </div>
        </div>
        <nav aria-label="Footer" className={`grid min-w-0 grid-cols-2 gap-x-6 py-3 lg:gap-y-10 lg:py-10 md:grid-cols-3 xl:grid-cols-5 ${parityLinks ? 'gap-y-0.5 py-2' : 'gap-y-4 py-4'}`}>
          {COLUMNS.map((col) => (
            <div key={col.title} className={`min-w-0 ${parityLinks || col.title === 'Drivers' || col.title === 'Company' ? '' : 'hidden lg:block'}`}>
              {parityLinks ? (
                <button type="button" aria-expanded={!!openCols[col.title]} onClick={() => setOpenCols((prev) => ({ ...prev, [col.title]: !prev[col.title] }))} className="flex min-h-[44px] w-full items-center justify-between gap-2 text-left text-xs font-bold uppercase tracking-wider focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:pointer-events-none" style={{ color: MARKETING.footerDim }}>
                  <span>{col.title}</span>
                  <span aria-hidden="true" className="lg:hidden">{openCols[col.title] ? '−' : '+'}</span>
                </button>
              ) : (
                <p className="text-xs font-bold uppercase tracking-wider" style={{ color: MARKETING.footerDim }}>{col.title}</p>
              )}
              <div className={`mt-1 flex-col lg:mt-3 ${parityLinks ? `${openCols[col.title] ? 'flex' : 'hidden'} lg:flex` : 'flex'}`}>
                {col.links.map((link, i) => (
                  <Link key={`${col.title}-${link.label}`} to={link.href} onClick={() => onLinkClick?.(link.href)} className={`${!parityLinks && i >= 3 ? 'hidden lg:flex' : 'flex'} min-h-[44px] min-w-0 items-center text-sm leading-snug [overflow-wrap:anywhere] hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary`} style={{ color: MARKETING.textMuted }}>{link.label}</Link>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="flex flex-row flex-wrap items-center gap-x-3 gap-y-0 border-t pt-0 lg:gap-3 lg:pt-5 lg:justify-between" style={{ borderColor: MARKETING.border }}>
          <div className="flex min-w-0 items-center gap-2"><Shield className="h-4 w-4 shrink-0" style={{ color: MARKETING.footerDim }} /><span className="text-xs leading-relaxed" style={{ color: MARKETING.footerDim }}>© {new Date().getFullYear()} HaulTrackerPro.<span className={parityLinks ? 'inline' : 'hidden lg:inline'}> All rights reserved.</span></span></div>
          <div className="flex flex-wrap gap-x-4 lg:gap-x-5 gap-y-2 text-xs" style={{ color: MARKETING.footerDim }}>
            <Link className="inline-flex min-h-[44px] items-center hover:text-white" to="/terms">Terms</Link>
            <Link className="inline-flex min-h-[44px] items-center hover:text-white" to="/privacy">Privacy</Link>
            <span className={`${parityLinks ? 'inline-flex' : 'hidden lg:inline-flex'} min-h-[44px] items-center`}>Driver approval controls every connection. Always verify financial and tax information.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
export default MarketingFooter;
