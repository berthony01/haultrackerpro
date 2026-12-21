import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');

describe('mobile public pages value-first cut (phase 2)', () => {
  it('home: opportunity strip truthful, repeats desktop-only', () => {
    const s = src('pages/Landing.tsx');
    expect(s).toContain('data-testid="mobile-opportunity-strip"');
    expect(s).toContain('Start a recruiting business');
    expect(s).toContain('Driver-assistant or bookkeeping business');
    expect(s).toContain('recruiter pays it externally');
    expect(s).toContain('No income is guaranteed');
    for (const tid of ['how-it-works-section', 'hero-audience-paths', 'role-overview-section', 'secondary-tools-section', 'trust-section', 'home-blunt-door']) {
      const i = s.indexOf(`data-testid="${tid}"`);
      expect(s.slice(Math.max(0, i - 300), i)).toContain('hidden');
    }
  });
  it('pricing: role chips row, descriptions and story desktop-only, price first', () => {
    const s = src('pages/Pricing.tsx');
    expect(s).toContain('flex-row items-stretch');
    expect(s).toContain('hidden max-w-5xl px-4 pb-10 lg:block');
    expect(s).toContain('id="driver-plans"');
  });
  it('features: collapsed categories on phone, desktop grid preserved', () => {
    const s = src('pages/Features.tsx');
    expect(s).toContain('data-testid="features-mobile-categories"');
    expect(s).toContain('<details');
    expect(s).not.toContain('<details open');
    expect(s).toContain('hidden max-w-6xl space-y-6');
  });
  it('auth: capability chips above form on phone', () => {
    const s = src('pages/Auth.tsx');
    expect(s).toContain('<aside className="order-1');
    expect(s).toContain('grid grid-cols-4 gap-1.5 lg:grid-cols-2');
    expect(s).toContain('hidden text-xs leading-snug lg:block');
  });
  it('calculator: tool first, explanation desktop-only', () => {
    const s = src('pages/TruckingLoadProfitCalculator.tsx');
    expect(s.indexOf('LoadProfitCalculatorCard')).toBeLessThan(s.indexOf('Example Calculation'));
    expect(s).toContain('hidden space-y-3 lg:block');
  });
  it('footer compact on phone, all columns on desktop', () => {
    const s = src('components/marketing/MarketingFooter.tsx');
    expect(s).toContain("col.title === 'Drivers' || col.title === 'Company'");
    expect(s).toContain('hidden lg:block');
  });
});
