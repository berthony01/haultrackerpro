import { cleanup, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DriverCompanyConnections from '@/pages/DriverCompanyConnections';
import { GUIDE_TOPICS } from '@/components/assistant/guidedTopics';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: h.rpc } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'driver' } }) }));
vi.mock('@/hooks/useActingContext', () => ({
  useActingContext: () => ({ isActingAsAssistant: false, isLoadingManagedDrivers: false }),
  useTargetUserId: () => 'driver',
}));
vi.mock('@/hooks/useViewMode', () => ({
  useViewMode: () => ({
    isLoading: false, error: null, driverWorkspaceAllowed: true, setViewMode: vi.fn(),
  }),
}));

function providers() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return function Providers({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <HelmetProvider><MemoryRouter>{children}</MemoryRouter></HelmetProvider>
      </QueryClientProvider>
    );
  };
}

const settings = {
  is_public: false, share_slug: null, share_enabled: false,
  has_share_link: false, headline: null, sections: {}, show_name: false,
};
const emptyCard = {
  driver_name: 'Test Driver', threshold: 3, expiry_months: 12,
  settings, categories: {}, ratings: [], bonuses: [],
};
const populatedCard = {
  ...emptyCard,
  categories: {
    safety: {
      category: 'safety', score: 4.67, threshold: 3, eligible_count: 3, total_count: 3,
      disputed_count: 0, expired_count: 0, insufficient_sample: false,
      date_from: '2026-09-01', date_to: '2026-12-01',
    },
  },
  ratings: [{
    id: 'r1', category: 'safety', score: 5, factual_basis: 'Clean inspection, no violations.',
    company_name: 'Fixture Carrier', basis_type: 'dispatched_load',
    basis_label: 'Completed dispatched load', created_at: '2026-12-01T00:00:00Z',
    expires_at: '2027-12-01T00:00:00Z', is_expired: false, dispute_status: 'none',
    dispute_note: null, disputed_at: null, company_response: null,
    company_responded_at: null, moderation_status: 'visible',
    moderation_outcome: null, moderation_note: null, moderated_at: null,
  }],
  bonuses: [{
    id: 'b1', recruiter_id: 'rec1', driver_user_id: 'driver',
    company_name: 'Fixture Carrier', category: 'safety', threshold_score: 4.5,
    amount: 500, currency: 'USD', period_start: '2026-10-01', period_end: '2026-12-31',
    plain_terms: 'Safety average 4.5 or higher for the quarter.', status: 'active',
    snapshot: {}, created_at: '2026-09-15T00:00:00Z',
    progress: { rating_count: 3, current_average: 4.67, threshold_met: true },
  }],
};

beforeEach(() => h.rpc.mockReset());
afterEach(() => cleanup());

describe('Company Connections premium layout', () => {
  it('empty state: trust points, counts, private status, guided sharing steps', async () => {
    h.rpc.mockImplementation(async (fn: string) => ({
      data: fn === 'get_my_driver_report_card'
        ? emptyCard
        : { invites: [], relationships: [], can_invite: false },
      error: null,
    }));
    render(<DriverCompanyConnections />, { wrapper: providers() });
    expect(screen.getByText('You approve every company')).toBeTruthy();
    expect(screen.getByText('No secret blacklist')).toBeTruthy();
    expect(await screen.findByText('No pending requests')).toBeTruthy();
    expect(screen.getByText('No companies connected yet')).toBeTruthy();
    expect(screen.getAllByLabelText('0 total')).toHaveLength(2);
    expect(await screen.findByText('Private, not shared')).toBeTruthy();
    expect(screen.getByText(/no recruiter or company can see this report card unless you share it/i)).toBeTruthy();
    expect(screen.getByText('1. Choose what shows')).toBeTruthy();
    expect(screen.getByText('2. Name your page')).toBeTruthy();
    expect(screen.getByText('3. Publish or keep private')).toBeTruthy();
    for (const s of screen.getAllByRole('switch')) {
      expect(s.getAttribute('aria-checked')).toBe('false');
    }
  });

  it('populated state: request consent, connected company, scored category, bonus, dispute', async () => {
    h.rpc.mockImplementation(async (fn: string) => ({
      data: fn === 'get_my_driver_report_card'
        ? populatedCard
        : {
            invites: [{ id: 'inv1', company_name: 'Requesting Carrier', status: 'pending', expires_at: '2027-01-15T00:00:00Z' }],
            relationships: [{ id: 'rel1', company_name: 'Fixture Carrier', status: 'active' }],
            can_invite: false,
          },
      error: null,
    }));
    render(<DriverCompanyConnections />, { wrapper: providers() });
    expect(await screen.findByText('Requesting Carrier')).toBeTruthy();
    expect(screen.getByText('What you are approving')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Accept connection' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Disconnect' })).toBeTruthy();
    expect(screen.getByText('Connected with your approval')).toBeTruthy();
    expect(await screen.findByLabelText('Safety score')).toBeTruthy();
    expect(screen.getByText('4.67 / 5')).toBeTruthy();
    expect(screen.getAllByText(/\$500/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Safety average 4.5 or higher/)).toBeTruthy();
    expect(screen.getByText(/Clean inspection/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Dispute this rating' })).toBeTruthy();
  });

  it('error state keeps report card honest and offers retry', async () => {
    h.rpc.mockImplementation(async (fn: string) => (
      fn === 'get_my_driver_report_card'
        ? { data: null, error: { message: 'denied' } }
        : { data: null, error: { message: 'denied' } }
    ));
    render(<DriverCompanyConnections />, { wrapper: providers() });
    expect(await screen.findByText(/Company connections could not be verified/)).toBeTruthy();
    expect(await screen.findByText(/Nothing was changed or shared/)).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /Retry|Try again/ }).length).toBe(2);
  });

  it('guided help describes the new layout and privacy status', () => {
    const flat = JSON.stringify(GUIDE_TOPICS);
    expect(flat).toContain('Requests to review first, then Connected companies');
    expect(flat).toContain('Private not shared');
    expect(flat).toContain('1 Choose what shows, 2 Name your page, 3 Publish or keep private');
    expect(flat).toContain('no recruiter can see it unless you share it');
  });
});
