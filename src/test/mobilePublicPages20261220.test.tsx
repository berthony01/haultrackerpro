import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');

describe('mobile public pages value-first cut (phase 2)', () => {
  it('home: one story both screens since Dec 21 parity (supersedes phone-only cut)', () => {
    const s = src('pages/Landing.tsx');
    expect(s).toContain('data-testid="money-doors"');
    expect(s).not.toContain('mobile-opportunity-strip');
    expect(s).toContain('Start a recruiting business');
    expect(s).toContain('Driver-assistant or bookkeeping business');
    expect(s).toContain('recruiter pays it externally');
    expect(s).toContain('No income is guaranteed');
    // Option B: no chapter hidden by width and no phone Show toggles.
    expect(s).not.toContain('hidden border-t lg:block');
    expect(s).not.toContain('hidden lg:block border-t');
    for (const tid of ['sample-toggle', 'trust-toggle', 'find-work-toggle', 'audience-toggle', 'tools-toggle', 'blunt-toggle']) {
      expect(s).not.toContain(`testid="${tid}"`);
    }
  });
  it('pricing: role chips row, same story both screens since Dec 21 parity, price first', () => {
    const s = src('pages/Pricing.tsx');
    expect(s).toContain('flex-row items-stretch');
    expect(s).toContain('pricing-plan-story-toggle');
    expect(s).not.toContain('hidden lg:block');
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
  it('calculator: tool first, explanation collapses on phone since Dec 21 parity', () => {
    const s = src('pages/TruckingLoadProfitCalculator.tsx');
    expect(s.indexOf('LoadProfitCalculatorCard')).toBeLessThan(s.indexOf('Example Calculation'));
    expect(s).toContain('calculator-example-toggle');
    expect(s).not.toContain('hidden space-y-3 lg:block');
  });
  it('footer links show in full on both screens, never collapse or delete (Option B)', () => {
    const s = src('components/marketing/MarketingFooter.tsx');
    expect(s).toContain('parityLinks');
    expect(s).not.toContain('openCols');
    expect(s).not.toContain('aria-expanded');
    expect(s).toContain('grid-cols-2');
    // Premium footer polish Dec 21, 2026: 5 columns from lg, same links.
    expect(s).toContain('lg:grid-cols-5');
  });
});
