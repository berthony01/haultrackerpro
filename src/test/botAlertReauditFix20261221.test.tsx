import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DriverConversationInbox } from '@/components/conversations/DriverConversationInbox';
import { DriverConversationDialog } from '@/components/conversations/DriverConversationDialog';
import { conversationSenderRowLabel } from '@/components/conversations/conversationPresentation';

const h = vi.hoisted(() => ({
  labels: { byThread: {}, senderNameByThreadUser: {}, isLoaded: true } as Record<string, unknown>,
  dialog: null as null | Record<string, unknown>,
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'driver-1' } }) }));
vi.mock('@/components/conversations/DriverJobSearchInvitations', () => ({
  DriverJobSearchInvitations: () => null,
}));
vi.mock('@/components/conversations/ConversationSafetyControls', () => ({
  ConversationSafetyControls: () => null,
}));
vi.mock('@/hooks/contracts/useContractThreadTags', () => ({
  useContractThreadTags: () => ({ byThread: {}, byMessage: {} }),
}));
vi.mock('@/hooks/conversations/useConversations', () => ({
  useDriverConversationThreads: () => ({
    threads: [{
      id: 'thread-1', opportunity_id: 'opp-1', status: 'active',
      created_at: '2026-12-21T15:30:00Z',
    }],
    opportunityTitles: { 'opp-1': 'Otr Dry Van' },
    unreadByThread: {}, totalUnread: 0, isLoading: false, error: null,
  }),
  useDriverConversationLabels: () => h.labels,
  useDriverOpportunityConversation: () => h.dialog,
  markConversationRead: vi.fn(async () => undefined),
}));

Element.prototype.scrollIntoView = vi.fn();
afterEach(() => cleanup());

const ownerLabel = {
  byThread: {
    'thread-1': {
      recruiterName: 'Tyler', companyName: 'APEX VISION GROUP INC',
      opportunityTitle: 'Otr Dry Van',
    },
  },
};

describe('re-audit finding 1: staff row never labeled as owner', () => {
  it('sender row label: actual sender, else company, else Recruiter', () => {
    expect(conversationSenderRowLabel('Maria', 'APEX VISION GROUP INC')).toBe('Maria');
    expect(conversationSenderRowLabel(null, 'APEX VISION GROUP INC')).toBe('APEX VISION GROUP INC');
    expect(conversationSenderRowLabel('maria@apex.example', 'APEX VISION GROUP INC'))
      .toBe('APEX VISION GROUP INC');
    expect(conversationSenderRowLabel(undefined, undefined)).toBe('Recruiter');
    expect(conversationSenderRowLabel('555 010 1234', null)).toBe('Recruiter');
  });

  it('dialog: staff message with missing sender name shows company, not Tyler', () => {
    h.labels = { ...ownerLabel, senderNameByThreadUser: {}, isLoaded: true };
    h.dialog = {
      thread: { id: 'thread-1', status: 'active' },
      messages: [{
        id: 'm1', sender_actor_type: 'recruiter', sender_user_id: 'staff-1',
        body: 'Staff reply', created_at: '2026-12-21T16:00:00Z',
      }],
      isLoading: false, isBusy: false, error: null,
      startConversation: vi.fn(), sendMessage: vi.fn(), closeConversation: vi.fn(),
    };
    render(
      <DriverConversationDialog open onOpenChange={vi.fn()} opportunityId="opp-1"
        opportunityTitle="Otr Dry Van" existingThreadId="thread-1" />,
    );
    const row = screen.getByTestId('conversation-message');
    expect(row.textContent).toContain('APEX VISION GROUP INC');
    expect(row.textContent).not.toContain('Tyler');
  });

  it('dialog: staff message with sender name shows that name', () => {
    h.labels = {
      ...ownerLabel,
      senderNameByThreadUser: { 'thread-1:staff-1': 'Maria' },
      isLoaded: true,
    };
    render(
      <DriverConversationDialog open onOpenChange={vi.fn()} opportunityId="opp-1"
        opportunityTitle="Otr Dry Van" existingThreadId="thread-1" />,
    );
    expect(screen.getByTestId('conversation-message').textContent).toContain('Maria');
  });
});

describe('re-audit finding 2: first label paint is gated, no pop-in', () => {
  it('inbox: rows do not render until labels settle, then show the name once', () => {
    h.labels = { byThread: {}, senderNameByThreadUser: {}, isLoaded: false };
    const { rerender } = render(
      <MemoryRouter>
        <DriverConversationInbox selectedThreadId={null} onSelectedThreadChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByLabelText('Loading conversations')).toBeTruthy();
    expect(screen.queryByText(/Open conversation with/)).toBeNull();
    expect(screen.queryByText('Recruiter')).toBeNull();

    h.labels = { ...ownerLabel, senderNameByThreadUser: {}, isLoaded: true };
    rerender(
      <MemoryRouter>
        <DriverConversationInbox selectedThreadId={null} onSelectedThreadChange={vi.fn()} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Tyler · APEX VISION GROUP INC')).toBeTruthy();
    expect(screen.queryByLabelText('Loading conversations')).toBeNull();
  });

  it('dialog: message rows do not render until sender labels settle', () => {
    h.labels = { byThread: {}, senderNameByThreadUser: {}, isLoaded: false };
    render(
      <DriverConversationDialog open onOpenChange={vi.fn()} opportunityId="opp-1"
        opportunityTitle="Otr Dry Van" existingThreadId="thread-1" />,
    );
    expect(screen.queryByTestId('conversation-message')).toBeNull();
    expect(screen.queryByText(/Tyler|Recruiter/)).toBeNull();
  });

  it('labels hook settles the gate on failure and timeout, not only success', () => {
    const hook = readFileSync('src/hooks/conversations/useConversations.ts', 'utf8');
    expect(hook).toContain('isLoaded');
    expect(hook).toContain('settlePlain');
    expect(hook).toContain('setTimeout(settlePlain, 4000)');
  });
});

describe('re-audit finding 3: guide wording', () => {
  const driver = readFileSync('src/pages/HowToUseHaulTrackerPro.tsx', 'utf8');
  const recruiter = readFileSync('src/pages/recruiter/RecruiterGuide.tsx', 'utf8');
  it('no guide asserts the not-connected cause as fact', () => {
    for (const guide of [driver, recruiter]) {
      expect(guide).not.toContain('you are signed in to a different HaulTracker account');
      expect(guide).toContain('read the email on that screen');
      expect(guide).toContain('never the connected account email');
      expect(guide).toContain('do not relink');
    }
  });
  it('driver guide names the actual sender and gives exact connect steps', () => {
    expect(driver).not.toContain('bot alert names the recruiter');
    expect(driver).toContain('names the actual sender, company, and job');
    expect(driver).toContain('tap Connect Telegram');
    expect(driver).toContain('tap Refresh status');
  });
});
