import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const src = (p: string) => readFileSync(join(process.cwd(), 'src', p), 'utf8');
const dash = src('components/DashboardView.tsx');
const stat = src('components/StatCard.tsx');
const index = src('pages/Index.tsx');
const guide = src('pages/HowToUseHaulTrackerPro.tsx');

describe('driver dashboard even bottom D1-D7 (Dec 21, 2026)', () => {
  it('D1 mobile doors are an even 2x2 grid that cannot clip at 320px', () => {
    expect(dash).toContain('data-testid="mobile-door-row" data-mobile-home-block="5-door-row" className="lg:hidden grid grid-cols-2 gap-3"');
    expect(dash).toContain('className="h-12 px-3 rounded-xl text-sm font-bold"');
    expect(dash).not.toContain('grid grid-cols-4 gap-2');
  });

  it('D2 bottom metrics are a fixed six tiles in two even rows of three', () => {
    expect(dash).toContain('data-testid="more-numbers"');
    expect(dash).toContain('className="grid grid-cols-2 lg:grid-cols-3 gap-3"');
    // Known Difference always renders, so the tile count never goes odd.
    expect(dash).toContain("value={knownDifference != null ?");
    expect(dash).toContain("'Not yet'");
    expect(dash).not.toContain('{knownDifference != null && (');
    expect(stat).toContain('card-premium h-full');
    expect(stat).toContain('min-h-[28px]');
  });

  it('D3 one shared readable end block on phone and computer', () => {
    expect(dash).toContain('data-testid="dashboard-end"');
    expect(dash).toContain('You are at the end of your dashboard.');
    expect(dash).not.toContain('text-[10px] text-muted-foreground/50');
    expect(dash).not.toContain('text-muted-foreground/40');
    const endAt = dash.indexOf('data-testid="dashboard-end"');
    expect(endAt).toBeGreaterThan(dash.indexOf('data-testid="mobile-door-row"'));
  });

  it('D4 desktop bottom padding clears the assistant button', () => {
    expect(index).toContain('lg:px-8 lg:pt-6 lg:pb-28');
  });

  it('D5 no duplicate pending tile, plain definitions, primary vs secondary end actions', () => {
    const zone = dash.slice(dash.indexOf('data-testid="more-numbers"'), dash.indexOf('ContributionMarginCard'));
    expect(zone).not.toContain('label="Pending Payment"');
    expect(dash).toContain('More numbers for this period');
    expect(dash).toContain('Pending pay and paid-short money live at the top only');
    expect(dash).toContain('Agreed pay on completed loads');
    expect(dash).toContain('data-testid="dashboard-end-actions"');
    expect(dash).toContain('grid gap-3 sm:grid-cols-2');
    expect(dash).not.toContain('showCloseoutButton || true');
    expect(dash).not.toContain('showCloseoutButton');
  });

  it('D6 period columns stretch to one even bottom edge', () => {
    expect(dash).toContain('data-testid="period-detail-grid"');
    expect(dash).toContain('lg:grid-cols-3 gap-4 items-stretch');
    expect(dash).toContain('lg:col-span-2 flex flex-col gap-4 h-full');
    expect(dash).toContain('flex-1 [&>*]:h-full');
  });

  it('D7 one spacing rhythm and wider desktop padding', () => {
    expect(dash).not.toContain('gap-2.5');
    expect(dash).toContain('data-testid="money-cards-compact"');
    expect(index).toContain('px-4 lg:px-8 py-3.5');
    expect(index).toContain('px-4 pt-5 pb-5 lg:px-8');
  });

  it('guide matches the new setup', () => {
    expect(guide).toContain('four even doors to Reports, Settlements, Expenses, and More tools');
    expect(guide).toContain('six even tiles');
    expect(guide).toContain('same end line as the phone');
  });
});
