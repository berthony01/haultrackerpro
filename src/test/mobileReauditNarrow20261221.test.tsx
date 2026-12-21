import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');

describe('mobile re-audit narrow fix (Dec 21 2026, f8fdc63)', () => {
  it('driver: money first, notices strip inside Money Alerts block 3', () => {
    const dash = src('components/DashboardView.tsx');
    const b1 = dash.indexOf('data-mobile-home-block="1-money-verdict"');
    const b3 = dash.indexOf('data-mobile-home-block="3-money-alerts"');
    const notices = dash.indexOf('{mobileNotices}', b3);
    const b4 = dash.indexOf('data-mobile-home-block="4-recent-loads"');
    expect(b1).toBeGreaterThan(-1);
    expect(b3).toBeGreaterThan(b1);
    expect(notices).toBeGreaterThan(b3);
    expect(notices).toBeLessThan(b4);
    // exactly one block-3 marker
    expect(dash.match(/data-mobile-home-block="3-money-alerts"/g)).toHaveLength(1);
    // desktop grant slot preserved, mobile grant not above money
    expect(dash).toContain('data-testid="driver-grant-slot" className="hidden lg:block"');
  });

  it('driver: connection + grant live in the same notices strip', () => {
    const index = src('pages/Index.tsx');
    const strip = index.indexOf('data-testid="driver-notices-strip"');
    const stripEnd = index.indexOf('</details>', strip);
    const inside = index.slice(strip, stripEnd);
    expect(inside).toContain('<DriverCompanyConnectionNotice />');
    expect(inside).toContain('data-testid="driver-grant-strip-slot"');
    expect(inside).toContain('<DriverProGrantCard />');
    expect(inside).toContain('Company requests, free Pro month, reminders, contracts, and more.');
    // strip is passed into DashboardView, not rendered above it
    expect(index.indexOf('mobileNotices=')).toBeGreaterThan(index.indexOf('<DashboardView'));
    expect(strip).toBeGreaterThan(index.indexOf('<DashboardView'));
    // desktop connection notice preserved at top
    expect(index).toContain('<div className="hidden lg:block"><Suspense fallback={null}><DriverCompanyConnectionNotice /></Suspense></div>');
    // assistant view never gets connection/grant in the strip
    expect(inside).toContain("effectiveRole === 'driver' && !isActingAsAssistant");
    expect(inside).toContain('{!isActingAsAssistant && (');
  });

  it('docs: compact mobile rows, desktop sizes preserved', () => {
    const s = src('pages/Docs.tsx');
    expect(s).toContain('p-2.5 pb-2.5 lg:p-6 lg:pb-3');
    expect(s).toContain('text-sm leading-snug lg:text-base');
    expect(s).toContain('grid grid-cols-1 gap-1.5 lg:grid-cols-3 lg:gap-4');
    expect(s).toContain('hidden text-sm leading-relaxed lg:block');
    expect(s).toContain('min-h-[44px] items-center gap-2');
  });

  it('footer: shorter on phone, full desktop footer preserved', () => {
    // Superseded Dec 21, 2026: Option B shows every footer column in full
    // on both screens (no hidden columns), then the premium footer polish
    // (Bert) gave it a brand row, aligned grouped columns, and a clean
    // legal row with the same 30 links on phone and desktop.
    const s = src('components/marketing/MarketingFooter.tsx');
    expect(s).toContain('pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:pb-[max(2.5rem,env(safe-area-inset-bottom))]');
    expect(s).toContain('grid-cols-2');
    expect(s).toContain('lg:grid-cols-5');
    expect(s).toContain('All rights reserved.');
    expect(s).not.toContain('hidden lg:flex');
    expect(s).toContain('min-h-[44px] min-w-0 items-center');
  });

  it('auth: capability labels 12px, legal links 44px targets', () => {
    const s = src('pages/Auth.tsx');
    expect(s).toContain('font-bold text-xs leading-tight lg:text-sm text-white');
    expect(s).not.toContain('text-[10px]');
    expect(s).toContain('<a href="/terms" className="inline-flex min-h-[44px] items-center px-1');
    expect(s).toContain('<a href="/privacy" className="inline-flex min-h-[44px] items-center px-1');
  });

  it('guide tells the new phone truth', () => {
    const g = src('pages/HowToUseHaulTrackerPro.tsx');
    expect(g).toContain('Your money comes first: inside the Money Alerts block, below the alerts, one Notices & next steps strip');
    expect(g).toContain('company connection request and a free Driver Pro month claim when you have one');
    expect(g).not.toContain('sits right by that strip before your money blocks');
  });
});
