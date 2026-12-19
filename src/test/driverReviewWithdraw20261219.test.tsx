import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { computeSeparateScores } from '@/lib/opportunities/verifiedHireReviews';
import {
  REVIEW_WITHDRAW_CONFIRM_BODY,
  REVIEW_WITHDRAWN_OWN_NOTE,
  WITHDRAWN_BY_DRIVER_LABEL,
  isWithdrawnReview,
  withdrawnByDriverLabel,
} from '@/lib/reviewWithdraw';
import type { ProofMetrics } from '@/lib/dispatcherProof';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => h.rpc(...args) },
}));
import { RecruiterReviewsPanel } from '@/components/opportunities/RecruiterReviewsPanel';
import { DispatcherProofProfile, ProofMetricCards } from '@/components/dispatch/DispatcherProofProfile';

const read = (p: string) => readFileSync(p, 'utf8');
const mig = read('supabase/migrations/20261219040600_driver_review_withdraw.sql');

const fnSlice = (name: string, next?: string) => {
  const start = mig.indexOf(`CREATE OR REPLACE FUNCTION public.${name}(`);
  expect(start, name).toBeGreaterThanOrEqual(0);
  const end = next ? mig.indexOf(`CREATE OR REPLACE FUNCTION public.${next}(`, start) : mig.length;
  return mig.slice(start, end > start ? end : mig.length);
};

describe('withdraw migration contract (20261219040600)', () => {
  it('additive and idempotent: withdrawn_at on both review tables, nothing deleted', () => {
    expect(mig).toContain('ALTER TABLE public.recruiter_reviews\n  ADD COLUMN IF NOT EXISTS withdrawn_at timestamptz');
    expect(mig).toContain('ALTER TABLE public.dispatcher_reviews\n  ADD COLUMN IF NOT EXISTS withdrawn_at timestamptz');
    expect(mig).not.toMatch(/DELETE FROM public\.(recruiter|dispatcher)_reviews/);
    expect(mig).not.toMatch(/DROP TABLE|DROP COLUMN/);
    // Original retained for moderation/audit: admin queue untouched.
    expect(mig).not.toContain('admin_list_reported_recruiter_reviews');
    expect(mig).not.toContain('admin_moderate_recruiter_review');
  });

  it('author-only withdraw RPCs: company/recruiter/dispatcher can never withdraw', () => {
    const hire = fnSlice('withdraw_my_recruiter_review', 'withdraw_my_dispatcher_review');
    expect(hire).toContain('SECURITY DEFINER');
    expect(hire).toContain('IF _row.driver_user_id <> _uid THEN');
    expect(hire).toContain("RAISE EXCEPTION 'review_withdraw_author_only'");
    expect(hire).toContain('SET withdrawn_at = now()');
    // Idempotent: second withdraw returns the original date.
    expect(hire).toContain('IF _row.withdrawn_at IS NULL THEN');
    expect(mig).toContain('REVOKE ALL ON FUNCTION public.withdraw_my_recruiter_review(uuid)');
    expect(mig).toContain('GRANT EXECUTE ON FUNCTION public.withdraw_my_recruiter_review(uuid)');

    const disp = fnSlice('withdraw_my_dispatcher_review', 'my_verified_hire_review_status');
    expect(disp).toContain('SECURITY DEFINER');
    expect(disp).toContain('IF _row.driver_user_id <> _uid THEN');
    expect(disp).toContain("RAISE EXCEPTION 'dispatcher_review_withdraw_author_only'");
    expect(disp).toContain('IF _row.withdrawn_at IS NULL THEN');
    expect(mig).toContain('REVOKE ALL ON FUNCTION public.withdraw_my_dispatcher_review(uuid)');
    expect(mig).toContain('GRANT EXECUTE ON FUNCTION public.withdraw_my_dispatcher_review(uuid)');
    // No workspace-permission path into either withdraw RPC.
    for (const slice of [hire, disp]) {
      expect(slice).not.toContain('current_user_has_recruiter_permission');
      expect(slice).not.toContain('is_recruiter_workspace_owner');
    }
  });

  it('no Pro or paid-plan gate on withdraw', () => {
    expect(mig).not.toMatch(/driver_has_active_pro|isPro|Upgrade to Pro/);
    expect(mig).toContain('FREE for every verified driver');
    for (const file of [
      'src/components/opportunities/DriverApplicationsPanel.tsx',
      'src/components/opportunities/RecruiterReviewsPanel.tsx',
      'src/pages/DispatcherProofPublic.tsx',
      'src/components/dispatch/DispatcherProofProfile.tsx',
      'src/lib/reviewWithdraw.ts',
    ]) {
      expect(read(file), file).not.toMatch(/isPro|driver_has_active_pro|Upgrade to Pro/);
    }
  });

  it('withdrawn excluded from Recruiter Score, Company Score, count and aggregates', () => {
    const list = fnSlice('list_recruiter_reviews', 'respond_to_recruiter_review');
    expect(list).toContain("AND withdrawn_at IS NULL");
    expect(list).toContain("'count', (SELECT count(*) FROM visible WHERE withdrawn_at IS NULL)");
    expect(list.match(/AND r\.withdrawn_at IS NULL/g)?.length).toBeGreaterThanOrEqual(3);
    const scores = fnSlice('recruiter_proof_scores', 'dispatcher_proof_metrics');
    expect(scores).toContain('AND r.withdrawn_at IS NULL');
    expect(scores.match(/AND r\.withdrawn_at IS NULL/g)?.length).toBeGreaterThanOrEqual(4);
  });

  it('withdrawn excluded from dispatcher driver score, count and public items', () => {
    const metrics = fnSlice('dispatcher_proof_metrics', 'get_dispatcher_proof_owner');
    expect(metrics.match(/moderation_status IN \('visible','flagged'\) AND withdrawn_at IS NULL/g))
      .toHaveLength(2);
  });

  it('company list is marker-only: body, ratings, response and original nulled', () => {
    const list = fnSlice('list_recruiter_reviews', 'respond_to_recruiter_review');
    expect(list).toContain("'withdrawn', r.withdrawn_at IS NOT NULL");
    expect(list).toContain("'withdrawn_at', r.withdrawn_at");
    expect(list).toContain("'body', CASE WHEN r.withdrawn_at IS NULL THEN r.body END");
    expect(list).toContain('THEN r.recruiter_rating END');
    expect(list).toContain('THEN r.company_rating END');
    expect(list).toContain('THEN r.company_response END');
    expect(list).toContain('THEN r.original_body END');
    expect(list).toContain("THEN 'Withdrawn by driver'");
    expect(list).toContain("'can_report', r.withdrawn_at IS NULL");

    const owner = fnSlice('get_dispatcher_proof_owner', 'submit_dispatcher_review');
    expect(owner).toContain("'withdrawn', dr.withdrawn_at IS NOT NULL");
    expect(owner).toContain("'body', CASE WHEN dr.withdrawn_at IS NULL THEN dr.body END");
    expect(owner).toContain("'rating', CASE WHEN dr.withdrawn_at IS NULL THEN dr.rating END");
    expect(owner).toContain('THEN dr.dispatcher_response END');
    expect(owner).toContain('THEN dr.original_body END');
  });

  it('no un-withdraw: resubmit, resolution update, respond and report all close', () => {
    expect(fnSlice('submit_verified_hire_review', 'submit_recruiter_review'))
      .toContain("RAISE EXCEPTION 'review_withdrawn'");
    expect(fnSlice('submit_recruiter_review', 'list_recruiter_reviews'))
      .toContain("RAISE EXCEPTION 'review_withdrawn'");
    expect(fnSlice('update_my_review_resolution', 'recruiter_proof_scores'))
      .toContain("RAISE EXCEPTION 'review_withdrawn'");
    expect(fnSlice('respond_to_recruiter_review', 'report_recruiter_review'))
      .toContain('OR _row.withdrawn_at IS NOT NULL');
    expect(fnSlice('report_recruiter_review', 'update_my_review_resolution'))
      .toContain('OR _row.withdrawn_at IS NOT NULL');
    expect(fnSlice('submit_dispatcher_review', 'my_dispatcher_review_state'))
      .toContain("RAISE EXCEPTION 'dispatcher_review_withdrawn'");
    expect(fnSlice('respond_to_dispatcher_review', 'report_dispatcher_review'))
      .toContain("RAISE EXCEPTION 'dispatcher_review_withdrawn'");
    expect(fnSlice('report_dispatcher_review', 'update_dispatcher_review_resolution'))
      .toContain('AND withdrawn_at IS NULL');
    expect(fnSlice('update_dispatcher_review_resolution'))
      .toContain("RAISE EXCEPTION 'dispatcher_review_withdrawn'");
    // Nothing ever clears withdrawn_at.
    expect(mig).not.toMatch(/withdrawn_at\s*=\s*NULL/);
  });

  it('driver sees own withdrawn state in both status RPCs', () => {
    const status = fnSlice('my_verified_hire_review_status', 'submit_verified_hire_review');
    expect(status).toContain("'review_id'");
    expect(status).toContain("'withdrawn_at'");
    const state = fnSlice('my_dispatcher_review_state', 'respond_to_dispatcher_review');
    expect(state).toContain("'withdrawn_at', _review.withdrawn_at");
  });
});

describe('withdrawn reviews never move scores (client mirror)', () => {
  it('computeSeparateScores excludes withdrawn milestone reviews', () => {
    const mk = (milestone: string, day: string, withdrawn = false) => ({
      milestone, recruiter_rating: 5, company_rating: 5,
      created_at: `2026-${day}T00:00:00Z`,
      withdrawn, withdrawn_at: withdrawn ? '2026-12-15T00:00:00Z' : null,
    });
    const scores = computeSeparateScores([
      mk('30_day', '10-01'), mk('60_day', '11-01'), mk('90_day', '12-01', true),
    ]);
    expect(scores.recruiter_score.review_count).toBe(2);
    expect(scores.recruiter_score.score).toBeNull();
    expect(scores.company_score.review_count).toBe(2);
  });

  it('marker label and detection', () => {
    expect(WITHDRAWN_BY_DRIVER_LABEL).toBe('Withdrawn by driver');
    expect(withdrawnByDriverLabel('2026-12-18T12:00:00Z')).toMatch(/^Withdrawn by driver · Dec 18, 2026$/);
    expect(withdrawnByDriverLabel('2026-12-18T12:00:00Z', true)).toMatch(/^Withdrawn by you · /);
    expect(isWithdrawnReview({ withdrawn: true })).toBe(true);
    expect(isWithdrawnReview({ withdrawn_at: '2026-12-18T00:00:00Z' })).toBe(true);
    expect(isWithdrawnReview({ withdrawn: false, withdrawn_at: null })).toBe(false);
    expect(REVIEW_WITHDRAW_CONFIRM_BODY).toContain('free and final');
    expect(REVIEW_WITHDRAWN_OWN_NOTE).toContain('"Withdrawn by driver"');
  });
});

const scoreBlock = (count: number) => ({
  score: null, review_count: count, threshold: 3,
  insufficient_sample: count < 3, date_from: null, date_to: null,
});

describe('RecruiterReviewsPanel withdraw surfaces', () => {
  it('company sees only the marker: no body, ratings, respond or report controls', async () => {
    h.rpc.mockResolvedValue({
      data: {
        count: 0, score_threshold: 3, can_respond: true,
        recruiter_score: scoreBlock(0), company_score: scoreBlock(0),
        moderation_summary: { under_review: 0, kept: 0, removed: 0 },
        reviews: [{
          id: 'rev-w', rating: null, recruiter_rating: null, company_rating: null,
          body: null, milestone: '60_day', anonymous: null,
          withdrawn: true, withdrawn_at: '2026-12-18T12:00:00Z',
          author_label: 'Withdrawn by driver',
          company_response: null, company_responded_at: null,
          original_body: null, driver_updated_at: null,
          resolution_status: null, resolved_at: null,
          moderation_status: null, moderation_outcome: null,
          is_mine: false, can_report: false,
          created_at: '2026-12-01T00:00:00Z',
          source: 'Verified hire on HaulTrackerPro',
        }],
      },
      error: null,
    });
    render(<RecruiterReviewsPanel recruiterId="rec-w" />);
    expect(await screen.findByText(/Withdrawn by driver · Dec 18, 2026/)).toBeInTheDocument();
    expect(screen.getByText(/does not count in either score/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Company response to review/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Appeal to moderation|Report review/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Withdraw my review' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/Recruiter \d\/5|Company \d\/5/);
  });

  it('driver withdraws own review through the confirm dialog', async () => {
    const review = {
      id: 'rev-mine', rating: 2, recruiter_rating: 2, company_rating: 2,
      body: 'Home time never matched.', milestone: '30_day', anonymous: true,
      withdrawn: false, withdrawn_at: null,
      author_label: 'Anonymous verified hire',
      company_response: null, company_responded_at: null,
      resolution_status: 'none', resolved_at: null,
      moderation_status: 'published', moderation_outcome: null,
      is_mine: true, can_report: false,
      created_at: '2026-12-01T00:00:00Z',
      source: 'Verified hire on HaulTrackerPro',
    };
    let withdrawn = false;
    h.rpc.mockImplementation(async (name: string) => {
      if (name === 'list_recruiter_reviews') {
        return {
          data: {
            count: withdrawn ? 0 : 1, score_threshold: 3, can_respond: false,
            recruiter_score: scoreBlock(withdrawn ? 0 : 1),
            company_score: scoreBlock(withdrawn ? 0 : 1),
            moderation_summary: { under_review: 0, kept: 0, removed: 0 },
            reviews: [withdrawn
              ? { ...review, rating: null, recruiter_rating: null, company_rating: null,
                  body: null, withdrawn: true, withdrawn_at: '2026-12-18T12:00:00Z' }
              : review],
          },
          error: null,
        };
      }
      if (name === 'withdraw_my_recruiter_review') {
        withdrawn = true;
        return { data: { id: 'rev-mine', withdrawn: true, withdrawn_at: '2026-12-18T12:00:00Z' }, error: null };
      }
      return { data: null, error: null };
    });
    render(<RecruiterReviewsPanel recruiterId="rec-mine" />);
    expect(await screen.findByText('Home time never matched.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw my review' }));
    expect(await screen.findByText('Withdraw your review?')).toBeInTheDocument();
    expect(screen.getByText(/free and final/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw review' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith(
      'withdraw_my_recruiter_review', { _review_id: 'rev-mine' }));
    expect(await screen.findByText(/Withdrawn by you · Dec 18, 2026/)).toBeInTheDocument();
    expect(screen.queryByText('Home time never matched.')).toBeNull();
  });
});

describe('dispatcher withdraw surfaces', () => {
  it('owner list shows marker only, no respond control on withdrawn review', async () => {
    const metrics: ProofMetrics = {
      date_from: null, date_to: null,
      reviews: {
        count: 0, sample_size: 0, average_rating: null, driver_score: null,
        driver_score_threshold: 3, review_date_from: null, review_date_to: null,
        insufficient_sample: true, items: [],
      },
    };
    h.rpc.mockResolvedValue({
      data: {
        company_name: 'Acme Dispatch', is_owner: true,
        settings: { is_public: false, share_slug: null, share_enabled: false,
          has_share_link: false, headline: null, sections: {},
          show_location: false, show_dot_mc: false },
        metrics,
        moderation_reviews: [{
          id: 'drev-w', rating: null, body: null, is_anonymous: null,
          withdrawn: true, withdrawn_at: '2026-12-18T12:00:00Z',
          display_name: null, moderation_status: null, report_count: null,
          dispatcher_response: null, original_rating: null, original_body: null,
          driver_updated_at: null, resolved_at: null,
          created_at: '2026-12-01T00:00:00Z',
        }],
      },
      error: null,
    });
    render(<DispatcherProofProfile recruiterId="rec-d" />);
    expect(await screen.findByText(/Withdrawn by driver · Dec 18, 2026/)).toBeTruthy();
    expect(screen.getByText(/text and rating are no longer shown/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save response' })).toBeNull();
    expect(document.body.textContent).not.toMatch(/\d\/5/);
  });

  it('public proof cards render a withdrawn item as marker only, no report button', () => {
    const metrics: ProofMetrics = {
      date_from: null, date_to: null,
      reviews: {
        count: 0, sample_size: 0, average_rating: null, driver_score: null,
        driver_score_threshold: 3, review_date_from: null, review_date_to: null,
        insufficient_sample: true,
        items: [{
          id: 'drev-w', rating: null, body: null, is_anonymous: null,
          withdrawn: true, withdrawn_at: '2026-12-18T12:00:00Z',
          display_name: null, dispatcher_response: null,
          created_at: '2026-12-01T00:00:00Z',
        }],
      },
    };
    render(<ProofMetricCards metrics={metrics} onReportReview={() => {}} />);
    expect(screen.getByText(/Withdrawn by driver · Dec 18, 2026/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Report this review' })).toBeNull();
  });

  it('driver surfaces wire the withdraw RPCs with confirm', () => {
    const panel = read('src/components/opportunities/DriverApplicationsPanel.tsx');
    expect(panel).toContain("rpc('withdraw_my_recruiter_review'");
    expect(panel).toContain('REVIEW_WITHDRAW_CONFIRM_BODY');
    expect(panel).toContain('Only you can withdraw your review, free, at any time.');
    const pub = read('src/pages/DispatcherProofPublic.tsx');
    expect(pub).toContain("rpc('withdraw_my_dispatcher_review'");
    expect(pub).toContain('REVIEW_WITHDRAW_CONFIRM_BODY');
    expect(pub).toContain('Only you can withdraw your review, free, at any time.');
  });
});
