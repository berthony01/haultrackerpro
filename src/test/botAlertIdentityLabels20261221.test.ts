import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  composeDriverConversationAlertText,
  DRIVER_CONVERSATION_ALERT_TEXT,
  runTelegramDriverConversationDrain,
  safeAlertLabel,
} from '../../supabase/functions/_shared/telegram-driver-conversation-alerts';
import {
  conversationPeerLabel,
  safeConversationLabel,
} from '@/components/conversations/conversationPresentation';

const migration = readFileSync(
  'supabase/migrations/20261222010000_bot_alert_identity_conversation_labels.sql', 'utf8');

describe('A. driver bot alert names sender, company, job', () => {
  it('names Tyler at Apex Vision Group about the job, no body/contact', () => {
    const text = composeDriverConversationAlertText({
      senderName: 'Tyler', companyName: 'Apex Vision Group', opportunityTitle: 'OTR Dry Van Driver',
    });
    expect(text).toContain('New message from Tyler at Apex Vision Group about OTR Dry Van Driver');
    expect(text).toContain('Open your inbox to read and reply');
    expect(text).not.toMatch(/@|555|phone/i);
  });
  it('staff sender name is used as given, never owner-substituted here', () => {
    expect(composeDriverConversationAlertText({
      senderName: 'Maria', companyName: 'Apex Vision Group', opportunityTitle: 'OTR Dry Van Driver',
    })).toContain('from Maria at Apex Vision Group');
  });
  it('fallbacks: company+job, name+job, job only, generic', () => {
    expect(composeDriverConversationAlertText({ companyName: 'Apex Vision Group', opportunityTitle: 'OTR' }))
      .toContain('from Apex Vision Group about OTR');
    expect(composeDriverConversationAlertText({ senderName: 'Tyler', opportunityTitle: 'OTR' }))
      .toContain('from Tyler about OTR');
    expect(composeDriverConversationAlertText({ opportunityTitle: 'OTR Dry Van' }))
      .toContain('New message about OTR Dry Van');
    expect(composeDriverConversationAlertText({})).toBe(DRIVER_CONVERSATION_ALERT_TEXT);
    expect(composeDriverConversationAlertText({ senderName: null, companyName: '', opportunityTitle: undefined }))
      .toBe(DRIVER_CONVERSATION_ALERT_TEXT);
  });
  it('rejects email/phone-shaped labels', () => {
    expect(safeAlertLabel('tyler@apex.example')).toBeNull();
    expect(safeAlertLabel('+1 (555) 010-1234')).toBeNull();
    expect(composeDriverConversationAlertText({
      senderName: 'tyler@apex.example', companyName: '555-010-1234', opportunityTitle: 'OTR',
    })).toContain('New message about OTR');
  });
  it('drain sends named text only to the claimed chat with Open Inbox button', async () => {
    const sent: Array<{ chatId: number; text: string }> = [];
    const result = await runTelegramDriverConversationDrain({
      outbox: {
        claimDriverConversationDeliveries: async () => [{
          deliveryId: 'd1', telegramChatId: 42,
          threadId: '123e4567-e89b-42d3-a456-426614174000',
          senderName: 'Tyler', companyName: 'Apex Vision Group', opportunityTitle: 'OTR Dry Van Driver',
        }],
        markDriverConversationDeliverySent: async () => undefined,
        markDriverConversationDeliveryFailed: async () => undefined,
      },
      gateway: { sendMessage: async (input) => { sent.push(input); return { ok: true, result: { message_id: 7 } }; } },
      appBaseUrl: 'https://haultrackerpro.com',
    });
    expect(result).toEqual({ claimed: 1, sent: 1, failed: 0 });
    expect(sent[0].chatId).toBe(42);
    expect(sent[0].text).toContain('Tyler at Apex Vision Group');
  });
  it('migration: actual sender, own-thread scope, service-role claim only', () => {
    expect(migration).toContain('m.sender_user_id = rp.user_id');
    expect(migration).toContain('t.driver_user_id = auth.uid()');
    expect(migration).toContain('t.driver_user_id = d.recipient_user_id');
    expect(migration).toContain("m.sender_actor_type = 'recruiter'");
    expect(migration).not.toMatch(/recruiter_email|recruiter_phone|company_phone/);
    expect(migration).toContain('GRANT EXECUTE ON FUNCTION public.telegram_claim_driver_conversation_deliveries(integer)');
    expect(migration).toContain('TO service_role');
  });
});

describe('B. conversation labels', () => {
  it('name+company, name only, company only, fallback, contact-shaped rejected', () => {
    expect(conversationPeerLabel({ recruiterName: 'Tyler', companyName: 'Apex Vision Group' }))
      .toBe('Tyler · Apex Vision Group');
    expect(conversationPeerLabel({ recruiterName: 'Tyler' })).toBe('Tyler');
    expect(conversationPeerLabel({ companyName: 'Apex Vision Group' })).toBe('Apex Vision Group');
    expect(conversationPeerLabel({})).toBe('Recruiter');
    expect(conversationPeerLabel({ recruiterName: 'tyler@apex.example', companyName: '555 010 1234' }))
      .toBe('Recruiter');
    expect(safeConversationLabel('  Tyler   Smith ')).toBe('Tyler Smith');
  });
  it('two recruiters same job title are distinct', () => {
    const a = conversationPeerLabel({ recruiterName: 'Tyler', companyName: 'Apex Vision Group' });
    const b = conversationPeerLabel({ recruiterName: 'Sam', companyName: 'Road Co' });
    expect(a).not.toBe(b);
  });
});

describe('Mini App flicker guards', () => {
  const hook = readFileSync('src/hooks/useTelegramMiniAppConnection.ts', 'utf8');
  const page = readFileSync('src/pages/TelegramMiniApp.tsx', 'utf8');
  const conv = readFileSync('src/hooks/conversations/useConversations.ts', 'utf8');
  it('silent recheck and transient error keeps workspace mounted inert', () => {
    expect(hook).toContain('silent');
    expect(page).toContain('inert');
    expect(page).not.toContain(" hidden={connection.phase");
  });
  it('one stable loading title across load and account switch', () => {
    expect(page).not.toContain('Verifying your Telegram connection');
    expect(page).not.toContain('Opening your workspace');
    expect(page.match(/Opening HaulTrackerPro…/g)?.length).toBeGreaterThanOrEqual(3);
  });
  it('poll unchanged-skip in conversation data', () => {
    expect(conv).toContain('sameSnapshot');
  });
});
