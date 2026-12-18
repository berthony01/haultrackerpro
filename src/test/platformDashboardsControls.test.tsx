import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import {
  adminTabFromSearch,
  agencyVisibleTab,
  appShellHomeForPath,
  bottomNavActiveId,
  clampPageIndex,
  isPdfFile,
  rateconAttachBlocker,
  resolveDriverDeepLink,
  settingsSectionForHash,
  validateAccessorialCapture,
} from '@/lib/dashboardControls';
import { firstAllowedAssistantPage, isAssistantPageAllowed } from '@/lib/assistantPermissions';
import { AssistantWorkQueue } from '@/components/LockedBatchB2Panels';
import { BottomNav } from '@/components/BottomNav';

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1', email: 'driver@example.com' }, loading: false, signOut: vi.fn() }),
}));
vi.mock('@/integrations/supabase/client', () => ({ supabase: {} }));

const read = (path: string) => readFileSync(path, 'utf8');

describe('driver deep links', () => {
  const driver = {
    driverWorkspaceAllowed: true,
    effectiveRole: 'driver',
    isActingAsAssistant: false,
  };
  it.each(['loads', 'expenses', 'fuel', 'settlements', 'contracts', 'settings', 'alerts', 'more'])(
    'honors ?page=%s for an authorized driver',
    (pageParam) => {
      expect(resolveDriverDeepLink({ pageParam, ...driver })).toBe(pageParam);
    },
  );
  it('fails closed for acting assistants, recruiters, errors, and unknown pages', () => {
    expect(resolveDriverDeepLink({ pageParam: 'loads', ...driver, isActingAsAssistant: true })).toBeNull();
    expect(resolveDriverDeepLink({ pageParam: 'loads', ...driver, effectiveRole: 'recruiter' })).toBeNull();
    expect(resolveDriverDeepLink({ pageParam: 'loads', ...driver, workspaceError: new Error('x') })).toBeNull();
    expect(resolveDriverDeepLink({ pageParam: 'billing-admin', ...driver })).toBeNull();
    expect(resolveDriverDeepLink({ pageParam: null, ...driver })).toBeNull();
  });
  it('Index renders a More hub instead of a blank page', () => {
    const src = read('src/pages/Index.tsx');
    expect(src).toContain("page === 'more'");
    expect(src).toContain('resolveDriverDeepLink');
    expect(firstAllowedAssistantPage({})).toBe('more');
    expect(isAssistantPageAllowed('more', {})).toBe(true);
  });
});

describe('shell navigation controls', () => {
  it('BottomNav lights More for sheet pages and Add for add forms', () => {
    const ids = ['dashboard', 'loads', 'add', 'opportunities', 'more'];
    expect(bottomNavActiveId('expenses', ids)).toBe('more');
    expect(bottomNavActiveId('settings', ids)).toBe('more');
    expect(bottomNavActiveId('add_expense', ids)).toBe('add');
    expect(bottomNavActiveId('loads', ids)).toBe('loads');
  });
  it('BottomNav marks the More item current on a sheet page', () => {
    render(
      <MemoryRouter>
        <BottomNav active="expenses" onNavigate={vi.fn()} role="driver" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'More' })).toHaveAttribute('aria-current', 'page');
  });
  it('AppShell logo goes to the current workspace home', () => {
    expect(appShellHomeForPath('/agency')).toEqual({ to: '/agency', label: 'Agency Console' });
    expect(appShellHomeForPath('/assistant/settings').to).toBe('/assistant');
    expect(appShellHomeForPath('/safety').to).toBe('/safety');
    expect(appShellHomeForPath('/dispatch').to).toBe('/dispatch');
    expect(appShellHomeForPath('/parking').to).toBe('/dashboard');
  });
  it('admin tab comes from the URL with a safe fallback', () => {
    expect(adminTabFromSearch('?tab=users')).toBe('users');
    expect(adminTabFromSearch('?tab=nope')).toBe('overview');
    expect(adminTabFromSearch('')).toBe('overview');
  });
  it('AdminShell search and back are wired, mobile links exist', () => {
    const shell = read('src/components/admin/AdminShell.tsx');
    expect(shell).toContain('onSearchUsers');
    expect(shell).toContain("navigate('/start')");
    expect(shell).not.toContain('Search anything');
    const admin = read('src/pages/Admin.tsx');
    expect(admin).toContain('adminTabFromSearch');
    expect(admin).toContain('/admin/resource-articles');
    expect(admin).toContain('/admin/content-calendar');
  });
});

describe('agency and assistant controls', () => {
  it('agency tab falls back to the first visible tab', () => {
    expect(agencyVisibleTab('', ['requests', 'clients'])).toBe('requests');
    expect(agencyVisibleTab('packages', ['settlements', 'overview'])).toBe('settlements');
    expect(agencyVisibleTab('clients', ['requests', 'clients'])).toBe('clients');
  });
  it('agency error does not offer create and funnel buttons respect grants', () => {
    const src = read('src/pages/AgencyDashboard.tsx');
    expect(src).toContain('agencyError');
    expect(src).toContain('visibleTabValues.has');
    expect(src).toContain('agencyVisibleTab');
  });
  it('agency Start managing respects grants', () => {
    const src = read('src/components/agency/WorkQueueSection.tsx');
    expect(src).toContain('go(firstAllowed)');
    expect(src).not.toContain("go('dashboard')");
    expect(src).toContain('has not granted any workspace area');
  });
  it('assistant work queue buttons act instead of sitting dead', () => {
    const onAction = vi.fn();
    render(
      <AssistantWorkQueue
        input={{ missingReceipts: 2, unmatchedSettlements: 0, expiringDocs: 0, pendingPayEdits: 1 }}
        onAction={onAction}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Add receipts/ }));
    expect(onAction).toHaveBeenCalledWith('receipts');
  });
  it('lifecycle actions confirm before running', () => {
    const src = read('src/components/LockedBatchCPanels.tsx');
    expect(src).toContain("setConfirming('archive')");
    expect(src).toContain('Yes, confirm');
    expect(src).not.toContain("onClick={() => void run('archive')}");
  });
  it('limited settings waits for loading and homes to the allowed area', () => {
    const src = read('src/pages/AssistantLimitedSettings.tsx');
    expect(src).toContain('isLoadingManagedDrivers');
    expect(src).toContain('firstAllowedAssistantPage(permissions)');
  });
});

describe('safety and dispatch controls', () => {
  it('fleet write uses the safety status grant and delete confirms with feedback', () => {
    expect(read('src/pages/SafetyDashboard.tsx')).toContain('canWrite={workspace.permissions.status}');
    const fleet = read('src/components/safety/SafetyFleetAssets.tsx');
    expect(fleet).not.toContain('confirm(');
    expect(fleet).toContain('confirmDeleteId');
    expect(fleet).toContain('was not deleted');
  });
  it('safety alerts are labeled page scope, not a full queue', () => {
    const src = read('src/pages/SafetyDashboard.tsx');
    expect(src).toContain('Alerts on this page');
    expect(src).toContain('not a full company queue');
  });
  it('migration tightens fleet write and exception resolve', () => {
    const sql = read('supabase/migrations/20261218140000_platform_dashboards_controls.sql');
    expect(sql).toContain("_write AND public.current_user_has_recruiter_permission(_recruiter_id, 'loads_update_status'");
    expect(sql).toContain('NOT public.locked_batch_b1_can_dispatch(_recruiter_id)');
    expect(sql).not.toContain("pay_mismatch' AND NOT");
  });
  it('capture validation rejects blank, zero, negative, and NaN amounts', () => {
    const base = { kind: 'detention', minutes: '180', amount: '', computedDetention: 25, hasSelectedLoad: true };
    expect(validateAccessorialCapture(base)).toEqual({ amount: 25, minutes: 180 });
    expect(validateAccessorialCapture({ ...base, amount: '0' })).toHaveProperty('error');
    expect(validateAccessorialCapture({ ...base, amount: '-5' })).toHaveProperty('error');
    expect(validateAccessorialCapture({ ...base, amount: 'abc' })).toHaveProperty('error');
    expect(validateAccessorialCapture({ ...base, minutes: '' })).toHaveProperty('error');
    expect(validateAccessorialCapture({ ...base, hasSelectedLoad: false })).toHaveProperty('error');
    expect(validateAccessorialCapture({ kind: 'lumper', minutes: '', amount: '', computedDetention: 25, hasSelectedLoad: true })).toHaveProperty('error');
    expect(validateAccessorialCapture({ kind: 'lumper', minutes: '', amount: '40.006', computedDetention: 0, hasSelectedLoad: true })).toEqual({ amount: 40.01, minutes: null });
  });
  it('ratecon attach needs a picked load, a real file, and reviewed fields', () => {
    const file = { name: 'rate.pdf', type: 'application/pdf', size: 1200 };
    expect(isPdfFile(file)).toBe(true);
    expect(rateconAttachBlocker({ file, hasSelectedLoad: false, reviewFieldCount: 3 })).toContain('Pick the load');
    expect(rateconAttachBlocker({ file: { ...file, size: 0 }, hasSelectedLoad: true, reviewFieldCount: 3 })).toContain('empty');
    expect(rateconAttachBlocker({ file, hasSelectedLoad: true, reviewFieldCount: 0 })).toContain('No fields');
    expect(rateconAttachBlocker({ file, hasSelectedLoad: true, reviewFieldCount: null })).toContain('Extract');
    expect(rateconAttachBlocker({ file, hasSelectedLoad: true, reviewFieldCount: 3 })).toBeNull();
    const ops = read('src/components/telegram/DispatchOpsPanel.tsx');
    expect(ops).not.toContain('?? loads[0]');
    expect(ops).toContain('ops-ratecon-load');
    expect(ops).toContain('setPacket(null)');
    expect(ops).toContain('{canDispatch && <Button size="sm" variant="outline" className="dispatch-secondary"');
  });
});

describe('alerts, settings, and loads controls', () => {
  it('alerts upgrade button is live and lands on billing settings', () => {
    const src = read('src/components/AlertsView.tsx');
    expect(src).not.toContain('disabled>\n                        Upgrade to Pro');
    expect(src).toContain('settings-billing');
  });
  it('settings hash maps to the accordion section to open', () => {
    expect(settingsSectionForHash('#settings-notifications')).toBe('notifications');
    expect(settingsSectionForHash('#settings-billing')).toBe('billing');
    expect(settingsSectionForHash('#settings-profile')).toBe('account');
    expect(settingsSectionForHash('#nope')).toBeNull();
    expect(read('src/components/SettingsView.tsx')).toContain('settingsSectionForHash');
  });
  it('loads pagination clamps and en route is filterable', () => {
    expect(clampPageIndex(9, 3)).toBe(2);
    expect(clampPageIndex(0, 0)).toBe(0);
    expect(clampPageIndex(-2, 5)).toBe(0);
    const src = read('src/components/LoadsListView.tsx');
    expect(src).toContain('value="en_route"');
    expect(src).toContain('clampPageIndex');
  });
});
