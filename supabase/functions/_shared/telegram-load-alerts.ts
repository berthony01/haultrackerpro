/** Locked Batch A (Dec 18): assigned/status load alerts.
 * Group text is assignment/status only: this module has no pay, expense or
 * net field, so private money cannot leak into a group. The database owns
 * eligibility and recipient resolution; this code only renders and sends.
 * Quiet by default: one alert per assignment/status change, nothing else. */

export interface TelegramLoadAlertClaim {
  alertId: string;
  telegramChatId: number;
  chatKind: "group" | "driver_private" | "safety_private";
  eventType: "assigned" | "status";
  loadReference: string | null;
  pickupLocation: string;
  dropoffLocation: string;
  pickupDate: string;
  status: string;
}

export interface TelegramLoadAlertOutbox {
  claimLoadAlerts(limit: number): Promise<TelegramLoadAlertClaim[]>;
  markLoadAlertSent(alertId: string, telegramMessageId: number | null): Promise<void>;
  markLoadAlertFailed(alertId: string, errorCode: string): Promise<void>;
}

export interface LoadAlertGateway {
  sendMessage(input: {
    chatId: number;
    text: string;
    buttons?: Array<Array<{ text: string; url: string }>>;
  }): Promise<{ ok: boolean; errorCode?: string; result?: { message_id?: unknown } }>;
}

export const TELEGRAM_LOAD_ALERT_DRAIN_LIMIT = 10;

const STATUS_LABEL: Record<string, string> = {
  pending: "Assigned",
  en_route: "On the road",
  completed: "Delivered",
  cancelled: "Cancelled",
};

export function composeLoadAlertText(claim: TelegramLoadAlertClaim): string {
  const ref = claim.loadReference ? ` ${claim.loadReference}` : "";
  const lane = `${claim.pickupLocation} to ${claim.dropoffLocation}`;
  const status = STATUS_LABEL[claim.status] ?? claim.status.replace("_", " ");
  if (claim.eventType === "assigned") {
    if (claim.chatKind === "driver_private") {
      return `🚛 Load${ref} assigned to you: ${lane}, pickup ${claim.pickupDate}. Open Today in the Mini App for details.`;
    }
    if (claim.chatKind === "safety_private") {
      return `🚛 Safety alert: Load${ref} assigned: ${lane}, pickup ${claim.pickupDate}. Status: ${status}.`;
    }
    return `🚛 Load${ref} assigned: ${lane}, pickup ${claim.pickupDate}. Status: ${status}.`;
  }
  return claim.chatKind === "safety_private"
    ? `Safety alert: Load${ref} status: ${status} (${lane}).`
    : `Load${ref} status: ${status} (${lane}).`;
}

export async function runTelegramLoadAlertDrain(deps: {
  outbox: TelegramLoadAlertOutbox;
  gateway: LoadAlertGateway;
  driverTodayUrl: string;
  safetyUrl?: string;
  log?: (event: string, fields?: Record<string, unknown>) => void;
}): Promise<{ claimed: number; sent: number; failed: number }> {
  const log = deps.log ?? (() => {});
  const result = { claimed: 0, sent: 0, failed: 0 };
  let claims: TelegramLoadAlertClaim[];
  try {
    claims = await deps.outbox.claimLoadAlerts(TELEGRAM_LOAD_ALERT_DRAIN_LIMIT);
  } catch {
    log("load_alert_claim_failed");
    return result;
  }
  result.claimed = claims.length;
  for (const claim of claims) {
    let errorCode: string | null = null;
    let messageId: number | null = null;
    try {
      const sent = await deps.gateway.sendMessage({
        chatId: claim.telegramChatId,
        text: composeLoadAlertText(claim),
        ...(claim.chatKind === "driver_private"
          ? { buttons: [[{ text: "🚛 Open Today", url: deps.driverTodayUrl }]] }
          : claim.chatKind === "safety_private" && deps.safetyUrl
            ? { buttons: [[{ text: "🛡️ Open Safety", url: deps.safetyUrl }]] }
            : {}),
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
        await deps.outbox.markLoadAlertSent(claim.alertId, messageId);
        result.sent += 1;
      } else {
        await deps.outbox.markLoadAlertFailed(claim.alertId, errorCode);
        result.failed += 1;
        log("load_alert_send_failed", { code: errorCode });
      }
    } catch {
      log("load_alert_mark_failed");
    }
  }
  return result;
}
