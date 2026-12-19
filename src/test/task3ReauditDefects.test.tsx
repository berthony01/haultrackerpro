/**
 * Task 3 re-audit defects (synthetic fixtures only):
 * - extractor-filled Optional Details blockers are mapped to the exact
 *   accordion group that auto-opens, with a visible notice;
 * - driver combined stop errors: toast, inline error and focus agree;
 * - dispatcher/driver hidden-field focus: wait_fee is a real driver field,
 *   stale pay for another model neither blocks nor is sent, and a total-pay
 *   limit error focuses the biggest contributor;
 * - guide Save as Today wording matches the two-tap confirm flow.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Load } from '@/hooks/useLoads';

class ResizeObserverStub { observe() {} unobserve() {} disconnect() {} }
vi.stubGlobal('ResizeObserver', ResizeObserverStub);

const h = vi.hoisted(() => ({ toastError: vi.fn(), toastWarning: vi.fn(), toastSuccess: vi.fn() }));
vi.mock('sonner', () => ({ toast: { error: h.toastError, warning: h.toastWarning, success: h.toastSuccess } }));
vi.mock('@/hooks/useUserSettings', () => ({ useUserSettings: () => ({ settings: null }) }));
vi.mock('@/hooks/useCostProfile', () => ({
  useCostProfile: () => ({ profile: null }),
  computeCostProfileCPM: () => ({ cpm: 0, warnings: [] }),
}));
vi.mock('@/hooks/useProfitCheck', () => ({ useProfitCheck: () => ({ result: null }) }));
vi.mock('@/components/SmartChips', () => ({ SmartChips: () => null }));
vi.mock('@/components/PasteLoadParser', () => ({ PasteLoadParser: () => null }));
vi.mock('@/components/ScanLoadModal', () => ({ ScanLoadModal: () => null }));
vi.mock('@/components/ProfitCheckCard', () => ({ ProfitCheckCard: () => null }));

import { LoadForm } from '@/components/LoadForm';
import { DispatchLoadForm } from '@/components/telegram/dispatch/DispatchLoadForm';
import { mergePasteIntoState, optionalDetailsBlockers } from '@/components/opportunities/RecruiterOpportunityForm';
import { EMPTY_AUTHORING_STATE, validateOpportunityReadiness, type CanonicalOpportunityAuthoringState } from '@/lib/opportunities/opportunityCanonical';
import { dispatchFormErrorFieldId, dispatchPayload, emptyDispatchForm, validateDispatchForm, type DispatchForm } from '@/lib/dispatchWorkspace';

const src = (f: string) => fs.readFileSync(path.join(process.cwd(), f), 'utf8');
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

const baseLoad = (over: Record<string, unknown> = {}) => ({
  id: 'test-load', load_date: '2026-12-18', dropoff_date: '2026-12-18',
  pickup_location: 'Dallas, TX', dropoff_location: 'Austin, TX',
  loaded_miles: 200, deadhead_miles: 10, total_miles: 210,
  rate_per_mile: 2.5, wait_fee: 0, detention_fee: 0, other_fees: 0,
  status: 'completed', pay_model: 'loaded_miles_only', ...over,
} as unknown as Load);

beforeEach(() => {
  vi.clearAllMocks();
  HTMLElement.prototype.hasPointerCapture = () => false;
  HTMLElement.prototype.setPointerCapture = () => {};
  HTMLElement.prototype.releasePointerCapture = () => {};
  HTMLElement.prototype.scrollIntoView = () => {};
});
afterEach(cleanup);

describe('Task 3 re-audit: extractor-filled Optional blockers', () => {
  const valid: CanonicalOpportunityAuthoringState = { ...EMPTY_AUTHORING_STATE,
    title: 'Regional Driver', company_name: 'QA Carrier', employment_model: 'contractor_1099',
    team_configuration: 'solo', route_type: 'Regional', trailer_type: 'Dry Van',
    hiring_city: 'Dallas', hiring_state: 'TX', description: 'Regional dry van.',
    home_time: 'Home weekly', pay_model: 'cpm', cpm: '0.75',
    estimated_weekly_miles: '2800', deadhead_paid: 'yes',
    detention_pay: 'None', layover_pay: 'None', transparency_confirmed: true };

  it('extractor cost/escrow amounts without frequency map to the costs group', () => {
    const merged = mergePasteIntoState(valid, { insurance_deductions: 200, escrow_required: true, escrow_amount: 100 });
    const readiness = validateOpportunityReadiness(merged);
    expect(readiness.canPublish).toBe(false);
    const blockers = optionalDetailsBlockers(merged, readiness.blockingReasons);
    expect(blockers.map((b) => b.group)).toContain('costs');
    expect(blockers.map((b) => b.message).join(' ')).toMatch(/Insurance frequency/);
    expect(blockers.map((b) => b.message).join(' ')).toMatch(/Escrow frequency/);
  });

  it('extractor loaded-miles zero and conflicting gross map to the mileage group', () => {
    const zeroLoaded = mergePasteIntoState(valid, { estimated_loaded_miles: 0 });
    expect(optionalDetailsBlockers(zeroLoaded, validateOpportunityReadiness(zeroLoaded).blockingReasons))
      .toEqual(expect.arrayContaining([expect.objectContaining({ group: 'mileage' })]));
    const gross = mergePasteIntoState({ ...valid, employment_model: 'company_driver' }, { estimated_weekly_gross: 9999, estimated_loaded_miles: 2600 });
    const blockers = optionalDetailsBlockers(gross, validateOpportunityReadiness(gross).blockingReasons);
    expect(blockers).toEqual(expect.arrayContaining([
      expect.objectContaining({ group: 'mileage', message: expect.stringContaining('Recruiter-provided weekly gross') }),
    ]));
  });

  it('form auto-opens blocker groups, warns visibly, and stale escrow stays clearable', () => {
    const form = src('src/components/opportunities/RecruiterOpportunityForm.tsx');
    expect(form).toContain('value={openOptionalGroups}');
    expect(form).toContain('onValueChange={setOpenOptionalGroups}');
    expect(form).toContain('data-testid="optional-blockers-notice"');
    expect(form).toContain('Open Optional Details to fix');
    expect(form).toContain('clear this stale escrow amount');
    const guide = src('src/pages/HowToUseHaulTrackerPro.tsx');
    expect(guide).toContain('unless the extractor filled costs, escrow, loaded miles or a weekly gross');
    expect(guide).not.toContain('Optional Details can be skipped. Continue');
  });
});

describe('Task 3 re-audit: driver hidden fields and combined stop errors', () => {
  it('wait_fee is a visible field: negative blocks, focuses it, fixing it saves', async () => {
    const onSubmit = vi.fn();
    render(<LoadForm onSubmit={onSubmit} initialData={baseLoad({ wait_fee: -5 })} />);
    const wait = screen.getByLabelText(/Wait Fee/) as HTMLInputElement;
    expect(wait.id).toBe('wait_fee');
    expect(wait.value).toBe('-5');
    fireEvent.click(screen.getByTestId('load-form-submit'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(h.toastError).toHaveBeenCalledWith(expect.stringContaining('Cannot be negative'));
    await nextFrame();
    expect(document.activeElement?.id).toBe('wait_fee');
    fireEvent.change(wait, { target: { value: '25' } });
    fireEvent.click(screen.getByTestId('load-form-submit'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].wait_fee).toBe(25);
  });

  it('stale negative rate for a flat-rate load neither blocks nor is saved', () => {
    const onSubmit = vi.fn();
    render(<LoadForm onSubmit={onSubmit} initialData={baseLoad({
      pay_model: 'flat_rate', flat_rate_amount: 500, rate_per_mile: -5,
    })} />);
    expect(document.getElementById('rate_per_mile')).toBeNull();
    fireEvent.click(screen.getByTestId('load-form-submit'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].rate_per_mile).toBe(0);
    expect(onSubmit.mock.calls[0][0].flat_rate_amount).toBe(500);
  });

  it('combined stop error: toast names both failures and focus is the first invalid field', async () => {
    const onSubmit = vi.fn();
    render(<LoadForm onSubmit={onSubmit} initialData={baseLoad()}
      initialStops={[{ stop_order: 1, location: '', stop_type: 'Stop', detention_minutes: -5, stop_date: null }]} />);
    fireEvent.click(screen.getByTestId('load-form-submit'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(h.toastError).toHaveBeenCalledWith('Stop 1: Location is required; Detention cannot be negative');
    expect(screen.getByText('Location is required; Detention cannot be negative')).toBeTruthy();
    await nextFrame();
    expect(document.activeElement?.id).toBe('stop-0-location');
  });

  it('combined main + stop error: toast names both, focus is the first named field', async () => {
    const onSubmit = vi.fn();
    render(<LoadForm onSubmit={onSubmit} initialData={baseLoad({ pickup_location: '' })}
      initialStops={[{ stop_order: 1, location: '', stop_type: 'Stop', detention_minutes: null, stop_date: null }]} />);
    fireEvent.click(screen.getByTestId('load-form-submit'));
    expect(h.toastError).toHaveBeenCalledWith('Pickup is required Stop 1: Location is required');
    await nextFrame();
    expect(document.activeElement?.id).toBe('pickup_location');
  });
});

describe('Task 3 re-audit: dispatcher hidden fields', () => {
  const valid: DispatchForm = { ...emptyDispatchForm(), relationship_id: 'rel-1',
    load_reference: 'QA1234', pickup_location: 'Dallas, TX', dropoff_location: 'Austin, TX',
    load_date: '2026-12-19', dropoff_date: '2026-12-20', loaded_miles: '200',
    deadhead_miles: '10', total_miles: '210', rate_per_mile: '2.50' };

  it('stale pay for another model neither blocks, focuses, nor is sent', () => {
    const flat = { ...valid, pay_model: 'flat_rate' as const, flat_rate_amount: '500',
      rate_per_mile: '-5', deadhead_rate_per_mile: '-5', manual_amount: '-5' };
    expect(validateDispatchForm(flat)).toBeNull();
    expect(dispatchFormErrorFieldId(flat)).toBeNull();
    const payload = dispatchPayload(flat);
    expect(payload.rate_per_mile).toBe(0);
    expect(payload.deadhead_rate_per_mile).toBeNull();
    expect(payload.manual_amount).toBeNull();
    expect(payload.flat_rate_amount).toBe(500);
    const manual = { ...valid, pay_model: 'manual' as const, manual_amount: '500', flat_rate_amount: '9999999' };
    expect(validateDispatchForm(manual)).toBeNull();
    expect(dispatchPayload(manual).flat_rate_amount).toBeNull();
  });

  it('total-pay limit error focuses the biggest contributor (fees, not rate)', () => {
    const fees = { ...valid, wait_fee: '1000000' };
    expect(validateDispatchForm(fees)).toMatch(/total agreed pay exceeds/);
    expect(dispatchFormErrorFieldId(fees)).toBe('dispatch-wait_fee');
    const rate = { ...valid, loaded_miles: '2000', deadhead_miles: '0', total_miles: '', rate_per_mile: '1000' };
    expect(dispatchFormErrorFieldId(rate)).toBe('dispatch-rate_per_mile');
    expect(dispatchFormErrorFieldId({ ...valid, total_miles: '300' })).toBe('dispatch-total_miles');
  });

  it('wait_fee error opens the collapsed fees panel and focuses the field', async () => {
    render(<DispatchLoadForm drivers={[{ relationship_id: 'rel-1', display_name: 'QA Driver' }]}
      enabled save={vi.fn(async () => {})} close={() => {}} initialRelationshipId="rel-1" />);
    fireEvent.change(screen.getByLabelText('Load reference'), { target: { value: 'QA1234' } });
    fireEvent.change(screen.getByLabelText('Pickup location'), { target: { value: 'Dallas, TX' } });
    fireEvent.change(screen.getByLabelText('Delivery location'), { target: { value: 'Austin, TX' } });
    fireEvent.change(screen.getByLabelText('Loaded miles'), { target: { value: '200' } });
    fireEvent.change(screen.getByLabelText('Agreed rate per mile'), { target: { value: '2.50' } });
    fireEvent.change(screen.getByLabelText('Agreed wait fee'), { target: { value: '-5' } });
    const panel = document.querySelector('details.dispatch-extra-fees') as HTMLDetailsElement;
    expect(panel.open).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: /Review load/ }));
    await waitFor(() => expect(panel.open).toBe(true));
    await nextFrame();
    expect(document.activeElement?.id).toBe('dispatch-wait_fee');
  });
});

describe('Task 3 re-audit: guide truth', () => {
  it('Save as Today is the confirming tap after Log Load, not the same tap', () => {
    const guide = src('src/pages/HowToUseHaulTrackerPro.tsx');
    expect(guide).toContain('tap Save as Today to confirm and save, or Change Date');
    expect(guide).not.toContain('Save as Today saves in that same tap');
  });
});
