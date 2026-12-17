import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { PERMISSION_DEFAULTS, isLoadsViewOnly } from '@/lib/assistantPermissions';
import { isSampleLoad, excludeSampleLoads, withSampleTag } from '@/lib/sampleLoad';
import { aggregateReport } from '@/lib/reportAggregator';
import { computeTaxEstimate } from '@/lib/reportTax';
import { estimateFuelCost, estimateCostPerMile } from '@/lib/financialEstimates';
import {
  storeCalculatorPrefill,
  readCalculatorPrefill,
  clearCalculatorPrefill,
  CALCULATOR_SIGNUP_URL,
} from '@/lib/calculatorPrefill';

const read = (path: string) => readFileSync(path, 'utf8');

describe('Gate C 14: invite default view-only', () => {
  it('defaults to view_loads only, no edit permissions', () => {
    expect(PERMISSION_DEFAULTS.view_loads).toBe(true);
    expect(PERMISSION_DEFAULTS.manage_loads).toBeFalsy();
    expect(isLoadsViewOnly(PERMISSION_DEFAULTS)).toBe(true);
    const granted = Object.entries(PERMISSION_DEFAULTS).filter(([, v]) => v).map(([k]) => k);
    expect(granted).toEqual(['view_loads']);
  });
});

describe('Gate C 16: sample load excluded from reports and tax', () => {
  const sample = {
    id: 's1', load_date: '2026-12-10', dropoff_date: '2026-12-11',
    pickup_location: 'Atlanta, GA', dropoff_location: 'Miami, FL',
    loaded_miles: 650, deadhead_miles: 50, rate_per_mile: 2.5,
    gross_revenue: 1625, estimated_pay: 1625, actual_pay_received: null,
    status: 'completed', notes: withSampleTag(null),
  } as any;
  const real = { ...sample, id: 'r1', notes: null, gross_revenue: 2000, estimated_pay: 2000 };

  it('marks and filters sample loads', () => {
    expect(isSampleLoad(sample)).toBe(true);
    expect(isSampleLoad(real)).toBe(false);
    expect(excludeSampleLoads([sample, real])).toEqual([real]);
  });

  it('report aggregation excludes the sample and counts it', () => {
    const agg = aggregateReport({
      loads: [sample, real],
      expenses: [],
      fuelLogs: [],
      settings: null,
      range: { from: '2026-12-01', to: '2026-12-31', label: 'Dec', key: 'custom' } as any,
      preparedFor: 'Test',
    });
    expect(agg.sampleLoadsExcluded).toBe(1);
    expect(agg.loads.map((l) => l.id)).toEqual(['r1']);
    expect(agg.profit.grossRevenue).toBe(2000);
  });

  it('tax estimate excludes the sample', () => {
    const settings = {
      tax_estimator_enabled: true, federal_tax_percent: 10, state_tax_percent: 0,
      include_se_tax: false, buffer_percent: 0, tax_base_type: 'gross',
    } as any;
    const tax = computeTaxEstimate([sample, real], [], settings);
    expect(tax.grossRevenue).toBe(2000);
  });

  it('load form tags only an unchanged sample and list offers guided removal', () => {
    expect(read('src/components/LoadForm.tsx')).toContain('withSampleTag');
    expect(read('src/components/LoadsListView.tsx')).toContain('Delete sample load');
    expect(read('src/components/LoadsListView.tsx')).toContain('kept out of your reports and tax estimate');
  });
});

describe('Gate C 15: calculator unification and carry-through', () => {
  it('shared fuel and cost-per-mile helpers compute correctly', () => {
    expect(estimateFuelCost({ miles: 1200, pricePerGallon: 3.9, mpg: 6 }))
      .toEqual({ gallons: 200, totalCost: 780, costPerMile: 0.65 });
    expect(estimateCostPerMile({ miles: 10000, expenses: [4500, 800, 1200, 1800, 600] }))
      .toEqual({ totalExpenses: 8900, costPerMile: 0.89 });
    expect(estimateFuelCost({ miles: 100, pricePerGallon: 0, mpg: 6 })).toBeNull();
  });

  it('prefill survives storage and clears after read', () => {
    storeCalculatorPrefill({
      rate: 3200, loadedMiles: 1200, deadheadMiles: 0,
      fuelCost: 400, otherCost: 100, source: 'test',
    });
    const readBack = readCalculatorPrefill();
    expect(readBack?.rate).toBe(3200);
    expect(readBack?.loadedMiles).toBe(1200);
    clearCalculatorPrefill();
    expect(readCalculatorPrefill()).toBeNull();
    expect(CALCULATOR_SIGNUP_URL).toContain('mode=signup');
    expect(decodeURIComponent(CALCULATOR_SIGNUP_URL)).toContain('/dashboard?prefill=load');
  });

  it('every calculator URL renders a real shared calculator', () => {
    for (const page of [
      'src/pages/TruckingLoadProfitCalculator.tsx',
      'src/pages/tools/LoadProfitCalculator.tsx',
      'src/pages/TruckingProfitCalculator.tsx',
    ]) {
      expect(read(page), page).toContain('LoadProfitCalculatorCard');
    }
    for (const page of [
      'src/pages/TruckerFuelCostCalculator.tsx',
      'src/pages/tools/FuelCostPerMileCalculator.tsx',
    ]) {
      expect(read(page), page).toContain('FuelCostCalculatorCard');
    }
    expect(read('src/pages/TruckingCostPerMileCalculator.tsx')).toContain('estimateCostPerMile');
  });
});

describe('Gate C 12: invite emails and in-app accept', () => {
  it('all three invite flows send email with link backup copy', () => {
    expect(read('src/components/assistants/InviteAssistantDialog.tsx')).toContain("kind: 'assistant'");
    expect(read('src/components/dispatch/CompanyDriverConnectionsPanel.tsx')).toContain("kind: 'company'");
    expect(read('src/components/agency/AgencyTeamPanel.tsx')).toContain("kind: 'agency'");
    expect(read('src/components/dispatch/CompanyDriverConnectionsPanel.tsx'))
      .not.toContain('does not send an email');
  });

  it('edge function verifies pending invite rows before emailing another person', () => {
    const fn = read('supabase/functions/send-transactional-email/index.ts');
    expect(fn).toContain('INVITE_TEMPLATES');
    expect(fn).toContain("from('driver_assistants')");
    expect(fn).toContain("from('company_driver_invites')");
    expect(fn).toContain("from('agency_members')");
    expect(fn).toContain('No matching pending invitation');
    const registry = read('supabase/functions/_shared/transactional-email-templates/registry.ts');
    expect(registry).toContain("'assistant-invite'");
    expect(registry).toContain("'company-connection-invite'");
    expect(registry).toContain("'agency-team-invite'");
  });

  it('pending invite can be accepted in-app with consent copy', () => {
    const dash = read('src/pages/AssistantDashboard.tsx');
    expect(dash).toContain('acceptPendingAssistantInvite');
    expect(dash).toContain('ASSISTANT_ACCEPT_CONSENT');
    expect(dash).not.toContain('never auto-accept');
    const migration = read('supabase/migrations/20261217180000_gate_c_pending_assistant_invite_accept.sql');
    expect(migration).toContain('accept_my_pending_assistant_invite');
    expect(migration).toContain('invite_email');
    expect(migration).toContain('GRANT EXECUTE');
  });
});

describe('Gate C 13 and 14: connected handoffs', () => {
  it('post-hire connect action prefills dispatch', () => {
    const apps = read('src/components/opportunities/RecruiterApplicationsDashboard.tsx');
    expect(apps).toContain('Connect driver for dispatch');
    expect(apps).toContain('/dispatch?connectEmail=');
    const dispatch = read('src/pages/DispatchDashboard.tsx');
    expect(dispatch).toContain("searchParams.get('connectEmail')");
    expect(dispatch).toContain('initialEmail={connectEmail}');
  });

  it('agency clients open records, price disclosed, stale copy gone, checklist present', () => {
    expect(read('src/components/agency/ClientListSection.tsx')).toContain('Open driver records');
    const agency = read('src/pages/AgencyDashboard.tsx');
    expect(agency).toContain('agency-price-disclosure');
    expect(agency).toContain('Price, before you create anything');
    expect(agency).toContain('Agency setup checklist');
    expect(agency).not.toContain('must still invite each assistant directly');
  });

  it('accept auto-enables Driver tools with consent', () => {
    const accept = read('src/lib/assistantAccept.ts');
    expect(accept).toContain('activate_my_driver_workspace');
    expect(accept).toContain('free Driver tools');
    expect(read('src/pages/AssistantInviteAccept.tsx')).toContain('Accept invitation');
    expect(read('src/pages/AssistantDashboard.tsx')).toContain('Turn on Driver tools (free)');
  });
});
