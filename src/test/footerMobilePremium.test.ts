// Footer mobile premium fix (Bert, Dec 17, 2026): the footer on a cell
// phone did not look right. Shared MarketingFooter now leads with a brand
// block, groups links as 2-column panels on phones with 44px tap targets,
// stacks the bottom bar, and cannot overflow at 320px. The homepage uses
// the shared footer instead of its old inline copy, keeping Starter Kit
// click tracking. Small page footers get the same tap-target/contrast fix.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const footer = read('src/components/marketing/MarketingFooter.tsx');

describe('shared footer mobile layout', () => {
  it('keeps every grouped link', () => {
    for (const href of [
      '/features', '/pricing?audience=driver', '/pricing?audience=recruiter', '/pricing?audience=agency',
      '/auth?mode=signup&intent=driver', '/find-work', '/trucking-load-profit-calculator', '/starter-kit',
      '/recruiters', '/recruiter/features', '/recruiter/faq', '/recruiter/guide',
      '/assistants-agencies',
      '/about', '/resources', '/docs', '/contact', '/legal',
    ]) {
      expect(footer).toContain(`href: '${href}'`);
    }
    for (const title of ['Drivers', 'Recruiters & Carriers', 'Company Operations', 'Assistants & Agencies', 'Company']) {
      expect(footer).toContain(`title: '${title}'`);
    }
  });

  it('has a brand block with honest copy and a Start Free door', () => {
    expect(footer).toContain('HaulTrackerPro');
    // Company voice update Dec 21, 2026 (Bert frontpage redesign): personal
    // driver line removed from the footer brand block.
    expect(footer).not.toContain('Built by a working truck driver');
    expect(footer).toContain('One platform for drivers, recruiters, dispatch, safety, assistants, and agencies');
    expect(footer).toContain('connected by driver approval');
    expect(footer).toContain('MARKETING.ctaInk');
  });

  it('is a clean 2-column plain grid on phones, 5 columns on desktop', () => {
    // Premium footer polish Dec 21, 2026 (Bert): all 5 columns line up in
    // one row from lg (1024) instead of only xl, same links both screens.
    expect(footer).toContain('grid-cols-2');
    expect(footer).toContain('md:grid-cols-3');
    expect(footer).toContain('lg:grid-cols-5');
    expect(footer).not.toContain('justify-evenly');
  });

  it('cannot overflow at 320px and links are real tap targets', () => {
    expect(footer).toContain('min-w-0');
    expect(footer).toContain('[overflow-wrap:anywhere]');
    expect(footer).toContain('min-h-[44px]');
    expect(footer).not.toContain('min-h-[40px]');
  });

  it('keeps the bottom bar on one wrapped row on phones with safe-area padding', () => {
    // Premium footer polish Dec 21, 2026 (Bert): copyright and Terms/Privacy
    // doors share one wrapped row, verify note on its own line below.
    expect(footer).toContain('flex flex-wrap items-center justify-between');
    expect(footer).toContain('env(safe-area-inset-bottom)');
    expect(footer).toContain('All rights reserved');
    expect(footer).toContain('Always verify financial and tax information');
  });

  it('uses AA footer tokens, no low-contrast fine print', () => {
    expect(footer).toContain('MARKETING.footerDim');
    expect(footer).not.toContain('hsl(220, 10%, 40%)');
    expect(footer).not.toContain('hsl(220, 10%, 45%)');
    expect(footer).not.toContain('hsl(220, 10%, 50%)');
  });
});

describe('homepage and small footers', () => {
  it('homepage renders the shared footer and keeps Starter Kit tracking', () => {
    const landing = read('src/pages/Landing.tsx');
    expect(landing).toContain('<MarketingFooter');
    expect(landing).toContain("trackStarterKitCTAClicked('footer')");
    // The old inline duplicate footer is gone.
    expect(landing).not.toContain("title: 'Recruiters'");
  });

  it('small page footers have 44px targets and AA link color', () => {
    for (const p of [
      'src/pages/StarterKit.tsx',
      'src/pages/StarterKitThanks.tsx',
      'src/pages/comparisons/_ComparisonShell.tsx',
      'src/pages/recruiter/RecruiterFeatures.tsx',
    ]) {
      const src = read(p);
      expect(src).toContain('min-h-[44px]');
      expect(src).not.toContain("color: 'hsl(220, 10%, 45%)'");
      expect(src).not.toContain("color: 'hsl(220, 10%, 50%)'");
    }
  });
});
