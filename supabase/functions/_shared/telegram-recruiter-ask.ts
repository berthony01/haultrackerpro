// Recruiter ask-the-bot: deterministic natural query parsing + driver card.
// Runtime-neutral pure module; the RPC re-authorizes everything.

export type RecruiterAskIntent = "status" | "signed" | "message" | "call";

export interface RecruiterAskQuery {
  intent: RecruiterAskIntent;
  nameQuery: string;
  messageBody: string | null;
}

const cleanName = (raw: string): string =>
  raw.replace(/[?.!,]+$/g, "").replace(/\s+/g, " ").trim().slice(0, 60);

/** Anchored patterns only, so a pasted job post is never eaten as a query. */
export function parseRecruiterAsk(text: unknown): RecruiterAskQuery | null {
  if (typeof text !== "string") return null;
  const t = text.trim();
  if (!t || t.startsWith("/") || t.length > 500) return null;

  let m = /^(?:message|tell|text)\s+([A-Za-z][A-Za-z .'-]{1,59}?)\s*:\s*([\s\S]{1,4000})$/i.exec(t);
  if (m) {
    const nameQuery = cleanName(m[1]);
    const body = m[2].trim();
    if (nameQuery.length >= 2 && body) {
      return { intent: "message", nameQuery, messageBody: body };
    }
    return null;
  }
  m = /^did\s+([A-Za-z][A-Za-z .'-]{1,59}?)\s+sign(?:\s+the\s+contract)?\s*\??$/i.exec(t)
    ?? /^has\s+([A-Za-z][A-Za-z .'-]{1,59}?)\s+signed\s*\??$/i.exec(t);
  if (m) {
    const nameQuery = cleanName(m[1]);
    return nameQuery.length >= 2 ? { intent: "signed", nameQuery, messageBody: null } : null;
  }
  m = /^call\s+([A-Za-z][A-Za-z .'-]{1,59}?)\s*\??$/i.exec(t);
  if (m) {
    const nameQuery = cleanName(m[1]);
    return nameQuery.length >= 2 ? { intent: "call", nameQuery, messageBody: null } : null;
  }
  m = /^what(?:'s| is)\s+([A-Za-z][A-Za-z .'-]{1,59}?)'s\s+status\s*\??$/i.exec(t)
    ?? /^(?:where\s+is|status\s+of|what(?:'s| is)\s+going\s+on\s+with|update\s+on)\s+([A-Za-z][A-Za-z .'-]{1,59}?)(?:\s+in\s+(?:the\s+)?process)?\s*\??$/i.exec(t);
  if (m) {
    const nameQuery = cleanName(m[1]);
    return nameQuery.length >= 2 ? { intent: "status", nameQuery, messageBody: null } : null;
  }
  return null;
}

export interface RecruiterDriverCard {
  application_id: string;
  driver_name: string;
  opportunity_title: string | null;
  application_status: string;
  contract_status: string | null;
  thread_status: string | null;
  last_contact_at: string | null;
  applications_in_workspace: number;
  phone_released: boolean;
  phone: string | null;
  preferred_contact_method: string | null;
  allow_calls: boolean;
  preferred_call_times: string | null;
  follow_up_at: string | null;
}

const STAGE_LABEL: Record<string, string> = {
  new: "New application",
  pending: "Pending review",
  contacted: "Contacted",
  qualified: "Qualified",
  hired: "Hired",
  declined: "Declined",
  rejected: "Declined",
  withdrawn: "Withdrawn",
};

export function driverNextAction(card: RecruiterDriverCard): string {
  if (card.contract_status === "signed") {
    return "Contract signed. Move to onboarding and dispatch setup.";
  }
  if (card.contract_status) {
    return "Contract is out. Follow up so the driver reviews and signs.";
  }
  switch (card.application_status) {
    case "new":
    case "pending":
      return "Review the application, then message or call the driver.";
    case "contacted":
      return "Keep the conversation moving toward qualified.";
    case "qualified":
      return "Send the contract to this driver.";
    case "hired":
      return "Hired. Connect dispatch and the driver group.";
    default:
      return "Open the record for the full history.";
  }
}

export function composeDriverCardText(
  card: RecruiterDriverCard,
  intent: RecruiterAskIntent,
): string {
  const lines: string[] = [];
  if (intent === "signed") {
    const signed = card.contract_status === "signed";
    lines.push(signed
      ? `Yes. ${card.driver_name}'s contract status is ${card.contract_status}.`
      : card.contract_status
        ? `Not yet. ${card.driver_name}'s contract status is ${card.contract_status}.`
        : `No contract sent to ${card.driver_name} yet.`);
  } else {
    lines.push(`${card.driver_name} — ${STAGE_LABEL[card.application_status] ?? card.application_status}`);
  }
  if (card.opportunity_title) lines.push(`Opportunity: ${card.opportunity_title}`);
  if (card.contract_status) lines.push(`Contract: ${card.contract_status}`);
  if (card.last_contact_at) {
    lines.push(`Last contact: ${new Date(card.last_contact_at).toLocaleDateString("en-US")}`);
  }
  if (card.follow_up_at) {
    lines.push(`Follow-up: ${new Date(card.follow_up_at).toLocaleDateString("en-US")}`);
  }
  if (card.applications_in_workspace > 1) {
    lines.push(`Note: ${card.applications_in_workspace} applications from this driver in your workspace.`);
  }
  lines.push(`Next: ${driverNextAction(card)}`);
  if (intent === "call" && (!card.phone_released || !card.allow_calls)) {
    lines.push("Call not placed: the driver has not released their number for calls, or opted out. No number is shown. Message the driver in HaulTrackerPro instead.");
  } else if (!card.phone_released) {
    lines.push("Phone: not released by the driver.");
  } else if (!card.allow_calls) {
    lines.push("Phone released, but the driver opted out of calls. Message instead.");
  } else if (card.preferred_call_times) {
    lines.push(`Best call time: ${card.preferred_call_times}`);
  }
  return lines.join("\n");
}
