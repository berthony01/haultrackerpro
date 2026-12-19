import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import {
  pct, proofShareUrl, proofVerdict, slugProblem, type ProofMetrics,
} from '@/lib/dispatcherProof';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => h.rpc(...args) },
}));
import { DispatcherProofProfile, ProofMetricCards } from '@/components/dispatch/DispatcherProofProfile';
import { LiveProofQr } from '@/components/proof/LiveProofQr';
import { dispatcherProofPdfSections } from '@/lib/dispatcherProofPdf';
import { PROOF_PDF_LIVE_NOTE, buildProofPdf } from '@/lib/proofPdf';
import { driverScoreLabel } from '@/lib/dispatcherProof';

const sql = readFileSync(
  'supabase/migrations/20261219040400_dispatcher_proof_profile.sql', 'utf8');

const smallMetrics: ProofMetrics = {
  date_from: '2026-12-01', date_to: '2026-12-10',
  volume: { dispatched: 4, completed: 3, cancelled: 1, in_progress: 0, sample_size: 4, insufficient_sample: true },
  completion: { completed: 3, cancelled: 1, sample_size: 4, rate: null, insufficient_sample: true },
  reviews: { count: 1, sample_size: 1, average_rating: null, driver_score: null, driver_score_threshold: 3, review_date_from: '2026-12-09', review_date_to: '2026-12-09', insufficient_sample: true, items: [{
    id: 'r1', rating: 5, body: 'Paid detention without a fight.', is_anonymous: true,
    display_name: null, dispatcher_response: null, created_at: '2026-12-09T00:00:00Z',
    source: 'Verified dispatch relationship on HaulTrackerPro',
  }] },
};

describe('dispatcher proof honesty (pure)', () => {
  it('rates below threshold render as not enough data, never a number', () => {
    expect(pct(null)).toBe('Not enough data yet');
    expect(pct(0.925)).toBe('93%');
  });

  it('verdict is plain about early proof and never invents strength', () => {
    const v = proofVerdict(smallMetrics);
    expect(v.headline).toContain('Early proof: 3 completed loads');
    expect(v.headline).toContain('Rates unlock at 10');
    expect(proofVerdict({ date_from: null, date_to: null }).headline)
      .toContain('No proof yet');
  });

  it('slug rules match the server and share urls carry the token only when given', () => {
    expect(slugProblem('acme-dispatch')).toBeNull();
    expect(slugProblem('Acme Dispatch!')).not.toBeNull();
    expect(slugProblem('admin')).toContain('reserved');
    expect(proofShareUrl('https://x.test', 'acme', 'tok en'))
      .toBe('https://x.test/proof/dispatcher/acme?t=tok%20en');
    expect(proofShareUrl('https://x.test', 'acme'))
      .toBe('https://x.test/proof/dispatcher/acme');
  });
});

describe('dispatcher proof cards', () => {
  it('shows counts, sample size, date range and hides the thin-sample rate', () => {
    render(<ProofMetricCards metrics={smallMetrics} />);
    expect(screen.getByText('4 dispatched')).toBeTruthy();
    expect(screen.getByText(/Based on 4 finished loads so far/)).toBeTruthy();
    expect(screen.getAllByText('Not enough data yet').length).toBeGreaterThan(0);
    expect(screen.getByText(/Verified driver \(anonymous\)/)).toBeTruthy();
    expect(screen.getByText(/driver score shows at 3 verified reviews/)).toBeTruthy();
    expect(screen.getByText('Not enough verified driver reviews yet')).toBeTruthy();
    expect(document.body.textContent).not.toContain('75%');
  });

  it('public rendering shows only sections present in the payload', () => {
    render(<ProofMetricCards metrics={{ date_from: null, date_to: null,
      volume: smallMetrics.volume }} />);
    expect(screen.getByText('Loads dispatched')).toBeTruthy();
    expect(screen.queryByText('Verified anonymous driver score')).toBeNull();
    expect(screen.queryByText('Repeat drivers')).toBeNull();
  });
});

describe('dispatcher proof owner panel', () => {
  it('loads owner proof, shows verdict first and privacy controls default off', async () => {
    h.rpc.mockResolvedValue({ data: {
      company_name: 'Acme Dispatch', is_owner: true,
      settings: { is_public: false, share_slug: null, share_enabled: false,
        has_share_link: false, headline: null, sections: {},
        show_location: false, show_dot_mc: false },
      metrics: smallMetrics, moderation_reviews: [],
    }, error: null });
    render(<DispatcherProofProfile recruiterId="rec-1" />);
    expect(await screen.findByText(/Early proof: 3 completed loads/)).toBeTruthy();
    expect(screen.getByText('Privacy controls')).toBeTruthy();
    expect(screen.getByText(/Private by default/)).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Publish public page' })
      .getAttribute('aria-checked')).toBe('false');
    expect(screen.getByRole('switch', { name: 'Show Loads dispatched' })
      .getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText(/Reviews cannot be deleted/)).toBeTruthy();
    expect(h.rpc).toHaveBeenCalledWith('get_dispatcher_proof_owner',
      { _recruiter_id: 'rec-1' });
  });
});

describe('dispatcher proof SQL contract', () => {
  it('is private by default with hashed share token and revoke path', () => {
    expect(sql).toContain('is_public boolean NOT NULL DEFAULT false');
    expect(sql).toContain("sections jsonb NOT NULL DEFAULT '{}'::jsonb");
    expect(sql).toContain('share_token_hash');
    expect(sql).toContain("encode(digest(_token,'sha256'),'hex')");
    expect(sql).toContain('revoke_dispatcher_proof_share_link');
    expect(sql).toContain('share_enabled = false, share_token_hash = NULL');
  });

  it('metrics use canonical records only, thresholds null the rates, no pay or names', () => {
    expect(sql).toContain('carrier_driver_relationships');
    expect(sql).toContain('load_accessorials');
    expect(sql).toContain('pod_submitted_date');
    expect(sql).toContain('insufficient_sample');
    expect(sql).toContain('>= 10');
    expect(sql).not.toMatch(/estimated_pay|actual_pay|gross_revenue|rate_per_mile/);
    expect(sql).not.toMatch(/rank\(\)|dense_rank|row_number/);
    // No on-time claim: canonical loads have no appointment timestamps.
    expect(sql).toContain('No on-time metric');
    expect(sql).not.toContain("'on_time'");
  });

  it('public RPC returns only enabled sections and is the only anon surface', () => {
    expect(sql).toContain('_metrics := _metrics - _key');
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.get_dispatcher_proof_public(text,text) TO anon, authenticated');
    expect(sql).toContain(
      'REVOKE ALL ON FUNCTION public.dispatcher_proof_metrics(uuid)');
    expect(sql).toContain('REVOKE ALL ON public.dispatcher_proof_profiles FROM PUBLIC, anon, authenticated');
    expect(sql).toContain('REVOKE ALL ON public.dispatcher_reviews FROM PUBLIC, anon, authenticated');
  });

  it('reviews require a completed dispatched load, anonymous default, respond never delete', () => {
    expect(sql).toContain('is_anonymous boolean NOT NULL DEFAULT true');
    expect(sql).toContain('dispatcher_review_requires_completed_load');
    expect(sql).toContain('respond_to_dispatcher_review');
    expect(sql).toContain('report_dispatcher_review');
    expect(sql).toContain("moderation_status IN ('visible','flagged','hidden')");
    expect(sql).not.toMatch(/DELETE FROM public\.dispatcher_reviews/);
    // Anonymous identity is withheld even in the owner moderation view.
    expect(sql).toContain('CASE WHEN dr.is_anonymous THEN NULL');
  });

  it('owner settings and share links are owner-only; metrics need loads_view', () => {
    expect(sql).toContain('is_recruiter_workspace_owner(_recruiter_id)');
    expect(sql).toContain("'loads_view'::public.recruiter_workspace_permission");
    expect(sql).toContain('dispatcher_proof_slug_taken');
  });
});


describe('proof PDF and live QR', () => {
  it('PDF sections respect privacy settings and carry sample size, range, labels', () => {
    const sections = dispatcherProofPdfSections(smallMetrics,
      { volume: true, completion: true, reviews: false });
    expect(sections.map(x => x.title)).toEqual(['Loads dispatched', 'Completion rate']);
    const all = sections.flatMap(x => x.lines).join(' ');
    expect(all).toContain('Sample size: 4');
    expect(all).toContain('Insufficient sample');
    expect(all).toContain('Not enough data yet');
    expect(all).not.toContain('driver score');
  });

  it('PDF builder prints company, generated date and live source-of-truth note', () => {
    const doc = buildProofPdf({
      title: 'Dispatcher Proof Profile', companyName: 'Acme Dispatch',
      generatedAt: new Date('2026-12-19T12:00:00Z'),
      liveUrl: 'https://example.test/proof/dispatcher/acme?t=secret-token',
      sections: dispatcherProofPdfSections(smallMetrics, { volume: true, reviews: true }),
    });
    const raw = doc.output();
    expect(raw).toContain('Acme Dispatch');
    expect(raw).toContain('Generated');
    expect(PROOF_PDF_LIVE_NOTE).toContain('live profile is the current source of truth');
    expect(PROOF_PDF_LIVE_NOTE).toContain('regenerated or revoked');
    expect(PROOF_PDF_LIVE_NOTE).toContain('public page stays live until unpublished');
  });

  it('QR is generated client-side as inline SVG, never an external QR service', () => {
    const { container } = render(
      <LiveProofQr url="https://example.test/proof/dispatcher/acme?t=secret-token" />);
    expect(screen.getByTestId('live-proof-qr')).toBeTruthy();
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.querySelector('img')).toBeNull();
    const qrSource = readFileSync('src/components/proof/LiveProofQr.tsx', 'utf8');
    const panelSource = readFileSync(
      'src/components/dispatch/DispatcherProofProfile.tsx', 'utf8');
    expect(qrSource).toContain("from 'react-qr-code'");
    expect(qrSource + panelSource).not.toMatch(/qrserver|api\.qr|quickchart|chart\.googleapis/);
    expect(panelSource).toContain('Download proof PDF');
    expect(panelSource).toContain('does not unpublish a public page');
  });
});

describe('verified anonymous driver score', () => {
  it('below 3 verified reviews there is no score, count still shows', () => {
    const label = driverScoreLabel(smallMetrics);
    expect(label.value).toBe('Not enough verified driver reviews yet');
    expect(label.detail).toContain('1 verified review so far');
    expect(label.detail).toContain('shows at 3 verified reviews');
  });

  it('at threshold the score shows with count and date range, no names', () => {
    const label = driverScoreLabel({ ...smallMetrics, reviews: {
      count: 4, sample_size: 4, average_rating: 4.5, driver_score: 4.5,
      driver_score_threshold: 3, review_date_from: '2026-11-01',
      review_date_to: '2026-12-10', insufficient_sample: false, items: [],
    } });
    expect(label.value).toBe('4.5 / 5 driver score');
    expect(label.detail).toContain('From 4 verified driver reviews');
    expect(label.detail).toContain('2026-11-01 to 2026-12-10');
    expect(label.detail).toContain('no driver names');
  });

  it('SQL computes the score from verified reviews only, threshold 3', () => {
    expect(sql).toContain("'driver_score'");
    expect(sql).toContain('rev.review_count >= 3');
    expect(sql).toContain('review_date_from');
  });
});

describe('resolution-only driver updates', () => {
  it('only the author driver can update or mark resolved; company cannot edit', () => {
    expect(sql).toContain('update_dispatcher_review_resolution');
    expect(sql).toContain('_row.driver_user_id <> auth.uid()');
    expect(sql).toContain('original_rating');
    expect(sql).toContain('driver_updated_at = now()');
    expect(sql).toContain('resolved_at');
    // No company/dispatcher edit path exists for rating or body.
    expect(sql).not.toMatch(/dispatcher_edit|company_edit|edit_dispatcher_review/);
    const respond = sql.slice(sql.indexOf('respond_to_dispatcher_review'),
      sql.indexOf('report_dispatcher_review'));
    expect(respond).not.toMatch(/SET[\s\S]*rating\s*=/);
  });

  it('public page carries anti-coercion copy and the resolution RPC', () => {
    const page = readFileSync('src/pages/DispatcherProofPublic.tsx', 'utf8');
    expect(page).toContain('update_dispatcher_review_resolution');
    expect(page).toContain('Only you can update this review or mark it resolved');
    expect(page).toContain('you never have to change anything');
    expect(page).toContain('Mark resolved');
    const panel = readFileSync(
      'src/components/dispatch/DispatcherProofProfile.tsx', 'utf8');
    expect(panel).toContain('Updated by driver after response/resolution');
  });
});


describe('reviews and scores are free for every verified driver', () => {
  it('no Pro or paid-plan gate in review, score, resolution, or viewing paths', () => {
    const sources = [
      sql,
      readFileSync('src/components/dispatch/DispatcherProofProfile.tsx', 'utf8'),
      readFileSync('src/pages/DispatcherProofPublic.tsx', 'utf8'),
      readFileSync('src/lib/dispatcherProof.ts', 'utf8'),
      readFileSync('src/lib/dispatcherProofPdf.ts', 'utf8'),
    ].join('\n');
    expect(sources).not.toMatch(/has_driver_pro|is_pro\b|pro_required|plan_tier|subscription_status|entitlement|paywall|upgrade to|requires_pro/i);
    expect(sql).toContain('FREE for every verified driver');
    // Verification is the only gate on writing a review.
    expect(sql).toContain('dispatcher_review_requires_completed_load');
  });

  it('UI copy states reviews and scores are free for every verified driver', () => {
    const page = readFileSync('src/pages/DispatcherProofPublic.tsx', 'utf8');
    const panel = readFileSync(
      'src/components/dispatch/DispatcherProofProfile.tsx', 'utf8');
    expect(page).toContain('free for every verified driver');
    expect(panel).toContain('free for every verified driver');
  });
});
