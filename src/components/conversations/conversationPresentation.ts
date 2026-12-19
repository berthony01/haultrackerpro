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
