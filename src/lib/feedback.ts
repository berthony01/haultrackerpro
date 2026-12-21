/**
 * Feedback for all roles (Dec 20, 2026). Pure helpers shared by the modal,
 * the milestone prompt, and tests. The server (submit_feedback RPC) is the
 * authority: the role/company sent from here is only a hint and is
 * revalidated against memberships/capabilities before anything is stored.
 * No pay, load, CDL, or other private data is attached automatically.
 */
export type FeedbackRole =
  | 'driver' | 'recruiter' | 'dispatcher' | 'safety' | 'assistant' | 'agency';
export type FeedbackChannel = 'web' | 'telegram';
export type FeedbackCategory =
  | 'bug' | 'suggestion' | 'question' | 'billing' | 'other'
  | 'great' | 'needs_improvement';

export interface FeedbackSource {
  role: FeedbackRole;
  channel?: FeedbackChannel;
  /** Recruiter-profile id or agency id the user is working in, if any. */
  workspaceId?: string | null;
  /** Display only (shown before send); the server derives the stored name. */
  companyName?: string | null;
}

export const FEEDBACK_CATEGORIES: { value: FeedbackCategory; label: string }[] = [
  { value: 'bug', label: 'Bug' },
  { value: 'suggestion', label: 'Suggestion' },
  { value: 'question', label: 'Question' },
  { value: 'billing', label: 'Billing' },
  { value: 'other', label: 'Other' },
];

export const FEEDBACK_ROLE_LABELS: Record<string, string> = {
  driver: 'Driver', recruiter: 'Recruiter', dispatcher: 'Dispatcher',
  safety: 'Safety', assistant: 'Assistant', agency: 'Agency', unknown: 'Unknown (older feedback)',
};
export const FEEDBACK_STATUS_LABELS: Record<string, string> = {
  new: 'New', read: 'Read', replied: 'Replied', resolved: 'Resolved',
};

export function isBugCategory(category: string | null | undefined): boolean {
  return category === 'bug' || category === 'found_bug';
}

/** Coarse device class only. Never a full user-agent string. */
export function deviceClass(userAgent: string, maxTouchPoints = 0): string {
  const ua = userAgent || '';
  if (/Telegram/i.test(ua)) return 'telegram-webview';
  if (/iPhone|iPad|iPod/i.test(ua)) return /iPad/i.test(ua) ? 'tablet-ios' : 'phone-ios';
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'phone-android' : 'tablet-android';
  if (/Windows|Macintosh|Linux/i.test(ua)) return maxTouchPoints > 1 ? 'desktop-touch' : 'desktop';
  return 'unknown';
}

/**
 * Page path with only allowlisted sub-page params (page/view/tab).
 * Tokens, emails, ids and every other query value are stripped so a
 * feedback row can never carry a secret from the URL.
 */
export function sanitizeFeedbackPage(pathname: string, search = ''): string {
  const path = (pathname || '/').split('#')[0].slice(0, 160) || '/';
  const cleanSearch = search.split('#')[0];
  const params = new URLSearchParams(cleanSearch.startsWith('?') ? cleanSearch.slice(1) : cleanSearch);
  const kept: string[] = [];
  for (const key of ['page', 'view', 'tab']) {
    const v = params.get(key);
    if (v && /^[A-Za-z0-9:_.-]{1,60}$/.test(v)) kept.push(`${key}=${v}`);
  }
  return kept.length ? `${path}?${kept.join('&')}` : path;
}

export function inferFeedbackSource(pathname: string): FeedbackSource {
  if (pathname.startsWith('/dispatch')) return { role: 'dispatcher' };
  if (pathname.startsWith('/safety')) return { role: 'safety' };
  if (pathname.startsWith('/assistant')) return { role: 'assistant' };
  if (pathname.startsWith('/agency')) return { role: 'agency' };
  if (pathname.startsWith('/telegram')) return { role: 'driver', channel: 'telegram' };
  if (pathname.startsWith('/recruiter')) return { role: 'recruiter' };
  return { role: 'driver' };
}

export interface SubmitFeedbackArgs {
  category: string;
  message: string;
  source: FeedbackSource;
  page: string;
  appVersion: string;
  device: string;
  idempotencyKey: string;
  loadsCount?: number;
}

/** Minimal structural client so tests can pass a fake. */
export interface FeedbackClient {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message?: string; code?: string } | null }>;
  from: (table: string) => { insert: (row: Record<string, unknown>) => PromiseLike<{ error: { message?: string; code?: string } | null }> };
}

function rpcMissing(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const m = `${error.code ?? ''} ${error.message ?? ''}`;
  return /PGRST202|42883|submit_feedback.*(not found|does not exist)|Could not find the function/i.test(m);
}

/**
 * Submit through the server-validated RPC. A missing-function error
 * (PGRST202/42883) can be a transient schema-cache miss after the
 * migration lands, so the RPC is retried once (same idempotency key,
 * never a duplicate) before any legacy fallback. Only if the RPC is
 * still missing (frontend shipped before the migration) does the legacy
 * direct insert run, so feedback is not lost during the deploy window;
 * those rows are backfilled as new/unalerted by the migration. If the
 * legacy insert is already revoked, the user gets an honest retry
 * message instead of a raw permission error.
 */
export async function submitFeedback(
  client: FeedbackClient,
  userId: string,
  args: SubmitFeedbackArgs,
  retryDelayMs = 600,
): Promise<{ id: string | null; duplicate: boolean; legacy: boolean }> {
  const rpcArgs = {
    _category: args.category,
    _message: args.message,
    _source_role_hint: args.source.role,
    _source_channel: args.source.channel ?? 'web',
    _workspace_id: args.source.workspaceId ?? null,
    _page: args.page,
    _app_version: args.appVersion,
    _device_class: args.device,
    _idempotency_key: args.idempotencyKey,
    _loads_count: args.loadsCount ?? 0,
  };
  let { data, error } = await client.rpc('submit_feedback', rpcArgs);
  if (error && rpcMissing(error)) {
    if (retryDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
    ({ data, error } = await client.rpc('submit_feedback', rpcArgs));
  }
  if (!error) {
    const row = (Array.isArray(data) ? data[0] : data) as { id?: string; duplicate?: boolean } | null;
    return { id: row?.id ?? null, duplicate: row?.duplicate === true, legacy: false };
  }
  if (!rpcMissing(error)) throw new Error(error.message || 'Failed to send feedback');
  const legacyCategory = args.category === 'found_bug' ? 'bug' : args.category;
  const { error: legacyError } = await client.from('feedback_responses').insert({
    user_id: userId,
    response: args.message,
    category: legacyCategory,
    loads_count: args.loadsCount ?? 0,
  });
  if (legacyError) {
    const m = `${legacyError.code ?? ''} ${legacyError.message ?? ''}`;
    if (/42501|permission denied|row-level security/i.test(m)) {
      throw new Error('Feedback is updating right now. Please wait a minute and send it again.');
    }
    throw new Error(legacyError.message || 'Failed to send feedback');
  }
  return { id: null, duplicate: false, legacy: true };
}

export function newIdempotencyKey(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  return `fb-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}
