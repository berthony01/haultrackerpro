/**
 * Locked Batch C (Bert approved Dec 18, 2026). Pure rules for plan-gating
 * edges, B2 limit wiring, admin scopes and copy alignment.
 * Server enforcement: supabase/migrations/20261218050000_locked_batch_c.sql
 * plus contract edge functions resolving effective_recruiter_tier.
 * No paid AI. No Stripe prices. No legal publish. Domain held.
 */

// ---- Plan gating edges ----
export type EffectiveTier = 'free_standard' | 'starter' | 'growth' | 'fleet' | 'conflict';
export const TIER_ACTIVE_LIMITS: Record<EffectiveTier, number> = {
  free_standard: 1, starter: 5, growth: 15, fleet: 25, conflict: 0,
};
/** Agency-included Growth/Fleet unlocks contract tools, same as standalone. */
export function contractToolsAllowed(tier: string | null | undefined): boolean {
  return tier === 'growth' || tier === 'fleet';
}
/** Referral tracking: none free, basic view Starter, full manage Growth+. */
export function referralTrackingLevel(tier: string | null | undefined): 'none' | 'basic' | 'full' {
  if (tier === 'growth' || tier === 'fleet') return 'full';
  if (tier === 'starter') return 'basic';
  return 'none';
}
export function referralActionAllowed(tier: string | null | undefined, action: 'view' | 'manage' | 'terms'): boolean {
  const level = referralTrackingLevel(tier);
  if (action === 'view') return level !== 'none';
  return level === 'full';
}
/** Applicant status history is a paid Starter+ read, gated server-side. */
export function statusHistoryAllowed(tier: string | null | undefined): boolean {
  return tier === 'starter' || tier === 'growth' || tier === 'fleet';
}
/** Driver referral submit is Pro; free keeps view-history only. */
export function driverReferralSubmitAllowed(isPro: boolean, isAdmin = false): boolean {
  return isPro || isAdmin;
}
/**
 * Downgrade pause: keep the oldest active listings (they carry applicants),
 * pause the most recently activated excess. Never deletes.
 */
export function listingsToPause<T extends { id: string; created_at: string }>(
  active: T[], tier: EffectiveTier,
): T[] {
  const limit = TIER_ACTIVE_LIMITS[tier];
  if (active.length <= limit) return [];
  const newestFirst = [...active].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return newestFirst.slice(0, active.length - limit);
}
/** Featured follows effective tier, including agency-included gain/loss. */
export function featuredForTier(tier: string | null | undefined): boolean {
  return tier === 'growth' || tier === 'fleet';
}

// ---- Copy alignment (honor what Pricing already promised) ----
/** Free basic CSV of your own data on every plan. PDF stays Pro. */
export function csvExportAllowed(canExport: boolean): boolean { return canExport; }
export function pdfExportAllowed(canExport: boolean, isPro: boolean): boolean { return canExport && isPro; }
export const TEAM_SEATS_COPY = {
  starter: 'Team seats: 2 total including owner',
  growth: 'Team seats: 5 total including owner',
  fleet: 'Team seats: 15 total including owner',
} as const;
export const PAST_DUE_COPY =
  'If a payment fails, paid features pause until it is fixed. Agency work already in progress keeps going during a short grace period, and new agency clients pause. Your records are never deleted for a failed payment.';

// ---- Admin scoped per-action enforcement ----
export type AdminScopeC = 'support' | 'moderator' | 'super';
const SCOPE_RANK: Record<AdminScopeC, number> = { support: 1, moderator: 2, super: 3 };
/** Minimum scope per admin-api action. Unknown actions fail closed to super. */
export const ADMIN_ACTION_MIN_SCOPE: Record<string, AdminScopeC> = {
  overview: 'support', 'parking-overview': 'support', 'list-parking-reports': 'support',
  'driver-activity-overview': 'support',
  'lead-magnet-overview': 'support', 'list-lead-magnet-signups': 'support',
  'list-users': 'support', 'search-users': 'support', 'list-admins': 'support',
  'billing-status': 'support', 'list-feedback': 'support', 'list-emails': 'support',
  'update-feedback': 'support', 'reply-feedback': 'moderator',
  'reveal-feedback-contact': 'super',
  activation: 'support', 'list-suppressed': 'support', 'reveal-pii': 'moderator',
  'remove-suppression': 'moderator', 'retry-email': 'moderator',
  'set-plan-override': 'super', 'add-admin': 'super', 'remove-admin': 'super',
  'send-lifecycle-test': 'super',
};
export function adminActionAllowed(scope: AdminScopeC, action: string): boolean {
  const min = ADMIN_ACTION_MIN_SCOPE[action] ?? 'super';
  return SCOPE_RANK[scope] >= SCOPE_RANK[min];
}
/** Legacy admin rows without a scope row: super_admin stays super, others support. */
export function effectiveAdminScope(scopeRow: string | null | undefined, legacyRole: string | null | undefined): AdminScopeC {
  if (scopeRow === 'support' || scopeRow === 'moderator' || scopeRow === 'super') return scopeRow;
  return legacyRole === 'super_admin' ? 'super' : 'support';
}
/** PII is masked by default. Reveal needs moderator+ and a written reason. */
export function maskEmail(email: string | null | undefined): string {
  if (!email || !email.includes('@')) return 'hidden';
  const [name, domain] = email.split('@');
  const head = name.slice(0, 1);
  return `${head}***@${domain}`;
}
export function piiRevealAllowed(scope: AdminScopeC, reason: string | null | undefined): boolean {
  return SCOPE_RANK[scope] >= SCOPE_RANK.moderator && !!reason && reason.trim().length >= 8;
}

// ---- Work queue live counts (real rows only, no invented receipts/docs) ----
export interface WorkQueueCounts {
  pendingPayEdits: number; missingReceipts: number;
  unmatchedSettlements: number; expiringDocs: number;
}
export function normalizeWorkQueueCounts(row: Record<string, unknown> | null | undefined): WorkQueueCounts {
  const n = (v: unknown) => {
    const x = Number(v ?? 0);
    return Number.isFinite(x) && x > 0 ? Math.floor(x) : 0;
  };
  return {
    pendingPayEdits: n(row?.pending_pay_edits),
    missingReceipts: n(row?.missing_receipts),
    unmatchedSettlements: n(row?.unmatched_settlements),
    expiringDocs: n(row?.expiring_docs),
  };
}
export const WORK_QUEUE_COUNT_BASIS =
  'Counts are live: pay edits waiting, recent expenses with no receipt note, settlements not finalized, and assistant access expiring within 14 days.';

// ---- Notification producer families wired in Batch C ----
export const NOTIFICATION_PRODUCERS_C = [
  'settlement_issued', 'conversation_message', 'company_connection_requested',
  'company_connection_decided', 'application_submitted', 'application_status_updated',
  'opportunity_paused_plan',
] as const;

// ---- Agency lifecycle actions ----
export type AgencyAction = 'archive' | 'transfer' | 'leave';
export function agencyActionAllowed(action: AgencyAction, isOwner: boolean, isMember: boolean): boolean {
  if (action === 'leave') return isMember && !isOwner;
  return isOwner;
}

// ---- Agency bookkeeping business (Bert lock Dec 18) ----
export const AGENCY_OUTSIDE_PAYMENT_COPY =
  'You pay the agency directly, outside HaulTrackerPro. HaulTrackerPro does not collect, hold or guarantee that payment. Agree the price, what is included and when it is due in writing before work starts.';
export function agencyAgreementTemplate(agencyName: string, packageName?: string, priceText?: string): string {
  return [
    `Service agreement template: ${agencyName || 'Agency'} and driver`,
    packageName ? `Package: ${packageName}${priceText ? ` (${priceText})` : ''}` : 'Package: as agreed in writing',
    '1. Services: only the bookkeeping tasks listed in the package. Anything else needs a written OK first.',
    '2. Driver approval: sending a request grants no account access. The driver approves a specific assistant and exact permissions, and can revoke access at any time.',
    '3. Payment: ' + AGENCY_OUTSIDE_PAYMENT_COPY,
    '4. Records: the driver owns their records and can export them free at any time. The agency never deletes driver records.',
    '5. Ending service: either side can end with written notice. Access is revoked when service ends. Work already paid for is finished or refunded as agreed in writing.',
    '6. No guarantees: bookkeeping help does not guarantee income, tax outcomes or load pay.',
    'Template only, not legal advice. Both sides should review before signing.',
  ].join('\n');
}
export function agencyCapacity(activeClients: number, limit: number) {
  const remaining = Math.max(0, limit - activeClients);
  return {
    activeClients, limit, remaining,
    acceptingNew: remaining > 0,
    label: remaining > 0
      ? `Accepting new drivers. ${remaining} of ${limit} client spots open.`
      : 'Full right now. Not accepting new drivers until a spot opens.',
  };
}
export interface AgencyOnboardingStep { key: string; label: string; done: boolean }
export function agencyOnboardingChecklist(s: {
  hasSlug: boolean; hasPackage: boolean; hasMember: boolean;
  hasRequest: boolean; hasApprovedDriver: boolean; hasReview: boolean;
}): AgencyOnboardingStep[] {
  return [
    { key: 'profile', label: 'Public profile and request link ready', done: s.hasSlug },
    { key: 'package', label: 'At least one service package with clear pricing', done: s.hasPackage },
    { key: 'team', label: 'Team member added or owner confirmed', done: s.hasMember },
    { key: 'request', label: 'First driver request received', done: s.hasRequest },
    { key: 'approval', label: 'First driver approved access', done: s.hasApprovedDriver },
    { key: 'review', label: 'First real client review received', done: s.hasReview },
  ];
}
/** Reviews are real-client only. No seed, no agency-written reviews. */
export const AGENCY_REVIEW_RULE =
  'Only a driver who was an approved client of this agency can review it. Reviews are never seeded or written by the agency.';

// ---- Dispatcher lock (Bert Dec 18): invite-only, seat included ----
export const DISPATCHER_LOCK_COPY =
  'Dispatchers join by invitation from a carrier or agency workspace only. A dispatcher is never charged personally. Their seat is included in the workspace plan, and every driver still approves their own company connection before dispatch can assign loads.';
export function dispatcherAccessAllowed(s: {
  invitedToWorkspace: boolean; hasDispatchPermission: boolean; driverApprovedConnection: boolean;
}): boolean {
  return s.invitedToWorkspace && s.hasDispatchPermission && s.driverApprovedConnection;
}

// ---- Trust locks (Bert Dec 18): export, referral, status, onboarding, weekly ----
export const EXPORT_TRUST_COPY =
  'Your data is yours. Export all of it free on every plan, any time, with no card and no lock-in. Keep the file as your backup. Deleting your account deletes your data.';
export const REFERRAL_STAGES = [
  { key: 'submitted', label: 'Submitted' },
  { key: 'contacted', label: 'Carrier contacted them' },
  { key: 'applied', label: 'Applied' },
  { key: 'hired', label: 'Hired' },
  { key: 'eligible_for_bonus', label: 'Bonus eligible' },
  { key: 'paid_externally', label: 'Bonus paid by carrier' },
] as const;
export const REFERRAL_PRIVACY_COPY =
  'Only share a driver contact you have permission to share. The carrier sees the referral you submit. Bonuses, if offered, are paid by the carrier outside HaulTrackerPro. HaulTrackerPro tracks stages and never guarantees a bonus.';
export function referralStageIndex(status: string): number {
  const i = REFERRAL_STAGES.findIndex((s) => s.key === status);
  return i < 0 ? 0 : i;
}
export interface WeeklyMoneyInput { gross: number; expenses: number; miles: number; loadsCompleted: number; payPending: number }
export function weeklyMoneySummary(i: WeeklyMoneyInput) {
  const net = i.gross - i.expenses;
  return {
    gross: i.gross, expenses: i.expenses, net, miles: i.miles,
    loadsCompleted: i.loadsCompleted, payPending: i.payPending,
    netPerMile: i.miles > 0 ? net / i.miles : 0,
    line: `This week: $${i.gross.toFixed(2)} gross, $${i.expenses.toFixed(2)} expenses, $${net.toFixed(2)} net across ${i.loadsCompleted} completed load(s). $${i.payPending.toFixed(2)} still pending.`,
  };
}
export function driverOnboardingChecklist(s: {
  hasLoad: boolean; hasExpense: boolean; hasPaySettings: boolean;
  hasConnection: boolean; hasExported: boolean;
}) {
  return [
    { key: 'pay', label: 'Set how you get paid', done: s.hasPaySettings },
    { key: 'load', label: 'Add your first load', done: s.hasLoad },
    { key: 'expense', label: 'Add your first expense', done: s.hasExpense },
    { key: 'connect', label: 'Approve a company connection, only if you dispatch with one', done: s.hasConnection },
    { key: 'backup', label: 'Export a backup of your data', done: s.hasExported },
  ];
}
export const STATUS_COMPONENTS = [
  { key: 'app', label: 'Driver, recruiter and agency app' },
  { key: 'database', label: 'Records and sign-in' },
  { key: 'telegram', label: 'Telegram bot and Mini App' },
  { key: 'email', label: 'Email delivery' },
  { key: 'billing', label: 'Billing checkout' },
] as const;
export const PARKING_PRIVATE_COPY =
  'Private parking spots only. Save spots you trust and only you see them. HaulTrackerPro does not promise live public parking availability.';
export const AI_DETERMINISTIC_COPY =
  'Smart tools use fixed rules first and show their work. You review every field before it saves. AI help is off unless a plan says it is on.';
export const REFERRAL_STAGE_RANK: Record<string, number> = {
  referral_sent: 0, recruiter_contacted: 2, application_started: 3,
  interview_scheduled: 4, offer_sent: 5, contract_sent: 6, hired: 7,
  waiting_period_started: 8, waiting_period_completed: 9,
  eligible_for_bonus: 10, marked_paid_externally: 11,
};
export function referralTransitionAllowed(from: string, to: string): boolean {
  if (to === 'closed_not_hired') return (REFERRAL_STAGE_RANK[from] ?? 0) < 7;
  if (to === 'marked_paid_externally') return from === 'eligible_for_bonus';
  return (REFERRAL_STAGE_RANK[to] ?? -1) >= (REFERRAL_STAGE_RANK[from] ?? 0);
}
export function bonusDueDate(hiredAt: string, waitingDays: number): string {
  return new Date(new Date(hiredAt).getTime() + waitingDays * 86400000).toISOString();
}

// ---- Platform referral (Bert lock): prepare only, Stripe gate ----
export const PLATFORM_REFERRAL_COPY =
  'Invite a driver, recruiter or agency. If they become a paying customer, you earn credit toward your next bill. Credit is applied only after they pay. This is separate from hiring referrals, where carriers pay bonuses outside HaulTrackerPro.';
export const PLATFORM_REFERRAL_GATE =
  'Prepare only: tracking is live, but no Stripe credit is issued until Bert approves the exact credit amount and issuing step.';
export type PlatformReferralStatus = 'invited' | 'signed_up' | 'paid' | 'credit_pending' | 'credit_applied' | 'declined';
export function platformCreditReady(status: string, referredPaid: boolean): boolean {
  return referredPaid && status === 'credit_pending';
}
