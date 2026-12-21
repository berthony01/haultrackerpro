/**
 * Bert lock Dec 21, 2026: a published recruiter opportunity goes live
 * right away, no approval step. Admin Opportunities must therefore open
 * on Active (live) listings with clear counts/filters, while moderation
 * controls stay on every listing. Fixtures are inert recorders.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const hookMock = vi.fn();
vi.mock('@/hooks/admin/useAdminOpportunities', () => ({
  useAdminOpportunities: (...args: unknown[]) => hookMock(...args),
}));

import { AdminOpportunitiesPanel } from '@/components/admin/opportunities/AdminOpportunitiesPanel';
import {
  EMPTY_AUTHORING_STATE,
  buildOpportunityPersistencePayload,
} from '@/lib/opportunities/opportunityCanonical';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');
const mutation = () => ({ mutate: vi.fn(), isPending: false });

function mockHook() {
  hookMock.mockImplementation((filter: string) => ({
    opportunities: filter === 'active' || filter === 'all'
      ? [{
          id: 'opp-live-1', title: 'Live Regional Driver', company_name: 'Acme Freight',
          status: 'active', admin_review_status: 'approved', recruiter_id: 'rp-1',
          hiring_city: 'Dallas', hiring_state: 'TX', hiring_states: ['TX'],
          pay_model: 'cpm', cpm: 0.65, estimated_weekly_miles: 2500,
          created_at: '2026-12-21T00:00:00Z', published_at: '2026-12-21T00:00:00Z',
          recruiter: {
            id: 'rp-1', recruiter_name: 'Recruiter', company_name: 'Acme Freight',
            recruiter_email: 'r@acme.example', verification_status: 'pending', status: 'active',
          },
          applicants: {
            opportunityId: 'opp-live-1', total: 0, newCount: 0, open: 0,
            apply: 0, requestInfo: 0, hired: 0, rejected: 0, withdrawn: 0,
          },
        }]
      : [],
    total: 1, truncated: false, aggregateTruncated: false, aggregateLimit: 5000,
    filterCounts: {
      active: 1, all: 4, pending: 0, approved: 1, flagged: 0, rejected: 1, removed: 1,
    },
    isLoading: false, error: null, refetch: vi.fn(),
    approve: mutation(), reject: mutation(), flag: mutation(), remove: mutation(),
  }));
}

beforeEach(() => { vi.clearAllMocks(); mockHook(); });
afterEach(() => cleanup());

describe('Admin Opportunities live default', () => {
  it('opens on Active (live) so auto-approved active listings show immediately', () => {
    render(<AdminOpportunitiesPanel />);
    expect(hookMock).toHaveBeenCalledWith('active', null);
    expect(screen.getByTestId('admin-opp-filter-active')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Live Regional Driver/)).toBeInTheDocument();
    expect(screen.getByTestId('admin-opportunities-live-note').textContent)
      .toMatch(/go live right away, with no approval step/i);
    expect(screen.getByTestId('admin-opportunities-live-note').textContent)
      .toMatch(/1 active of 4 total/i);
  });

  it('filter buttons carry exact counts, Active and All first', () => {
    render(<AdminOpportunitiesPanel />);
    expect(screen.getByTestId('admin-opp-filter-active').textContent).toMatch(/Active \(live\) · 1/);
    expect(screen.getByTestId('admin-opp-filter-all').textContent).toMatch(/All · 4/);
    expect(screen.getByTestId('admin-opp-filter-pending').textContent).toMatch(/Pending review · 0/);
    expect(screen.getByTestId('admin-opp-filter-removed').textContent).toMatch(/Removed · 1/);
  });

  it('moderation controls are preserved on the live listing', () => {
    render(<AdminOpportunitiesPanel />);
    for (const label of ['Approve', 'Reject', 'Flag', 'Remove']) {
      expect(screen.getAllByRole('button', { name: new RegExp(label, 'i') }).length)
        .toBeGreaterThan(0);
    }
  });

  it('publish payload is active with no client-set review gate; Admin defaults active', () => {
    const payload = buildOpportunityPersistencePayload(
      { ...EMPTY_AUTHORING_STATE, title: 'T', company_name: 'C' },
      'publish',
    ) as unknown as Record<string, unknown>;
    expect(payload.status).toBe('active');
    expect(payload).not.toHaveProperty('admin_review_status');
    const admin = read('src/pages/Admin.tsx');
    expect(admin).toMatch(/filter: 'active', search: '', nonce: 0/);
    const hook = read('src/hooks/admin/useAdminOpportunities.ts');
    expect(hook).toContain("filter: ReviewFilter = 'active'");
    expect(hook).toContain('filter_counts');
  });
});
