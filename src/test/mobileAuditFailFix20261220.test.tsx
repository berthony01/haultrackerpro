import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');

describe('mobile audit FAIL fix (Dec 20 2026)', () => {
  it('recruiters: free and $19 price strip in hero, compact mobile sections', () => {
    const s = src('pages/Recruiters.tsx');
    expect(s).toContain('data-testid="recruiter-price-first"');
    expect(s).toContain('First active opportunity free. Starter $19/month');
    expect(s.indexOf('recruiter-price-first')).toBeLessThan(s.indexOf('Free to start'));
    expect(s).toContain('grid grid-cols-2 items-stretch gap-2');
  });
  it('docs/faq/resources/starter/assistants: compact mobile budgets, desktop preserved', () => {
    expect(src('pages/Docs.tsx')).toContain('hidden text-sm leading-relaxed lg:block');
    const faq = src('pages/FAQ.tsx');
    expect(faq).toContain('data-testid="faq-show-all"');
    expect(faq).toContain('faqIndex >= 24');
    expect(faq).toContain('setShowAllFaqs(true)');
    expect(src('pages/resources/ResourcesHub.tsx')).toContain('grid grid-cols-2 items-stretch gap-2');
    expect(src('pages/StarterKit.tsx')).toContain('hidden max-w-6xl mx-auto px-4 sm:px-6 py-12 border-t lg:block');
    expect(src('pages/AssistantsAgencies.tsx')).toContain('grid grid-cols-3 items-stretch gap-2');
  });
  it('footer: first 3 links per column on phone, all on desktop', () => {
    const s = src('components/marketing/MarketingFooter.tsx');
    expect(s).toContain("i >= 3 ? 'hidden lg:flex' : 'flex'");
    expect(s).toContain("href: '/recruiter/guide#dispatch'");
  });
  it('home/auth trim and anchors resolve to visible targets', () => {
    const home = src('pages/Landing.tsx');
    expect(home).toContain('id="profit-intelligence"');
    expect(home).toContain('id="audiences"');
    expect(home.indexOf('id="audiences"')).toBeLessThan(home.indexOf('data-testid="role-doors"') + 200);
    expect(src('pages/Auth.tsx')).toContain('grid grid-cols-4 gap-1.5 lg:grid-cols-2');
    const features = src('pages/Features.tsx');
    expect(features).toContain("'Contract Protection': 'contract-protection'");
    expect(features).toContain('data-feature-anchor={categoryAnchor(cat.category)}');
    expect(features).toContain('el.open = true');
  });
  it('signed recruiter home: marked mobile blocks in order (Step 5 Dec 21 2026: door row removed, one bottom bar)', () => {
    const s = src('components/opportunities/recruiter/RecruiterAccessPage.tsx');
    const blocks = [...s.matchAll(/data-mobile-recruiter-block="([^"]+)"/g)].map((m) => m[1]);
    expect(blocks).toEqual(['1-header', '2-waiting', '3-recent-posts', '4-plan']); // Step 5 fix loop D3: recent rows before plan
    expect(s).toContain('1 active, unlimited drafts');
    expect(s).not.toContain('Unlimited on your recruiter account');
  });
  it('other role homes carry verdict markers and permission truth', () => {
    expect(src('pages/DispatchDashboard.tsx')).toContain('data-mobile-role-home="dispatch"');
    expect(src('pages/SafetyDashboard.tsx')).toContain('data-mobile-role-home="safety"');
    expect(src('pages/AssistantDashboard.tsx')).toContain('data-mobile-role-home="assistant"');
    expect(src('pages/AgencyDashboard.tsx')).toContain('data-mobile-role-home="agency"');
    expect(src('pages/Admin.tsx')).toContain('data-mobile-role-home="admin"');
  });
  it('driver: notices strip in Money Alerts block, primary follows short/pending, money first', () => {
    const index = src('pages/Index.tsx');
    expect(index).toContain('data-testid="driver-notices-strip"');
    expect(index).toContain('Notices &amp; next steps');
    expect(index).toContain('<DriverCompanyConnectionNotice />');
    const dash = src('components/DashboardView.tsx');
    expect(dash).toContain('Check short pay');
    expect(dash).toContain('Review pending pay');
    expect(dash).toContain('data-testid="driver-grant-slot"');
    // D3 (Dec 21): grant slot sits below the money block inside the
    // desktop-only notices container, so money comes first on desktop too.
    expect(dash).toContain('data-testid="desktop-notices-below-money" className="hidden lg:flex');
    expect(dash.indexOf('data-testid="driver-grant-slot"')).toBeGreaterThan(dash.indexOf('data-testid="money-first-home"'));
  });
  it('guide tells the phone truth', () => {
    const g = src('pages/HowToUseHaulTrackerPro.tsx');
    expect(g).toContain('Notices & next steps strip');
    expect(g).toContain('Starter $19/month on the first screen');
    expect(g).toContain('who is ready to hire and what job needs attention');
    expect(g).toContain('Check short pay or Review pending pay');
  });
});
