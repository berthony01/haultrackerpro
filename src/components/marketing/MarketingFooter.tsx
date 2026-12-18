import { MARKETING } from '@/lib/marketingTokens';
import { ArrowRight, Shield, TrendingUp, Truck } from 'lucide-react';

/**
 * Shared public footer for every marketing page, homepage included.
 * Mobile layout (Bert, Dec 17, 2026): brand block first, then the four
 * link groups as bordered panels in a clean 2-column grid so uneven
 * group heights look intentional instead of ragged, 44px tap targets,
 * and a stacked left-aligned bottom bar. Desktop keeps the wide
 * brand-plus-four-columns row. No horizontal overflow at 320px:
 * panels and links are min-w-0 and long labels wrap inside their tap
 * target instead of pushing the grid wider.
 */
const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: 'Product',
    links: [
      { label: 'Features', href: '/features' },
      { label: 'Pricing', href: '/pricing' },
      { label: 'FAQ', href: '/faq' },
    ],
  },
  {
    title: 'Drivers',
    links: [
      { label: 'Start Free', href: '/auth?mode=signup' },
      { label: 'Find Work', href: '/find-work' },
      { label: 'Profit Calculator', href: '/trucking-load-profit-calculator' },
      { label: 'Cost Per Mile', href: '/trucking-cost-per-mile' },
      { label: 'Tax Deductions', href: '/truck-driver-tax-deductions' },
      { label: 'Starter Kit', href: '/starter-kit' },
    ],
  },
  {
    title: 'Recruiters',
    links: [
      { label: 'For Recruiters', href: '/recruiters' },
      { label: 'Recruiter Features', href: '/recruiter/features' },
      { label: 'Recruiter FAQ', href: '/recruiter/faq' },
      { label: 'Recruiter Guide', href: '/recruiter/guide' },
      { label: 'Assistants & Agencies', href: '/assistants-agencies' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'About', href: '/about' },
      { label: 'Resources', href: '/resources' },
      { label: 'Help Center', href: '/docs' },
      { label: 'Contact', href: '/contact' },
      { label: 'Legal Center', href: '/legal' },
      { label: 'Terms', href: '/terms' },
      { label: 'Privacy', href: '/privacy' },
    ],
  },
];

export interface MarketingFooterProps {
  /** Optional click hook, e.g. homepage Starter Kit analytics. */
  onLinkClick?: (href: string) => void;
}

export function MarketingFooter({ onLinkClick }: MarketingFooterProps = {}) {
  return (
    <footer
      className="border-t pt-10 pb-[max(2.5rem,env(safe-area-inset-bottom))]"
      style={{ borderColor: MARKETING.border, background: 'hsl(220, 20%, 6%)' }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,2.65fr)] lg:gap-12">
          {/* Brand block */}
          <div className="min-w-0">
            <a
              href="/"
              aria-label="HaulTrackerPro home"
              className="inline-flex min-h-[44px] items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                style={{ borderColor: MARKETING.borderStrong, background: MARKETING.surface }}
              >
                <Truck className="h-5 w-5" style={{ color: MARKETING.amber }} />
              </span>
              <span className="text-lg font-black tracking-tight text-white">HaulTrackerPro</span>
            </a>
            <p className="mt-3 max-w-sm text-sm leading-relaxed" style={{ color: MARKETING.textMuted }}>
              Built by a working truck driver. Gross pay is not profit, so know
              what every load really makes.
            </p>
            <a
              href="/auth?mode=signup"
              onClick={() => onLinkClick?.('/auth?mode=signup')}
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              style={{ background: MARKETING.amber, color: MARKETING.ctaInk }}
            >
              Start Free <ArrowRight className="h-4 w-4" />
            </a>
            <p className="mt-2.5 text-xs" style={{ color: MARKETING.footerDim }}>
              Free to start. No card required.
            </p>
          </div>

          {/* Link groups: 2-column panels on phones, plain columns on desktop */}
          <nav
            aria-label="Footer"
            className="grid min-w-0 grid-cols-2 items-stretch gap-3 sm:gap-4 lg:grid-cols-4 lg:gap-5"
          >
            {COLUMNS.map((col) => (
              <div
                key={col.title}
                className="flex h-full min-w-0 flex-col rounded-2xl border bg-[hsl(220,20%,10%)] p-4 sm:p-5"
                style={{ borderColor: MARKETING.border }}
              >
                <p
                  className="mb-1.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider"
                  style={{ color: MARKETING.footerDim }}
                >
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-1 shrink-0 rounded-full"
                    style={{ background: MARKETING.amber }}
                  />
                  {col.title}
                </p>
                <div className="flex flex-1 flex-col justify-evenly">
                  {col.links.map((link) => (
                    <a
                      key={link.href}
                      href={link.href}
                      onClick={() => onLinkClick?.(link.href)}
                      className="flex min-h-[44px] min-w-0 items-center rounded-md py-1 text-sm leading-snug [overflow-wrap:anywhere] hover:text-white hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      style={{ color: MARKETING.textMuted }}
                    >
                      {link.label}
                    </a>
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Bottom bar: stacked on phones, split row from sm up */}
        <div
          className="mt-10 flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between"
          style={{ borderColor: MARKETING.border }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <Shield className="h-4 w-4 shrink-0" style={{ color: MARKETING.footerDim }} />
            <span className="text-xs leading-relaxed" style={{ color: MARKETING.footerDim }}>
              © {new Date().getFullYear()} HaulTrackerPro. All rights reserved.
            </span>
          </div>
          <div
            className="flex min-w-0 items-start gap-1.5 text-xs leading-relaxed sm:max-w-md sm:items-center sm:text-right"
            style={{ color: MARKETING.footerDim }}
          >
            <TrendingUp className="mt-0.5 h-3.5 w-3.5 shrink-0 sm:mt-0" />
            <span>Tracking tools only, always verify financial and tax information.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export default MarketingFooter;
