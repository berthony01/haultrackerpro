/**
 * Dec 21, 2026 S1-S9 re-audit follow-up fixes (Bert approved): recovery
 * copy scoping/shape/expiry, unpublish confirm scroll+focus, exact CPM
 * preview, paste-dialog helper size, staff/Telegram referral pointer,
 * chip/select touched errors, inline bait/gross/loaded errors,
 * extractor city-only coverage, phone-format tightening.
 * No fake opportunity: every save here is an inert recorder.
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

import { isValidCompanyPhone } from '@/lib/opportunities/resolveRecruiterReadiness';
import {
  EMPTY_AUTHORING_STATE,
  type CanonicalOpportunityAuthoringState,
} from '@/lib/opportunities/opportunityCanonical';
import {
  RecruiterOpportunityForm,
  draftRecoveryStorageKey,
  essentialsFieldErrors,
  exactPayBasisLabel,
  inferHiringCoverageMode,
  parseStoredDraftRecovery,
} from '@/components/opportunities/RecruiterOpportunityForm';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');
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

const scrollMock = vi.fn();
beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  Element.prototype.scrollIntoView = scrollMock;
});
afterEach(() => cleanup());

describe('phone format tightening (client + server mirror)', () => {
  it.each([
    ['(713) 555-0142', true],
    ['713.555.0142', true],
    ['7135550142', true],
    ['+44 (20) 7946 0958', true],
    ['+1 (713) 555-0142 x9', true],
    ['..........7135550142', false],
    ['713....555-0142', false],
    ['713--555-0142', false],
    ['-7135550142', false],
    ['7135550142-', false],
    ['(713 555-0142', false],
    ['713)555(0142', false],
    ['0000000000', false],
    ['1111111111', false],
    ['0123456789', false],
    ['1-000-555-0142', false],
  ])('%s -> %s', (input, expected) => {
    expect(isValidCompanyPhone(input)).toBe(expected);
  });

  it('server migration mirrors the tightening, website still optional', () => {
    const sql = read('supabase/migrations/20261221050000_recruiter_phone_format_followup.sql');
    expect(sql).toContain('is_valid_company_phone');
    expect(sql).toContain("d !~ '^(\\d)\\1+$'");
    expect(sql).not.toMatch(/company_website\s*(IS NOT NULL|<>|!=)/);
  });
});

describe('exact CPM preview (no cent rounding)', () => {
  it('preserves three and four decimal rates', () => {
    expect(exactPayBasisLabel(validCpm({ cpm: '0.655' }))).toContain('$0.655/mi CPM');
    expect(exactPayBasisLabel(validCpm({ cpm: '0.6555' }))).toContain('$0.6555/mi CPM');
    expect(exactPayBasisLabel(validCpm({ cpm: '0.65' }))).toContain('$0.65/mi CPM');
    expect(exactPayBasisLabel(validCpm({ cpm: '0.655' }))).not.toContain('$0.66/mi');
  });
});

describe('inline errors for canonical/transparency blockers', () => {
  it('loaded miles zero, gross ceiling, and bait copy are field-keyed', () => {
    const e = essentialsFieldErrors(
      validCpm({
        estimated_loaded_miles: '0',
        recruiter_provided_weekly_gross: '5000',
        title: 'Drivers earn $1,000 to $3,000 weekly',
        description: 'Earn up to $3,000 a week.',
      }),
      'selected',
    );
    expect(e.estimated_loaded_miles).toMatch(/cannot be zero/i);
    expect(e.recruiter_provided_weekly_gross).toMatch(/higher than the CPM rate/i);
    expect(e.title).toMatch(/exact pay basis/i);
    expect(e.description).toMatch(/exact pay basis/i);
  });

  it('honest gross and clean copy produce no such errors', () => {
    const e = essentialsFieldErrors(
      validCpm({ estimated_loaded_miles: '2200', recruiter_provided_weekly_gross: '1500' }),
      'selected',
    );
    expect(e.estimated_loaded_miles).toBeUndefined();
    expect(e.recruiter_provided_weekly_gross).toBeUndefined();
    expect(e.title).toBeUndefined();
  });
});

describe('recovery copy scoping, shape, expiry', () => {
  it('key is workspace-scoped and null while identity loads', () => {
    expect(draftRecoveryStorageKey({ scopeId: 'rp-1' })).toBe('htp-opp-form:v2:rp-1:new');
    expect(draftRecoveryStorageKey({ scopeId: 'rp-1', initialId: 'opp-9' }))
      .toBe('htp-opp-form:v2:rp-1:edit:opp-9');
    expect(draftRecoveryStorageKey({ scopeId: 'rp-1', staffRecruiterId: 'rp-1' }))
      .toBe('htp-opp-form:v2:rp-1:staff-new');
    expect(draftRecoveryStorageKey({ scopeId: null })).toBeNull();
    expect(draftRecoveryStorageKey({ scopeId: null, telegramDraftId: 'd-1' }))
      .toBe('htp-opp-form:v2:telegram:d-1');
  });

  it('valid copy parses; corrupted, wrong-shape, expired, future copies reject', () => {
    const good = JSON.stringify({
      state: validCpm({ title: 'Recovered' }), stage: 'essentials',
      coverageMode: 'selected', rawText: '', savedAt: new Date().toISOString(),
    });
    expect(parseStoredDraftRecovery(good)?.state.title).toBe('Recovered');
    expect(parseStoredDraftRecovery('not json')).toBeNull();
    expect(parseStoredDraftRecovery(JSON.stringify({
      state: { title: 42 }, stage: 'essentials', coverageMode: null,
      rawText: '', savedAt: new Date().toISOString(),
    }))).toBeNull();
    expect(parseStoredDraftRecovery(JSON.stringify({
      state: validCpm(), stage: 'bogus', coverageMode: null,
      rawText: '', savedAt: new Date().toISOString(),
    }))).toBeNull();
    const old = JSON.stringify({
      state: validCpm(), stage: 'essentials', coverageMode: 'selected',
      rawText: '', savedAt: new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString(),
    });
    expect(parseStoredDraftRecovery(old)).toBeNull();
    const future = JSON.stringify({
      state: validCpm(), stage: 'essentials', coverageMode: 'selected',
      rawText: '', savedAt: new Date(Date.now() + 3 * 24 * 3600 * 1000).toISOString(),
    });
    expect(parseStoredDraftRecovery(future)).toBeNull();
  });

  it('extractor city-only coverage resolves to local so the city shows', () => {
    expect(inferHiringCoverageMode(state({ hiring_city: 'Dallas' }))).toBe('local');
    expect(inferHiringCoverageMode(state({ hiring_state: 'TX' }))).toBe('local');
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

const recoveryJson = (title: string) => JSON.stringify({
  state: validCpm({ title }), stage: 'essentials',
  coverageMode: 'selected', rawText: '', savedAt: new Date().toISOString(),
});

describe('rendered follow-up behavior', () => {
  it('legacy unscoped copy is deleted and never offered', async () => {
    window.localStorage.setItem('htp-opp-form:new', recoveryJson('Previous recruiter work'));
    renderStaffForm();
    expect(await screen.findByTestId('stage-tab-essentials')).toBeInTheDocument();
    expect(screen.queryByTestId('draft-recovery-banner')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('htp-opp-form:new')).toBeNull();
  });

  it("another workspace's scoped copy is not offered", async () => {
    window.localStorage.setItem('htp-opp-form:v2:rp-2:staff-new', recoveryJson('Other workspace'));
    renderStaffForm();
    expect(await screen.findByTestId('stage-tab-essentials')).toBeInTheDocument();
    expect(screen.queryByTestId('draft-recovery-banner')).not.toBeInTheDocument();
  });

  it('own scoped copy is offered; expired copy is deleted', async () => {
    window.localStorage.setItem('htp-opp-form:v2:rp-1:staff-new', recoveryJson('My recovered work'));
    renderStaffForm();
    expect(await screen.findByTestId('draft-recovery-banner')).toBeInTheDocument();
    cleanup();
    window.localStorage.setItem('htp-opp-form:v2:rp-1:staff-new', JSON.stringify({
      state: validCpm({ title: 'Stale' }), stage: 'essentials',
      coverageMode: 'selected', rawText: '',
      savedAt: new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString(),
    }));
    renderStaffForm();
    expect(await screen.findByTestId('stage-tab-essentials')).toBeInTheDocument();
    expect(screen.queryByTestId('draft-recovery-banner')).not.toBeInTheDocument();
    expect(window.localStorage.getItem('htp-opp-form:v2:rp-1:staff-new')).toBeNull();
  });

  it('unpublish confirm scrolls into view and takes focus', async () => {
    const { update } = renderStaffForm({
      id: 'opp-1', status: 'active', title: 'Regional Dry Van Driver',
      company_name: 'Acme Freight', recruiter_id: 'rp-1',
    });
    fireEvent.click(await screen.findByTestId('stage-tab-review'));
    fireEvent.click(await screen.findByTestId('save-draft-opportunity'));
    expect(await screen.findByTestId('unpublish-confirm-banner')).toBeInTheDocument();
    expect(scrollMock).toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByTestId('unpublish-confirm-yes'));
    expect(update).not.toHaveBeenCalled();
  });

  it('chip fields mark touched on blur and reveal their inline error', async () => {
    renderStaffForm();
    fireEvent.click(await screen.findByTestId('stage-tab-essentials'));
    expect(screen.queryByTestId('field-error-pay_model')).not.toBeInTheDocument();
    fireEvent.focusOut(screen.getByTestId('pay-model'));
    expect(await screen.findByTestId('field-error-pay_model')).toBeInTheDocument();
    fireEvent.focusOut(screen.getByTestId('employment-arrangement'));
    expect(await screen.findByTestId('field-error-employment_model')).toBeInTheDocument();
  });

  it('referral pointer shows in staff mode; paste helper is 12px', async () => {
    renderStaffForm();
    fireEvent.click(await screen.findByTestId('stage-tab-optional'));
    fireEvent.click(screen.getByText(/bonuses & accessorial pay/i));
    const pointer = await screen.findByTestId('referral-bonus-pointer');
    expect(pointer.textContent).toMatch(/Driver Referral Bonus/);
    expect(pointer.textContent).toMatch(/not a\s+per-opportunity field/i);
    const paste = read('src/components/opportunities/PasteOpportunityDialog.tsx');
    expect(paste).not.toContain('text-[11px]');
  });

  it('leave confirmation says the recovery copy stays', async () => {
    renderStaffForm();
    fireEvent.click(await screen.findByTestId('stage-tab-essentials'));
    fireEvent.change(screen.getByLabelText(/opportunity title/i), {
      target: { value: 'New title' },
    });
    fireEvent.click(screen.getAllByRole('button', { name: /^back$/i })[0]);
    const banner = await screen.findByTestId('discard-confirm-banner');
    expect(banner.textContent).toMatch(/recovery\s+copy/i);
    expect(screen.getByTestId('discard-confirm-yes').textContent)
      .toMatch(/recovery copy stays/i);
  });
});
