// Admin alignment helpers.
//
// Single source for the canonical vocabularies the admin panels display.
// Application statuses come from the hiring pipeline
// (src/lib/opportunities/applicationStatus.ts). Contact request statuses
// come from the recruiter_contact_requests check constraint
// (pending, approved, declined, expired). Nothing here invents buckets:
// unknown values are counted and labelled as unknown, never folded into
// a neighbouring status such as rejected.

import { STATUS_LABEL, isTerminal } from '@/lib/opportunities/applicationStatus';

export const CANONICAL_APPLICATION_STATUSES = [
  'new',
  'viewed',
  'contact_requested',
  'call_scheduled',
  'waiting_documents',
  'interviewing',
  'offer_sent',
  'onboarding',
  'hired',
  'rejected',
  'withdrawn',
] as const;

export type CanonicalApplicationStatus =
  (typeof CANONICAL_APPLICATION_STATUSES)[number];

/** Legacy rows may carry `contacted`; it is the old name for contact_requested. */
export function normalizeApplicationStatus(status: string | null | undefined): string {
  const s = (status ?? '').trim().toLowerCase();
  return s === 'contacted' ? 'contact_requested' : s;
}

export function isCanonicalApplicationStatus(status: string | null | undefined): boolean {
  return (CANONICAL_APPLICATION_STATUSES as readonly string[]).includes(
    normalizeApplicationStatus(status),
  );
}

export function applicationStatusLabel(status: string | null | undefined): string {
  const s = normalizeApplicationStatus(status);
  if (!s) return 'Unknown status';
  return STATUS_LABEL[s] ?? `Unknown: ${s}`;
}

export const APPLICATION_STATUS_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  ...CANONICAL_APPLICATION_STATUSES.map((s) => ({
    value: s,
    label: STATUS_LABEL[s] ?? s,
  })),
  { value: 'unknown', label: 'Unknown status' },
];

export function matchesApplicationStatusFilter(
  status: string | null | undefined,
  filter: string,
): boolean {
  if (filter === 'all') return true;
  const s = normalizeApplicationStatus(status);
  if (filter === 'unknown') return !isCanonicalApplicationStatus(s);
  return s === filter;
}

export interface ApplicationStatusSummary {
  total: number;
  byStatus: Record<string, number>;
  unknown: number;
  open: number;
  hired: number;
  rejected: number;
  withdrawn: number;
  last7d: number;
  byType: Record<string, number>;
}

export function summarizeApplications(
  rows: { status: string; application_type?: string | null; created_at: string }[],
  now: number = Date.now(),
): ApplicationStatusSummary {
  const byStatus: Record<string, number> = {};
  for (const s of CANONICAL_APPLICATION_STATUSES) byStatus[s] = 0;
  const byType: Record<string, number> = { apply: 0, request_info: 0, unknown: 0 };
  let unknown = 0;
  let last7d = 0;
  for (const r of rows) {
    const s = normalizeApplicationStatus(r.status);
    if (isCanonicalApplicationStatus(s)) byStatus[s] += 1;
    else unknown += 1;
    const t = normalizeApplicationType(r.application_type);
    byType[t] = (byType[t] ?? 0) + 1;
    const created = new Date(r.created_at).getTime();
    if (Number.isFinite(created) && now - created <= 7 * 86400000 && created <= now) {
      last7d += 1;
    }
  }
  const open = CANONICAL_APPLICATION_STATUSES.filter((s) => !isTerminal(s)).reduce(
    (n, s) => n + byStatus[s],
    0,
  );
  return {
    total: rows.length,
    byStatus,
    unknown,
    open,
    hired: byStatus.hired,
    rejected: byStatus.rejected,
    withdrawn: byStatus.withdrawn,
    last7d,
    byType,
  };
}

// Application types: formal apply vs request info. No other type is canonical.
export const CANONICAL_APPLICATION_TYPES = ['apply', 'request_info'] as const;

export function normalizeApplicationType(type: string | null | undefined): string {
  const t = (type ?? '').trim().toLowerCase();
  if (t === 'apply' || t === 'request_info') return t;
  return 'unknown';
}

export function applicationTypeLabel(type: string | null | undefined): string {
  const t = (type ?? '').trim().toLowerCase();
  if (t === 'apply') return 'Apply';
  if (t === 'request_info') return 'Request info';
  return t ? `Unknown type: ${t}` : 'Unknown type';
}

export const APPLICATION_TYPE_FILTERS = [
  { value: 'all', label: 'All types' },
  { value: 'apply', label: 'Apply' },
  { value: 'request_info', label: 'Request info' },
  { value: 'unknown', label: 'Unknown type' },
];

export function matchesApplicationTypeFilter(
  type: string | null | undefined,
  filter: string,
): boolean {
  if (filter === 'all') return true;
  return normalizeApplicationType(type) === filter;
}

// Contact requests: canonical check constraint values only.
export const CANONICAL_CONTACT_STATUSES = [
  'pending',
  'approved',
  'declined',
  'expired',
] as const;

export const CONTACT_STATUS_LABEL: Record<string, string> = {
  pending: 'Pending',
  approved: 'Approved',
  declined: 'Declined',
  expired: 'Expired',
};

export function normalizeContactStatus(status: string | null | undefined): string {
  return (status ?? '').trim().toLowerCase();
}

export function isCanonicalContactStatus(status: string | null | undefined): boolean {
  return (CANONICAL_CONTACT_STATUSES as readonly string[]).includes(
    normalizeContactStatus(status),
  );
}

export function contactStatusLabel(status: string | null | undefined): string {
  const s = normalizeContactStatus(status);
  if (!s) return 'Unknown status';
  return CONTACT_STATUS_LABEL[s] ?? `Unknown: ${s}`;
}

export const CONTACT_STATUS_FILTERS: { value: string; label: string }[] = [
  { value: 'all', label: 'All statuses' },
  ...CANONICAL_CONTACT_STATUSES.map((s) => ({
    value: s,
    label: CONTACT_STATUS_LABEL[s],
  })),
  { value: 'unknown', label: 'Unknown status' },
];

export function matchesContactStatusFilter(
  status: string | null | undefined,
  filter: string,
): boolean {
  if (filter === 'all') return true;
  const s = normalizeContactStatus(status);
  if (filter === 'unknown') return !isCanonicalContactStatus(s);
  return s === filter;
}

export interface ContactStatusSummary {
  total: number;
  byStatus: Record<string, number>;
  unknown: number;
  responded: number;
  last7d: number;
}

export function summarizeContactRequests(
  rows: { status: string; created_at: string; responded_at?: string | null }[],
  now: number = Date.now(),
): ContactStatusSummary {
  const byStatus: Record<string, number> = {};
  for (const s of CANONICAL_CONTACT_STATUSES) byStatus[s] = 0;
  let unknown = 0;
  let responded = 0;
  let last7d = 0;
  for (const r of rows) {
    const s = normalizeContactStatus(r.status);
    if (isCanonicalContactStatus(s)) byStatus[s] += 1;
    else unknown += 1;
    if (r.responded_at) responded += 1;
    const created = new Date(r.created_at).getTime();
    if (Number.isFinite(created) && now - created <= 7 * 86400000 && created <= now) {
      last7d += 1;
    }
  }
  return { total: rows.length, byStatus, unknown, responded, last7d };
}

// Per-opportunity applicant aggregates from application rows.
export interface ApplicantAggregate {
  opportunityId: string;
  total: number;
  apply: number;
  requestInfo: number;
  unknownType: number;
  newCount: number;
  open: number;
  hired: number;
  rejected: number;
  withdrawn: number;
  unknownStatus: number;
  latestAt: string | null;
}

export function emptyApplicantAggregate(opportunityId: string): ApplicantAggregate {
  return {
    opportunityId,
    total: 0,
    apply: 0,
    requestInfo: 0,
    unknownType: 0,
    newCount: 0,
    open: 0,
    hired: 0,
    rejected: 0,
    withdrawn: 0,
    unknownStatus: 0,
    latestAt: null,
  };
}

export function aggregateApplicantsByOpportunity(
  rows: {
    opportunity_id: string;
    status: string;
    application_type?: string | null;
    created_at: string;
  }[],
): Map<string, ApplicantAggregate> {
  const out = new Map<string, ApplicantAggregate>();
  for (const r of rows) {
    if (!r.opportunity_id) continue;
    let agg = out.get(r.opportunity_id);
    if (!agg) {
      agg = emptyApplicantAggregate(r.opportunity_id);
      out.set(r.opportunity_id, agg);
    }
    agg.total += 1;
    const t = normalizeApplicationType(r.application_type);
    if (t === 'apply') agg.apply += 1;
    else if (t === 'request_info') agg.requestInfo += 1;
    else agg.unknownType += 1;
    const s = normalizeApplicationStatus(r.status);
    if (!isCanonicalApplicationStatus(s)) agg.unknownStatus += 1;
    else if (s === 'new') agg.newCount += 1;
    if (s === 'hired') agg.hired += 1;
    else if (s === 'rejected') agg.rejected += 1;
    else if (s === 'withdrawn') agg.withdrawn += 1;
    else if (isCanonicalApplicationStatus(s)) agg.open += 1;
    if (!agg.latestAt || r.created_at > agg.latestAt) agg.latestAt = r.created_at;
  }
  return out;
}

// Integrity flags. These surface mismatches; they never change data.
export interface IntegrityIssue {
  code: string;
  label: string;
}

const OPPORTUNITY_STATUSES = ['draft', 'active', 'paused', 'closed', 'removed'];
const REVIEW_STATUSES = ['pending', 'approved', 'rejected', 'flagged'];

export function opportunityIntegrityIssues(o: {
  status: string | null | undefined;
  admin_review_status: string | null | undefined;
  published_at?: string | null;
  expires_at?: string | null;
  recruiter_id?: string | null;
  recruiter?: unknown;
  recruiterMissing?: boolean;
}): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const status = (o.status ?? '').trim().toLowerCase();
  const review = (o.admin_review_status ?? '').trim().toLowerCase();
  if (!OPPORTUNITY_STATUSES.includes(status)) {
    issues.push({ code: 'unknown_status', label: `Unknown opportunity status: ${status || 'empty'}` });
  }
  if (!REVIEW_STATUSES.includes(review)) {
    issues.push({ code: 'unknown_review', label: `Unknown review status: ${review || 'empty'}` });
  }
  if (status === 'active' && review !== 'approved') {
    issues.push({
      code: 'active_not_approved',
      label: 'Active but not approved, so not driver visible',
    });
  }
  if (status === 'active' && review === 'approved' && !o.published_at) {
    issues.push({
      code: 'approved_not_published',
      label: 'Active and approved but published_at is empty',
    });
  }
  if (o.published_at && review !== 'approved') {
    issues.push({
      code: 'published_not_approved',
      label: 'published_at is set but review is not approved',
    });
  }
  if (status === 'removed' && review === 'approved') {
    issues.push({ code: 'removed_still_approved', label: 'Removed but review is still approved' });
  }
  if (review === 'rejected' && status === 'active') {
    issues.push({ code: 'rejected_but_active', label: 'Rejected review but status is active' });
  }
  if (
    o.expires_at &&
    status === 'active' &&
    review === 'approved' &&
    new Date(o.expires_at).getTime() <= Date.now()
  ) {
    issues.push({ code: 'expired_but_live', label: 'Expiry has passed but listing is active and approved' });
  }
  if (o.recruiterMissing || (o.recruiter_id && o.recruiter === null)) {
    issues.push({ code: 'recruiter_missing', label: 'Recruiter profile not found' });
  }
  if (!o.recruiter_id) {
    issues.push({ code: 'recruiter_id_missing', label: 'recruiter_id is empty' });
  }
  return issues;
}

export function applicationIntegrityIssues(a: {
  status: string;
  application_type?: string | null;
  recruiter_id?: string | null;
  opportunity?: { recruiter_id?: string | null; status?: string | null; admin_review_status?: string | null } | null;
  recruiter?: unknown;
  driverProfile?: unknown;
  driver_profile_id?: string | null;
  submitted_at?: string | null;
  withdrawn_at?: string | null;
  contact_sharing_consent?: boolean | null;
  contact_sharing_consent_at?: string | null;
  preferred_contact_method?: string | null;
  is_legacy?: boolean | null;
  snapshot_version?: number | null;
  submission_snapshot?: unknown;
}): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const status = normalizeApplicationStatus(a.status);
  if (!isCanonicalApplicationStatus(status)) {
    issues.push({ code: 'unknown_status', label: `Unknown application status: ${status || 'empty'}` });
  }
  if (normalizeApplicationType(a.application_type) === 'unknown') {
    issues.push({
      code: 'unknown_type',
      label: `Unknown application type: ${(a.application_type ?? '').trim() || 'empty'}`,
    });
  }
  if (!a.opportunity) {
    issues.push({ code: 'opportunity_missing', label: 'Opportunity not found' });
  } else if (
    a.recruiter_id &&
    a.opportunity.recruiter_id &&
    a.recruiter_id !== a.opportunity.recruiter_id
  ) {
    issues.push({
      code: 'recruiter_mismatch',
      label: 'Application recruiter does not match opportunity recruiter',
    });
  }
  if (a.recruiter === null) {
    issues.push({ code: 'recruiter_missing', label: 'Recruiter profile not found' });
  }
  if (a.driverProfile === null) {
    issues.push({
      code: 'driver_profile_missing',
      label: a.driver_profile_id
        ? 'Linked driver profile not found'
        : 'No driver profile linked or found for this applicant',
    });
  }
  if (status === 'withdrawn' && !a.withdrawn_at) {
    issues.push({ code: 'withdrawn_no_timestamp', label: 'Withdrawn but withdrawn_at is empty' });
  }
  if (status !== 'withdrawn' && a.withdrawn_at) {
    issues.push({ code: 'withdrawn_at_not_withdrawn', label: 'withdrawn_at is set but status is not withdrawn' });
  }
  const type = normalizeApplicationType(a.application_type);
  if (type === 'apply' && !a.is_legacy && !a.submitted_at) {
    issues.push({ code: 'submitted_at_missing', label: 'Formal application has no submitted_at' });
  }
  if (
    type === 'apply' &&
    !a.is_legacy &&
    (a.snapshot_version == null || a.snapshot_version < 1 || isEmptySnapshot(a.submission_snapshot))
  ) {
    issues.push({ code: 'snapshot_missing', label: 'Formal application snapshot is empty or unversioned' });
  }
  if (a.contact_sharing_consent && !a.contact_sharing_consent_at) {
    issues.push({ code: 'consent_no_timestamp', label: 'Contact sharing consent has no timestamp' });
  }
  const preferred = (a.preferred_contact_method ?? '').trim().toLowerCase();
  if (preferred && preferred !== 'in_app' && !a.contact_sharing_consent) {
    issues.push({
      code: 'external_contact_no_consent',
      label: 'External contact method chosen without contact sharing consent',
    });
  }
  return issues;
}

export function contactIntegrityIssues(r: {
  status: string;
  driver_user_id?: string | null;
  recruiter_user_id?: string | null;
  responded_at?: string | null;
  application?: {
    driver_user_id?: string | null;
    recruiter_user_id?: string | null;
    status?: string | null;
  } | null;
  opportunity?: unknown;
  recruiter?: unknown;
  driverProfile?: unknown;
}): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const status = normalizeContactStatus(r.status);
  if (!isCanonicalContactStatus(status)) {
    issues.push({ code: 'unknown_status', label: `Unknown contact status: ${status || 'empty'}` });
  }
  if (!r.application) {
    issues.push({ code: 'application_missing', label: 'Application not found' });
  } else {
    if (
      r.driver_user_id &&
      r.application.driver_user_id &&
      r.driver_user_id !== r.application.driver_user_id
    ) {
      issues.push({ code: 'driver_mismatch', label: 'Contact driver does not match application driver' });
    }
    if (
      r.recruiter_user_id &&
      r.application.recruiter_user_id &&
      r.recruiter_user_id !== r.application.recruiter_user_id
    ) {
      issues.push({
        code: 'recruiter_mismatch',
        label: 'Contact recruiter user does not match application recruiter user',
      });
    }
    const appStatus = normalizeApplicationStatus(r.application.status ?? '');
    if (status === 'pending' && isTerminal(appStatus)) {
      issues.push({
        code: 'pending_on_closed_application',
        label: 'Pending contact request on a closed application',
      });
    }
  }
  if (r.opportunity === null) {
    issues.push({ code: 'opportunity_missing', label: 'Opportunity not found' });
  }
  if (r.recruiter === null) {
    issues.push({ code: 'recruiter_missing', label: 'Recruiter profile not found' });
  }
  if (r.driverProfile === null) {
    issues.push({ code: 'driver_profile_missing', label: 'Driver profile not found' });
  }
  if ((status === 'approved' || status === 'declined') && !r.responded_at) {
    issues.push({ code: 'responded_at_missing', label: 'Decided request has no responded_at' });
  }
  if (status === 'pending' && r.responded_at) {
    issues.push({ code: 'pending_with_response', label: 'Pending request already has responded_at' });
  }
  return issues;
}

function isEmptySnapshot(snapshot: unknown): boolean {
  if (snapshot == null) return true;
  if (typeof snapshot === 'object') return Object.keys(snapshot as object).length === 0;
  return false;
}

/**
 * Submission snapshots are shown to admins for identity and preference
 * context only. Strip anything that looks like direct contact details,
 * wherever it is nested, so the admin view never becomes a PII side door.
 */
export function sanitizeSnapshot(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sanitizeSnapshot);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
      if (/email|phone|sms|contact_value/i.test(key)) continue;
      out[key] = sanitizeSnapshot(v);
    }
    return out;
  }
  return value;
}

export interface SnapshotSummary {
  capturedAt: string | null;
  version: number | null;
  driverName: string | null;
  city: string | null;
  state: string | null;
  cdlClass: string | null;
  yearsExperience: number | null;
  preferredDriverType: string | null;
  preferredRouteType: string | null;
  preferredHomeTime: string | null;
  opportunityTitle: string | null;
  companyName: string | null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function summarizeSnapshot(snapshot: unknown): SnapshotSummary | null {
  const root = asRecord(sanitizeSnapshot(snapshot));
  if (Object.keys(root).length === 0) return null;
  const driver = asRecord(root.driver_profile);
  const opp = asRecord(root.opportunity);
  return {
    capturedAt: asString(root.captured_at),
    version: asNumber(root.snapshot_version),
    driverName: asString(driver.full_name),
    city: asString(driver.city),
    state: asString(driver.state),
    cdlClass: asString(driver.cdl_class),
    yearsExperience: asNumber(driver.years_experience),
    preferredDriverType: asString(driver.preferred_driver_type),
    preferredRouteType: asString(driver.preferred_route_type),
    preferredHomeTime: asString(driver.preferred_home_time),
    opportunityTitle: asString(opp.title),
    companyName: asString(opp.company_name),
  };
}

// Opportunity moderation transitions. Removed and closed listings are
// never resurrected from the admin panel; a removed listing stays removed.
export type ModerationAction = 'approve' | 'reject' | 'flag' | 'remove';

export interface ModerationDecision {
  allowed: boolean;
  reason: string;
}

export function moderationDecision(
  action: ModerationAction,
  o: { status: string | null | undefined; admin_review_status: string | null | undefined },
): ModerationDecision {
  const status = (o.status ?? '').trim().toLowerCase();
  const review = (o.admin_review_status ?? '').trim().toLowerCase();
  if (status === 'removed') {
    return { allowed: false, reason: 'Removed opportunities cannot be changed here.' };
  }
  switch (action) {
    case 'approve':
      if (status === 'closed') {
        return { allowed: false, reason: 'Closed opportunities cannot be approved back to active.' };
      }
      if (review === 'approved' && status === 'active') {
        return { allowed: false, reason: 'Already approved and active.' };
      }
      if (!['pending', 'flagged', 'rejected', 'approved'].includes(review)) {
        return { allowed: false, reason: `Cannot approve from review status ${review || 'empty'}.` };
      }
      return { allowed: true, reason: 'Sets review to approved and status to active.' };
    case 'reject':
      if (review === 'rejected') return { allowed: false, reason: 'Already rejected.' };
      return { allowed: true, reason: 'Sets review to rejected. Status is left unchanged.' };
    case 'flag':
      if (review === 'flagged') return { allowed: false, reason: 'Already flagged.' };
      return { allowed: true, reason: 'Sets review to flagged for follow up.' };
    case 'remove':
      return { allowed: true, reason: 'Sets status to removed and review to rejected.' };
    default:
      return { allowed: false, reason: 'Unknown moderation action.' };
  }
}

// Stripe identifiers are billing references, not display data. Only a
// super scope admin sees them in full; everyone else gets a masked tail
// that is still enough to match a support ticket reference.
export function maskStripeId(
  id: string | null | undefined,
  canSeeFull: boolean,
): string {
  if (!id) return 'Not set';
  if (canSeeFull) return id;
  const prefix = id.startsWith('cus_')
    ? 'cus_'
    : id.startsWith('sub_')
      ? 'sub_'
      : id.slice(0, Math.min(4, id.length));
  const tail = id.length > 4 ? id.slice(-4) : '';
  return `${prefix}••••${tail}`;
}

export function showingLabel(shown: number, loaded: number, total: number | null): string {
  if (total == null) return `Showing ${shown} of ${loaded} loaded`;
  if (loaded < total) {
    return `Showing ${shown} of ${loaded} loaded, ${total} total. List is truncated to the latest ${loaded}.`;
  }
  return `Showing ${shown} of ${total}`;
}
