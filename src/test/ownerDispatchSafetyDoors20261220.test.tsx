import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { readFileSync } from 'fs';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const state: any = {};
vi.mock('@/hooks/useUserCapabilities', () => ({
  useUserCapabilities: () => state.caps,
}));
vi.mock('@/hooks/useAgency', () => ({
  useMyAgency: () => ({ isLoading: false, data: null }),
}));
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
  useRecruiterStaffWorkspace: () => state.staffAccess,
}));
vi.mock('@/hooks/recruiter/useRecruiterStaffPermissions', () => ({
  useRecruiterStaffPermissions: () => state.staffPerms,
}));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    rpc: async () => ({ data: null, error: null }),
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }),
  },
}));
import CapabilityLauncher from '@/pages/CapabilityLauncher';

const NO_STAFF = {
  workspaces: [],
  selectedWorkspace: null,
  requiresSelection: false,
  isLoading: false,
  error: null,
  selectWorkspace: vi.fn(),
  clearSelection: vi.fn(),
};
const STAFF_WS = {
  workspaces: [{ membershipId: 'm1', recruiterId: 'r1', companyName: 'Other Co' }],
  selectedWorkspace: { membershipId: 'm1', recruiterId: 'r1', companyName: 'Other Co' },
  requiresSelection: false,
  isLoading: false,
  error: null,
  selectWorkspace: vi.fn(),
  clearSelection: vi.fn(),
};
const NO_PERMS = { canViewLoads: false, canDispatchLoads: false, canUpdateLoadStatus: false, isLoading: false };
const DISPATCH_PERMS = { canViewLoads: true, canDispatchLoads: true, canUpdateLoadStatus: true, isLoading: false };
const SAFETY_PERMS = { canViewLoads: true, canDispatchLoads: false, canUpdateLoadStatus: true, isLoading: false };

function fixture(recruiterStatus: string, staffAccess: any = NO_STAFF, staffPerms: any = NO_PERMS) {
  state.caps = {
    isLoading: false,
    error: null,
    driverCapabilityStatus: 'active',
    recruiterCapabilityStatus: recruiterStatus,
    activateDriverWorkspace: vi.fn(),
    activateDriverWorkspacePending: false,
  };
  state.staffAccess = staffAccess;
  state.staffPerms = staffPerms;
}
function renderLauncher() {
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
const tile = (container: HTMLElement, id: string) =>
  container.querySelector(`[data-capability="${id}"]`) as HTMLElement;

describe('owner Dispatch/Safety doors on Switch Workspace (Dec 20 2026)', () => {
  beforeEach(() => fixture('active'));

  it('active company owner opens both doors, labelled Included, no invite wording', () => {
    const { container } = renderLauncher();
    for (const id of ['dispatch', 'safety']) {
      const el = tile(container, id);
      expect(el.tagName).toBe('BUTTON');
      expect(el.getAttribute('data-tile-state')).not.toBe('muted');
      expect(el.textContent).toContain('Included · Company owner');
      expect(el.textContent).toContain('Open workspace');
      expect(el.textContent).not.toContain('Invite-only');
      expect(el.textContent).not.toContain('invites you');
    }
    // Both sit under "Your workspaces", before "Add a workspace".
    const text = container.textContent ?? '';
    expect(text.indexOf('Dispatch Board')).toBeLessThan(text.indexOf('Add a workspace'));
    expect(text.indexOf('Safety Workspace')).toBeLessThan(text.indexOf('Add a workspace'));
  });

  it('active owner precedence beats a staff membership elsewhere', () => {
    fixture('active', STAFF_WS, SAFETY_PERMS);
    const { container } = renderLauncher();
    for (const id of ['dispatch', 'safety']) {
      const el = tile(container, id);
      expect(el.tagName).toBe('BUTTON');
      expect(el.textContent).toContain('Included · Company owner');
      expect(el.textContent).not.toContain('Other Co');
    }
  });

  it('invited dispatch staff still opens Dispatch only', () => {
    fixture('none', STAFF_WS, DISPATCH_PERMS);
    const { container } = renderLauncher();
    const d = tile(container, 'dispatch');
    expect(d.tagName).toBe('BUTTON');
    expect(d.textContent).toContain('Included · Other Co');
    const s = tile(container, 'safety');
    expect(s.tagName).not.toBe('BUTTON');
    expect(s.getAttribute('data-tile-state')).toBe('muted');
    expect(s.textContent).toContain('Invite-only company seat');
    expect(s.textContent).not.toContain('Included');
  });

  it('invited safety staff still opens Safety only', () => {
    fixture('none', STAFF_WS, SAFETY_PERMS);
    const { container } = renderLauncher();
    const s = tile(container, 'safety');
    expect(s.tagName).toBe('BUTTON');
    expect(s.textContent).toContain('Included · Other Co');
    const d = tile(container, 'dispatch');
    expect(d.tagName).not.toBe('BUTTON');
    expect(d.getAttribute('data-tile-state')).toBe('muted');
    expect(d.textContent).not.toContain('Included');
  });

  it.each(['suspended', 'revoked'])('%s owner gains neither door, even with a staff row present', (status) => {
    fixture(status, STAFF_WS, DISPATCH_PERMS);
    const { container } = renderLauncher();
    for (const id of ['dispatch', 'safety']) {
      const el = tile(container, id);
      expect(el.tagName).not.toBe('BUTTON');
      expect(el.getAttribute('data-tile-state')).toBe('muted');
      expect(el.textContent).not.toContain('Included');
    }
  });

  it('setup owner without a staff seat gains neither door', () => {
    fixture('setup');
    const { container } = renderLauncher();
    expect(screen.getByText('Continue setup')).toBeInTheDocument();
    for (const id of ['dispatch', 'safety']) {
      const el = tile(container, id);
      expect(el.tagName).not.toBe('BUTTON');
      expect(el.getAttribute('data-tile-state')).toBe('muted');
      expect(el.textContent).toContain('Invite-only company seat');
      expect(el.textContent).not.toContain('Included');
    }
  });

  it('setup account keeps its existing invited-staff door (precedence preserved)', () => {
    fixture('setup', STAFF_WS, DISPATCH_PERMS);
    const { container } = renderLauncher();
    const d = tile(container, 'dispatch');
    expect(d.tagName).toBe('BUTTON');
    expect(d.textContent).toContain('Included · Other Co');
    expect(tile(container, 'safety').tagName).not.toBe('BUTTON');
  });

  it('no recruiter capability and no invite stays muted invite-only', () => {
    fixture('none');
    const { container } = renderLauncher();
    for (const id of ['dispatch', 'safety']) {
      const el = tile(container, id);
      expect(el.tagName).not.toBe('BUTTON');
      expect(el.textContent).toContain('Invite-only company seat');
      expect(el.textContent).not.toContain('Included');
    }
  });
});

describe('guide/help wording matches the owner doors', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('recruiter guide, how-to guide, assistant topics, and docs say owner needs no invite', () => {
    expect(read('src/pages/recruiter/RecruiterGuide.tsx')).toContain(
      'The active company owner needs no invite: Dispatch and Safety are included in the owner account.',
    );
    expect(read('src/pages/HowToUseHaulTrackerPro.tsx')).toContain(
      'the active company owner opens Dispatch and Safety from Switch Workspace with no invite',
    );
    expect(read('src/components/assistant/guidedTopics.ts')).toContain(
      'the active company owner opens Dispatch and Safety from Switch Workspace with no invite',
    );
    expect(read('src/lib/docs/docsArticles.ts')).toContain(
      'The active company owner needs no invite and opens Dispatch from Switch Workspace.',
    );
    expect(read('src/lib/docs/docsArticles.ts')).toContain(
      'The active company owner needs no invite and opens Safety from Switch Workspace.',
    );
  });
});
