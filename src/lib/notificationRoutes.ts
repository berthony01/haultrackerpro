import type { NotificationRow } from '@/hooks/useNotifications';

/**
 * Gate B: every notification type family routes somewhere real.
 * Absolute routes start with '/'. Bare values are dashboard page ids,
 * handled in-page when the bell lives in the dashboard shell and as
 * /dashboard?page=<id> hints when it lives in AppShell.
 */
export function routeForNotification(n: Pick<NotificationRow, 'type' | 'payload'>): string | null {
  const payload = (n.payload ?? {}) as Record<string, unknown>;
  const id = (key: string) => (typeof payload[key] === 'string' ? (payload[key] as string) : null);
  const type = n.type;

  // Conversations and messages
  if (type.startsWith('conversation') || type.startsWith('message') || type === 'new_message') {
    const thread = id('thread_id') ?? id('conversation_id') ?? id('threadId');
    const workspace = payload.workspace === 'recruiter' ? 'recruiter' : 'driver';
    const qs = new URLSearchParams({ workspace });
    if (thread && /^[0-9a-f-]{36}$/i.test(thread)) qs.set('thread', thread);
    return `/conversations?${qs.toString()}`;
  }
  // Dispatch assignments and company load updates. The driver who was
  // assigned a load lands on their own loads; dispatch-side families land
  // on the dispatch board. Safety families land on the safety home.
  if (type === 'load_assigned' || type === 'load_status' || type.startsWith('load_status_')) return '/dashboard?page=loads';
  if (type.startsWith('safety')) return '/safety';
  if (type.startsWith('dispatch') || type.startsWith('load_assign') || type === 'assignment_created' || type === 'assignment_updated') {
    return '/dispatch';
  }
  // Company connection requests and decisions
  if (type.startsWith('company_connection') || type.startsWith('company_driver') || type.startsWith('connection_request')) {
    return '/driver/company-connections';
  }
  // Settlement issuance and reconciliation
  if (type.startsWith('settlement')) return 'settlements';
  // Job-search invitations and matching
  if (type.startsWith('job_search') || type.startsWith('job-search') || type === 'invitation_to_opportunity' || type.startsWith('opportunity_invite')) {
    return '/find-work';
  }

  switch (type) {
    case 'application_submitted':
    case 'contact_request_approved':
    case 'contact_request_declined':
      return 'recruiter-access:applications';
    case 'contact_request_created':
    case 'application_status_updated':
      return 'opportunities';
    case 'recruiter_profile_approved':
    case 'recruiter_profile_rejected':
      return 'recruiter-access';
    case 'opportunity_reviewed':
      return 'recruiter-access:manager';
    case 'referral_created':
      return 'recruiter-access:manager';
    case 'referral_status_updated':
    case 'referral_paid_externally_marked':
    case 'referred_driver_linked':
      return 'opportunities';
    case 'assistant_invited':
    case 'assistant_revoked':
      return '/driver/assistant-control';
    case 'assistant_accepted':
    case 'assistant_pay_edit_requested':
    case 'assistant_activity_digest':
      return '/driver/assistant-control';
    case 'assistant_pay_edit_decided':
      return '/assistant';
    case 'opportunity_alert_match':
    case 'saved_opportunity_expiring':
      return '/find-work';
    case 'agency_client_request_approved':
    case 'agency_client_request_declined':
    case 'agency_client_request_cancelled':
    case 'agency_client_request_converted_to_client':
    case 'agency_delegation_pending':
      return '/driver/assistant-control';
    case 'agency_work_item_waiting_on_driver': {
      const wid = id('work_item_id');
      return wid ? `/driver/work-items/${wid}` : '/driver/work-items';
    }
    case 'agency_work_item_driver_responded': {
      const wid = id('work_item_id');
      return wid ? `/agency?workItem=${wid}` : '/agency';
    }
    default:
      if (type.startsWith('contract_')) return 'contracts';
      if (type.startsWith('agency_')) return '/agency';
      if (type.startsWith('assistant_')) return '/assistant';
      if (type.startsWith('referral_')) return 'opportunities';
      if (type.startsWith('opportunity_') || type.startsWith('saved_opportunity_')) return '/find-work';
      // Unknown family: land on the workspace home instead of nowhere.
      return '/dashboard';
  }
}
