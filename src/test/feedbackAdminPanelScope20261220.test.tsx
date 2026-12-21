/**
 * Admin feedback panel scope gating (audit fix, Dec 20, 2026): support
 * scope gets no reply form and no reveal; the server-reported scope in
 * the list response overrides props so the UI matches the server.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { AdminFeedbackPanel, type AdminFeedbackRow } from '@/components/admin/AdminFeedbackPanel';

const row: AdminFeedbackRow = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'd***@example.com',
  response: 'TEST panel bug',
  category: 'bug',
  loads_count: 0,
  created_at: '2026-12-20T22:00:00Z',
  source_role: 'driver',
  source_channel: 'telegram',
  source_company_name: null,
  source_page: '/dashboard',
  app_version: 'abc123',
  device_class: 'phone-ios',
  source_verified: true,
  status: 'read',
  admin_notes: null,
  admin_reply: null,
  replied_at: null,
  alert_sent_at: null,
  digest_sent_at: null,
};

function apiWith(canReply: boolean, canReveal: boolean) {
  return {
    get: vi.fn(async () => ({
      rows: [row],
      next_cursor: null,
      unread_count: 0,
      admin_scope: canReveal ? 'super' : canReply ? 'moderator' : 'support',
      can_reply: canReply,
      can_reveal_contact: canReveal,
    })),
    post: vi.fn(async () => ({ success: true })),
  };
}

async function openRow() {
  const btn = await screen.findByText('TEST panel bug');
  fireEvent.click(btn);
}

describe('AdminFeedbackPanel scope gating', () => {
  it('support scope: no reply form, no reveal, unverified labels shown', async () => {
    render(<AdminFeedbackPanel api={apiWith(false, false)} isSuperAdmin={false} canReply={false} />);
    await openRow();
    await waitFor(() => expect(screen.getByText(/needs moderator admin scope/)).toBeTruthy());
    expect(screen.queryByText('Send reply email')).toBeNull();
    expect(screen.queryByText(/Reveal contact/)).toBeNull();
    expect(screen.getByText(/Channel \(reported, unverified\)/)).toBeTruthy();
    expect(screen.getByText(/Role\/company verified by server: yes/)).toBeTruthy();
  });

  it('server scope overrides a too-generous prop', async () => {
    render(<AdminFeedbackPanel api={apiWith(false, false)} isSuperAdmin canReply />);
    await openRow();
    await waitFor(() => expect(screen.getByText(/needs moderator admin scope/)).toBeTruthy());
    expect(screen.queryByText('Send reply email')).toBeNull();
    expect(screen.queryByText(/Reveal contact/)).toBeNull();
  });

  it('moderator can reply but cannot reveal; super can do both', async () => {
    const { unmount } = render(
      <AdminFeedbackPanel api={apiWith(true, false)} isSuperAdmin={false} canReply />,
    );
    await openRow();
    await waitFor(() => expect(screen.getByText('Send reply email')).toBeTruthy());
    expect(screen.queryByText(/Reveal contact/)).toBeNull();
    unmount();
    render(<AdminFeedbackPanel api={apiWith(true, true)} isSuperAdmin canReply />);
    await openRow();
    await waitFor(() => expect(screen.getByText(/Reveal contact/)).toBeTruthy());
    expect(screen.getByText('Send reply email')).toBeTruthy();
  });
});
