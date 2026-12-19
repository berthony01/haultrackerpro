import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  ASSISTANT_BOT_DEFAULT, ASSISTANT_PRESETS, PLAN_ONE_SENTENCE, SETTINGS_SECTIONS,
  SUPPORT_DOOR, activityDigestText, adminCan, agencyLifecycleText, annualPrepare,
  assistantAccessExpired, buildWorkQueue, contactVisible, explainableMatch,
  honestAiCopy, needsDriverApproval, notificationCategory, parkingAggregate,
  presetPermissions, realRpm, truthCard, EASE_RULES,
} from '@/lib/lockedBatchB2';
import { routeForNotification } from '@/lib/notificationRoutes';

describe('assistant presets', () => {
  it('paperwork cannot manage loads or settlements', () => {
    const p = presetPermissions('paperwork');
    expect(p.view_loads).toBe(true); expect(p.manage_loads).toBeUndefined();
    expect(p.settlements_manage).toBeUndefined();
  });
  it('full office still has no finalize or billing', () => {
    const p = presetPermissions('full_office');
    expect(p.settlements_finalize).toBeUndefined();
    expect(Object.keys(ASSISTANT_PRESETS)).toEqual(['paperwork', 'bookkeeper', 'full_office']);
  });
  it('no bot default, expiry, pay approval, digest', () => {
    expect(ASSISTANT_BOT_DEFAULT).toBe(false);
    expect(assistantAccessExpired('2020-01-01T00:00:00Z')).toBe(true);
    expect(assistantAccessExpired(null)).toBe(false);
    expect(needsDriverApproval('actual_pay', true)).toBe(true);
    expect(needsDriverApproval('actual_pay', false)).toBe(false);
    expect(needsDriverApproval('notes', true)).toBe(false);
    expect(activityDigestText([{ action: 'expense_created', count: 3 }])).toContain('3 expense created');
    expect(activityDigestText([])).toContain('No assistant activity');
  });
  it('work queue teaches empty state', () => {
    expect(buildWorkQueue({ missingReceipts: 0, unmatchedSettlements: 0, expiringDocs: 0, pendingPayEdits: 0 }).items).toEqual([]);
    expect(buildWorkQueue({ missingReceipts: 2, unmatchedSettlements: 1, expiringDocs: 0, pendingPayEdits: 1 }).total).toBe(4);
  });
});

describe('plans and driver pages', () => {
  it('one sentence per plan, export free, annual prepare only', () => {
    for (const s of Object.values(PLAN_ONE_SENTENCE)) expect(s.split('. ').length).toBeLessThanOrEqual(2);
    expect(PLAN_ONE_SENTENCE.driver_free).toContain('export your own data');
    const a = annualPrepare(20);
    expect(a.stripePriceCreated).toBe(false); expect(a.annualEstimate).toBe(200);
  });
  it('settings sections locked order', () => {
    expect(SETTINGS_SECTIONS.map((s) => s.label)).toEqual(['Profile', 'Pay defaults', 'Reports & taxes', 'Help, privacy & legal', 'Telegram & assistants', 'Notifications', 'Plan & billing', 'Your data']);
    expect(SETTINGS_SECTIONS.map((s) => s.hash)).toEqual(['settings-profile', 'settings-pay', 'settings-taxes', 'settings-privacy', 'settings-connections', 'settings-notifications', 'settings-billing', 'settings-data']);
  });
});

describe('opportunity truth and match', () => {
  it('truth card never invents pay', () => {
    expect(truthCard({}).payText).toContain('not stated');
    expect(truthCard({ payText: '$0.65 cpm' }).payText).toBe('$0.65 cpm');
  });
  it('match is explainable', () => {
    const m = explainableMatch({ payMeetsTarget: true, homeTimeFits: true, equipmentFits: false, verifiedCarrier: true, respondsFast: false });
    expect(m.score).toBe(70); expect(m.reasons.length).toBe(3); expect(m.misses.length).toBe(2);
  });
  it('contact private until consent apply', () => {
    expect(contactVisible(false)).toBe(false); expect(contactVisible(true)).toBe(true);
  });
});

describe('remaining areas', () => {
  it('honest AI copy and one support door', () => {
    expect(honestAiCopy('AI fills in the rest')).not.toContain('AI fills');
    expect(SUPPORT_DOOR.email).toBe('support@haultrackerpro.com');
  });
  it('notification router and category map', () => {
    expect(routeForNotification({ type: 'load_status', payload: {} })).toBe('/dashboard?page=loads');
    expect(routeForNotification({ type: 'assistant_pay_edit_requested', payload: {} })).toBe('/driver/assistant-control');
    expect(notificationCategory('settlement_issued')).toBe('money');
    expect(notificationCategory('totally_unknown_family')).toBe('other');
  });
  it('parking aggregate leaks nothing private', () => {
    const agg = parkingAggregate([{ parking_id: 'a', status: 'full' }, { parking_id: 'a', status: 'limited' }]);
    expect(agg[0]).toEqual({ parkingId: 'a', status: 'limited', reports: 2, confidence: 'medium' });
    expect(JSON.stringify(agg)).not.toMatch(/notes|user|created_at/);
  });
  it('admin scopes and agency lifecycle', () => {
    expect(adminCan('support', 'manage_admins')).toBe(false);
    expect(adminCan('super', 'manage_admins')).toBe(true);
    expect(agencyLifecycleText('past_due_grace')).toContain('grace');
  });
  it('calculator deadhead real RPM', () => {
    const r = realRpm(2000, 1000, 250);
    expect(r.allMiles).toBe(1250); expect(r.allMilesRpm).toBeCloseTo(1.6);
    expect(r.warning).toContain('Deadhead');
  });
  it('ease rules', () => {
    expect(EASE_RULES.minTapTargetPx).toBeGreaterThanOrEqual(44);
    expect(EASE_RULES.onePrimaryActionPerScreen).toBe(true);
  });
  it('migration contract', () => {
    const sql = readFileSync('supabase/migrations/20261218040000_locked_batch_b2.sql', 'utf8');
    for (const needle of ['set_assistant_preset_expiry', 'bot_access boolean NOT NULL DEFAULT false',
      'assistant_pay_edit_requests', 'assistant_activity_digest', 'notification_dedupe',
      'parking_aggregate_signal', 'admin_scopes', 'lifecycle_status', 'opportunity_alert_prefs',
      'expires_at > now()']) expect(sql).toContain(needle);
    expect(sql).not.toMatch(/stripe.*price.*create/i);
  });
});
