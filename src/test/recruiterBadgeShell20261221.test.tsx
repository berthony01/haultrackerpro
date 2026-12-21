import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { RECRUITER_STAFF_PERMISSION_KEYS } from '@/lib/recruiterStaffPermissions';

/**
 * Step 5 fix loop (audit D1): real mount behavior, not source strings.
 * The harness mirrors the Index shell: the badge hook plus the phone
 * bottom bar, with a recruiter SUBVIEW mounted first. Recruiter Home
 * (RecruiterAccessPage) never mounts in these tests, which is exactly
 * the deep-link/reload case the audit failed.
 */

const h = vi.hoisted(() => ({
  rpc: vi.fn(),
  // Mutable fake server state: applications per recruiter workspace.
  apps: {} as Record<string, Array<{ id: string; status: string }>>,
  staffCanView: true,
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1' }, signOut: vi.fn() }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: h.rpc },
}));

import { useRecruiterNewRequests } from '@/hooks/opportunities/useRecruiterNewRequests';
import { BottomNav } from '@/components/BottomNav';

function Shell({
  accessKind,
  staffRecruiterId,
  subview,
}: {
  accessKind: 'capability' | 'staff';
  staffRecruiterId?: string | null;
  subview: string;
}) {
  const count = useRecruiterNewRequests({
    enabled: true,
    accessKind,
    staffRecruiterId: staffRecruiterId ?? null,
  });
  return (
    <div>
      <main data-testid="subview">{subview}</main>
      <BottomNav
        active="recruiter-access:manager"
        onNavigate={() => {}}
        role="recruiter"
        recruiterCapabilityStatus="active"
        recruiterOperationsAllowed
        recruiterNewRequests={count}
      />
    </div>
  );
}

function renderShell(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const utils = render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>,
  );
  const rerenderShell = (next: React.ReactElement) =>
    utils.rerender(
      <QueryClientProvider client={qc}>
        <MemoryRouter>{next}</MemoryRouter>
      </QueryClientProvider>,
    );
  return { qc, rerenderShell, ...utils };
}

const badge = () => screen.queryByTestId('recruiter-new-request-badge');

beforeEach(() => {
  h.apps = {
    'owner-1': [
      { id: 'a1', status: 'new' },
      { id: 'a2', status: 'new' },
      { id: 'a3', status: 'new' },
      { id: 'a4', status: 'contacted' },
    ],
    'staff-a': [
      { id: 'b1', status: 'new' },
      { id: 'b2', status: 'new' },
    ],
    'staff-b': [{ id: 'c1', status: 'new' }],
  };
  h.staffCanView = true;
  h.rpc.mockReset();
  h.rpc.mockImplementation((name: string, args?: any) => {
    if (name === 'get_my_recruiter_profile_safe') {
      return Promise.resolve({ data: [{ id: 'owner-1' }], error: null });
    }
    if (name === 'list_recruiter_applications_safe') {
      return Promise.resolve({ data: h.apps[args._recruiter_id] ?? [], error: null });
    }
    if (name === 'get_my_recruiter_permissions') {
      const perms = Object.fromEntries(
        RECRUITER_STAFF_PERMISSION_KEYS.map((k) => [
          k,
          k === 'applications_view' ? h.staffCanView : false,
        ]),
      );
      return Promise.resolve({ data: perms, error: null });
    }
    return Promise.resolve({ data: null, error: null });
  });
});

describe('recruiter Applicants badge at shell level (D1)', () => {
  it('shows on subview-first mount (Postings deep link, Home never mounts)', async () => {
    renderShell(<Shell accessKind="capability" subview="Postings subview" />);
    expect(screen.getByTestId('subview')).toHaveTextContent('Postings subview');
    await waitFor(() => expect(badge()).toHaveTextContent('3'));
    expect(
      screen.getByRole('button', { name: 'Applicants, 3 new driver requests waiting' }),
    ).toBeTruthy();
  });

  it('updates after handling in Applicants (query invalidation) and clears at zero', async () => {
    const { qc } = renderShell(<Shell accessKind="capability" subview="Applicants subview" />);
    await waitFor(() => expect(badge()).toHaveTextContent('3'));
    // Handling requests mutates server state; the owner mutation
    // invalidates ['opportunity_applications'], same as production.
    h.apps['owner-1'] = [
      { id: 'a1', status: 'contacted' },
      { id: 'a2', status: 'contacted' },
      { id: 'a3', status: 'new' },
    ];
    await act(async () => {
      await qc.invalidateQueries({ queryKey: ['opportunity_applications'] });
    });
    await waitFor(() => expect(badge()).toHaveTextContent('1'));
    h.apps['owner-1'] = [{ id: 'a3', status: 'contacted' }];
    await act(async () => {
      await qc.invalidateQueries({ queryKey: ['opportunity_applications'] });
    });
    await waitFor(() => expect(badge()).toBeNull());
  });

  it('picks up a new request arriving while another subview is open (60s foreground refetch)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderShell(<Shell accessKind="capability" subview="Reports subview" />);
      await waitFor(() => expect(badge()).toHaveTextContent('3'));
      h.apps['owner-1'] = [...h.apps['owner-1'], { id: 'a5', status: 'new' }];
      await act(async () => {
        await vi.advanceTimersByTimeAsync(61_000);
      });
      await waitFor(() => expect(badge()).toHaveTextContent('4'));
    } finally {
      vi.useRealTimers();
    }
  });

  it('staff workspace: badge from staff count, resets on workspace switch', async () => {
    const { rerenderShell } = renderShell(
      <Shell accessKind="staff" staffRecruiterId="staff-a" subview="Staff reports" />,
    );
    await waitFor(() => expect(badge()).toHaveTextContent('2'));
    rerenderShell(<Shell accessKind="staff" staffRecruiterId="staff-b" subview="Staff reports" />);
    // New workspace count replaces the old one; never shows staff-a's 2.
    await waitFor(() => expect(badge()).toHaveTextContent('1'));
  });

  it('staff without applications-view permission gets no badge and no applications query', async () => {
    h.staffCanView = false;
    renderShell(<Shell accessKind="staff" staffRecruiterId="staff-a" subview="Staff home" />);
    await waitFor(() =>
      expect(h.rpc).toHaveBeenCalledWith('get_my_recruiter_permissions', {
        _recruiter_id: 'staff-a',
      }),
    );
    expect(badge()).toBeNull();
    expect(
      h.rpc.mock.calls.some(([name]) => name === 'list_recruiter_applications_safe'),
    ).toBe(false);
  });
});
