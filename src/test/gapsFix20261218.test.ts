import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { jobShareUrl } from '@/components/opportunities/JobSharePanel';
import { ASSISTANT_AGENCY_PLANS } from '@/lib/agencyPlans';
import { featureList } from '@/lib/featureList';

const read = (p: string) => readFileSync(p, 'utf8');
const mig = read('supabase/migrations/20261218130000_gaps_fix.sql');

describe('gaps fix Dec 18 2026', () => {
  it('direct assistant is up to 3 drivers free, agency bypass, grandfathered', () => {
    expect(ASSISTANT_AGENCY_PLANS.assistant_free.limits.activeClientLimit).toBe(3);
    expect(mig).toContain('trg_c_assistant_one_driver');
    expect(mig).toContain('has_paid_agency_access');
    expect(mig).toContain('Multiple driver clients need a paid Agency Workspace');
  });
  it('parking export is free in copy, matching ungated code', () => {
    const f = featureList.flatMap((c) => c.features).find((x) => x.title.includes('Parking Expense Export'));
    expect(f?.pro).toBe(false);
    expect(read('src/pages/FAQ.tsx')).toContain('every plan can export your own logged parking expenses');
  });
  it('safety fleet records with document expiry, no pay', () => {
    expect(mig).toContain('carrier_fleet_assets');
    expect(mig).toContain('registration_expiry');
    expect(read('src/pages/SafetyDashboard.tsx')).toContain('SafetyFleetAssets');
    expect(read('src/components/safety/SafetyFleetAssets.tsx')).not.toMatch(/estimated_pay|settlement/i);
  });
  it('public SEO job page, anon-safe RPC, share links point there', () => {
    expect(jobShareUrl('abc', 'facebook', 'ref1')).toContain('/jobs/abc?');
    expect(mig).toContain('get_public_job');
    expect(mig).toContain('GRANT EXECUTE ON FUNCTION public.get_public_job(uuid) TO anon');
    expect(read('src/App.tsx')).toContain('/jobs/:id');
    expect(read('src/pages/PublicJob.tsx')).toContain('JobPosting');
  });
  it('share attribution into application, consent, referral chain, dashboard source', () => {
    expect(mig).toContain('share_ref_user_id');
    expect(mig).toContain("'application_started'");
    expect(mig).toContain('share_ref_name');
    expect(read('src/components/opportunities/ApplyNowDialog.tsx')).toContain('Credit them as my referrer');
    expect(read('src/components/opportunities/RecruiterApplicationsDashboard.tsx')).toContain('Shared by');
    expect(read('src/hooks/opportunities/useOpportunityApplications.ts')).toContain('_referral_consent');
  });
});

describe('dispatcher Add Load opens visibly (Bert Mini App bug)', () => {
  it('form renders near top with scroll, button never silent-disabled', () => {
    const s = read('src/components/telegram/DispatchWorkspace.tsx');
    expect(s).toContain('addFormRef');
    expect(s).toContain('scrollIntoView');
    expect(s).not.toContain('disabled={!workspace.verified} onClick={() => setAdd(true)}');
    // form block appears before ops panel in source order
    expect(s.indexOf('DispatchLoadForm')).toBeLessThan(s.indexOf('<DispatchOpsPanel'));
  });
});
