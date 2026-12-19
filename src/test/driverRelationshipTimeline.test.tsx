import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const rpcMock = vi.fn();

vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpcMock(...args) },
}));

import {
  DriverRelationshipTimeline,
  callableApplication,
  deriveRelationshipSummary,
  normalizeTimeline,
} from '@/components/opportunities/DriverRelationshipTimeline';

const baseApp = {
  id: 'app-1',
  status: 'interviewing',
  submitted_at: '2026-12-01T12:00:00Z',
  opportunity_title: 'Regional Dry Van',
  follow_up_at: null,
  decline_reason: null,
  phone_released: true,
  phone: '+1 (555) 010-2030',
  preferred_contact_method: 'phone',
};

function timelinePayload(overrides: Record<string, unknown> = {}) {
  return {
    applications: [baseApp],
    contracts: [],
    conversations: [],
    contact_attempts: [],
    allow_calls: true,
    preferred_call_times: 'Weekdays 9 AM - 6 PM Central',
    ...overrides,
  };
}

function renderTimeline(props: Record<string, unknown> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DriverRelationshipTimeline
          recruiterId="rec-1"
          driverUserId="driver-1"
          applicationId="app-1"
          driverName="Test Driver"
          {...props}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('driver relationship timeline helpers', () => {
  it('defaults allow_calls to true when no preference row exists', () => {
    expect(normalizeTimeline({ applications: [] }).allow_calls).toBe(true);
    expect(normalizeTimeline({ allow_calls: false }).allow_calls).toBe(false);
  });

  it('callable only when phone released and calls allowed', () => {
    const ok = normalizeTimeline(timelinePayload());
    expect(callableApplication(ok, 'app-1')?.id).toBe('app-1');

    const optedOut = normalizeTimeline(timelinePayload({ allow_calls: false }));
    expect(callableApplication(optedOut, 'app-1')).toBeNull();

    const notReleased = normalizeTimeline(
      timelinePayload({
        applications: [{ ...baseApp, phone_released: false, phone: null }],
      }),
    );
    expect(callableApplication(notReleased, 'app-1')).toBeNull();
  });

  it('verdict respects opt-out and exact signed contract', () => {
    const optedOut = normalizeTimeline(timelinePayload({ allow_calls: false }));
    expect(deriveRelationshipSummary(optedOut, 'app-1').verdict).toMatch(/opted out/i);

    const approvedOnly = normalizeTimeline(
      timelinePayload({
        contracts: [
          { id: 'c1', status: 'approved', title: 'Agreement', created_at: null, updated_at: null },
        ],
      }),
    );
    expect(deriveRelationshipSummary(approvedOnly, 'app-1').verdict).not.toMatch(/signed/i);

    const signed = normalizeTimeline(
      timelinePayload({
        contracts: [
          { id: 'c1', status: 'signed', title: 'Agreement', created_at: null, updated_at: null },
        ],
      }),
    );
    expect(deriveRelationshipSummary(signed, 'app-1').verdict).toMatch(/signed/i);
  });
});

describe('DriverRelationshipTimeline component', () => {
  beforeEach(() => {
    rpcMock.mockReset();
  });

  it('shows Call, duplicate warning, and logs the attempt before dialing', async () => {
    rpcMock.mockImplementation(async (name: string) => {
      if (name === 'recruiter_driver_timeline') {
        return {
          data: timelinePayload({
            applications: [
              baseApp,
              { ...baseApp, id: 'app-2', opportunity_title: 'Local Flatbed', status: 'new' },
            ],
            contracts: [
              {
                id: 'c1',
                status: 'approved',
                title: 'Driver Agreement',
                created_at: '2026-12-02T12:00:00Z',
                updated_at: '2026-12-03T12:00:00Z',
              },
            ],
          }),
          error: null,
        };
      }
      return { data: true, error: null };
    });

    renderTimeline({ conversationHref: '/conversations?workspace=recruiter&thread=t1' });

    const callButton = await screen.findByTestId('driver-timeline-call');
    expect(callButton).toHaveTextContent('Call +1 (555) 010-2030');
    expect(screen.getByTestId('driver-timeline-duplicate-warning')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /message/i })).toBeInTheDocument();
    // Approved is never presented as Signed.
    expect(screen.queryByText('Signed')).not.toBeInTheDocument();
    expect(screen.getByText('Approved')).toBeInTheDocument();

    fireEvent.click(callButton);
    await waitFor(() =>
      expect(rpcMock).toHaveBeenCalledWith('log_recruiter_contact_attempt', {
        _recruiter_id: 'rec-1',
        _application_id: 'app-1',
        _kind: 'call',
        _channel: 'web',
      }),
    );
  });

  it('hides Call and the number when the driver opted out', async () => {
    rpcMock.mockResolvedValue({
      data: timelinePayload({ allow_calls: false }),
      error: null,
    });

    renderTimeline();

    expect(await screen.findByText(/opted out of phone calls/i)).toBeInTheDocument();
    expect(screen.queryByTestId('driver-timeline-call')).not.toBeInTheDocument();
    expect(screen.queryByText(/555/)).not.toBeInTheDocument();
    expect(screen.getByText(/no conversation thread yet/i)).toBeInTheDocument();
  });

  it('shows an error state with retry when the RPC fails', async () => {
    rpcMock.mockResolvedValue({ data: null, error: new Error('boom') });
    renderTimeline();
    expect(await screen.findByTestId('driver-relationship-timeline-error')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument();
  });
});
