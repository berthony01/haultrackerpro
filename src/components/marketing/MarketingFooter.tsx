import { MARKETING } from '@/lib/marketingTokens';
import { Shield, TrendingUp } from 'lucide-react';

/**
 * Shared public footer. Canonical link set mirrors the homepage footer
 * (Landing.tsx) so every public page shows the same grouped links.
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
      { label: 'Profit Calculator', href: '/trucking-profit-calculator' },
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

export function MarketingFooter() {
  return (
    <footer
      className="border-t py-10"
      style={{ borderColor: MARKETING.border, background: 'hsl(220, 20%, 6%)' }}
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-8">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <p
                className="text-xs font-bold uppercase tracking-wider mb-3"
                style={{ color: MARKETING.footerDim }}
              >
                {col.title}
              </p>
              <div className="space-y-1.5">
                {col.links.map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    className="flex min-h-[44px] items-center rounded text-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    style={{ color: 'hsl(220, 10%, 65%)' }}
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div
          className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t"
          style={{ borderColor: MARKETING.border }}
        >
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4" style={{ color: MARKETING.footerDim }} />
            <span className="text-xs" style={{ color: MARKETING.footerDim }}>
              © {new Date().getFullYear()} HaulTrackerPro. All rights reserved.
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-xs" style={{ color: MARKETING.footerDim }}>
            <TrendingUp className="h-3 w-3" /> Tracking tools only, always verify financial and tax information.
          </div>
        </div>
      </div>
    </footer>
  );
}

export default MarketingFooter;
