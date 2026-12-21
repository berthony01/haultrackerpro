/**
 * Fix Batch 2 (Dec 18, 2026): task-first role homes, notification preference
 * gating for all producers, mounted pay-edit approval and onboarding
 * checklists, honest status. Source contracts plus pure-function checks.
 * No live accounts, no network, no real Telegram.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { notificationCategory, inAppNotificationAllowed } from '@/lib/notificationCategories';
import { routeForNotification } from '@/lib/notificationRoutes';

const read = (p: string) => readFileSync(p, 'utf8');

describe('Fix Batch 2 role homes', () => {
  it('recruiter pipeline and response come before tools and billing, no hero', () => {
    const src = read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx');
    expect(src).not.toContain('Find reliable drivers');
    expect(src).not.toContain('Hero command card');
    const pipelineIdx = src.indexOf('data-testid="recruiter-pipeline-first"');
    const toolsIdx = src.indexOf('<ToolsGrid');
    const billingIdx = src.indexOf('<RecruiterBillingPanel');
    expect(pipelineIdx).toBeGreaterThan(-1);
    expect(pipelineIdx).toBeLessThan(toolsIdx);
    expect(pipelineIdx).toBeLessThan(billingIdx);
    expect(src).toContain('waiting for your response');
    expect(src).toContain('recruiter-onboarding-checklist');
  });

  it('dispatcher loads first; board and exceptions visible below, not behind a toggle', () => {
    // Dec 21, 2026 (Bert role-first queue Step 3) supersedes board-first:
    // today's loads are the first work rows, board and exceptions stay
    // visible below the load cards, never deleted, never behind a toggle.
    const src = read('src/components/telegram/DispatchWorkspace.tsx');
    expect(src).not.toContain('opsOpen');
    expect(src).not.toContain('Operations board:');
    const boardIdx = src.indexOf('<DispatchOpsPanel');
    const filterIdx = src.indexOf('dispatch-filter-driver');
    const loadsIdx = src.indexOf('Active loads');
    expect(loadsIdx).toBeGreaterThan(-1);
    expect(loadsIdx).toBeLessThan(boardIdx);
    expect(boardIdx).toBeLessThan(filterIdx);
    expect(src).toContain('dispatcher-onboarding-checklist');
  });

  it('agency home is setup next-step, work queue, funnel, then manage tabs', () => {
    const src = read('src/pages/AgencyDashboard.tsx');
    // Dec 18 2026 (Bert): the bottom checklist controlling the middle lane
    // was confusing, so setup/next action moved to the top. The tab area
    // still defaults to the first visible tab instead of rendering empty.
    expect(src).toContain('agencyVisibleTab(activeTab, tabs.map((t) => t.value))');
    const checklistIdx = src.indexOf('<AgencySetupChecklist');
    const workIdx = src.indexOf('<WorkQueueSection');
    const funnelIdx = src.indexOf('data-testid="agency-funnel"');
    const tabsIdx = src.indexOf('<Tabs value={safeActive}');
    expect(src.match(/<AgencySetupChecklist/g)).toHaveLength(1);
    expect(checklistIdx).toBeGreaterThan(-1);
    expect(checklistIdx).toBeLessThan(workIdx);
    expect(workIdx).toBeLessThan(funnelIdx);
    expect(funnelIdx).toBeLessThan(tabsIdx);
  });

  it('admin health home groups tools and makes no fake operational claim', () => {
    const sidebar = read('src/components/admin/AdminSidebar.tsx');
    expect(sidebar).toContain('ADMIN_NAV_GROUPS');
    expect(sidebar).toContain("label: 'Health'");
    expect(sidebar).not.toMatch(/parking/i);
    const health = read('src/components/admin/AdminSystemHealth.tsx');
    expect(health).not.toContain('All Operational');
    expect(health).toContain('Not independently monitored');
    const admin = read('src/pages/Admin.tsx');
    expect(admin).toContain('Platform health');
    expect(admin).toContain('admin-mobile-nav');
    expect(admin).not.toMatch(/value="parking"/);
  });

  it('safety home exists with view, status, alerts, and no pay surface', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('path="/safety"');
    const safety = read('src/pages/SafetyDashboard.tsx');
    expect(safety).toContain('Alerts on this page');
    expect(safety).toContain('dispatch_mini_status');
    expect(safety).toContain('safety-onboarding-checklist');
    expect(safety).not.toMatch(/estimated_pay|Agreed pay|settlement.*\$|rate_per_mile/);
  });

  it('public landing has one primary audience action', () => {
    const src = read('src/pages/Landing.tsx');
    expect(src.match(/primary: true/g)).toHaveLength(1);
    expect(src).toContain("testid: 'hero-path-find-work'");
  });
});

describe('Fix Batch 2 notification gating and routing', () => {
  it('every producer family maps to a controllable category', () => {
    expect(notificationCategory('load_assigned')).toBe('load_events');
    expect(notificationCategory('load_status')).toBe('load_events');
    expect(notificationCategory('dispatch_assignment')).toBe('load_events');
    expect(notificationCategory('settlement_issued')).toBe('settlement_events');
    expect(notificationCategory('opportunity_alert_match')).toBe('job_match_events');
    expect(notificationCategory('saved_opportunity_expiring')).toBe('job_match_events');
    expect(notificationCategory('conversation_message')).toBe('conversation_events');
    expect(notificationCategory('assistant_pay_edit_requested')).toBe('assistant_events');
    expect(notificationCategory('agency_work_item_waiting_on_driver')).toBe('agency_events');
    expect(notificationCategory('application_submitted')).toBe('application_events');
    expect(notificationCategory('contract_signed')).toBe('contract_events');
  });

  it('preference gate honors master and category switches', () => {
    expect(inAppNotificationAllowed(null, 'load_assigned')).toBe(true);
    expect(inAppNotificationAllowed({ in_app_enabled: false }, 'load_assigned')).toBe(false);
    expect(inAppNotificationAllowed({ in_app_enabled: true, load_events: false }, 'load_assigned')).toBe(false);
    expect(inAppNotificationAllowed({ in_app_enabled: true, load_events: false }, 'conversation_message')).toBe(true);
    expect(inAppNotificationAllowed({ in_app_enabled: true, settlement_events: false }, 'settlement_issued')).toBe(false);
  });

  it('migration gates all producers at insert, including load and Telegram private alerts', () => {
    const sql = read('supabase/migrations/20261218100000_fix_batch2_roles_notifications.sql');
    expect(sql).toContain('BEFORE INSERT ON public.notifications');
    expect(sql).toContain('trg_notifications_preference_gate');
    expect(sql).toContain('BEFORE INSERT ON public.telegram_load_alerts');
    expect(sql).toContain('load_events');
    expect(sql).toContain('settlement_events');
    expect(sql).toContain('job_match_events');
  });

  it('preference panel exposes the new categories', () => {
    const panel = read('src/components/notifications/NotificationPreferencesPanel.tsx');
    expect(panel).toContain('Load and dispatch alerts');
    expect(panel).toContain('np-settlements');
    expect(panel).toContain('np-job-matches');
  });

  it('router lands every family somewhere real', () => {
    const route = (type: string) => routeForNotification({ type, payload: {} });
    expect(route('load_assigned')).toBe('/dashboard?page=loads');
    expect(route('load_status')).toBe('/dashboard?page=loads');
    expect(route('dispatch_assignment')).toBe('/dispatch');
    expect(route('safety_alert')).toBe('/safety');
    expect(route('assistant_pay_edit_requested')).toBe('/driver/assistant-control');
    expect(route('settlement_issued')).toBe('settlements');
    expect(route('opportunity_alert_match')).toBe('/find-work');
    expect(route('some_future_family')).toBe('/dashboard');
  });
});

describe('Fix Batch 2 mounted approval, onboarding, status', () => {
  it('assistant pay-edit approval UI is mounted for the driver', () => {
    const control = read('src/pages/DriverAssistantControl.tsx');
    expect(control).toContain('<PayEditApprovalPanel />');
    const panel = read('src/components/assistant/PayEditApprovalPanel.tsx');
    expect(panel).toContain('decide_assistant_pay_edit');
    expect(panel).toContain('Approve this change');
    expect(panel).toContain('Nothing applies until you approve it here');
  });

  it('onboarding checklist is mounted for driver and roles', () => {
    expect(read('src/components/DashboardView.tsx')).toContain('driver-onboarding-checklist');
    expect(read('src/pages/AssistantDashboard.tsx')).toContain('assistant-onboarding-checklist');
    expect(read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx')).toContain('recruiter-onboarding-checklist');
    expect(read('src/components/telegram/DispatchWorkspace.tsx')).toContain('dispatcher-onboarding-checklist');
    expect(read('src/pages/SafetyDashboard.tsx')).toContain('safety-onboarding-checklist');
    expect(read('src/pages/AgencyDashboard.tsx')).toContain('agency-setup-checklist');
  });

  it('status page runs live browser checks and claims no uptime', () => {
    const status = read('src/pages/Status.tsx');
    expect(status).toContain('/version.json');
    expect(status).toContain('Checked live from this browser');
    expect(status).toContain('Not independently monitored on this page');
    expect(status).not.toMatch(/All systems operational|100% uptime/i);
  });
});
