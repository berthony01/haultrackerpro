import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  aggregateApplicantsByOpportunity,
  applicationIntegrityIssues,
  contactIntegrityIssues,
  maskStripeId,
  matchesApplicationStatusFilter,
  matchesContactStatusFilter,
  moderationDecision,
  opportunityIntegrityIssues,
  sanitizeSnapshot,
  showingLabel,
  summarizeApplications,
  summarizeContactRequests,
  summarizeSnapshot,
} from '@/lib/admin/adminAlignment';

const now = new Date('2026-12-18T12:00:00Z').getTime();
const recent = '2026-12-17T12:00:00Z';
const old = '2026-11-01T12:00:00Z';

describe('admin canonical application summary', () => {
  it('counts every canonical status separately and sums to total', () => {
    const rows = [
      { status: 'new', application_type: 'apply', created_at: recent },
      { status: 'viewed', application_type: 'apply', created_at: recent },
      { status: 'contacted', application_type: 'request_info', created_at: recent },
      { status: 'contact_requested', application_type: 'apply', created_at: old },
      { status: 'call_scheduled', application_type: 'apply', created_at: old },
      { status: 'waiting_documents', application_type: 'apply', created_at: old },
      { status: 'interviewing', application_type: 'apply', created_at: old },
      { status: 'offer_sent', application_type: 'apply', created_at: old },
      { status: 'onboarding', application_type: 'apply', created_at: old },
      { status: 'hired', application_type: 'apply', created_at: old },
      { status: 'rejected', application_type: 'apply', created_at: old },
      { status: 'withdrawn', application_type: 'apply', created_at: old },
      { status: 'approved', application_type: 'mystery', created_at: old },
    ];
    const summary = summarizeApplications(rows, now);
    expect(summary.total).toBe(13);
    expect(summary.byStatus.contact_requested).toBe(2);
    expect(summary.hired).toBe(1);
    expect(summary.rejected).toBe(1);
    expect(summary.withdrawn).toBe(1);
    expect(summary.unknown).toBe(1);
    expect(summary.open).toBe(9);
    expect(summary.last7d).toBe(3);
    expect(summary.byType).toEqual({ apply: 11, request_info: 1, unknown: 1 });
    const statusSum =
      Object.values(summary.byStatus).reduce((n, v) => n + v, 0) + summary.unknown;
    expect(statusSum).toBe(summary.total);
  });

  it('never folds withdrawn into rejected in filters', () => {
    expect(matchesApplicationStatusFilter('withdrawn', 'rejected')).toBe(false);
    expect(matchesApplicationStatusFilter('withdrawn', 'withdrawn')).toBe(true);
    expect(matchesApplicationStatusFilter('contacted', 'contact_requested')).toBe(true);
    expect(matchesApplicationStatusFilter('approved', 'unknown')).toBe(true);
    expect(matchesApplicationStatusFilter('hired', 'unknown')).toBe(false);
  });
});

describe('admin canonical contact summary', () => {
  it('uses pending, approved, declined, expired and unknown only', () => {
    const summary = summarizeContactRequests(
      [
        { status: 'pending', created_at: recent, responded_at: null },
        { status: 'approved', created_at: recent, responded_at: recent },
        { status: 'declined', created_at: old, responded_at: old },
        { status: 'expired', created_at: old, responded_at: null },
        { status: 'responded', created_at: old, responded_at: old },
      ],
      now,
    );
    expect(summary.byStatus).toEqual({
      pending: 1,
      approved: 1,
      declined: 1,
      expired: 1,
    });
    expect(summary.unknown).toBe(1);
    expect(summary.responded).toBe(3);
    expect(
      Object.values(summary.byStatus).reduce((n, v) => n + v, 0) + summary.unknown,
    ).toBe(summary.total);
    expect(matchesContactStatusFilter('expired', 'expired')).toBe(true);
    expect(matchesContactStatusFilter('responded', 'unknown')).toBe(true);
    expect(matchesContactStatusFilter('declined', 'rejected')).toBe(false);
  });
});

describe('applicant aggregates', () => {
  it('groups by opportunity with type and terminal splits', () => {
    const aggregates = aggregateApplicantsByOpportunity([
      { opportunity_id: 'o1', status: 'new', application_type: 'apply', created_at: recent },
      { opportunity_id: 'o1', status: 'interviewing', application_type: 'request_info', created_at: old },
      { opportunity_id: 'o1', status: 'hired', application_type: 'apply', created_at: old },
      { opportunity_id: 'o1', status: 'withdrawn', application_type: 'apply', created_at: old },
      { opportunity_id: 'o2', status: 'rejected', application_type: 'odd', created_at: old },
      { opportunity_id: 'o2', status: 'weird', application_type: 'apply', created_at: recent },
    ]);
    expect(aggregates.get('o1')).toMatchObject({
      total: 4, apply: 3, requestInfo: 1, newCount: 1, open: 2,
      hired: 1, rejected: 0, withdrawn: 1, latestAt: recent,
    });
    expect(aggregates.get('o2')).toMatchObject({
      total: 2, unknownType: 1, rejected: 1, unknownStatus: 1, open: 0,
    });
  });
});

describe('integrity flags', () => {
  it('flags opportunity publication mismatches', () => {
    expect(
      opportunityIntegrityIssues({
        status: 'active', admin_review_status: 'pending', published_at: null,
        recruiter_id: 'r1', recruiter: {},
      }).map((i) => i.code),
    ).toContain('active_not_approved');
    expect(
      opportunityIntegrityIssues({
        status: 'active', admin_review_status: 'approved', published_at: null,
        recruiter_id: 'r1', recruiter: {},
      }).map((i) => i.code),
    ).toContain('approved_not_published');
    expect(
      opportunityIntegrityIssues({
        status: 'removed', admin_review_status: 'approved', published_at: recent,
        recruiter_id: 'r1', recruiter: null,
      }).map((i) => i.code),
    ).toEqual(expect.arrayContaining(['removed_still_approved', 'recruiter_missing']));
    expect(
      opportunityIntegrityIssues({
        status: 'active', admin_review_status: 'approved', published_at: recent,
        recruiter_id: 'r1', recruiter: {},
      }),
    ).toEqual([]);
  });

  it('flags application mismatches without inventing contact data', () => {
    const issues = applicationIntegrityIssues({
      status: 'withdrawn',
      application_type: 'apply',
      recruiter_id: 'r1',
      opportunity: { recruiter_id: 'r2' },
      recruiter: {},
      driverProfile: null,
      driver_profile_id: 'p1',
      submitted_at: null,
      withdrawn_at: null,
      contact_sharing_consent: false,
      preferred_contact_method: 'phone',
      is_legacy: false,
      snapshot_version: 0,
      submission_snapshot: {},
    }).map((i) => i.code);
    expect(issues).toEqual(
      expect.arrayContaining([
        'recruiter_mismatch',
        'driver_profile_missing',
        'withdrawn_no_timestamp',
        'submitted_at_missing',
        'snapshot_missing',
        'external_contact_no_consent',
      ]),
    );
  });

  it('flags contact mismatches and pending on closed applications', () => {
    const issues = contactIntegrityIssues({
      status: 'pending',
      driver_user_id: 'd1',
      recruiter_user_id: 'u1',
      responded_at: recent,
      application: { driver_user_id: 'd2', recruiter_user_id: 'u2', status: 'hired' },
      opportunity: {},
      recruiter: {},
      driverProfile: {},
    }).map((i) => i.code);
    expect(issues).toEqual(
      expect.arrayContaining([
        'driver_mismatch',
        'recruiter_mismatch',
        'pending_on_closed_application',
        'pending_with_response',
      ]),
    );
  });
});

describe('moderation transitions', () => {
  it('never resurrects removed or closed listings', () => {
    for (const action of ['approve', 'reject', 'flag', 'remove'] as const) {
      expect(
        moderationDecision(action, { status: 'removed', admin_review_status: 'rejected' })
          .allowed,
      ).toBe(false);
    }
    expect(
      moderationDecision('approve', { status: 'closed', admin_review_status: 'approved' })
        .allowed,
    ).toBe(false);
  });

  it('disables no-op transitions and allows real ones', () => {
    expect(
      moderationDecision('approve', { status: 'active', admin_review_status: 'approved' })
        .allowed,
    ).toBe(false);
    expect(
      moderationDecision('approve', { status: 'draft', admin_review_status: 'pending' })
        .allowed,
    ).toBe(true);
    expect(
      moderationDecision('reject', { status: 'active', admin_review_status: 'rejected' })
        .allowed,
    ).toBe(false);
    expect(
      moderationDecision('flag', { status: 'active', admin_review_status: 'flagged' })
        .allowed,
    ).toBe(false);
    expect(
      moderationDecision('remove', { status: 'active', admin_review_status: 'approved' })
        .allowed,
    ).toBe(true);
  });
});

describe('snapshot and masking helpers', () => {
  it('strips direct contact keys from snapshots at any depth', () => {
    const snapshot = {
      snapshot_version: 1,
      captured_at: recent,
      driver_profile: {
        full_name: 'Test Driver',
        city: 'Houston',
        state: 'TX',
        email: 'hidden@example.com',
        phone: '555-0100',
      },
      attestations: { contact_email: 'hidden@example.com', ok: true },
      opportunity: { title: 'Regional', company_name: 'Carrier' },
    };
    const clean = JSON.stringify(sanitizeSnapshot(snapshot));
    expect(clean).not.toContain('hidden@example.com');
    expect(clean).not.toContain('555-0100');
    expect(summarizeSnapshot(snapshot)).toMatchObject({
      driverName: 'Test Driver',
      city: 'Houston',
      opportunityTitle: 'Regional',
      version: 1,
    });
  });

  it('masks Stripe ids below super scope', () => {
    expect(maskStripeId('cus_1234567890abcd', false)).toBe('cus_••••abcd');
    expect(maskStripeId('sub_1234567890wxyz', false)).toBe('sub_••••wxyz');
    expect(maskStripeId('cus_1234567890abcd', true)).toBe('cus_1234567890abcd');
    expect(maskStripeId(null, false)).toBe('Not set');
  });

  it('labels truncation plainly', () => {
    expect(showingLabel(5, 100, 250)).toContain('Showing 5 of 100 loaded, 250 total');
    expect(showingLabel(5, 5, 5)).toBe('Showing 5 of 5');
  });
});

describe('admin source guards', () => {
  const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

  it('applications hook never selects applicant email or phone', () => {
    const src = read('src/hooks/admin/useAdminApplications.ts');
    expect(src).not.toMatch(/driver_email_snapshot\s*,/);
    expect(src).not.toMatch(/driver_phone_snapshot\s*,/);
    expect(src).not.toMatch(/select\([^)]*\bemail\b/);
    expect(src).toContain('driver_opportunity_profiles');
    expect(src).toContain('submission_snapshot');
    expect(src).toContain("count: 'exact'");
  });

  it('moderation update requires a returned row and guards prior state', () => {
    const src = read('src/hooks/admin/useAdminOpportunities.ts');
    expect(src).toContain(".select('id')");
    expect(src).toContain('updated.length === 0');
    expect(src).toContain(".eq('status', prev.status)");
    expect(src).toContain('moderationDecision(action, prev)');
  });

  it('revealed email is bound to one user and billing never takes the first partial match', () => {
    const src = read('src/pages/Admin.tsx');
    expect(src).toContain('revealedEmail?.userId === selectedUser.user_id');
    expect(src).toContain('setBillingCandidates(arr)');
    expect(src).not.toContain('arr[0].user_id');
    expect(src).toContain('maskStripeId(');
    expect(src).not.toContain('if (!res.ok) return null');
    expect(src).not.toContain('res.success');
  });
});
