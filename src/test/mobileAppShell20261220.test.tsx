import React from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { Truck, Users } from 'lucide-react';

const st = vi.hoisted(() => ({ user: { id: 'u1' } as { id: string } | null }));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: st.user, loading: false, signOut: vi.fn() }),
}));
vi.mock('@/components/notifications/NotificationBell', () => ({
  NotificationBell: () => <div data-testid="bell" />,
}));
vi.mock('@/components/assistant/HaulTrackerAssistantLauncher', () => ({
  openHaulTrackerAssistant: () => false,
}));

import { MobileBottomNav, SignedInMobileNav, isSignedInShellRoute } from '@/components/layout/MobileBottomNav';
import { AppShell } from '@/components/layout/AppShell';
import { WorkspaceTabBar, useWorkspaceTab } from '@/components/layout/WorkspaceTabs';
import { BottomNav } from '@/components/BottomNav';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

afterEach(() => { cleanup(); st.user = { id: 'u1' }; });

const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');

describe('mobile app shell step 1 foundations', () => {
  it('CSS tokens: safe areas, clearance, sticky tabs below header', () => {
    const css = src('index.css');
    expect(css).toContain('--shell-bottom-clearance: calc(var(--bottomnav-h) + var(--safe-bottom) + 1rem)');
    expect(css).toContain('--sticky-tabs-top: calc(var(--app-topbar-h) + var(--safe-top) + 0.5rem)');
    expect(css).toContain('.app-bottom-clearance');
    expect(css).toContain('.sticky-workspace-tabs');
  });

  it('base dialog is phone-safe: side margin, max-height, scroll, 44px close', () => {
    render(
      <Dialog open>
        <DialogContent>
          <DialogTitle>Test dialog</DialogTitle>
          <p>Body</p>
        </DialogContent>
      </Dialog>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.className).toContain('w-[calc(100vw-2rem)]');
    expect(dialog.className).toContain('max-h-[calc(100dvh-2rem)]');
    expect(dialog.className).toContain('overflow-y-auto');
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close.className).toContain('h-11');
    expect(close.className).toContain('w-11');
  });

  it('Guided Help floating bubble is desktop-only so it never covers phone content', () => {
    const launcher = src('components/assistant/HaulTrackerAssistantLauncher.tsx');
    expect(launcher).toContain('hidden h-14 w-14');
    expect(launcher).toContain('lg:flex');
    expect(launcher).not.toContain('bottom-24');
  });

  it('workspace tabs stick below the header and can hide on phone', () => {
    function Probe() {
      const tabs = [{ value: 'loads', label: 'Loads' }, { value: 'drivers', label: 'Drivers' }];
      const { active, setActive } = useWorkspaceTab(tabs, 'loads');
      return <WorkspaceTabBar tabs={tabs} active={active} onChange={setActive} label="Sections" className="hidden lg:block" />;
    }
    const { container } = render(
      <MemoryRouter initialEntries={['/dispatch?tab=drivers']}><Probe /></MemoryRouter>,
    );
    // ?tab= deep link still selects the section
    expect(screen.getByRole('tab', { name: 'Drivers' }).getAttribute('aria-selected')).toBe('true');
    const bar = container.querySelector('.sticky-workspace-tabs');
    expect(bar).toBeTruthy();
    expect(bar?.className).toContain('hidden');
    expect(bar?.className).not.toContain('top-2');
  });
});

describe('mobile app shell step 2 one bottom nav', () => {
  it('signed-in shell route gate excludes public and consent pages', () => {
    for (const p of ['/conversations', '/parking', '/find-work', '/updates', '/professional-profile', '/ai-assistant', '/driver/work-items', '/assistant', '/assistant/settings', '/agency', '/start']) {
      expect(isSignedInShellRoute(p), p).toBe(true);
    }
    for (const p of ['/', '/auth', '/pricing', '/proof/driver/x', '/proof/dispatcher/x', '/jobs/1', '/.lovable/oauth/consent', '/agency/request/a', '/agency/invite/t', '/assistant/invite/t', '/dispatch', '/safety', '/admin']) {
      expect(isSignedInShellRoute(p), p).toBe(false);
    }
  });

  it('MobileBottomNav: items, badge, More sheet', () => {
    const onLoads = vi.fn();
    const onHelp = vi.fn();
    render(
      <MemoryRouter>
        <MobileBottomNav
          label="Dispatch"
          items={[
            { id: 'loads', label: 'Loads', icon: Truck, active: true, onClick: onLoads },
            { id: 'drivers', label: 'Drivers', icon: Users, badge: 3, onClick: vi.fn() },
          ]}
          moreItems={[{ label: 'Guided Help', icon: Users, onClick: onHelp }]}
        />
      </MemoryRouter>,
    );
    const nav = screen.getByTestId('mobile-bottom-nav');
    expect(nav.className).toContain('safe-area-bottom');
    expect(nav.className).toContain('lg:hidden');
    expect(screen.getByRole('button', { name: 'Drivers, 3 waiting' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Loads' }));
    expect(onLoads).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('button', { name: /Guided Help/ }));
    expect(onHelp).toHaveBeenCalled();
  });

  it('AppShell: generic nav + clearance + safe-area header on signed-in pages only', () => {
    const qc = new QueryClient();
    const mount = (path: string, mobileNav?: React.ReactNode | null) =>
      render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={[path]}>
            <AppShell mobileNav={mobileNav}><p>Content</p></AppShell>
          </MemoryRouter>
        </QueryClientProvider>,
      );
    const r = mount('/parking');
    expect(screen.getByTestId('mobile-bottom-nav')).toBeTruthy();
    expect(screen.getByTestId('app-shell-header').className).toContain('safe-area-top');
    expect(r.container.querySelector('.app-bottom-clearance')).toBeTruthy();
    cleanup();
    mount('/proof/driver/x');
    expect(screen.queryByTestId('mobile-bottom-nav')).toBeNull();
    cleanup();
    st.user = null;
    mount('/parking');
    expect(screen.queryByTestId('mobile-bottom-nav')).toBeNull();
    cleanup();
    st.user = { id: 'u1' };
    mount('/dispatch', null);
    expect(screen.queryByTestId('mobile-bottom-nav')).toBeNull();
  });

  it('SignedInMobileNav doors and Guided Help fallback to the guide', () => {
    let seen = '';
    function Probe() { seen = useLocation().pathname; return null; }
    render(
      <MemoryRouter initialEntries={['/start']}>
        <Probe /><SignedInMobileNav />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Workspaces' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(screen.getByRole('button', { name: /Guided Help/ }));
    expect(seen).toBe('/how-to-use-haultrackerpro');
  });

  it('recruiter More no longer repeats bottom-bar doors and carries Money/Team', () => {
    render(
      <MemoryRouter>
        <BottomNav
          active="recruiter-access"
          onNavigate={vi.fn()}
          role="recruiter"
          recruiterCapabilityStatus="active"
          recruiterOperationsAllowed
        />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    expect(screen.getByRole('button', { name: /Money/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Team/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Guided Help/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Dispatch/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Recruiter home/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Manage Opportunities/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Applications/ })).toBeNull();
  }, 20000);

  it('every workspace wires its bottom nav with the locked tab sets', () => {
    const dispatch = src('pages/DispatchDashboard.tsx');
    expect(dispatch).toContain('label="Dispatch"');
    expect(dispatch).toContain("owner?[{value:'drivers',label:'Drivers'}]:[]");
    const safety = src('pages/SafetyDashboard.tsx');
    expect(safety).toContain('label="Safety"');
    for (const label of ["label: 'Today'", "label: 'Loads'", "label: 'Drivers'", "label: 'Fleet & Docs'", "label: 'Incidents'"]) {
      expect(safety, label).toContain(label);
    }
    // Safety stays expiry-only: no CDL image/number fields in the shell work
    expect(safety).not.toMatch(/cdl_(image|number|photo)/i);
    const agency = src('pages/AgencyDashboard.tsx');
    expect(agency).toContain('label="Agency"');
    expect(agency).toContain("label: 'Money'");
    expect(agency).toContain('showRequests ?');
    expect(agency).toContain('canViewClients ?');
    const assistant = src('pages/AssistantDashboard.tsx');
    expect(assistant).toContain('label="Assistant"');
    expect(assistant).toContain("{ value: 'drivers', label: 'Drivers' }");
    expect(assistant).toContain("{ value: 'activity', label: 'Activity' }");
    const start = src('pages/CapabilityLauncher.tsx');
    expect(start).toContain('<SignedInMobileNav />');
    const admin = src('components/admin/AdminShell.tsx');
    expect(admin).toContain('safe-area-top');
    expect(admin).toContain('env(safe-area-inset-bottom)');
    const adminPage = src('pages/Admin.tsx');
    expect(adminPage).toContain('feedbackUnread > 0 ? `Feedback (${feedbackUnread})`');
  });
});
