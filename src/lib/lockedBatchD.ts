/**
 * Locked Batch D conversations (Bert approved Dec 18, 2026).
 * Pure rules mirrored by supabase/migrations/20261218080000_locked_batch_d_conversations.sql.
 * Batch C already shipped the conversation_message notification producer;
 * D makes it respect preferences and adds report/block, rate limits,
 * unread badges and the driver Telegram/Mini App inbox. No paid AI.
 */

export const CONVERSATION_REPORT_REASONS = [
  { key: 'harassment', label: 'Harassment or abuse' },
  { key: 'spam', label: 'Spam' },
  { key: 'scam', label: 'Scam or fraud' },
  { key: 'inappropriate', label: 'Inappropriate content' },
  { key: 'threats', label: 'Threats or safety concern' },
  { key: 'other', label: 'Something else' },
] as const;
export type ConversationReportReason = typeof CONVERSATION_REPORT_REASONS[number]['key'];
export function isReportReason(v: string): v is ConversationReportReason {
  return CONVERSATION_REPORT_REASONS.some((r) => r.key === v);
}
export function reportDetailsValid(details: string): boolean {
  return details.trim().length <= 1000;
}

/** Server-enforced in triggers on every insert path (web, Mini App, Telegram). */
export const CONVERSATION_RATE_LIMITS = {
  messagesPerHourPerSender: 60,
  newThreadsPerHourPerInitiator: 10,
} as const;
export function rateLimitReached(countLastHour: number, limit: number): boolean {
  return countLastHour >= limit;
}

export const BLOCK_COPY_DRIVER =
  'Block this company? This closes the conversation and they cannot message you or start a new conversation with you again.';
export const BLOCK_COPY_RECRUITER =
  'Block this driver? This closes the conversation and they cannot message your company or start a new conversation with you again.';
export const REPORT_COPY =
  'Report this conversation to HaulTrackerPro moderators. The other side is not told who reported it.';
export const DRIVER_INBOX_PRIVACY_COPY =
  'Your inbox is private to you. The same conversation you see on the website, never in a group chat, and your contact details stay private until you share them.';

/** Unread = counterparty messages after your last_read_at. */
export function unreadCount(
  messages: Array<{ sender_actor_type: string; created_at: string }>,
  viewerActor: 'driver' | 'recruiter',
  lastReadAt: string | null | undefined,
): number {
  const counterparty = viewerActor === 'driver' ? 'recruiter' : 'driver';
  const since = lastReadAt ? Date.parse(lastReadAt) : null;
  return messages.filter((m) =>
    m.sender_actor_type === counterparty &&
    (since === null || Number.isNaN(since) || Date.parse(m.created_at) > since),
  ).length;
}
export function totalUnread(counts: Record<string, number>): number {
  return Object.values(counts).reduce((n, c) => n + (Number.isFinite(c) && c > 0 ? c : 0), 0);
}
export function unreadBadgeLabel(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > 99 ? '99+' : String(Math.floor(count));
}

/** Notification preference category per type; mirrors notification_category(). */
export function notificationCategory(type: string): string {
  if (type.startsWith('conversation_')) return 'conversation_events';
  if (type.startsWith('application_')) return 'application_events';
  if (type.startsWith('contact_request_') || type.startsWith('company_connection_')) return 'contact_request_events';
  if (type.startsWith('contract_') || type.startsWith('settlement_')) return 'contract_events';
  if (type.startsWith('recruiter_profile_') || type.startsWith('opportunity_') || type.startsWith('saved_opportunity_')) return 'recruiter_status_events';
  if (type.startsWith('assistant_')) return 'assistant_events';
  if (type.startsWith('agency_')) return 'agency_events';
  return 'in_app';
}
export interface ConversationNotificationPrefs {
  in_app_enabled: boolean;
  conversation_events: boolean;
  telegram_enabled: boolean;
}
export function conversationInAppAllowed(p: ConversationNotificationPrefs | null | undefined): boolean {
  if (!p) return true;
  return p.in_app_enabled && p.conversation_events;
}
export function conversationTelegramAllowed(p: ConversationNotificationPrefs | null | undefined): boolean {
  if (!p) return true;
  return p.telegram_enabled && p.conversation_events;
}

/** Admin moderation actions; moderator scope minimum, enforced in admin-api. */
export const MODERATION_ACTIONS = [
  { key: 'dismiss', label: 'Dismiss report', resolution: 'dismissed' },
  { key: 'resolve', label: 'Resolve, no action', resolution: 'resolved_no_action' },
  { key: 'close_thread', label: 'Resolve and close thread', resolution: 'thread_closed' },
  { key: 'restrict_messaging', label: 'Resolve and restrict reported side from messaging', resolution: 'messaging_restricted' },
] as const;
export type ModerationAction = typeof MODERATION_ACTIONS[number]['key'];
export function isModerationAction(v: string): v is ModerationAction {
  return MODERATION_ACTIONS.some((a) => a.key === v);
}
