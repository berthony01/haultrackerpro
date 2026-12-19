/**
 * Task 2 (Dec 19, 2026): notification arrival proof/fix.
 * Synthetic labeled data only; no network, no real Telegram, no email.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  composeLoadAlertText, runTelegramLoadAlertDrain,
  type TelegramLoadAlertClaim,
} from '../../supabase/functions/_shared/telegram-load-alerts.ts';
import {
  runTelegramDriverConversationDrain, DRIVER_CONVERSATION_ALERT_TEXT,
} from '../../supabase/functions/_shared/telegram-driver-conversation-alerts.ts';
import { notificationCategory, inAppNotificationAllowed } from '@/lib/notificationCategories';
import { routeForNotification } from '@/lib/notificationRoutes';

const read = (p: string) => readFileSync(p, 'utf8');
const migration = read('supabase/migrations/20261219130000_notification_arrival_task2.sql');
const poll = read('supabase/functions/telegram-poll/index.ts');

const claim = (over: Partial<TelegramLoadAlertClaim> = {}): TelegramLoadAlertClaim => ({
  alertId: 'a1', telegramChatId: -100123, chatKind: 'group', eventType: 'assigned',
  loadReference: 'TEST-NOTIF-1', pickupLocation: 'Houston, TX',
  dropoffLocation: 'Dallas, TX', pickupDate: '2026-12-20', status: 'pending',
  ...over,
});

describe('load alert arrival rendering (group / driver DM / safety DM)', () => {
  it('group text is assignment only, no pay fields exist to leak', () => {
    const text = composeLoadAlertText(claim());
    expect(text).toContain('TEST-NOTIF-1');
    expect(text).not.toMatch(/\$\d|pay|net|expense/i);
  });
  it('driver private and safety private get their own wording', () => {
    expect(composeLoadAlertText(claim({ chatKind: 'driver_private' })))
      .toContain('assigned to you');
    expect(composeLoadAlertText(claim({ chatKind: 'safety_private' })))
      .toContain('Safety alert');
    expect(composeLoadAlertText(claim({ chatKind: 'safety_private', eventType: 'status', status: 'en_route' })))
      .toContain('Safety alert');
  });
  it('drain sends once, marks sent with message id, safety gets Safety button', async () => {
    const sent: any[] = []; const marked: any[] = [];
    const result = await runTelegramLoadAlertDrain({
      outbox: {
        claimLoadAlerts: async () => [claim({ chatKind: 'safety_private', telegramChatId: 42 })],
        markLoadAlertSent: async (id, mid) => { marked.push([id, mid]); },
        markLoadAlertFailed: async () => { throw new Error('must not fail'); },
      },
      gateway: { sendMessage: async (input) => { sent.push(input); return { ok: true, result: { message_id: 7 } }; } },
      driverTodayUrl: 'https://example.test/telegram?view=today',
      safetyUrl: 'https://example.test/safety',
    });
    expect(result).toEqual({ claimed: 1, sent: 1, failed: 0 });
    expect(marked).toEqual([['a1', 7]]);
    expect(sent[0].buttons[0][0].text).toContain('Open Safety');
  });
  it('gateway failure marks failed for backoff retry, never marks sent', async () => {
    const failed: any[] = [];
    const result = await runTelegramLoadAlertDrain({
      outbox: {
        claimLoadAlerts: async () => [claim()],
        markLoadAlertSent: async () => { throw new Error('must not mark sent'); },
        markLoadAlertFailed: async (id, code) => { failed.push([id, code]); },
      },
      gateway: { sendMessage: async () => ({ ok: false, errorCode: 'telegram_bot_api_error' }) },
      driverTodayUrl: 'https://example.test/today',
    });
    expect(result.failed).toBe(1);
    expect(failed).toEqual([['a1', 'telegram_bot_api_error']]);
  });
  it('claim failure is isolated: zero sent, no throw', async () => {
    const result = await runTelegramLoadAlertDrain({
      outbox: {
        claimLoadAlerts: async () => { throw new Error('rpc down'); },
        markLoadAlertSent: async () => {},
        markLoadAlertFailed: async () => {},
      },
      gateway: { sendMessage: async () => ({ ok: true }) },
      driverTodayUrl: 'https://example.test/today',
    });
    expect(result).toEqual({ claimed: 0, sent: 0, failed: 0 });
  });
});

describe('driver conversation DM alert', () => {
  it('carries no message body and no recruiter name', () => {
    expect(DRIVER_CONVERSATION_ALERT_TEXT).not.toMatch(/recruiter|message:/i);
    expect(DRIVER_CONVERSATION_ALERT_TEXT).toContain('inbox');
  });
  it('drain marks sent only after gateway ok', async () => {
    const marked: string[] = [];
    const result = await runTelegramDriverConversationDrain({
      outbox: {
        claimDriverConversationDeliveries: async () => [
          { deliveryId: 'd1', telegramChatId: 42, threadId: '123e4567-e89b-12d3-a456-426614174000' },
        ],
        markDriverConversationDeliverySent: async (id) => { marked.push(id); },
        markDriverConversationDeliveryFailed: async () => { throw new Error('no'); },
      },
      gateway: { sendMessage: async () => ({ ok: true, result: { message_id: 9 } }) },
      appBaseUrl: 'https://example.test',
    });
    expect(result.sent).toBe(1);
    expect(marked).toEqual(['d1']);
  });
});

describe('preference gate / opt-out mirror', () => {
  it('master off silences every family; category off silences only its family', () => {
    expect(inAppNotificationAllowed({ in_app_enabled: false }, 'load_assigned')).toBe(false);
    expect(inAppNotificationAllowed({ in_app_enabled: true, load_events: false }, 'load_assigned')).toBe(false);
    expect(inAppNotificationAllowed({ in_app_enabled: true, load_events: false }, 'conversation_message')).toBe(true);
    expect(notificationCategory('settlement_issued')).toBe('settlement_events');
  });
  it('every family routes somewhere real', () => {
    for (const type of ['load_assigned', 'load_status', 'conversation_message',
      'settlement_issued', 'application_submitted', 'contract_signed',
      'assistant_invited', 'agency_work_item_waiting_on_driver', 'unknown_family']) {
      expect(routeForNotification({ type, payload: {} })).toBeTruthy();
    }
  });
});

describe('Task 2 migration contract', () => {
  it('bell realtime publication is added idempotently', () => {
    expect(migration).toContain('ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications');
    expect(migration).toContain('pg_publication_tables');
  });
  it('stale claims recover and failures back off with caps', () => {
    expect(migration).toContain("a.claimed_at < now() - interval '10 minutes'");
    expect(migration).toContain('make_interval(mins => attempts * attempts)');
    expect(migration).toContain('telegram_reclaim_stale_notification_claims');
    expect(migration).toContain('next_attempt_at IS NULL OR next_attempt_at <= now()');
  });
  it('reminders are claimed, capped, stale-suppressed, pass-2 supersedes pass-1', () => {
    expect(migration).toContain("status = 'suppressed'");
    expect(migration).toContain("r.created_at < now() - interval '7 days'");
    expect(migration).toContain('r2.pass = 2');
    expect(migration).toContain('telegram_lifecycle_reminder_failed');
    expect(migration).toContain('IF _r.id IS NULL THEN RETURN; END IF;');
  });
  it('claim returns real chat_kind and self status changes skip driver alert', () => {
    expect(migration).toContain('SELECT c.id, c.telegram_chat_id, c.chat_kind');
    expect(migration).toContain('_self_status');
    expect(migration).toContain('#variable_conflict use_column');
    expect(migration).toContain('auth.uid() = NEW.user_id');
  });
  it('poller reclaims stale claims and records reminder failures', () => {
    expect(poll).toContain('telegram_reclaim_stale_notification_claims');
    expect(poll).toContain('telegram_lifecycle_reminder_failed');
    expect(poll).toContain('"safety_private" as const');
    expect(poll).not.toContain('telegram_group_card_get", {\n          _telegram_chat_id: chatId,\n        }).catch');
    expect(migration).toContain('retarget group alerts');
  });
});

describe('guide and panel truth', () => {
  it('panel and guide say bell alerts are not copied to email', () => {
    expect(read('src/components/notifications/NotificationPreferencesPanel.tsx'))
      .toContain('Bell alerts are not copied to email');
    expect(read('src/pages/HowToUseHaulTrackerPro.tsx'))
      .toContain('Bell alerts are not copied to email');
    expect(read('src/components/SettingsView.tsx')).not.toContain('Day 2 / Day 7');
  });
});
