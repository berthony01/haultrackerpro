import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');

describe('public pages parity + less crowded (Dec 21, 2026)', () => {
  it('shared collapse: 48px tap, aria-expanded/controls, desktop full', () => {
    const s = src('components/marketing/PublicCollapse.tsx');
    expect(s).toContain('min-h-[48px]');
    expect(s).toContain('aria-expanded={open}');
    expect(s).toContain('aria-controls={id}');
    expect(s).toContain("lg:hidden");
    expect(s).toContain("'hidden'} lg:block");
  });

  it('pricing: same story both screens, detail collapses, prices unchanged', () => {
    const s = src('pages/Pricing.tsx');
    expect(s).not.toContain('hidden lg:block');
    for (const tid of ['pricing-plan-story-toggle', 'pricing-free-features-toggle', 'pricing-why-pro-toggle']) {
      expect(s).toContain(`testid="${tid}"`);
    }
    expect(s).toContain('Why Go');
    expect(s).toContain('View full Driver Free vs Pro comparison');
    expect(s).toContain('Ready to run your trucking business with clearer numbers?');
    expect(s).toContain('Dispatchers and safety staff join by invitation');
    // Pricing/payment untouched markers
    expect(s).toContain("annual ? '14.99' : '19.99'");
    expect(s).toContain("price: '$19'");
    expect(s).toContain('create-checkout');
  });

  it('recruiters + assistants: limits and detail on both screens', () => {
    const r = src('pages/Recruiters.tsx');
    expect(r).toContain('no job or income is guaranteed');
    expect(r).toContain('{w.desc}');
    expect(r).not.toContain('hidden text-sm leading-relaxed lg:block');
    expect(r).toContain('recruiters-why-toggle');
    const a = src('pages/AssistantsAgencies.tsx');
    expect(a).toContain('assistants-manage-toggle');
    expect(a).toContain('What you can help manage');
    expect(a).not.toContain('hidden h-full rounded-3xl');
    expect(a).toContain('Agency Starter is $29/month');
  });

  it('features/docs/faq: stats, role doors, descriptions, heading present', () => {
    const f = src('pages/Features.tsx');
    expect(f).toContain('grid grid-cols-2 gap-2 lg:mt-10');
    expect(f).toContain('Want a deeper breakdown?');
    expect(f).not.toContain('mx-auto hidden px-4');
    // Audit FAIL fix: both category intros come from one shared source and
    // render in the phone details and the desktop grid (2 render sites).
    expect(f).toContain('const CATEGORY_INTROS');
    expect(f).toContain('private operating system for trucking back-office services');
    expect(f).toContain('does not replace reading the full agreement or speaking with a qualified attorney');
    expect(f.split('CATEGORY_INTROS[cat.category]').length - 1).toBeGreaterThanOrEqual(2);
    // Phone category titles are real headings, same outline as desktop.
    expect(f).toContain('<h2 className="text-sm font-black text-white">{cat.category}</h2>');
    expect(f).toContain('<h3 className="inline text-sm font-bold text-white">{f.title}</h3>');
    const d = src('pages/Docs.tsx');
    expect(d).toContain('{entry.description}');
    expect(d).not.toContain('hidden text-sm leading-relaxed lg:block');
    expect(d).toContain('docs-${cat}-toggle');
    const q = src('pages/FAQ.tsx');
    expect(q).toContain('data-testid="faq-show-all"');
    expect(q).not.toContain('hidden text-2xl font-black');
  });

  it('auth + calculator: choice meaning and explanation collapse, not delete', () => {
    const a = src('pages/Auth.tsx');
    expect(a).toContain('Choose how you want to start.');
    expect(a).toContain('testid="auth-who-toggle"');
    expect(a).toContain('{c.blurb}');
    const c = src('pages/TruckingLoadProfitCalculator.tsx');
    expect(c.indexOf('LoadProfitCalculatorCard')).toBeLessThan(c.indexOf('Example Calculation'));
    for (const tid of ['calculator-example-toggle', 'calculator-why-toggle', 'calculator-related-toggle']) {
      expect(c).toContain(`testid="${tid}"`);
    }
    expect(c).not.toContain('hidden space-y-3 lg:block');
    expect(c).not.toContain('hidden lg:block"><RelatedGuidesSection');
  });

  it('footer parity is the default on public pages; guide updated', () => {
    const f = src('components/marketing/MarketingFooter.tsx');
    expect(f).toContain('parityLinks = true');
    expect(f).not.toContain('openCols'); // Option B: footer full both screens
    const g = src('pages/HowToUseHaulTrackerPro.tsx');
    expect(g).toContain('Public pages: same story on phone and computer');
    expect(g).toContain('no chapter, description, or key link is removed');
    expect(g).toContain('collapsed categories with each category intro and its tools inside');
  });
});
