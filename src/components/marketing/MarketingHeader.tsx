import { MARKETING } from '@/lib/marketingTokens';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { BookOpen, Menu, Truck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';

/**
 * Shared sticky header for public marketing pages
 * (Pricing, Features, Recruiters, Assistants & Agencies, etc.).
 *
 * Landing.tsx keeps its own bespoke nav because it carries two
 * audience-specific CTAs above the fold; everything else should
 * use this so links, CTA, and mobile menu stay consistent.
 */
const NAVY_BG = MARKETING.bg;
const NAVY_BORDER = MARKETING.border;
const AMBER = MARKETING.amber;
const CTA_INK = MARKETING.ctaInk;
const TEXT_MUTED = 'hsl(220, 10%, 70%)';

const NAV_LINKS: { label: string; href: string }[] = [
  { label: 'Find Work', href: '/find-work' },
  { label: 'Features', href: '/features' },
  { label: 'Pricing', href: '/pricing' },
  { label: 'For Recruiters', href: '/recruiters' },
  { label: 'Assistants & Agencies', href: '/assistants-agencies' },
  { label: 'Resources', href: '/resources' },
];


// Grouped phone menu (Dec 21, 2026): same links as before plus Guide,
// sorted Start here / Build a business / Explore, Sign In separate.
const MOBILE_NAV_GROUPS: { title: string; items: { label: string; href: string }[] }[] = [
  {
    title: 'Start here',
    items: [
      { label: 'Guide: How to use HaulTrackerPro', href: '/how-to-use-haultrackerpro' },
      { label: 'Find Work', href: '/find-work' },
      { label: 'Features', href: '/features' },
    ],
  },
  {
    title: 'Build a business',
    items: [
      { label: 'For Recruiters', href: '/recruiters' },
      { label: 'Assistants & Agencies', href: '/assistants-agencies' },
    ],
  },
  {
    title: 'Explore',
    items: [
      { label: 'Pricing', href: '/pricing' },
      { label: 'Resources', href: '/resources' },
      { label: 'FAQ', href: '/faq' },
    ],
  },
];

export interface MarketingHeaderProps {
  /** Optional override for the primary CTA on the right. */
  primaryCta?: { label: string; mobileLabel?: string; onClick: () => void };
}

export function MarketingHeader({ primaryCta }: MarketingHeaderProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  const cta = primaryCta ?? {
    label: 'Start Free',
    mobileLabel: 'Start Free',
    onClick: () => navigate('/auth?mode=signup'),
  };

  return (
    <nav
      data-testid="marketing-header"
      className="sticky top-0 z-50 border-b safe-area-top"
      style={{ background: NAVY_BG, borderColor: NAVY_BORDER }}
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

        {/* Desktop links */}
        <div className="hidden lg:flex items-center gap-1">
          {NAV_LINKS.map((item) => {
            const active = location.pathname === item.href;
            return (
              <Button
                key={item.href}
                variant="ghost"
                onClick={() => navigate(item.href)}
                className="min-h-[44px] text-sm px-3"
                style={{ color: active ? 'white' : TEXT_MUTED }}
              >
                {item.label}
              </Button>
            );
          })}
          <Button
            variant="ghost"
            data-testid="marketing-header-guide"
            onClick={() => navigate('/how-to-use-haultrackerpro')}
            className="min-h-[44px] rounded-xl border text-sm font-bold px-3"
            style={{ color: 'hsl(25, 100%, 62%)', borderColor: NAVY_BORDER }}
          >
            <BookOpen className="mr-1.5 h-4 w-4" aria-hidden="true" /> Guide
          </Button>
          <Button
            variant="ghost"
            onClick={() => navigate('/auth?mode=login')}
            className="min-h-[44px] text-sm px-3"
            style={{ color: TEXT_MUTED }}
          >
            Sign In
          </Button>
          <Button
            onClick={cta.onClick}
            className="min-h-[44px] text-sm font-bold rounded-xl px-5 ml-1 whitespace-nowrap"
            style={{ background: AMBER, color: CTA_INK }}
          >
            {cta.label}
          </Button>
        </div>

        {/* Mobile right side */}
        <div className="flex lg:hidden items-center gap-2">
          <Button
            onClick={cta.onClick}
            className="min-h-[44px] text-xs font-bold rounded-xl px-3 whitespace-nowrap"
            style={{ background: AMBER, color: CTA_INK }}
          >
            {cta.mobileLabel ?? cta.label}
          </Button>
          <button
            ref={menuButtonRef}
            data-testid="marketing-header-menu-button"
            onClick={() => setOpen((v) => !v)}
            className="flex h-11 w-11 items-center justify-center rounded-lg"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            aria-controls="marketing-mobile-menu"
            style={{ color: TEXT_MUTED }}
          >
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div
          id="marketing-mobile-menu"
          data-testid="marketing-header-mobile-menu"
          className="lg:hidden max-h-[calc(100dvh-4rem)] overflow-y-auto border-t"
          style={{ background: 'hsl(220, 20%, 10%)', borderColor: NAVY_BORDER }}
        >
          <div className="px-4 py-2">
            {MOBILE_NAV_GROUPS.map((group) => (
              <div key={group.title} className="border-b py-2 last:border-b-0" style={{ borderColor: NAVY_BORDER }}>
                <p className="px-3 pb-1 pt-1 text-[11px] font-black uppercase tracking-widest" style={{ color: 'hsl(25, 100%, 62%)' }}>
                  {group.title}
                </p>
                {group.items.map((item) => (
                  <button
                    key={item.href}
                    onClick={() => {
                      setOpen(false);
                      navigate(item.href);
                    }}
                    className="w-full min-h-[48px] text-left px-3 py-2 rounded-lg text-[15px] font-semibold text-white hover:bg-white/5"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ))}
            <button
              onClick={() => {
                setOpen(false);
                navigate('/auth?mode=login');
              }}
              className="mt-2 mb-2 w-full min-h-[48px] rounded-xl border px-3 py-2 text-left text-[15px] font-bold hover:bg-white/5"
              style={{ color: 'hsl(25, 100%, 62%)', borderColor: NAVY_BORDER }}
            >
              Sign In
            </button>
          </div>
        </div>
      )}
    </nav>
  );
}

export default MarketingHeader;
