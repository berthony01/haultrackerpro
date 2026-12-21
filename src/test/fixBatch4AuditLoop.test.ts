import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const migration = read('supabase/migrations/20261218110000_fix_batch4_audit_loop.sql');

describe('Fix Batch 4 audit loop', () => {
  it('Audit1: no AI risk review meta, no admin points, llms 51, Guided Help', () => {
    expect(read('vite/seoPublicRoutes.ts')).not.toContain('AI risk review');
    const admin = read('src/pages/Admin.tsx');
    expect(admin).not.toContain('driver_points');
    expect(admin).not.toContain('>Pts<');
    expect(admin).toContain('driver-activity-overview');
    const llms = read('public/llms.txt');
    const routes = new Set([...llms.matchAll(/\]\((\/[^)]*)\)/g)].map((m) => m[1]));
    expect(routes.size).toBe(51);
    expect(routes.has('/recruiters')).toBe(true);
    expect(routes.has('/assistants-agencies')).toBe(true);
    expect(read('src/pages/AssistantDashboard.tsx')).toContain('Guided Help');
    expect(read('src/pages/AssistantDashboard.tsx')).not.toContain('Smart help');
    expect(read('src/pages/AgencyDashboard.tsx')).not.toContain('Smart help');
  });

  it('Audit1/4: telegram toggle not coupled to conversation toggle', () => {
    const panel = read('src/components/notifications/NotificationPreferencesPanel.tsx');
    const telegramRow = panel.slice(panel.indexOf('np-telegram'), panel.indexOf('np-loads'));
    expect(telegramRow).not.toContain('disabled={!p.conversation_events}');
  });

  it('Audit1/2: driver checklist real done state and real routes', () => {
    const dash = read('src/components/DashboardView.tsx');
    expect(dash).not.toContain('hasConnection: false');
    expect(dash).not.toContain('hasExported: false');
    expect(dash).toContain('useCompanyDriverConnections');
    expect(dash).toContain("'/driver/company-connections'");
    expect(dash).toContain('settings-data');
    expect(read('src/components/SettingsView.tsx')).toContain('htp_last_export_at');
  });

  it('Audit2: driver money cards compact, primary above fold order', () => {
    const dash = read('src/components/DashboardView.tsx');
    expect(dash).toContain('money-cards-compact');
    expect(dash).toContain('grid-cols-2 sm:grid-cols-3');
    expect(dash.indexOf('money-first-home')).toBeLessThan(dash.indexOf('Add load'));
  });

  it('Audit2: recruiter one primary, plain label, no nowrap stats', () => {
    const page = read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx');
    expect(page).toContain('Your recruiter home');
    expect(page).not.toContain('Recruiter Command Center');
    const post = page.slice(page.indexOf('post-opportunity-button') - 300, page.indexOf('post-opportunity-button'));
    expect(post).toContain('variant="outline"');
    expect(page).not.toContain('whitespace-nowrap">{value}');
  });

  it('Audit2: dispatcher secondary ops collapsed, checklist after loads', () => {
    const ops = read('src/components/telegram/DispatchOpsPanel.tsx');
    for (const id of ['ops-collapsed-detention', 'ops-collapsed-ratecon', 'ops-collapsed-handoff', 'ops-collapsed-packet']) {
      expect(ops).toContain(id);
    }
    expect(ops.indexOf('Driver status board')).toBeLessThan(ops.indexOf('ops-collapsed-detention'));
    const ws = read('src/components/telegram/DispatchWorkspace.tsx');
    expect(ws.indexOf('Active loads')).toBeLessThan(ws.indexOf('dispatcher-onboarding-checklist'));
  });

  it('Audit2: safety primary, tappable alerts, confirm, checklist after loads', () => {
    const safety = read('src/pages/SafetyDashboard.tsx');
    expect(safety).toContain('safety-primary-action');
    expect(safety).toContain('safety-alert-row');
    expect(safety).toContain('Yes, confirm');
    expect(safety.indexOf('Active loads')).toBeLessThan(safety.indexOf('safety-onboarding-checklist'));
  });

  it('Audit2: assistant work queue first then drivers, invitations below (Dec 21 2026 Step 4), agency queue first, admin numbers first', () => {
    const assistant = read('src/pages/AssistantDashboard.tsx');
    expect(assistant.indexOf('<LiveAssistantWorkQueue')).toBeLessThan(assistant.indexOf('Managed drivers'));
    expect(assistant.indexOf('Managed drivers')).toBeLessThan(assistant.indexOf('Pending invitations'));
    const agency = read('src/pages/AgencyDashboard.tsx');
    expect(agency.indexOf('<Tabs value={safeActive}')).toBeLessThan(agency.indexOf('<AgencySetupChecklist'));
    expect(agency).toContain('agency-tabs');
    const admin = read('src/pages/Admin.tsx');
    expect(admin.indexOf('<AdminOverviewPremium')).toBeLessThan(admin.indexOf('<OwnerQaModePanel'));
  });

  it('Audit2: global overflow guard, 44px buttons and tabs', () => {
    expect(read('src/index.css')).toContain('overflow-x: hidden');
    expect(read('src/components/ui/button.tsx')).toContain('min-h-11');
    const tabs = read('src/components/ui/tabs.tsx');
    expect(tabs).not.toContain('inline-flex h-10');
    expect(tabs).toContain('min-h-11');
  });

  it('Audit3: parking RLS own-only, force private, modal default private', () => {
    expect(migration).toContain('DROP POLICY IF EXISTS "Anyone authenticated can view parking locations"');
    expect(migration).toContain('parking_locations_own_only');
    expect(migration).toContain('created_by = auth.uid()');
    expect(migration).toContain("NEW.type := 'private'");
    const modal = read('src/components/parking/AddParkingModal.tsx');
    expect(modal).toContain("useState<LocType>('private')");
    expect(modal).not.toContain('truck_stop');
  });

  it('Audit3: admin support email lists masked, scopes seeded', () => {
    const api = read('supabase/functions/admin-api/index.ts');
    expect(api).toContain('emails_masked: true');
    expect(api).toContain('recipient_email: maskEmail');
    expect(api).toContain('email: maskEmail(emailMap.get(f.user_id)');
    expect(api).not.toContain('driver_points');
    expect(migration).toContain('INSERT INTO public.admin_scopes');
  });

  it('Audit3: referral sweep scheduled, consent enforced, snapshot server-owned', () => {
    expect(migration).toContain('fix4_referral_bonus_due_sweep');
    expect(migration).toContain('cron.schedule');
    expect(migration).toContain('trg_fix4_referral_consent');
    expect(migration).toContain('_consent_confirmed boolean');
    expect(migration).not.toContain('COALESCE(NEW.bonus_amount_snapshot');
    expect(read('src/components/opportunities/ReferDriverDialog.tsx')).toContain('consent_confirmed: consent');
  });

  it('Audit3: applicant history is real, AI ceiling global lock, downgrade logging', () => {
    expect(migration).toContain('opportunity_application_status_history');
    expect(migration).toContain('trg_fix4_application_status_history');
    expect(migration).toContain('ai_monthly_ceiling');
    expect(migration).toContain('plan_pause_events');
    expect(migration).toContain('trg_c_billing_delete_pause');
    expect(migration).toContain('trg_c_agency_entitlement_delete_pause');
    const handler = read('supabase/functions/assistant-chat/handler.ts');
    expect(handler).toContain('serviceAiReserve');
    expect(read('supabase/functions/assistant-chat/index.ts')).toContain('ai_reserve_usage');
  });

  it('Audit4: safety pay hidden and packet gated dispatch-only', () => {
    const ws = read('src/components/telegram/DispatchWorkspace.tsx');
    expect(ws).toContain('{canDispatch && <div className="dispatch-load-metric"><p className="dispatch-caption">Agreed pay</p>');
    const ops = read('src/components/telegram/DispatchOpsPanel.tsx');
    expect(ops).toContain('{canDispatch && <details className="dispatch-surface" data-testid="ops-collapsed-packet">');
    expect(migration).toContain('locked_batch_b1_can_dispatch');
    expect(migration).toContain('fix4_pay_mismatch_gate');
    expect(read('src/hooks/useDispatchWorkspace.ts')).toContain('estimated_pay: null');
  });

  it('Audit4: assistant granted-scope Mini App and bot menu, no pay edit', () => {
    const view = read('src/components/telegram/AssistantMiniAppWorkspace.tsx');
    expect(view).toContain('assistant-mini-app');
    expect(view).toContain('No driver has approved you yet');
    expect(view).not.toContain('estimated_pay');
    expect(read('src/lib/telegramMiniApp.ts')).toContain("'assistant'");
    expect(read('src/components/telegram/MiniAppWorkspace.tsx')).toContain('AssistantMiniAppWorkspace');
    const poll = read('supabase/functions/telegram-poll/index.ts');
    expect(poll).toContain('view=assistant');
    expect(poll).toContain('driver_assistants');
  });

  it('Audit4: load alert drain rechecks preference and link', () => {
    expect(migration).toContain('suppressed_preference_or_link');
    expect(migration).toContain('telegram_claim_load_alerts');
  });

  it('Audit4: Quick Post deterministic default with per-recruiter cap', () => {
    const guard = read('supabase/functions/_shared/ai-guard.ts');
    expect(guard).toContain('parse_opportunity: 20');
    const insight = read('supabase/functions/ai-insight/index.ts');
    expect(insight).toContain('parseOpportunityDeterministic');
    expect(insight).toContain('reserveAiUsage');
  });

  it('Audit5: parking free not Pro, contact one door visible, trust aligned', () => {
    const pricing = read('src/pages/Pricing.tsx');
    expect(pricing).toContain('Private parking spots only you can see (free on every plan)');
    expect(pricing.match(/Private parking spots only you can see/g)).toHaveLength(1);
    const contact = read('src/pages/Contact.tsx');
    expect(contact).toContain('one support door: email support@haultrackerpro.com');
    expect(read('src/pages/Features.tsx')).not.toContain('Approved recruiter access only');
    expect(read('src/pages/resources/ResourcesHub.tsx')).not.toContain('Verified access,');
    expect(read('src/pages/FAQ.tsx')).toContain('contract checks are informational only');
  });

  it('Front door: calculator first, Starter Kit second, save load, Blunt separate', () => {
    // Company redesign Dec 21, 2026 (Bert): calculator moved into the
    // hero (live, no account), duplicate lower calculator chapter and
    // full Find Work chapter removed from the frontpage. The shared
    // calculator card with save-load stays on the calculator pages.
    const home = read('src/pages/Landing.tsx');
    const calc = home.indexOf('HeroLoadCalculator');
    const starter = home.indexOf('home-starter-kit-section');
    expect(calc).toBeGreaterThan(0);
    expect(calc).toBeLessThan(starter);
    expect(home).not.toContain('home-calculator-section');
    expect(home).not.toContain('how-it-works-section');
    expect(home).toContain('hero-find-work');
    expect(home).toContain('hero-primary-calculator');
    expect(home).toContain('https://bluntnuncut.com');
    expect(home).toContain('no shared');
    const calcCard = read('src/components/calculators/SharedCalculators.tsx');
    expect(calcCard).toContain('Save this load free');
    expect(calcCard).toContain('storeCalculatorPrefill');
    expect(calcCard.indexOf('Calculate profit')).toBeLessThan(calcCard.indexOf('Save this load free'));
  });

  it('Premium polish lock: one design system tokens present', () => {
    const css = read('src/index.css');
    expect(css).toContain('Fix Batch 4 premium polish');
    expect(css).toContain('text-wrap: balance');
  });
});
