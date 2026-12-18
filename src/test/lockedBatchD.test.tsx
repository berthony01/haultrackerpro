/**
 * Locked Batch D conversations: mocked end-to-end journey plus contracts.
 * No real accounts, no real Telegram, no message content leaves the mock.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readFileSync } from 'node:fs';
import {
  CONVERSATION_RATE_LIMITS, conversationInAppAllowed, conversationTelegramAllowed,
  isModerationAction, isReportReason, notificationCategory, rateLimitReached,
  totalUnread, unreadBadgeLabel, unreadCount,
} from '@/lib/lockedBatchD';
import { isDriverMiniAppView, miniAppPath, miniAppView, websitePathForMiniApp } from '@/lib/telegramMiniApp';
import {
  DRIVER_CONVERSATION_ALERT_TEXT, driverInboxUrl, runTelegramDriverConversationDrain,
} from '../../supabase/functions/_shared/telegram-driver-conversation-alerts';
import { telegramMiniAppKeyboard } from '../../supabase/functions/_shared/telegram-mini-app-buttons';

const migration = readFileSync('supabase/migrations/20261218080000_locked_batch_d_conversations.sql', 'utf8');
const batchC = readFileSync('supabase/migrations/20261218050000_locked_batch_c.sql', 'utf8');
const read = (p: string) => readFileSync(p, 'utf8');

/* Mocked server: one thread state machine behind the real RPC names. */
const h = vi.hoisted(() => {
  const state = {
    status: 'none' as string,
    messages: [] as Array<{ actor: string; body: string }>,
    lastRead: { driver: 0, recruiter: 0 },
    reports: [] as Array<Record<string, unknown>>,
    blocked: false,
    calls: [] as string[],
  };
  const rpc = vi.fn(async (fn: string, args: Record<string, unknown>) => {
    state.calls.push(fn);
    switch (fn) {
      case 'start_opportunity_conversation':
        if (state.blocked) return { data: null, error: { message: 'blocked' } };
        state.status = 'requested';
        state.messages.push({ actor: 'driver', body: String(args._initial_message) });
        return { data: 'thread-1', error: null };
      case 'accept_conversation_thread':
        state.status = 'active'; return { data: 'active', error: null };
      case 'conversation_post_message':
        if (state.blocked || state.status !== 'active') return { data: null, error: { message: 'closed' } };
        state.messages.push({ actor: state.messages.length % 2 ? 'recruiter' : 'driver', body: String(args._body) });
        return { data: `msg-${state.messages.length}`, error: null };
      case 'conversation_unread_counts': {
        const ws = String(args._workspace) as 'driver' | 'recruiter';
        const counterparty = ws === 'driver' ? 'recruiter' : 'driver';
        const n = state.messages.slice(state.lastRead[ws]).filter((m) => m.actor === counterparty).length;
        return { data: n ? [{ thread_id: 'thread-1', unread_count: n }] : [], error: null };
      }
      case 'conversation_mark_read':
        return { data: new Date().toISOString(), error: null };
      case 'conversation_report_thread':
        state.reports.push(args); return { data: 'report-1', error: null };
      case 'conversation_block_thread':
        state.blocked = true; state.status = 'closed'; return { data: true, error: null };
      case 'close_conversation_thread':
        state.status = 'closed'; return { data: 'closed', error: null };
      default:
        return { data: null, error: { message: `unknown ${fn}` } };
    }
  });
  return { state, rpc };
});
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: h.rpc } }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'driver-1' } }) }));

import {
  blockConversationThread, fetchConversationUnreadCounts, markConversationRead,
  reportConversationThread,
} from '@/hooks/conversations/useConversations';
import { ConversationSafetyControls } from '@/components/conversations/ConversationSafetyControls';

beforeEach(() => {
  h.state.status = 'none'; h.state.messages = []; h.state.reports = [];
  h.state.blocked = false; h.state.calls = []; h.state.lastRead = { driver: 0, recruiter: 0 };
});

describe('Batch C producer verified, not duplicated', () => {
  it('C trigger exists in C migration and D adds no second producer', () => {
    expect(batchC).toContain('trg_c_notify_conversation');
    expect(batchC).toContain("'conversation_message'");
    expect(migration).not.toContain('CREATE TRIGGER trg_c_notify_conversation');
    expect(migration).not.toContain('c_notify_conversation()');
  });
  it('b2_notify respects preferences before consuming dedupe', () => {
    const fn = migration.slice(migration.indexOf('CREATE OR REPLACE FUNCTION public.b2_notify'));
    expect(fn.indexOf('d_in_app_notification_allowed')).toBeLessThan(fn.indexOf('notification_dedupe'));
    expect(migration).toContain('conversation_events boolean NOT NULL DEFAULT true');
    expect(migration).toContain('telegram_enabled boolean NOT NULL DEFAULT true');
    expect(notificationCategory('conversation_message')).toBe('conversation_events');
    expect(conversationInAppAllowed({ in_app_enabled: true, conversation_events: false, telegram_enabled: true })).toBe(false);
    expect(conversationInAppAllowed(null)).toBe(true);
    expect(conversationTelegramAllowed({ in_app_enabled: false, conversation_events: true, telegram_enabled: false })).toBe(false);
    expect(read('src/components/notifications/NotificationPreferencesPanel.tsx')).toContain('np-conversations');
    expect(read('src/components/notifications/NotificationPreferencesPanel.tsx')).toContain('np-telegram');
  });
  it('Telegram outbox rows are skipped when preference is off', () => {
    expect(migration).toContain('trg_d_telegram_pref_alerts');
    expect(migration).toContain('trg_d_telegram_pref_deliveries');
    expect(migration).toContain("'preference_off'");
  });
});

describe('report and block in thread plus admin queue', () => {
  it('reasons, RPCs and tables are server-derived and queue-scoped', () => {
    expect(isReportReason('scam')).toBe(true);
    expect(isReportReason('bogus')).toBe(false);
    for (const s of ['conversation_reports', 'conversation_blocks',
      'conversation_report_thread', 'conversation_block_thread',
      'uq_conversation_reports_open']) expect(migration).toContain(s);
    expect(migration).toContain('No authenticated policy');
    const api = read('supabase/functions/admin-api/index.ts');
    expect(api).toContain('"list-conversation-reports": "moderator"');
    expect(api).toContain('"resolve-conversation-report": "moderator"');
    expect(api).toContain('marketplace_user_restrictions');
    expect(api).not.toContain('select("body")');
    expect(isModerationAction('restrict_messaging')).toBe(true);
    expect(read('src/pages/Admin.tsx')).toContain('AdminConversationReportsPanel');
    expect(read('src/components/conversations/DriverConversationDialog.tsx')).toContain('ConversationSafetyControls');
    expect(read('src/components/conversations/RecruiterConversationInbox.tsx')).toContain('ConversationSafetyControls');
  });
  it('safety controls send report then block through RPCs only', async () => {
    const user = userEvent.setup();
    render(<ConversationSafetyControls threadId="thread-1" viewerActor="driver" />);
    await user.click(screen.getByTestId('conversation-report-open'));
    await user.selectOptions(screen.getByLabelText('Reason'), 'scam');
    await user.click(screen.getByTestId('conversation-report-submit'));
    await waitFor(() => expect(screen.getByText(/Report sent/)).toBeTruthy());
    expect(h.state.reports[0]).toMatchObject({ _thread_id: 'thread-1', _reason: 'scam' });
    await user.click(screen.getByTestId('conversation-block-open'));
    expect(screen.getByText(/cannot message you or start a new conversation/)).toBeTruthy();
    await user.click(screen.getByTestId('conversation-block-submit'));
    await waitFor(() => expect(screen.getByText(/Blocked\. This company/)).toBeTruthy());
    expect(h.state.blocked).toBe(true);
  });
});

describe('server rate limits', () => {
  it('60 messages and 10 threads per hour, triggers on both tables', () => {
    expect(CONVERSATION_RATE_LIMITS).toEqual({ messagesPerHourPerSender: 60, newThreadsPerHourPerInitiator: 10 });
    expect(rateLimitReached(60, 60)).toBe(true);
    expect(rateLimitReached(59, 60)).toBe(false);
    expect(migration).toContain('trg_d_conversation_message_guard');
    expect(migration).toContain('trg_d_conversation_thread_guard');
    expect(migration).toContain('>= 60');
    expect(migration).toContain('>= 10');
    expect(migration).toContain('client_message_id = NEW.client_message_id');
    expect(migration).toContain('d_conversation_pair_blocked');
  });
});

describe('unread badges from last_read_at', () => {
  it('pure unread math counts counterparty only after last read', () => {
    const msgs = [
      { sender_actor_type: 'driver', created_at: '2026-12-18T01:00:00Z' },
      { sender_actor_type: 'recruiter', created_at: '2026-12-18T02:00:00Z' },
      { sender_actor_type: 'recruiter', created_at: '2026-12-18T03:00:00Z' },
    ];
    expect(unreadCount(msgs, 'driver', null)).toBe(2);
    expect(unreadCount(msgs, 'driver', '2026-12-18T02:30:00Z')).toBe(1);
    expect(unreadCount(msgs, 'recruiter', null)).toBe(1);
    expect(totalUnread({ a: 2, b: 3 })).toBe(5);
    expect(unreadBadgeLabel(0)).toBeNull();
    expect(unreadBadgeLabel(120)).toBe('99+');
  });
  it('schema and UI wiring', () => {
    expect(migration).toContain('ADD COLUMN IF NOT EXISTS last_read_at');
    expect(migration).toContain('conversation_mark_read');
    expect(migration).toContain('conversation_unread_counts');
    expect(migration).toContain("payload->>'thread_id'");
    for (const f of ['src/components/conversations/DriverConversationInbox.tsx',
      'src/components/conversations/RecruiterConversationInbox.tsx',
      'src/pages/Conversations.tsx']) {
      expect(read(f)).toContain('unread');
    }
    expect(read('src/pages/Conversations.tsx')).toContain('conversation-door-unread');
  });
});

describe('driver Telegram and Mini App inbox, same thread privacy', () => {
  it('inbox is a driver view inside More, thread deep link preserved', () => {
    expect(isDriverMiniAppView('inbox')).toBe(true);
    expect(miniAppView('?view=inbox')).toBe('inbox');
    const id = '123e4567-e89b-42d3-a456-426614174000';
    expect(miniAppPath('inbox', id)).toBe(`/telegram?view=inbox&thread=${id}`);
    expect(websitePathForMiniApp('inbox')).toBe('/conversations?workspace=driver');
    const ws = read('src/components/telegram/DriverMiniAppWorkspace.tsx');
    expect(ws).toContain('DriverConversationInbox');
    expect(ws).toContain('DRIVER_INBOX_PRIVACY_COPY');
    expect(read('src/components/telegram/MiniAppWorkspace.tsx')).toContain('isActingAsAssistant');
  });
  it('alert carries no body, opens inbox thread, private web_app button', async () => {
    const sent: unknown[] = [];
    const result = await runTelegramDriverConversationDrain({
      outbox: {
        claimDriverConversationDeliveries: async () => [
          { deliveryId: 'd1', telegramChatId: 42, threadId: '123e4567-e89b-42d3-a456-426614174000' },
        ],
        markDriverConversationDeliverySent: async () => {},
        markDriverConversationDeliveryFailed: async () => { throw new Error('must not fail'); },
      },
      gateway: { sendMessage: async (input) => { sent.push(input); return { ok: true, result: { message_id: 7 } }; } },
      appBaseUrl: 'https://haultrackerpro.com',
    });
    expect(result).toEqual({ claimed: 1, sent: 1, failed: 0 });
    expect(DRIVER_CONVERSATION_ALERT_TEXT).not.toContain('recruiter name');
    expect(JSON.stringify(sent)).toContain('view=inbox&thread=123e4567');
    expect(driverInboxUrl('https://haultrackerpro.com/', 'bogus')).toBe('https://haultrackerpro.com/telegram?view=inbox');
    const kb = telegramMiniAppKeyboard(
      [[{ text: 'Open Inbox', url: 'https://haultrackerpro.com/telegram?view=inbox&thread=123e4567-e89b-42d3-a456-426614174000' }]], 42);
    expect(kb[0][0]).toHaveProperty('web_app');
    const groupKb = telegramMiniAppKeyboard(
      [[{ text: 'Open Inbox', url: 'https://haultrackerpro.com/telegram?view=inbox' }]], -1001);
    expect(groupKb[0][0]).not.toHaveProperty('web_app');
    expect(migration).toContain('telegram_driver_conversation_deliveries');
    expect(migration).toContain("NEW.sender_actor_type <> 'recruiter'");
    expect(read('supabase/functions/telegram-poll/index.ts')).toContain('runTelegramDriverConversationDrain');
  });
});

describe('mocked end-to-end journey', () => {
  it('driver starts, recruiter accepts, replies both ways, unread clears, report, block stops messaging', async () => {
    const { supabase } = await import('@/integrations/supabase/client');
    const rpc = supabase.rpc as unknown as (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
    await rpc('start_opportunity_conversation', { _opportunity_id: 'opp-1', _initial_message: 'Interested', _client_message_id: 'c1' });
    expect(h.state.status).toBe('requested');
    expect(await fetchConversationUnreadCounts('recruiter')).toEqual({ 'thread-1': 1 });
    await rpc('accept_conversation_thread', { _thread_id: 'thread-1' });
    await rpc('conversation_post_message', { _thread_id: 'thread-1', _body: 'Reply from recruiter', _client_message_id: 'c2' });
    expect(await fetchConversationUnreadCounts('driver')).toEqual({ 'thread-1': 1 });
    await markConversationRead('thread-1');
    h.state.lastRead.driver = h.state.messages.length;
    expect(await fetchConversationUnreadCounts('driver')).toEqual({});
    await reportConversationThread('thread-1', 'spam', 'mocked');
    expect(h.state.reports).toHaveLength(1);
    await blockConversationThread('thread-1');
    expect(h.state.status).toBe('closed');
    const after = await rpc('conversation_post_message', { _thread_id: 'thread-1', _body: 'again', _client_message_id: 'c3' });
    expect(after.error).toBeTruthy();
    const restart = await rpc('start_opportunity_conversation', { _opportunity_id: 'opp-2', _initial_message: 'again', _client_message_id: 'c4' });
    expect(restart.error).toBeTruthy();
  });
});
