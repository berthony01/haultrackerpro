// Gate B premium/trust pass (Dec 17, 2026): dark branded loading,
// AppShell surfaces, AA contrast, auth entry, homepage proof,
// notification routing, one brand spelling, marketing tokens.
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { resolveInitialAuthMode, buildAuthUrl } from '../lib/authNavigation';
import { routeForNotification } from '../lib/notificationRoutes';
import { MARKETING } from '../lib/marketingTokens';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const n = (type: string, payload: Record<string, unknown> | null = null) => ({ type, payload });

describe('Gate B: auth entry defaults', () => {
  it('Start Free doors open signup', () => {
    expect(resolveInitialAuthMode('?mode=signup')).toBe('signup');
    expect(resolveInitialAuthMode('?intent=driver')).toBe('signup');
    expect(resolveInitialAuthMode('?intent=recruiter')).toBe('signup');
    expect(resolveInitialAuthMode('')).toBe('signup');
  });
  it('Sign In and protected arrivals open login', () => {
    expect(resolveInitialAuthMode('?mode=login')).toBe('login');
    expect(resolveInitialAuthMode('?next=%2Fassistant')).toBe('login');
    expect(buildAuthUrl('/dashboard')).toContain('mode=login');
  });
  it('explicit mode beats next', () => {
    expect(resolveInitialAuthMode('?mode=signup&next=%2Fassistant')).toBe('signup');
  });
});

describe('Gate B: notification route mappings', () => {
  it('routes conversation, dispatch, company, settlement, job-search families', () => {
    expect(routeForNotification(n('conversation_message', { thread_id: '123e4567-e89b-12d3-a456-426614174000' })))
      .toContain('/conversations?workspace=driver&thread=123e4567');
    expect(routeForNotification(n('dispatch_assignment_created'))).toBe('/dispatch');
    expect(routeForNotification(n('company_connection_requested'))).toBe('/driver/company-connections');
    expect(routeForNotification(n('settlement_issued'))).toBe('settlements');
    expect(routeForNotification(n('job_search_invitation'))).toBe('/find-work');
  });
  it('keeps existing families and rejects junk thread ids', () => {
    expect(routeForNotification(n('application_submitted'))).toBe('recruiter-access:applications');
    expect(routeForNotification(n('contract_signed'))).toBe('contracts');
    expect(routeForNotification(n('conversation_message', { thread_id: 'evil' }))).toBe('/conversations?workspace=driver');
    expect(routeForNotification(n('unknown_type'))).toBeNull();
  });
});

describe('Gate B: premium surfaces in source', () => {
  it('loading fallbacks are dark and branded, App.css is gone', () => {
    expect(read('src/App.tsx')).toContain('BrandedLoading');
    expect(read('src/pages/Index.tsx')).toContain('view-loading');
    expect(existsSync(resolve(process.cwd(), 'src/App.css'))).toBe(false);
  });
  it('Dispatch and Updates render inside AppShell with the bell', () => {
    expect(read('src/pages/DispatchDashboard.tsx')).toContain('<AppShell>');
    expect(read('src/pages/Updates.tsx')).toContain('<AppShell');
    expect(read('src/components/layout/AppShell.tsx')).toContain('NotificationBell');
    for (const p of ['Conversations', 'FindWork', 'Parking', 'DriverCompanyConnections']) {
      expect(read(`src/pages/${p}.tsx`)).toContain('AppShell');
    }
  });
  it('FAQ, Terms, Privacy carry marketing chrome', () => {
    for (const p of ['FAQ', 'Terms', 'Privacy']) {
      const src = read(`src/pages/${p}.tsx`);
      expect(src).toContain('marketing-shell');
      expect(src).toContain('MarketingHeader');
      expect(src).toContain('MarketingFooter');
    }
  });
  it('MarketingHeader uses the lg breakpoint', () => {
    const src = read('src/components/marketing/MarketingHeader.tsx');
    expect(src).toContain('hidden lg:flex');
    expect(src).not.toContain('hidden md:flex');
  });
  it('auth form is first on mobile, no raw next, resend exists', () => {
    const src = read('src/pages/Auth.tsx');
    expect(src).toContain('order-1 w-full');
    expect(src).toContain('md:order-2');
    expect(src).not.toContain('font-mono text-white">{effectiveNext}');
    expect(src).toContain('Resend confirmation email');
    expect(src).toContain('Free to start. No credit card required.');
    expect(src).toContain('supabase.auth.resend');
  });
  it('homepage has live hero calculator, company voice, closing CTA', () => {
    // Updated Dec 21, 2026 (Bert frontpage company redesign): the static
    // sample mockup became a live Load Profit Calculator, personal
    // driver-built proof was removed for company voice, and the full
    // Find Work chapter left the frontpage (button/page/route stay).
    const src = read('src/pages/Landing.tsx');
    const calc = read('src/components/home/HeroLoadCalculator.tsx');
    expect(src).toContain('HeroLoadCalculator');
    expect(calc).toContain('hero-load-calculator');
    expect(calc).toContain('No account needed');
    expect(calc).toContain('Sample numbers prefilled');
    expect(src).not.toContain('hero-product-visual');
    expect(src).not.toContain('Built by a working Class A truck driver');
    expect(src).not.toContain('how-it-works-section');
    expect(src).toContain('closing-cta');
    expect(src.indexOf('money-doors')).toBeLessThan(src.indexOf('role-doors'));
    expect(src.indexOf('role-doors')).toBeLessThan(src.indexOf('secondary-tools-section'));
  });
  it('one brand spelling and plain nav vocabulary', () => {
    for (const p of ['src/pages/Landing.tsx', 'src/pages/About.tsx', 'src/pages/AssistantsAgencies.tsx']) {
      expect(read(p)).not.toContain('Haul Tracker Pro');
      expect(read(p)).not.toContain('HaulTracker Pro');
    }
    const nav = read('src/components/BottomNav.tsx');
    expect(nav).toContain("label: 'Find Work'");
    expect(nav).toContain("label: 'Applicants'");
    expect(nav).not.toContain("label: 'Opps'");
    expect(nav).not.toContain("label: 'Apps'");
  });
  it('CTA ink token is the AA pairing', () => {
    expect(MARKETING.ctaInk).toBe('hsl(220, 20%, 10%)');
    expect(MARKETING.footerDim).toBe('hsl(220, 10%, 62%)');
    expect(read('src/components/marketing/MarketingFooter.tsx')).toContain('MARKETING.footerDim');
  });
});
