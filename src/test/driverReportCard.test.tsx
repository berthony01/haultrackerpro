import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import {
  REPORT_CATEGORIES, categoryScoreLabel, computeCategories,
  ratingCountsTowardScore, reportCardVerdict, reportShareUrl,
  type MyReportCard, type ReportRating,
} from '@/lib/driverReportCard';
import { driverReportCardPdfSections } from '@/lib/driverReportCardPdf';
import { PROOF_PDF_LIVE_NOTE, buildProofPdf } from '@/lib/proofPdf';

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => h.rpc(...args) },
}));
import {
  DriverReportCardPanel, ReportCategoryCards, ReportRatingList,
} from '@/components/proof/DriverReportCardPanel';
import { CompanyRateDriverPanel } from '@/components/dispatch/CompanyRateDriverPanel';
import { LiveProofQr } from '@/components/proof/LiveProofQr';

const sql = readFileSync(
  'supabase/migrations/20261219040500_driver_report_card.sql', 'utf8');
const panelSource = readFileSync(
  'src/components/proof/DriverReportCardPanel.tsx', 'utf8');
const companySource = readFileSync(
  'src/components/dispatch/CompanyRateDriverPanel.tsx', 'utf8');
const libSource = readFileSync('src/lib/driverReportCard.ts', 'utf8');

const NOW = new Date('2026-12-19T00:00:00Z');
let seq = 0;
const rating = (over: Partial<ReportRating> = {}): ReportRating => ({
  id: `r${++seq}`, category: 'safety', score: 5,
  factual_basis: 'Delivered on time, POD uploaded same day.',
  company_name: 'Acme Dispatch', basis_type: 'dispatched_load',
  basis_label: 'Verified dispatched load on HaulTrackerPro',
  created_at: '2026-12-01T00:00:00Z', expires_at: '2027-12-01T00:00:00Z',
  is_expired: false, dispute_status: 'none', dispute_note: null,
  disputed_at: null, company_response: null, company_responded_at: null,
  moderation_status: 'visible', moderation_outcome: null,
  moderation_note: null, moderated_at: null, ...over,
});

const emptyCard = (over: Partial<MyReportCard> = {}): MyReportCard => ({
  driver_name: 'Bert Driver', threshold: 3, expiry_months: 12,
  settings: { is_public: false, share_slug: null, share_enabled: false,
    has_share_link: false, headline: null, sections: {}, show_name: false },
  categories: computeCategories([], NOW), ratings: [], bonuses: [], ...over,
});

describe('driver report card categories and threshold', () => {
  it('has exactly the five locked categories', () => {
    expect(REPORT_CATEGORIES.map(c => c.key)).toEqual([
      'communication', 'safety', 'reliability', 'paperwork', 'professionalism',
    ]);
    expect(sql).toContain("'communication','safety','reliability','paperwork'");
  });

  it('no invented score below 3 eligible ratings; count always shows', () => {
    const cats = computeCategories([rating(), rating({ score: 1 })], NOW);
    expect(cats.safety.score).toBeNull();
    expect(cats.safety.insufficient_sample).toBe(true);
    const label = categoryScoreLabel(cats.safety);
    expect(label.value).toBe('Not enough verified ratings yet');
    expect(label.detail).toContain('2 eligible verified ratings');
    expect(label.detail).toContain('shows at 3');
    render(<ReportCategoryCards categories={cats} />);
    expect(screen.getAllByText('Not enough verified ratings yet').length).toBe(5);
    expect(document.body.textContent).not.toContain('/ 5');
  });

  it('score at 3+ with count and date range', () => {
    const cats = computeCategories([
      rating({ score: 5, created_at: '2026-10-01T00:00:00Z' }),
      rating({ score: 4, created_at: '2026-11-01T00:00:00Z' }),
      rating({ score: 4, created_at: '2026-12-01T00:00:00Z' }),
    ], NOW);
    expect(cats.safety.score).toBe(4.33);
    const label = categoryScoreLabel(cats.safety);
    expect(label.value).toBe('4.33 / 5');
    expect(label.detail).toContain('From 3 verified ratings');
    expect(label.detail).toContain('2026');
    expect(sql).toContain('eligible_count >= 3');
  });

  it('verdict never invents strength on an empty card', () => {
    const v = reportCardVerdict(emptyCard());
    expect(v.headline).toContain('No verified ratings yet');
    expect(v.nextAction).toContain('Nothing can be added behind your back');
  });
});

describe('driver sees rater identity, dispute and expiry', () => {
  it('rating list names the company, date, basis and expiry', () => {
    render(<ReportRatingList ratings={[rating()]} />);
    expect(screen.getByText(/from Acme Dispatch/)).toBeTruthy();
    expect(screen.getByText(/Delivered on time/)).toBeTruthy();
    expect(screen.getByText(/Expires from scores/)).toBeTruthy();
    // No anonymous-to-driver mode exists in schema or UI.
    expect(sql).not.toContain('is_anonymous');
    expect(sql).toContain('company_name_snapshot text NOT NULL');
  });

  it('disputed rating is excluded from scores and the driver note shows', () => {
    const disputed = rating({
      score: 1, dispute_status: 'open',
      dispute_note: 'POD was uploaded the same day; paperwork record shows it.',
    });
    expect(ratingCountsTowardScore(disputed, NOW)).toBe(false);
    const cats = computeCategories([
      rating({ score: 5 }), rating({ score: 5 }), disputed,
    ], NOW);
    expect(cats.safety.eligible_count).toBe(2);
    expect(cats.safety.score).toBeNull();
    expect(cats.safety.disputed_count).toBe(1);
    render(<ReportRatingList ratings={[disputed]} />);
    expect(screen.getByText(/Disputed by driver\. Excluded from scores/)).toBeTruthy();
    expect(screen.getByText(/Driver note: POD was uploaded/)).toBeTruthy();
    // Server: dispute exclusion + company can respond, never edit dispute.
    expect(sql).toContain("r.dispute_status IN ('none','rejected')");
    expect(sql).toContain('respond_to_driver_report_dispute');
    const respondFn = sql.slice(sql.indexOf('respond_to_driver_report_dispute'),
      sql.indexOf('admin_moderate_driver_report_dispute'));
    expect(respondFn).not.toContain('dispute_note =');
    expect(sql).toContain('admin_moderate_driver_report_dispute');
    expect(sql).toContain("'dispute_upheld','dispute_rejected'");
  });

  it('expired ratings leave the score and show as expired history', () => {
    const expired = rating({
      score: 1, created_at: '2025-01-01T00:00:00Z',
      expires_at: '2026-01-01T00:00:00Z', is_expired: true,
    });
    expect(ratingCountsTowardScore(expired, NOW)).toBe(false);
    const cats = computeCategories([
      rating({ score: 5 }), rating({ score: 5 }), rating({ score: 5 }), expired,
    ], NOW);
    expect(cats.safety.score).toBe(5);
    expect(cats.safety.expired_count).toBe(1);
    render(<ReportRatingList ratings={[expired]} />);
    expect(screen.getByText('Expired history')).toBeTruthy();
    expect(sql).toContain("interval '12 months'");
    expect(sql).toContain('expires_at > now()');
  });

  it('ratings require a completed load or verified hire, company staff only', () => {
    expect(sql).toContain('driver_report_rating_requires_completed_load');
    expect(sql).toContain('driver_report_rating_requires_verified_hire');
    expect(sql).toContain("'loads_dispatch'::public.recruiter_workspace_permission");
    expect(sql).toContain('is_recruiter_workspace_owner');
    // A company sees only its own ratings: no cross-company read path.
    expect(sql).toContain('WHERE recruiter_id = _recruiter_id');
    expect(sql.toLowerCase()).not.toContain('do_not_hire');
    expect(sql.toLowerCase()).not.toMatch(/create table[^;]*leaderboard|rank\(\) over/);
    expect(libSource).toContain('no secret blacklist');
    expect(panelSource).toContain('ANTI_BLACKLIST_COPY');
  });
});

describe('share privacy, QR and PDF', () => {
  it('private by default: empty sections, slug page off, link off', () => {
    expect(sql).toContain('is_public boolean NOT NULL DEFAULT false');
    expect(sql).toContain("sections jsonb NOT NULL DEFAULT '{}'::jsonb");
    expect(sql).toContain('share_enabled boolean NOT NULL DEFAULT false');
    expect(reportShareUrl('https://x.test', 'bert', 'tok en'))
      .toBe('https://x.test/proof/driver/bert?t=tok%20en');
    // Revoke kills the token; public RPC is the only anon path.
    expect(sql).toContain('revoke_my_driver_report_card_share_link');
    expect(sql).toContain('share_token_hash = NULL');
    expect(sql).toContain(
      'GRANT EXECUTE ON FUNCTION public.get_driver_report_card_public(text,text) TO anon, authenticated');
    expect(sql).toContain(
      'REVOKE ALL ON public.driver_report_ratings FROM PUBLIC, anon, authenticated');
  });

  it('driver panel defaults sharing off and states anti-blacklist copy', async () => {
    h.rpc.mockResolvedValue({ data: emptyCard(), error: null });
    render(<DriverReportCardPanel />);
    expect((await screen.findAllByText(/No verified ratings yet/)).length).toBeGreaterThan(0);
    expect(screen.getByText(/There is no secret blacklist/)).toBeTruthy();
    expect(screen.getByText(/Private by default/)).toBeTruthy();
    expect(screen.getByText(/Free for every verified driver/)).toBeTruthy();
    const switches = screen.getAllByRole('switch');
    expect(switches.length).toBeGreaterThanOrEqual(8);
    for (const s of switches) expect(s.getAttribute('aria-checked')).toBe('false');
  });

  it('QR is client-side only, no external QR service URL', () => {
    const { container } = render(
      <LiveProofQr url="https://x.test/proof/driver/bert?t=secret" />);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.innerHTML).not.toMatch(/https?:\/\/(?!x\.test|www\.w3\.org)/);
    for (const src of [panelSource, companySource, libSource]) {
      expect(src).not.toMatch(/qrserver|quickchart|chart\.googleapis|api\.qr/);
    }
  });

  it('PDF includes only enabled sections, dispute notes, live note', () => {
    const disputed = rating({
      dispute_status: 'company_responded',
      dispute_note: 'POD was uploaded the same day.',
      company_response: 'Records checked; POD timestamp confirmed.',
    });
    const card = emptyCard({
      ratings: [disputed, rating({ category: 'paperwork' })],
      categories: computeCategories([disputed], NOW),
    });
    const sections = driverReportCardPdfSections(card,
      { safety: true, rating_details: true });
    const text = sections.flatMap(s => [s.title, ...s.lines]).join('\n');
    expect(text).toContain('Safety');
    expect(text).not.toContain('Paperwork\n');
    expect(text).toContain('Driver note: POD was uploaded');
    expect(text).toContain('Company response:');
    expect(text).toContain('no secret blacklist');
    expect(driverReportCardPdfSections(card, {})).toEqual([]);
    const doc = buildProofPdf({
      title: 'Driver Report Card', companyName: 'Verified driver',
      generatedAt: NOW, liveUrl: 'https://x.test/proof/driver/bert?t=tok',
      qrPngDataUrl: null, sections,
    });
    expect(doc.output()).toContain('Driver Report Card');
    expect(PROOF_PDF_LIVE_NOTE).toContain('current source of truth');
  });
});

describe('bonus criteria transparency and lock', () => {
  it('snapshot locked, future period enforced, no update path', () => {
    expect(sql).toContain('driver_bonus_period_must_start_in_future');
    expect(sql).toContain('driver_bonus_criteria_locked');
    expect(sql).toContain('trg_driver_bonus_criteria_locked');
    expect(sql).toContain('snapshot jsonb NOT NULL');
    expect(sql).not.toContain('update_driver_bonus_criteria');
    expect(sql).toContain('paid externally by the company and is not guaranteed');
  });

  it('company panel shows rating form, dispute answers and bonus lock copy', async () => {
    h.rpc.mockImplementation((name: string) => {
      if (name === 'list_driver_report_card_eligible_drivers') {
        return Promise.resolve({ data: [{
          driver_user_id: 'd1', driver_name: 'Bert Driver',
          basis_type: 'dispatched_load', load_id: 'l1', application_id: null,
          completed_loads: 3, latest_completed_at: '2026-12-01T00:00:00Z',
        }], error: null });
      }
      return Promise.resolve({ data: [], error: null });
    });
    render(<CompanyRateDriverPanel recruiterId="rec-1" />);
    expect(await screen.findByText('Rate a driver you worked with')).toBeTruthy();
    expect(screen.getByText(/no secret blacklist/)).toBeTruthy();
    expect(screen.getByText('Set transparent bonus criteria')).toBeTruthy();
    expect(screen.getByText(/terms are locked/)).toBeTruthy();
    expect(screen.getByLabelText('Driver to rate')).toBeTruthy();
    for (const label of ['Communication', 'Safety', 'Reliability', 'Paperwork', 'Professionalism']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
  });
});

describe('no Pro gate anywhere', () => {
  it('migration, lib and panels contain no plan or Pro check', () => {
    for (const src of [sql, libSource, panelSource, companySource]) {
      expect(src).not.toMatch(/is_pro|driver_pro|pro_plan|subscription|entitlement|paywall/i);
    }
    expect(sql).toContain('Free for every verified driver');
  });
});
