import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { pendingInviteDoorLabel } from '@/lib/pendingInvites';
import { inviteAcceptDirections } from '../../supabase/functions/_shared/invite-email-copy';
import { hasExactEmailMatch, isExactEmailMatch } from '../../supabase/functions/_shared/exact-email';
import { readFileSync } from 'node:fs';

/**
 * Behavioral regression tests for the Dec 20, 2026 independent strict audit
 * defects 1-5 on the invite email + pending accept fix. These execute the
 * real label, copy, escaping, and component-render behavior instead of
 * string-matching source, which is how defects 1, 3, and 4 passed before.
 */

// --- Component mocks: one list RPC fails while the other succeeds. ---
const state = vi.hoisted(() => ({
  assistant: { data: [] as unknown[], isLoading: false, isError: false, refetch: vi.fn() },
  recruiterRpc: vi.fn(),
}));

vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'user-1', email: 'invitee@example.com' } }),
}));
vi.mock('@/hooks/useAssistantAudit', () => ({
  useMyPendingAssistantInvites: () => state.assistant,
}));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => state.recruiterRpc(...args) },
}));

import { PendingInvitations } from '@/components/invites/PendingInvitations';

const recruiterInvite = {
  id: 'inv-1',
  recruiter_id: 'rec-1',
  company_name: 'Example Carrier LLC',
  invite_email: 'invitee@example.com',
  role: 'staff',
  permissions: { loads_view: true, loads_update_status: true },
  invited_at: '2026-12-20T00:00:00Z',
  invite_expires_at: '2026-12-27T00:00:00Z',
};
const assistantInvite = {
  id: 'inv-2',
  driver_user_id: 'driver-1',
  invite_email: 'invitee@example.com',
  invited_at: '2026-12-20T00:00:00Z',
  permissions: { view_loads: true },
};

function renderPending() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <PendingInvitations />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  state.assistant = { data: [], isLoading: false, isError: false, refetch: vi.fn() };
  state.recruiterRpc.mockReset();
});

describe('defect 3: door label presets', () => {
  it('labels each preset truthfully', () => {
    expect(pendingInviteDoorLabel({ loads_view: true, loads_dispatch: true, loads_update_status: true })).toBe('Dispatch seat');
    expect(pendingInviteDoorLabel({ loads_view: true, loads_update_status: true })).toBe('Safety seat');
    expect(pendingInviteDoorLabel({ loads_view: true })).toBe('View-only seat');
  });
  it('never labels non-safety shapes Safety', () => {
    expect(pendingInviteDoorLabel({ loads_update_status: true })).toBe('Company workspace seat');
    expect(pendingInviteDoorLabel({ loads_view: true, settlements_view: true })).toBe('Company workspace seat');
    expect(pendingInviteDoorLabel({ loads_view: true, loads_update_status: true, settlements_view: true })).toBe('Company workspace seat');
    expect(pendingInviteDoorLabel({ loads_view: true, opportunities_view: true })).toBe('Company workspace seat');
    expect(pendingInviteDoorLabel({})).toBe('Company workspace seat');
    expect(pendingInviteDoorLabel(null)).toBe('Company workspace seat');
    expect(pendingInviteDoorLabel(undefined)).toBe('Company workspace seat');
  });
});

describe('defect 1: invite email accept directions per kind', () => {
  it('Pending invitations sentence only for assistant and recruiter', () => {
    expect(inviteAcceptDirections('assistant')).toContain('Pending invitations');
    expect(inviteAcceptDirections('recruiter')).toContain('Pending invitations');
    expect(inviteAcceptDirections('company')).not.toContain('Pending invitations');
    expect(inviteAcceptDirections('agency')).not.toContain('Pending invitations');
  });
  it('company and agency direct to the email link', () => {
    expect(inviteAcceptDirections('company')).toContain('button in this email');
    expect(inviteAcceptDirections('agency')).toContain('button in this email');
    for (const kind of ['assistant', 'company', 'agency', 'recruiter'] as const) {
      expect(inviteAcceptDirections(kind)).toContain('exact email address');
    }
  });
});

describe('defect 2: exact recipient, star is literal (re-audit)', () => {
  // PostgREST turns * into a LIKE wildcard, so the old escaped-ILIKE fix
  // still let *@example.com match anyone. Exact lowercase compare rejects
  // every non-identical recipient and accepts only the literal invitee.
  it('star recipient matches only the literal star invite, nobody else', () => {
    const rows = [{ invite_email: 'anyone@example.com' }, { invite_email: 'victim@example.com' }];
    expect(hasExactEmailMatch(rows, 'invite_email', '*@example.com')).toBe(false);
    expect(hasExactEmailMatch(rows, 'invite_email', 'v*@example.com')).toBe(false);
    expect(hasExactEmailMatch([{ invite_email: '*@example.com' }], 'invite_email', '*@example.com')).toBe(true);
  });
  it('underscore, percent, and backslash are literal too', () => {
    expect(isExactEmailMatch('victimA@example.com', 'victim_@example.com')).toBe(false);
    expect(isExactEmailMatch('victim_@example.com', 'victim_@example.com')).toBe(true);
    expect(isExactEmailMatch('anyone@example.com', '%@example.com')).toBe(false);
    expect(isExactEmailMatch('%@example.com', '%@example.com')).toBe(true);
    expect(isExactEmailMatch('aXb@example.com', 'a\\b@example.com')).toBe(false);
  });
  it('case and surrounding space normalize, everything else rejects', () => {
    expect(isExactEmailMatch('Invitee@Example.COM', ' invitee@example.com ')).toBe(true);
    expect(isExactEmailMatch('invitee@example.com', 'invitee+tag@example.com')).toBe(false);
    expect(isExactEmailMatch('invitee@example.com', 'invitee@example.co')).toBe(false);
    expect(isExactEmailMatch(null, 'invitee@example.com')).toBe(false);
    expect(isExactEmailMatch('invitee@example.com', '')).toBe(false);
    expect(hasExactEmailMatch([], 'invite_email', 'invitee@example.com')).toBe(false);
    expect(hasExactEmailMatch(null, 'invite_email', 'invitee@example.com')).toBe(false);
    expect(hasExactEmailMatch([{ email: 'a@example.com' }], 'email', 'A@example.com')).toBe(true);
  });
  it('edge function uses no pattern matching for recipients', () => {
    const edge = readFileSync('supabase/functions/send-transactional-email/index.ts', 'utf8');
    expect(edge).not.toContain('.ilike(');
    expect(edge).not.toContain('escapeLikePattern');
    expect(edge).toContain('hasExactEmailMatch');
  });
});

describe('defect 4: partial load failure is surfaced', () => {
  it('assistant list fails, recruiter card still shows with retry notice', async () => {
    state.assistant = { data: [], isLoading: false, isError: true, refetch: vi.fn() };
    state.recruiterRpc.mockResolvedValue({ data: [recruiterInvite], error: null });
    renderPending();
    expect(await screen.findByTestId('pending-recruiter-invite-row')).toHaveTextContent('Safety seat');
    expect(screen.getByRole('alert')).toHaveTextContent('Some invitations could not load');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
  it('recruiter list fails, assistant card still shows with retry notice', async () => {
    state.assistant = { data: [assistantInvite], isLoading: false, isError: false, refetch: vi.fn() };
    state.recruiterRpc.mockResolvedValue({ data: null, error: new Error('rpc down') });
    renderPending();
    expect(await screen.findByTestId('pending-assistant-invite-row')).toBeInTheDocument();
    expect(await screen.findByText('Some invitations could not load.')).toBeInTheDocument();
  });
  it('no notice when both lists load', async () => {
    state.assistant = { data: [assistantInvite], isLoading: false, isError: false, refetch: vi.fn() };
    state.recruiterRpc.mockResolvedValue({ data: [recruiterInvite], error: null });
    renderPending();
    expect(await screen.findByTestId('pending-recruiter-invite-row')).toBeInTheDocument();
    expect(screen.queryByText('Some invitations could not load.')).toBeNull();
  });
});
