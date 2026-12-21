/**
 * Pure feedback helpers shared by the admin-api and feedback-notify edge
 * functions (audit fix, Dec 20, 2026). No Deno or Supabase imports here so
 * the same code is unit-tested directly from vitest.
 */

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Strict ISO timestamp as emitted by PostgREST for timestamptz, e.g.
// 2026-12-20T22:00:00.123456+00:00 or ...Z. Nothing else is a cursor.
const CURSOR_TS_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

/**
 * Parse and validate a list-feedback cursor. Both halves are validated
 * before they are bound as RPC parameters; a malformed or injected cursor
 * is rejected (null) instead of ever reaching a query string.
 */
export function parseFeedbackCursor(
  cursor: string,
): { createdAt: string; id: string } | null {
  const sep = cursor.lastIndexOf("|");
  if (sep <= 0) return null;
  const createdAt = cursor.slice(0, sep);
  const id = cursor.slice(sep + 1);
  if (!CURSOR_TS_RE.test(createdAt) || !isUuid(id)) return null;
  const parsed = Date.parse(createdAt);
  if (!Number.isFinite(parsed)) return null;
  // Reject impossible calendar values that Date.parse would roll over.
  const d = new Date(parsed);
  const [datePart, timePart] = createdAt.split("T");
  const [y, mo, da] = datePart.split("-").map(Number);
  const [hh, mm, ss] = timePart.slice(0, 8).split(":").map(Number);
  if (
    d.getUTCFullYear() < y - 1 || d.getUTCFullYear() > y + 1 ||
    mo < 1 || mo > 12 || da < 1 || da > 31 || hh > 23 || mm > 59 || ss > 60
  ) return null;
  return { createdAt, id: id.toLowerCase() };
}

/**
 * A send-transactional-email invocation only counts as sent when the
 * response BODY says so. Suppressed recipients (and rate limits) return
 * HTTP 200 with success:false / queued:false, so checking only the invoke
 * error would mark feedback replied/alerted/digested when no email went
 * out. Every feedback email caller must gate its bookkeeping on this.
 */
export function emailSendAccepted(
  data: unknown,
  error: unknown,
): { accepted: boolean; reason: string | null } {
  if (error) {
    const message = (error as { message?: string })?.message;
    return { accepted: false, reason: message || "email_failed" };
  }
  const body = (data ?? {}) as { success?: unknown; queued?: unknown; reason?: unknown };
  if (body.success === true && body.queued === true) {
    return { accepted: true, reason: null };
  }
  return {
    accepted: false,
    reason: typeof body.reason === "string" && body.reason
      ? body.reason
      : "email_not_queued",
  };
}

export type FeedbackStatus = "new" | "read" | "replied" | "resolved";

/**
 * Workflow transitions an admin may make by hand. "replied" is never set
 * by hand: only reply-feedback sets it, after the reply email is accepted.
 * Reopening (resolved/read back to new or read) is allowed; jumping a
 * replied item back to new is not, so a sent reply is never hidden.
 */
const TRANSITIONS: Record<FeedbackStatus, FeedbackStatus[]> = {
  new: ["new", "read", "resolved"],
  read: ["read", "new", "resolved"],
  replied: ["replied", "read", "resolved"],
  resolved: ["resolved", "new", "read"],
};

export function feedbackTransitionAllowed(
  from: string | null | undefined,
  to: string | null | undefined,
): boolean {
  const current = (from ?? "new") as FeedbackStatus;
  if (!TRANSITIONS[current] || !to) return false;
  return TRANSITIONS[current].includes(to as FeedbackStatus);
}

export interface DigestCandidate {
  id: string;
  category: string | null;
  created_at: string;
  alert_sent_at: string | null;
}

/** Legacy bug spellings count as bugs everywhere, including the digest. */
export function isFeedbackBug(category: string | null | undefined): boolean {
  return category === "bug" || category === "found_bug";
}

/**
 * Digest selection over candidates already ordered oldest-first: the
 * oldest unalerted/non-bug items up to the limit are emailed; bug items
 * that already alerted are marked digested silently (they were already
 * surfaced) but only from the scanned oldest window, never an arbitrary
 * slice. Ordering is re-asserted here so a caller cannot digest newest
 * first by accident.
 */
export function selectDigestItems<T extends DigestCandidate>(
  candidates: T[],
  limit: number,
): { eligible: T[]; alreadyAlertedBugIds: string[] } {
  const ordered = [...candidates].sort((a, b) =>
    a.created_at === b.created_at
      ? (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
      : (a.created_at < b.created_at ? -1 : 1)
  );
  const eligible = ordered
    .filter((r) => !isFeedbackBug(r.category) || !r.alert_sent_at)
    .slice(0, Math.max(0, limit));
  const alreadyAlertedBugIds = ordered
    .filter((r) => isFeedbackBug(r.category) && !!r.alert_sent_at)
    .map((r) => r.id);
  return { eligible, alreadyAlertedBugIds };
}
