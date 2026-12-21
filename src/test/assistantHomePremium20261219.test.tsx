/**
 * Queue 4b: Assistant home (My drivers) premium audit, Dec 19 2026.
 * Plain labels, work queue, permissions/scopes, revoke wording,
 * activity, free-3/Agency gate, invite/accept. Server permissions
 * unchanged: quick doors render only for granted permissions.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import fs from 'node:fs';
import path from 'node:path';

const navigateMock = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateMock };
});
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ signOut: vi.fn(), user: { id: 'assistant-user', email: 'helper@example.invalid' } }),
}));

const state: any = {
  drivers: [],
  loadingDrivers: false,
  errorDrivers: false,
  invites: [],
  invitesError: false,
  activity: [],
  agency: null,
  actingDriver: null,
  permissions: null,
};
const beginActingAsMock = vi.fn();
const exitActingAsMock = vi.fn();
const setViewModeMock = vi.fn();

vi.mock('@/components/layout/AppShell', () => ({
  AppShell: ({ children }: any) => <div>{children}</div>,
}));
vi.mock('@/components/layout/PageNav', () => ({
  PageNav: () => <nav data-testid="page-nav" />,
}));
vi.mock('@/hooks/useActingContext', () => ({
  useActingContext: () => ({
    managedDrivers: state.drivers,
    actingDriver: state.actingDriver,
    permissions: state.permissions,
    isLoadingManagedDrivers: state.loadingDrivers,
    isErrorManagedDrivers: state.errorDrivers,
    refetchManagedDrivers: vi.fn(),
    beginActingAs: beginActingAsMock,
    exitActingAs: exitActingAsMock,
  }),
}));
vi.mock('@/hooks/useViewMode', () => ({
  useViewMode: () => ({ driverWorkspaceAllowed: true, isLoading: false, setViewMode: setViewModeMock }),
}));
vi.mock('@/hooks/useAssistantAudit', () => ({
  useMyAssistantAuditPage: () => ({ data: {rows:state.activity,total:state.activity.length}, isLoading: false, isError: false, refetch: vi.fn() }),
  useMyPendingAssistantInvites: () => ({
    data: state.invites,
    isLoading: false,
    isError: state.invitesError,
    isFetching: false,
    refetch: vi.fn(),
  }),
  formatAuditAction: () => 'added an expense',
}));
vi.mock('@/hooks/useAgency', () => ({ useMyAgency: () => ({ data: state.agency }) }));
vi.mock('@/components/profiles/ProfessionalProfileCard', () => ({
  MyProfessionalProfileCard: () => <div data-testid="professional-profile-card" />,
}));
vi.mock('@/components/LockedBatchCPanels', () => ({
  LiveAssistantWorkQueue: () => <section aria-label="Work queue">Work queue: what needs doing</section>,
}));

import AssistantDashboard from '@/pages/AssistantDashboard';
import { ActingAsBanner } from '@/components/assistants/ActingAsBanner';
import { AssistantWorkQueue } from '@/components/LockedBatchB2Panels';
import { GUIDE_TOPICS } from '@/components/assistant/guidedTopics';

function driver(over: any = {}) {
  return {
    delegate_id: 'd1',
    driver_user_id: 'driver-1',
    driver_name: 'Maria Driver',
    driver_email: 'maria@example.invalid',
    permissions: { view_loads: true, manage_expenses: true, view_reports: true, settlements_view: true },
    accepted_at: '2026-12-01T00:00:00Z',
    last_active_at: '2026-12-18T00:00:00Z',
    driver_is_pro: true,
    ...over,
  };
}

function renderHome() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AssistantDashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  cleanup();
  navigateMock.mockReset();
  beginActingAsMock.mockReset();
  exitActingAsMock.mockReset();
  setViewModeMock.mockReset();
  Object.assign(state, {
    drivers: [], loadingDrivers: false, errorDrivers: false,
    invites: [], invitesError: false, activity: [], agency: null,
    actingDriver: null, permissions: null,
  });
});

describe('Assistant home premium', () => {
  it('empty state is plain, honest, and separates own dashboard from a driver workspace', () => {
    renderHome();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Who needs your help today?');
    expect(screen.getByText(/My drivers home/)).toBeInTheDocument();
    expect(screen.getByText('No approved drivers yet')).toBeInTheDocument();
    expect(screen.getByText(/you cannot invite yourself/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Open Driver Dashboard \(your own\)/i })).toBeInTheDocument();
    expect(screen.getByText(/0 of 3 free drivers/)).toBeInTheDocument();
    expect(screen.getByText(/A 4th driver needs Agency Starter/)).toBeInTheDocument();
  });

  it('populated driver card shows every plain permission, private areas, revoke, and gated doors only', () => {
    state.drivers = [driver()];
    state.activity = [{
      id: 'a1', created_at: '2026-12-19T12:00:00Z', action: 'create_expenses',
      entity_type: 'expenses', driver_email: 'maria@example.invalid',
    }];
    renderHome();
    const card = screen.getByTestId('assistant-driver-card');
    for (const label of ['See loads', 'Add and edit expenses', 'See reports', 'See settlements']) {
      expect(within(card).getAllByText(label).length).toBeGreaterThan(0);
    }
    // Not granted: no fuel/load-edit doors, no dashboard door.
    expect(within(card).queryByRole('button', { name: 'Add fuel' })).toBeNull();
    expect(within(card).queryByRole('button', { name: 'Add a load' })).toBeNull();
    expect(within(card).queryByRole('button', { name: /dashboard/i })).toBeNull();
    expect(within(card).getByText(/Always private: billing, plan, and account settings/)).toBeInTheDocument();
    expect(within(card).getByText(/can remove you anytime; access ends right away/)).toBeInTheDocument();
    expect(within(card).getByText(/Opens Maria Driver.s workspace, not yours/)).toBeInTheDocument();
    // Activity lives behind its own tab in the mobile app shell.
    fireEvent.click(screen.getByRole('button', { name: 'Activity' }));
    expect(screen.getByText(/added an expense/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Drivers' }));
    fireEvent.click(within(screen.getByTestId('assistant-driver-card')).getByRole('button', { name: 'See settlements' }));
    expect(beginActingAsMock).toHaveBeenCalledWith('driver-1');
    expect(navigateMock).toHaveBeenCalledWith('/dashboard?page=settlements');
  });

  it('pending invite shows plain permissions before accept and keeps consent', () => {
    state.invites = [{
      id: 'inv1', driver_user_id: 'driver-9', invite_email: 'helper@example.invalid',
      invited_at: '2026-12-19T10:00:00Z', permissions: { view_loads: true, manage_fuel: true },
    }];
    renderHome();
    const row = screen.getByTestId('pending-invite-row');
    expect(within(row).getByText('See loads')).toBeInTheDocument();
    expect(within(row).getByText('Add and edit fuel')).toBeInTheDocument();
    expect(within(row).getByText(/Nothing is accepted until you tap Accept/)).toBeInTheDocument();
    expect(within(row).getByRole('button', { name: 'Accept invitation' })).toBeInTheDocument();
  });

  it('errors never pretend to be empty', () => {
    state.errorDrivers = true;
    state.invitesError = true;
    renderHome();
    expect(screen.getByText('Your drivers could not load.')).toBeInTheDocument();
    expect(screen.getByText('Invitations could not load.')).toBeInTheDocument();
    expect(screen.queryByText('No approved drivers yet')).toBeNull();
  });

  it('at free limit the Agency gate is explicit', () => {
    state.drivers = [driver(), driver({ delegate_id: 'd2', driver_user_id: 'driver-2' }), driver({ delegate_id: 'd3', driver_user_id: 'driver-3' })];
    renderHome();
    expect(screen.getByText(/3 of 3 free drivers/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Upgrade for a 4th driver/ })).toBeInTheDocument();
  });

  it('work queue uses plain truthful labels and pick-a-driver action', () => {
    const onAction = vi.fn();
    render(
      <AssistantWorkQueue
        input={{ pendingPayEdits: 2, missingReceipts: 1, unmatchedSettlements: 0, expiringDocs: 1 }}
        onAction={onAction}
      />,
    );
    expect(screen.getByText('Pay changes waiting for the driver to approve')).toBeInTheDocument();
    expect(screen.getByText('Driver access ending within 14 days')).toBeInTheDocument();
    expect(screen.queryByText(/Documents expiring/)).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: /pick a driver/ })[0]);
    expect(onAction).toHaveBeenCalled();
  });

  it('open driver workspace banner says who you help and returns home', () => {
    state.actingDriver = driver();
    state.drivers = [driver()];
    state.permissions = { manage_settings_limited: true };
    render(
      <MemoryRouter>
        <ActingAsBanner />
      </MemoryRouter>,
    );
    expect(screen.getByText(/You are helping/)).toBeInTheDocument();
    expect(screen.getByText(/Changes save to their account, not yours/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Back to my drivers/ }));
    expect(exitActingAsMock).toHaveBeenCalled();
    expect(navigateMock).toHaveBeenCalledWith('/assistant');
  });

  it('guided help and guide cover My drivers home, queue, permissions, revoke, free-3', () => {
    const topics = GUIDE_TOPICS.acting_assistant;
    const text = topics.map((t) => `${t.label} ${t.body}`).join(' ');
    for (const needle of ['My drivers home', 'Accept invitation', 'Start managing', 'Work queue', 'remove you anytime', 'up to 3 drivers', 'Agency Starter']) {
      expect(text).toContain(needle);
    }
    const docs = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/docs/docsArticles.ts'), 'utf8');
    expect(docs).toContain('My drivers home, step by step (for assistants)');
    expect(docs).toContain('Back to my drivers returns to your home');
  });
});
