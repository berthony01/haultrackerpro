import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');
const dash = src('components/DashboardView.tsx');
const index = src('pages/Index.tsx');

describe('mobile driver home 5-block cut (step 3)', () => {
  it('phone home has exactly the five named blocks in order', () => {
    const blocks = [...dash.matchAll(/data-mobile-home-block="([^"]+)"/g)].map((m) => m[1]);
    // Money Alerts card/all-clear and the notices strip share one block 3.
    expect(blocks).toEqual([
      '1-money-verdict',
      '2-next-load',
      '3-money-alerts',
      '4-recent-loads',
      '5-door-row',
    ]);
  });

  it('next load is phone-only and never a completed or cancelled load', () => {
    expect(dash).toContain('data-testid="mobile-next-load"');
    expect(dash).toContain("l.status !== 'completed'");
    expect(dash).toContain("!== 'cancelled'");
    expect(dash).toMatch(/lg:hidden premium-card p-4" data-testid="mobile-next-load"/);
  });

  it('charts, insights, period detail and duplicate tiles are desktop-only on home', () => {
    // Period selector, KPI grid, period detail, zone 5+ are wrapped hidden lg:block.
    const wrappers = dash.match(/hidden lg:block/g) ?? [];
    expect(wrappers.length).toBeGreaterThanOrEqual(8);
    // The sideways-scroll profit table only renders inside the desktop wrapper.
    const detailStart = dash.indexOf('PERIOD DETAIL');
    const tableAt = dash.indexOf('<ProfitByLoadTable');
    expect(dash.slice(detailStart, tableAt)).toContain('hidden lg:block');
    // Dec 21 even-bottom fix: the duplicate Pending Payment tile is gone;
    // pending pay lives in the money cards at the top only.
    const zone5 = dash.indexOf('ZONE 5');
    expect(dash.indexOf('label="Pending Payment"', zone5)).toBe(-1);
  });

  it('one door row on phone, 44px targets, existing page keys only', () => {
    expect(dash).toContain('data-testid="mobile-door-row"');
    for (const page of ['reports', 'settlements', 'expenses', 'more']) {
      expect(dash).toContain(`page: '${page}'`);
    }
    expect(dash).toContain('min-h-[44px]');
  });

  it('notice cards above the home are desktop-only; one strip can remain', () => {
    expect(index).toContain('mb-4 hidden lg:block');
    expect(index).toContain('<div className="hidden lg:block"><WhatsNewCard');
    expect(index).toContain('<div className="hidden lg:block"><ContractActionsCard');
    expect(index).toContain('<div className="hidden lg:block"><MilestoneNudges');
    // Company connection requests stay visible on phone as the one strip.
    expect(index).toContain('<DriverCompanyConnectionNotice />');
    // Weekly closeout stays reachable from More tools.
    expect(index).toContain("{ page: 'closeout', label: 'Weekly closeout' }");
  });

  it('guide explains the phone home and desktop is unchanged', () => {
    const guide = src('pages/HowToUseHaulTrackerPro.tsx');
    expect(guide).toContain('Driver home on your phone: five blocks');
    expect(guide).toContain('the same money-first order and the same big next-action button come first');
  });
});
