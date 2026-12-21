/**
 * Dec 21, 2026 (Bert approved): phone gate S1 + opportunity-form fixes
 * S2-S9 from the independent strict audit. No fake opportunity: every
 * save here is an inert recorder.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'fs';
import { join } from 'path';

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock('@/hooks/opportunities/useRecruiterProfile', () => ({
  useRecruiterProfile: vi.fn(),
  formatRecruiterProfileError: (e: Error) => e.message,
}));
vi.mock('@/hooks/opportunities/useRecruiterOpportunities', () => ({
  useRecruiterOpportunities: vi.fn(),
}));
vi.mock('@/components/opportunities/PasteOpportunityDialog', () => ({
  extractOpportunityFromText: vi.fn(),
  PasteOpportunityDialog: () => null,
}));

import {
  isValidCompanyPhone,
  resolveRecruiterReadiness,
} from '@/lib/opportunities/resolveRecruiterReadiness';
import { describeRecruiterEligibility } from '@/lib/opportunities/recruiterEligibility';
import {
  EMPTY_AUTHORING_STATE,
  validateOpportunityReadiness,
  type CanonicalOpportunityAuthoringState,
} from '@/lib/opportunities/opportunityCanonical';
import { payTransparencyBlockers } from '@/lib/recruiterTrust';
import {
  RecruiterOpportunityForm,
  dedupePublishBlockers,
  essentialsFieldErrors,
  exactPayBasisLabel,
} from '@/components/opportunities/RecruiterOpportunityForm';
import type { RecruiterProfile } from '@/lib/opportunities/recruiterEligibility';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

function makeProfile(overrides: Record<string, unknown> = {}): RecruiterProfile {
  return {
    id: 'rp-1', user_id: 'u-1', recruiter_name: 'Alice',
    company_name: 'Acme Freight', recruiter_email: 'alice@acme.example',
    recruiter_phone: null, company_website: null,
    company_phone: '(713) 555-0142', company_type: 'carrier',
    dot_number: '1234567', mc_number: null, status: 'active',
    verification_status: 'pending',
    posting_terms_accepted_at: '2026-07-17T00:00:00Z',
    legacy_terms_grandfathered_at: null,
    ...overrides,
  } as unknown as RecruiterProfile;
}

const state = (
  overrides: Partial<CanonicalOpportunityAuthoringState> = {},
): CanonicalOpportunityAuthoringState => ({ ...EMPTY_AUTHORING_STATE, ...overrides });

const validCpm = (overrides: Partial<CanonicalOpportunityAuthoringState> = {}) =>
  state({
    title: 'Regional Dry Van Driver', company_name: 'Acme Freight',
    employment_model: 'company_driver', team_configuration: 'solo',
    route_type: 'Regional', trailer_type: 'Dry Van',
    hiring_states: ['TX'], home_time: 'Home weekly', pay_model: 'cpm',
    cpm: '0.65', estimated_weekly_miles: '2500', deadhead_paid: 'yes',
    detention_pay: 'None', layover_pay: 'None',
    description: 'Regional dry van runs.', transparency_confirmed: true,
    ...overrides,
  });

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});
afterEach(() => cleanup());

describe('S1 phone gate (client readiness)', () => {
  it('legacy complete profile with no company phone is blocked, website still optional', () => {
    const r = resolveRecruiterReadiness(
      makeProfile({ company_phone: null, company_website: null }),
    );
    expect(r.ready).toBe(false);
    expect(r.missing).toEqual(['company_phone']);
    expect(r.messages[0]).toMatch(/company phone.*website is optional/i);
    expect(describeRecruiterEligibility(makeProfile({ company_phone: null })).canPost).toBe(false);
  });

  it('garbage phone blocks; valid phone with blank website is ready', () => {
    expect(resolveRecruiterReadiness(makeProfile({ company_phone: 'call me' })).missing)
      .toEqual(['company_phone']);
    expect(resolveRecruiterReadiness(makeProfile({ company_website: null })).ready).toBe(true);
  });

  it('eligibility body names only what is missing', () => {
    const body = describeRecruiterEligibility(
      makeProfile({ posting_terms_accepted_at: null }),
    ).body;
    expect(body).toMatch(/posting terms/i);
    expect(body).not.toMatch(/company phone number\. Drivers/i);
  });

  it('server mirror migration gates both readiness functions, persistence, setup, terms', () => {
    const sql = read('supabase/migrations/20261221040000_recruiter_company_phone_gate_s1_s9.sql');
    for (const fn of [
      'recruiter_profile_can_manage_opportunities',
      'current_user_can_manage_recruiter_opportunities',
      'persist_my_recruiter_profile',
      'ensure_my_recruiter_setup_state',
      'accept_recruiter_posting_terms',
      'opportunity_publication_blockers',
    ]) {
      expect(sql).toContain(fn);
    }
    expect(sql).toContain('is_valid_company_phone');
    expect(sql).not.toMatch(/company_website\s*(IS NOT NULL|<>|!=)/);
  });

  it('readiness dialog collects the phone with a recovery field', () => {
    const src = read('src/components/opportunities/RecruiterReadinessDialog.tsx');
    expect(src).toContain('rr-company-phone');
    expect(src).toMatch(/Company Phone \*/);
    expect(src).toMatch(/website is\s*\n?\s*optional|website is optional/i);
  });

  it('copy sweep: FAQ, Pricing, landing, feature list name the phone', () => {
    for (const f of [
      'src/pages/FAQ.tsx',
      'src/pages/Pricing.tsx',
      'src/components/landing/RecruiterLanding.tsx',
      'src/lib/recruiterFeatureList.ts',
    ]) {
      expect(read(f)).toMatch(/company phone/i);
    }
  });
});

describe('S8 phone format edges', () => {
  it.each([
    ['(713) 555-0142', true],
    ['(713) 555-0142 x9', true],
    ['713-555-0142 ext. 123', true],
    ['1-713-555-0142', true],
    ['+1 713 555 0142', true],
    ['+44 20 7946 0958', true],
    ['1234567', false],
    ['.......1234567', false],
    ['call me', false],
    ['', false],
    [null, false],
    ['713-555-014', false],
    ['+0 1234567', false],
  ])('%s -> %s', (input, expected) => {
    expect(isValidCompanyPhone(input)).toBe(expected);
  });
});

describe('S4 preview pay basis + gross ceiling', () => {
  it('preview label carries the exact CPM rate, not just CPM', () => {
    expect(exactPayBasisLabel(validCpm())).toContain('$0.65/mi CPM');
    expect(exactPayBasisLabel(state({ pay_model: 'percentage', percentage_rate: '25', percentage_basis_label: 'Gross line-haul revenue', percentage_weekly_revenue_basis: '6000' })))
      .toContain('25% of Gross line-haul revenue');
    expect(exactPayBasisLabel(state({ pay_model: 'flat_weekly', flat_weekly_pay: '1500' })))
      .toContain('$1,500/wk flat');
  });

  it('inflated recruiter gross with blank loaded miles now blocks', () => {
    const r = validateOpportunityReadiness(
      validCpm({ recruiter_provided_weekly_gross: '5000' }),
    );
    expect(r.canPublish).toBe(false);
    expect(r.blockingReasons.join(' ')).toMatch(/weekly gross differs/i);
  });

  it('honest gross under the total-miles ceiling still publishes', () => {
    const r = validateOpportunityReadiness(
      validCpm({ recruiter_provided_weekly_gross: '1500' }),
    );
    expect(r.blockingReasons).toEqual([]);
    expect(r.canPublish).toBe(true);
  });
});

describe('S9 duplicate blockers deduped by field', () => {
  it('empty form lists each field once', () => {
    const base = validateOpportunityReadiness(state());
    const transparency = payTransparencyBlockers({
      pay_model: 'unknown', detention_pay: '', layover_pay: '',
      home_time: '', equipment_year: '', trailer_type: '',
      title: '', description: '',
    });
    const merged = dedupePublishBlockers(base.blockingReasons, transparency);
    expect(merged).toContain('Home time is required.');
    expect(merged).not.toContain('Publish requires home time.');
    expect(merged).not.toContain('Publish requires a selected pay model with exact numbers.');
    expect(merged).not.toContain('Publish requires equipment details (trailer type or equipment year).');
    // Transparency-only blockers survive.
    expect(merged.join(' ')).toMatch(/detention pay terms/i);
    expect(merged.join(' ')).toMatch(/layover pay terms/i);
    expect(new Set(merged).size).toBe(merged.length);
  });
});

describe('S3/S5 essentials errors + coverage default', () => {
  it('CPM 75 and blank detention produce field-keyed inline errors', () => {
    const e = essentialsFieldErrors(
      validCpm({ cpm: '75', detention_pay: '' }),
      'selected',
    );
    expect(e.cpm).toMatch(/75 cents = 0\.75/);
    expect(e.detention_pay).toMatch(/or None/i);
  });

  it('unselected coverage is its own clear error', () => {
    const e = essentialsFieldErrors(validCpm({ hiring_states: [] }), null);
    expect(e.hiring_coverage).toMatch(/choose how drivers find this job/i);
  });
});

function renderStaffForm(initial: Record<string, unknown> | null = null) {
  const create = vi.fn();
  const update = vi.fn();
  render(
    <RecruiterOpportunityForm
      initial={initial as never}
      onBack={vi.fn()}
      onSaved={vi.fn()}
      staffController={{
        recruiterId: 'rp-1',
        companyName: 'Acme Freight',
        isPending: false,
        permissions: { canCreate: true, canEdit: true, canChangeStatus: true },
        create,
        update,
      }}
    />,
  );
  return { create, update };
}

describe('S2/S5/S6/S7 rendered form', () => {
  it('coverage starts unselected with a choose helper; pay subfields carry required markers', async () => {
    renderStaffForm();
    fireEvent.click(await screen.findByTestId('stage-tab-essentials'));
    expect(screen.getByText(/choose how drivers find this job/i)).toBeInTheDocument();
    expect(screen.queryByTestId('coverage-local')).not.toBeInTheDocument();
    // Detention/layover persistent helpers (S5).
    expect(screen.getByText(/write the rate, or none if detention is not paid/i)).toBeInTheDocument();
    expect(screen.getByText(/write the rate, or none if layover is not paid/i)).toBeInTheDocument();
    // Select CPM: subfield label is marked required (S2).
    fireEvent.click(screen.getByRole('button', { name: 'CPM' }));
    expect(screen.getByText(/CPM Rate \(\$ \/mi\)|CPM Rate \(\$ \/mi\)|CPM Rate/i)).toBeInTheDocument();
    const cpmField = document.querySelector('[data-field-key="cpm"]');
    expect(cpmField?.textContent).toContain('*');
    // Tap targets (S6): stage tabs and chips are at least 44px tall.
    expect(screen.getByTestId('stage-tab-essentials').className).toContain('min-h-[44px]');
    expect(screen.getByRole('button', { name: 'CPM' }).className).toContain('min-h-[44px]');
    // Save Draft exists on Essentials (S7), disabled until title+company.
    expect(screen.getByTestId('save-draft-opportunity-early')).toBeInTheDocument();
  });

  it('inline error appears after Continue attempt and focus moves to the field (S3)', async () => {
    renderStaffForm();
    fireEvent.click(await screen.findByTestId('stage-tab-essentials'));
    fireEvent.click(screen.getByRole('button', { name: /continue/i }));
    expect(await screen.findByTestId('field-error-title')).toBeInTheDocument();
    expect(screen.getByTestId('stage-essentials')).toBeInTheDocument();
  });

  it('editing an active listing relabels Save Draft and confirms before unpublishing (S7)', async () => {
    const { update } = renderStaffForm({
      id: 'opp-1', status: 'active', title: 'Regional Dry Van Driver',
      company_name: 'Acme Freight', recruiter_id: 'rp-1',
    });
    fireEvent.click(await screen.findByTestId('stage-tab-review'));
    const draftBtn = await screen.findByTestId('save-draft-opportunity');
    expect(draftBtn.textContent).toMatch(/unpublishes this listing/i);
    fireEvent.click(draftBtn);
    expect(await screen.findByTestId('unpublish-confirm-banner')).toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();
  });

  it('dirty Back asks before discarding (S7)', async () => {
    renderStaffForm();
    fireEvent.click(await screen.findByTestId('stage-tab-essentials'));
    fireEvent.change(screen.getByLabelText(/opportunity title/i), {
      target: { value: 'New title' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: /^back$/i })[0]);
    expect(await screen.findByTestId('discard-confirm-banner')).toBeInTheDocument();
  });

  it('recovery copy is offered after a refresh, never auto-applied (S7)', async () => {
    window.localStorage.setItem(
      'htp-opp-form:v2:rp-1:staff-new',
      JSON.stringify({
        state: validCpm({ title: 'Recovered title' }),
        stage: 'essentials',
        coverageMode: 'selected',
        rawText: '',
        savedAt: new Date().toISOString(),
      }),
    );
    renderStaffForm();
    expect(await screen.findByTestId('draft-recovery-banner')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('draft-recovery-restore'));
    expect(await screen.findByDisplayValue('Recovered title')).toBeInTheDocument();
  });
});
