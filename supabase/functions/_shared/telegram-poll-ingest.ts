// Phase TG-2D — Telegram polling intake orchestration.
//
// Runtime-neutral (no Deno globals, no HTTP, no URL imports). The real Edge
// Function and the Vitest suite drive the SAME orchestration through this
// file — tests must not fork a separate flow.
//
// Correctness contract (see the TG-2D candidate migration for the DB half):
//   * exactly one poller runs at a time, serialised by a database lease;
//   * an update's cursor position advances ONLY after that update holds a
//     terminal receipt, so nothing is ever silently skipped;
//   * user-facing Telegram feedback is best-effort and can never influence
//     cursor correctness;
//   * no raw update JSON, message text, or link token is ever logged or
//     returned.

// TG-G1C. Dispatch-group review wiring. Every branch below is gated by the
// compile-time `TGG1B_DISPATCH_GROUP_REVIEW_ENABLED = false`; with it off the
// classification, RPCs, sends, receipts and cursor are unchanged.
import {
  DISPATCH_REVIEW_ACTION_RESULT_CODES,
  DISPATCH_REVIEW_ANSWERS,
  TGG1B_DISPATCH_GROUP_REVIEW_ENABLED,
  TELEGRAM_SINGLE_LOAD_QA_ENABLED,
  TELEGRAM_GENQA_GROUP_ACCEPTANCE_ENABLED, TELEGRAM_GENQA_CHAT_ID,
  genQaActive, isGenQaCommand, guardGenQaDelivery, dispatchModesConflict,
  singleLoadQaActive,
  isSingleLoadQaCommand,
  guardSingleLoadQaDelivery,
  isDispatchReviewCallbackData,
  parseDispatchReviewData,
  processDispatchDelivery,
  type DispatchDeliveryFailure,
  type DispatchDeliveryLedger,
  type DispatchIntakeResultCode,
  type DispatchReviewAction,
  type DispatchReviewActionResultCode,
} from "./telegram-dispatch-group-review.ts";
import {
  parseDispatchMessageCandidate,
  parseDispatchStatusReportCommand,
  type DispatchTargetStatus,
} from "./telegram-dispatch-group-proposals.ts";
import {
  DROP_LOAD_ANSWERS,
  composeDropLoadReviewCard,
  dropLoadReviewButtons,
  dropLoadUndoButtons,
  extractDropLoadCommand,
  isDetectedDispatchFormat,
  isDropLoadCallbackData,
  parseDropLoadData,
  parseDropLoadText,
  type DropLoadAction,
  type DropLoadResultCode,
  type ParsedDropLoad,
} from "./telegram-drop-load.ts";
import {
  isLifecycleCallbackData, lifecycleTextIntent, parseLifecycleData,
  type LifecycleAction,
} from "./telegram-load-lifecycle.ts";
import {
  parseRecruiterAsk, type RecruiterAskQuery,
} from "./telegram-recruiter-ask.ts";

export type LifecycleResultCode =
  | "lifecycle_card" | "lifecycle_updated" | "lifecycle_denied"
  | "lifecycle_unmapped" | "lifecycle_no_active_load" | "lifecycle_wrong_stage"
  | "document_attached" | "document_needs_kind" | "document_duplicate"
  | "document_already_handled";
export const TELEGRAM_STATUS_ACK = {
  pinnedRefreshed: "Status updated. The pinned Active Load card is refreshed.",
  pinnedPosted: "Status updated. A new Active Load card is posted and pinned.",
  postedNotPinned: "Status updated. A new Active Load card is posted, but I could not pin it.",
  posted: "Status updated. A new Active Load card is posted.",
  refreshed: "Status updated. The Active Load card is refreshed.",
  refreshedNotPinned: "Status updated. The Active Load card is refreshed, but I could not pin it.",
  noActiveLoad: "Status checked. No active load in this group right now.",
  refreshFailed: "Status checked, but I could not refresh the Active Load card. Try /status again.",
} as const;
export const LIFECYCLE_ANSWERS: Record<LifecycleResultCode, string> = {
  lifecycle_card: "Active load below.",
  lifecycle_updated: "Load updated.",
  lifecycle_denied: "That action is not available for your account in this group.",
  lifecycle_unmapped: "This group is not connected to a driver yet.",
  lifecycle_no_active_load: "No active load in this group right now.",
  lifecycle_wrong_stage: "That step is not next for this load. Current card below.",
  document_attached: "Document attached to the load.",
  document_needs_kind: "What is this document?",
  document_duplicate: "That document is already attached.",
  document_already_handled: "That document was already handled.",
};

export type TelegramIgnoredResultCode =
  | "non_private_message"
  | "non_start_message"
  | "invalid_start_command"
  | "invalid_update_shape";

export type TelegramStartResultCode = "link_success" | "link_rejected";

/** Phase TG-2F-C — dispatch group `/bind` terminal outcomes. */
export type TelegramBindResultCode = "bind_success" | "bind_rejected";

/** Phase RB-1A / RB-1B — private-chat read-only menu/status terminal
 *  outcomes. RB-1B adds the driver, multi-capability and linked-unsupported
 *  outcomes; the three RB-1A codes keep their exact meaning. */
export type TelegramMenuResultCode =
  | "menu_recruiter"
  | "menu_linked_no_workspace"
  | "menu_unlinked"
  | "menu_driver"
  | "menu_multi_role"
  | "menu_linked_unsupported";

export const TELEGRAM_MENU_RESULT_CODES: readonly TelegramMenuResultCode[] = [
  "menu_recruiter",
  "menu_linked_no_workspace",
  "menu_unlinked",
  "menu_driver",
  "menu_multi_role",
  "menu_linked_unsupported",
];

export function isMenuResultCode(code: TelegramResultCode): code is TelegramMenuResultCode {
  return (TELEGRAM_MENU_RESULT_CODES as readonly string[]).includes(code);
}

/** RB-1B. Which bare private command produced a menu update. Used ONLY to
 *  choose copy in the adapter — never to widen data access or authority. */
export type TelegramMenuCommand = "start" | "menu" | "status" | "help" | "dispatch";

/** Phase RB-2B — private-chat Accept / Pass button terminal outcomes. The
 *  database owns every one of these; the orchestrator only transports them. */
export type TelegramConversationActionResultCode =
  | "conversation_accepted"
  | "conversation_passed"
  | "conversation_already_handled"
  | "conversation_action_unavailable"
  | "conversation_action_denied"
  | "conversation_action_invalid";

export const TELEGRAM_CONVERSATION_ACTION_RESULT_CODES:
  readonly TelegramConversationActionResultCode[] = [
    "conversation_accepted",
    "conversation_passed",
    "conversation_already_handled",
    "conversation_action_unavailable",
    "conversation_action_denied",
    "conversation_action_invalid",
  ];

/** Phase RB-2C — private-chat recruiter reply terminal outcomes. The database
 *  owns every one of these; the orchestrator only transports them. */
export type TelegramConversationReplyResultCode =
  | "conversation_reply_sent"
  | "conversation_reply_denied"
  | "conversation_reply_unavailable"
  | "conversation_reply_invalid"
  | "conversation_reply_unroutable";

export const TELEGRAM_CONVERSATION_REPLY_RESULT_CODES:
  readonly TelegramConversationReplyResultCode[] = [
    "conversation_reply_sent",
    "conversation_reply_denied",
    "conversation_reply_unavailable",
    "conversation_reply_invalid",
    "conversation_reply_unroutable",
  ];

export function isConversationReplyResultCode(
  code: TelegramResultCode,
): code is TelegramConversationReplyResultCode {
  return (TELEGRAM_CONVERSATION_REPLY_RESULT_CODES as readonly string[]).includes(code);
}

/** RB-2C. Bounded, privacy-safe acknowledgements. One fixed string per
 *  terminal outcome — never an error detail, a driver name, a thread id or any
 *  workspace data. */
export const TELEGRAM_CONVERSATION_REPLY_ANSWERS: Record<
  TelegramConversationReplyResultCode,
  string
> = {
  conversation_reply_sent: "Sent to the driver in HaulTrackerPro.",
  conversation_reply_denied: "You can't message this conversation.",
  conversation_reply_unavailable:
    "This conversation isn't open for messages. Accept it in HaulTrackerPro first.",
  conversation_reply_invalid: "That message couldn't be sent. Keep it to plain text under 4000 characters.",
  conversation_reply_unroutable:
    "To message a driver, reply directly to that conversation alert.",
};

/** Phase RB-3A — recruiter text Quick Post terminal outcomes. The database
 *  owns every one of these; the orchestrator only transports them. */
export type TelegramQuickPostResultCode =
  | "quick_post_started"
  | "quick_post_denied"
  | "quick_post_unavailable"
  | "quick_post_source_reserved"
  | "quick_post_source_rejected"
  | "quick_post_created"
  | "quick_post_already_completed"
  | "quick_post_create_blocked"
  | "quick_post_cancelled"
  | "quick_post_restarted"
  | "quick_post_review_refreshed"
  | "quick_post_action_invalid"
  | "quick_post_action_denied"
  | "quick_post_action_unavailable";

export const TELEGRAM_QUICK_POST_RESULT_CODES:
  readonly TelegramQuickPostResultCode[] = [
    "quick_post_started",
    "quick_post_denied",
    "quick_post_unavailable",
    "quick_post_source_reserved",
    "quick_post_source_rejected",
    "quick_post_created",
    "quick_post_already_completed",
    "quick_post_create_blocked",
    "quick_post_cancelled",
    "quick_post_restarted",
    "quick_post_review_refreshed",
    "quick_post_action_invalid",
    "quick_post_action_denied",
    "quick_post_action_unavailable",
  ];

export function isQuickPostResultCode(
  code: TelegramResultCode,
): code is TelegramQuickPostResultCode {
  return (TELEGRAM_QUICK_POST_RESULT_CODES as readonly string[]).includes(code);
}

/** RB-3A. Bounded, privacy-safe replies. One fixed string per terminal
 *  outcome — never an error detail, a provider message, a workspace name or
 *  any extracted content. */
export const TELEGRAM_QUICK_POST_ANSWERS: Record<
  TelegramQuickPostResultCode,
  string
> = {
  quick_post_started:
    "Paste the full job post as one plain-text message and I'll turn it into a draft opportunity for your review.",
  quick_post_denied: "Quick Post isn't available for this chat.",
  quick_post_unavailable:
    "No single recruiter workspace with posting access was found for your account. Post from HaulTrackerPro instead.",
  quick_post_source_reserved: "Reading that job post…",
  quick_post_source_rejected:
    "That couldn't be used. Send the full job post as one plain-text message between 30 and 8000 characters.",
  quick_post_created: "Draft opportunity created in HaulTrackerPro.",
  quick_post_already_completed: "That draft was already posted.",
  quick_post_create_blocked:
    "That couldn't be created. Open HaulTrackerPro to finish this opportunity.",
  quick_post_cancelled: "Quick Post cancelled. Nothing was created.",
  quick_post_restarted: "Starting over. Paste the job post as one plain-text message.",
  // RB-3B-B. Read-only re-render of the current draft after a web edit.
  quick_post_review_refreshed: "Showing your latest draft details.",
  quick_post_action_invalid: "That button is no longer valid.",
  quick_post_action_denied: "You can't use that button.",
  quick_post_action_unavailable: "That draft isn't ready to post.",
};

/** RB-3B-A. Processing feedback sent BEFORE the extraction call so the
 *  recruiter knows the bot is working. Best-effort, after the committed
 *  terminal receipt, so a send failure can never affect cursor correctness. */
export const QUICK_POST_PROCESSING_TEXT =
  "Got it. I'm extracting the pay, route, equipment, home time, and requirements now. This can take a few seconds. I'll send the review when it's ready.";

export type TelegramRecruiterAskResultCode =
  | "recruiter_query_card" | "recruiter_query_none" | "recruiter_query_ambiguous"
  | "recruiter_query_denied" | "recruiter_message_pending" | "recruiter_message_sent"
  | "recruiter_message_cancelled" | "recruiter_message_unavailable"
  | "recruiter_call_card" | "recruiter_call_blocked" | "recruiter_action_invalid"
  | "quick_post_essential_answered" | "quick_post_essential_skipped"
  | "quick_post_photo_guidance" | "quick_post_photo_denied"
  | "chat_migrated" | "chat_migration_ignored";

export const TELEGRAM_RECRUITER_ASK_ANSWERS: Record<TelegramRecruiterAskResultCode, string> = {
  recruiter_query_card: "Driver card below.",
  recruiter_query_none: "No driver with that name in your workspace. Check the spelling, or open Applicants in HaulTrackerPro.",
  recruiter_query_ambiguous: "More than one driver matches. Which one?",
  recruiter_query_denied: "Ask-the-bot is for a linked recruiter account in this private chat. Send /menu to check your doors.",
  recruiter_message_pending: "Review the message below, then tap Send.",
  recruiter_message_sent: "Sent to the driver in HaulTrackerPro.",
  recruiter_message_cancelled: "✖️ Message cancelled. Nothing was sent. You can paste a job post or ask about a driver.",
  recruiter_message_unavailable: "That message could not be sent. The conversation may not be open yet; the driver must accept first, or call if they released their number.",
  recruiter_call_card: "Contact card below. Tap it to call.",
  recruiter_call_blocked: "Calling is not available for this driver. They have not released their number, or they opted out of calls.",
  recruiter_action_invalid: "That button is no longer valid.",
  quick_post_essential_answered: "Got it.",
  quick_post_essential_skipped: "Skipped. Review the draft below.",
  quick_post_photo_guidance: "Got the screenshot.",
  quick_post_photo_denied: "Quick Post isn't available for this chat.",
  chat_migrated: "Group updated. HaulTrackerPro stays connected here.",
  chat_migration_ignored: "Group update noted.",
};

export function isRecruiterAskResultCode(
  code: TelegramResultCode,
): code is TelegramRecruiterAskResultCode {
  return code in TELEGRAM_RECRUITER_ASK_ANSWERS;
}

export type TelegramResultCode =
  | TelegramIgnoredResultCode
  | TelegramStartResultCode
  | TelegramBindResultCode
  | TelegramMenuResultCode
  | TelegramConversationActionResultCode
  | TelegramConversationReplyResultCode
  | TelegramQuickPostResultCode
  | DispatchIntakeResultCode
  | DispatchReviewActionResultCode
  | DropLoadResultCode
  | LifecycleResultCode
  | TelegramRecruiterAskResultCode;

function isDispatchReviewActionResultCode(
  code: TelegramResultCode,
): code is DispatchReviewActionResultCode {
  return (DISPATCH_REVIEW_ACTION_RESULT_CODES as readonly string[]).includes(code);
}

export interface TelegramPollLease {
  leaseToken: string;
  nextOffset: number;
}

export interface TelegramTerminalResult {
  isNew: boolean;
  resultCode: TelegramResultCode;
  /** RB-1A. Fully composed plain-text menu reply, supplied by the adapter for
   *  menu outcomes only. Never a template, never raw update data. */
  menuText?: string | null;
  /** RB-1B. Inline buttons for menu outcomes, supplied by the adapter. Every
   *  URL destination is a route that already exists in the web app. RB-3A adds
   *  at most ONE recruiter callback button, whose payload is an untrusted
   *  locator re-authorized server-side. */
  menuButtons?: TelegramInlineButton[][] | null;
  /** RB-3A. Draft locator returned by a Quick Post processor. Opaque; never
   *  authorization. */
  draftId?: string | null;
  /** RB-3A. The delegated actor for the reserved extraction call. Internal
   *  only: never rendered, never logged. */
  actorUserId?: string | null;
  /** RB-3A. Adapter-composed bounded chat reply for a Quick Post outcome. */
  followUpText?: string | null;
  /** RB-3A. Adapter-composed buttons that accompany `followUpText`. */
  followUpButtons?: TelegramInlineButton[][] | null;
  /** Drop-load. Review locator + bounded card data from the intake RPC. */
  dropLoadProposalId?: string | null;
  dropLoadDriverName?: string | null;
  dropLoadParsed?: ParsedDropLoad | null;
  dropLoadReference?: string | null;
  /** Re-audit fix. Adapter-composed mapped-driver group membership
   * warning, appended to the bind reply and the drop-load review card.
   * Null when the driver is confirmed in the group. */
  membershipWarning?: string | null;
  /** Lifecycle card to post at the bottom of the group + pin. */
  lifecycleCardText?: string | null;
  lifecycleCardButtons?: TelegramInlineButton[][] | null;
  lifecyclePin?: boolean;
  lifecycleLoadId?: string | null;
  /** Existing Active Load card for dedupe: edit/reuse instead of reposting. */
  lifecycleExistingCard?: {
    loadId: string | null;
    pinnedMessageId: number | null;
    lastCardMessageId: number | null;
    cardTextHash: string | null;
    pinWarningAt: string | null;
    lastCardAt: string | null;
  } | null;
  /** Recruiter Call: contact card to send after consent checks in the DB. */
  contactCard?: { phone: string; firstName: string } | null;
}

/** Database side. Implemented by the Edge Function over the TG-2D RPCs, and
 *  by the test suite over an in-memory model that mirrors those semantics. */
export interface TelegramPollLedger {
  claimLease(): Promise<TelegramPollLease | null>;
  releaseLease(leaseToken: string): Promise<boolean>;
  advanceCursor(leaseToken: string, lastUpdateId: number): Promise<number>;
  recordIgnoredUpdate(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number | null;
    telegramChatId: number | null;
    resultCode: TelegramIgnoredResultCode;
  }): Promise<TelegramTerminalResult>;
  processStartUpdate(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    rawToken: string;
  }): Promise<TelegramTerminalResult>;
  /** TG-2F-C. Atomic: consume + terminal receipt in one DB transaction. */
  processBindUpdate(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    rawToken: string;
  }): Promise<TelegramTerminalResult>;
  /** RB-1A. Atomic: actor resolution + terminal receipt in one DB
   *  transaction. Read-only with respect to recruiter data.
   *
   *  Optional so a ledger built before RB-1A still satisfies the contract.
   *  When it is absent the orchestrator fails CLOSED for menu updates: no
   *  receipt, no reply, no cursor advance. */
  processMenuUpdate?(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    /** RB-1B. Copy selector only. Never forwarded to the database and never
     *  an authorization input. */
    command: TelegramMenuCommand;
  }): Promise<TelegramTerminalResult>;
  /** RB-2B. Atomic: actor derivation + CF-1 re-authorization + the canonical
   *  CF-1 accept/decline transition + terminal receipt, all in ONE database
   *  transaction. `action` / `threadId` are UNTRUSTED locator data parsed from
   *  the callback payload and are validated server-side.
   *
   *  Optional so a ledger built before RB-2B still satisfies the contract.
   *  When it is absent the orchestrator fails CLOSED for callback updates: no
   *  receipt, no action, no cursor advance. */
  processConversationActionUpdate?(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    action: TelegramConversationAction | null;
    threadId: string | null;
  }): Promise<TelegramTerminalResult>;
  /** RB-2C. Atomic: actor derivation + alert-mapped thread resolution + CF-1
   *  re-authorization + the canonical CF-1 message write + terminal receipt,
   *  all in ONE database transaction. `replyToMessageId` is an UNTRUSTED
   *  locator and `text` is untrusted external input; both are validated
   *  server-side.
   *
   *  Optional so a ledger built before RB-2C still satisfies the contract.
   *  When it is absent the orchestrator fails CLOSED for reply updates: no
   *  receipt, no message, no cursor advance. */
  processConversationReplyUpdate?(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    replyToMessageId: number | null;
    text: string;
  }): Promise<TelegramTerminalResult>;
  /** RB-3A. `/post`. Atomic: actor derivation + recruiter capability + draft
   *  creation + terminal receipt in ONE transaction.
   *
   *  Optional so a ledger built before RB-3A still satisfies the contract.
   *  When it is absent `/post` keeps its exact pre-RB-3A `non_start_message`
   *  outcome — no draft, no extraction, no creation. */
  processQuickPostCommandUpdate?(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
  }): Promise<TelegramTerminalResult>;
  /** RB-3A. Ordinary private non-reply text. The DATABASE decides whether the
   *  acting account holds a live awaiting-input draft; when it does not, the
   *  pre-existing `non_start_message` outcome is recorded unchanged and
   *  nothing is extracted. Reserving the source update is atomic, so a
   *  duplicate delivery can never spend a second model call.
   *
   *  Optional so a ledger built before RB-3A still satisfies the contract. */
  processQuickPostSourceUpdate?(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    text: string;
  }): Promise<TelegramTerminalResult>;
  /** RB-3A. Persist the canonical extractor outcome for a reserved draft and
   *  compose the bounded review. Never a receipt: the source update already
   *  holds its terminal receipt. */
  completeQuickPostExtraction?(input: {
    draftId: string;
    extracted: unknown | null;
    errorCode: string | null;
  }): Promise<TelegramTerminalResult | null>;
  /** RB-3A. Quick Post button taps. Atomic: actor derivation + draft ownership
   *  + recruiter capability re-check + canonical delegated creation + terminal
   *  receipt in ONE transaction.
   *
   *  Optional so a ledger built before RB-3A still satisfies the contract.
   *  When it is absent the orchestrator fails CLOSED for q1 callbacks. */
  processQuickPostActionUpdate?(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    action: TelegramQuickPostAction | null;
    draftId: string | null;
  }): Promise<TelegramTerminalResult>;
  /** TG-G1C (gated). `telegram_process_dispatch_group_update`: terminal
   *  receipt + proposal + outbox in ONE transaction; never changes a load.
   *  Absent = fail CLOSED (no receipt, no cursor advance). */
  processDispatchGroupUpdate?(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    reference: string | null;
    proposedStatus: DispatchTargetStatus | null;
  }): Promise<TelegramTerminalResult>;
  /** TG-G1C (gated). `telegram_process_dispatch_review_action`. */
  processDispatchReviewActionUpdate?(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    action: DispatchReviewAction | null;
    proposalId: string | null;
  }): Promise<TelegramTerminalResult>;
  /** Separate ports: QA can NEVER fall back to ordinary dispatch RPCs. */
  processGenQaDispatchGroupUpdate?: TelegramPollLedger["processDispatchGroupUpdate"];
  processGenQaDispatchReviewActionUpdate?: TelegramPollLedger["processDispatchReviewActionUpdate"];
  processQaDispatchGroupUpdate?: TelegramPollLedger["processDispatchGroupUpdate"];
  processQaDispatchReviewActionUpdate?: TelegramPollLedger["processDispatchReviewActionUpdate"];
  /** Drop-load intake. Receipt + review proposal atomically; never creates a
   *  load. Absent = fail CLOSED for /load and detected dispatch drops. */
  processDropLoadUpdate?(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    messageId: number | null;
    explicitCommand: boolean;
    parsed: ParsedDropLoad;
  }): Promise<TelegramTerminalResult>;
  /** Drop-load Confirm/Edit/Cancel tap. Authorization + canonical load
   *  creation happen in the database transaction. */
  processDropLoadActionUpdate?(input: {
    leaseToken: string;
    updateId: number;
    payloadHash: string;
    telegramUserId: number;
    telegramChatId: number;
    chatType: string;
    action: DropLoadAction | null;
    proposalId: string | null;
  }): Promise<TelegramTerminalResult>;
  processRecruiterQueryUpdate?(input: {
    leaseToken: string; updateId: number; payloadHash: string;
    telegramUserId: number; telegramChatId: number; chatType: string;
    query: RecruiterAskQuery;
  }): Promise<TelegramTerminalResult>;
  processRecruiterActionUpdate?(input: {
    leaseToken: string; updateId: number; payloadHash: string;
    telegramUserId: number; telegramChatId: number; chatType: string;
    action: string | null; targetId: string | null;
  }): Promise<TelegramTerminalResult>;
  processQuickPostPhotoUpdate?(input: {
    leaseToken: string; updateId: number; payloadHash: string;
    telegramUserId: number; telegramChatId: number; chatType: string;
    fileId: string | null;
  }): Promise<TelegramTerminalResult>;
  processChatMigration?(input: {
    leaseToken: string; updateId: number; payloadHash: string;
    telegramUserId: number | null; oldChatId: number; newChatId: number;
  }): Promise<TelegramTerminalResult>;
  recordGroupCard?(input: {
    telegramChatId: number; loadId: string;
    pinnedMessageId: number | null; lastCardMessageId: number | null;
    cardTextHash: string | null; pinWarned: boolean;
  }): Promise<void>;
  processLifecycleUpdate?(input: {
    leaseToken: string; updateId: number; payloadHash: string;
    telegramUserId: number; telegramChatId: number; chatType: string;
    action: LifecycleAction | "document" | "document_kind";
    loadId?: string | null; documentId?: string | null; kind?: string | null;
    messageId?: number | null; fileId?: string | null;
    fileUniqueId?: string | null; caption?: string | null;
  }): Promise<TelegramTerminalResult>;
}

/** RB-3A. The canonical extractor, reached through the ai-insight delegated
 *  mode. Injected so the orchestrator never holds a prompt, a model id, a
 *  provider, or a credential. */
export interface TelegramQuickPostExtractor {
  extract(input: {
    actorUserId: string;
    text: string;
  }): Promise<
    | { ok: true; extracted: unknown }
    | { ok: false; errorCode: string }
  >;
}

export interface TelegramGatewayResponse<T> {
  ok: boolean;
  status: number;
  errorCode?: string;
  result?: T;
}

/** RB-1B. A Telegram inline keyboard button that carries a URL ONLY. Menu
 *  keyboards remain exclusively URL buttons. */
export interface TelegramInlineUrlButton {
  text: string;
  url: string;
}

/** RB-2B. A Telegram inline keyboard button that carries compact, versioned,
 *  privacy-safe routing data. Possession is NEVER authorization: the payload
 *  is re-validated and re-authorized server-side on every tap. */
export interface TelegramInlineCallbackButton {
  text: string;
  callbackData: string;
}

export type TelegramInlineButton =
  | TelegramInlineUrlButton
  | TelegramInlineCallbackButton;

/** RB-2C. The only part of Telegram's sendMessage result this runtime reads:
 *  the transport id of the message it just sent. No chat, user, or content
 *  field is consumed. */
export interface TelegramSentMessage {
  message_id?: number;
}

/** Lovable connector gateway side. The implementation never receives, holds,
 *  or exposes a Telegram bot token — the gateway injects it. */
export interface TelegramGateway {
  getUpdates(options: {
    offset: number;
    limit: number;
    timeout: number;
    allowed_updates: string[];
  }): Promise<TelegramGatewayResponse<unknown[]>>;
  sendMessage(input: {
    chatId: number;
    text: string;
    /** URL-only for menus (RB-1B); RB-2B alerts may also carry callback rows.
     *  Absent for every plain-text outcome, exactly as before. */
    buttons?: TelegramInlineButton[][] | null;
  }): Promise<TelegramGatewayResponse<TelegramSentMessage>>;
  /** RB-2B. Resolves the Telegram spinner after a button tap. Answering is
   *  NOT a state mutation, so it is always best-effort. */
  answerCallbackQuery?(input: {
    callbackQueryId: string;
    text: string;
  }): Promise<TelegramGatewayResponse<unknown>>;
  /** Re-audit fix. Bot API getChatMember for mapped-driver membership
   * enforcement. Optional so existing test gateways stay valid; when
   * absent the adapter reports membership as unverified. */
  getChatMember?(input: {
    chatId: number;
    userId: number;
  }): Promise<TelegramGatewayResponse<unknown>>;
  pinMessage?(input: { chatId: number; messageId: number }):
    Promise<TelegramGatewayResponse<unknown>>;
  editMessageText?(input: {
    chatId: number; messageId: number; text: string;
    buttons?: TelegramInlineButton[][] | null;
  }): Promise<TelegramGatewayResponse<unknown>>;
  unpinMessage?(input: { chatId: number; messageId: number }):
    Promise<TelegramGatewayResponse<unknown>>;
  deleteMessage?(input: { chatId: number; messageId: number }):
    Promise<TelegramGatewayResponse<unknown>>;
  sendContact?(input: { chatId: number; phone: string; firstName: string }):
    Promise<TelegramGatewayResponse<TelegramSentMessage>>;
  setChatMenuButton?(input: { chatId: number; text: string; url: string }):
    Promise<TelegramGatewayResponse<unknown>>;
}

export type TelegramSha256 = (input: string) => Promise<string>;

export type TelegramPollLogger = (
  event: string,
  details?: Record<string, string | number | boolean>,
) => void;

export interface TelegramPollDeps {
  ledger: TelegramPollLedger;
  gateway: TelegramGateway;
  sha256: TelegramSha256;
  log?: TelegramPollLogger;
  /** RB-3A. Absent = Quick Post extraction is unavailable and a reserved draft
   *  is marked failed rather than retried, so no model call is ever implied. */
  quickPostExtractor?: TelegramQuickPostExtractor;
  /** Defaults to the compile-time gate; a bounded pilot may supply scope. */
  dispatchReviewEnabled?: boolean;
  /** Transport-only, synchronous narrowing; never grants dispatcher permission. */
  dispatchReviewScope?: (identity: Pick<ParsedIdentity, "telegramChatId" | "chatType" | "text" | "callbackData" | "callbackQueryId">) => boolean;
  /** Synthetic injection exercises the same strict QA command and wrapper ports. */
  singleLoadQaEnabled?: boolean;
  genQaEnabled?: boolean;
  /** Synthetic tests may force OFF; production uses the independent guidance gate. */
  dispatchGuidanceEnabled?: boolean;
  getDispatchGroupConnection?: (chatId: number, chatType: string) => Promise<boolean | null>;
  dispatchGuidanceButtons?: { private: TelegramInlineUrlButton[][]; group: TelegramInlineUrlButton[][] };
  authorizeDispatchGuidance?: (input: { telegramUserId: number; telegramChatId: number | null; chatType: string }) => Promise<unknown>;
}

export type TelegramPollRunResult =
  | { kind: "busy" }
  | {
      kind: "ok";
      processed: number;
      advancedTo: number | null;
      resultCodes: TelegramResultCode[];
    }
  | {
      kind: "failed";
      errorCode: string;
      processed: number;
      advancedTo: number | null;
    };

export const TELEGRAM_GET_UPDATES_LIMIT = 25;
export const TELEGRAM_GET_UPDATES_TIMEOUT_SECONDS = 20;
// RB-2B. Extended from message-only to message + callback_query so recruiter
// Accept / Pass taps arrive through the SAME single poller. Still no webhook,
// no second poller, and no other update type.
export const TELEGRAM_ALLOWED_UPDATES = ["message", "callback_query"] as const;

export const TELEGRAM_LINK_SUCCESS_MESSAGE =
  "Your Telegram account is now linked to HaulTrackerPro. Send /menu to see your available tools.";
export const TELEGRAM_LINK_FAILURE_MESSAGE =
  "That link is invalid or expired. Generate a new Telegram link in HaulTrackerPro and try again.";

// TG-2F-C. Deliberately generic: no workspace name, no recruiter id, no
// reason, no username, no echo of the submitted command.
export const TELEGRAM_BIND_SUCCESS_MESSAGE =
  "Connected · load updates off\nThis group is connected to HaulTrackerPro. Use /help@HaulTrackerBot for its current status.";
export const TELEGRAM_BIND_FAILURE_MESSAGE =
  "That connection code could not be accepted. Generate a new code in HaulTrackerPro and check that your Telegram account is connected there.";

const START_COMMAND_PATTERN = /^\/start ([0-9a-f]{64})$/;

/** TG-2F-C. `/bind <64 lowercase hex>`, optionally addressed to the bot. The
 *  bot username is a public, non-secret constant. */
export const TELEGRAM_BOT_USERNAME = "HaulTrackerBot";
// Independently authorized read-only guidance. Never enables dispatch processing or AI.
export const TELEGRAM_DISPATCH_GUIDANCE_ENABLED = true as const;
export const TELEGRAM_DISPATCH_GUIDANCE_TEXT =
  "Dispatch access\nOpen HaulTrackerPro to use your dispatch tools. To set up a group, ask your workspace admin to connect it from Recruiter Settings. General Telegram load updates are off. Use /help@HaulTrackerBot in the group to check its connection.";

/** Read-only guidance only. Exact transport command, never ordinary group text.
 * Missing/uninstalled RPC, denial, malformed output or errors all fail closed. */
export async function getTelegramDispatchGuidance(
  input: { telegramUserId: number | null; telegramChatId: number | null; chatType: string | null; text: string | null },
  authorize: ((input: { telegramUserId: number; telegramChatId: number | null; chatType: string }) => Promise<unknown>) | undefined,
  enabled: boolean = TELEGRAM_DISPATCH_GUIDANCE_ENABLED,
): Promise<boolean> {
  if (!enabled || !authorize || !Number.isSafeInteger(input.telegramUserId) ||
      input.telegramUserId === null || input.telegramUserId <= 0 ||
      !Number.isSafeInteger(input.telegramChatId) || input.telegramChatId === null) return false;
  const privateChat = input.chatType === "private";
  if (privateChat ? input.telegramChatId !== input.telegramUserId :
      !["group", "supergroup"].includes(input.chatType ?? "") || input.telegramChatId >= 0) return false;
  const commands = privateChat ? ["/start", "/menu", "/status", "/help", "/dispatch"] :
    ["/dispatch", "/dispatch@HaulTrackerBot", "/help", "/help@HaulTrackerBot"];
  if (!commands.includes(input.text ?? "")) return false;
  try {
    return await authorize({ telegramUserId: input.telegramUserId,
      telegramChatId: privateChat ? null : input.telegramChatId,
      chatType: input.chatType ?? "" }) === true;
  } catch { return false; }
}
function connectedDispatchGroupText(enabled: boolean): string {
  return enabled
    ? "Connected · load updates on\nDrop a load in this driver's group with /load plus pickup, delivery, date, load ref and agreed pay, then confirm the review card. Status: /delivered@HaulTrackerBot LOAD-REF or /cancelled@HaulTrackerBot LOAD-REF. An authorized dispatcher must confirm each review before anything changes. Privacy warning: this bot only sees commands and messages addressed to it unless a group admin turns off privacy mode, so check the driver and safety staff are in this group before relying on alerts. Private money never posts here."
    : TELEGRAM_BIND_SUCCESS_MESSAGE;
}

async function getDispatchGroupFeedback(
  identity: ParsedIdentity,
  getConnection: TelegramPollDeps["getDispatchGroupConnection"],
): Promise<string | null> {
  const { telegramChatId, chatType, text, botJoinedGroup } = identity;
  if (!getConnection || telegramChatId === null || telegramChatId >= 0 ||
      (chatType !== "group" && chatType !== "supergroup") ||
      (!botJoinedGroup && text !== `/help@${TELEGRAM_BOT_USERNAME}`)) return null;
  try {
    const connected = await getConnection(telegramChatId, chatType);
    if (connected === true) return connectedDispatchGroupText(TGG1B_DISPATCH_GROUP_REVIEW_ENABLED);
    if (connected === false) {
      return "Setup required\nA workspace admin can connect this group from Recruiter Settings in HaulTrackerPro. Use the connection command shown there, then send /help@HaulTrackerBot here.";
    }
  } catch { /* Connection lookup failure is never treated as a disconnected group. */ }
  return "Open HaulTrackerPro to check this group's connection. Use /help@HaulTrackerBot to try again.";
}

const BIND_COMMAND_PATTERN = new RegExp(
  `^\\/bind(?:@${TELEGRAM_BOT_USERNAME})? ([0-9a-f]{64})$`,
);
const BIND_CHAT_TYPES = ["group", "supergroup"];

/** RB-1A / RB-1B. Bare private-chat menu commands ONLY. Deliberately exact:
 *  any suffixed or addressed variant keeps its existing TG-2D
 *  classification. RB-1B adds `/menu` alongside the existing two. */
const MENU_COMMANDS: Record<string, TelegramMenuCommand> = {
  "/start": "start",
  "/menu": "menu",
  "/status": "status",
  // UX-1. Read-only private guidance. Same server-authorized menu RPC and
  // receipt as /menu; it selects copy only and grants no action.
  "/help": "help",
};

// ───────────────────── RB-2B — conversation action locator ─────────────────────
//
// Compact versioned form `c1:<a|p>:<thread uuid>` — 41 bytes, far inside
// Telegram's 64-byte callback_data limit. It carries NO driver identity, no
// recruiter id, no workspace id and no account id: only a version, an action
// letter and an opaque conversation locator that is re-authorized server-side.

export type TelegramConversationAction = "accept" | "pass";

const CONVERSATION_ACTION_PATTERN =
  /^c1:(a|p):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

export const TELEGRAM_CALLBACK_DATA_MAX_BYTES = 64;

export function composeConversationActionData(
  action: TelegramConversationAction,
  threadId: string,
): string {
  return `c1:${action === "accept" ? "a" : "p"}:${threadId}`;
}

export function parseConversationActionData(
  data: unknown,
): { action: TelegramConversationAction; threadId: string } | null {
  if (typeof data !== "string") return null;
  const match = CONVERSATION_ACTION_PATTERN.exec(data);
  if (!match) return null;
  return { action: match[1] === "a" ? "accept" : "pass", threadId: match[2] };
}

// ────────────────────── RB-3A — Quick Post command + locator ──────────────────
//
// `/post` is accepted bare or addressed to the bot, in a PRIVATE chat only.
// Callback payloads use their own versioned `q1` namespace so the RB-2B `c1`
// vocabulary is untouched: `q1:n` (4 bytes) or `q1:<c|r|x|f>:<draft uuid>`
// (41 bytes), both far inside Telegram's 64-byte limit. The draft id is an
// opaque locator: possession is never authorization.

const POST_COMMAND_PATTERN = new RegExp(`^\\/post(?:@${TELEGRAM_BOT_USERNAME})?$`);

export type TelegramQuickPostAction =
  | "new"
  | "confirm"
  | "restart"
  | "cancel"
  // RB-3B-B. Read-only re-render of the current draft after a web edit.
  | "refresh";

const QUICK_POST_NEW_DATA = "q1:n";
const QUICK_POST_ACTION_PATTERN =
  /^q1:(c|r|x|f):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

export function composeQuickPostNewData(): string {
  return QUICK_POST_NEW_DATA;
}

export function composeQuickPostActionData(
  action: Exclude<TelegramQuickPostAction, "new">,
  draftId: string,
): string {
  const letter = action === "confirm"
    ? "c"
    : action === "restart"
    ? "r"
    : action === "refresh"
    ? "f"
    : "x";
  return `q1:${letter}:${draftId}`;
}

export function isQuickPostCallbackData(data: unknown): boolean {
  return typeof data === "string" && data.startsWith("q1:");
}

export function parseQuickPostActionData(
  data: unknown,
): { action: TelegramQuickPostAction; draftId: string | null } | null {
  if (typeof data !== "string") return null;
  if (data === QUICK_POST_NEW_DATA) return { action: "new", draftId: null };
  const match = QUICK_POST_ACTION_PATTERN.exec(data);
  if (!match) return null;
  const action: TelegramQuickPostAction = match[1] === "c"
    ? "confirm"
    : match[1] === "r"
    ? "restart"
    : match[1] === "f"
    ? "refresh"
    : "cancel";
  return { action, draftId: match[2] };
}

/** Deterministic JSON serialisation: object keys sorted at every depth so the
 *  same logical update always hashes to the same digest regardless of the key
 *  order Telegram happened to emit. */
// Recruiter ask-the-bot callbacks: r1:<m|c|x|p|s|e>:<uuid>
export type TelegramRecruiterAction =
  | "message_confirm" | "message_cancel" | "call" | "pick"
  | "essential_skip" | "essential_cancel";
const RECRUITER_ACTION_PATTERN =
  /^r1:(m|c|x|p|s|e):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export function composeRecruiterActionData(
  action: TelegramRecruiterAction, targetId: string): string {
  const letter = { message_confirm: "m", message_cancel: "x", call: "c",
    pick: "p", essential_skip: "s", essential_cancel: "e" }[action];
  return `r1:${letter}:${targetId}`;
}
export function isRecruiterCallbackData(data: unknown): boolean {
  return typeof data === "string" && data.startsWith("r1:");
}
export function parseRecruiterActionData(
  data: unknown,
): { action: TelegramRecruiterAction; targetId: string } | null {
  if (typeof data !== "string") return null;
  const match = RECRUITER_ACTION_PATTERN.exec(data);
  if (!match) return null;
  const action = ({ m: "message_confirm", x: "message_cancel", c: "call",
    p: "pick", s: "essential_skip", e: "essential_cancel" } as const)[match[1] as "m"];
  return { action, targetId: match[2] };
}

export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value ?? null) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`);
  return `{${entries.join(",")}}`;
}

interface ParsedIdentity {
  updateId: number;
  telegramUserId: number | null;
  telegramChatId: number | null;
  chatType: string | null;
  text: string | null;
  /** RB-2B. Present ONLY for a `callback_query` update. Optional so an
   *  absent field is indistinguishable from an explicit null: a message
   *  update can never be mistaken for a button tap. */
  callbackQueryId?: string | null;
  callbackData?: string | null;
  /** RB-2C. `message.reply_to_message.message_id`. An UNTRUSTED transport
   *  locator: possession confers nothing and it is resolved server-side only
   *  against an alert actually delivered to the acting account. */
  replyToMessageId?: number | null;
  /** Transport message id of the group message (drop-load dedupe context). */
  messageId?: number | null;
  botJoinedGroup?: boolean;
  anonymousSender?: boolean;
  fileId?: string | null;
  fileUniqueId?: string | null;
  migrateToChatId?: number | null;
  migrateFromChatId?: number | null;
  caption?: string | null;
}

function asFiniteInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) ? value : null;
}

export function readUpdateId(update: unknown): number | null {
  if (!update || typeof update !== "object") return null;
  const id = asFiniteInteger((update as Record<string, unknown>).update_id);
  return id !== null && id > 0 ? id : null;
}

function parseIdentity(update: unknown, updateId: number): ParsedIdentity {
  const record = update as Record<string, unknown>;

  // RB-2B. A button tap. Identity comes from `callback_query.from`, never from
  // the callback payload, and the chat is the one the alert was delivered to.
  const callback = record.callback_query as Record<string, unknown> | undefined;
  if (callback && typeof callback === "object" && !Array.isArray(callback)) {
    const cbFrom = callback.from as Record<string, unknown> | undefined;
    const cbMessage = callback.message as Record<string, unknown> | undefined;
    const cbChat = cbMessage?.chat as Record<string, unknown> | undefined;
    const cbUserId = asFiniteInteger(cbFrom?.id);
    const cbChatId = asFiniteInteger(cbChat?.id);

    return {
      updateId,
      telegramUserId: cbUserId !== null && cbUserId > 0 ? cbUserId : null,
      telegramChatId: cbChatId !== null && cbChatId !== 0 ? cbChatId : null,
      chatType: typeof cbChat?.type === "string" ? cbChat.type : null,
      text: null,
      callbackQueryId:
        typeof callback.id === "string" && callback.id.length > 0 ? callback.id : null,
      callbackData: typeof callback.data === "string" ? callback.data : null,
      replyToMessageId: null,
      messageId: asFiniteInteger(cbMessage?.message_id),
    };
  }

  const message = record.message as Record<string, unknown> | undefined;
  const from = message?.from as Record<string, unknown> | undefined;
  const chat = message?.chat as Record<string, unknown> | undefined;

  const rawUserId = asFiniteInteger(from?.id);
  const rawChatId = asFiniteInteger(chat?.id);

  // RB-2C. Transport locator only.
  const replyTo = message?.reply_to_message as Record<string, unknown> | undefined;
  const replyToId = replyTo && typeof replyTo === "object" && !Array.isArray(replyTo)
    ? asFiniteInteger(replyTo.message_id)
    : null;

  const photos = Array.isArray(message?.photo) ? message.photo as Record<string, unknown>[] : [];
  const doc = message?.document as Record<string, unknown> | undefined;
  const biggest = photos.length ? photos[photos.length - 1] : null;
  const fileId = typeof biggest?.file_id === "string" ? biggest.file_id
    : typeof doc?.file_id === "string" ? doc.file_id : null;
  const fileUniqueId = typeof biggest?.file_unique_id === "string" ? biggest.file_unique_id
    : typeof doc?.file_unique_id === "string" ? doc.file_unique_id : null;
  return {
    updateId,
    fileId, fileUniqueId,
    caption: typeof message?.caption === "string" ? message.caption : null,
    telegramUserId: rawUserId !== null && rawUserId > 0 ? rawUserId : null,
    telegramChatId: rawChatId !== null && rawChatId !== 0 ? rawChatId : null,
    chatType: typeof chat?.type === "string" ? chat.type : null,
    text: typeof message?.text === "string" ? message.text : null,
    botJoinedGroup: Array.isArray(message?.new_chat_members) && message.new_chat_members.some((member) =>
      member?.is_bot === true && typeof member.username === "string" &&
      member.username.toLowerCase() === TELEGRAM_BOT_USERNAME.toLowerCase()),
    anonymousSender: message?.sender_chat != null,
    callbackQueryId: null,
    callbackData: null,
    replyToMessageId: replyToId !== null && replyToId > 0 ? replyToId : null,
    messageId: asFiniteInteger(message?.message_id),
    migrateToChatId: asFiniteInteger(message?.migrate_to_chat_id),
    migrateFromChatId: asFiniteInteger(message?.migrate_from_chat_id),
  };
}

export type TelegramClassification =
  | { kind: "ignored"; resultCode: TelegramIgnoredResultCode }
  | { kind: "start"; rawToken: string }
  | { kind: "bind"; rawToken: string; chatType: string }
  | { kind: "menu"; command: TelegramMenuCommand }
  | {
      kind: "conversation_action";
      action: TelegramConversationAction | null;
      threadId: string | null;
      chatType: string;
    }
  | {
      kind: "conversation_reply";
      replyToMessageId: number;
      text: string;
    }
  | { kind: "quick_post_command" }
  | {
      kind: "quick_post_action";
      action: TelegramQuickPostAction | null;
      draftId: string | null;
      chatType: string;
    }
  | { kind: "quick_post_source"; text: string }
  | { kind: "recruiter_query"; query: RecruiterAskQuery }
  | { kind: "recruiter_action"; action: TelegramRecruiterAction | null;
      targetId: string | null; chatType: string }
  | { kind: "quick_post_photo"; fileId: string | null }
  | { kind: "chat_migration"; oldChatId: number; newChatId: number }
  // TG-G1C. Produced ONLY when the dispatch-review gate is explicitly on.
  | { kind: "dispatch_group_message"; text: string; chatType: string; qaOnly?: true; genQaOnly?: true }
  | {
      kind: "dispatch_review_action";
      qaOnly?: true; genQaOnly?: true;
      action: DispatchReviewAction | null;
      proposalId: string | null;
      chatType: string;
    }
  | { kind: "drop_load_message"; text: string; chatType: string; explicitCommand: boolean }
  | { kind: "lifecycle_action"; action: LifecycleAction | "document" | "document_kind";
      loadId: string | null; documentId: string | null; kind2: string | null; chatType: string }
  | {
      kind: "drop_load_action";
      action: DropLoadAction | null;
      proposalId: string | null;
      chatType: string;
    };

/** Pure classification. Exported so the contract can be tested directly
 *  without a gateway or a database. `dispatchReviewEnabled` defaults to the
 *  compile-time `false` gate; with it off the output is bit-for-bit the
 *  pre-TG-G1C classification. */
export function classifyUpdate(
  identity: ParsedIdentity,
  dispatchReviewEnabled: boolean = TGG1B_DISPATCH_GROUP_REVIEW_ENABLED,
  singleLoadQaEnabled: boolean = TELEGRAM_SINGLE_LOAD_QA_ENABLED,
  genQaEnabled: boolean = TELEGRAM_GENQA_GROUP_ACCEPTANCE_ENABLED,
): TelegramClassification {
  // Conflicting release modes must never select either dispatch processor.
  if (dispatchModesConflict(dispatchReviewEnabled, singleLoadQaEnabled, genQaEnabled)) {
    dispatchReviewEnabled = false;
    singleLoadQaEnabled = false;
    genQaEnabled = false;
  }
  // Group -> supergroup migration service messages. Telegram sends
  // migrate_to_chat_id in the old chat and migrate_from_chat_id in the new
  // supergroup; either one rebinds every live reference to the new id.
  if (identity.telegramChatId !== null && identity.telegramChatId < 0) {
    if (identity.migrateToChatId != null && identity.migrateToChatId < 0) {
      return { kind: "chat_migration", oldChatId: identity.telegramChatId,
        newChatId: identity.migrateToChatId };
    }
    if (identity.migrateFromChatId != null && identity.migrateFromChatId < 0) {
      return { kind: "chat_migration", oldChatId: identity.migrateFromChatId,
        newChatId: identity.telegramChatId };
    }
  }
  if (identity.telegramUserId === null || identity.telegramChatId === null) {
    return { kind: "ignored", resultCode: "invalid_update_shape" };
  }
  // RB-2B. A callback update is NEVER reinterpreted as a message command. A
  // malformed payload or a non-private chat is still routed to the action
  // processor so its terminal receipt is recorded as `callback_query`, and the
  // processor — not this pure function — decides the fail-closed outcome.
  if (identity.callbackQueryId != null) {
    if (genQaActive(genQaEnabled) && identity.telegramChatId === TELEGRAM_GENQA_CHAT_ID &&
        (identity.chatType === "group" || identity.chatType === "supergroup")) {
      const review = parseDispatchReviewData(identity.callbackData);
      if (review) return { kind: "dispatch_review_action", ...review, chatType: identity.chatType, genQaOnly: true };
    }
    if (singleLoadQaActive(singleLoadQaEnabled) &&
        (identity.chatType === "group" || identity.chatType === "supergroup") &&
        identity.telegramChatId < 0 && isDispatchReviewCallbackData(identity.callbackData)) {
      const review = parseDispatchReviewData(identity.callbackData);
      if (review) return { kind: "dispatch_review_action", ...review, chatType: identity.chatType, qaOnly: true };
    }
    // RB-3A. The `q1` namespace is disjoint from RB-2B's `c1`, so an
    // Accept / Pass tap can never be reinterpreted as a Quick Post action and
    // vice versa. A malformed `q1` payload stays in the Quick Post processor,
    // which records the fail-closed outcome.
    if (isQuickPostCallbackData(identity.callbackData)) {
      const quick = parseQuickPostActionData(identity.callbackData);
      return {
        kind: "quick_post_action",
        action: quick?.action ?? null,
        draftId: quick?.draftId ?? null,
        chatType: identity.chatType ?? "",
      };
    }
    // Drop-load `l1:` is disjoint from `c1:`/`q1:`/`g1:`. A malformed l1
    // payload stays in the drop-load processor, which records fail-closed.
    if (isRecruiterCallbackData(identity.callbackData)) {
      const r = parseRecruiterActionData(identity.callbackData);
      return {
        kind: "recruiter_action",
        action: r?.action ?? null,
        targetId: r?.targetId ?? null,
        chatType: identity.chatType ?? "",
      };
    }
    if (isDropLoadCallbackData(identity.callbackData)) {
      const drop = parseDropLoadData(identity.callbackData);
      return {
        kind: "drop_load_action",
        action: drop?.action ?? null,
        proposalId: drop?.proposalId ?? null,
        chatType: identity.chatType ?? "",
      };
    }
    // TG-G1C (gated). `g1:` is disjoint from `c1:`/`q1:`; checked BEFORE the
    // c1 fallback. A malformed g1 payload stays in the dispatch processor,
    // which records the fail-closed outcome.
    if (dispatchReviewEnabled === true && isDispatchReviewCallbackData(identity.callbackData)) {
      const review = parseDispatchReviewData(identity.callbackData);
      return {
        kind: "dispatch_review_action",
        action: review?.action ?? null,
        proposalId: review?.proposalId ?? null,
        chatType: identity.chatType ?? "",
      };
    }
    if (isLifecycleCallbackData(identity.callbackData)) {
      const lc = parseLifecycleData(identity.callbackData);
      return { kind: "lifecycle_action", action: lc?.action ?? "status",
        loadId: lc?.loadId ?? null, documentId: null, kind2: null,
        chatType: identity.chatType ?? "" };
    }
    if (typeof identity.callbackData === "string" && identity.callbackData.startsWith("dk1:")) {
      const m2 = /^dk1:(bol|pod|other):([0-9a-f-]{36})$/i.exec(identity.callbackData);
      return { kind: "lifecycle_action", action: "document_kind",
        loadId: null, documentId: m2?.[2] ?? null, kind2: m2?.[1] ?? null,
        chatType: identity.chatType ?? "" };
    }
    const parsed = parseConversationActionData(identity.callbackData);
    return {
      kind: "conversation_action",
      action: parsed?.action ?? null,
      threadId: parsed?.threadId ?? null,
      chatType: identity.chatType ?? "",
    };
  }
  // TG-2F-C. Checked BEFORE the private-chat gate because a dispatch bind is
  // by definition a group action. Everything that is not an exactly-formed
  // bind command in an exactly-allowed group chat falls straight through to
  // the untouched TG-2D classification below, so `/start` in a group still
  // resolves to `non_private_message`.
  if (
    identity.text !== null &&
    identity.chatType !== null &&
    BIND_CHAT_TYPES.includes(identity.chatType)
  ) {
    const bindMatch = BIND_COMMAND_PATTERN.exec(identity.text);
    if (bindMatch) {
      return { kind: "bind", rawToken: bindMatch[1], chatType: identity.chatType };
    }
  }
  // TG-G1C. Strictly AFTER the exact `/bind` branch and
  // BEFORE the `non_private_message` fallback. Only explicitly addressed
  // reports from an individual account can enter general dispatch intake.
  // Sender/chat come from transport fields; the reviewed release constant selects this lane.
  if (genQaActive(genQaEnabled) && identity.telegramChatId === TELEGRAM_GENQA_CHAT_ID && identity.text !== null &&
      (identity.chatType === "group" || identity.chatType === "supergroup") && isGenQaCommand(identity.text)) {
    return { kind: "dispatch_group_message", text: identity.text, chatType: identity.chatType, genQaOnly: true };
  }
  if (singleLoadQaActive(singleLoadQaEnabled) && identity.telegramChatId < 0 &&
      (identity.chatType === "group" || identity.chatType === "supergroup") && isSingleLoadQaCommand(identity.text)) {
    return { kind: "dispatch_group_message", text: identity.text as string, chatType: identity.chatType, qaOnly: true };
  }
  if (
    dispatchReviewEnabled === true &&
    identity.text !== null &&
    !identity.anonymousSender &&
    /^\/(delivered|cancelled)@HaulTrackerBot /.test(identity.text) &&
    parseDispatchStatusReportCommand(identity.text) !== null &&
    (identity.chatType === "group" || identity.chatType === "supergroup")
  ) {
    return { kind: "dispatch_group_message", text: identity.text, chatType: identity.chatType };
  }
  // Group-first lifecycle: paperwork picture/document, or plain words
  // (arrived / loaded / delivered / status) bring the active card back.
  if (!identity.anonymousSender &&
      (identity.chatType === "group" || identity.chatType === "supergroup")) {
    if (identity.fileId) {
      return { kind: "lifecycle_action", action: "document", loadId: null,
        documentId: null, kind2: null, chatType: identity.chatType };
    }
    const intent = lifecycleTextIntent(identity.text);
    if (intent) {
      return { kind: "lifecycle_action", action: intent, loadId: null,
        documentId: null, kind2: null, chatType: identity.chatType };
    }
  }
  // Drop-a-load-in-group. Explicit /load command (bare or addressed) in a
  // group, or a strongly-signalled dispatch format the bot can see. Normal
  // group chat never matches the detector. The database decides whether the
  // group is mapped to a driver; nothing is created at intake.
  if (
    identity.text !== null &&
    !identity.anonymousSender &&
    (identity.chatType === "group" || identity.chatType === "supergroup")
  ) {
    const commandBody = extractDropLoadCommand(identity.text);
    if (commandBody !== null) {
      return { kind: "drop_load_message", text: commandBody, chatType: identity.chatType, explicitCommand: true };
    }
    if (isDetectedDispatchFormat(identity.text)) {
      return { kind: "drop_load_message", text: identity.text, chatType: identity.chatType, explicitCommand: false };
    }
  }
  if (identity.chatType !== "private") {
    return { kind: "ignored", resultCode: "non_private_message" };
  }
  // Recruiter screenshot/forward with a caption: the caption is the job text.
  // A bare screenshot has no readable text here, so it is not guessed at;
  // menu copy tells recruiters to paste/forward text or use the form.
  if (identity.text === null && identity.fileId && identity.caption?.trim()) {
    return { kind: "quick_post_source", text: identity.caption.trim() };
  }
  // Bare screenshot: never silently ignored. The bot starts/resumes the
  // draft and hands off to on-device Mini App scanning or pasted text.
  if (identity.text === null && identity.fileId) {
    return { kind: "quick_post_photo", fileId: identity.fileId };
  }
  if (identity.text === null) {
    return { kind: "ignored", resultCode: "non_start_message" };
  }
  const match = START_COMMAND_PATTERN.exec(identity.text);
  if (match) {
    return { kind: "start", rawToken: match[1] };
  }
  if (identity.text === "/start dispatch") return { kind: "menu", command: "dispatch" };
  // RB-1A. Strictly AFTER the link-token pattern, so `/start <64hex>` keeps
  // its TG-2B/TG-2D meaning, and strictly exact, so `/start ` prefixes and
  // `/start@…` variants keep their existing `invalid_start_command` outcome.
  const menuCommand = Object.prototype.hasOwnProperty.call(MENU_COMMANDS, identity.text)
    ? MENU_COMMANDS[identity.text]
    : undefined;
  if (menuCommand) {
    return { kind: "menu", command: menuCommand };
  }
  if (identity.text === "/start" || identity.text.startsWith("/start ") || identity.text.startsWith("/start@")) {
    return { kind: "ignored", resultCode: "invalid_start_command" };
  }
  // RB-3A. An explicit, intentional recruiter command. Strictly AFTER every
  // pre-existing command branch, and strictly exact, so no other command or
  // ordinary text changes meaning.
  if (POST_COMMAND_PATTERN.test(identity.text)) {
    return { kind: "quick_post_command" };
  }
  // RB-2C. Strictly LAST among the command branches, so every existing command
  // classification is unchanged. Ordinary private text becomes a conversation
  // reply ONLY when Telegram says it is a reply to a specific bot message; a
  // slash command is never routed as conversation text.
  //
  // RB-3A depends on this ordering: a recruiter reply to a delivered
  // conversation alert ALWAYS wins over Quick Post source ingestion.
  // A recruiter ask or a pasted job post sent as a reply to a bot message
  // must not be swallowed as a conversation reply.
  if (!identity.text.startsWith("/")) {
    const replyAsk = parseRecruiterAsk(identity.text);
    if (replyAsk) return { kind: "recruiter_query", query: replyAsk };
    if (identity.text.trim().length >= 30 &&
        /\b(cdl|driver|hiring|dry van|reefer|flatbed|home time|cpm|per mile|weekly pay)\b/i.test(identity.text)) {
      return { kind: "quick_post_source", text: identity.text };
    }
  }
  if (
    identity.replyToMessageId != null &&
    identity.replyToMessageId > 0 &&
    !identity.text.startsWith("/")
  ) {
    return {
      kind: "conversation_reply",
      replyToMessageId: identity.replyToMessageId,
      text: identity.text,
    };
  }
  // RB-3A. Ordinary private non-reply, non-command text. This is NOT yet a
  // Quick Post: the database decides whether this account holds a live
  // awaiting-input draft, and records the unchanged `non_start_message`
  // outcome when it does not.
  if (!identity.text.startsWith("/")) {
    const ask = parseRecruiterAsk(identity.text);
    if (ask) return { kind: "recruiter_query", query: ask };
    return { kind: "quick_post_source", text: identity.text };
  }
  return { kind: "ignored", resultCode: "non_start_message" };
}

/** Errors are reduced to a short opaque code. Raw error text can echo a
 *  message body or a link token, so it never reaches a log or a response. */
export function sanitizeErrorCode(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error ?? "");
  const match = /^[a-z0-9_]{3,64}$/.exec(raw.trim());
  return match ? match[0] : "telegram_poll_unexpected_error";
}

/** RB-3A.1 diagnostics. A failed database call is reduced to the SHORT
 *  machine code the client reports (`PGRST202`, `42501`, ...) and nothing
 *  else: never the message, details, hint, SQL, identifiers, chat content or
 *  any credential. An absent or unrecognisable code keeps the existing
 *  generic fallback, so `sanitizeErrorCode` stays strict. */
export function boundedRpcErrorCode(error: unknown): string {
  const code = (error as { code?: unknown } | null | undefined)?.code;
  if (typeof code !== "string" && typeof code !== "number") {
    return "telegram_poll_unexpected_error";
  }
  const normalized = String(code).trim().toLowerCase();
  return /^[a-z0-9_]{1,40}$/.test(normalized)
    ? `rpc_error_${normalized}`
    : "telegram_poll_unexpected_error";
}

export async function runTelegramPoll(
  deps: TelegramPollDeps,
): Promise<TelegramPollRunResult> {
  const { ledger, gateway, sha256 } = deps;
  const log: TelegramPollLogger = deps.log ?? (() => {});
  // The global conflict check is unchanged; scope only narrows individual updates.
  const dispatchReviewEnabled =
    (deps.dispatchReviewEnabled ?? TGG1B_DISPATCH_GROUP_REVIEW_ENABLED) === true;
  if (dispatchModesConflict(dispatchReviewEnabled, deps.singleLoadQaEnabled ?? TELEGRAM_SINGLE_LOAD_QA_ENABLED, deps.genQaEnabled ?? TELEGRAM_GENQA_GROUP_ACCEPTANCE_ENABLED)) {
    return { kind: "failed", errorCode: "dispatch_modes_conflict", processed: 0, advancedTo: null };
  }

  const lease = await ledger.claimLease();
  if (!lease) {
    log("poll_busy");
    return { kind: "busy" };
  }

  let processed = 0;
  let advancedTo: number | null = null;

  const release = async () => {
    try {
      await ledger.releaseLease(lease.leaseToken);
    } catch (error) {
      log("lease_release_failed", { code: sanitizeErrorCode(error) });
    }
  };

  const batch = await gateway.getUpdates({
    offset: lease.nextOffset,
    limit: TELEGRAM_GET_UPDATES_LIMIT,
    timeout: TELEGRAM_GET_UPDATES_TIMEOUT_SECONDS,
    allowed_updates: [...TELEGRAM_ALLOWED_UPDATES],
  });

  if (!batch.ok || batch.status < 200 || batch.status >= 300) {
    const errorCode = batch.errorCode ?? "telegram_gateway_error";
    log("get_updates_failed", { status: batch.status, code: errorCode });
    await release();
    return { kind: "failed", errorCode, processed, advancedTo };
  }

  const updates = Array.isArray(batch.result) ? [...batch.result] : [];
  const ordered = updates
    .map((update) => ({ update, updateId: readUpdateId(update) }))
    .sort((a, b) => (a.updateId ?? 0) - (b.updateId ?? 0));

  const resultCodes: TelegramResultCode[] = [];

  for (const { update, updateId } of ordered) {
    if (updateId === null) {
      // Without a usable update_id there is no ledger key and no cursor
      // position, so the batch cannot safely continue past it.
      log("update_id_invalid");
      await release();
      return {
        kind: "failed",
        errorCode: "telegram_update_id_invalid",
        processed,
        advancedTo,
      };
    }

    const identity = parseIdentity(update, updateId);
    const effectiveDispatchReviewEnabled = () => dispatchReviewEnabled &&
      (!deps.dispatchReviewScope || deps.dispatchReviewScope(identity));
    const classification = classifyUpdate(identity, effectiveDispatchReviewEnabled(), deps.singleLoadQaEnabled, deps.genQaEnabled);

    let terminal: TelegramTerminalResult;
    try {
      const payloadHash = await sha256(stableStringify(update));

      terminal = classification.kind === "start"
        ? await ledger.processStartUpdate({
            leaseToken: lease.leaseToken,
            updateId,
            payloadHash,
            telegramUserId: identity.telegramUserId as number,
            telegramChatId: identity.telegramChatId as number,
            chatType: "private",
            rawToken: classification.rawToken,
          })
        : classification.kind === "bind"
        ? await ledger.processBindUpdate({
            leaseToken: lease.leaseToken,
            updateId,
            payloadHash,
            telegramUserId: identity.telegramUserId as number,
            telegramChatId: identity.telegramChatId as number,
            chatType: classification.chatType,
            rawToken: classification.rawToken,
          })
        : classification.kind === "menu"
        ? await (ledger.processMenuUpdate
            ? ledger.processMenuUpdate({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: "private",
                command: classification.command,
              })
            : Promise.reject(new Error("telegram_menu_processor_unavailable")))
        // RB-2B. The database performs actor derivation, private-chat and
        // tenant re-authorization, the canonical CF-1 transition and the
        // terminal receipt in ONE transaction. Fail CLOSED when the processor
        // is unavailable: no receipt, no action, no cursor advance.
        : classification.kind === "conversation_action"
        ? await (ledger.processConversationActionUpdate
            ? ledger.processConversationActionUpdate({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: classification.chatType,
                action: classification.action,
                threadId: classification.threadId,
              })
            : Promise.reject(
                new Error("telegram_conversation_action_processor_unavailable"),
              ))
        // RB-2C. The database resolves the thread from an alert delivered to
        // the acting account, re-authorizes it against CF-1, writes the
        // Driver-visible message through the canonical CF-1 function and
        // records the terminal receipt in ONE transaction. Fail CLOSED when
        // the processor is unavailable: no receipt, no message, no cursor
        // advance.
        : classification.kind === "conversation_reply"
        ? await (ledger.processConversationReplyUpdate
            ? ledger.processConversationReplyUpdate({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: "private",
                replyToMessageId: classification.replyToMessageId,
                text: classification.text,
              })
            : Promise.reject(
                new Error("telegram_conversation_reply_processor_unavailable"),
              ))
        // RB-3A. `/post`. The database derives the acting account, resolves the
        // ONE recruiter workspace it may post into and opens the draft in one
        // transaction. When the processor is absent the command keeps its exact
        // pre-RB-3A `non_start_message` outcome — never a silent draft.
        : classification.kind === "quick_post_command"
        ? await (ledger.processQuickPostCommandUpdate
            ? ledger.processQuickPostCommandUpdate({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: "private",
              })
            : ledger.recordIgnoredUpdate({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId,
                telegramChatId: identity.telegramChatId,
                resultCode: "non_start_message",
              }))
        // RB-3A. Ordinary private text. The database alone decides whether it
        // is Quick Post source; without a live draft it records the unchanged
        // `non_start_message` outcome and nothing is extracted.
        : classification.kind === "quick_post_source"
        ? await (ledger.processQuickPostSourceUpdate
            ? ledger.processQuickPostSourceUpdate({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: "private",
                text: classification.text,
              })
            : ledger.recordIgnoredUpdate({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId,
                telegramChatId: identity.telegramChatId,
                resultCode: "non_start_message",
              }))
        // RB-3A. Quick Post button tap. Ownership, chat, recruiter capability
        // and the canonical delegated creation all happen inside ONE database
        // transaction with the terminal receipt. Fail CLOSED when the processor
        // is unavailable: no receipt, no creation, no cursor advance.
        : classification.kind === "quick_post_action"
        ? await (ledger.processQuickPostActionUpdate
            ? ledger.processQuickPostActionUpdate({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: classification.chatType,
                action: classification.action,
                draftId: classification.draftId,
              })
            : Promise.reject(
                new Error("telegram_quick_post_action_processor_unavailable"),
              ))
        // TG-G1C (gated). Group dispatch intake: the database writes the
        // terminal receipt plus proposal + outbox atomically and NEVER changes
        // a load. Nothing is sent here; only the outbox drain delivers reviews.
        // Fail CLOSED when the processor is unavailable.
        : classification.kind === "dispatch_group_message"
        ? await ((classification.genQaOnly ? ledger.processGenQaDispatchGroupUpdate : classification.qaOnly ? ledger.processQaDispatchGroupUpdate : ledger.processDispatchGroupUpdate)
            ? (() => {
                const process = classification.genQaOnly ? ledger.processGenQaDispatchGroupUpdate : classification.qaOnly ? ledger.processQaDispatchGroupUpdate : ledger.processDispatchGroupUpdate;
                if (!process || (classification.genQaOnly && (!genQaActive(true) || !isGenQaCommand(classification.text))) || (classification.qaOnly && (!singleLoadQaActive(true) || !isSingleLoadQaCommand(classification.text)))) {
                  throw new Error("qa_dispatch_scope_denied");
                }
                const candidate = parseDispatchMessageCandidate({
                  chatType: classification.chatType,
                  telegramChatId: identity.telegramChatId as number,
                  updateId,
                  text: classification.text,
                });
                const proposed = candidate.kind === "proposed" ? candidate : null;
                return process({
                  leaseToken: lease.leaseToken,
                  updateId,
                  payloadHash,
                  telegramUserId: identity.telegramUserId as number,
                  telegramChatId: identity.telegramChatId as number,
                  chatType: classification.chatType,
                  reference: proposed?.reference ?? null,
                  proposedStatus: proposed?.event ?? null,
                });
              })()
            : Promise.reject(new Error("telegram_dispatch_group_processor_unavailable")))
        // TG-G1C (gated). g1 review tap: reviewer = callback_query.from.id; the
        // payload is an untrusted locator. Permission, binding, relationship
        // and load status are re-checked in ONE database transaction.
        : classification.kind === "dispatch_review_action"
        ? await ((classification.genQaOnly ? ledger.processGenQaDispatchReviewActionUpdate : classification.qaOnly ? ledger.processQaDispatchReviewActionUpdate : ledger.processDispatchReviewActionUpdate)
            ? (() => {
              const process = classification.genQaOnly ? ledger.processGenQaDispatchReviewActionUpdate : classification.qaOnly ? ledger.processQaDispatchReviewActionUpdate : ledger.processDispatchReviewActionUpdate;
              if (!process || (classification.genQaOnly && !genQaActive(true)) || (classification.qaOnly && !singleLoadQaActive(true))) throw new Error("qa_dispatch_expired");
              return process({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: classification.chatType,
                action: classification.action,
                proposalId: classification.proposalId,
              });
            })()
            : Promise.reject(new Error("telegram_dispatch_review_processor_unavailable")))
        // Drop-load intake: deterministic parse here, proposal + receipt in
        // the database. Confirm-before-post: no load exists after this step.
        : classification.kind === "drop_load_message"
        ? await (ledger.processDropLoadUpdate
            ? ledger.processDropLoadUpdate({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: classification.chatType,
                messageId: identity.messageId ?? null,
                explicitCommand: classification.explicitCommand,
                parsed: parseDropLoadText(classification.text),
              })
            : Promise.reject(new Error("telegram_drop_load_processor_unavailable")))
        // Drop-load review tap: reviewer = callback_query.from.id; payload is
        // an untrusted locator. Permission and duplicate checks are in the DB.
        : classification.kind === "drop_load_action"
        ? await (ledger.processDropLoadActionUpdate
            ? ledger.processDropLoadActionUpdate({
                leaseToken: lease.leaseToken,
                updateId,
                payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: classification.chatType,
                action: classification.action,
                proposalId: classification.proposalId,
              })
            : Promise.reject(new Error("telegram_drop_load_processor_unavailable")))
        : classification.kind === "chat_migration"
        ? await (ledger.processChatMigration
            ? ledger.processChatMigration({
                leaseToken: lease.leaseToken, updateId, payloadHash,
                telegramUserId: identity.telegramUserId,
                oldChatId: classification.oldChatId,
                newChatId: classification.newChatId,
              })
            : ledger.recordIgnoredUpdate({
                leaseToken: lease.leaseToken, updateId, payloadHash,
                telegramUserId: identity.telegramUserId,
                telegramChatId: identity.telegramChatId,
                resultCode: "non_private_message",
              }))
        : classification.kind === "recruiter_query"
        ? await (ledger.processRecruiterQueryUpdate
            ? ledger.processRecruiterQueryUpdate({
                leaseToken: lease.leaseToken, updateId, payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: "private", query: classification.query,
              })
            : ledger.recordIgnoredUpdate({
                leaseToken: lease.leaseToken, updateId, payloadHash,
                telegramUserId: identity.telegramUserId,
                telegramChatId: identity.telegramChatId,
                resultCode: "non_start_message",
              }))
        : classification.kind === "recruiter_action"
        ? await (ledger.processRecruiterActionUpdate
            ? ledger.processRecruiterActionUpdate({
                leaseToken: lease.leaseToken, updateId, payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: classification.chatType,
                action: classification.action,
                targetId: classification.targetId,
              })
            : Promise.reject(new Error("telegram_recruiter_action_processor_unavailable")))
        : classification.kind === "quick_post_photo"
        ? await (ledger.processQuickPostPhotoUpdate
            ? ledger.processQuickPostPhotoUpdate({
                leaseToken: lease.leaseToken, updateId, payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: "private", fileId: classification.fileId,
              })
            : ledger.recordIgnoredUpdate({
                leaseToken: lease.leaseToken, updateId, payloadHash,
                telegramUserId: identity.telegramUserId,
                telegramChatId: identity.telegramChatId,
                resultCode: "non_start_message",
              }))
        : classification.kind === "lifecycle_action"
        ? await (ledger.processLifecycleUpdate
            ? ledger.processLifecycleUpdate({
                leaseToken: lease.leaseToken, updateId, payloadHash,
                telegramUserId: identity.telegramUserId as number,
                telegramChatId: identity.telegramChatId as number,
                chatType: classification.chatType,
                action: classification.action,
                loadId: classification.loadId,
                documentId: classification.documentId,
                kind: classification.kind2,
                messageId: identity.messageId ?? null,
                fileId: identity.fileId ?? null,
                fileUniqueId: identity.fileUniqueId ?? null,
                caption: identity.caption ?? null,
              })
            : ledger.recordIgnoredUpdate({
                leaseToken: lease.leaseToken, updateId, payloadHash,
                telegramUserId: identity.telegramUserId,
                telegramChatId: identity.telegramChatId,
                resultCode: "non_private_message",
              }))
        : await ledger.recordIgnoredUpdate({
            leaseToken: lease.leaseToken,
            updateId,
            payloadHash,
            telegramUserId: identity.telegramUserId,
            telegramChatId: identity.telegramChatId,
            resultCode: classification.resultCode,
          });
    } catch (error) {
      // No terminal receipt exists for this update, so the cursor must NOT
      // move past it and the rest of the batch must not be processed out of
      // order. The next tick re-reads this exact update.
      const errorCode = sanitizeErrorCode(error);
      // RB-3A.1. The classification KIND is the only added field: it is a
      // fixed internal vocabulary and carries no chat, user, payload or text.
      log("update_terminal_failed", {
        updateId,
        code: errorCode,
        kind: classification.kind,
      });
      await release();
      return { kind: "failed", errorCode, processed, advancedTo };
    }

    processed += 1;
    resultCodes.push(terminal.resultCode);
    log("update_terminal", {
      updateId,
      resultCode: terminal.resultCode,
      isNew: terminal.isNew,
    });

    // RB-3B-A. Processing feedback sent BEFORE the extraction call so the
    // recruiter sees visible progress during the model call. Best-effort:
    // after the committed terminal receipt, so a send failure can never
    // affect cursor correctness. Sent only for a fresh reservation, never
    // on replay.
    if (
      terminal.isNew &&
      terminal.resultCode === "quick_post_source_reserved" &&
      identity.telegramChatId !== null
    ) {
      try {
        const processing = await gateway.sendMessage({
          chatId: identity.telegramChatId,
          text: QUICK_POST_PROCESSING_TEXT,
        });
        if (!processing.ok) {
          log("quick_post_processing_send_failed", {
            updateId,
            code: processing.errorCode ?? "telegram_gateway_error",
          });
        }
      } catch (error) {
        log("quick_post_processing_send_failed", {
          updateId,
          code: sanitizeErrorCode(error),
        });
      }
    }

    // RB-3A. The canonical extractor runs ONLY for a source update that was
    // freshly RESERVED in the transaction above, and therefore exactly once per
    // unique Telegram update: a duplicate delivery reports the already-recorded
    // outcome (`isNew === false`) and never reaches this branch. The terminal
    // receipt is already committed, so nothing here can affect cursor
    // correctness; a crash before the outcome is persisted leaves the draft in
    // `extracting`, which is never auto-replayed.
    let quickPostFollowUp: TelegramTerminalResult | null = null;
    if (
      terminal.isNew &&
      terminal.resultCode === "quick_post_source_reserved" &&
      classification.kind === "quick_post_source"
    ) {
      const draftId = typeof terminal.draftId === "string" ? terminal.draftId : null;
      const actorUserId =
        typeof terminal.actorUserId === "string" ? terminal.actorUserId : null;

      if (draftId !== null && ledger.completeQuickPostExtraction) {
        let extracted: unknown | null = null;
        let errorCode: string | null = null;

        if (!deps.quickPostExtractor || actorUserId === null) {
          errorCode = "extractor_unavailable";
        } else {
          try {
            const outcome = await deps.quickPostExtractor.extract({
              actorUserId,
              text: classification.text,
            });
            if (outcome.ok === true) {
              extracted = outcome.extracted;
            } else {
              errorCode = outcome.errorCode;
            }
          } catch (error) {
            errorCode = sanitizeErrorCode(error);
          }
        }

        try {
          quickPostFollowUp = await ledger.completeQuickPostExtraction({
            draftId,
            extracted,
            errorCode,
          });
        } catch (error) {
          log("quick_post_extraction_persist_failed", {
            updateId,
            code: sanitizeErrorCode(error),
          });
        }
      }
    }



    // Best-effort user feedback. Deliberately AFTER the terminal receipt and
    // deliberately outside cursor correctness: a failed send must never make
    // the update look unprocessed.
    // RB-2B. A button tap is resolved by ANSWERING the callback. Only a newly
    // committed dispatch decision also gets the bounded group acknowledgement below.
    // Answering is not a state mutation, so it runs even for a
    // duplicate delivery (which reports the already-recorded outcome) and a
    // failure here can never re-apply or roll back the database action.
    if (identity.callbackQueryId != null) {
      const callbackQueryId = identity.callbackQueryId;
      if (gateway.answerCallbackQuery) {
        try {
          const answered = await gateway.answerCallbackQuery({
            callbackQueryId,
            // RB-3A. Quick Post taps get their OWN bounded answer vocabulary;
            // every RB-2B answer is unchanged.
            text: isRecruiterAskResultCode(terminal.resultCode)
              ? TELEGRAM_RECRUITER_ASK_ANSWERS[terminal.resultCode]
              : isQuickPostResultCode(terminal.resultCode)
              ? TELEGRAM_QUICK_POST_ANSWERS[terminal.resultCode]
              // TG-G1C. Only reachable when the gated g1 branch produced the
              // terminal; every RB-2B answer is unchanged.
              : classification.kind === "dispatch_review_action" &&
                  isDispatchReviewActionResultCode(terminal.resultCode)
              ? DISPATCH_REVIEW_ANSWERS[terminal.resultCode]
              : classification.kind === "lifecycle_action"
              ? (LIFECYCLE_ANSWERS[terminal.resultCode as LifecycleResultCode] ?? "Done.")
              : classification.kind === "drop_load_action" &&
                  terminal.resultCode.startsWith("drop_load_")
              ? DROP_LOAD_ANSWERS[terminal.resultCode as DropLoadResultCode]
              : composeConversationActionAnswer(terminal.resultCode),
          });
          if (!answered.ok) {
            log("answer_callback_failed", {
              updateId,
              code: answered.errorCode ?? "telegram_gateway_error",
            });
          }
        } catch (error) {
          log("answer_callback_failed", {
            updateId,
            code: sanitizeErrorCode(error),
          });
        }
      }
      // Message-confirm Cancel: replace the Send/Cancel card itself so no
      // stale buttons remain. The follow-up send below is the fallback if
      // editing is unavailable or fails.
      if (classification.kind === "recruiter_action" &&
          classification.action === "message_cancel" &&
          terminal.isNew === true &&
          terminal.resultCode === "recruiter_message_cancelled" &&
          identity.telegramChatId !== null && identity.messageId != null &&
          gateway.editMessageText) {
        try {
          const edited = await gateway.editMessageText({
            chatId: identity.telegramChatId,
            messageId: identity.messageId,
            text: TELEGRAM_RECRUITER_ASK_ANSWERS.recruiter_message_cancelled,
            buttons: null,
          });
          if (edited.ok) {
            terminal.followUpText = null;
          } else if (gateway.deleteMessage) {
            // Edit refused (live retest: ack arrived but the old card kept
            // its Send/Cancel buttons). Delete the stale card so no live
            // buttons remain; the follow-up ack still sends below.
            const deleted = await gateway.deleteMessage({
              chatId: identity.telegramChatId,
              messageId: identity.messageId,
            }).catch(() => ({ ok: false as const }));
            if (!deleted.ok) {
              log("message_cancel_delete_failed", { updateId });
            }
          }
        } catch (error) {
          log("message_cancel_edit_failed", {
            updateId,
            code: sanitizeErrorCode(error),
          });
          if (gateway.deleteMessage) {
            await gateway.deleteMessage({
              chatId: identity.telegramChatId,
              messageId: identity.messageId,
            }).catch(() => null);
          }
        }
      }
      // The QA RPC has committed and validated the exact load, proposal,
      // bound chat and reviewer. Its success is the authority, not callback
      // data. Use only the transport chat supplied to that same RPC; never
      // a payload/descriptor destination. Receipt replay suppresses retries.
      // Best-effort only: no outbox, status rewrite or cursor dependency.
      if (
        classification.kind === "dispatch_review_action" &&
        classification.qaOnly === true &&
        classification.action === "accept" &&
        classification.proposalId !== null &&
        terminal.isNew === true &&
        terminal.resultCode === "dispatch_review_accepted" &&
        singleLoadQaActive(true) &&
        identity.telegramChatId !== null && identity.telegramChatId < 0 &&
        (identity.chatType === "group" || identity.chatType === "supergroup")
      ) {
        try {
          const sent = await gateway.sendMessage({
            chatId: identity.telegramChatId,
            text: "✅ Cancellation confirmed for load HTP-QA-L2. Status: Cancelled. Review completed.",
          });
          if (!sent.ok) {
            log("qa_review_ack_failed", {
              code: sanitizeErrorCode(sent.errorCode ?? "telegram_gateway_error"),
            });
          }
        } catch (error) {
          log("qa_review_ack_failed", { code: sanitizeErrorCode(error) });
        }
      }
      // GENQA's service-only RPC committed the exact scoped cancellation.
      // Never derive the load reference or destination from callback data.
      if (
        classification.kind === "dispatch_review_action" &&
        classification.genQaOnly === true &&
        classification.action === "accept" &&
        terminal.isNew === true &&
        terminal.resultCode === "dispatch_review_accepted" &&
        genQaActive(deps.genQaEnabled ?? TELEGRAM_GENQA_GROUP_ACCEPTANCE_ENABLED) &&
        identity.telegramChatId === TELEGRAM_GENQA_CHAT_ID &&
        (identity.chatType === "group" || identity.chatType === "supergroup")
      ) {
        try {
          const sent = await gateway.sendMessage({
            chatId: identity.telegramChatId,
            text: "✅ Cancellation confirmed for QA load HTP-QA-GEN1. Status: Cancelled.",
          });
          if (!sent.ok) log("genqa_review_ack_failed", {
            code: sanitizeErrorCode(sent.errorCode ?? "telegram_gateway_error"),
          });
        } catch (error) {
          log("genqa_review_ack_failed", { code: sanitizeErrorCode(error) });
        }
      }
      // General RPC results are the authority. Never identify a load from
      // untrusted callback data; transport chat was passed to the same RPC.
      // One attempt after commit, never on replay or an unsuccessful decision.
      if (
        effectiveDispatchReviewEnabled() &&
        classification.kind === "dispatch_review_action" &&
        classification.qaOnly !== true &&
        classification.genQaOnly !== true &&
        classification.proposalId !== null &&
        terminal.isNew === true &&
        ((classification.action === "accept" && terminal.resultCode === "dispatch_review_accepted") ||
         (classification.action === "reject" && terminal.resultCode === "dispatch_review_rejected")) &&
        identity.telegramChatId !== null && Number.isSafeInteger(identity.telegramChatId) &&
        identity.telegramChatId < 0 &&
        (identity.chatType === "group" || identity.chatType === "supergroup")
      ) {
        try {
          const sent = await gateway.sendMessage({
            chatId: identity.telegramChatId,
            text: terminal.resultCode === "dispatch_review_accepted"
              ? "✅ Dispatch review confirmed. The approved load status was updated in HaulTrackerPro."
              : "❌ Dispatch review rejected. No load was changed.",
          });
          if (!sent.ok) log("dispatch_review_ack_failed", {
            code: sanitizeErrorCode(sent.errorCode ?? "telegram_gateway_error"),
          });
        } catch (error) {
          log("dispatch_review_ack_failed", { code: sanitizeErrorCode(error) });
        }
      }
      // Drop-load decision acknowledgement. The RPC result is the authority;
      // the reference comes from the RPC, never from callback data.
      if (
        classification.kind === "drop_load_action" &&
        terminal.isNew === true &&
        identity.telegramChatId !== null && identity.telegramChatId < 0 &&
        (identity.chatType === "group" || identity.chatType === "supergroup") &&
        ["drop_load_confirmed", "drop_load_cancelled", "drop_load_edit",
         "drop_load_undone", "drop_load_undo_expired"].includes(terminal.resultCode)
      ) {
        try {
          const ref = typeof terminal.dropLoadReference === "string" && terminal.dropLoadReference
            ? ` ${terminal.dropLoadReference}` : "";
          // Bert lock: no duplicate Undo. The pinned Active Load card below
          // IS the confirmation, with driver Accept/Reject + dispatcher
          // Cancel Load. Only ack separately if the card could not post.
          if (terminal.resultCode === "drop_load_confirmed" && terminal.lifecycleCardText) {
            // card follows; nothing else to send
          } else {
          const sent = await gateway.sendMessage({
            chatId: identity.telegramChatId,
            text: terminal.resultCode === "drop_load_confirmed"
              ? `✅ Load${ref} confirmed. Active Load card is pinned below: driver Accept/Reject, dispatcher Cancel Load.`
              : terminal.resultCode === "drop_load_cancelled"
              ? "✖️ Load review cancelled. No load was created."
              : DROP_LOAD_ANSWERS[terminal.resultCode as DropLoadResultCode],
          });
          }
          // ack send result is best-effort only
        } catch (error) {
          log("drop_load_ack_failed", { code: sanitizeErrorCode(error) });
        }
      }
    } else if (terminal.isNew && identity.telegramChatId !== null) {
      // Guidance uses the existing terminal receipt, so retries never send
      // twice. Read-only authorization failure cannot stall existing traffic.
      const groupFeedback = await getDispatchGroupFeedback(identity, deps.getDispatchGroupConnection);
      const dispatchGuidance = !groupFeedback && await getTelegramDispatchGuidance(identity,
        deps.authorizeDispatchGuidance, deps.dispatchGuidanceEnabled);
      const dropLoadCard = classification.kind === "drop_load_message" &&
          terminal.resultCode === "drop_load_proposed" &&
          typeof terminal.dropLoadProposalId === "string" &&
          terminal.dropLoadParsed
        ? composeDropLoadReviewCard({
            parsed: terminal.dropLoadParsed,
            driverName: terminal.dropLoadDriverName ?? null,
          })
        : null;
      const feedback = dropLoadCard
        ? (terminal.membershipWarning ? `${dropLoadCard}\n\n${terminal.membershipWarning}` : dropLoadCard)
        : classification.kind === "drop_load_message" &&
            terminal.resultCode.startsWith("drop_load_")
        ? DROP_LOAD_ANSWERS[terminal.resultCode as DropLoadResultCode]
        : terminal.resultCode === "link_success"
        ? TELEGRAM_LINK_SUCCESS_MESSAGE
        : terminal.resultCode === "link_rejected" ||
            terminal.resultCode === "invalid_start_command"
        ? TELEGRAM_LINK_FAILURE_MESSAGE
        : terminal.resultCode === "bind_success"
        ? connectedDispatchGroupText(TGG1B_DISPATCH_GROUP_REVIEW_ENABLED) +
          (terminal.membershipWarning ? `\n\n${terminal.membershipWarning}` : "")
        : terminal.resultCode === "bind_rejected"
        ? TELEGRAM_BIND_FAILURE_MESSAGE
        // RB-2C. One fixed, bounded acknowledgement per reply outcome. Sent
        // AFTER the committed transaction and strictly best-effort, so a send
        // failure can never re-write or undo the conversation message.
        : isConversationReplyResultCode(terminal.resultCode)
        ? TELEGRAM_CONVERSATION_REPLY_ANSWERS[terminal.resultCode]
        // RB-3B-A. The processing message was already sent before extraction,
        // and the review card arrives via quickPostMessages. Suppress the
        // redundant "Reading that job post…" answer here.
        : terminal.resultCode === "quick_post_source_reserved"
        ? null
        // RB-3A. One fixed, bounded reply per Quick Post message outcome. The
        // adapter may supply richer bounded copy; it never supplies extracted
        // content here.
        : isRecruiterAskResultCode(terminal.resultCode)
        ? (typeof terminal.followUpText === "string" && terminal.followUpText.length > 0
            ? terminal.followUpText
            : TELEGRAM_RECRUITER_ASK_ANSWERS[terminal.resultCode])
        : isQuickPostResultCode(terminal.resultCode)
        ? (typeof terminal.followUpText === "string" && terminal.followUpText.length > 0
            ? terminal.followUpText
            : TELEGRAM_QUICK_POST_ANSWERS[terminal.resultCode])
        // RB-1A / RB-1B. The adapter composes the menu text (and its URL-only
        // buttons) from the bounded descriptor; the orchestrator only
        // transports them.
        : isMenuResultCode(terminal.resultCode) &&
            typeof terminal.menuText === "string" &&
            terminal.menuText.length > 0
        ? terminal.menuText
        : groupFeedback;

      const feedbackButtons =
        feedback === null
          ? null
          : dropLoadCard && typeof terminal.dropLoadProposalId === "string"
          ? dropLoadReviewButtons(terminal.dropLoadProposalId)
          : isMenuResultCode(terminal.resultCode) &&
              Array.isArray(terminal.menuButtons) && terminal.menuButtons.length > 0
          ? terminal.menuButtons
          : (isQuickPostResultCode(terminal.resultCode) ||
              isRecruiterAskResultCode(terminal.resultCode)) &&
              Array.isArray(terminal.followUpButtons) &&
              terminal.followUpButtons.length > 0
          ? terminal.followUpButtons
          : feedback === groupFeedback && groupFeedback?.startsWith('Connected ·')
          ? deps.dispatchGuidanceButtons?.group ?? null
          : null;

      if (feedback !== null) {
        try {
          // `buttons` is omitted entirely when there are none, so every
          // pre-RB-1B outcome sends the exact payload it always sent.
          const sent = await gateway.sendMessage({
            chatId: identity.telegramChatId,
            text: feedback,
            ...(feedbackButtons ? { buttons: feedbackButtons } : {}),
          });
          if (!sent.ok) {
            log("send_message_failed", {
              updateId,
              code: sent.errorCode ?? "telegram_gateway_error",
            });
          }
        } catch (error) {
          log("send_message_failed", {
            updateId,
            code: sanitizeErrorCode(error),
          });
        }
      }
      if (dispatchGuidance) {
        try {
          await gateway.sendMessage({
            chatId: identity.telegramChatId,
            text: identity.chatType !== "private"
              ? connectedDispatchGroupText(TGG1B_DISPATCH_GROUP_REVIEW_ENABLED)
              : TGG1B_DISPATCH_GROUP_REVIEW_ENABLED
              ? "Dispatch access\nOpen HaulTrackerPro to use your dispatch tools. Use /help@HaulTrackerBot in your connected dispatch group for report commands."
              : TELEGRAM_DISPATCH_GUIDANCE_TEXT,
            buttons: identity.chatType === "private"
              ? deps.dispatchGuidanceButtons?.private
              : deps.dispatchGuidanceButtons?.group,
          });
        } catch {
          log("dispatch_guidance_send_failed");
        }
      }
    }

    // RB-3A. The bounded Quick Post follow-up: the review card after an
    // extraction, or the confirmation after a button tap. Strictly best-effort
    // and strictly AFTER the committed transaction — a send failure can never
    // create, re-create or undo an opportunity. Every string here is composed
    // by the adapter from the approved field list only.
    // Recruiter Call: contact card only after DB consent checks passed.
    if (terminal.isNew && terminal.contactCard && identity.telegramChatId !== null
        && gateway.sendContact) {
      try {
        await gateway.sendContact({
          chatId: identity.telegramChatId,
          phone: terminal.contactCard.phone,
          firstName: terminal.contactCard.firstName,
        });
      } catch (error) {
        log("contact_card_failed", { code: sanitizeErrorCode(error) });
      }
    }
    // Explicit group /status always gets one visible acknowledgement after
    // the card work. Other lifecycle taps/actions keep their existing card
    // or callback feedback, so this does not add spam to load updates.
    // Receipt replay (isNew=false) sends nothing, preventing duplicates.
    const explicitGroupStatus = terminal.isNew &&
      classification.kind === "lifecycle_action" &&
      classification.action === "status" &&
      identity.callbackQueryId == null &&
      identity.telegramChatId !== null && identity.telegramChatId < 0 &&
      (identity.chatType === "group" || identity.chatType === "supergroup");
    let statusAckText: string | null = explicitGroupStatus &&
        !terminal.lifecycleCardText
      ? terminal.resultCode === "lifecycle_no_active_load"
        ? TELEGRAM_STATUS_ACK.noActiveLoad
        : terminal.resultCode === "lifecycle_card"
        ? TELEGRAM_STATUS_ACK.refreshFailed
        : `Status checked. ${LIFECYCLE_ANSWERS[terminal.resultCode as LifecycleResultCode] ?? "No status change was made."}`
      : null;
    // Lifecycle card dedupe: edit/reuse the pinned Active Load card.
    // Explicit /status always carries a Checked time and prefers editing
    // the existing pinned card in place, even when that card still shows
    // the previous load (the same pinned message is transformed to the
    // current load and re-recorded under its load id). A replacement card
    // posts only when there is no pinned card to edit (or no same-load
    // card) or the edit is unavailable/fails; then the old pin/card are
    // removed and the replacement is pinned. Non-status lifecycle actions
    // keep their previous behavior. Pin warning at most once/day.
    if (terminal.isNew && terminal.lifecycleCardText &&
        identity.telegramChatId !== null && identity.telegramChatId < 0) {
      const chatId = identity.telegramChatId;
      try {
        // Visible refresh on every explicit /status: the checked time is
        // appended whether the card is edited in place, freshly posted,
        // or a replacement, so the refresh is always seen.
        const checked = new Intl.DateTimeFormat("en-US", {
          hour: "numeric", minute: "2-digit", second: "2-digit",
          timeZone: "America/Chicago",
        }).format(new Date());
        const text = explicitGroupStatus
          || (terminal.lifecycleExistingCard?.loadId === terminal.lifecycleLoadId
            && (terminal.lifecycleExistingCard?.lastCardMessageId != null
              || terminal.lifecycleExistingCard?.pinnedMessageId != null))
          ? `${terminal.lifecycleCardText}\nChecked ${checked} CT`
          : terminal.lifecycleCardText;
        const buttons = terminal.lifecycleCardButtons?.length
          ? terminal.lifecycleCardButtons : null;
        const hash = await sha256(text + JSON.stringify(buttons ?? []));
        const existing = terminal.lifecycleExistingCard ?? null;
        const documentNeedsKind =
          terminal.resultCode === "document_needs_kind";
        const sameLoad = existing !== null && terminal.lifecycleLoadId != null
          && !documentNeedsKind
          && existing.loadId === terminal.lifecycleLoadId;
        // Edit target: explicit /status prefers the pinned card even on a
        // load transition; without a pin it may still edit the same-load
        // last card. A different-load unpinned card is never edited, and
        // document_needs_kind never touches the Active Load card.
        const existingMid = documentNeedsKind
          ? null
          : explicitGroupStatus
          ? (existing?.pinnedMessageId
            ?? (sameLoad ? existing?.lastCardMessageId ?? null : null))
          : sameLoad
          ? (existing.lastCardMessageId ?? existing.pinnedMessageId)
          : null;
        const unchanged = sameLoad && existing.cardTextHash === hash;
        let cardMid: number | null = existingMid;
        let pinnedMid: number | null = !documentNeedsKind
            && (sameLoad || explicitGroupStatus)
          ? existing?.pinnedMessageId ?? null
          : null;
        let handled = false;
        let cardDelivered = false;
        let postedNewCard = false;
        // Distinct recorded card ids other than the one kept: duplicates
        // to clean up so only one Active Load card lives.
        const duplicateMids = (keepMid: number) => documentNeedsKind
          ? [] : [...new Set(
            [existing?.lastCardMessageId, existing?.pinnedMessageId]
              .filter((id): id is number =>
                typeof id === "number" && id !== keepMid))];
        const cleanupCards = async (mids: number[]) => {
          for (const mid of mids) {
            if (gateway.unpinMessage) {
              await gateway.unpinMessage({ chatId, messageId: mid }).catch(() => null);
            }
            if (gateway.deleteMessage) {
              await gateway.deleteMessage({ chatId, messageId: mid }).catch(() => null);
            }
            if (pinnedMid === mid) pinnedMid = null;
          }
        };

        if (existingMid !== null && gateway.editMessageText) {
          const edited = await gateway.editMessageText({
            chatId, messageId: existingMid, text, buttons,
          }).catch(() => ({ ok: false }));
          // "message is not modified" also means the card is already right.
          if (edited.ok || unchanged) {
            handled = true;
            cardDelivered = true;
            // /status edited one card in place: remove any distinct
            // duplicate (e.g. pinned vs last card) so only it lives.
            // Failures never block recording the refreshed card.
            if (explicitGroupStatus) {
              await cleanupCards(duplicateMids(existingMid));
            }
          }
        }
        if (!handled) {
          const sent = await gateway.sendMessage({
            chatId, text, ...(buttons ? { buttons } : {}),
          });
          const mid = sent.result?.message_id;
          if (sent.ok && typeof mid === "number") {
            cardMid = mid;
            cardDelivered = true;
            postedNewCard = true;
            // Replace old card: unpin + delete every distinct previous
            // card id recorded for this chat, after the new card is
            // posted (a failed post keeps the old card). Failures never
            // block pinning/recording the replacement.
            await cleanupCards(duplicateMids(mid));
          }
        }
        // Only a card that was actually delivered (edited in place or
        // freshly posted) may be pinned, warned about, or recorded.
        // When the edit fails and the replacement post also fails,
        // cardMid still points at the old card: pinning it or recording
        // it under the new load/hash would claim a refresh that never
        // reached the group. The old recorded card stays untouched.
        let pinWarned = false;
        if (cardDelivered && terminal.lifecyclePin && cardMid !== null
            && pinnedMid !== cardMid) {
          const pinned = gateway.pinMessage
            ? await gateway.pinMessage({ chatId, messageId: cardMid }).catch(() => ({ ok: false }))
            : { ok: false };
          if (pinned.ok) {
            pinnedMid = cardMid;
          } else {
            const warnedAt = existing?.pinWarningAt
              ? Date.parse(existing.pinWarningAt) : NaN;
            const warnDue = !Number.isFinite(warnedAt)
              || Date.now() - warnedAt > 24 * 3600_000;
            if (warnDue) {
              pinWarned = true;
              await gateway.sendMessage({ chatId,
                text: "⚠️ I could not pin the Active Load card. A group admin needs to make @HaulTrackerBot an admin with Pin Messages permission, then send /status here and I will pin it. The load is saved and on the board either way." });
            }
          }
        }
        if (cardDelivered && ledger.recordGroupCard
            && terminal.lifecycleLoadId && cardMid !== null
            && terminal.resultCode !== "document_needs_kind") {
          await ledger.recordGroupCard({
            telegramChatId: chatId, loadId: terminal.lifecycleLoadId,
            pinnedMessageId: pinnedMid, lastCardMessageId: cardMid,
            cardTextHash: hash, pinWarned,
          }).catch(() => null);
        }
        if (explicitGroupStatus) {
          // Truthful ack: an edited-in-place pinned card is "refreshed";
          // a newly posted card is "posted" (and pinned or not), never
          // dressed up as a refresh of the old card.
          statusAckText = !cardDelivered || cardMid === null
            ? TELEGRAM_STATUS_ACK.refreshFailed
            : postedNewCard
            ? pinnedMid === cardMid
              ? TELEGRAM_STATUS_ACK.pinnedPosted
              : terminal.lifecyclePin
              ? TELEGRAM_STATUS_ACK.postedNotPinned
              : TELEGRAM_STATUS_ACK.posted
            : pinnedMid === cardMid
            ? TELEGRAM_STATUS_ACK.pinnedRefreshed
            : terminal.lifecyclePin
            ? TELEGRAM_STATUS_ACK.refreshedNotPinned
            : TELEGRAM_STATUS_ACK.refreshed;
        }
      } catch (error) {
        log("lifecycle_card_failed", { code: sanitizeErrorCode(error) });
        if (explicitGroupStatus) {
          statusAckText = TELEGRAM_STATUS_ACK.refreshFailed;
        }
      }
    }
    if (statusAckText !== null && identity.telegramChatId !== null) {
      try {
        const sent = await gateway.sendMessage({
          chatId: identity.telegramChatId,
          text: statusAckText,
        });
        if (!sent.ok) {
          log("status_ack_failed", {
            updateId,
            code: sent.errorCode ?? "telegram_gateway_error",
          });
        }
      } catch (error) {
        log("status_ack_failed", {
          updateId,
          code: sanitizeErrorCode(error),
        });
      }
    }
    const quickPostMessages: Array<
      { text: string; buttons: TelegramInlineButton[][] | null }
    > = [];
    if (
      quickPostFollowUp !== null &&
      typeof quickPostFollowUp.followUpText === "string" &&
      quickPostFollowUp.followUpText.length > 0
    ) {
      quickPostMessages.push({
        text: quickPostFollowUp.followUpText,
        buttons: Array.isArray(quickPostFollowUp.followUpButtons) &&
            quickPostFollowUp.followUpButtons.length > 0
          ? quickPostFollowUp.followUpButtons
          : null,
      });
    }
    if (
      identity.callbackQueryId != null &&
      terminal.isNew &&
      (isQuickPostResultCode(terminal.resultCode) ||
        isRecruiterAskResultCode(terminal.resultCode)) &&
      typeof terminal.followUpText === "string" &&
      terminal.followUpText.length > 0
    ) {
      quickPostMessages.push({
        text: terminal.followUpText,
        buttons: Array.isArray(terminal.followUpButtons) &&
            terminal.followUpButtons.length > 0
          ? terminal.followUpButtons
          : null,
      });
    }
    if (quickPostMessages.length > 0 && identity.telegramChatId !== null) {
      for (const message of quickPostMessages) {
        try {
          const sent = await gateway.sendMessage({
            chatId: identity.telegramChatId,
            text: message.text,
            ...(message.buttons ? { buttons: message.buttons } : {}),
          });
          if (!sent.ok) {
            log("quick_post_send_failed", {
              updateId,
              code: sent.errorCode ?? "telegram_gateway_error",
            });
          }
        } catch (error) {
          log("quick_post_send_failed", {
            updateId,
            code: sanitizeErrorCode(error),
          });
        }
      }
    }



    try {
      advancedTo = await ledger.advanceCursor(lease.leaseToken, updateId);
    } catch (error) {
      const errorCode = sanitizeErrorCode(error);
      log("cursor_advance_failed", { updateId, code: errorCode });
      await release();
      return { kind: "failed", errorCode, processed, advancedTo };
    }
  }

  await release();
  log("poll_complete", { processed, advancedTo: advancedTo ?? -1 });
  return { kind: "ok", processed, advancedTo, resultCodes };
}

// ───────────────── RB-2A — outbound conversation alert drain ─────────────────
//
// A recruiter-facing notification companion for conversations that ALREADY
// exist in HaulTrackerPro. Contract:
//   * the database owns eligibility, recruiter authorization, tenant scoping
//     and recipient resolution — this code only renders and sends;
//   * private linked recruiter chats only; RB-2B adds Accept / Pass callback
//     buttons whose payload is an untrusted locator re-authorized server-side;
//   * no driver identity, contact detail or profile data is representable
//     here: the only variable content is the opportunity title the recipient
//     can already see in their own workspace;
//   * a row is marked delivered ONLY after Telegram confirms; any failure is
//     reported back for a retry;
//   * the drain runs AFTER inbound polling and can never throw into it, so an
//     outbound failure can never stall cursor advancement.

/** One claimed outbound alert, as returned by the claim RPC. */
export interface TelegramAlertClaim {
  alertId: string;
  /** RB-2B. Conversation locator for the Accept / Pass buttons. An opaque id
   *  only — possession confers nothing; every tap is re-authorized. */
  threadId: string;
  /** Private chat id of the linked recruiter. Never a group chat. */
  telegramChatId: number;
  /** Recruiter-visible opportunity title, or null. Never driver data. */
  opportunityTitle: string | null;
}

export interface TelegramAlertOutbox {
  claimConversationAlerts(limit: number): Promise<TelegramAlertClaim[]>;
  /** RB-2C. The delivered Telegram message id (and its chat) are persisted so
   *  a later recruiter REPLY to that exact message can be resolved back to
   *  this conversation. Transport identifiers only — never driver data. */
  markConversationAlertSent(
    alertId: string,
    telegramMessageId: number | null,
    telegramChatId: number | null,
  ): Promise<void>;
  markConversationAlertFailed(alertId: string, errorCode: string): Promise<void>;
}

export interface TelegramAlertDrainDeps {
  outbox: TelegramAlertOutbox;
  gateway: TelegramGateway;
  /** Proven recruiter conversations inbox route. */
  conversationsUrl: string;
  log?: TelegramPollLogger;
}

export interface TelegramAlertDrainResult {
  claimed: number;
  sent: number;
  failed: number;
}

export const TELEGRAM_ALERT_DRAIN_LIMIT = 10;

export const TELEGRAM_ALERT_HEADER = "HaulTrackerPro — new driver conversation";
export const TELEGRAM_ALERT_GENERIC_BODY =
  "A driver started a conversation with your workspace. Open HaulTrackerPro to read it and reply.";
/** RB-2C. Explains the ONLY supported routing: an explicit Telegram reply to
 *  this exact alert. Makes no availability or employment promise. */
export const TELEGRAM_ALERT_REPLY_HINT =
  "Accept the conversation, then reply to this alert to message the driver.";
export const TELEGRAM_ALERT_BUTTON_LABEL = "Open Conversations";
export const TELEGRAM_ALERT_ACCEPT_LABEL = "✅ Accept";
export const TELEGRAM_ALERT_PASS_LABEL = "❌ Pass";

/** Privacy-safe copy. The opportunity title is the ONLY variable element. */
export function composeConversationAlertText(
  opportunityTitle: string | null,
): string {
  const title = typeof opportunityTitle === "string" ? opportunityTitle.trim() : "";
  if (title.length === 0) {
    return `${TELEGRAM_ALERT_HEADER}\n\n${TELEGRAM_ALERT_GENERIC_BODY}\n\n${TELEGRAM_ALERT_REPLY_HINT}`;
  }
  return `${TELEGRAM_ALERT_HEADER}\n\nOpportunity: ${title.slice(0, 120)}\n\n${TELEGRAM_ALERT_GENERIC_BODY}\n\n${TELEGRAM_ALERT_REPLY_HINT}`;
}

/** RB-2B. Accept / Pass carry compact versioned callback data; Open
 *  Conversations stays URL-only. No driver data is representable in either. */
export function composeConversationAlertButtons(
  conversationsUrl: string,
  threadId: string,
): TelegramInlineButton[][] {
  return [
    [
      {
        text: TELEGRAM_ALERT_ACCEPT_LABEL,
        callbackData: composeConversationActionData("accept", threadId),
      },
      {
        text: TELEGRAM_ALERT_PASS_LABEL,
        callbackData: composeConversationActionData("pass", threadId),
      },
    ],
    [{ text: TELEGRAM_ALERT_BUTTON_LABEL, url: conversationsUrl }],
  ];
}

// RB-2B. Bounded, privacy-safe callback answers. One fixed string per terminal
// outcome — never an error detail, a driver name or any workspace data.
export const TELEGRAM_CONVERSATION_ACTION_ANSWERS: Record<
  TelegramConversationActionResultCode,
  string
> = {
  conversation_accepted: "Accepted — conversation is now active.",
  conversation_passed: "Passed — conversation closed.",
  conversation_already_handled: "This conversation was already handled.",
  conversation_action_unavailable: "This conversation is no longer available.",
  conversation_action_denied: "You can't act on this conversation.",
  conversation_action_invalid: "This action is no longer valid.",
};

export function composeConversationActionAnswer(
  resultCode: TelegramResultCode,
): string {
  return Object.prototype.hasOwnProperty.call(
      TELEGRAM_CONVERSATION_ACTION_ANSWERS,
      resultCode,
    )
    ? TELEGRAM_CONVERSATION_ACTION_ANSWERS[
        resultCode as TelegramConversationActionResultCode
      ]
    : TELEGRAM_CONVERSATION_ACTION_ANSWERS.conversation_action_invalid;
}

/** Drains claimed outbound alerts. Never throws. */
export async function runTelegramAlertDrain(
  deps: TelegramAlertDrainDeps,
): Promise<TelegramAlertDrainResult> {
  const log: TelegramPollLogger = deps.log ?? (() => {});
  const result: TelegramAlertDrainResult = { claimed: 0, sent: 0, failed: 0 };

  let claims: TelegramAlertClaim[];
  try {
    claims = await deps.outbox.claimConversationAlerts(TELEGRAM_ALERT_DRAIN_LIMIT);
  } catch (error) {
    log("alert_claim_failed", { code: sanitizeErrorCode(error) });
    return result;
  }

  result.claimed = claims.length;
  if (claims.length === 0) return result;

  for (const claim of claims) {
    let errorCode: string | null = null;
    // RB-2C. Captured ONLY on a confirmed send, and used ONLY as the reply
    // locator for this alert.
    let sentMessageId: number | null = null;
    try {
      const sent = await deps.gateway.sendMessage({
        chatId: claim.telegramChatId,
        text: composeConversationAlertText(claim.opportunityTitle),
        buttons: composeConversationAlertButtons(
          deps.conversationsUrl,
          claim.threadId,
        ),
      });
      if (!sent.ok) {
        errorCode = sent.errorCode ?? "telegram_gateway_error";
      } else {
        const id = sent.result?.message_id;
        sentMessageId =
          typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : null;
      }
    } catch (error) {
      errorCode = sanitizeErrorCode(error);
    }

    try {
      if (errorCode === null) {
        await deps.outbox.markConversationAlertSent(
          claim.alertId,
          sentMessageId,
          claim.telegramChatId,
        );
        result.sent += 1;
      } else {
        await deps.outbox.markConversationAlertFailed(claim.alertId, errorCode);
        result.failed += 1;
        log("alert_send_failed", { code: errorCode });
      }
    } catch (error) {
      // The row stays 'claimed' and is reconciled by its own attempt bound;
      // delivery is never falsely recorded.
      log("alert_mark_unresolved", { alertId: claim.alertId });
      log("alert_mark_failed", { code: sanitizeErrorCode(error) });
    }
  }

  log("alert_drain_complete", {
    claimed: result.claimed,
    sent: result.sent,
    failed: result.failed,
  });
  return result;
}


// ────────── RB-2D — outbound driver-message delivery drain (one way) ──────────
//
// Delivers a canonical CF-1 DRIVER message into the recruiter's private
// @HaulTrackerBot chat. Contract:
//   * the database owns eligibility, echo prevention, the post-acceptance
//     cutoff, recipient resolution and re-authorization — this code only
//     renders and sends;
//   * the ONLY variable content is the driver's own conversation message body,
//     which the driver deliberately sent to this recruiter in an accepted
//     conversation. No profile, contact, load, financial or inferred data is
//     representable here;
//   * plain text only — no parse_mode, no HTML, no Markdown, no buttons — so
//     message content can never be interpreted as formatting or injection;
//   * the body is NEVER truncated or otherwise mutated;
//   * a row is marked delivered ONLY after Telegram confirms, and the
//     confirmed message id is persisted so the recruiter can reply to it;
//   * the drain runs AFTER inbound polling and after the alert drain, in its
//     own isolated scope, and can never throw into them.

/** One claimed outbound driver message, as returned by the claim RPC. */
export interface TelegramMessageDeliveryClaim {
  deliveryId: string;
  /** Private chat id of the linked recruiter. Never a group chat. */
  telegramChatId: number;
  /** Canonical CF-1 driver message body, read at claim time. */
  messageBody: string;
}

export interface TelegramMessageDeliveryOutbox {
  claimConversationMessageDeliveries(
    limit: number,
  ): Promise<TelegramMessageDeliveryClaim[]>;
  /** The delivered Telegram message id (and its chat) are persisted so a later
   *  recruiter REPLY to that exact message resolves back to this conversation
   *  through the RB-2C bridge. Transport identifiers only. */
  markConversationMessageDeliverySent(
    deliveryId: string,
    telegramMessageId: number | null,
    telegramChatId: number | null,
  ): Promise<void>;
  markConversationMessageDeliveryFailed(
    deliveryId: string,
    errorCode: string,
  ): Promise<void>;
}

export interface TelegramMessageDeliveryDrainDeps {
  outbox: TelegramMessageDeliveryOutbox;
  gateway: TelegramGateway;
  log?: TelegramPollLogger;
}

export interface TelegramMessageDeliveryDrainResult {
  claimed: number;
  sent: number;
  failed: number;
}

export const TELEGRAM_MESSAGE_DELIVERY_DRAIN_LIMIT = 10;

/** Fixed, privacy-safe prefix. Names nobody and reveals nothing the recipient
 *  does not already have in their own workspace. */
export const TELEGRAM_MESSAGE_DELIVERY_PREFIX = "Driver message:\n\n";

/** Telegram's hard sendMessage limit. The canonical CF-1 body limit is 4000,
 *  so prefix + body stays inside it; the guard below exists so that contract
 *  can never be violated silently. */
export const TELEGRAM_SEND_MESSAGE_MAX_CHARS = 4096;

/** Composes the outbound text. The driver's body is never truncated: if the
 *  prefix would push it past Telegram's limit the body is sent alone, and a
 *  body that cannot fit at all is refused rather than mutated. */
export function composeDriverMessageText(body: string): string | null {
  const text = `${TELEGRAM_MESSAGE_DELIVERY_PREFIX}${body}`;
  if (text.length <= TELEGRAM_SEND_MESSAGE_MAX_CHARS) return text;
  if (body.length <= TELEGRAM_SEND_MESSAGE_MAX_CHARS) return body;
  return null;
}

/** Drains claimed outbound driver messages. Never throws. */
export async function runTelegramMessageDeliveryDrain(
  deps: TelegramMessageDeliveryDrainDeps,
): Promise<TelegramMessageDeliveryDrainResult> {
  const log: TelegramPollLogger = deps.log ?? (() => {});
  const result: TelegramMessageDeliveryDrainResult = {
    claimed: 0,
    sent: 0,
    failed: 0,
  };

  let claims: TelegramMessageDeliveryClaim[];
  try {
    claims = await deps.outbox.claimConversationMessageDeliveries(
      TELEGRAM_MESSAGE_DELIVERY_DRAIN_LIMIT,
    );
  } catch (error) {
    log("message_delivery_claim_failed", { code: sanitizeErrorCode(error) });
    return result;
  }

  result.claimed = claims.length;
  if (claims.length === 0) return result;

  for (const claim of claims) {
    const text = composeDriverMessageText(claim.messageBody);
    if (text === null) {
      try {
        await deps.outbox.markConversationMessageDeliveryFailed(
          claim.deliveryId,
          "message_too_long_for_telegram",
        );
      } catch (error) {
        log("message_delivery_mark_failed", { code: sanitizeErrorCode(error) });
      }
      result.failed += 1;
      continue;
    }

    let errorCode: string | null = null;
    let sentMessageId: number | null = null;
    try {
      // Plain text ONLY: no buttons, no parse_mode, nothing that could turn
      // driver content into markup.
      const sent = await deps.gateway.sendMessage({
        chatId: claim.telegramChatId,
        text,
      });
      if (!sent.ok) {
        errorCode = sent.errorCode ?? "telegram_gateway_error";
      } else {
        const id = sent.result?.message_id;
        sentMessageId =
          typeof id === "number" && Number.isSafeInteger(id) && id > 0 ? id : null;
      }
    } catch (error) {
      errorCode = sanitizeErrorCode(error);
    }

    try {
      if (errorCode === null) {
        await deps.outbox.markConversationMessageDeliverySent(
          claim.deliveryId,
          sentMessageId,
          claim.telegramChatId,
        );
        result.sent += 1;
      } else {
        await deps.outbox.markConversationMessageDeliveryFailed(
          claim.deliveryId,
          errorCode,
        );
        result.failed += 1;
        log("message_delivery_send_failed", { code: errorCode });
      }
    } catch (error) {
      // Telegram may already have delivered this message, so the row stays
      // 'claimed' and is NEVER auto-reclaimed. Delivery is never falsely
      // recorded and never duplicated.
      log("message_delivery_mark_unresolved", { deliveryId: claim.deliveryId });
      log("message_delivery_mark_failed", { code: sanitizeErrorCode(error) });
    }
  }

  log("message_delivery_drain_complete", {
    claimed: result.claimed,
    sent: result.sent,
    failed: result.failed,
  });
  return result;
}

// ─────────────── TG-G1C — dispatch review outbox drain (gated) ───────────────
//
// Runs AFTER inbound polling and lease release, in its own isolated scope. It
// is the ONLY path that sends a dispatch review card. With the compile-time
// gate off it returns before any claim/RPC/send. Delivery is at-least-once: a
// crash between a successful send and the ack lets the SQL lease expire and
// the card may be re-sent (visible duplicate). Only bounded failure codes are
// persisted or logged — never provider text, chat content or secrets.

export const TELEGRAM_DISPATCH_REVIEW_DRAIN_LIMIT = 10;

export function classifyDispatchDeliveryFailure(
  response: { status: number; errorCode?: string },
): DispatchDeliveryFailure {
  const s = response.status;
  if (s === 429) return "rate_limited";
  if (s === 403) return "chat_unavailable";
  if (s >= 500) return "telegram_server";
  if (s >= 400) return "telegram_rejected";
  if (response.errorCode === "telegram_gateway_timeout") return "timeout";
  if (s === 0) return "network";
  return "unknown";
}

export interface TelegramDispatchReviewDrainResult {
  status: "disabled" | "ok" | "failed";
  sent: number;
  retried: number;
  leaseLost: number;
}

export async function runDispatchReviewDeliveryDrain(deps: {
  ledger: DispatchDeliveryLedger;
  gateway: TelegramGateway;
  log?: TelegramPollLogger;
  /** Synthetic-test injection ONLY; production uses the compile-time gate. */
  enabled?: boolean;
  singleLoadQaEnabled?: boolean;
  genQaEnabled?: boolean;
  qaLedger?: DispatchDeliveryLedger;
  genQaLedger?: DispatchDeliveryLedger;
  limit?: number;
}): Promise<TelegramDispatchReviewDrainResult> {
  const enabled = (deps.enabled ?? TGG1B_DISPATCH_GROUP_REVIEW_ENABLED) === true;
  const qaEnabled = singleLoadQaActive(deps.singleLoadQaEnabled);
  const genEnabled = genQaActive(deps.genQaEnabled);
  const result: TelegramDispatchReviewDrainResult = { status: "ok", sent: 0, retried: 0, leaseLost: 0 };
  if (dispatchModesConflict(enabled, deps.singleLoadQaEnabled ?? TELEGRAM_SINGLE_LOAD_QA_ENABLED, deps.genQaEnabled ?? TELEGRAM_GENQA_GROUP_ACCEPTANCE_ENABLED)) return { ...result, status: "failed" };
  if (!enabled && !qaEnabled && !genEnabled) return { ...result, status: "disabled" };
  if (qaEnabled && !deps.qaLedger) return { ...result, status: "failed" };
  if (genEnabled && !deps.genQaLedger) return { ...result, status: "failed" };
  const deliveryLedger = genEnabled && deps.genQaLedger ? guardGenQaDelivery(deps.genQaLedger) : qaEnabled && deps.qaLedger ? guardSingleLoadQaDelivery(deps.qaLedger) : deps.ledger;
  const log: TelegramPollLogger = deps.log ?? (() => {});
  const limit = Math.max(0, Math.min(deps.limit ?? TELEGRAM_DISPATCH_REVIEW_DRAIN_LIMIT, 50));
  const port = {
    deliver: async (input: { chatId: number; text: string; buttons: { text: string; callbackData: string }[][] }) => {
      const response = await deps.gateway.sendMessage({
        chatId: input.chatId,
        text: input.text,
        buttons: input.buttons.map((row) => row.map((b) => ({ text: b.text, callbackData: b.callbackData }))),
      });
      const messageId = response.result?.message_id;
      if (response.ok && response.status >= 200 && response.status < 300 && typeof messageId === "number") {
        return { ok: true as const, messageId };
      }
      return { ok: false as const, code: classifyDispatchDeliveryFailure(response) };
    },
  };
  for (let i = 0; i < limit; i++) {
    let outcome: Awaited<ReturnType<typeof processDispatchDelivery>>;
    try {
      outcome = await processDispatchDelivery(deliveryLedger, port, true);
    } catch (error) {
      log("dispatch_review_drain_failed", { code: sanitizeErrorCode(error) });
      return { ...result, status: "failed" };
    }
    if (outcome === "empty" || outcome === "disabled") break;
    if (outcome === "sent") result.sent += 1;
    else if (outcome === "retry") result.retried += 1;
    else result.leaseLost += 1;
    log("dispatch_review_delivery", { outcome });
  }
  return result;
}
