import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { readFileSync } from 'fs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const state: any = {};
vi.mock('@/hooks/useUserCapabilities', () => ({ useUserCapabilities: () => state.caps }));
vi.mock('@/hooks/useAgency', () => ({ useMyAgency: () => ({ isLoading: false, data: null }) }));
vi.mock('@/hooks/useAgencyEntitlement', () => ({
  useAgencyEntitlement: () => ({
    isLoading: false,
    entitlement: { planKey: 'agency_starter', status: 'cancelled', stripeSubscriptionId: null },
  }),
}));
vi.mock('@/hooks/useActingContext', () => ({
  useActingContext: () => ({ exitActingAs: vi.fn(), managedDrivers: [], isLoadingManagedDrivers: false }),
}));
vi.mock('@/hooks/usePlanTrials', () => ({
  usePlanTrials: () => ({ trials: [], startTrial: vi.fn(), starting: false, isLoading: false }),
}));
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => ({ isLoading: false, planKey: 'free', status: 'free', currentPeriodEnd: null, isPro: false }),
}));
vi.mock('@/hooks/recruiter/useRecruiterStaffWorkspace', () => ({
  useRecruiterStaffWorkspace: () => ({
    workspaces: [], selectedWorkspace: null, requiresSelection: false,
    isLoading: false, error: null, selectWorkspace: vi.fn(), clearSelection: vi.fn(),
  }),
}));
vi.mock('@/hooks/recruiter/useRecruiterStaffPermissions', () => ({
  useRecruiterStaffPermissions: () => ({
    canViewLoads: false, canDispatchLoads: false, canUpdateLoadStatus: false, isLoading: false,
  }),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1' } }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async () => ({ data: null, error: null }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
  },
}));
import CapabilityLauncher from '@/pages/CapabilityLauncher';
import { resolvePostAuthDestination } from '@/lib/authNavigation';

const read = (p: string) => readFileSync(p, 'utf8');

function renderLauncher(driverStatus = 'active', recruiterStatus = 'active') {
  state.caps = {
    isLoading: false, error: null,
    driverCapabilityStatus: driverStatus,
    recruiterCapabilityStatus: recruiterStatus,
    activateDriverWorkspace: vi.fn(), activateDriverWorkspacePending: false,
  };
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <HelmetProvider>
        <MemoryRouter>
          <CapabilityLauncher />
        </MemoryRouter>
      </HelmetProvider>
    </QueryClientProvider>,
  );
}

describe('Step 6 workspace chooser compact rows (Dec 21 2026)', () => {
  it('owner: rows in locked order with problem line, included state, one action', () => {
    const { container } = renderLauncher();
    const rows = [...container.querySelectorAll('[data-workspace-row]')];
    expect(rows.map((r) => r.getAttribute('data-workspace-row'))).toEqual([
      'driver', 'recruiter', 'dispatch', 'safety', 'agency', 'assistant',
    ]);
    const text = container.textContent ?? '';
    expect(text).toContain('What do you need to do right now?');
    expect(text.indexOf('Your workspaces')).toBeLessThan(text.indexOf('Driver Dashboard'));
    expect(text.indexOf('Safety Workspace')).toBeLessThan(text.indexOf('Add a workspace'));
    const byId = (id: string) => container.querySelector(`[data-workspace-row="${id}"]`) as HTMLElement;
    expect(byId('driver').textContent).toContain('See if a load really pays: net, pending, and short money.');
    expect(byId('driver').textContent).toContain('Included in your account');
    expect(byId('recruiter').textContent).toContain('See who is ready to hire');
    expect(byId('dispatch').textContent).toContain('Included · Company owner');
    expect(byId('dispatch').textContent).toContain('See what loads move today');
    expect(byId('safety').textContent).toContain('Included · Company owner');
    expect(byId('safety').textContent).toContain('Expiry dates and status only');
    expect(byId('safety').textContent).not.toMatch(/CDL (image|number)/);
    for (const id of ['driver', 'recruiter', 'dispatch', 'safety']) {
      expect(byId(id).tagName).toBe('BUTTON');
      expect(byId(id).textContent).toContain('Open workspace');
      expect(byId(id).className).toContain('min-h-[72px]');
      expect(byId(id).className).toContain('w-full');
    }
    // No big-card grid remains; rows are a single list both screens.
    expect(container.querySelector('[data-testid="your-workspace-rows"]')?.className).toContain('space-y-2');
    expect(container.querySelector('[data-testid="add-workspace-rows"]')?.className).toContain('space-y-2');
    expect(read('src/pages/CapabilityLauncher.tsx')).not.toContain('md:grid-cols-3');
    // Bottom nav preserved on the chooser.
    expect(container.querySelector('nav')).not.toBeNull();
  });

  it('no seat: Dispatch and Safety stay muted invite-only rows, never Included buttons', () => {
    const { container } = renderLauncher('active', 'none');
    for (const id of ['dispatch', 'safety']) {
      const el = container.querySelector(`[data-workspace-row="${id}"]`) as HTMLElement;
      expect(el.tagName).not.toBe('BUTTON');
      expect(el.getAttribute('data-tile-state')).toBe('muted');
      expect(el.textContent).toContain('Invite-only company seat');
      expect(el.textContent).not.toContain('Included');
    }
  });
});

describe('Step 6 settings polish and grant truth', () => {
  const settings = read('src/components/SettingsView.tsx');
  it('grouped compact rows in locked order, 56px group triggers', () => {
    const order = ['Profile', 'Pay defaults', 'Reports & taxes', 'Help, privacy & legal',
      'Telegram & assistants', 'Notifications', 'Plan & billing', 'Your data'];
    let last = -1;
    for (const label of order) {
      const i = settings.indexOf(`> ${label}<`);
      expect(i, label).toBeGreaterThan(last);
      last = i;
    }
    expect(settings.match(/min-h-\[56px\]/g)?.length).toBe(8);
    expect(settings).toContain('What do you need to change?');
    expect(settings).toContain('data-testid="settings-groups"');
  });
  it('free Pro month truth: claim card, end date, no renewal, no Manage for grant', () => {
    expect(settings).toContain('{grantClaimable && !isAdmin && <DriverProGrantCard />}');
    expect(settings).toContain('Your free Driver Pro month is active until');
    expect(settings).toContain('nothing renews, and nothing will be');
    // Manage Subscription only inside the paid isPro branch, after grant branch.
    expect(settings.indexOf('grantActive && driverProGrant?.ends_at'))
      .toBeLessThan(settings.indexOf('Manage Subscription'));
    expect(settings).toContain("customer-portal");
  });
  it('settings section nav: one scrollable row, same labels, 44px', () => {
    const nav = read('src/components/LockedBatchB2Panels.tsx');
    expect(nav).toContain('overflow-x-auto');
    expect(nav).toContain('shrink-0');
    expect(nav).toContain('min-h-[44px]');
  });
});

describe('Step 6 installed-app truth', () => {
  it('manifest: name, icons, start_url, display, theme; no false maskable claim', () => {
    const m = JSON.parse(read('public/manifest.webmanifest'));
    expect(m.name).toBe('HaulTrackerPro');
    expect(m.short_name).toBe('HaulTrackerPro');
    expect(m.start_url).toBe('/');
    expect(m.scope).toBe('/');
    expect(m.display).toBe('standalone');
    expect(m.theme_color).toBe('#070B14');
    expect(m.background_color).toBe('#070B14');
    expect(m.icons.map((i: any) => i.sizes)).toEqual(['192x192', '512x512']);
    // Icon artwork fills the frame, so maskable would crop it; not claimed.
    expect(JSON.stringify(m.icons)).not.toContain('maskable');
  });
  it('service worker stays self-destroying with no precache', () => {
    const sw = read('public/sw.js');
    expect(sw).toContain('unregister');
    expect(sw).not.toContain('addAll');
    expect(sw).not.toContain('cache.put');
  });
  it('install copy does not promise offline and states signed-in destination', () => {
    const install = read('src/pages/Install.tsx');
    expect(install).not.toContain('works offline');
    expect(install).toContain('needs an internet connection');
    expect(install).toContain('the icon opens your dashboard');
    expect(install).toContain('min-h-11');
    const guide = read('src/pages/HowToUseHaulTrackerPro.tsx');
    expect(guide).toContain('it does not work offline');
    expect(guide).toContain('Choose a workspace: one row per workspace');
    expect(guide).toContain('no Manage Subscription button for that free month');
  });
  it('start_url root: signed-in goes to dashboard, signed-out sees home', () => {
    expect(resolvePostAuthDestination('')).toBe('/dashboard');
    const app = read('src/App.tsx');
    expect(app).toContain('<Route path="/" element={<PublicRoute><Landing /></PublicRoute>} />');
    const index = read('index.html');
    expect(index).toContain('rel="apple-touch-icon" href="/pwa-icon-192.png"');
    expect(index).toContain('name="theme-color" content="#070B14"');
    expect(index).toContain('rel="manifest" href="/manifest.webmanifest"');
  });
});
