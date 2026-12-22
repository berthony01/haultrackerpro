/** Shared, presentation-only labels for conversation surfaces. No data access. */

export function conversationStatusLabel(status: string): string {
  if (status === 'requested') return 'Requested';
  if (status === 'active') return 'Active';
  if (status === 'closed') return 'Closed';
  if (status === 'declined') return 'Declined';
  return status;
}

export function conversationStartedLabel(createdAt?: string | null): string | null {
  if (!createdAt) return null;
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-US', { month: 'numeric', day: 'numeric', year: 'numeric' });
}

/** Full date + time for message bubbles; null when the timestamp is unusable. */
export function conversationTimestampLabel(createdAt?: string | null): string | null {
  if (!createdAt) return null;
  const d = new Date(createdAt);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** Privacy-safe display label: name/company only. Rejects email-shaped,
 * phone-shaped, control-char, or overlong values so a profile field that
 * fell back to an email can never become a conversation label. */
export function safeConversationLabel(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const label = value.trim().replace(/\s+/g, ' ');
  if (!label || label.length > 80) return null;
  if (/[\u0000-\u001f\u007f]/.test(label)) return null;
  if (label.includes('@')) return null;
  const digits = label.replace(/\D/g, '');
  if (digits.length >= 7 && /^\+?[\d\s().-]+$/.test(label)) return null;
  return label;
}

export interface ConversationPeerLabel {
  recruiterName: string | null;
  companyName: string | null;
  opportunityTitle: string | null;
}

/** "Tyler · Apex Vision Group" with plain fallbacks, never contact details. */
export function conversationPeerLabel(label?: Partial<ConversationPeerLabel> | null): string {
  const name = safeConversationLabel(label?.recruiterName);
  const company = safeConversationLabel(label?.companyName);
  if (name && company && name.toLowerCase() !== company.toLowerCase()) return `${name} · ${company}`;
  return name ?? company ?? 'Recruiter';
}

/** Label for one recruiter-side message row: the actual sender's own name,
 * else company only, else plain "Recruiter". Never the workspace owner name:
 * a staff message must not be labeled as the owner when the sender name is
 * missing, unsafe, or not loaded yet. */
export function conversationSenderRowLabel(
  senderName?: string | null,
  companyName?: string | null,
): string {
  return safeConversationLabel(senderName) ?? safeConversationLabel(companyName) ?? 'Recruiter';
}
