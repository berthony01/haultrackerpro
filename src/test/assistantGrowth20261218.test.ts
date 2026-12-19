import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { ALL_AGENCY_PLAN_KEYS, ASSISTANT_AGENCY_PLANS } from '../lib/agencyPlans';

// Backend slice for the locked assistant-growth model (Dec 18, 2026):
// free direct assistant up to 3 Pro/trial drivers, 4th needs Agency Starter
// $29 (10), Team $79 (25), Growth $149 (100), Scale $249 (250), custom >250.

const migration = readFileSync(
  'supabase/migrations/20261219010000_assistant_growth_agency_scale.sql',
  'utf8',
);
const read = (p: string) => readFileSync(p, 'utf8');

describe('assistant growth plan constants', () => {
  it('locks free=3, starter 10/$29, team 25/$79, growth 100/$149, scale 250/$249', () => {
    expect(ASSISTANT_AGENCY_PLANS.assistant_free.limits.activeClientLimit).toBe(3);
    expect(ASSISTANT_AGENCY_PLANS.agency_starter.limits.activeClientLimit).toBe(10);
    expect(ASSISTANT_AGENCY_PLANS.agency_starter.monthlyPrice).toBe(29);
    expect(ASSISTANT_AGENCY_PLANS.agency_team.limits.activeClientLimit).toBe(25);
    expect(ASSISTANT_AGENCY_PLANS.agency_team.monthlyPrice).toBe(79);
    expect(ASSISTANT_AGENCY_PLANS.agency_growth.limits.activeClientLimit).toBe(100);
    expect(ASSISTANT_AGENCY_PLANS.agency_growth.monthlyPrice).toBe(149);
    expect(ASSISTANT_AGENCY_PLANS.agency_scale.limits.activeClientLimit).toBe(250);
    expect(ASSISTANT_AGENCY_PLANS.agency_scale.monthlyPrice).toBe(249);
    expect(ASSISTANT_AGENCY_PLANS.agency_scale.limits.memberLimit).toBe(25);
    expect(ASSISTANT_AGENCY_PLANS.agency_scale.limits.servicePackageLimit).toBe(250);
    expect(ALL_AGENCY_PLAN_KEYS).toEqual([
      'agency_starter',
      'agency_team',
      'agency_growth',
      'agency_scale',
    ]);
  });
});

describe('assistant growth migration', () => {
  it('adds agency_scale to plan-key CHECKs including checkout claims', () => {
    expect(migration).toContain(
      "CHECK (plan_key IN ('agency_starter','agency_team','agency_growth','agency_scale'))",
    );
    expect(migration).toContain('business_checkout_claims_context_plan_chk');
    expect(migration).toContain(
      "(context = 'agency' AND plan_key IN ('agency_starter','agency_team','agency_growth','agency_scale'))",
    );
  });

  it('sets DB defaults clients 10/25/100/250, members 2/5/15/25, packages 3/25/100/250', () => {
    expect(migration).toContain(
      "WHEN 'agency_starter' THEN 10 WHEN 'agency_team' THEN 25 WHEN 'agency_growth' THEN 100 WHEN 'agency_scale' THEN 250",
    );
    expect(migration).toContain(
      "WHEN 'agency_starter' THEN 2 WHEN 'agency_team' THEN 5 WHEN 'agency_growth' THEN 15 WHEN 'agency_scale' THEN 25",
    );
    expect(migration).toContain(
      "WHEN 'agency_starter' THEN 3 WHEN 'agency_team' THEN 25 WHEN 'agency_growth' THEN 100 WHEN 'agency_scale' THEN 250",
    );
    expect(migration).toContain("WHEN 'agency_scale'   THEN 'Agency Scale'");
  });

  it('backfills stored starter trial/manual_beta limit 5 to NULL (plan default)', () => {
    expect(migration).toContain("status IN ('trialing','manual_beta')");
    expect(migration).toContain('AND active_client_limit = 5');
    expect(migration).toContain('SET active_client_limit = NULL');
  });

  it('capacity resolver floors at 3, best usable agency limit, past_due grace', () => {
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.assistant_driver_capacity');
    expect(migration).toContain('GREATEST(3,');
    expect(migration).toContain("ae.status IN ('active','manual_beta','past_due')");
    expect(migration).toContain(
      'COALESCE(COALESCE(ae.active_client_limit, d.active_client_limit), 1000000)',
    );
    expect(migration).toContain('public.is_admin(_uid) THEN 1000000');
  });

  it('guard counts distinct direct+delegated drivers and names the next tier', () => {
    expect(migration).toContain('count(DISTINCT da.driver_user_id)');
    // No direct-only filter in the guard count: delegated rows count too.
    const guard = migration.slice(
      migration.indexOf('c_assistant_one_driver_guard()'),
      migration.indexOf('has_paid_agency_access'),
    );
    expect(guard).not.toContain('agency_delegation_id IS NULL');
    expect(guard).toContain("'|assistant_one_driver'");
    expect(guard).toContain('Agency Starter ($29/month, up to 10 driver clients)');
    expect(guard).toContain('Agency Team ($79/month, up to 25 driver clients)');
    expect(guard).toContain('Agency Growth ($149/month, up to 100 driver clients)');
    expect(guard).toContain('Agency Scale ($249/month, up to 250 driver clients)');
    expect(guard).toContain('custom plan for more than 250 driver clients');
    expect(migration).toContain(
      'BEFORE INSERT OR UPDATE OF status, assistant_user_id, driver_user_id, agency_delegation_id',
    );
  });

  it('trial RPC carries scale and NULL agency trial limits', () => {
    expect(migration).toContain(
      "VALUES(aid,'agency_starter','trialing','manual',NULL,NULL,NULL,",
    );
    expect(migration).toContain('active_client_limit=NULL,member_limit=NULL,service_package_limit=NULL');
  });

  it('agency_capacity counts approved delegations distinct drivers', () => {
    expect(migration).toContain('FROM public.agency_delegation_requests d');
    expect(migration).toContain("AND d.status = 'approved'");
  });

  it('patches remaining enumerations, recruiter tier rank, and race locks', () => {
    expect(migration).toContain('pg_get_functiondef');
    expect(migration).toContain("WHEN ''agency_scale''   THEN 4");
    expect(migration).toContain("WHEN ''agency_scale''  THEN ''fleet''");
    expect(migration).toContain('|agency_client_capacity');
    expect(migration).toContain('|direct_assistant_slot');
    expect(migration).toContain('LIMIT 1 FOR UPDATE');
  });
});

describe('agency_scale edge recognition', () => {
  const files = [
    'supabase/functions/_shared/agency-checkout.ts',
    'supabase/functions/_shared/business-checkout-claim.ts',
    'supabase/functions/_shared/business-checkout-guard.ts',
    'supabase/functions/_shared/business-subscription-reconciliation.ts',
    'supabase/functions/_shared/stripe-webhook-identity.ts',
    'supabase/functions/create-agency-checkout/index.ts',
    'supabase/functions/stripe-webhook/index.ts',
  ];
  it('every agency plan enumeration includes agency_scale', () => {
    for (const f of files) expect(read(f), f).toContain('agency_scale');
  });

  it('checkout and webhook wire STRIPE_AGENCY_SCALE_PRICE_ID with live fallback', () => {
    for (const f of [
      'supabase/functions/create-agency-checkout/index.ts',
      'supabase/functions/stripe-webhook/index.ts',
    ]) {
      const s = read(f);
      expect(s, f).toContain('agency_scale: "STRIPE_AGENCY_SCALE_PRICE_ID"');
      expect(s, f).toContain('price_1UoE7eI2TXbeuHi4MacbsYde');
      expect(s, f).toContain('AGENCY_SCALE_PRICE_FALLBACK');
      // Existing prices untouched.
      expect(s, f).toContain('STRIPE_AGENCY_GROWTH_PRICE_ID');
    }
  });
});
