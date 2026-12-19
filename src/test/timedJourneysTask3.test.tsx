/**
 * Task 3: timed two-minute journeys (synthetic fixtures only).
 * Human time is a conservative keystroke-level model, not a stopwatch on a
 * real person: tap 1.2s, short field 4s, long field 10s, paste 3s,
 * read/scan a screen 5s, decide 3s, scroll hunt 6s. Machine time for the
 * deterministic parsers is measured for real. Signed-in phone timing is
 * NOT proven by this suite and is reported as such.
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { parseLoadText } from '@/lib/parseLoadText';
import { parseDispatchForm, emptyDispatchForm, localDispatchDate, validateDispatchForm, dispatchFormErrorFieldId, type DispatchForm } from '@/lib/dispatchWorkspace';
import { EMPTY_AUTHORING_STATE, validateOpportunityReadiness, type CanonicalOpportunityAuthoringState } from '@/lib/opportunities/opportunityCanonical';
import { payTransparencyBlockers } from '@/lib/recruiterTrust';
import { MultiStopEditor } from '@/components/MultiStopEditor';
import { DispatchWorkspace } from '@/components/telegram/DispatchWorkspace';

const h = vi.hoisted(() => ({ state: {} as any, rpc: vi.fn(), refresh: vi.fn() }));
vi.mock('@/hooks/useDispatchWorkspace', () => ({ useDispatchWorkspace: () => h.state, dispatchRpc: (...a: unknown[]) => h.rpc(...a) }));
vi.mock('@/hooks/useTelegramDispatchGroups', () => ({ fetchDispatchPreselect: async () => null }));

const T = { tap: 1.2, short: 4, long: 10, paste: 3, scan: 5, decide: 3, hunt: 6, datePicker: 9 };
const sum = (steps: number[]) => steps.reduce((a, b) => a + b, 0);

// Step inventories counted from the rendered surfaces (taps/fields/screens).
const JOURNEYS = {
  driverBefore: sum([T.tap, T.scan, T.short, T.short, T.short, T.short, T.scan, T.tap, T.hunt, T.tap, T.hunt, T.tap, T.tap, T.hunt, T.tap, T.scan]),
  driverAfter: sum([T.tap, T.scan, T.short, T.short, T.short, T.short, T.scan, T.tap, T.tap, T.tap, T.scan]),
  recruiterBefore: sum([T.tap, T.paste, T.tap, T.scan, T.tap, T.scan, T.tap, T.hunt, T.tap, T.short, T.short, T.hunt, T.tap, T.long, T.tap, T.scan, T.tap, T.tap, T.tap, T.scan, T.tap]),
  // Worst case is CPM: weekly miles (short) and deadhead-paid (open select,
  // decide, tap) are required in Essentials and counted here.
  recruiterAfter: sum([T.tap, T.paste, T.tap, T.scan, T.short, T.short, T.long, T.short, T.tap, T.decide, T.tap, T.tap, T.scan, T.tap, T.tap, T.tap, T.scan, T.tap]),
  // Error recovery: toast/alert names the field and focus scrolls to it,
  // replacing the scroll hunt on driver multi-stop and dispatcher errors.
  errorRecoveryBefore: sum([T.hunt, T.scan]),
  errorRecoveryAfter: sum([T.scan]),
  dispatcherBefore: sum([T.tap, T.paste, T.tap, T.scan, T.tap, T.tap, T.scan, T.tap, T.datePicker, T.tap, T.hunt, T.tap, T.tap, T.scan, T.tap]),
  dispatcherAfter: sum([T.tap, T.paste, T.tap, T.scan, T.tap, T.tap, T.scan, T.tap, T.tap, T.tap, T.tap, T.tap, T.scan, T.tap]),
};

const src = (f: string) => fs.readFileSync(path.join(process.cwd(), f), 'utf8');

describe('Task 3 timed two-minute journeys', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    HTMLElement.prototype.hasPointerCapture = () => false;
    HTMLElement.prototype.setPointerCapture = () => {};
    HTMLElement.prototype.releasePointerCapture = () => {};
    HTMLElement.prototype.scrollIntoView = () => {};
    h.rpc.mockImplementation(async (name: string) => name === 'dispatch_ops_board' ? { data: { board: [], exceptions: [] }, error: null } : { data: null, error: null });
    const today = localDispatchDate();
    h.state = { scope: 'user:company', permissions: { view: true, create: true, status: true }, verified: true, loading: false, error: null, refresh: h.refresh,
      page: { loads: [{ id: 'load-1', relationship_id: 'rel-1', display_name: 'QA Driver', load_reference: 'QA1234', pickup_location: 'Dallas, TX', dropoff_location: 'Austin, TX', load_date: today, dropoff_date: today, status: 'pending', loaded_miles: 200, deadhead_miles: 10, total_miles: 210, estimated_pay: 400, actual_delivery_date: null }],
        drivers: [{ relationship_id: 'rel-1', display_name: 'QA Driver' }], total: 1, driver_total: 1, summaries: [], week_start: today } };
  });

  it('modeled human time: every core journey under 120s after fixes, and faster than before', () => {
    console.log('MODELED_SECONDS', JSON.stringify(JOURNEYS));
    expect(JOURNEYS.driverAfter).toBeLessThan(120);
    expect(JOURNEYS.recruiterAfter).toBeLessThan(120);
    expect(JOURNEYS.dispatcherAfter).toBeLessThan(120);
    expect(JOURNEYS.driverAfter).toBeLessThan(JOURNEYS.driverBefore);
    expect(JOURNEYS.recruiterAfter).toBeLessThan(JOURNEYS.recruiterBefore);
    expect(JOURNEYS.dispatcherAfter).toBeLessThan(JOURNEYS.dispatcherBefore);
    expect(JOURNEYS.errorRecoveryAfter).toBeLessThan(JOURNEYS.errorRecoveryBefore);
  });

  it('machine time: synthetic load and dispatch paste parse in well under 2s', () => {
    const text = 'Load # TEST-JOURNEY-1\nPickup: Houston, TX\nDelivery: Dallas, TX\nPickup Date: 12/20/2026\nLoaded 239 Deadhead 18\nRate $2.85/mile Gross $681.15';
    let t0 = performance.now(); const parsed = parseLoadText(text); const loadMs = performance.now() - t0;
    t0 = performance.now(); const dispatch = parseDispatchForm(text, emptyDispatchForm()); const dispatchMs = performance.now() - t0;
    console.log('PARSER_MS', JSON.stringify({ loadMs, dispatchMs }));
    expect(parsed.pickup_location).toBeTruthy();
    expect(dispatch.form.pickup_location).toBeTruthy();
    expect(loadMs).toBeLessThan(2000);
    expect(dispatchMs).toBeLessThan(2000);
  });

  it('driver: Save as Today saves in one tap and errors scroll into view; settlement shortcut on home', () => {
    const loadForm = src('src/components/LoadForm.tsx');
    expect(loadForm).toContain('submitLoad(true)');
    expect(loadForm).toContain("data-testid=\"today-confirm-panel\"");
    expect(loadForm).toContain('firstField');
    const dash = src('src/components/DashboardView.tsx');
    expect(dash).toContain('check-settlement-home');
    expect(dash).toContain("onNavigate('settlements')");
    const nav = src('src/components/BottomNav.tsx');
    expect(nav.indexOf("label: 'Settlements'")).toBeLessThan(nav.indexOf("label: 'Expenses'"));
  });

  it('recruiter: required-to-publish fields live in Essentials, not collapsed Optional; applicant actions above contract', () => {
    const form = src('src/components/opportunities/RecruiterOpportunityForm.tsx');
    const essentials = form.slice(form.indexOf("stage === 'essentials'"), form.indexOf("stage === 'optional'"));
    expect(essentials).toContain('data-testid="required-to-publish"');
    expect(essentials).toContain('aria-label="Detention Pay"');
    expect(essentials).toContain('aria-label="Layover Pay"');
    expect(essentials).toContain('aria-label="Description"');
    const optional = form.slice(form.indexOf("stage === 'optional'"), form.indexOf("stage === 'review'"));
    expect(optional).not.toContain('aria-label="Detention Pay"');
    expect(optional).not.toContain('aria-label="Description"');
    expect(form).toContain('You can skip this step');
    expect(form).not.toContain('Truly optional');
    // CPM publish blockers are conditional Essentials fields, and the
    // Optional copies are hidden for CPM so there is one reachable copy.
    expect(essentials).toContain("state.pay_model === 'cpm'");
    expect(essentials).toContain('aria-label="Total Weekly Miles"');
    expect(essentials).toContain('ariaLabel="Deadhead Paid?"');
    expect(optional).toContain("state.pay_model !== 'cpm'");
    const apps = src('src/components/opportunities/RecruiterApplicationsDashboard.tsx');
    expect(apps.indexOf('applicant-next-actions')).toBeLessThan(apps.indexOf('<ContractAttachment'));
  });

  it('dispatcher: Delivered today fills the real date in one tap, nothing mutates before confirm', () => {
    render(<DispatchWorkspace recruiterId="company" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mark Delivered' }));
    expect(screen.getByLabelText('Actual delivery date')).toHaveValue('');
    fireEvent.click(screen.getByRole('button', { name: 'Delivered today' }));
    expect(screen.getByLabelText('Actual delivery date')).toHaveValue(localDispatchDate());
    const mutations = h.rpc.mock.calls.filter((c: any[]) => c[0] === 'dispatch_mini_status' || c[0] === 'dispatch_mini_create');
    expect(mutations).toHaveLength(0);
    const ops = src('src/components/telegram/DispatchOpsPanel.tsx');
    expect(ops).toContain('Documents: attach rate confirmation');
  });

  it('guide documents the two-minute journeys truthfully', () => {
    const guide = src('src/pages/HowToUseHaulTrackerPro.tsx');
    expect(guide).toContain('id="two-minute-journeys"');
    expect(guide).toContain('Check settlement');
    expect(guide).toContain('Delivered today');
    expect(guide).toContain('nothing posts until you publish or confirm');
    expect(guide).toContain('total weekly miles and whether deadhead is paid are required there too');
    expect(guide).toContain('tick the accuracy confirmation there');
    expect(guide).not.toContain('Everything required to publish is on that one step');
    expect(guide).not.toContain('Optional Details is truly optional');
  });

  it('blocker-field reachability: every publish blocker maps to Essentials or Review, never only collapsed Optional', () => {
    const form = src('src/components/opportunities/RecruiterOpportunityForm.tsx');
    const essentials = form.slice(form.indexOf("stage === 'essentials'"), form.indexOf("stage === 'optional'"));
    const review = form.slice(form.indexOf("stage === 'review'"));
    const valid: CanonicalOpportunityAuthoringState = { ...EMPTY_AUTHORING_STATE,
      title: 'Regional Driver', company_name: 'QA Carrier', employment_model: 'company_driver',
      team_configuration: 'solo', route_type: 'Regional', trailer_type: 'Dry Van',
      hiring_city: 'Dallas', hiring_state: 'TX', description: 'Regional dry van.',
      home_time: 'Home weekly', pay_model: 'cpm', cpm: '0.75',
      estimated_weekly_miles: '2800', deadhead_paid: 'yes',
      detention_pay: 'None', layover_pay: 'None', transparency_confirmed: true };
    const transparency = (s: CanonicalOpportunityAuthoringState) => payTransparencyBlockers({
      pay_model: s.pay_model, cpm: s.cpm, flat_weekly_pay: s.flat_weekly_pay,
      percentage_rate: s.percentage_rate, salary_amount: s.salary_amount,
      other_weekly_gross: s.other_weekly_gross, detention_pay: s.detention_pay,
      layover_pay: s.layover_pay, home_time: s.home_time,
      equipment_year: s.equipment_year, trailer_type: s.trailer_type,
      title: s.title, description: s.description });
    expect(validateOpportunityReadiness(valid).canPublish).toBe(true);
    expect(transparency(valid)).toEqual([]);
    // [mutation, blocker fragment, marker that must be in Essentials]
    const cases: [Partial<CanonicalOpportunityAuthoringState>, string, string][] = [
      [{ title: '' }, 'title is required', 'aria-label="Opportunity Title"'],
      [{ company_name: '' }, 'Company name is required', 'aria-label="Company Name"'],
      [{ employment_model: 'unknown' }, 'employment arrangement', 'testId="employment-arrangement"'],
      [{ team_configuration: 'unspecified' }, 'driving configuration', 'testId="driving-configuration"'],
      [{ route_type: '' }, 'route type', 'ariaLabel="Route Type"'],
      [{ trailer_type: '' }, 'trailer type', 'ariaLabel="Trailer Type"'],
      [{ hiring_city: '', hiring_state: '', hiring_states: [] }, 'hiring city', '<HiringCoverageEditor'],
      [{ description: '' }, 'Description is required', 'aria-label="Description"'],
      [{ home_time: '' }, 'Home time is required', 'aria-label="Home Time"'],
      [{ pay_model: 'unknown' }, 'Select a pay model', 'testId="pay-model"'],
      [{ cpm: '' }, 'CPM must be greater', 'label="CPM Rate ($/mi)"'],
      [{ estimated_weekly_miles: '' }, 'Total weekly miles', 'aria-label="Total Weekly Miles"'],
      [{ deadhead_paid: 'unknown' }, 'deadhead miles are paid', 'ariaLabel="Deadhead Paid?"'],
      [{ pay_model: 'percentage', percentage_rate: '', percentage_basis_label: 'Gross', percentage_weekly_revenue_basis: '5000' }, 'Percentage rate', 'label="Percentage (%)"'],
      [{ pay_model: 'percentage', percentage_rate: '30', percentage_basis_label: '', percentage_weekly_revenue_basis: '5000' }, 'basis label', 'aria-label="Percentage Basis Label"'],
      [{ pay_model: 'percentage', percentage_rate: '30', percentage_basis_label: 'Gross', percentage_weekly_revenue_basis: '' }, 'revenue basis', 'label="Weekly Revenue Basis ($)"'],
      [{ pay_model: 'flat_weekly', flat_weekly_pay: '' }, 'Flat weekly pay', 'label="Flat Weekly Pay ($)"'],
      [{ pay_model: 'salary', salary_amount: '', salary_frequency: 'weekly' }, 'Salary amount', 'label="Salary Amount ($)"'],
      [{ pay_model: 'salary', salary_amount: '1500', salary_frequency: null }, 'Salary pay period', 'ariaLabel="Salary Pay Period"'],
      [{ pay_model: 'mixed', mixed_pay_components: [] }, 'Mixed pay requires', '<MixedComponentsEditor'],
      [{ pay_model: 'other', other_pay_method_label: '', other_weekly_gross: '1500' }, 'Pay method label', 'aria-label="Pay Method Label"'],
      [{ pay_model: 'other', other_pay_method_label: 'Guarantee', other_weekly_gross: '' }, 'Supported weekly gross', 'label="Supported Weekly Gross ($)"'],
    ];
    for (const [patch, fragment, marker] of cases) {
      const s = { ...valid, ...patch };
      const blockers = [...validateOpportunityReadiness(s).blockingReasons, ...transparency(s)];
      expect(blockers.some(b => b.includes(fragment)), fragment).toBe(true);
      expect(essentials, marker).toContain(marker);
    }
    // Pay-transparency blockers: detention/layover in Essentials.
    for (const [patch, fragment, marker] of [
      [{ detention_pay: '' }, 'detention pay terms', 'aria-label="Detention Pay"'],
      [{ layover_pay: '' }, 'layover pay terms', 'aria-label="Layover Pay"'],
    ] as const) {
      expect(transparency({ ...valid, ...patch }).some(b => b.includes(fragment))).toBe(true);
      expect(essentials).toContain(marker);
    }
    // The one publish blocker outside Essentials is the accuracy
    // confirmation, and it sits on Review where publishing happens.
    const unconfirmed = { ...valid, transparency_confirmed: false };
    expect(validateOpportunityReadiness(unconfirmed).blockingReasons
      .some(b => b.includes('Confirm the opportunity is accurate'))).toBe(true);
    expect(review).toContain('aria-label="Transparency confirmation"');
    // Remaining Optional blockers can be extractor-filled (cost pair, escrow,
    // loaded-miles zero, provided gross), so the exact group auto-opens and
    // a visible notice names them; see task3ReauditDefects.test.tsx.
    expect(form).toContain('complete or clear that entry');
    expect(form).toContain('value={openOptionalGroups}');
    expect(form).toContain('optional-blockers-notice');
  });

  it('dispatcher: every validation error maps to a focusable field', () => {
    const valid: DispatchForm = { ...emptyDispatchForm(), relationship_id: 'rel-1',
      load_reference: 'QA1234', pickup_location: 'Dallas, TX', dropoff_location: 'Austin, TX',
      load_date: '2026-12-19', dropoff_date: '2026-12-20', loaded_miles: '200',
      deadhead_miles: '10', total_miles: '210', rate_per_mile: '2.50' };
    expect(validateDispatchForm(valid)).toBeNull();
    expect(dispatchFormErrorFieldId(valid)).toBeNull();
    const cases: [Partial<DispatchForm>, string][] = [
      [{ relationship_id: '' }, 'dispatch-driver'],
      [{ load_reference: 'bad ref!' }, 'dispatch-load_reference'],
      [{ pickup_location: ' ' }, 'dispatch-pickup_location'],
      [{ dropoff_location: '' }, 'dispatch-dropoff_location'],
      [{ load_date: '2026-02-30' }, 'dispatch-load_date'],
      [{ dropoff_date: '2026-12-18' }, 'dispatch-dropoff_date'],
      [{ wait_fee: '-5' }, 'dispatch-wait_fee'],
      [{ loaded_miles: '100001' }, 'dispatch-loaded_miles'],
      [{ total_miles: '300' }, 'dispatch-total_miles'],
      [{ rate_per_mile: '' }, 'dispatch-rate_per_mile'],
      [{ pay_model: 'loaded_plus_deadhead', deadhead_rate_per_mile: '' }, 'dispatch-deadhead_rate_per_mile'],
      [{ pay_model: 'flat_rate', flat_rate_amount: '' }, 'dispatch-flat_rate_amount'],
      [{ pay_model: 'manual', manual_amount: '' }, 'dispatch-manual_amount'],
      [{ loaded_miles: '2000', deadhead_miles: '0', total_miles: '', rate_per_mile: '1000' }, 'dispatch-rate_per_mile'],
      [{ pickup_location: 'x'.repeat(201) }, 'dispatch-pickup_location'],
      [{ notes: 'x'.repeat(5001) }, 'dispatch-notes'],
    ];
    for (const [patch, fieldId] of cases) {
      const f = { ...valid, ...patch };
      expect(validateDispatchForm(f), fieldId).not.toBeNull();
      expect(dispatchFormErrorFieldId(f)).toBe(fieldId);
    }
    const form = src('src/components/telegram/dispatch/DispatchLoadForm.tsx');
    expect(form).toContain('focusErrorField()');
    expect(form).toContain("closest('details')");
    expect(form).toContain('panel.open = true');
  });

  it('driver: multi-stop-only error names the stop and scrolls to its field', () => {
    const loadForm = src('src/components/LoadForm.tsx');
    expect(loadForm).toContain('Stop ${firstStop + 1}: ${sErrs[firstStop]}');
    expect(loadForm).toContain('stop-${firstStop}-location');
    expect(loadForm).toContain('stop-${firstStop}-detention');
    render(<MultiStopEditor stops={[{ stop_order: 1, location: '', stop_type: 'Stop', detention_minutes: -5, stop_date: null }]}
      onChange={() => {}} errors={{ 0: 'Location is required' }} />);
    expect(document.getElementById('stop-0-location')).not.toBeNull();
    expect(document.getElementById('stop-0-detention')).not.toBeNull();
    expect(screen.getByLabelText('Stop 1 location')).toBeInTheDocument();
  });
});
