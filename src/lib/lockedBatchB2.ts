/**
 * Locked Batch B2 (Bert approved Dec 18, 2026). Pure rules shared by web,
 * Mini App copy and tests. Server enforcement lives in
 * supabase/migrations/20261218040000_locked_batch_b2.sql.
 * No paid AI. No Stripe price creation. Plain words, one action per screen.
 */
import type { AssistantPermissions } from '@/lib/assistantPermissions';

// ---------- Assistant / bookkeeper presets ----------
export type AssistantPreset = 'paperwork' | 'bookkeeper' | 'full_office';
export const ASSISTANT_PRESETS: Record<AssistantPreset, { label: string; plain: string; permissions: AssistantPermissions }> = {
  paperwork: {
    label: 'Paperwork',
    plain: 'Sees loads and reports. Adds expenses and fuel. Cannot change pay.',
    permissions: { view_loads: true, manage_expenses: true, manage_fuel: true, view_reports: true },
  },
  bookkeeper: {
    label: 'Bookkeeper',
    plain: 'Paperwork plus settlements view and report export. Pay edits need your OK.',
    permissions: { view_loads: true, manage_expenses: true, manage_fuel: true, view_reports: true, export_reports: true, settlements_view: true, view_dashboard: true },
  },
  full_office: {
    label: 'Full Office',
    plain: 'Runs the office day to day. Billing, delete and pay edits still need you.',
    permissions: { view_loads: true, manage_loads: true, manage_expenses: true, manage_fuel: true, view_reports: true, export_reports: true, view_dashboard: true, manage_settings_limited: true, settlements_view: true, settlements_manage: true },
  },
};
/** Bot access is never on by default for an assistant. Driver must grant it. */
export const ASSISTANT_BOT_DEFAULT = false;
export function presetPermissions(p: AssistantPreset): AssistantPermissions {
  return { ...ASSISTANT_PRESETS[p].permissions };
}
export function assistantAccessExpired(expiresAt: string | null | undefined, now = new Date()): boolean {
  if (!expiresAt) return false;
  const t = Date.parse(expiresAt);
  return Number.isFinite(t) && t <= now.getTime();
}
export function expiryFromDays(days: number | null, now = new Date()): string | null {
  if (!days || days <= 0) return null;
  return new Date(now.getTime() + days * 86400000).toISOString();
}
/** Pay-affecting edits by an assistant always wait for driver approval. */
export const PAY_AFFECTING_FIELDS = ['estimated_pay', 'actual_pay', 'rate_per_mile', 'pay_percentage', 'settlement_amount', 'accessorial_amount'] as const;
export function needsDriverApproval(field: string, actorIsAssistant: boolean): boolean {
  return actorIsAssistant && (PAY_AFFECTING_FIELDS as readonly string[]).includes(field);
}
export interface DigestRow { action: string; count: number }
export function activityDigestText(rows: DigestRow[], days = 7): string {
  const total = rows.reduce((s, r) => s + r.count, 0);
  if (!total) return `No assistant activity in the last ${days} days.`;
  const parts = rows.filter((r) => r.count > 0).map((r) => `${r.count} ${r.action.replace(/_/g, ' ')}`);
  return `Last ${days} days: ${parts.join(', ')}.`;
}
// ---------- Assistant work queue ----------
export interface WorkQueueInput { missingReceipts: number; unmatchedSettlements: number; expiringDocs: number; pendingPayEdits: number }
export function buildWorkQueue(i: WorkQueueInput) {
  const items = [
    { key: 'pay_edits', label: 'Pay changes waiting for the driver to approve', count: i.pendingPayEdits, action: 'Review' },
    { key: 'receipts', label: 'Expenses with no receipt note', count: i.missingReceipts, action: 'Add receipts' },
    { key: 'settlements', label: 'Settlements not finished yet', count: i.unmatchedSettlements, action: 'Match' },
    { key: 'docs', label: 'Driver access ending within 14 days', count: i.expiringDocs, action: 'Check access' },
  ].filter((x) => x.count > 0);
  return { items, total: items.reduce((s, x) => s + x.count, 0), emptyText: 'All caught up. Nothing needs you right now.' };
}

// ---------- Plans: keep prices, one sentence each ----------
export const PLAN_ONE_SENTENCE: Record<string, string> = {
  driver_free: 'Free: log every load and expense and export your own data, no card.',
  driver_pro: 'Pro: protect your money with settlement checks, true rate per mile and tax set-aside.',
  recruiter_free: 'Recruiter Free: one active job post to prove it works.',
  recruiter_paid: 'Recruiter paid: more active posts, team seats, and Dispatch driver connections on standalone Starter, Growth, or Fleet.',
  agency: 'Agency: run paperwork for your driver clients, priced by clients. Agency-included recruiting does not by itself create Dispatch driver connections.',
};
export const PLAN_STORY = [
  'Your data is yours. Export it free on every plan.',
  'Dispatch driver connections require an active or trialing standalone paid Recruiter plan, Starter, Growth, or Fleet, when the request is sent and when the driver accepts. There is no free one-driver Dispatch proof.', // trial-allowlist: subscription status name, not trial copy
  'Annual billing is being prepared. No annual price is charged today.',
] as const;
/** Annual prepare only. Never creates a Stripe price. */
export function annualPrepare(monthly: number) {
  return { monthly, annualEstimate: Math.round(monthly * 10 * 100) / 100, note: 'Two months free target. Prepare only, not for sale yet.', stripePriceCreated: false as const };
}

// ---------- Driver settings sections ----------
// Chip labels match the grouped Settings headings exactly (PR #180 groups).
// Hashes keep the long-standing deep-link ids; Reports & taxes was missing.
export const SETTINGS_SECTIONS = [
  { label: 'Profile', hash: 'settings-profile' },
  { label: 'Pay defaults', hash: 'settings-pay' },
  { label: 'Reports & taxes', hash: 'settings-taxes' },
  { label: 'Help, privacy & legal', hash: 'settings-privacy' },
  { label: 'Telegram & assistants', hash: 'settings-connections' },
  { label: 'Notifications', hash: 'settings-notifications' },
  { label: 'Plan & billing', hash: 'settings-billing' },
  { label: 'Your data', hash: 'settings-data' },
] as const;
export const DRIVER_MONEY_FIRST = ['Week net', 'Pay still pending', 'Short pay flags', 'Add load', 'Add expense'] as const;

// ---------- Opportunity: one post, all doors, truth card ----------
export const OPPORTUNITY_DOORS = ['Find Work on web', 'Mini App Jobs', 'Telegram channel (optional)', 'Public job page'] as const;
export interface OpportunityTruth { payText: string; homeTime: string; equipment: string; verified: string; responseText: string; expiresText: string }
export function truthCard(o: Partial<Record<keyof OpportunityTruth, string | null>>): OpportunityTruth {
  const v = (x: string | null | undefined, fallback: string) => (x && x.trim() ? x.trim() : fallback);
  return {
    payText: v(o.payText, 'Pay not stated. Ask before you apply.'),
    homeTime: v(o.homeTime, 'Home time not stated.'),
    equipment: v(o.equipment, 'Equipment not stated.'),
    verified: v(o.verified, 'DOT/MC not provided.'),
    responseText: v(o.responseText, 'No response record yet.'),
    expiresText: v(o.expiresText, 'No expiry recorded.'),
  };
}
export interface MatchInput { payMeetsTarget: boolean; homeTimeFits: boolean; equipmentFits: boolean; verifiedCarrier: boolean; respondsFast: boolean }
export function explainableMatch(i: MatchInput) {
  const reasons: string[] = []; const misses: string[] = []; let score = 0;
  const add = (ok: boolean, pts: number, yes: string, no: string) => { if (ok) { score += pts; reasons.push(yes); } else misses.push(no); };
  add(i.payMeetsTarget, 35, 'Pay meets your target', 'Pay is under your target or not stated');
  add(i.homeTimeFits, 25, 'Home time fits', 'Home time may not fit');
  add(i.equipmentFits, 20, 'Equipment fits', 'Equipment may not fit');
  add(i.verifiedCarrier, 10, 'Carrier DOT/MC verified', 'Carrier not verified yet');
  add(i.respondsFast, 10, 'Usually answers fast', 'No fast-response record');
  return { score, reasons, misses, label: score >= 75 ? 'Strong match' : score >= 50 ? 'Good match' : 'Check the details' };
}
/** Contact info stays private until the driver releases it by applying with consent. */
export function contactVisible(appliedWithConsent: boolean): boolean { return appliedWithConsent === true; }
export const APPLY_CONSENT_TEXT = 'Apply shares your profile with this carrier only. Your phone and email stay private until you release them.';

// ---------- Honest AI labels + one support door ----------
export const AI_HONEST_LABEL = 'Smart tools read your documents on our rules first. AI help is off unless a plan says it is on, and you review every field before it saves.';
export const SUPPORT_DOOR = { email: 'support@haultrackerpro.com', label: 'One place for help', href: '/contact' } as const;
export function honestAiCopy(text: string): string {
  return text
    .replace(/AI fills in the rest/gi, 'smart tools fill in the rest for your review')
    .replace(/AI auto-fill/gi, 'smart auto-fill you review')
    .replace(/let AI parse/gi, 'smart tools read')
    .replace(/AI extracts/gi, 'smart tools extract');
}

// ---------- Notifications: category map (unknown never becomes application) ----------
export type NotificationCategory = 'loads' | 'money' | 'jobs' | 'messages' | 'account' | 'other';
export function notificationCategory(type: string): NotificationCategory {
  if (/^(load_|dispatch|assignment)/.test(type)) return 'loads';
  if (/^(settlement|referral_paid|payment)/.test(type)) return 'money';
  if (/^(application|opportunity|job_|contact_request|recruiter_profile)/.test(type)) return 'jobs';
  if (/^(conversation|message|new_message)/.test(type)) return 'messages';
  if (/^(assistant_|agency_|company_|contract_|referral_)/.test(type)) return 'account';
  return 'other';
}

// ---------- Parking: aggregate only, private stays private ----------
export interface ParkingAggregate { parkingId: string; status: string; reports: number; confidence: 'high' | 'medium' | 'low' }
export function parkingAggregate(rows: { parking_id: string; status: string }[]): ParkingAggregate[] {
  const by = new Map<string, { status: string; reports: number }>();
  for (const r of rows) { const cur = by.get(r.parking_id) ?? { status: r.status, reports: 0 }; cur.reports += 1; cur.status = r.status; by.set(r.parking_id, cur); }
  // No notes, no user, no exact time ever leave this function.
  return [...by.entries()].map(([parkingId, v]) => ({ parkingId, status: v.status, reports: v.reports, confidence: v.reports >= 3 ? 'high' : v.reports === 2 ? 'medium' : 'low' }));
}

// ---------- Admin scoped roles + agency lifecycle ----------
export type AdminScope = 'support' | 'moderator' | 'super';
export const ADMIN_SCOPE_CAPS: Record<AdminScope, string[]> = {
  support: ['view_users', 'view_agencies', 'view_assistants', 'view_dispatch', 'view_telegram', 'view_ai_usage'],
  moderator: ['view_users', 'view_agencies', 'moderate_opportunities', 'moderate_parking', 'set_dot_mc_verification'],
  super: ['view_users', 'view_agencies', 'view_assistants', 'view_dispatch', 'view_telegram', 'view_ai_usage', 'moderate_opportunities', 'moderate_parking', 'set_dot_mc_verification', 'manage_admins', 'billing_override_with_reason_expiry'],
};
export function adminCan(scope: AdminScope, cap: string): boolean { return ADMIN_SCOPE_CAPS[scope].includes(cap); }
export type AgencyLifecycle = 'active' | 'past_due_grace' | 'archived' | 'transferred' | 'left';
export function agencyLifecycleText(s: AgencyLifecycle): string {
  return { active: 'Active', past_due_grace: 'Payment past due. Work continues during grace, new clients pause.', archived: 'Archived. Records kept, no new work.', transferred: 'Ownership transferred.', left: 'You left this agency.' }[s];
}

// ---------- Calculator: deadhead + real RPM ----------
export function realRpm(pay: number, loadedMiles: number, deadheadMiles: number) {
  const allMiles = Math.max(0, loadedMiles) + Math.max(0, deadheadMiles);
  const loadedRpm = loadedMiles > 0 ? pay / loadedMiles : 0;
  const allMilesRpm = allMiles > 0 ? pay / allMiles : 0;
  return { allMiles, loadedRpm, allMilesRpm, deadheadShare: allMiles > 0 ? Math.max(0, deadheadMiles) / allMiles : 0,
    warning: deadheadMiles > 0 && allMilesRpm < loadedRpm ? 'Deadhead lowers your real rate per mile. Judge the load on all miles.' : null };
}

// ---------- Super-easy theme rules ----------
export const EASE_RULES = {
  minTapTargetPx: 48,
  onePrimaryActionPerScreen: true,
  plainWords: true,
  guidedFirst: ['first load', 'first job post', 'first hire'],
  emptyStateTeaches: true,
  undoWindowMinutes: 10,
  contextualHelp: true,
  sameWordsEverywhere: ['Load', 'Pay', 'Miles', 'Home time', 'Apply', 'Save', 'Undo'],
} as const;
export const HELP_TOPICS = [
  { q: 'How do I add a load?', a: 'Tap Add load. Enter pay and miles. Save. That is it.' },
  { q: 'What is real rate per mile?', a: 'Pay divided by all miles, loaded plus deadhead. That is the honest number.' },
  { q: 'Who sees my money?', a: 'Only you, and people you grant. Groups see assignment and status, never your net.' },
  { q: 'How do I get help?', a: `Use the one help door: ${SUPPORT_DOOR.email} or the Contact page.` },
] as const;
