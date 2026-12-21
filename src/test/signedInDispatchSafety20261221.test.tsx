/**
 * Dec 21, 2026 signed-in role-first Step 3: Dispatch + Safety work-first
 * tightening. Source contracts: today's loads / alerts first, invitations
 * below work, one Safety Filter button with removable chips, expiry dates
 * and status only (no CDL image or number anywhere), same bottom bar,
 * permissions and deep links unchanged. No live accounts, no network.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(`${process.cwd()}/${p}`, 'utf8');
const dispatchPage = read('src/pages/DispatchDashboard.tsx');
const safetyPage = read('src/pages/SafetyDashboard.tsx');
const workspace = read('src/components/telegram/DispatchWorkspace.tsx');
const guide = read('src/pages/HowToUseHaulTrackerPro.tsx');

describe('Dispatch work-first (Step 3)', () => {
  it('problem, what dispatcher gets, and one Add action come before load cards', () => {
    const problem = workspace.indexOf('What loads need moving today?');
    const gets = workspace.indexOf('Assign loads. Confirm deliveries. Keep drivers moving.');
    const add = workspace.indexOf('Add Load');
    const loads = workspace.indexOf('Active loads');
    expect(problem).toBeGreaterThan(-1);
    expect(problem).toBeLessThan(gets);
    expect(gets).toBeLessThan(add);
    expect(add).toBeLessThan(loads);
  });

  it("today's load cards come before board, exceptions, filter card, summaries, checklist", () => {
    const cards = workspace.indexOf('page?.loads.map');
    const board = workspace.indexOf('<DispatchOpsPanel');
    const filter = workspace.indexOf('dispatch-filter-driver');
    const summaries = workspace.indexOf('dispatcher-summaries-collapsed');
    const checklist = workspace.indexOf('dispatcher-onboarding-checklist');
    expect(cards).toBeGreaterThan(-1);
    expect(cards).toBeLessThan(board);
    expect(board).toBeLessThan(filter);
    expect(filter).toBeLessThan(summaries);
    expect(summaries).toBeLessThan(checklist);
    // Chapters collapsed or moved, never deleted.
    expect(workspace).toContain('Driver delivery summaries');
    expect(workspace).toContain('dispatch-summary-date');
  });

  it('active driver filter stays visible above loads with a clear action', () => {
    expect(workspace).toContain('Showing one driver:');
    expect(workspace).toContain('Show all drivers');
    expect(workspace.indexOf('Show all drivers')).toBeLessThan(workspace.indexOf('page?.loads.map'));
  });

  it('invitations sit below the work, wording matches', () => {
    expect(dispatchPage.indexOf('{content}')).toBeLessThan(dispatchPage.indexOf('<PendingInvitations'));
    expect(dispatchPage).toContain('the invitation appears below under Pending invitations');
    expect(dispatchPage).not.toContain('appears above under Pending invitations');
  });

  it('permission-filtered bottom bar and view-only truth unchanged', () => {
    expect(dispatchPage).toContain('<MobileBottomNav');
    expect(dispatchPage).toContain("viewOnly ? '' : 'hidden lg:block'");
    expect(dispatchPage).toContain('cannot assign loads, change status, or see agreed pay');
    expect(dispatchPage).toContain("connectEmail && owner ? 'drivers' : 'loads'");
  });
});

describe('Safety work-first (Step 3)', () => {
  it('alerts and expiry door come before loads controls; invitations below work', () => {
    const alerts = safetyPage.indexOf('id="safety-alerts"');
    const expiryDoor = safetyPage.indexOf('safety-expiry-door');
    const controls = safetyPage.indexOf('aria-label="Fleet controls"');
    expect(alerts).toBeGreaterThan(-1);
    expect(alerts).toBeLessThan(expiryDoor);
    expect(expiryDoor).toBeLessThan(controls);
    expect(safetyPage.indexOf('{content}')).toBeLessThan(safetyPage.indexOf('<PendingInvitations'));
    expect(safetyPage).toContain('the invitation appears below under Pending invitations');
    expect(safetyPage).toContain('Alerts and expiry first, then loads.');
  });

  it('one Filter button collapses sort/status/driver; active filters are removable chips', () => {
    expect(safetyPage).toContain('data-testid="safety-filter-button"');
    expect(safetyPage).toContain('aria-expanded={filtersOpen}');
    expect(safetyPage).toContain('data-testid="safety-filter-chip"');
    expect(safetyPage).toContain('Remove sort filter');
    expect(safetyPage).toContain('Remove status filter');
    expect(safetyPage).toContain('Remove driver filter');
    // Filter fields render only inside the collapsible panel.
    const panel = safetyPage.indexOf('id="safety-filter-panel"');
    expect(panel).toBeGreaterThan(-1);
    expect(safetyPage.indexOf('id="safety-sort"')).toBeGreaterThan(panel);
    expect(safetyPage.indexOf('id="safety-status"')).toBeGreaterThan(panel);
    expect(safetyPage.indexOf('id="safety-driver"')).toBeGreaterThan(panel);
    // Search stays visible above the loads.
    expect(safetyPage.indexOf('id="safety-search"')).toBeLessThan(safetyPage.indexOf('aria-label="Active loads"'));
  });

  it('pagination sits below the load list, not above the first load', () => {
    const loads = safetyPage.indexOf('aria-label="Active loads"');
    const prev = safetyPage.indexOf('Previous', loads);
    expect(loads).toBeGreaterThan(-1);
    expect(prev).toBeGreaterThan(loads);
    expect(safetyPage.match(/> Previous/g)).toHaveLength(1);
  });

  it('expiry dates and status only: no CDL image or number anywhere in Safety', () => {
    const records = read('src/components/safety/SafetyRecords.tsx');
    for (const src of [safetyPage, records]) {
      expect(src.toLowerCase()).not.toContain('cdl_number');
      expect(src.toLowerCase()).not.toContain('cdl_image');
      expect(src.toLowerCase()).not.toContain('cdl photo');
    }
    expect(records).toContain('Name and expiry dates only. Do not enter a CDL number, CDL image');
    expect(safetyPage).toContain('Dates and status only.');
    expect(safetyPage).toContain('Pay and settlements are not shown here and cannot be edited from safety access.');
  });

  it('same bottom bar, alert badge, and tab deep links unchanged', () => {
    expect(safetyPage).toContain('<MobileBottomNav');
    expect(safetyPage).toContain("badge: alerts.length");
    expect(safetyPage).toContain("useWorkspaceTab(safetyTabs,'today')");
    expect(safetyPage).toContain("{value:'fleet',label:'Fleet & Docs'}");
  });
});

describe('Guide matches Step 3', () => {
  it('guide describes loads-first dispatch, safety filter chips, invitations below work', () => {
    expect(guide).toContain("Dispatch opens on today\\'s loads with one Add Load action");
    expect(guide).toContain('behind one Filter button, with active filters shown as chips');
    expect(guide).toContain('Pending invitations sit below the work in Dispatch, Safety, and Assistant');
  });
});
