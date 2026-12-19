// Group-first load lifecycle (Bert lock, Dec 18 2026).
// Pure logic only: stage machine, card rendering, reminder due rules,
// document-kind guessing, and role-door discovery. The database RPC owns
// authorization; nothing here grants access or trusts a self-declared role.

export type LifecycleStage =
  | "awaiting_accept" | "accepted" | "en_route" | "arrived_pickup"
  | "loaded" | "arrived_delivery" | "delivered" | "pod_uploaded"
  | "rejected" | "cancelled";

export type LifecycleAction =
  | "accept" | "reject" | "cancel" | "en_route" | "arrived_pickup"
  | "loaded" | "arrived_delivery" | "delivered" | "upload_pod" | "status";

export const STAGE_LABEL: Record<LifecycleStage, string> = {
  awaiting_accept: "Waiting for driver to accept",
  accepted: "Accepted",
  en_route: "En route",
  arrived_pickup: "Arrived at pickup",
  loaded: "Loaded",
  arrived_delivery: "Arrived at delivery",
  delivered: "Delivered",
  pod_uploaded: "Delivered, POD uploaded",
  rejected: "Rejected by driver",
  cancelled: "Cancelled",
};

/** Driver actions allowed from each stage. Accept is NOT en route. */
export const DRIVER_NEXT: Partial<Record<LifecycleStage, LifecycleAction[]>> = {
  awaiting_accept: ["accept", "reject"],
  accepted: ["en_route"],
  en_route: ["arrived_pickup"],
  arrived_pickup: ["loaded"],
  loaded: ["arrived_delivery"],
  arrived_delivery: ["delivered"],
  delivered: ["upload_pod"],
};

export const ACTION_LABEL: Record<LifecycleAction, string> = {
  accept: "Accept load",
  reject: "Reject load",
  cancel: "Cancel load",
  en_route: "En Route",
  arrived_pickup: "Arrived Pickup",
  loaded: "Loaded",
  arrived_delivery: "Arrived Delivery",
  delivered: "Delivered",
  upload_pod: "Upload POD",
  status: "My Load",
};

export function nextStage(stage: LifecycleStage, action: LifecycleAction): LifecycleStage | null {
  if (action === "cancel") {
    return ["rejected", "cancelled", "delivered", "pod_uploaded"].includes(stage) ? null : "cancelled";
  }
  if (!(DRIVER_NEXT[stage] ?? []).includes(action)) return null;
  switch (action) {
    case "accept": return "accepted";
    case "reject": return "rejected";
    case "en_route": return "en_route";
    case "arrived_pickup": return "arrived_pickup";
    case "loaded": return "loaded";
    case "arrived_delivery": return "arrived_delivery";
    case "delivered": return "delivered";
    case "upload_pod": return "pod_uploaded";
    default: return null;
  }
}

/** Canonical loads.status that mirrors a lifecycle stage. */
export function mirrorStatus(stage: LifecycleStage): "pending" | "en_route" | "completed" | "cancelled" {
  if (stage === "cancelled" || stage === "rejected") return "cancelled";
  if (stage === "delivered" || stage === "pod_uploaded") return "completed";
  if (stage === "awaiting_accept" || stage === "accepted") return "pending";
  return "en_route";
}

const ACTION_CODE: Record<LifecycleAction, string> = {
  accept: "a", reject: "r", cancel: "c", en_route: "e", arrived_pickup: "p",
  loaded: "l", arrived_delivery: "d", delivered: "v", upload_pod: "u", status: "s",
};
const CODE_ACTION = Object.fromEntries(
  Object.entries(ACTION_CODE).map(([a, c]) => [c, a as LifecycleAction]),
) as Record<string, LifecycleAction>;

export function composeLifecycleData(action: LifecycleAction, loadId: string): string | null {
  if (!/^[0-9a-f-]{36}$/i.test(loadId)) return null;
  return `lc1:${ACTION_CODE[action]}:${loadId}`;
}
export function isLifecycleCallbackData(data: unknown): boolean {
  return typeof data === "string" && data.startsWith("lc1:");
}
export function parseLifecycleData(data: unknown): { action: LifecycleAction; loadId: string } | null {
  if (typeof data !== "string") return null;
  const m = /^lc1:([a-z]):([0-9a-f-]{36})$/i.exec(data);
  if (!m || !CODE_ACTION[m[1]]) return null;
  return { action: CODE_ACTION[m[1]], loadId: m[2] };
}

export interface LifecycleCardLoad {
  id: string;
  reference: string | null;
  driverName: string | null;
  pickup: string;
  dropoff: string;
  pickupDate: string | null;
  deliveryDate: string | null;
  stage: LifecycleStage;
}

/** Group card. Never includes pay, expenses, or net (private money). */
export function lifecycleCardText(load: LifecycleCardLoad, heading?: string): string {
  const lines = [
    heading ?? "Active load",
    `Load ${load.reference ?? ""}`.trim(),
    load.driverName ? `Driver: ${load.driverName}` : null,
    `Pickup: ${load.pickup}${load.pickupDate ? ` · ${load.pickupDate}` : ""}`,
    `Delivery: ${load.dropoff}${load.deliveryDate ? ` · ${load.deliveryDate}` : ""}`,
    `Status: ${STAGE_LABEL[load.stage]}`,
  ].filter(Boolean);
  if (load.stage === "awaiting_accept") lines.push("Driver: tap Accept load or Reject load.");
  if (load.stage === "delivered") lines.push("Driver: drop the POD picture in this group, or tap Upload POD.");
  return lines.join("\n");
}

export interface LifecycleButton { text: string; callbackData: string }

/** Buttons for the card. Dispatcher Cancel is added by the caller only
 *  after the database confirms dispatch permission for the viewer lane;
 *  the RPC re-checks on every tap regardless. */
export function lifecycleButtons(load: LifecycleCardLoad, includeCancel: boolean): LifecycleButton[][] {
  const rows: LifecycleButton[][] = [];
  const driver = (DRIVER_NEXT[load.stage] ?? [])
    .filter((a) => a !== "upload_pod")
    .map((a) => ({ text: ACTION_LABEL[a], callbackData: composeLifecycleData(a, load.id) ?? "" }))
    .filter((b) => b.callbackData);
  if (driver.length) rows.push(driver);
  const extra: LifecycleButton[] = [];
  if (load.stage === "delivered") {
    const u = composeLifecycleData("upload_pod", load.id);
    if (u) extra.push({ text: ACTION_LABEL.upload_pod, callbackData: u });
  }
  if (includeCancel && nextStage(load.stage, "cancel")) {
    const c = composeLifecycleData("cancel", load.id);
    if (c) extra.push({ text: ACTION_LABEL.cancel, callbackData: c });
  }
  if (extra.length) rows.push(extra);
  return rows;
}

/** Plain words a driver can type in the group to bring the card back. */
export function lifecycleTextIntent(text: string | null): LifecycleAction | null {
  if (!text) return null;
  const t = text.trim().toLowerCase().replace(/@haultrackerbot$/, "").trim();
  if (t === "/status" || t === "status" || t === "my load" || t === "/myload") return "status";
  if (t === "arrived" || t === "i arrived" || t === "arrived pickup" || t === "at pickup") return "arrived_pickup";
  if (t === "arrived delivery" || t === "at delivery" || t === "arrived at delivery") return "arrived_delivery";
  if (t === "loaded") return "loaded";
  if (t === "en route" || t === "rolling" || t === "on my way") return "en_route";
  if (t === "delivered" || t === "empty") return "delivered";
  if (t === "accept" || t === "accepted") return "accept";
  return null;
}

export type DocumentKind = "bol" | "pod" | "rate_confirmation" | "other";

/** Guess from caption/stage. Ambiguous returns null so the bot asks. */
export function guessDocumentKind(caption: string | null, stage: LifecycleStage): DocumentKind | null {
  const c = (caption ?? "").toLowerCase();
  if (/\b(pod|proof of delivery|delivery receipt|signed bol)\b/.test(c)) return "pod";
  if (/\b(bol|bill of lading)\b/.test(c)) return "bol";
  if (/\b(rate con|rate confirmation)\b/.test(c)) return "rate_confirmation";
  if (stage === "delivered" || stage === "arrived_delivery") return "pod";
  if (stage === "arrived_pickup" || stage === "loaded") return "bol";
  return null;
}

export type ReminderKind =
  | "awaiting_accept" | "pickup_approaching" | "delivery_overdue" | "pod_missing";

export interface ReminderInput {
  stage: LifecycleStage;
  createdAt: string;
  pickupDate: string | null;   // YYYY-MM-DD
  deliveryDate: string | null; // YYYY-MM-DD
  deliveredAt: string | null;
  now: Date;
}

/** Appointment-based reminders. Returns kinds due now; the caller dedupes
 *  per load+kind and escalates to dispatch exceptions on the second pass.
 *  Dates carry no appointment time, so day anchors use 12:00 UTC and the
 *  copy says "check ETA", never guessing completion or cancellation. */
export function dueReminders(input: ReminderInput): ReminderKind[] {
  const due: ReminderKind[] = [];
  const now = input.now.getTime();
  const dayAnchor = (d: string | null, addDays = 0) => {
    if (!d || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
    return Date.parse(`${d}T12:00:00Z`) + addDays * 86_400_000;
  };
  if (input.stage === "awaiting_accept" && now - Date.parse(input.createdAt) >= 15 * 60_000) {
    due.push("awaiting_accept");
  }
  const pickup = dayAnchor(input.pickupDate);
  if (pickup !== null && now >= pickup - 2 * 3_600_000 &&
      ["awaiting_accept", "accepted", "en_route"].includes(input.stage)) {
    due.push("pickup_approaching");
  }
  const delivery = dayAnchor(input.deliveryDate, 1);
  if (delivery !== null && now >= delivery &&
      !["delivered", "pod_uploaded", "rejected", "cancelled"].includes(input.stage)) {
    due.push("delivery_overdue");
  }
  if (input.stage === "delivered" && input.deliveredAt &&
      now - Date.parse(input.deliveredAt) >= 4 * 3_600_000) {
    due.push("pod_missing");
  }
  return due;
}

export const REMINDER_TEXT: Record<ReminderKind, string> = {
  awaiting_accept: "Reminder: this load is still waiting for the driver to accept. Driver, tap Accept load or Reject load. Dispatch, please check in if there is no answer.",
  pickup_approaching: "Pickup is coming up and arrival is not marked yet. Driver, what is your ETA? Tap Arrived Pickup when you get there. Dispatch, please double-check the ETA.",
  delivery_overdue: "Delivery time has passed and delivered is not marked yet. Driver, update the status below. Dispatch, please check on this load. Nothing was auto-completed or cancelled.",
  pod_missing: "This load is delivered but the POD is still missing. Driver, drop the POD picture in this group.",
};

// ── First-access role discovery ─────────────────────────────────────────────
// Doors come ONLY from granted capabilities/permissions resolved server-side.
// A person never picks their own role in the bot.

export type RoleDoor = "driver" | "dispatcher" | "recruiter" | "safety" | "assistant" | "agency";

export interface GrantedAccess {
  driver: boolean;
  dispatcher: boolean;   // loads_dispatch in some workspace
  recruiter: boolean;    // can manage opportunities / recruiter workspace
  safety: boolean;       // safety preset: view/status/alerts/documents, no pay
  assistant: boolean;    // active driver-granted assistant scopes
  agency: boolean;       // agency workspace owner/member
}

export function roleDoors(access: GrantedAccess): RoleDoor[] {
  const doors: RoleDoor[] = [];
  if (access.driver) doors.push("driver");
  if (access.dispatcher) doors.push("dispatcher");
  if (access.recruiter) doors.push("recruiter");
  if (access.safety) doors.push("safety");
  if (access.assistant) doors.push("assistant");
  if (access.agency) doors.push("agency");
  return doors;
}

export const DOOR_LABEL: Record<RoleDoor, string> = {
  driver: "🚛 Driver",
  dispatcher: "🧭 Dispatcher",
  recruiter: "📋 Recruiter",
  safety: "🛡️ Safety",
  assistant: "🤝 Assistant",
  agency: "🏢 Agency",
};

export const DOOR_PATH: Record<RoleDoor, string> = {
  driver: "/telegram?view=today",
  dispatcher: "/telegram?view=dispatch",
  recruiter: "/telegram?view=opportunities",
  safety: "/safety",
  assistant: "/telegram?view=assistant",
  agency: "/agency",
};

export function roleDiscoveryText(doors: RoleDoor[]): string {
  if (doors.length === 0) {
    return "Your HaulTrackerPro account is connected, but no workspace door is granted yet.\n\nDoors follow your account and team permissions. A driver door comes with your driver account. Dispatcher and safety doors come from a company invite. Assistant access comes only when a driver grants it. Agency comes with an agency workspace.\n\nOpen HaulTrackerPro to finish setup or accept an invite, then send /menu here.";
  }
  const names = doors.map((d) => DOOR_LABEL[d].replace(/^\S+\s/, "")).join(", ");
  return doors.length === 1
    ? `Your granted door: ${names}. Tap below to open it. Access follows your HaulTrackerPro account permissions, not a role you pick here.`
    : `Your granted doors: ${names}. Tap the one you want to work in. You can switch any time with /menu. Access follows your HaulTrackerPro account permissions, not a role you pick here.`;
}

export const UNLINKED_TEXT =
  "Welcome to HaulTrackerPro.\n\nFirst, link your account. The bot never asks you to pick a role and never trusts a self-declared one.\n\n1. Tap Create account / Sign in and sign in, or create your account.\n2. Finish account setup, or accept the invite your company or driver sent you.\n3. Tap Connect this Telegram account.\n\nAfter that, send /menu. You will see only the doors granted to your account: driver, dispatcher, recruiter, safety, assistant, or agency. You can also connect from haultrackerpro.com: Settings > Connect Telegram.";

// ── Recruiter opportunity format guidance ────────────────────────────────────
export const OPPORTUNITY_GUIDANCE_TEXT = [
  "Ready. Paste or forward the job post as one message. No command needed.",
  "",
  "Strong posts include: exact pay (not a range), accessorials (detention, layover, extra stops), home time, equipment, hiring area, route type, CDL/experience. Benefits are optional but help.",
  "",
  "Example: CDL-A Regional Dry Van, Dallas TX hiring area, $0.65/mile all miles, detention $25/hr after 2 hrs, home weekly, 2,400 mi/week, 1 year experience.",
  "",
  "I extract the details and show a driver preview. Nothing publishes until essentials are complete and you confirm.",
].join("\n");

const ESSENTIALS: { label: string; keys: string[] }[] = [
  { label: "exact pay", keys: ["cpm", "percentage_pay", "flat_weekly_pay"] },
  { label: "home time", keys: ["home_time"] },
  { label: "equipment/trailer", keys: ["trailer_type"] },
  { label: "hiring area", keys: ["hiring_city", "hiring_state", "hiring_states"] },
  { label: "route type", keys: ["route_type"] },
  { label: "title", keys: ["title"] },
];
const present = (v: unknown) => v !== null && v !== undefined && !(typeof v === "string" && !v.trim()) && !(Array.isArray(v) && v.length === 0);

export function opportunityMissingEssentials(record: Record<string, unknown>): string[] {
  return ESSENTIALS.filter((e) => !e.keys.some((k) => present(record[k]))).map((e) => e.label);
}
export function opportunityBaitRange(record: Record<string, unknown>): boolean {
  const text = ["cpm", "percentage_pay", "flat_weekly_pay", "estimated_weekly_gross", "description"]
    .map((k) => typeof record[k] === "string" ? record[k] as string : "").join(" ");
  return /\bup to\b|\$?\d[\d,.]*\s*(?:-|–|to)\s*\$?\d/i.test(text);
}
export function opportunityStrength(record: Record<string, unknown>): string {
  const missing = opportunityMissingEssentials(record);
  const extras = ["description", "requirements", "min_years_experience", "required_cdl_class", "estimated_weekly_miles"]
    .filter((k) => present(record[k])).length;
  if (missing.length === 0 && extras >= 3 && !opportunityBaitRange(record)) return "Strong";
  if (missing.length <= 1) return "Almost ready";
  return "Needs essentials";
}

// ── Sequential missing-essential Q&A ────────────────────────────────────────
export type EssentialField =
  | "exact_pay" | "home_time" | "trailer_type" | "hiring_area" | "route_type" | "title";

const ESSENTIAL_FIELD_BY_LABEL: Record<string, EssentialField> = {
  "exact pay": "exact_pay",
  "home time": "home_time",
  "equipment/trailer": "trailer_type",
  "hiring area": "hiring_area",
  "route type": "route_type",
  "title": "title",
};

export function nextEssentialField(record: Record<string, unknown>): EssentialField | null {
  // Skipped essentials are recorded on the draft payload so Skip advances
  // to the NEXT question instead of looping back to the same one. The
  // field stays missing for strength/review copy; it is only not re-asked.
  const skipped = new Set(
    Array.isArray(record._skipped_essentials)
      ? record._skipped_essentials.filter((v): v is string => typeof v === "string")
      : [],
  );
  for (const label of opportunityMissingEssentials(record)) {
    const field = ESSENTIAL_FIELD_BY_LABEL[label];
    if (field && !skipped.has(field)) return field;
  }
  return null;
}

export const ESSENTIAL_PROMPTS: Record<EssentialField, string> = {
  exact_pay: "One thing at a time. What is the exact pay? Example: 0.65/mile, 30%, or $1,800/week. Exact pay, not a range.",
  home_time: "What is the home time? Example: home weekly, home weekends, or out 2 weeks.",
  trailer_type: "What equipment or trailer? Example: Dry Van, Reefer, Flatbed.",
  hiring_area: "What is the hiring area? Example: Dallas, TX.",
  route_type: "What route type? Example: Regional, OTR, Local, Dedicated.",
  title: "What title should drivers see? Example: CDL-A Regional Dry Van.",
};
