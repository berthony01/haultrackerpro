import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import {
  buildSettlementPacket, deriveExceptions, detentionAmount,
  driverBoardStatus, rateconExtractReview,
} from '@/lib/dispatchOps';
import {
  canReviewRecruiter, dotMcBadge, listingStaleState,
  onboardingSteps, payTransparencyBlockers, responseTimeStats,
} from '@/lib/recruiterTrust';

const h = vi.hoisted(() => ({ rpc: vi.fn(), upload: vi.fn() }));
vi.mock('@/hooks/useDispatchWorkspace', () => ({
  dispatchRpc: (...args: unknown[]) => h.rpc(...args),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { storage: { from: () => ({ upload: h.upload }) }, rpc: vi.fn(), auth: { getUser: async () => ({ data: { user: { id: 'staff-1' } } }) } },
}));
import { DispatchOpsPanel } from '@/components/telegram/DispatchOpsPanel';

const load = (over: Record<string, unknown> = {}) => ({
  id: 'l1', relationship_id: 'rel-1', display_name: 'QA Driver',
  load_reference: 'QA1234', pickup_location: 'Dallas, TX', dropoff_location: 'Houston, TX',
  load_date: '2026-12-18', dropoff_date: '2026-12-19', status: 'pending',
  loaded_miles: 240, deadhead_miles: 10, total_miles: 250, estimated_pay: 1200,
  actual_delivery_date: null, driver_response_status: 'pending', ...over,
});

describe('dispatcher board and exceptions', () => {
  it('board status is honest: declined needs attention, no load is available', () => {
    expect(driverBoardStatus([load({ driver_response_status: 'declined' })], '2026-12-18')).toBe('attention');
    expect(driverBoardStatus([load({ status: 'en_route' })], '2026-12-18')).toBe('en_route');
    expect(driverBoardStatus([load()], '2026-12-18')).toBe('assigned');
    expect(driverBoardStatus([load({ status: 'completed', dropoff_date: '2026-12-18' })], '2026-12-18')).toBe('delivered');
    expect(driverBoardStatus([], '2026-12-18')).toBe('available');
  });
  it('exceptions cover declined, late, missing POD, pay mismatch, awaiting accept', () => {
    const kinds = deriveExceptions([
      load({ id: 'a', driver_response_status: 'declined' }),
      load({ id: 'b', status: 'en_route', dropoff_date: '2026-12-17' }),
      load({ id: 'c', status: 'completed', pod_submitted_date: null, actual_pay_received: 900 }),
      load({ id: 'd' }),
    ], '2026-12-18').map(e => e.kind);
    expect(kinds).toEqual(expect.arrayContaining(
      ['declined', 'late', 'missing_pod', 'pay_mismatch', 'awaiting_accept']));
  });
  it('detention math respects free minutes and rounds to cents', () => {
    expect(detentionAmount(240, 120, 25)).toBe(50);
    expect(detentionAmount(90, 120, 25)).toBe(0);
    expect(detentionAmount(150, 120, 25)).toBe(12.5);
  });
  it('settlement packet totals and readiness use approved and confirmed only', () => {
    const packet = buildSettlementPacket({
      driverName: 'QA Driver', from: '2026-12-14', to: '2026-12-20',
      loads: [load({ status: 'completed', pod_submitted_date: '2026-12-19', actual_pay_received: 1250 })],
      accessorials: [
        { load_id: 'l1', kind: 'detention', amount: 50, status: 'approved' },
        { load_id: 'l1', kind: 'layover', amount: 150, status: 'captured' },
      ],
      ratecons: [{ load_id: 'l1', file_name: 'rc.pdf', review_status: 'confirmed', storage_path: 'u/l1/rc.pdf' }],
    });
    expect(packet.totals.settlementReadyTotal).toBe(1250);
    expect(packet.totals.difference).toBe(0);
    expect(packet.ready).toBe(true);
    const unready = buildSettlementPacket({
      driverName: 'QA Driver', from: '2026-12-14', to: '2026-12-20',
      loads: [load({ status: 'completed', pod_submitted_date: null })],
      accessorials: [], ratecons: [],
    });
    expect(unready.ready).toBe(false);
    expect(unready.exceptions.missingPod).toEqual(['QA1234']);
  });
  it('ratecon extract is deterministic review, never a guess', () => {
    const review = rateconExtractReview(
      'LOAD# QA1234\nfrom Dallas, TX to Houston, TX\nPickup date: 2026-12-18\nFlat rate $1200');
    expect(review.fields.length).toBeGreaterThan(0);
    const empty = rateconExtractReview('hello there');
    expect(empty.warnings.join(' ')).toMatch(/Nothing was guessed/);
  });
});

describe('recruiter trust', () => {
  it('DOT/MC badge states exactly what was checked', () => {
    expect(dotMcBadge({ dot_number: '123', dot_mc_verification_status: 'verified' }).state).toBe('verified');
    expect(dotMcBadge({ dot_number: '123', dot_mc_verification_status: 'unverified' }).label)
      .toBe('DOT/MC self-reported');
    expect(dotMcBadge({}).state).toBe('not_provided');
    expect(dotMcBadge({ dot_number: '123', dot_mc_verification_status: 'rejected' }).state).toBe('rejected');
    // Verified status with no numbers can never render as verified.
    expect(dotMcBadge({ dot_mc_verification_status: 'verified' }).state).toBe('not_provided');
  });
  it('pay transparency blocks publish without exact terms and bait ranges', () => {
    const complete = {
      pay_model: 'cpm', cpm: '0.65', detention_pay: '$25/hr after 2 hrs',
      layover_pay: 'None', home_time: 'Home weekly', equipment_year: '2022 Cascadia',
      trailer_type: 'Dry Van', title: 'Regional', description: 'Steady lane',
    };
    expect(payTransparencyBlockers(complete)).toEqual([]);
    expect(payTransparencyBlockers({ ...complete, detention_pay: '' }).join(' '))
      .toMatch(/detention pay terms/);
    expect(payTransparencyBlockers({ ...complete, description: 'Make $1,000-$2,500 weekly' }).join(' '))
      .toMatch(/bait range/);
    expect(payTransparencyBlockers({ ...complete, description: 'Earn up to $2,500' }).join(' '))
      .toMatch(/up to/);
  });
  it('stale expiry and response time are honest about waiting', () => {
    const now = new Date('2026-12-18T00:00:00Z');
    expect(listingStaleState('2026-12-17T00:00:00Z', now).state).toBe('expired');
    expect(listingStaleState('2027-01-10T00:00:00Z', now).state).toBe('fresh');
    expect(listingStaleState(null, now).state).toBe('no_expiry_recorded');
    const stats = responseTimeStats([
      { status: 'viewed', created_at: '2026-12-16T00:00:00Z', updated_at: '2026-12-16T12:00:00Z' },
      { status: 'new', created_at: '2026-12-15T00:00:00Z', updated_at: '2026-12-15T00:00:00Z' },
    ], now);
    expect(stats.avgFirstResponseHours).toBe(12);
    expect(stats.waitingCount).toBe(1);
    expect(stats.oldestWaitingHours).toBe(72);
  });
  it('reviews require a hire and onboarding steps need real records', () => {
    expect(canReviewRecruiter('hired')).toBe(true);
    expect(canReviewRecruiter('offer_sent')).toBe(false);
    const steps = onboardingSteps({
      applicationStatus: 'hired', relationshipStatus: null,
      telegramGroupBound: false, firstLoadAssigned: false, inviteStatus: 'pending',
    });
    expect(steps.map(s => s.done)).toEqual([true, false, false, false]);
    expect(steps[1].detail).toMatch(/driver still approves/);
  });
});

describe('migration contract', () => {
  const sql = readFileSync('supabase/migrations/20261218030000_locked_batch_b1.sql', 'utf8');
  it('ships every locked B1 surface server-side', () => {
    for (const needle of [
      'driver_respond_to_load', 'load_accessorials', 'capture_load_accessorial',
      'decide_load_accessorial', 'load_ratecons', "storage.buckets",
      "'load-ratecons'", 'attach_load_ratecon', 'dispatch_ops_board',
      'dispatch_exception_resolutions', 'dispatch_shift_handoffs',
      'dispatch_settlement_packet', 'dot_mc_verification_status',
      'admin_set_dot_mc_verification', 'expires_at', 'renew_opportunity_listing',
      'pay_transparency_required', 'hire_onboarding_checklists',
      'refresh_hire_onboarding', 'company_driver_invite',
      'recruiter_reviews', 'submit_recruiter_review', 'review_requires_hire',
      'list_recruiter_reviews',
    ]) expect(sql).toContain(needle);
  });
  it('never fabricates: snapshot overwrite, changed numbers unverified, no seed reviews', () => {
    expect(sql).toMatch(/NEW\.carrier_dot_number := _p\.dot_number/);
    expect(sql).toMatch(/self-reported again until re-verified/);
    expect(sql).not.toMatch(/INSERT INTO public\.recruiter_reviews \(application_id[^)]*\)\s*VALUES \([^_]/);
    expect(sql).not.toMatch(/api\.telegram|paid AI call/i);
  });
});

describe('staff journey (mocked RPCs, no real Telegram)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.rpc.mockImplementation(async (name: string) => {
      if (name === 'dispatch_ops_board') return { data: {
        board: [{ relationship_id: 'rel-1', display_name: 'QA Driver', board_status: 'attention', active_loads: 1 }],
        exceptions: [{ load_id: 'l1', load_reference: 'QA1234', display_name: 'QA Driver', kind: 'declined', label: 'Driver declined' }],
        pending_accessorials: [{ id: 'acc-1', load_id: 'l1', kind: 'detention', minutes: 240, amount: 50, note: null }],
        ratecons: [], handoffs: [{ id: 'h1', note: 'QA1234 needs a new driver', open_items: null, created_at: '2026-12-18T00:00:00Z' }],
      }, error: null };
      return { data: { ok: true }, error: null };
    });
    h.upload.mockResolvedValue({ data: { path: 'x' }, error: null });
  });

  it('dispatcher sees board, resolves exception, approves detention, saves handoff', async () => {
    render(<DispatchOpsPanel recruiterId="rec-1"
      drivers={[{ relationship_id: 'rel-1', display_name: 'QA Driver' }]}
      loads={[load() as never]} canDispatch onChanged={() => {}} />);
    expect(await screen.findByText(/Needs attention \(1\)/)).toBeInTheDocument();
    expect(screen.getByText(/Driver declined/)).toBeInTheDocument();
    expect(screen.getByText(/QA1234 needs a new driver/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Resolve' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('dispatch_resolve_exception',
      expect.objectContaining({ _kind: 'declined' })));

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('decide_load_accessorial',
      expect.objectContaining({ _approve: true })));

    fireEvent.change(screen.getByLabelText('Handoff note for the next dispatcher'),
      { target: { value: 'Reassign QA1234 in the morning' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save handoff' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith('dispatch_add_handoff',
      expect.objectContaining({ _note: 'Reassign QA1234 in the morning' })));
  });

  it('ratecon extract review gates the attach confirm', async () => {
    render(<DispatchOpsPanel recruiterId="rec-1"
      drivers={[{ relationship_id: 'rel-1', display_name: 'QA Driver' }]}
      loads={[load() as never]} canDispatch onChanged={() => {}} />);
    await screen.findByText(/Driver status board/);
    fireEvent.change(screen.getByLabelText('Or paste rate confirmation text'),
      { target: { value: 'LOAD# QA1234\nfrom Dallas, TX to Houston, TX\nFlat rate $1200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Extract fields for review' }));
    expect(await screen.findByLabelText('Rate confirmation extract review')).toBeInTheDocument();
    // No file chosen yet: attach stays disabled, nothing uploads.
    expect(screen.getByRole('button', { name: 'Confirm reviewed fields and attach file' })).toBeDisabled();
    expect(h.upload).not.toHaveBeenCalled();
  });
});
