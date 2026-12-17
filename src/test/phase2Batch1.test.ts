import { describe, it, expect } from 'vitest';
import { formatRpm } from '@/lib/financialMoney';
import { summarizeLoads } from '@/lib/financialCalculations';
import {
  PERMISSION_DEFAULTS,
  isAssistantPageAllowed,
  isLoadsViewOnly,
  firstAllowedAssistantPage,
} from '@/lib/assistantPermissions';

const mk = (overrides: any = {}): any => ({
  id: 'l1',
  status: 'completed',
  loaded_miles: 0,
  deadhead_miles: 0,
  total_miles: null,
  rate_per_mile: 0,
  estimated_pay: 0,
  actual_pay_received: null,
  pay_model: 'loaded_miles_only',
  ...overrides,
});

describe('Phase 2 Batch 1', () => {
  it('formatRpm rounds half away from zero like currency formatting', () => {
    // 2565 / 1000 = 2.565 exactly; float toFixed(2) gives 2.56.
    expect(formatRpm(2565 / 1000)).toBe('$2.57');
    expect(formatRpm(2.25)).toBe('$2.25');
    expect(formatRpm(0)).toBe('$0.00');
  });

  it('mileage split reconciles with total for total-only loads', () => {
    const s = summarizeLoads([
      mk({ loaded_miles: 900, deadhead_miles: 100 }),
      mk({ id: 'l2', loaded_miles: 0, deadhead_miles: 0, total_miles: 500 }),
    ]);
    expect(s.totalMiles).toBe(1500);
    expect(s.deadheadMiles).toBe(100);
    expect(s.loadedMiles + s.deadheadMiles).toBe(s.totalMiles);
  });

  it('invite defaults pre-check only view-only Loads (Gate C supersedes Batch 1)', () => {
    const checked = Object.entries(PERMISSION_DEFAULTS)
      .filter(([, v]) => v)
      .map(([k]) => k);
    expect(checked).toEqual(['view_loads']);
  });

  it('view-only loads opens the list but never the add form', () => {
    const perms = { view_loads: true };
    expect(isAssistantPageAllowed('loads', perms)).toBe(true);
    expect(isAssistantPageAllowed('add', perms)).toBe(false);
    expect(isLoadsViewOnly(perms)).toBe(true);
    expect(isLoadsViewOnly({ view_loads: true, manage_loads: true })).toBe(false);
    expect(firstAllowedAssistantPage(perms)).toBe('loads');
  });
});
