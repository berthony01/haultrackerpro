import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DriverConversationInbox } from '@/components/conversations/DriverConversationInbox';
import { RecruiterConversationInbox } from '@/components/conversations/RecruiterConversationInbox';
import { GUIDE_TOPICS } from '@/components/assistant/guidedTopics';

const h = vi.hoisted(() => ({
  driver: null as null | Record<string, unknown>,
  recruiter: null as null | Record<string, unknown>,
  messages: [] as Record<string, unknown>[],
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/components/conversations/DriverJobSearchInvitations', () => ({
  DriverJobSearchInvitations: () => null,
}));
vi.mock('@/hooks/conversations/useConversations', () => ({
  useDriverConversationThreads: () => h.driver,
  useDriverConversationLabels: () => ({ byThread: {}, senderNameByThreadUser: {}, isLoaded: true }),
  useRecruiterConversationThreads: () => h.recruiter,
  useConversationMessages: () => ({
    messages: h.messages, isLoading: false, error: null, refetch: vi.fn(),
  }),
  useRecruiterConversationActions: () => ({
    isBusy: false, actionError: null,
    acceptThread: vi.fn(), declineThread: vi.fn(), replyToThread: vi.fn(), closeThread: vi.fn(),
  }),
  useDriverOpportunityConversation: () => ({
    thread: null, messages: [], isLoading: false, isBusy: false, error: null,
    startConversation: vi.fn(), sendMessage: vi.fn(), closeConversation: vi.fn(),
  }),
  markConversationRead: vi.fn(async () => undefined),
  reportConversationThread: vi.fn(async () => undefined),
  blockConversationThread: vi.fn(async () => undefined),
}));

const thread = (over: Record<string, unknown> = {}) => ({
  id: '11111111-2222-3333-4444-5555555555ab',
  opportunity_id: 'opp-1',
  status: 'active',
  created_at: '2026-12-18T15:30:00Z',
  ...over,
});

Element.prototype.scrollIntoView = vi.fn();
afterEach(() => cleanup());

describe('Conversations premium layout', () => {
  it('driver empty state keeps privacy copy and the opportunities door', () => {
    h.driver = { threads: [], opportunityTitles: {}, unreadByThread: {}, totalUnread: 0, isLoading: false, error: null };
    render(<MemoryRouter><DriverConversationInbox selectedThreadId={null} onSelectedThreadChange={vi.fn()} /></MemoryRouter>);
    expect(screen.getByText('No conversations yet')).toBeTruthy();
    expect(screen.getByText(/private, not public chat/i)).toBeTruthy();
    expect(screen.getByRole('link', { name: /Explore opportunities/i })).toBeTruthy();
  });

  it('driver populated: summary counts, rich cards, search no-match with clear', () => {
    const t1 = thread();
    const t2 = thread({ id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeee01', opportunity_id: null, status: 'requested' });
    h.driver = {
      threads: [t1, t2], opportunityTitles: { 'opp-1': 'Regional Dry Van' },
      unreadByThread: { [t1.id as string]: 2 }, totalUnread: 2, isLoading: false, error: null,
    };
    render(<MemoryRouter><DriverConversationInbox selectedThreadId={null} onSelectedThreadChange={vi.fn()} /></MemoryRouter>);
    expect(screen.getByTestId('driver-inbox-summary')).toBeTruthy();
    expect(screen.getByTestId('driver-inbox-summary').querySelector('[aria-label="2 unread"]')).toBeTruthy();
    expect(screen.getByText(/Regional Dry Van/)).toBeTruthy();
    expect(screen.getByText(/Open conversation with Recruiter/)).toBeTruthy();
    expect(screen.getByText(/Waiting for Recruiter to accept/)).toBeTruthy();
    expect(screen.getByTestId('driver-inbox-unread-total')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search conversations'), { target: { value: 'zzzz' } });
    expect(screen.getByTestId('driver-conversation-no-match')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.getByText(/Regional Dry Van/)).toBeTruthy();
  });

  it('recruiter empty state is premium and keeps the neutral-label privacy line', () => {
    h.recruiter = { threads: [], opportunityTitles: {}, unreadByThread: {}, totalUnread: 0, isLoading: false, error: null, refetch: vi.fn() };
    render(<RecruiterConversationInbox recruiterId="rec-1" canView canReply includeHistory />);
    expect(screen.getByTestId('conversation-empty')).toBeTruthy();
    expect(screen.getByText('No driver conversations yet.')).toBeTruthy();
    expect(screen.getByText(/neutral label/i)).toBeTruthy();
  });

  it('recruiter populated: summary, timestamped bubbles, sticky composer, mobile list hides when selected', () => {
    const t1 = thread({ status: 'active' });
    h.recruiter = {
      threads: [t1], opportunityTitles: { 'opp-1': 'Regional Dry Van' },
      unreadByThread: { [t1.id as string]: 1 }, totalUnread: 1, isLoading: false, error: null, refetch: vi.fn(),
    };
    h.messages = [{
      id: 'm1', thread_id: t1.id, sender_actor_type: 'driver',
      body: 'Fixture message', created_at: '2026-12-18T16:05:00Z',
    }];
    render(<RecruiterConversationInbox recruiterId="rec-1" canView canReply includeHistory selectedThreadId={t1.id as string} onSelectedThreadChange={vi.fn()} />);
    expect(screen.getByTestId('recruiter-inbox-summary')).toBeTruthy();
    expect(screen.getByTestId('conversation-peer-label').textContent).toMatch(/^Driver • /);
    expect(screen.getByTestId('conversation-message-time')).toBeTruthy();
    expect(screen.getByTestId('conversation-composer').className).toContain('sticky');
    expect(screen.getByTestId('conversation-list-pane').className).toContain('hidden');
    expect(screen.getByRole('button', { name: /Back to inbox/i })).toBeTruthy();
    expect(screen.getByTestId('conversation-safety-controls')).toBeTruthy();
  });

  it('recruiter fail-closed and view-only are preserved', () => {
    const t1 = thread();
    h.recruiter = {
      threads: [t1], opportunityTitles: {}, unreadByThread: {}, totalUnread: 0,
      isLoading: false, error: null, refetch: vi.fn(),
    };
    h.messages = [];
    const { rerender } = render(
      <RecruiterConversationInbox recruiterId="rec-1" canView={false} canReply includeHistory />,
    );
    expect(screen.getByTestId('recruiter-conversation-inbox-unavailable')).toBeTruthy();
    expect(screen.queryByTestId('conversation-thread-item')).toBeNull();
    rerender(
      <RecruiterConversationInbox recruiterId="rec-1" canView canReply={false} includeHistory selectedThreadId={t1.id as string} />,
    );
    expect(screen.getByTestId('conversation-view-only')).toBeTruthy();
    expect(screen.queryByTestId('conversation-composer')).toBeNull();
    expect(screen.queryByTestId('conversation-send')).toBeNull();
  });

  it('guided help covers conversations for driver and recruiter', () => {
    const flat = JSON.stringify(GUIDE_TOPICS);
    expect(flat).toContain('Conversations with recruiters');
    expect(flat).toContain('Conversations with drivers');
    expect(flat).toContain('closed archive');
    expect(flat).toContain('neutral label');
    expect(flat).toContain('/conversations?workspace=driver');
    expect(flat).toContain('/conversations?workspace=recruiter');
  });
});
