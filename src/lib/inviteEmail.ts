import { supabase } from '@/integrations/supabase/client';

/**
 * Gate C item 12: invite emails through the existing
 * send-transactional-email infrastructure. The edge function verifies a
 * matching pending invite row server-side before queueing, so this helper
 * cannot be used to email arbitrary people. Returns true only when the
 * function confirms the email was queued; callers keep the copy-link
 * backup and say so honestly when this returns false.
 */
export type InviteEmailKind = 'assistant' | 'company' | 'agency' | 'recruiter';

const TEMPLATE_BY_KIND: Record<InviteEmailKind, string> = {
  assistant: 'assistant-invite',
  company: 'company-connection-invite',
  agency: 'agency-team-invite',
  recruiter: 'recruiter-team-invite',
};

export async function sendInviteEmail(input: {
  kind: InviteEmailKind;
  email: string;
  inviteUrl: string;
  inviterName?: string;
  /** Invite row id, used for idempotency so a retry does not double-send. */
  inviteId?: string;
}): Promise<boolean> {
  try {
    const { data, error } = await supabase.functions.invoke('send-transactional-email', {
      body: {
        templateName: TEMPLATE_BY_KIND[input.kind],
        recipientEmail: input.email.trim().toLowerCase(),
        idempotencyKey: input.inviteId
          ? `${TEMPLATE_BY_KIND[input.kind]}-${input.inviteId}`
          : undefined,
        templateData: {
          inviteUrl: input.inviteUrl,
          inviterName: input.inviterName?.slice(0, 80),
        },
      },
    });
    if (error) return false;
    return !!(data as { queued?: boolean } | null)?.queued;
  } catch {
    return false;
  }
}
