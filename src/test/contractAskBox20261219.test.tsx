/**
 * Queue item 5: Contract Ask box + PR #177 (Dec 19, 2026).
 * Synthetic fixture data only. No real contract, message, or account.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ContractAskPanel, ContractClauseAsk } from '@/components/contracts/ContractAskBox';
import {
  canOfferContractAsk,
  contractAuditLabel,
  contractTagLabel,
  stripContractTag,
  type ContractAskLink,
  type ContractAskMessage,
} from '@/lib/contracts/contractAsk';
import { GUIDE_TOPICS } from '@/components/assistant/guidedTopics';

const h = vi.hoisted(() => ({
  tags: { byThread: {} as Record<string, unknown>, byMessage: {} as Record<string, unknown> },
  driver: null as null | Record<string, unknown>,
  recruiter: null as null | Record<string, unknown>,
  messages: [] as Record<string, unknown>[],
}));

vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'user-1' } }) }));
vi.mock('@/hooks/contracts/useContractThreadTags', () => ({
  useContractThreadTags: () => h.tags,
}));
vi.mock('@/hooks/contracts/useContractAsk', () => ({
  useContractAsk: () => ({
    messages: [], audit: [], threadId: null, isLoading: false, error: null,
    isAsking: false, ask: vi.fn(async () => ({ threadId: 't', messageId: 'm' })), refetch: vi.fn(),
  }),
}));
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
  newClientMessageId: () => '00000000-0000-4000-8000-000000000001',
}));

import { DriverConversationInbox } from '@/components/conversations/DriverConversationInbox';
import { RecruiterConversationInbox } from '@/components/conversations/RecruiterConversationInbox';

Element.prototype.scrollIntoView = vi.fn();
afterEach(() => cleanup());

const read = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

const link = (over: Partial<ContractAskLink> = {}): ContractAskLink => ({
  id: 'link-1',
  message_id: 'm1',
  thread_id: '11111111-2222-3333-4444-5555555555ab',
  contract_id: 'contract-1',
  version_id: 'version-2',
  clause_id: 'clause-1',
  application_id: 'app-1',
  kind: 'clause',
  quick_action: 'question',
  clause_type: 'escrow',
  version_number: 2,
  created_by_user_id: 'driver-1',
  created_at: '2026-12-19T15:00:00Z',
  ...over,
});

const message = (over: Partial<ContractAskMessage> = {}): ContractAskMessage => ({
  id: 'm1',
  thread_id: '11111111-2222-3333-4444-5555555555ab',
  sender_actor_type: 'driver',
  body: '[Contract v2 · escrow clause] When is the escrow refunded?',
  created_at: '2026-12-19T15:00:00Z',
  link: link(),
  ...over,
});

function panel(over: Record<string, unknown> = {}) {
  const props = {
    role: 'driver' as const,
    versionNumber: 2,
    messages: [] as ContractAskMessage[],
    audit: [],
    threadId: null,
    conversationsHref: null,
    isLoading: false,
    error: null,
    canAsk: true,
    isAsking: false,
    onAsk: vi.fn(async () => undefined),
    quickActions: null,
    ...over,
  };
  render(<MemoryRouter><ContractAskPanel {...(props as any)} /></MemoryRouter>);
  return props;
}

describe('contract ask helpers', () => {
  it('labels tags, strips the server prefix, and gates expired/view-only', () => {
    expect(contractTagLabel(link())).toBe('Contract v2 · Escrow clause');
    expect(contractTagLabel(link({ clause_type: null, kind: 'quick_action', quick_action: 'approve' })))
      .toBe('Contract v2 · Approved');
    expect(stripContractTag('[Contract v2 · escrow clause] When?')).toBe('When?');
    expect(canOfferContractAsk({ role: 'driver', hasContract: true, contractStatus: 'ai_reviewed', canManageRecruiterContract: true })).toBe(true);
    expect(canOfferContractAsk({ role: 'driver', hasContract: true, contractStatus: 'expired', canManageRecruiterContract: true })).toBe(false);
    expect(canOfferContractAsk({ role: 'recruiter', hasContract: true, contractStatus: 'ai_reviewed', canManageRecruiterContract: false })).toBe(false);
    expect(contractAuditLabel({ action: 'contract_question_asked', metadata: { clause_type: 'escrow' } }))
      .toMatch(/escrow clause/);
  });
});

describe('contract ask panel', () => {
  it('empty state, disclaimer, and sending a summary question', async () => {
    const props = panel();
    expect(screen.getByTestId('contract-ask-empty')).toBeTruthy();
    expect(screen.getByText(/not legal advice/i)).toBeTruthy();
    expect(screen.getByText(/same private conversation/i)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/Ask the recruiter about this contract/i), {
      target: { value: 'When is escrow refunded?' },
    });
    fireEvent.click(screen.getByTestId('contract-ask-send'));
    await waitFor(() => expect(props.onAsk).toHaveBeenCalledWith('When is escrow refunded?'));
  });

  it('populated: tagged messages, audit trail, conversations link, quick actions', () => {
    const quick = {
      canDecide: true, canSign: false, isBusy: false,
      onApprove: vi.fn(), onDecline: vi.fn(), onRequestChange: vi.fn(), onSign: vi.fn(),
    };
    panel({
      messages: [message(), message({
        id: 'm2', sender_actor_type: 'recruiter',
        body: '[Contract v2 · escrow clause] Refunded 45 days after exit.',
        link: link({ id: 'link-2', message_id: 'm2' }),
      })],
      audit: [
        { id: 'a1', action: 'contract_question_asked', actor_role: 'driver', version_id: 'version-2', metadata: { clause_type: 'escrow' }, created_at: '2026-12-19T15:00:00Z' },
        { id: 'a2', action: 'ai_review_completed', actor_role: null, version_id: 'version-2', metadata: {}, created_at: '2026-12-19T14:00:00Z' },
      ],
      threadId: '11111111-2222-3333-4444-5555555555ab',
      conversationsHref: '/conversations?workspace=driver&thread=11111111-2222-3333-4444-5555555555ab',
      quickActions: quick,
    });
    expect(screen.getAllByTestId('contract-ask-tag')[0].textContent).toBe('Contract v2 · Escrow clause');
    expect(screen.getByText('When is the escrow refunded?')).toBeTruthy();
    expect(screen.getByText('Refunded 45 days after exit.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /Open in Conversations/i })).toBeTruthy();
    expect(screen.getByTestId('contract-audit-trail').textContent).toMatch(/Question asked about the escrow clause/);
    fireEvent.change(screen.getByLabelText(/Ask the recruiter about this contract/i), {
      target: { value: 'Cap escrow at $2,500.' },
    });
    fireEvent.click(screen.getByTestId('contract-quick-request-change'));
    expect(quick.onRequestChange).toHaveBeenCalledWith('Cap escrow at $2,500.');
    fireEvent.click(screen.getByTestId('contract-quick-approve'));
    expect(quick.onApprove).toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('contract-quick-decline'));
    expect(quick.onDecline).toHaveBeenCalled();
  });

  it('sign quick action and view-only recruiter state', () => {
    const quick = {
      canDecide: false, canSign: true, isBusy: false,
      onApprove: vi.fn(), onDecline: vi.fn(), onRequestChange: vi.fn(), onSign: vi.fn(),
    };
    panel({ quickActions: quick });
    fireEvent.click(screen.getByTestId('contract-quick-sign'));
    expect(quick.onSign).toHaveBeenCalled();
    cleanup();
    panel({
      role: 'recruiter', canAsk: false,
      askUnavailableReason: 'View only: your access lets you read contract questions, not send them.',
    });
    expect(screen.getByTestId('contract-ask-unavailable')).toBeTruthy();
    expect(screen.queryByTestId('contract-ask-send')).toBeNull();
  });

  it('per-clause ask composer sends a tagged question', async () => {
    const onAsk = vi.fn(async () => undefined);
    render(<ContractClauseAsk clauseType="escrow" canAsk isAsking={false} onAsk={onAsk} />);
    fireEvent.click(screen.getByTestId('contract-clause-ask-open'));
    fireEvent.change(screen.getByLabelText(/Ask about the escrow clause/i), {
      target: { value: 'What can be deducted?' },
    });
    fireEvent.click(screen.getByTestId('contract-clause-ask-send'));
    await waitFor(() => expect(onAsk).toHaveBeenCalledWith('What can be deducted?'));
  });
});

describe('conversations view carries the contract tag', () => {
  const thread = {
    id: '11111111-2222-3333-4444-5555555555ab',
    opportunity_id: 'opp-1', status: 'active', created_at: '2026-12-19T15:00:00Z',
  };
  it('driver inbox badge', () => {
    h.tags = { byThread: { [thread.id]: link() }, byMessage: {} };
    h.driver = {
      threads: [thread], opportunityTitles: { 'opp-1': 'Regional Dry Van' },
      unreadByThread: {}, totalUnread: 0, isLoading: false, error: null,
    };
    render(<MemoryRouter><DriverConversationInbox selectedThreadId={null} onSelectedThreadChange={vi.fn()} /></MemoryRouter>);
    expect(screen.getByTestId('conversation-contract-tag').textContent).toBe('Contract v2 · Escrow clause');
  });
  it('recruiter inbox list, detail, and message badge', () => {
    h.tags = { byThread: { [thread.id]: link() }, byMessage: { m1: link() } };
    h.recruiter = {
      threads: [thread], opportunityTitles: { 'opp-1': 'Regional Dry Van' },
      unreadByThread: {}, totalUnread: 0, isLoading: false, error: null, refetch: vi.fn(),
    };
    h.messages = [{
      id: 'm1', thread_id: thread.id, sender_actor_type: 'driver',
      body: '[Contract v2 · escrow clause] When is the escrow refunded?',
      created_at: '2026-12-19T15:05:00Z',
    }];
    render(<RecruiterConversationInbox recruiterId="rec-1" canView canReply includeHistory selectedThreadId={thread.id} onSelectedThreadChange={vi.fn()} />);
    expect(screen.getAllByTestId('conversation-contract-tag').length).toBeGreaterThanOrEqual(3);
    expect(screen.getByText('When is the escrow refunded?')).toBeTruthy();
  });
});

describe('contract ask server contract (migration)', () => {
  const sql = read('supabase/migrations/20261219120000_contract_ask_box.sql');
  it('tag table follows thread view authority, writes only via RPC', () => {
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS public\.contract_conversation_links/);
    expect(sql).toMatch(/current_user_can_conversation_action\(thread_id, 'view'\)/);
    expect(sql).toMatch(/GRANT SELECT ON public\.contract_conversation_links TO authenticated/);
    expect(sql).not.toMatch(/GRANT (INSERT|UPDATE|DELETE)[^;]*contract_conversation_links/);
  });
  it('RPC binds version, expiry, consent, and both recruiter permissions', () => {
    expect(sql).toMatch(/current_version_id IS DISTINCT FROM _version_id/);
    expect(sql).toMatch(/status IN \('expired', 'archived'\)/);
    expect(sql).toMatch(/_app_status = 'withdrawn'/);
    expect(sql).toMatch(/'contracts_manage'::public\.recruiter_workspace_permission/);
    expect(sql).toMatch(/'conversations_reply'::public\.recruiter_workspace_permission/);
    expect(sql).toMatch(/user_has_blocking_messaging_restriction/);
  });
  it('same thread, audit trail, and bot delivery for the first question', () => {
    expect(sql).toMatch(/opportunity_id = _c\.opportunity_id/);
    expect(sql).toMatch(/'contract_question_asked'/);
    expect(sql).toMatch(/INSERT INTO public\.contract_audit_log/);
    expect(sql).toMatch(/contract_conversation_links l\s*\n?\s*WHERE l\.message_id = m\.id/);
    expect(sql).toMatch(/event_type, metadata\)\s*\n?\s*VALUES \(_thread_id, _uid, _actor, 'requested'/);
  });
  it('no paid AI or legal-advice claim in the ask path', () => {
    const ui = read('src/components/contracts/ContractAskBox.tsx');
    expect(ui).toMatch(/not legal advice/i);
    expect(sql + ui).not.toMatch(/LOVABLE_API_KEY|openai|anthropic/i);
  });
});

describe('guide and Guided Help cover the Ask box', () => {
  it('driver and recruiter topics plus how-to guide', () => {
    const all = GUIDE_TOPICS;
    const text = JSON.stringify(all);
    expect(text).toMatch(/ask the recruiter a question under the summary or any flagged clause/i);
    expect(text).toMatch(/tagged to the contract version or clause/i);
    expect(read('src/pages/HowToUseHaulTrackerPro.tsx')).toMatch(/Ask about the contract/);
    expect(read('src/lib/docs/docsArticles.ts')).toMatch(/tagged to that contract version/);
  });
});
