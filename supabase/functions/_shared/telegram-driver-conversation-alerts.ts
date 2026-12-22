/** Locked Batch D (Dec 18): driver private Telegram conversation alert.
 * Same thread as web/Mini App inbox. The alert carries NO message body and
 * no contact details. It names the actual sender, company, and job (all
 * already public on the job page) so the thread's own driver knows who
 * wrote without opening it. Recipient, preference and link
 * eligibility are decided in the database claim RPC; this code renders and
 * sends only. Never posts to a group. */

export interface TelegramDriverConversationClaim {
  deliveryId: string;
  telegramChatId: number;
  threadId: string;
  senderName?: string | null;
  companyName?: string | null;
  opportunityTitle?: string | null;
}

export interface TelegramDriverConversationOutbox {
  claimDriverConversationDeliveries(limit: number): Promise<TelegramDriverConversationClaim[]>;
  markDriverConversationDeliverySent(deliveryId: string, telegramMessageId: number | null): Promise<void>;
  markDriverConversationDeliveryFailed(deliveryId: string, errorCode: string): Promise<void>;
}

export interface DriverConversationGateway {
  sendMessage(input: {
    chatId: number;
    text: string;
    buttons?: Array<Array<{ text: string; url: string }>>;
  }): Promise<{ ok: boolean; errorCode?: string; result?: { message_id?: unknown } }>;
}

export const TELEGRAM_DRIVER_CONVERSATION_DRAIN_LIMIT = 10;
export const DRIVER_CONVERSATION_ALERT_TEXT =
  "💬 New message in your HaulTrackerPro inbox. Open your inbox to read and reply. Your contact details stay private until you share them.";

/** Name/company/job only. Rejects email-shaped, phone-shaped, control-char,
 * or overlong values; a profile field that fell back to an email can never
 * reach the alert. */
export function safeAlertLabel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const label = value.trim().replace(/\s+/g, " ");
  if (!label || label.length > 80) return null;
  if (/[\u0000-\u001f\u007f]/.test(label)) return null;
  if (label.includes("@")) return null;
  const digits = label.replace(/\D/g, "");
  if (digits.length >= 7 && /^\+?[\d\s().-]+$/.test(label)) return null;
  return label;
}

export function composeDriverConversationAlertText(claim: {
  senderName?: string | null;
  companyName?: string | null;
  opportunityTitle?: string | null;
}): string {
  const name = safeAlertLabel(claim.senderName);
  const company = safeAlertLabel(claim.companyName);
  const title = safeAlertLabel(claim.opportunityTitle);
  const who = name && company && name.toLowerCase() !== company.toLowerCase()
    ? `${name} at ${company}`
    : name ?? company;
  if (!who && !title) return DRIVER_CONVERSATION_ALERT_TEXT;
  const head = who
    ? `💬 New message from ${who}${title ? ` about ${title}` : ""}.`
    : `💬 New message about ${title}.`;
  return `${head} Open your inbox to read and reply. Your contact details stay private until you share them.`;
}

export function driverInboxUrl(appBaseUrl: string, threadId: string): string {
  const base = appBaseUrl.replace(/\/$/, "");
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(threadId)
    ? `${base}/telegram?view=inbox&thread=${threadId}`
    : `${base}/telegram?view=inbox`;
}

export async function runTelegramDriverConversationDrain(deps: {
  outbox: TelegramDriverConversationOutbox;
  gateway: DriverConversationGateway;
  appBaseUrl: string;
  log?: (event: string, fields?: Record<string, unknown>) => void;
}): Promise<{ claimed: number; sent: number; failed: number }> {
  const log = deps.log ?? (() => {});
  const result = { claimed: 0, sent: 0, failed: 0 };
  let claims: TelegramDriverConversationClaim[];
  try {
    claims = await deps.outbox.claimDriverConversationDeliveries(
      TELEGRAM_DRIVER_CONVERSATION_DRAIN_LIMIT,
    );
  } catch {
    log("driver_conversation_claim_failed");
    return result;
  }
  result.claimed = claims.length;
  for (const claim of claims) {
    let errorCode: string | null = null;
    let messageId: number | null = null;
    try {
      const sent = await deps.gateway.sendMessage({
        chatId: claim.telegramChatId,
        text: composeDriverConversationAlertText(claim),
        buttons: [[{ text: "💬 Open Inbox", url: driverInboxUrl(deps.appBaseUrl, claim.threadId) }]],
      });
      if (!sent.ok) errorCode = sent.errorCode ?? "telegram_gateway_error";
      else {
        const id = sent.result?.message_id;
        messageId = typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : null;
      }
    } catch {
      errorCode = "telegram_gateway_error";
    }
    try {
      if (errorCode === null) {
        await deps.outbox.markDriverConversationDeliverySent(claim.deliveryId, messageId);
        result.sent += 1;
      } else {
        await deps.outbox.markDriverConversationDeliveryFailed(claim.deliveryId, errorCode);
        result.failed += 1;
        log("driver_conversation_send_failed", { code: errorCode });
      }
    } catch {
      log("driver_conversation_mark_failed");
    }
  }
  return result;
}
