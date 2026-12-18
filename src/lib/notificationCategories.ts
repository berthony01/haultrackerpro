/**
 * Fix Batch 2 (Dec 18): one notification category map, mirrored in SQL by
 * public.notification_category() in migration
 * 20261218100000_fix_batch2_roles_notifications.sql. Every producer family
 * maps to a preference the user can actually turn off. Unknown types fall
 * back to the master in-app switch only, never to a category they did not
 * choose. Keep this file and the SQL function in sync.
 */
export type NotificationCategory =
  | 'conversation_events'
  | 'application_events'
  | 'contact_request_events'
  | 'contract_events'
  | 'recruiter_status_events'
  | 'assistant_events'
  | 'agency_events'
  | 'load_events'
  | 'settlement_events'
  | 'job_match_events'
  | 'in_app';

export function notificationCategory(type: string): NotificationCategory {
  const t = type.toLowerCase();
  if (t.startsWith('conversation') || t.startsWith('message') || t === 'new_message') return 'conversation_events';
  if (t.startsWith('load_') || t.startsWith('dispatch') || t.startsWith('assignment_')) return 'load_events';
  if (t.startsWith('settlement')) return 'settlement_events';
  if (
    t === 'opportunity_alert_match' ||
    t.startsWith('saved_opportunity_') ||
    t.startsWith('job_search') ||
    t.startsWith('job-search') ||
    t === 'invitation_to_opportunity' ||
    t.startsWith('opportunity_invite')
  ) return 'job_match_events';
  if (t.startsWith('application_')) return 'application_events';
  if (t.startsWith('contact_request_') || t.startsWith('company_connection_') || t.startsWith('company_driver_') || t.startsWith('connection_request')) return 'contact_request_events';
  if (t.startsWith('contract_')) return 'contract_events';
  if (t.startsWith('recruiter_profile_') || t.startsWith('opportunity_') || t.startsWith('referral_') || t === 'referred_driver_linked') return 'recruiter_status_events';
  if (t.startsWith('assistant_')) return 'assistant_events';
  if (t.startsWith('agency_')) return 'agency_events';
  return 'in_app';
}

export interface NotificationPreferenceFlags {
  in_app_enabled: boolean;
  conversation_events: boolean;
  application_events: boolean;
  contact_request_events: boolean;
  contract_events: boolean;
  recruiter_status_events: boolean;
  assistant_events: boolean;
  agency_events: boolean;
  load_events: boolean;
  settlement_events: boolean;
  job_match_events: boolean;
}

/** Client mirror of public.d_in_app_notification_allowed(). */
export function inAppNotificationAllowed(
  prefs: Partial<NotificationPreferenceFlags> | null | undefined,
  type: string,
): boolean {
  if (!prefs) return true;
  if (prefs.in_app_enabled === false) return false;
  const cat = notificationCategory(type);
  if (cat === 'in_app') return true;
  return prefs[cat] !== false;
}
