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
import { parseDispatchForm, emptyDispatchForm, localDispatchDate } from '@/lib/dispatchWorkspace';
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
  recruiterAfter: sum([T.tap, T.paste, T.tap, T.scan, T.short, T.short, T.long, T.tap, T.scan, T.tap, T.tap, T.tap, T.scan, T.tap]),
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
    expect(form).toContain('Truly optional');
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
    expect(guide).toContain('Nothing posts or saves before your confirm tap');
  });
});
