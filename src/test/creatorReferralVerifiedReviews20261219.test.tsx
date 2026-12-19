import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import {
  CREATOR_DISCLOSURE,
  buildCreatorCaption,
  creatorHandleError,
  creatorPayoutLabel,
  creatorShareUrl,
  needsPayoutConfirm,
  normalizeCreatorHandle,
} from '@/lib/opportunities/creatorReferral';
import {
  computeSeparateScores,
  driverScoreHeadline,
  milestoneEligibility,
  recruiterProofPdfLines,
  reviewAuthorLabel,
  reviewMilestoneLabel,
} from '@/lib/opportunities/verifiedHireReviews';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: h.rpc },
}));
import { RecruiterReviewsPanel } from '@/components/opportunities/RecruiterReviewsPanel';

const read = (p: string) => readFileSync(p, 'utf8');
const mig = read('supabase/migrations/20261219040300_creator_referral_verified_reviews.sql');

describe('creator referral helpers', () => {
  it('tracked link reuses share_ref attribution with creator source', () => {
    const url = creatorShareUrl('job-1', 'creator-9');
    expect(url).toContain('/jobs/job-1?');
    expect(url).toContain('ref=creator-9');
    expect(url).toContain('utm_source=creator');
    expect(url).toContain('utm_medium=creator_referral');
  });

  it('handle rules match the server and reserved names are blocked', () => {
    expect(normalizeCreatorHandle('  @Bert_Trucking ')).toBe('bert_trucking');
    expect(creatorHandleError('bert-trucking')).toBeNull();
    expect(creatorHandleError('ab')).toMatch(/3 to 30/);
    expect(creatorHandleError('admin')).toMatch(/reserved/);
    expect(creatorHandleError('bad handle!')).toMatch(/3 to 30/);
  });

  it('every caption carries disclosure, snapshot warning terms, no income promise', () => {
    for (const id of ['straight', 'checklist', 'short', 'unknown-template']) {
      const caption = buildCreatorCaption(id, {
        title: 'Regional Driver',
        companyName: 'Acme Freight',
        link: 'https://haultrackerpro.com/jobs/1?ref=x',
        bonusAmount: 1000,
        waitingPeriodDays: 90,
      });
      expect(caption).toContain(CREATOR_DISCLOSURE);
      expect(caption).toContain('#ad');
      expect(caption).not.toMatch(/guaranteed (income|bonus|pay)|you will earn|make \$\d+ guaranteed/i);
    }
    const straight = buildCreatorCaption('straight', {
      title: 'Regional Driver', companyName: 'Acme Freight',
      link: 'https://example.com/j', bonusAmount: 1000, waitingPeriodDays: 90,
    });
    expect(straight).toContain('currently lists a $1,000 referral bonus');
    expect(straight).toContain('locked when a credited referral is created');
  });

  it('payout labels never claim HaulTrackerPro paid anyone', () => {
    expect(creatorPayoutLabel({ status: 'marked_paid_externally', referrer_receipt_status: 'pending' }))
      .toMatch(/confirm receipt/);
    expect(creatorPayoutLabel({ status: 'marked_paid_externally', referrer_receipt_status: 'confirmed' }))
      .toMatch(/receipt confirmed by you/);
    expect(creatorPayoutLabel({ status: 'eligible_for_bonus' }))
      .toMatch(/waiting on company payment/);
    expect(needsPayoutConfirm({ status: 'marked_paid_externally', referrer_receipt_status: 'pending' })).toBe(true);
    expect(needsPayoutConfirm({ status: 'eligible_for_bonus' })).toBe(false);
  });
});

describe('verified hire review helpers', () => {
  const hired = '2026-09-01T00:00:00Z';
  it('milestones unlock at 30/60/90 days from the hire date', () => {
    expect(milestoneEligibility('30_day', hired, 'hired', new Date('2026-09-30T00:00:00Z')).eligible).toBe(false);
    expect(milestoneEligibility('30_day', hired, 'hired', new Date('2026-10-01T00:00:00Z')).eligible).toBe(true);
    expect(milestoneEligibility('90_day', hired, 'hired', new Date('2026-11-29T00:00:00Z')).eligible).toBe(false);
    expect(milestoneEligibility('90_day', hired, 'hired', new Date('2026-11-30T00:00:00Z')).eligible).toBe(true);
  });

  it('exit needs a hire, non-hires never review, missing hire date is honest', () => {
    expect(milestoneEligibility('exit', hired, 'hired').eligible).toBe(true);
    expect(milestoneEligibility('exit', hired, 'interviewing').eligible).toBe(false);
    expect(milestoneEligibility('30_day', null, 'hired').reason).toMatch(/server will confirm/);
  });

  it('anonymous is the default label and legacy reviews are not relabeled', () => {
    expect(reviewAuthorLabel({})).toBe('Anonymous verified hire');
    expect(reviewAuthorLabel({ anonymous: false })).toBe('Verified driver');
    expect(reviewMilestoneLabel('post_hire')).toBe('Verified hire review');
    expect(reviewMilestoneLabel('60_day')).toBe('60 days after hire');
  });
});

describe('migration contract', () => {
  it('creator marketplace: profile, dashboard, both marketplace sides, anti-fraud', () => {
    for (const needle of [
      'creator_referral_profiles',
      'upsert_my_creator_referral_profile',
      'creator_disclosure_required',
      'creator_handle_taken',
      'my_creator_referral_dashboard',
      'list_creator_referral_opportunities',
      'list_creator_referral_creators',
      'creator_referral_antifraud_guard',
      'trg_zz_creator_referral_antifraud',
      'one credited referral per driver + opportunity',
      'company owner cannot earn referral credit on own job',
      'self-referral: never credited',
      "source_kind text NOT NULL DEFAULT 'driver'",
    ]) expect(mig).toContain(needle);
  });

  it('reviews: milestones, anonymous default, response, report, moderation', () => {
    for (const needle of [
      "milestone text NOT NULL DEFAULT 'post_hire'",
      "'30_day', '60_day', '90_day', 'exit'",
      'anonymous boolean NOT NULL DEFAULT true',
      'company_response',
      'moderation_status',
      'recruiter_review_reports',
      'recruiter_reviews_application_milestone_unique',
      'verified_hire_started_at',
      'my_verified_hire_review_status',
      'submit_verified_hire_review',
      'review_milestone_not_reached',
      'review_exit_attestation_required',
      'Anonymous verified hire',
      'respond_to_recruiter_review',
      'report_recruiter_review',
      'admin_list_reported_recruiter_reviews',
      'admin_moderate_recruiter_review',
      "r.moderation_status <> 'hidden'",
    ]) expect(mig).toContain(needle);
  });

  it('never fabricates and never processes payment', () => {
    expect(mig).not.toMatch(/INSERT INTO public\.recruiter_reviews \([^)]*\)\s*VALUES \(\s*'/);
    expect(mig).not.toMatch(/INSERT INTO public\.creator_referral_profiles \([^)]*\)\s*VALUES \(\s*'/);
    expect(mig).toMatch(/does not process or guarantee referral payments/);
    expect(mig).not.toMatch(/stripe|checkout|payouts\.create/i);
  });

  it('frontend integration points exist', () => {
    expect(read('src/components/opportunities/DriverReferralsPanel.tsx'))
      .toContain('<CreatorReferralKit isPro={isPro} />');
    expect(read('src/components/opportunities/RecruiterReferralsPanel.tsx'))
      .toContain('<CreatorMarketplaceDirectory />');
    expect(read('src/components/opportunities/DriverApplicationsPanel.tsx'))
      .toContain('submit_verified_hire_review');
    expect(read('src/components/opportunities/DriverApplicationsPanel.tsx'))
      .toContain('Post anonymously');
    expect(read('src/components/opportunities/OpportunityDetail.tsx'))
      .toContain('<RecruiterReviewsPanel recruiterId={o.recruiter_id} />');
    expect(read('src/pages/Admin.tsx')).toContain('<AdminReviewModerationPanel />');
    expect(read('src/components/opportunities/CreatorReferralKit.tsx'))
      .toContain('confirm_referral_receipt');
  });
});

describe('RecruiterReviewsPanel', () => {
  it('shows anonymous milestone review, company response form and report control', async () => {
    h.rpc.mockImplementation(async (name: string) => {
      if (name === 'list_recruiter_reviews') {
        return {
          data: {
            count: 1,
            score_threshold: 3,
            recruiter_score: { score: null, review_count: 1, threshold: 3, insufficient_sample: true, date_from: '2026-12-01T00:00:00Z', date_to: '2026-12-01T00:00:00Z' },
            company_score: { score: null, review_count: 1, threshold: 3, insufficient_sample: true, date_from: '2026-12-01T00:00:00Z', date_to: '2026-12-01T00:00:00Z' },
            moderation_summary: { under_review: 0, kept: 0, removed: 0 },
            can_respond: true,
            reviews: [{
              id: 'rev-1', rating: 4, recruiter_rating: 5, company_rating: 3,
              body: 'Pay matched the listing.',
              milestone: '60_day', anonymous: true,
              author_label: 'Anonymous verified hire',
              company_response: null, company_responded_at: null,
              moderation_status: 'published', is_mine: false, can_report: true,
              created_at: '2026-12-01T00:00:00Z',
              source: 'Verified hire on HaulTrackerPro',
            }],
          },
          error: null,
        };
      }
      return { data: { id: 'rev-1' }, error: null };
    });
    render(<RecruiterReviewsPanel recruiterId="rec-1" />);
    expect(await screen.findByText('Pay matched the listing.')).toBeInTheDocument();
    expect(screen.getByText('60 days after hire')).toBeInTheDocument();
    expect(screen.getByText(/Anonymous verified hire/)).toBeInTheDocument();
    const box = screen.getByLabelText(/Company response to review/);
    fireEvent.change(box, { target: { value: 'Thanks for the honest review.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Post company response' }));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith(
      'respond_to_recruiter_review',
      { _review_id: 'rev-1', _response: 'Thanks for the honest review.', _claims_resolution: false },
    ));
    expect(screen.getByRole('button', { name: /Appeal to moderation/ })).toBeInTheDocument();
  });

  it('empty state is honest, no fabricated average', async () => {
    h.rpc.mockResolvedValue({
      data: {
        count: 0, score_threshold: 3, can_respond: false, reviews: [],
        recruiter_score: { score: null, review_count: 0, threshold: 3, insufficient_sample: true, date_from: null, date_to: null },
        company_score: { score: null, review_count: 0, threshold: 3, insufficient_sample: true, date_from: null, date_to: null },
        moderation_summary: { under_review: 0, kept: 0, removed: 0 },
      },
      error: null,
    });
    render(<RecruiterReviewsPanel recruiterId="rec-2" />);
    expect(await screen.findByText(/No verified hire reviews yet/)).toBeInTheDocument();
    expect(screen.getAllByText(/Not enough verified driver reviews yet/).length).toBeGreaterThanOrEqual(2);
  });
});

describe('separate Recruiter Score and Company Score', () => {
  const mk = (milestone: string, recruiter: number | null, company: number | null, day: string) => ({
    milestone, recruiter_rating: recruiter, company_rating: company,
    created_at: `2026-${day}T00:00:00Z`,
  });

  it('threshold: below 3 verified milestone reviews no score shows, count and range do', () => {
    const scores = computeSeparateScores([
      mk('30_day', 5, 1, '10-01'), mk('60_day', 5, 1, '11-01'),
    ]);
    expect(scores.recruiter_score.score).toBeNull();
    expect(scores.company_score.score).toBeNull();
    expect(scores.recruiter_score.review_count).toBe(2);
    expect(driverScoreHeadline('Recruiter Score', scores.recruiter_score))
      .toMatch(/not enough verified driver reviews yet \(2 of 3/);
  });

  it('separation: recruiter ratings never move company score and vice versa', () => {
    const base = [
      mk('30_day', 5, 2, '10-01'), mk('60_day', 5, 2, '11-01'), mk('90_day', 4, 2, '12-01'),
    ];
    const scores = computeSeparateScores(base);
    expect(scores.recruiter_score.score).toBe(4.67);
    expect(scores.company_score.score).toBe(2);
    const recruiterChanged = computeSeparateScores(
      base.map((r) => ({ ...r, recruiter_rating: 1 })));
    expect(recruiterChanged.company_score.score).toBe(2);
    const companyChanged = computeSeparateScores(
      base.map((r) => ({ ...r, company_rating: 5 })));
    expect(companyChanged.recruiter_score.score).toBe(4.67);
  });

  it('legacy post_hire and hidden reviews never move either score', () => {
    const scores = computeSeparateScores([
      mk('post_hire', 1, 1, '09-01'), mk('post_hire', 1, 1, '09-02'),
      mk('post_hire', 1, 1, '09-03'),
      { ...mk('30_day', 1, 1, '10-01'), moderation_status: 'hidden' },
    ]);
    expect(scores.recruiter_score.review_count).toBe(0);
    expect(scores.company_score.review_count).toBe(0);
  });

  it('PDF lines show both scores separately with live source of truth', () => {
    const lines = recruiterProofPdfLines({
      recruiterName: 'Sam Recruiter', companyName: 'Acme Freight',
      recruiterScore: { score: 4.67, review_count: 3, threshold: 3, insufficient_sample: false, date_from: '2026-10-01T00:00:00Z', date_to: '2026-12-01T00:00:00Z' },
      companyScore: { score: null, review_count: 2, threshold: 3, insufficient_sample: true, date_from: '2026-10-01T00:00:00Z', date_to: '2026-11-01T00:00:00Z' },
      moderationSummary: { under_review: 1, kept: 1, removed: 0 },
      liveUrl: 'https://haultrackerpro.com/proof/recruiter/sam?t=abc',
      generatedAt: new Date('2026-12-19T12:00:00Z'),
    }).join('\n');
    expect(lines).toContain('Recruiter Score: 4.67 from 3 verified driver reviews');
    expect(lines).toContain('Company Score: not enough verified driver reviews yet');
    expect(lines).toContain('separate and never blended');
    expect(lines).toContain('live profile is the source of truth');
    expect(lines).toContain('regenerated or revoked');
    expect(lines).toContain('public page stays live until unpublished');
    expect(lines).not.toMatch(/driver name:|\$\d+\/week/i);
  });
});

describe('resolution updates, cannot erase, free for verified drivers', () => {
  it('migration: author-only resolution update preserves original', () => {
    for (const needle of [
      'update_my_review_resolution',
      'review_update_author_only',
      'review_resolution_requires_response',
      'original_recruiter_rating',
      'original_company_rating',
      'original_body',
      'driver_updated_at',
      'resolved_by_driver',
      'company_resolution_claimed_at',
      'moderation_outcome',
      "'under_review', 'kept', 'removed'",
      'recruiter_proof_profiles',
      'recruiter_proof_scores',
      'get_recruiter_proof_public',
      'rotate_recruiter_proof_share_link',
      'revoke_recruiter_proof_share_link',
    ]) expect(mig).toContain(needle);
  });

  it('company respond/appeal RPCs cannot edit rating or body', () => {
    const respond = mig.slice(
      mig.indexOf('CREATE OR REPLACE FUNCTION public.respond_to_recruiter_review'),
      mig.indexOf('CREATE OR REPLACE FUNCTION public.report_recruiter_review'));
    expect(respond).toContain('company_response = btrim(_response)');
    expect(respond).not.toMatch(/SET[^;]*\brating\s*=/);
    expect(respond).not.toMatch(/DELETE FROM public\.recruiter_reviews/);
    expect(mig).not.toMatch(/DELETE FROM public\.recruiter_reviews/);
  });

  it('no Pro or paid-plan gate on reviews, scores or resolution updates', () => {
    const reviewSql = mig.slice(mig.indexOf('-- 4. Verified hire reviews'));
    expect(reviewSql).not.toMatch(/driver_has_active_pro|isPro|paid.plan|upgrade/i);
    for (const file of [
      'src/components/opportunities/RecruiterReviewsPanel.tsx',
      'src/components/opportunities/RecruiterProofPanel.tsx',
      'src/pages/RecruiterProofPublic.tsx',
      'src/lib/opportunities/verifiedHireReviews.ts',
    ]) {
      expect(read(file)).not.toMatch(/isPro|driver_has_active_pro|Upgrade to Pro/);
    }
    expect(read('src/components/opportunities/DriverApplicationsPanel.tsx'))
      .toContain('free for every verified driver, no Pro needed');
    expect(read('src/components/opportunities/RecruiterReviewsPanel.tsx'))
      .toContain('Free for every verified driver');
  });

  it('QR is client-side only, no external QR service anywhere in share UI', () => {
    for (const file of [
      'src/components/opportunities/CreatorReferralKit.tsx',
      'src/components/opportunities/JobSharePanel.tsx',
      'src/components/opportunities/RecruiterProofPanel.tsx',
    ]) {
      const source = read(file);
      expect(source).toMatch(/from 'react-qr-code'|LiveProofQr/);
      expect(source).not.toMatch(/qrserver|api\.qr|quickchart|chart\.googleapis/);
    }
    expect(read('package.json')).toContain('"react-qr-code"');
    expect(read('src/components/opportunities/CreatorReferralKit.tsx'))
      .not.toContain('No QR image is generated here yet');
  });

  it('proof route and PDF generation are wired', () => {
    expect(read('src/App.tsx')).toContain('/proof/recruiter/:slug');
    const panel = read('src/components/opportunities/RecruiterProofPanel.tsx');
    expect(panel).toContain("await import('jspdf')");
    expect(panel).toContain('recruiterProofPdfLines');
    expect(panel).toContain('Download proof PDF');
    expect(panel).toContain('Private by');
    expect(read('src/pages/RecruiterProofPublic.tsx'))
      .toContain('get_recruiter_proof_public');
  });
});
