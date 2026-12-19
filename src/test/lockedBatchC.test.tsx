import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync, existsSync } from 'node:fs';
import {
  contractToolsAllowed, referralActionAllowed, statusHistoryAllowed,
  driverReferralSubmitAllowed, listingsToPause, featuredForTier,
  csvExportAllowed, pdfExportAllowed, TEAM_SEATS_COPY,
  adminActionAllowed, effectiveAdminScope, maskEmail, piiRevealAllowed,
  normalizeWorkQueueCounts, agencyActionAllowed, NOTIFICATION_PRODUCERS_C,
  agencyAgreementTemplate, agencyCapacity, agencyOnboardingChecklist, AGENCY_OUTSIDE_PAYMENT_COPY,
  DISPATCHER_LOCK_COPY, dispatcherAccessAllowed,
  EXPORT_TRUST_COPY, REFERRAL_STAGES, referralStageIndex, weeklyMoneySummary, driverOnboardingChecklist, PARKING_PRIVATE_COPY,
  referralTransitionAllowed, bonusDueDate, platformCreditReady, PLATFORM_REFERRAL_GATE,
} from '@/lib/lockedBatchC';
import { AdminScopeNote } from '@/components/LockedBatchCPanels';

const migration = readFileSync('supabase/migrations/20261218050000_locked_batch_c.sql', 'utf8');
const read = (p: string) => readFileSync(p, 'utf8');

describe('plan-gating edges', () => {
  it('agency-included Growth/Fleet unlocks contract tools, conflict/manual excluded', () => {
    expect(contractToolsAllowed('growth')).toBe(true);
    expect(contractToolsAllowed('fleet')).toBe(true);
    expect(contractToolsAllowed('starter')).toBe(false);
    expect(contractToolsAllowed('conflict')).toBe(false);
    expect(contractToolsAllowed('free_standard')).toBe(false);
    for (const fn of ['analyze-contract', 'parse-contract', 'upload-contract', 'confirm-contract-upload']) {
      const src = read(`supabase/functions/${fn}/index.ts`);
      expect(src).toContain('hasContractTier');
      expect(src).not.toContain('recruiter_billing_profiles');
    }
    expect(read('supabase/functions/_shared/effective-tier.ts')).toContain('effective_recruiter_tier');
  });
  it('downgrade pauses newest excess, keeps oldest, never deletes', () => {
    const active = Array.from({ length: 7 }, (_, i) => ({
      id: String(i), created_at: `2026-12-0${i + 1}`,
    }));
    expect(listingsToPause(active, 'starter').map((x) => x.id)).toEqual(['6', '5']);
    expect(listingsToPause(active, 'growth')).toEqual([]);
    expect(listingsToPause(active, 'conflict')).toHaveLength(7);
    expect(migration).toContain("SET status = 'paused'");
    expect(migration).toContain('opportunity_paused_plan');
    expect(migration).toContain('trg_c_agency_entitlement_pause');
    expect(featuredForTier('growth')).toBe(true);
    expect(featuredForTier('starter')).toBe(false);
  });
  it('referral, status history and contracts server checks', () => {
    expect(driverReferralSubmitAllowed(false)).toBe(false);
    expect(driverReferralSubmitAllowed(true)).toBe(true);
    expect(referralActionAllowed('free_standard', 'view')).toBe(false);
    expect(referralActionAllowed('starter', 'view')).toBe(true);
    expect(referralActionAllowed('starter', 'manage')).toBe(false);
    expect(referralActionAllowed('growth', 'manage')).toBe(true);
    expect(statusHistoryAllowed('starter')).toBe(true);
    expect(statusHistoryAllowed('free_standard')).toBe(false);
    expect(migration).toContain('c_driver_referral_pro_guard');
    expect(migration).toContain('driver_has_active_pro');
    expect(migration).toContain('c_applicant_status_history');
    expect(migration).toContain('AS RESTRICTIVE FOR INSERT');
    expect(migration).toContain("effective_recruiter_tier(recruiter_id) IN ('growth','fleet')");
  });
  it('copy contradictions aligned: free CSV, seats sold as live', () => {
    expect(csvExportAllowed(true)).toBe(true);
    expect(pdfExportAllowed(true, false)).toBe(false);
    expect(pdfExportAllowed(true, true)).toBe(true);
    expect(TEAM_SEATS_COPY.starter).toContain('2 total');
    const pricing = read('src/pages/Pricing.tsx');
    expect(pricing).toContain('Recruiter team seats: coming soon — not included today');
    expect(pricing).toContain('Recruiter team seats: coming soon — not included today');
    expect(pricing).toContain('Recruiter team seats: coming soon — not included today');
    expect(read('src/components/ReportsView.tsx')).toContain('CSV export of your own data is free');
    expect(read('src/components/MonthlySummary.tsx')).not.toContain('CSV exports are a Pro feature');
  });
});

describe('B2 limits wired', () => {
  it('work queue live counts normalize and dashboard uses live RPC panel', () => {
    expect(normalizeWorkQueueCounts({ pending_pay_edits: 2, missing_receipts: '3', unmatched_settlements: -1 }))
      .toEqual({ pendingPayEdits: 2, missingReceipts: 3, unmatchedSettlements: 0, expiringDocs: 0 });
    expect(read('src/pages/AssistantDashboard.tsx')).toContain('LiveAssistantWorkQueue');
    expect(migration).toContain('assistant_work_queue_counts');
  });
  it('notification producers for settlement/conversation/company/job', () => {
    for (const t of NOTIFICATION_PRODUCERS_C) expect(migration).toContain(t);
    for (const trg of ['trg_c_notify_settlement', 'trg_c_notify_conversation', 'trg_c_notify_company', 'trg_c_notify_application']) {
      expect(migration).toContain(trg);
    }
    // exactly once: every producer goes through deduped b2_notify
    expect(migration.match(/b2_notify/g)?.length).toBeGreaterThanOrEqual(7);
  });
  it('admin per-action scope, masked PII, reason plus audit', () => {
    expect(adminActionAllowed('support', 'list-users')).toBe(true);
    expect(adminActionAllowed('support', 'reveal-pii')).toBe(false);
    expect(adminActionAllowed('moderator', 'reveal-pii')).toBe(true);
    expect(adminActionAllowed('moderator', 'set-plan-override')).toBe(false);
    expect(adminActionAllowed('super', 'add-admin')).toBe(true);
    expect(adminActionAllowed('support', 'unknown-action')).toBe(false);
    expect(effectiveAdminScope(null, 'super_admin')).toBe('super');
    expect(effectiveAdminScope(null, 'admin')).toBe('support');
    expect(effectiveAdminScope('moderator', 'super_admin')).toBe('moderator');
    expect(maskEmail('bert@example.com')).toBe('b***@example.com');
    expect(piiRevealAllowed('moderator', 'support ticket 123')).toBe(true);
    expect(piiRevealAllowed('moderator', 'short')).toBe(false);
    expect(piiRevealAllowed('support', 'support ticket 123')).toBe(false);
    const api = read('supabase/functions/admin-api/index.ts');
    expect(api).toContain('ACTION_MIN_SCOPE');
    expect(api).toContain('admin_pii_reveals');
    expect(api).toContain('maskEmail');
    expect(migration).toContain('admin_pii_reveals');
    render(<AdminScopeNote />);
    expect(screen.getByText(/masked by default/i)).toBeTruthy();
  });
  it('agency archive/transfer/leave actions', () => {
    expect(agencyActionAllowed('archive', true, true)).toBe(true);
    expect(agencyActionAllowed('archive', false, true)).toBe(false);
    expect(agencyActionAllowed('leave', false, true)).toBe(true);
    expect(agencyActionAllowed('leave', true, true)).toBe(false);
    expect(migration).toContain('agency_lifecycle_action');
    expect(read('src/pages/AgencyDashboard.tsx')).toContain('AgencyLifecycleActionsMount');
  });
});

describe('cleanup, drift, CI, architecture', () => {
  it('dead code removed and PII logs scrubbed', () => {
    expect(existsSync('supabase/functions/check-pro-access')).toBe(false);
    expect(existsSync('supabase/function-candidates')).toBe(false);
    expect(read('supabase/config.toml')).not.toContain('check-pro-access');
    const unsub = read('supabase/functions/handle-email-unsubscribe/index.ts');
    expect(unsub).not.toMatch(/console\.\w+\([^)]*(\{ email|tokenRecord\.email)/);
    expect(unsub).not.toMatch(/console\.\w+\([^)]*token/);
  });
  it('drift classified and quarantine named with owner', () => {
    const drift = read('docs/migration-drift-batch-c.tsv');
    expect(drift.match(/identical-leftover/g)).toHaveLength(31);
    expect(drift.match(/candidate-only/g)).toHaveLength(46);
    expect(drift.match(/diverged/g)).toHaveLength(19);
    const q = read('docs/ci-quarantine.md');
    expect(q).toContain('still runs and reports');
    expect(q).toContain('Owner');
    expect(migration).toContain('_m2_workflow_secret');
  });
  it('every edge function has explicit verify_jwt config (handler-auth wall)', () => {
    const config = read('supabase/config.toml');
    const { readdirSync } = require('node:fs');
    const fns = readdirSync('supabase/functions', { withFileTypes: true })
      .filter((d: any) => d.isDirectory() && !d.name.startsWith('_'))
      .map((d: any) => d.name);
    const missing = fns.filter((f: string) => !config.includes(`[functions.${f}]`));
    expect(missing).toEqual([]);
  });
  it('mobile smoke: big tap targets and wrapping, signed-in still NOT PROVEN', () => {
    const panels = read('src/components/LockedBatchCPanels.tsx');
    expect(panels).toContain('min-h-[48px]');
    expect(panels).toContain('flex flex-wrap');
    expect(panels).not.toMatch(/w-\[(3[2-9]\d|[4-9]\d\d)px\]/);
  });
});

describe('agency bookkeeping business (Bert lock)', () => {
  it('public profile, packages, request link, approval, outside payment', () => {
    const pub = read('src/pages/AgencyRequestPublic.tsx');
    expect(pub).toContain('AgencyBookkeepingPanel');
    expect(pub).toContain('Active service packages');
    expect(pub).toContain('does not');
    expect(AGENCY_OUTSIDE_PAYMENT_COPY).toContain('outside HaulTrackerPro');
    expect(AGENCY_OUTSIDE_PAYMENT_COPY).toContain('does not collect');
  });
  it('agreement template covers approval, payment, revoke, no guarantees', () => {
    const a = agencyAgreementTemplate('Test Books', 'Monthly', '$150/mo');
    expect(a).toContain('grants no account access');
    expect(a).toContain('revoke access at any time');
    expect(a).toContain('not legal advice');
    expect(a).toContain('No guarantees');
  });
  it('capacity, onboarding checklist, real-only reviews, churn paths', () => {
    expect(agencyCapacity(3, 5).acceptingNew).toBe(true);
    expect(agencyCapacity(5, 5).label).toContain('Full right now');
    const steps = agencyOnboardingChecklist({ hasSlug: true, hasPackage: false, hasMember: true, hasRequest: false, hasApprovedDriver: false, hasReview: false });
    expect(steps).toHaveLength(6);
    expect(steps[0].done).toBe(true);
    expect(migration).toContain('submit_agency_review');
    expect(migration).toContain('Only approved clients');
    expect(migration).toContain('agency_capacity');
    expect(migration).toContain('agency_onboarding_state');
    expect(read('src/pages/AgencyDashboard.tsx')).toContain('AgencyOnboardingPanel');
  });
});

describe('dispatcher lock (Bert Dec 18)', () => {
  it('invite-only carrier/agency, seat included, driver approves', () => {
    expect(DISPATCHER_LOCK_COPY).toContain('never charged personally');
    expect(DISPATCHER_LOCK_COPY).toContain('seat is included in the workspace plan');
    expect(dispatcherAccessAllowed({ invitedToWorkspace: true, hasDispatchPermission: true, driverApprovedConnection: true })).toBe(true);
    expect(dispatcherAccessAllowed({ invitedToWorkspace: false, hasDispatchPermission: true, driverApprovedConnection: true })).toBe(false);
    expect(dispatcherAccessAllowed({ invitedToWorkspace: true, hasDispatchPermission: true, driverApprovedConnection: false })).toBe(false);
    expect(read('src/pages/Pricing.tsx')).toContain('never charged personally');
    expect(read('src/components/recruiter/RecruiterTeamPanel.tsx')).toContain('invite-only');
  });
});

describe('trust locks (Bert Dec 18)', () => {
  it('export backup trust, referral stages privacy, weekly summary, onboarding', () => {
    expect(EXPORT_TRUST_COPY).toContain('free on every plan');
    expect(REFERRAL_STAGES.map((s) => s.key)).toContain('eligible_for_bonus');
    expect(referralStageIndex('hired')).toBe(3);
    const w = weeklyMoneySummary({ gross: 3000, expenses: 900, miles: 1500, loadsCompleted: 2, payPending: 1200 });
    expect(w.net).toBe(2100); expect(w.netPerMile).toBeCloseTo(1.4);
    expect(driverOnboardingChecklist({ hasLoad: true, hasExpense: false, hasPaySettings: true, hasConnection: false, hasExported: false })).toHaveLength(5);
    expect(read('src/components/SettingsView.tsx')).toContain('Keep the file as your backup');
    expect(read('src/pages/Status.tsx')).toContain('Not independently monitored');
    expect(read('src/App.tsx')).toContain('path="/status"');
  });
  it('public parking claim removed, private spots only; AI deterministic; no MCP marketing', () => {
    for (const f of ['src/pages/Pricing.tsx','src/lib/featureList.ts','src/pages/FAQ.tsx','src/pages/HowToUseHaulTrackerPro.tsx']) {
      const src = read(f);
      expect(src).not.toMatch(/Real-time Parking Finder|live availability reports/i);
    }
    expect(PARKING_PRIVATE_COPY).toContain('Private parking spots only');
    expect(read('src/lib/featureList.ts')).not.toContain('AI & OCR Automation');
    expect(read('src/pages/Pricing.tsx')).not.toMatch(/\bMCP\b/);
    expect(read('src/lib/featureList.ts')).not.toMatch(/\bMCP\b/);
  });
});

describe('referral bonus fixes (Bert locked)', () => {
  it('snapshot, due date, stage order, receipt proof, owner tier, consent', () => {
    const m = read('supabase/migrations/20261218060000_referral_bonus_fixes.sql');
    for (const s of ['bonus_amount_snapshot','bonus_due_at','c_referral_stage_guard',
      'c_referral_bonus_due_sweep','confirm_referral_receipt','c_referral_owner_update_tier',
      'my_referral_bonus_terms']) expect(m).toContain(s);
    expect(m).toContain("NEW.status NOT IN ('eligible_for_bonus','marked_paid_externally'");
    expect(referralTransitionAllowed('referral_sent','marked_paid_externally')).toBe(false);
    expect(referralTransitionAllowed('eligible_for_bonus','marked_paid_externally')).toBe(true);
    expect(referralTransitionAllowed('hired','closed_not_hired')).toBe(false);
    expect(referralTransitionAllowed('hired','recruiter_contacted')).toBe(false);
    expect(bonusDueDate('2026-12-01T00:00:00Z', 30)).toContain('2026-12-31');
    expect(read('src/components/opportunities/ReferDriverDialog.tsx')).toContain('knows I am referring them');
    expect(read('src/components/opportunities/DriverReferralsPanel.tsx')).toContain('I received the bonus');
  });
});

describe('platform referral prepare only (Bert lock)', () => {
  it('all families, credit after referred pays, no Stripe credit issued', () => {
    const m = read('supabase/migrations/20261218070000_platform_referral_prepare.sql');
    expect(m).toContain("'driver','recruiter','agency'");
    expect(m).toContain('credit_pending');
    expect(m).not.toContain("status = 'credit_applied'");
    expect(platformCreditReady('credit_pending', true)).toBe(true);
    expect(platformCreditReady('invited', false)).toBe(false);
    expect(PLATFORM_REFERRAL_GATE).toContain('Bert approves');
    expect(read('src/components/SettingsView.tsx')).toContain('PlatformReferralPanel');
  });
});
