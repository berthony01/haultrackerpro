// Recruiter ask-the-bot gaps: parser + driver card, update classification
// ordering, Active Load card dedupe through the real poll orchestrator
// (fake gateway/ledger), contact-card gating, sequential Quick Post
// essentials, and source contracts for the three 20261219040x migrations.
// No real Telegram, no database, no production code changes.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  composeDriverCardText,
  driverNextAction,
  parseRecruiterAsk,
  type RecruiterDriverCard,
} from "../../supabase/functions/_shared/telegram-recruiter-ask";
import {
  ESSENTIAL_PROMPTS,
  nextEssentialField,
  opportunityMissingEssentials,
  type EssentialField,
} from "../../supabase/functions/_shared/telegram-load-lifecycle";
import {
  classifyUpdate,
  composeRecruiterActionData,
  isRecruiterCallbackData,
  parseRecruiterActionData,
  runTelegramPoll,
  TELEGRAM_STATUS_ACK,
  type TelegramGateway,
  type TelegramPollLedger,
  type TelegramTerminalResult,
} from "../../supabase/functions/_shared/telegram-poll-ingest";

const root = resolve(__dirname, "../..");
const readMigration = (name: string) =>
  readFileSync(resolve(root, "supabase/migrations", name), "utf8");
const SQL_40000 = readMigration("20261219040000_recruiter_ask_bot_gaps.sql");
const SQL_40100 = readMigration("20261219040100_recruiter_ask_bot_rpcs.sql");
const SQL_40200 = readMigration("20261219040200_essential_answers_timeline.sql");
const ALL_SQL = [SQL_40000, SQL_40100, SQL_40200].join("\n");

const APP_ID = "11111111-1111-4111-8111-111111111111";
const LOAD_ID = "22222222-2222-4222-8222-222222222222";
const USER = 7001;
const GROUP_CHAT = -1001234567890;

// ── Parser ──────────────────────────────────────────────────────────────────

describe("parseRecruiterAsk — supported anchored forms", () => {
  it("status forms", () => {
    for (const [text, name] of [
      ["where is Tony", "Tony"],
      ["Where is Tony Smith", "Tony Smith"],
      ["  where   is   Tony   Smith  ", "Tony Smith"],
      ["status of Tony", "Tony"],
      ["STATUS OF Tony Smith", "Tony Smith"],
      ["what's going on with Tony", "Tony"],
      ["what is going on with Tony Smith", "Tony Smith"],
      ["update on Tony", "Tony"],
      ["where is Tony in process", "Tony"],
      ["where is Tony Smith in the process", "Tony Smith"],
      ["where is Mary-Jane O'Brien", "Mary-Jane O'Brien"],
    ] as const) {
      expect(parseRecruiterAsk(text), text).toEqual({
        intent: "status", nameQuery: name, messageBody: null,
      });
    }
  });

  it("signed forms", () => {
    for (const [text, name] of [
      ["did Tony sign", "Tony"],
      ["did Tony sign?", "Tony"],
      ["did Tony Smith sign the contract", "Tony Smith"],
      ["Did Tony sign the contract?", "Tony"],
      ["has Tony signed", "Tony"],
      ["has Tony Smith signed?", "Tony Smith"],
    ] as const) {
      expect(parseRecruiterAsk(text), text).toEqual({
        intent: "signed", nameQuery: name, messageBody: null,
      });
    }
  });

  it("call form", () => {
    expect(parseRecruiterAsk("call Tony")).toEqual({
      intent: "call", nameQuery: "Tony", messageBody: null,
    });
    expect(parseRecruiterAsk("Call Tony Smith")).toEqual({
      intent: "call", nameQuery: "Tony Smith", messageBody: null,
    });
    expect(parseRecruiterAsk("call Al")).toEqual({
      intent: "call", nameQuery: "Al", messageBody: null,
    });
  });

  it("message forms keep the body verbatim (colons inside body survive)", () => {
    expect(parseRecruiterAsk("message Tony: Are you ready to start Monday?")).toEqual({
      intent: "message", nameQuery: "Tony",
      messageBody: "Are you ready to start Monday?",
    });
    expect(parseRecruiterAsk("tell Tony Smith: Call me at 5:30 about the Dallas: load")).toEqual({
      intent: "message", nameQuery: "Tony Smith",
      messageBody: "Call me at 5:30 about the Dallas: load",
    });
    expect(parseRecruiterAsk("text Mary-Jane O'Brien:  Orientation is at 8am. ")).toEqual({
      intent: "message", nameQuery: "Mary-Jane O'Brien",
      messageBody: "Orientation is at 8am.",
    });
    // Multi-line body is fine as long as the whole text stays within the cap.
    expect(parseRecruiterAsk("message Tony: line one\nline two")?.messageBody)
      .toBe("line one\nline two");
  });

  it("a pasted job post is never eaten as a query", () => {
    const jobPost = [
      "CDL-A Regional Dry Van, Dallas TX hiring area",
      "$0.65/mile all miles, detention $25/hr after 2 hrs",
      "Home weekly, 2,400 mi/week, 1 year experience.",
      "Call Tony at 555-0100 to apply today!",
    ].join("\n");
    expect(parseRecruiterAsk(jobPost)).toBeNull();
    // Single-line job-ish text with digits/punctuation does not anchor-match.
    expect(parseRecruiterAsk(
      "CDL-A driver needed in Dallas, TX - $1,800/week, home weekly, dry van",
    )).toBeNull();
    expect(parseRecruiterAsk("Call Tony at 555-0100 to apply")).toBeNull();
    expect(parseRecruiterAsk("Where is Tony going after orientation on Monday 12/22?"))
      .toBeNull();
  });

  it("non-anchored / ordinary sentences are ignored", () => {
    for (const text of [
      "Please call Tony",
      "I called Tony yesterday",
      "Tony signed the contract yesterday",
      "did Tony sign the contract yesterday?",
      "message Tony", // no colon, no body
      "message Tony:", // empty body
      "message Tony:   ",
      "where is T", // name too short
      "call T",
      "hello there",
      "",
      "   ",
    ]) {
      expect(parseRecruiterAsk(text), text).toBeNull();
    }
  });

  it("slash commands are ignored by the parser", () => {
    for (const text of ["/status", "/status Tony", "/call Tony", "/where is Tony",
      "/message Tony: hi", "/post"]) {
      expect(parseRecruiterAsk(text), text).toBeNull();
    }
  });

  it("long text (>500 chars) is ignored, boundary at 500", () => {
    const atCap = `message Tony: ${"x".repeat(500 - "message Tony: ".length)}`;
    expect(atCap.length).toBe(500);
    expect(parseRecruiterAsk(atCap)?.intent).toBe("message");
    expect(parseRecruiterAsk(`${atCap}x`)).toBeNull();
    expect(parseRecruiterAsk(`where is ${"Tony ".repeat(120)}`)).toBeNull();
    expect(parseRecruiterAsk("x".repeat(501))).toBeNull();
  });

  it("non-string input is ignored", () => {
    for (const value of [null, undefined, 42, {}, [], true]) {
      expect(parseRecruiterAsk(value)).toBeNull();
    }
  });
});

// ── Driver card + next action ───────────────────────────────────────────────

const PHONE = "+1 555-010-1234";
const card = (over: Partial<RecruiterDriverCard> = {}): RecruiterDriverCard => ({
  application_id: APP_ID,
  driver_name: "Tony Smith",
  opportunity_title: "CDL-A Regional Dry Van",
  application_status: "qualified",
  contract_status: null,
  thread_status: "active",
  last_contact_at: "2026-12-18T12:00:00Z",
  applications_in_workspace: 1,
  phone_released: true,
  phone: PHONE,
  preferred_contact_method: "call",
  allow_calls: true,
  preferred_call_times: "mornings",
  follow_up_at: null,
  ...over,
});

describe("driver card — signed means exactly 'signed'", () => {
  it("approved is NOT signed, in the signed answer or the next action", () => {
    const approved = card({ contract_status: "approved" });
    const text = composeDriverCardText(approved, "signed");
    expect(text).toMatch(/^Not yet\. Tony Smith's contract status is approved\./);
    expect(text).not.toMatch(/^Yes\./);
    expect(driverNextAction(approved))
      .toBe("Contract is out. Follow up so the driver reviews and signs.");
    expect(driverNextAction(approved)).not.toMatch(/onboarding/i);
    // Same truth on a status card.
    const status = composeDriverCardText(approved, "status");
    expect(status).toContain("Contract: approved");
    expect(status).toContain("Next: Contract is out.");
  });

  it("only the exact status 'signed' answers yes / onboarding", () => {
    const signed = card({ contract_status: "signed" });
    expect(composeDriverCardText(signed, "signed"))
      .toMatch(/^Yes\. Tony Smith's contract status is signed\./);
    expect(driverNextAction(signed))
      .toBe("Contract signed. Move to onboarding and dispatch setup.");
    for (const nearMiss of ["Signed", "SIGNED", "signed ", "countersigned",
      "approved_signed", "sent", "pending_signature"]) {
      const c = card({ contract_status: nearMiss });
      expect(composeDriverCardText(c, "signed"), nearMiss).not.toMatch(/^Yes\./);
      expect(driverNextAction(c), nearMiss).not.toMatch(/onboarding/i);
    }
  });

  it("no contract yet says so plainly", () => {
    const none = card({ contract_status: null });
    expect(composeDriverCardText(none, "signed"))
      .toMatch(/^No contract sent to Tony Smith yet\./);
    expect(composeDriverCardText(none, "status")).not.toContain("Contract:");
  });

  it("contract state outranks application stage for the next action", () => {
    expect(driverNextAction(card({
      application_status: "hired", contract_status: "sent",
    }))).toMatch(/Contract is out/);
    expect(driverNextAction(card({
      application_status: "declined", contract_status: "signed",
    }))).toMatch(/onboarding/);
  });

  it("stage next actions without a contract", () => {
    const cases: Array<[string, string]> = [
      ["new", "Review the application, then message or call the driver."],
      ["pending", "Review the application, then message or call the driver."],
      ["contacted", "Keep the conversation moving toward qualified."],
      ["qualified", "Send the contract to this driver."],
      ["hired", "Hired. Connect dispatch and the driver group."],
      ["declined", "Open the record for the full history."],
      ["withdrawn", "Open the record for the full history."],
      ["something_else", "Open the record for the full history."],
    ];
    for (const [status, expected] of cases) {
      expect(driverNextAction(card({ application_status: status })), status)
        .toBe(expected);
    }
  });
});

describe("driver card — phone is never printed in card text", () => {
  it("released + calls allowed: best time shown, number withheld, every intent", () => {
    for (const intent of ["status", "signed", "message", "call"] as const) {
      const text = composeDriverCardText(card(), intent);
      expect(text, intent).not.toContain(PHONE);
      expect(text, intent).not.toContain("555");
      expect(text, intent).toContain("Best call time: mornings");
    }
  });

  it("not released: says so, number withheld even if present on the record", () => {
    const text = composeDriverCardText(
      card({ phone_released: false, phone: PHONE }), "call");
    expect(text).toContain("Call not placed");
    expect(text).not.toContain("555");
    expect(text).not.toContain("Best call time");
  });

  it("released but opted out of calls: message instead, number withheld", () => {
    const text = composeDriverCardText(card({ allow_calls: false }), "call");
expect(text).toContain("Call not placed");
    expect(text).not.toContain("555");
    expect(text).not.toContain("Best call time");
  });

  it("released, calls allowed, no preferred time: no phone line at all", () => {
    const text = composeDriverCardText(
      card({ preferred_call_times: null }), "status");
    expect(text).not.toContain("555");
    expect(text).not.toMatch(/Phone|Best call time/);
  });

  it("card carries opportunity, dates, and multi-application note only when >1", () => {
    const text = composeDriverCardText(card({
      applications_in_workspace: 3,
      follow_up_at: "2026-12-22T12:00:00Z",
    }), "status");
    expect(text).toContain("Tony Smith — Qualified");
    expect(text).toContain("Opportunity: CDL-A Regional Dry Van");
    expect(text).toContain("Last contact: 12/18/2026");
    expect(text).toContain("Follow-up: 12/22/2026");
    expect(text).toContain(
      "Note: 3 applications from this driver in your workspace.");
    expect(composeDriverCardText(card(), "status"))
      .not.toContain("applications from this driver");
    expect(composeDriverCardText(
      card({ opportunity_title: null, last_contact_at: null }), "status"))
      .not.toMatch(/Opportunity:|Last contact:/);
  });
});

// ── classifyUpdate ordering ─────────────────────────────────────────────────
// ParsedIdentity is not exported; existing tests pass the structural shape.

const identity = (over: Record<string, unknown> = {}) => ({
  updateId: 1,
  telegramUserId: USER,
  telegramChatId: USER,
  chatType: "private",
  text: null,
  ...over,
}) as never;

describe("classifyUpdate — recruiter ask / photo / callback / migration", () => {
  it("private ask wins over quick_post_source; ordinary job text stays source", () => {
    expect(classifyUpdate(identity({ text: "where is Tony" }))).toEqual({
      kind: "recruiter_query",
      query: { intent: "status", nameQuery: "Tony", messageBody: null },
    });
    expect(classifyUpdate(identity({ text: "did Tony sign?" })).kind)
      .toBe("recruiter_query");
    expect(classifyUpdate(identity({ text: "message Tony: hi there" })).kind)
      .toBe("recruiter_query");
    expect(classifyUpdate(identity({ text: "call Tony" })).kind)
      .toBe("recruiter_query");
    const job = "CDL-A Regional Dry Van, Dallas TX, $0.65/mile, home weekly, "
      + "detention $25/hr after 2 hours, 1 year experience required.";
    expect(classifyUpdate(identity({ text: job }))).toEqual({
      kind: "quick_post_source", text: job,
    });
  });

  it("ask-shaped reply to a bot message routes to ask, not conversation", () => {
    expect(classifyUpdate(identity({
      text: "where is Tony", replyToMessageId: 99,
    })).kind).toBe("recruiter_query");
    expect(classifyUpdate(identity({
      text: "message Tony: hi", replyToMessageId: 99,
    })).kind).toBe("recruiter_query");
    // Without the reply locator the same text is an ask (ordering proof).
    expect(classifyUpdate(identity({ text: "where is Tony" })).kind)
      .toBe("recruiter_query");
  });

  it("ask-shaped text in a group is never a recruiter query", () => {
    expect(classifyUpdate(identity({
      text: "where is Tony", telegramChatId: GROUP_CHAT, chatType: "supergroup",
    }))).toEqual({ kind: "ignored", resultCode: "non_private_message" });
  });

  it("slash /status in private stays the menu command, not an ask", () => {
    expect(classifyUpdate(identity({ text: "/status" })))
      .toEqual({ kind: "menu", command: "status" });
  });

  it("bare private photo is quick_post_photo; captioned photo is source text", () => {
    expect(classifyUpdate(identity({ fileId: "file-1", caption: null })))
      .toEqual({ kind: "quick_post_photo", fileId: "file-1" });
    expect(classifyUpdate(identity({ fileId: "file-1", caption: "   " })))
      .toEqual({ kind: "quick_post_photo", fileId: "file-1" });
    expect(classifyUpdate(identity({
      fileId: "file-1", caption: "CDL driver needed Dallas TX home weekly",
    }))).toEqual({
      kind: "quick_post_source",
      text: "CDL driver needed Dallas TX home weekly",
    });
    // No file and no text: still ignored, never a photo guess.
    expect(classifyUpdate(identity({})))
      .toEqual({ kind: "ignored", resultCode: "non_start_message" });
    // A bare photo in a GROUP is lifecycle paperwork, not Quick Post.
    const groupPhoto = classifyUpdate(identity({
      fileId: "file-1", telegramChatId: GROUP_CHAT, chatType: "supergroup",
    }));
    expect(groupPhoto.kind).toBe("lifecycle_action");
  });

  it("r1 callbacks round-trip every action and classify as recruiter_action", () => {
    const letters = {
      message_confirm: "m", message_cancel: "x", call: "c",
      pick: "p", essential_skip: "s", essential_cancel: "e",
    } as const;
    for (const [action, letter] of Object.entries(letters)) {
      const data = composeRecruiterActionData(action as never, APP_ID);
      expect(data).toBe(`r1:${letter}:${APP_ID}`);
      expect(data.length).toBeLessThanOrEqual(64);
      expect(isRecruiterCallbackData(data)).toBe(true);
      expect(parseRecruiterActionData(data)).toEqual({ action, targetId: APP_ID });
    }
    expect(classifyUpdate(identity({
      callbackQueryId: "cb-1",
      callbackData: composeRecruiterActionData("call", APP_ID),
    }))).toEqual({
      kind: "recruiter_action", action: "call",
      targetId: APP_ID, chatType: "private",
    });
    // Group tap keeps its chatType so the processor can fail closed.
    expect(classifyUpdate(identity({
      callbackQueryId: "cb-2", telegramChatId: GROUP_CHAT, chatType: "supergroup",
      callbackData: composeRecruiterActionData("pick", APP_ID),
    }))).toEqual({
      kind: "recruiter_action", action: "pick",
      targetId: APP_ID, chatType: "supergroup",
    });
  });

  it("malformed r1 payloads stay in the recruiter processor, fail-closed", () => {
    for (const data of [`r1:z:${APP_ID}`, "r1:c:not-a-uuid", "r1:c:",
      `r1:C:${APP_ID}`, `r1:c:${APP_ID}:extra`]) {
      expect(parseRecruiterActionData(data), data).toBeNull();
      expect(classifyUpdate(identity({
        callbackQueryId: "cb-x", callbackData: data,
      })), data).toEqual({
        kind: "recruiter_action", action: null,
        targetId: null, chatType: "private",
      });
    }
    // Other namespaces are not recruiter callbacks.
    for (const data of [`c1:a:${APP_ID}`, `q1:c:${APP_ID}`, `lc1:a:${APP_ID}`,
      null, undefined, 42]) {
      expect(isRecruiterCallbackData(data)).toBe(false);
      expect(parseRecruiterActionData(data)).toBeNull();
    }
  });

  it("migrate_to_chat_id (old group) and migrate_from_chat_id (new supergroup)", () => {
    expect(classifyUpdate(identity({
      telegramChatId: -100, chatType: "group", migrateToChatId: -100999,
    }))).toEqual({ kind: "chat_migration", oldChatId: -100, newChatId: -100999 });
    expect(classifyUpdate(identity({
      telegramChatId: -100999, chatType: "supergroup", migrateFromChatId: -100,
    }))).toEqual({ kind: "chat_migration", oldChatId: -100, newChatId: -100999 });
    // Service messages may carry no usable sender; migration still classifies
    // (it is checked before the identity-shape gate).
    expect(classifyUpdate(identity({
      telegramUserId: null, telegramChatId: -100, chatType: "group",
      migrateToChatId: -100999,
    })).kind).toBe("chat_migration");
  });

  it("bogus migration fields do not classify as migration", () => {
    // Positive target id, private chat, and absent fields all fall through.
    expect(classifyUpdate(identity({
      telegramChatId: -100, chatType: "group", migrateToChatId: 12345,
    })).kind).not.toBe("chat_migration");
    expect(classifyUpdate(identity({
      migrateToChatId: -100999, migrateFromChatId: -100,
    })).kind).not.toBe("chat_migration");
    expect(classifyUpdate(identity({
      telegramChatId: -100, chatType: "group", text: "hello group",
    }))).toEqual({ kind: "ignored", resultCode: "non_private_message" });
  });
});

// ── runTelegramPoll harness (fake gateway + ledger) ─────────────────────────

const sha256 = async (input: string) =>
  createHash("sha256").update(input).digest("hex");
const cardHash = (text: string, buttons: unknown) =>
  createHash("sha256").update(text + JSON.stringify(buttons ?? [])).digest("hex");

const CARD_TEXT = "Active load\nLoad TEST-002\nDriver: Tony Smith\n"
  + "Pickup: Houston, TX\nDelivery: Dallas, TX\n"
  + "Status: Waiting for driver to accept\n"
  + "Driver: tap Accept load or Reject load.";
const CARD_BUTTONS = [[
  { text: "Accept load", callbackData: `lc1:a:${LOAD_ID}` },
  { text: "Reject load", callbackData: `lc1:r:${LOAD_ID}` },
]];

type Terminal = TelegramTerminalResult;
interface HarnessOptions {
  lifecycleTerminal?: Terminal | (() => Terminal);
  recruiterQueryTerminal?: Terminal | (() => Terminal);
  recruiterActionTerminal?: Terminal | (() => Terminal);
  photoTerminal?: Terminal;
  migrationTerminal?: Terminal;
  editOk?: boolean;
  editThrows?: boolean;
  // First sendMessage (the card post) returns ok:false; later sends
  // (e.g. the /status ack) succeed as usual.
  firstSendOk?: boolean;
  omitEdit?: boolean;
  pinOk?: boolean;
  pinThrows?: boolean;
  omitPin?: boolean;
  unpinDeleteThrow?: boolean;
}

function harness(options: HarnessOptions = {}) {
  let updates: unknown[] = [];
  let nextMessageId = 900;
  let sendCount = 0;
  const resolveTerminal = (t: Terminal | (() => Terminal) | undefined, fallback: Terminal) =>
    typeof t === "function" ? t() : (t ?? fallback);

  const gateway = {
    getUpdates: vi.fn(async () => ({ ok: true, status: 200, result: updates })),
    sendMessage: vi.fn(async (_i: { chatId: number; text: string; buttons?: unknown }) => {
      const isFirstSend = sendCount++ === 0;
      if (options.firstSendOk === false && isFirstSend) {
        return { ok: false, status: 400, errorCode: "telegram_gateway_error" };
      }
      return { ok: true, status: 200, result: { message_id: nextMessageId++ } };
    }),
    answerCallbackQuery: vi.fn(async (_i: { callbackQueryId: string; text: string }) => ({
      ok: true, status: 200, result: true,
    })),
    editMessageText: vi.fn(async (_i: { chatId: number; messageId: number; text: string; buttons?: unknown }) => {
      if (options.editThrows) throw new Error("telegram_edit_failed");
      return { ok: options.editOk ?? true, status: options.editOk === false ? 400 : 200, result: true };
    }),
    pinMessage: vi.fn(async (_i: { chatId: number; messageId: number }) => {
      if (options.pinThrows) throw new Error("telegram_pin_failed");
      return { ok: options.pinOk ?? true, status: options.pinOk === false ? 400 : 200, result: true };
    }),
    unpinMessage: vi.fn(async (_i: { chatId: number; messageId: number }) => {
      if (options.unpinDeleteThrow) throw new Error("telegram_unpin_failed");
      return { ok: true, status: 200, result: true };
    }),
    deleteMessage: vi.fn(async (_i: { chatId: number; messageId: number }) => {
      if (options.unpinDeleteThrow) throw new Error("telegram_delete_failed");
      return { ok: true, status: 200, result: true };
    }),
    sendContact: vi.fn(async (_i: { chatId: number; phone: string; firstName: string }) => ({
      ok: true, status: 200, result: { message_id: nextMessageId++ },
    })),
  };
  if (options.omitEdit) delete (gateway as Record<string, unknown>).editMessageText;
  if (options.omitPin) delete (gateway as Record<string, unknown>).pinMessage;

  const ledger = {
    claimLease: vi.fn(async () => ({ leaseToken: "lease", nextOffset: 1 })),
    releaseLease: vi.fn(async () => true),
    advanceCursor: vi.fn(async (_t: string, id: number) => id + 1),
    recordIgnoredUpdate: vi.fn(async (i: { resultCode: never }) =>
      ({ isNew: true, resultCode: i.resultCode })),
    processStartUpdate: vi.fn(async () =>
      ({ isNew: true, resultCode: "link_rejected" as const })),
    processBindUpdate: vi.fn(async () =>
      ({ isNew: true, resultCode: "bind_rejected" as const })),
    processLifecycleUpdate: vi.fn(async (_i: Record<string, unknown>) =>
      resolveTerminal(options.lifecycleTerminal,
        { isNew: true, resultCode: "lifecycle_card" })),
    processRecruiterQueryUpdate: vi.fn(async (_i: Record<string, unknown>) =>
      resolveTerminal(options.recruiterQueryTerminal,
        { isNew: true, resultCode: "recruiter_query_card" })),
    processRecruiterActionUpdate: vi.fn(async (_i: Record<string, unknown>) =>
      resolveTerminal(options.recruiterActionTerminal,
        { isNew: true, resultCode: "recruiter_query_card" })),
    processQuickPostPhotoUpdate: vi.fn(async (_i: Record<string, unknown>) =>
      options.photoTerminal
        ?? { isNew: true, resultCode: "quick_post_photo_guidance" as const }),
    processChatMigration: vi.fn(async (_i: Record<string, unknown>) =>
      options.migrationTerminal
        ?? { isNew: true, resultCode: "chat_migrated" as const }),
    processQuickPostSourceUpdate: vi.fn(async (_i: Record<string, unknown>) =>
      ({ isNew: true, resultCode: "non_start_message" as const })),
    processConversationReplyUpdate: vi.fn(async (_i: Record<string, unknown>) =>
      ({ isNew: true, resultCode: "conversation_reply_sent" as const })),
    recordGroupCard: vi.fn(async (_i: Record<string, unknown>) => undefined),
  };

  const run = async (batch: unknown[]) => {
    updates = batch;
    return runTelegramPoll({
      ledger: ledger as unknown as TelegramPollLedger,
      gateway: gateway as unknown as TelegramGateway,
      sha256,
      dispatchGuidanceEnabled: false,
    });
  };
  const groupMsg = (updateId: number, text: string) => ({
    update_id: updateId,
    message: {
      message_id: updateId * 10, from: { id: USER },
      chat: { id: GROUP_CHAT, type: "supergroup" }, text,
    },
  });
  const privateMsg = (updateId: number, text: string, extra: object = {}) => ({
    update_id: updateId,
    message: {
      message_id: updateId * 10, from: { id: USER },
      chat: { id: USER, type: "private" }, text, ...extra,
    },
  });
  const callback = (updateId: number, data: string) => ({
    update_id: updateId,
    callback_query: {
      id: `cb-${updateId}`, from: { id: USER },
      message: { message_id: 99, chat: { id: USER, type: "private" } },
      data,
    },
  });
  return { gateway, ledger, run, groupMsg, privateMsg, callback };
}

const lifecycleTerminal = (over: Partial<Terminal> = {}): Terminal => ({
  isNew: true,
  resultCode: "lifecycle_card",
  lifecycleCardText: CARD_TEXT,
  lifecycleCardButtons: CARD_BUTTONS,
  lifecyclePin: true,
  lifecycleLoadId: LOAD_ID,
  lifecycleExistingCard: null,
  ...over,
});
const existingCard = (over: Record<string, unknown> = {}) => ({
  loadId: LOAD_ID,
  pinnedMessageId: 50,
  lastCardMessageId: 50,
  cardTextHash: cardHash(CARD_TEXT, CARD_BUTTONS),
  pinWarningAt: null,
  lastCardAt: new Date(Date.now() - 30_000).toISOString(),
  ...over,
});
const sentTexts = (h: ReturnType<typeof harness>) =>
  h.gateway.sendMessage.mock.calls.map((c) => c[0].text);
// Explicit /status card text always ends with the Checked CT line.
const expectCheckedCard = (text: string, base: string = CARD_TEXT) => {
  expect(text.startsWith(`${base}\nChecked `)).toBe(true);
  expect(text.endsWith(" CT")).toBe(true);
};

describe("runTelegramPoll — Active Load card dedupe", () => {
  it("repeated /status visibly edits pinned card, no new card", async () => {
    const h = harness({
      lifecycleTerminal: () => lifecycleTerminal({
        lifecycleExistingCard: existingCard(),
      }),
    });
    const result = await h.run([h.groupMsg(1, "/status"), h.groupMsg(2, "/status")]);
    expect(result).toMatchObject({
      kind: "ok", processed: 2, resultCodes: ["lifecycle_card", "lifecycle_card"],
    });
    expect(h.ledger.processLifecycleUpdate).toHaveBeenCalledTimes(2);
    expect(h.ledger.processLifecycleUpdate.mock.calls[0][0])
      .toMatchObject({ action: "status", chatType: "supergroup" });
    // Visible refresh: edit in place, never a repeat card. Each explicit
    // /status gets exactly one plain acknowledgement.
    expect(sentTexts(h)).toEqual([
      TELEGRAM_STATUS_ACK.pinnedRefreshed,
      TELEGRAM_STATUS_ACK.pinnedRefreshed,
    ]);
    expect(h.gateway.editMessageText).toHaveBeenCalledTimes(2);
    expect(h.gateway.editMessageText.mock.calls[0][0].text).toContain("Checked");
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(h.gateway.unpinMessage).not.toHaveBeenCalled();
    expect(h.gateway.deleteMessage).not.toHaveBeenCalled();
    // State is still recorded against the existing pinned card.
    expect(h.ledger.recordGroupCard).toHaveBeenCalledTimes(2);
    expect(h.ledger.recordGroupCard.mock.calls[0][0]).toMatchObject({
      telegramChatId: GROUP_CHAT, loadId: LOAD_ID,
      pinnedMessageId: 50, lastCardMessageId: 50, pinWarned: false,
    });
  });

  it("unchanged card after cooldown edits in place (no repost, no re-pin)", async () => {
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          lastCardAt: new Date(Date.now() - 5 * 60_000).toISOString(),
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(h.gateway.editMessageText).toHaveBeenCalledTimes(1);
    expect(h.gateway.editMessageText.mock.calls[0][0]).toMatchObject({
      chatId: GROUP_CHAT, messageId: 50, buttons: CARD_BUTTONS,
    });
    expect(h.gateway.editMessageText.mock.calls[0][0].text).toContain("Checked");
    expect(sentTexts(h)).toEqual([TELEGRAM_STATUS_ACK.pinnedRefreshed]);
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ pinnedMessageId: 50, lastCardMessageId: 50 });
  });

  it("edit rejected reposts refreshed card and cleans old", async () => {
    const h = harness({
      editOk: false,
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          lastCardAt: new Date(Date.now() - 5 * 60_000).toISOString(),
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(h.gateway.editMessageText).toHaveBeenCalledTimes(1);
    expect(h.gateway.sendMessage).toHaveBeenCalledTimes(2);
    expectCheckedCard(sentTexts(h)[0]);
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.pinnedPosted);
    expect(h.gateway.deleteMessage).toHaveBeenCalledTimes(1);
  });

  it("changed card edits the existing message and records the new hash", async () => {
    const changedText = CARD_TEXT.replace(
      "Waiting for driver to accept", "Accepted");
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        lifecycleCardText: changedText,
        // Recent lastCardAt: cooldown must not suppress a real change.
        lifecycleExistingCard: existingCard(),
      }),
    });
    await h.run([h.groupMsg(1, "status")]);
    expect(h.gateway.editMessageText).toHaveBeenCalledTimes(1);
    expect(h.gateway.editMessageText.mock.calls[0][0])
      .toMatchObject({ messageId: 50 });
    expect(sentTexts(h)).toEqual([TELEGRAM_STATUS_ACK.pinnedRefreshed]);
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(h.ledger.recordGroupCard.mock.calls[0][0]).toMatchObject({
      telegramChatId: GROUP_CHAT, loadId: LOAD_ID,
      pinnedMessageId: 50, lastCardMessageId: 50,
      pinWarned: false,
    });
  });

  it("edit failure reposts, unpins+deletes the old card, pins and records", async () => {
    const changedText = CARD_TEXT.replace(
      "Waiting for driver to accept", "En route");
    const h = harness({
      editOk: false,
      lifecycleTerminal: lifecycleTerminal({
        lifecycleCardText: changedText,
        lifecycleExistingCard: existingCard(),
      }),
    });
    const result = await h.run([h.groupMsg(1, "/status")]);
    expect(result.kind).toBe("ok");
    expect(h.gateway.editMessageText).toHaveBeenCalledTimes(1);
    expectCheckedCard(sentTexts(h)[0], changedText);
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.pinnedPosted);
    expect(h.gateway.unpinMessage.mock.calls.map((c) => c[0]))
      .toEqual([{ chatId: GROUP_CHAT, messageId: 50 }]);
    expect(h.gateway.deleteMessage.mock.calls.map((c) => c[0]))
      .toEqual([{ chatId: GROUP_CHAT, messageId: 50 }]);
    expect(h.gateway.pinMessage.mock.calls.map((c) => c[0]))
      .toEqual([{ chatId: GROUP_CHAT, messageId: 900 }]);
    expect(h.ledger.recordGroupCard.mock.calls[0][0]).toMatchObject({
      telegramChatId: GROUP_CHAT, loadId: LOAD_ID,
      pinnedMessageId: 900, lastCardMessageId: 900,
      pinWarned: false,
    });
    // Order: edit attempt, then repost, then old-card removal, then pin/record.
    const order = (fn: { mock: { invocationCallOrder: number[] } }) =>
      fn.mock.invocationCallOrder[0];
    expect(order(h.gateway.editMessageText)).toBeLessThan(order(h.gateway.sendMessage));
    expect(order(h.gateway.sendMessage)).toBeLessThan(order(h.gateway.unpinMessage));
    expect(order(h.gateway.deleteMessage)).toBeLessThan(order(h.gateway.pinMessage));
    expect(order(h.gateway.pinMessage)).toBeLessThan(order(h.ledger.recordGroupCard));
  });

  it("edit throws + pinned differs from last card: both old messages removed", async () => {
    const h = harness({
      editThrows: true,
      lifecycleTerminal: lifecycleTerminal({
        lifecycleCardText: `${CARD_TEXT}\nUpdated.`,
        lifecycleExistingCard: existingCard({
          pinnedMessageId: 40, lastCardMessageId: 50,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expectCheckedCard(sentTexts(h)[0], `${CARD_TEXT}\nUpdated.`);
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.pinnedPosted);
    expect(h.gateway.unpinMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50, 40]);
    expect(h.gateway.deleteMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50, 40]);
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ pinnedMessageId: 900, lastCardMessageId: 900 });
  });

  it("no edit capability on the gateway falls back to repost + cleanup", async () => {
    const h = harness({
      omitEdit: true,
      lifecycleTerminal: lifecycleTerminal({
        lifecycleCardText: `${CARD_TEXT}\nUpdated.`,
        lifecycleExistingCard: existingCard(),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expectCheckedCard(sentTexts(h)[0], `${CARD_TEXT}\nUpdated.`);
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.pinnedPosted);
    expect(h.gateway.unpinMessage).toHaveBeenCalledTimes(1);
    expect(h.gateway.deleteMessage).toHaveBeenCalledTimes(1);
    expect(h.ledger.recordGroupCard).toHaveBeenCalledTimes(1);
  });

  it("unpin/delete failures never block the replacement card or its record", async () => {
    const h = harness({
      editOk: false, unpinDeleteThrow: true,
      lifecycleTerminal: lifecycleTerminal({
        lifecycleCardText: `${CARD_TEXT}\nUpdated.`,
        lifecycleExistingCard: existingCard(),
      }),
    });
    const result = await h.run([h.groupMsg(1, "/status")]);
    expect(result.kind).toBe("ok");
    expect(h.gateway.pinMessage).toHaveBeenCalledTimes(1);
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ pinnedMessageId: 900, lastCardMessageId: 900 });
  });

  it("fresh /status card posts with Checked, pins, records, posted ack", async () => {
    const h = harness({ lifecycleTerminal: lifecycleTerminal() });
    await h.run([h.groupMsg(1, "/status")]);
    expectCheckedCard(sentTexts(h)[0]);
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.pinnedPosted);
    expect(sentTexts(h)).toHaveLength(2);
    expect(h.gateway.sendMessage.mock.calls[0][0])
      .toMatchObject({ chatId: GROUP_CHAT, buttons: CARD_BUTTONS });
    expect(h.gateway.editMessageText).not.toHaveBeenCalled();
    expect(h.gateway.pinMessage.mock.calls.map((c) => c[0]))
      .toEqual([{ chatId: GROUP_CHAT, messageId: 900 }]);
    expect(h.ledger.recordGroupCard.mock.calls[0][0]).toEqual({
      telegramChatId: GROUP_CHAT, loadId: LOAD_ID,
      pinnedMessageId: 900, lastCardMessageId: 900,
      cardTextHash: cardHash(sentTexts(h)[0], CARD_BUTTONS), pinWarned: false,
    });
  });

  it("/status with pinned card for a DIFFERENT load edits that pinned card in place with Checked (live defect)", async () => {
    // Live defect: pinned card showed the previous load (Delivered/POD),
    // /status posted a NEW card for the current load with no Checked
    // instead of transforming the pinned message.
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          loadId: "33333333-3333-4333-8333-333333333333",
          pinnedMessageId: 40, lastCardMessageId: 50,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    // Same pinned message edited to the current load, Checked appended.
    expect(h.gateway.editMessageText).toHaveBeenCalledTimes(1);
    expect(h.gateway.editMessageText.mock.calls[0][0])
      .toMatchObject({ chatId: GROUP_CHAT, messageId: 40, buttons: CARD_BUTTONS });
    expectCheckedCard(h.gateway.editMessageText.mock.calls[0][0].text);
    // No new card posted: the only send is the refreshed ack.
    expect(sentTexts(h)).toEqual([TELEGRAM_STATUS_ACK.pinnedRefreshed]);
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    // Distinct duplicate last-card id cleaned up; pinned card kept.
    expect(h.gateway.unpinMessage.mock.calls.map((c) => c[0]))
      .toEqual([{ chatId: GROUP_CHAT, messageId: 50 }]);
    expect(h.gateway.deleteMessage.mock.calls.map((c) => c[0]))
      .toEqual([{ chatId: GROUP_CHAT, messageId: 50 }]);
    // Re-recorded under the NEW load id against the same pinned message.
    expect(h.ledger.recordGroupCard.mock.calls[0][0]).toMatchObject({
      telegramChatId: GROUP_CHAT, loadId: LOAD_ID,
      pinnedMessageId: 40, lastCardMessageId: 40, pinWarned: false,
    });
  });

  it("pinned-vs-last duplicate: /status edits the pinned card and deletes the duplicate", async () => {
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          pinnedMessageId: 40, lastCardMessageId: 50,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(h.gateway.editMessageText.mock.calls.map((c) => c[0].messageId))
      .toEqual([40]);
    expectCheckedCard(h.gateway.editMessageText.mock.calls[0][0].text);
    expect(sentTexts(h)).toEqual([TELEGRAM_STATUS_ACK.pinnedRefreshed]);
    expect(h.gateway.unpinMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50]);
    expect(h.gateway.deleteMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50]);
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ loadId: LOAD_ID, pinnedMessageId: 40, lastCardMessageId: 40 });
  });

  it("different-load duplicate cleanup failure never blocks the in-place edit record/ack", async () => {
    const h = harness({
      unpinDeleteThrow: true,
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          loadId: "33333333-3333-4333-8333-333333333333",
          pinnedMessageId: 40, lastCardMessageId: 50,
        }),
      }),
    });
    const result = await h.run([h.groupMsg(1, "/status")]);
    expect(result.kind).toBe("ok");
    expect(h.gateway.editMessageText.mock.calls.map((c) => c[0].messageId))
      .toEqual([40]);
    expect(h.gateway.unpinMessage).toHaveBeenCalledTimes(1);
    expect(h.gateway.deleteMessage).toHaveBeenCalledTimes(1);
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(sentTexts(h)).toEqual([TELEGRAM_STATUS_ACK.pinnedRefreshed]);
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ loadId: LOAD_ID, pinnedMessageId: 40, lastCardMessageId: 40 });
  });

  it("different-load pinned edit fails: replacement posts with Checked, old ids cleaned, pinned, posted ack", async () => {
    const h = harness({
      editOk: false,
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          loadId: "33333333-3333-4333-8333-333333333333",
          pinnedMessageId: 40, lastCardMessageId: 50,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(h.gateway.editMessageText.mock.calls.map((c) => c[0].messageId))
      .toEqual([40]);
    expectCheckedCard(sentTexts(h)[0]);
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.pinnedPosted);
    expect(h.gateway.unpinMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50, 40]);
    expect(h.gateway.deleteMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50, 40]);
    expect(h.gateway.pinMessage.mock.calls.map((c) => c[0]))
      .toEqual([{ chatId: GROUP_CHAT, messageId: 900 }]);
    const order = (fn: { mock: { invocationCallOrder: number[] } }) =>
      fn.mock.invocationCallOrder[0];
    expect(order(h.gateway.editMessageText)).toBeLessThan(order(h.gateway.sendMessage));
    expect(order(h.gateway.sendMessage)).toBeLessThan(order(h.gateway.unpinMessage));
    expect(order(h.gateway.deleteMessage)).toBeLessThan(order(h.gateway.pinMessage));
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ loadId: LOAD_ID, pinnedMessageId: 900, lastCardMessageId: 900 });
  });

  it("different-load with no pinned card: /status posts Checked replacement, cleans old, pins, posted ack", async () => {
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          loadId: "33333333-3333-4333-8333-333333333333",
          pinnedMessageId: null, lastCardMessageId: 50,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    // The unpinned different-load card is never edited in place.
    expect(h.gateway.editMessageText).not.toHaveBeenCalled();
    expectCheckedCard(sentTexts(h)[0]);
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.pinnedPosted);
    expect(h.gateway.unpinMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50]);
    expect(h.gateway.deleteMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50]);
    expect(h.gateway.pinMessage.mock.calls.map((c) => c[0]))
      .toEqual([{ chatId: GROUP_CHAT, messageId: 900 }]);
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ loadId: LOAD_ID, pinnedMessageId: 900, lastCardMessageId: 900 });
  });

  it("different-load pinned edit fails AND replacement send fails: refreshFailed ack, nothing recorded/pinned/cleaned, old card kept", async () => {
    // Regression: cardMid still pointed at the old pinned message, so
    // recordGroupCard overwrote the DB row with the new load/hash
    // against a card that was never delivered.
    const h = harness({
      editOk: false,
      firstSendOk: false,
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          loadId: "33333333-3333-4333-8333-333333333333",
          pinnedMessageId: 40, lastCardMessageId: 50,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(h.gateway.editMessageText.mock.calls.map((c) => c[0].messageId))
      .toEqual([40]);
    // Replacement post attempted (Checked), then the truthful ack.
    expectCheckedCard(sentTexts(h)[0]);
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.refreshFailed);
    expect(sentTexts(h)).toHaveLength(2);
    // Undelivered card: no DB overwrite, no pin attempt/warning, and
    // the old pinned/last cards are left exactly as recorded.
    expect(h.ledger.recordGroupCard).not.toHaveBeenCalled();
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(h.gateway.unpinMessage).not.toHaveBeenCalled();
    expect(h.gateway.deleteMessage).not.toHaveBeenCalled();
  });

  it("same-load unpinned edit fails AND replacement send fails: no pin attempt or warning on the old card, nothing recorded", async () => {
    // Pin-gate proof: here cardMid (50) differs from pinnedMid (null),
    // so an ungated pin block would pin/warn about the stale card.
    const h = harness({
      editOk: false,
      firstSendOk: false,
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          pinnedMessageId: null, lastCardMessageId: 50,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(h.gateway.editMessageText.mock.calls.map((c) => c[0].messageId))
      .toEqual([50]);
    expectCheckedCard(sentTexts(h)[0]);
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.refreshFailed);
    expect(sentTexts(h)).toHaveLength(2);
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(h.ledger.recordGroupCard).not.toHaveBeenCalled();
    expect(h.gateway.unpinMessage).not.toHaveBeenCalled();
    expect(h.gateway.deleteMessage).not.toHaveBeenCalled();
  });

  it("same-load unpinned last card: /status edits it in place and pins it, no replacement", async () => {
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          pinnedMessageId: null, lastCardMessageId: 50,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(h.gateway.editMessageText.mock.calls.map((c) => c[0].messageId))
      .toEqual([50]);
    expectCheckedCard(h.gateway.editMessageText.mock.calls[0][0].text);
    expect(sentTexts(h)).toEqual([TELEGRAM_STATUS_ACK.pinnedRefreshed]);
    expect(h.gateway.pinMessage.mock.calls.map((c) => c[0]))
      .toEqual([{ chatId: GROUP_CHAT, messageId: 50 }]);
    expect(h.gateway.unpinMessage).not.toHaveBeenCalled();
    expect(h.gateway.deleteMessage).not.toHaveBeenCalled();
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ loadId: LOAD_ID, pinnedMessageId: 50, lastCardMessageId: 50 });
  });

  it("different-load pinned equals last card: in-place edit, zero cleanup", async () => {
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          loadId: "33333333-3333-4333-8333-333333333333",
          pinnedMessageId: 40, lastCardMessageId: 40,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(h.gateway.editMessageText.mock.calls.map((c) => c[0].messageId))
      .toEqual([40]);
    expect(sentTexts(h)).toEqual([TELEGRAM_STATUS_ACK.pinnedRefreshed]);
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(h.gateway.unpinMessage).not.toHaveBeenCalled();
    expect(h.gateway.deleteMessage).not.toHaveBeenCalled();
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ loadId: LOAD_ID, pinnedMessageId: 40, lastCardMessageId: 40 });
  });

  it("lifecyclePin=false different-load transition: replacement posts, old cleaned, no pin attempt, posted ack", async () => {
    const h = harness({
      editOk: false,
      lifecycleTerminal: lifecycleTerminal({
        lifecyclePin: false,
        lifecycleExistingCard: existingCard({
          loadId: "33333333-3333-4333-8333-333333333333",
          pinnedMessageId: 40, lastCardMessageId: 50,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expectCheckedCard(sentTexts(h)[0]);
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.posted);
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(h.gateway.unpinMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50, 40]);
    expect(h.gateway.deleteMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50, 40]);
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ loadId: LOAD_ID, pinnedMessageId: null, lastCardMessageId: 900, pinWarned: false });
  });

  it("document kind ask never deletes the pinned Active Load card", async () => {
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        resultCode: "document_needs_kind",
        lifecyclePin: false,
        lifecycleExistingCard: existingCard(),
      }),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(sentTexts(h)[0]).toContain(CARD_TEXT);
    expect(h.gateway.unpinMessage).not.toHaveBeenCalled();
    expect(h.gateway.deleteMessage).not.toHaveBeenCalled();
    expect(h.ledger.recordGroupCard).not.toHaveBeenCalled();
  });

  it("replayed terminal (isNew=false) sends/edits/records nothing", async () => {
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        isNew: false, lifecycleExistingCard: existingCard(),
      }),
    });
    const result = await h.run([h.groupMsg(1, "/status")]);
    expect(result).toMatchObject({ kind: "ok", resultCodes: ["lifecycle_card"] });
    expect(h.gateway.sendMessage).not.toHaveBeenCalled();
    expect(h.gateway.editMessageText).not.toHaveBeenCalled();
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(h.ledger.recordGroupCard).not.toHaveBeenCalled();
  });
});

describe("runTelegramPoll — explicit /status visible acknowledgement", () => {
  it("no active load replies plainly once, with no card", async () => {
    const h = harness({
      lifecycleTerminal: {
        isNew: true,
        resultCode: "lifecycle_no_active_load",
        lifecycleCardText: null,
      },
    });
    const result = await h.run([h.groupMsg(1, "/status")]);
    expect(result).toMatchObject({
      kind: "ok", resultCodes: ["lifecycle_no_active_load"],
    });
    expect(sentTexts(h)).toEqual([TELEGRAM_STATUS_ACK.noActiveLoad]);
    expect(h.gateway.editMessageText).not.toHaveBeenCalled();
    expect(h.gateway.pinMessage).not.toHaveBeenCalled();
    expect(h.ledger.recordGroupCard).not.toHaveBeenCalled();
  });

  it("unmapped and denied status replies are plain and visible", async () => {
    for (const [resultCode, expected] of [
      ["lifecycle_unmapped",
        "Status checked. This group is not connected to a driver yet."],
      ["lifecycle_denied",
        "Status checked. That action is not available for your account in this group."],
    ] as const) {
      const h = harness({
        lifecycleTerminal: {
          isNew: true, resultCode, lifecycleCardText: null,
        },
      });
      await h.run([h.groupMsg(1, "/status")]);
      expect(sentTexts(h)).toEqual([expected]);
    }
  });

  it("non-status lifecycle text does not add an acknowledgement", async () => {
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard(),
      }),
    });
    await h.run([h.groupMsg(1, "arrived")]);
    expect(h.ledger.processLifecycleUpdate.mock.calls[0][0])
      .toMatchObject({ action: "arrived_pickup" });
    expect(h.gateway.editMessageText).toHaveBeenCalledTimes(1);
    expect(h.gateway.sendMessage).not.toHaveBeenCalled();
  });

  it("non-status load transition keeps old behavior: new card, no Checked, no ack", async () => {
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard({
          loadId: "33333333-3333-4333-8333-333333333333",
          pinnedMessageId: 40, lastCardMessageId: 50,
        }),
      }),
    });
    await h.run([h.groupMsg(1, "arrived")]);
    expect(h.gateway.editMessageText).not.toHaveBeenCalled();
    expect(sentTexts(h)).toEqual([CARD_TEXT]);
    expect(h.gateway.unpinMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50, 40]);
    expect(h.gateway.deleteMessage.mock.calls.map((c) => c[0].messageId))
      .toEqual([50, 40]);
    expect(h.gateway.pinMessage.mock.calls.map((c) => c[0]))
      .toEqual([{ chatId: GROUP_CHAT, messageId: 900 }]);
    expect(h.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ loadId: LOAD_ID, pinnedMessageId: 900, lastCardMessageId: 900 });
  });

  it("status callback gets callback feedback, not a group ack", async () => {
    const h = harness({
      lifecycleTerminal: lifecycleTerminal({
        lifecycleExistingCard: existingCard(),
      }),
    });
    await h.run([{
      update_id: 1,
      callback_query: {
        id: "cb-status", from: { id: USER },
        message: {
          message_id: 50,
          chat: { id: GROUP_CHAT, type: "supergroup" },
        },
        data: `lc1:s:${LOAD_ID}`,
      },
    }]);
    expect(h.gateway.answerCallbackQuery).toHaveBeenCalledTimes(1);
    expect(h.gateway.editMessageText).toHaveBeenCalledTimes(1);
    expect(h.gateway.sendMessage).not.toHaveBeenCalled();
  });
});

describe("runTelegramPoll — pin warning at most once a day", () => {
  // Existing unpinned card, changed text, edit succeeds: pin is attempted
  // against message 50 and fails; only the warning cadence varies.
  const pinFailTerminal = (pinWarningAt: string | null) => lifecycleTerminal({
    lifecycleCardText: `${CARD_TEXT}\nUpdated.`,
    lifecycleExistingCard: existingCard({ pinnedMessageId: null, pinWarningAt }),
  });

  it("recent pinWarningAt suppresses the warning (pinWarned=false)", async () => {
    const h = harness({
      pinOk: false,
      lifecycleTerminal: pinFailTerminal(
        new Date(Date.now() - 60 * 60_000).toISOString()),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(h.gateway.pinMessage).toHaveBeenCalledTimes(1);
    // Pin warning stays suppressed, but /status still gets its one ack.
    expect(sentTexts(h)).toEqual([TELEGRAM_STATUS_ACK.refreshedNotPinned]);
    expect(h.ledger.recordGroupCard.mock.calls[0][0]).toMatchObject({
      pinnedMessageId: null, lastCardMessageId: 50, pinWarned: false,
    });
  });

  it("pinWarningAt older than a day warns once and records pinWarned=true", async () => {
    const h = harness({
      pinOk: false,
      lifecycleTerminal: pinFailTerminal(
        new Date(Date.now() - 25 * 3600_000).toISOString()),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expect(h.gateway.pinMessage).toHaveBeenCalledTimes(1);
    expect(sentTexts(h)).toHaveLength(2);
    expect(sentTexts(h)[0]).toContain("could not pin the Active Load card");
    expect(sentTexts(h)[0]).toContain("Pin Messages permission");
    expect(sentTexts(h)[1]).toBe(TELEGRAM_STATUS_ACK.refreshedNotPinned);
    expect(h.ledger.recordGroupCard.mock.calls[0][0]).toMatchObject({
      pinnedMessageId: null, lastCardMessageId: 50, pinWarned: true,
    });
  });

  it("never warned before (no existing card) warns on pin failure", async () => {
    const h = harness({
      pinThrows: true, lifecycleTerminal: lifecycleTerminal(),
    });
    await h.run([h.groupMsg(1, "/status")]);
    expectCheckedCard(sentTexts(h)[0]);
    expect(sentTexts(h)).toHaveLength(3);
    expect(sentTexts(h)[1]).toContain("could not pin");
    expect(sentTexts(h)[2]).toBe(TELEGRAM_STATUS_ACK.postedNotPinned);
    expect(h.ledger.recordGroupCard.mock.calls[0][0]).toMatchObject({
      pinnedMessageId: null, lastCardMessageId: 900, pinWarned: true,
    });
  });

  it("pin success and lifecyclePin=false never warn", async () => {
    const ok = harness({ lifecycleTerminal: lifecycleTerminal() });
    await ok.run([ok.groupMsg(1, "/status")]);
    expectCheckedCard(sentTexts(ok)[0]);
    expect(sentTexts(ok)[1]).toBe(TELEGRAM_STATUS_ACK.pinnedPosted);
    expect(sentTexts(ok)).toHaveLength(2);

    const noPin = harness({
      pinOk: false,
      lifecycleTerminal: lifecycleTerminal({ lifecyclePin: false }),
    });
    await noPin.run([noPin.groupMsg(1, "/status")]);
    expect(noPin.gateway.pinMessage).not.toHaveBeenCalled();
    expectCheckedCard(sentTexts(noPin)[0]);
    expect(sentTexts(noPin)[1]).toBe(TELEGRAM_STATUS_ACK.posted);
    expect(sentTexts(noPin)).toHaveLength(2);
    expect(noPin.ledger.recordGroupCard.mock.calls[0][0])
      .toMatchObject({ pinnedMessageId: null, pinWarned: false });
  });
});

// ── Contact card gating + routing through the poll ──────────────────────────

describe("runTelegramPoll — contact card only from terminal.contactCard", () => {
  const callTerminal = (over: Partial<Terminal> = {}): Terminal => ({
    isNew: true,
    resultCode: "recruiter_call_card",
    followUpText: "Contact card below. Tap it to call.",
    contactCard: { phone: PHONE, firstName: "Tony Smith" },
    ...over,
  });

  it("call query: routed as recruiter query, contact sent, phone not in text", async () => {
    const h = harness({ recruiterQueryTerminal: callTerminal() });
    const result = await h.run([h.privateMsg(1, "call Tony")]);
    expect(result).toMatchObject({ kind: "ok", resultCodes: ["recruiter_call_card"] });
    expect(h.ledger.processRecruiterQueryUpdate).toHaveBeenCalledTimes(1);
    expect(h.ledger.processRecruiterQueryUpdate.mock.calls[0][0]).toMatchObject({
      telegramUserId: USER, telegramChatId: USER, chatType: "private",
      query: { intent: "call", nameQuery: "Tony", messageBody: null },
    });
    expect(h.ledger.processQuickPostSourceUpdate).not.toHaveBeenCalled();
    expect(h.gateway.sendContact.mock.calls.map((c) => c[0])).toEqual([
      { chatId: USER, phone: PHONE, firstName: "Tony Smith" },
    ]);
    for (const text of sentTexts(h)) expect(text).not.toContain("555");
  });

  it("blocked call (no contactCard on terminal): no contact is sent", async () => {
    const h = harness({
      recruiterQueryTerminal: callTerminal({
        resultCode: "recruiter_call_blocked",
        followUpText: "Calling is not available for this driver.",
        contactCard: null,
      }),
    });
    await h.run([h.privateMsg(1, "call Tony")]);
    expect(h.gateway.sendContact).not.toHaveBeenCalled();
    expect(sentTexts(h).join(" ")).toContain("not available");
  });

  it("status query terminal without contactCard sends no contact", async () => {
    const h = harness({
      recruiterQueryTerminal: {
        isNew: true, resultCode: "recruiter_query_card",
        followUpText: composeDriverCardText(card(), "status"),
      },
    });
    await h.run([h.privateMsg(1, "where is Tony")]);
    expect(h.ledger.processRecruiterQueryUpdate.mock.calls[0][0])
      .toMatchObject({ query: { intent: "status", nameQuery: "Tony" } });
    expect(h.gateway.sendContact).not.toHaveBeenCalled();
    for (const text of sentTexts(h)) expect(text).not.toContain("555");
  });

  it("replayed terminal with a contactCard sends nothing again", async () => {
    const h = harness({
      recruiterQueryTerminal: callTerminal({ isNew: false }),
    });
    await h.run([h.privateMsg(1, "call Tony")]);
    expect(h.gateway.sendContact).not.toHaveBeenCalled();
    expect(h.gateway.sendMessage).not.toHaveBeenCalled();
  });

  it("r1 call tap: contact only when the action terminal carries one", async () => {
    const allowed = harness({ recruiterActionTerminal: callTerminal() });
    await allowed.run([allowed.callback(1, composeRecruiterActionData("call", APP_ID))]);
    expect(allowed.ledger.processRecruiterActionUpdate.mock.calls[0][0])
      .toMatchObject({ action: "call", targetId: APP_ID, chatType: "private" });
    expect(allowed.gateway.answerCallbackQuery).toHaveBeenCalledTimes(1);
    expect(allowed.gateway.sendContact).toHaveBeenCalledTimes(1);
    for (const text of sentTexts(allowed)) expect(text).not.toContain("555");

    const blocked = harness({
      recruiterActionTerminal: callTerminal({
        resultCode: "recruiter_call_blocked", contactCard: null,
        followUpText: "Calling is not available for this driver.",
      }),
    });
    await blocked.run([blocked.callback(1, composeRecruiterActionData("call", APP_ID))]);
    expect(blocked.gateway.sendContact).not.toHaveBeenCalled();
  });

  it("ask-shaped reply-to-bot text routes to ask processor", async () => {
    const h = harness({});
    await h.run([h.privateMsg(1, "where is Tony", {
      reply_to_message: { message_id: 99 },
    })]);
    expect(h.ledger.processConversationReplyUpdate).not.toHaveBeenCalled();
    expect(h.ledger.processRecruiterQueryUpdate).toHaveBeenCalledTimes(1);
    expect(h.ledger.processQuickPostSourceUpdate).not.toHaveBeenCalled();
  });

  it("bare private photo routes to the photo processor with the largest file", async () => {
    const h = harness({});
    const result = await h.run([{
      update_id: 1,
      message: {
        message_id: 10, from: { id: USER },
        chat: { id: USER, type: "private" },
        photo: [
          { file_id: "small", file_unique_id: "u-small" },
          { file_id: "big", file_unique_id: "u-big" },
        ],
      },
    }]);
    expect(result).toMatchObject({
      kind: "ok", resultCodes: ["quick_post_photo_guidance"],
    });
    expect(h.ledger.processQuickPostPhotoUpdate.mock.calls[0][0]).toMatchObject({
      telegramUserId: USER, telegramChatId: USER,
      chatType: "private", fileId: "big",
    });
    expect(h.ledger.processQuickPostSourceUpdate).not.toHaveBeenCalled();
  });

  it("chat migration updates route old/new ids to the migration processor", async () => {
    const to = harness({});
    await to.run([{
      update_id: 1,
      message: {
        message_id: 10, from: { id: USER },
        chat: { id: -100, type: "group" }, migrate_to_chat_id: -100999,
      },
    }]);
    expect(to.ledger.processChatMigration.mock.calls[0][0]).toMatchObject({
      oldChatId: -100, newChatId: -100999,
    });

    const from = harness({});
    const result = await from.run([{
      update_id: 1,
      message: {
        message_id: 10, from: { id: USER },
        chat: { id: -100999, type: "supergroup" }, migrate_from_chat_id: -100,
      },
    }]);
    expect(result).toMatchObject({ kind: "ok", resultCodes: ["chat_migrated"] });
    expect(from.ledger.processChatMigration.mock.calls[0][0]).toMatchObject({
      oldChatId: -100, newChatId: -100999,
    });
  });
});

// ── Sequential essentials ───────────────────────────────────────────────────

describe("nextEssentialField / ESSENTIAL_PROMPTS — one at a time, fixed order", () => {
  const ORDER: EssentialField[] = [
    "exact_pay", "home_time", "trailer_type",
    "hiring_area", "route_type", "title",
  ];

  it("walks the full sequence as each essential is answered", () => {
    const record: Record<string, unknown> = {};
    const answers: Array<[EssentialField, Record<string, unknown>]> = [
      ["exact_pay", { cpm: 0.65 }],
      ["home_time", { home_time: "home weekly" }],
      ["trailer_type", { trailer_type: "dry_van" }],
      ["hiring_area", { hiring_city: "Dallas", hiring_state: "TX" }],
      ["route_type", { route_type: "regional" }],
      ["title", { title: "CDL-A Regional Dry Van" }],
    ];
    for (const [field, patch] of answers) {
      expect(nextEssentialField(record), field).toBe(field);
      Object.assign(record, patch);
    }
    expect(nextEssentialField(record)).toBeNull();
    expect(opportunityMissingEssentials(record)).toEqual([]);
  });

  it("order is fixed regardless of which later fields are already present", () => {
    expect(nextEssentialField({ title: "X", route_type: "regional" }))
      .toBe("exact_pay");
    expect(nextEssentialField({ cpm: 0.65, title: "X" })).toBe("home_time");
    expect(opportunityMissingEssentials({})).toEqual([
      "exact pay", "home time", "equipment/trailer",
      "hiring area", "route type", "title",
    ]);
  });

  it("any one pay key satisfies exact pay; any hiring key satisfies area", () => {
    for (const pay of [{ cpm: 0.65 }, { percentage_pay: "30%" },
      { flat_weekly_pay: 1800 }]) {
      expect(nextEssentialField(pay)).toBe("home_time");
    }
    const upToArea = {
      cpm: 0.65, home_time: "weekly", trailer_type: "reefer",
    };
    for (const area of [{ hiring_city: "Dallas" }, { hiring_state: "TX" },
      { hiring_states: ["TX", "OK"] }]) {
      expect(nextEssentialField({ ...upToArea, ...area })).toBe("route_type");
    }
  });

  it("empty values do not satisfy an essential", () => {
    expect(nextEssentialField({ cpm: "" })).toBe("exact_pay");
    expect(nextEssentialField({ cpm: "   " })).toBe("exact_pay");
    expect(nextEssentialField({ cpm: null, percentage_pay: undefined }))
      .toBe("exact_pay");
    expect(nextEssentialField({
      cpm: 0.65, home_time: "weekly", trailer_type: "dry_van",
      hiring_states: [],
    })).toBe("hiring_area");
    expect(nextEssentialField({
      cpm: 0.65, home_time: "", trailer_type: "dry_van",
    })).toBe("home_time");
  });

  it("prompts cover exactly the six fields, in order, in plain words", () => {
    expect(Object.keys(ESSENTIAL_PROMPTS)).toEqual(ORDER);
    for (const field of ORDER) {
      expect(ESSENTIAL_PROMPTS[field].length, field).toBeGreaterThan(20);
    }
    expect(ESSENTIAL_PROMPTS.exact_pay).toContain("One thing at a time");
    expect(ESSENTIAL_PROMPTS.exact_pay).toMatch(/exact pay, not a range/i);
    expect(ESSENTIAL_PROMPTS.home_time).toMatch(/home time/i);
    expect(ESSENTIAL_PROMPTS.trailer_type).toMatch(/equipment or trailer/i);
    expect(ESSENTIAL_PROMPTS.hiring_area).toMatch(/hiring area/i);
    expect(ESSENTIAL_PROMPTS.route_type).toMatch(/route type/i);
    expect(ESSENTIAL_PROMPTS.title).toMatch(/title/i);
  });
});

// ── Migration source contracts ──────────────────────────────────────────────

const fnNames = (sql: string) =>
  [...sql.matchAll(/CREATE(?: OR REPLACE)? FUNCTION public\.([a-z_]+)\(/gi)]
    .map((m) => m[1]);
const grantExecuteLines = (sql: string) =>
  [...sql.matchAll(/GRANT EXECUTE ON FUNCTION [^;]+;/gi)].map((m) => m[0]);

describe("migrations — service-role revokes and grants", () => {
  it("every new function revokes PUBLIC/anon; none grants anon or PUBLIC", () => {
    for (const sql of [SQL_40000, SQL_40100, SQL_40200]) {
      expect(sql.trimStart()).toMatch(/^--/);
      expect(sql).toContain("BEGIN;");
      expect(sql).toContain("COMMIT;");
      for (const name of fnNames(sql)) {
        expect(sql, name).toMatch(new RegExp(
          `REVOKE ALL ON FUNCTION public\\.${name}\\([^;]*FROM PUBLIC, anon`));
      }
      expect(sql).not.toMatch(/GRANT[^;]*\bTO\b[^;]*\banon\b/i);
      expect(sql).not.toMatch(/GRANT[^;]*\bTO\s+PUBLIC\b/i);
    }
  });

  it("40000/40100 functions are service_role-only (no authenticated execute)", () => {
    for (const sql of [SQL_40000, SQL_40100]) {
      const grants = grantExecuteLines(sql);
      expect(grants.length).toBe(fnNames(sql).length);
      for (const grant of grants) {
        expect(grant).toMatch(/TO service_role;$/);
        expect(grant).not.toMatch(/authenticated/);
      }
      // And the revoke side names authenticated too.
      for (const name of fnNames(sql)) {
        expect(sql, name).toMatch(new RegExp(
          `REVOKE ALL ON FUNCTION public\\.${name}\\([^;]*FROM PUBLIC, anon, authenticated;`));
      }
    }
  });

  it("40200: only timeline + contact-attempt log are authenticated-callable", () => {
    const grants = grantExecuteLines(SQL_40200);
    const authenticated = grants.filter((g) => /authenticated/.test(g));
    expect(authenticated).toHaveLength(2);
    expect(authenticated.join("\n")).toContain("recruiter_driver_timeline");
    expect(authenticated.join("\n")).toContain("log_recruiter_contact_attempt");
    for (const grant of grants) {
      if (!/authenticated/.test(grant)) expect(grant).toMatch(/TO service_role;$/);
    }
  });
});

describe("migration 40000 — dedupe state, chat migration, RLS tables", () => {
  it("card dedupe columns land on telegram_group_load_cards", () => {
    expect(SQL_40000).toMatch(
      /ALTER TABLE public\.telegram_group_load_cards[\s\S]*?card_text_hash text/);
    expect(SQL_40000).toContain("pin_warning_at timestamptz");
    expect(SQL_40000).toContain("last_card_at timestamptz");
    // Record preserves the prior pin warning unless this pass warned.
    expect(SQL_40000).toMatch(
      /pin_warning_at = CASE WHEN _pin_warned THEN now\(\)\s+ELSE public\.telegram_group_load_cards\.pin_warning_at END/);
  });

  it("telegram_chat_migrate guards ids and moves every live reference", () => {
    expect(SQL_40000).toContain(
      "CREATE OR REPLACE FUNCTION public.telegram_chat_migrate(_old_chat_id bigint, _new_chat_id bigint)");
    expect(SQL_40000).toMatch(
      /_old_chat_id >= 0 OR _new_chat_id >= 0 OR _old_chat_id = _new_chat_id/);
    // New chat already bound: keep it, retire the old binding.
    expect(SQL_40000).toContain("'already_bound'");
    expect(SQL_40000).toMatch(
      /UPDATE public\.telegram_chat_bindings[\s\S]*?SET telegram_chat_id = _new_chat_id, chat_type = 'supergroup'[\s\S]*?status = 'active'/);
    expect(SQL_40000).toMatch(
      /UPDATE public\.telegram_group_load_cards SET telegram_chat_id = _new_chat_id[\s\S]*?NOT EXISTS/);
    // Only unsent reminders move; documents/proposals/group alerts follow.
    expect(SQL_40000).toMatch(
      /UPDATE public\.telegram_load_reminders SET telegram_chat_id = _new_chat_id\s+WHERE telegram_chat_id = _old_chat_id AND sent_at IS NULL/);
    expect(SQL_40000).toContain("UPDATE public.telegram_load_documents");
    expect(SQL_40000).toContain("UPDATE public.telegram_drop_load_proposals");
    expect(SQL_40000).toMatch(
      /UPDATE public\.telegram_load_alerts[\s\S]*?chat_kind = 'group'/);
  });

  it("receipt vocabulary covers every new result code", () => {
    for (const code of [
      "chat_migrated", "chat_migration_ignored",
      "recruiter_query_card", "recruiter_query_none",
      "recruiter_query_ambiguous", "recruiter_query_denied",
      "recruiter_message_pending", "recruiter_message_sent",
      "recruiter_message_cancelled", "recruiter_message_unavailable",
      "recruiter_call_card", "recruiter_call_blocked",
      "recruiter_action_invalid",
      "quick_post_essential_answered", "quick_post_essential_skipped",
      "quick_post_photo_guidance", "quick_post_photo_denied",
    ]) {
      expect(SQL_40000, code).toContain(`'${code}'`);
    }
  });

  it("pending actions + contact attempts are RLS-on, service-role only", () => {
    for (const table of ["telegram_pending_actions", "recruiter_contact_attempts"]) {
      expect(SQL_40000).toContain(
        `ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      expect(SQL_40000).toContain(`GRANT ALL ON public.${table} TO service_role;`);
      expect(SQL_40000).not.toMatch(new RegExp(
        `GRANT[^;]*ON public\\.${table}[^;]*TO[^;]*(authenticated|anon)`));
    }
    expect(SQL_40000).toMatch(
      /telegram_pending_actions[\s\S]*?expires_at timestamptz NOT NULL DEFAULT now\(\) \+ interval '30 minutes'/);
  });

  it("driver_contact_preferences RLS: own-row policy, no delete grant", () => {
    expect(SQL_40000).toContain(
      "ALTER TABLE public.driver_contact_preferences ENABLE ROW LEVEL SECURITY;");
    expect(SQL_40000).toMatch(
      /CREATE POLICY driver_contact_preferences_own ON public\.driver_contact_preferences\s+FOR ALL TO authenticated\s+USING \(user_id = auth\.uid\(\)\) WITH CHECK \(user_id = auth\.uid\(\)\)/);
    expect(SQL_40000).toContain(
      "GRANT SELECT, INSERT, UPDATE ON public.driver_contact_preferences TO authenticated;");
    expect(SQL_40000).not.toMatch(
      /GRANT[^;]*DELETE[^;]*driver_contact_preferences[^;]*authenticated/);
    expect(SQL_40000).not.toMatch(
      /GRANT ALL ON public\.driver_contact_preferences TO authenticated/);
    expect(SQL_40000).toContain("allow_calls boolean NOT NULL DEFAULT true");
  });

  it("essentials state: awaiting_essential + pending field + live index", () => {
    expect(SQL_40000).toContain("pending_field text NULL");
    expect(SQL_40000).toContain("source_file_id text NULL");
    expect(SQL_40000).toContain("'awaiting_essential'");
    expect(SQL_40000).toMatch(
      /CREATE UNIQUE INDEX uq_telegram_opportunity_drafts_live_actor_chat[\s\S]*?awaiting_essential/);
  });
});

describe("migration 40100 — consent phone gate + workspace scoping", () => {
  it("phone leaves the card RPC only behind contact-sharing consent", () => {
    expect(SQL_40100).toMatch(
      /'phone', CASE WHEN _a\.contact_sharing_consent IS TRUE\s+THEN NULLIF\(btrim\(COALESCE\(_a\.driver_phone_snapshot,''\)\),''\) END/);
    expect(SQL_40100).toMatch(
      /'phone_released', \(_a\.contact_sharing_consent IS TRUE\s+AND NULLIF\(btrim\(COALESCE\(_a\.driver_phone_snapshot,''\)\),''\) IS NOT NULL\)/);
    // No unguarded phone projection anywhere in the file.
    expect(SQL_40100).not.toMatch(/'phone',\s*_a\.driver_phone_snapshot/);
    // Card is scoped to the one workspace; call opt-out rides along.
    expect(SQL_40100).toMatch(
      /FROM public\.opportunity_applications\s+WHERE id = _application_id AND recruiter_id = _recruiter_id/);
    expect(SQL_40100).toContain("driver_contact_preferences");
    expect(SQL_40100).toContain("'allow_calls', COALESCE(_allow_calls, true)");
  });

  it("query RPC: private-chat gate, one-workspace resolver, scoped name match", () => {
    expect(SQL_40100).toMatch(
      /_chat_type IS DISTINCT FROM 'private'\s+OR _telegram_chat_id <> _telegram_user_id\s+OR _intent NOT IN \('status','signed','message','call'\)/);
    expect(SQL_40100).toContain(
      "_recruiter := public._telegram_quick_post_recruiter(_telegram_user_id);");
    expect(SQL_40100).toMatch(
      /WHERE a\.recruiter_id = _recruiter\s+AND p\.display_name ILIKE/);
    // Ambiguity is distinct drivers, not multiple applications from one driver.
    expect(SQL_40100).toMatch(/count\(DISTINCT driver_user_id\)/);
    expect(SQL_40100).toContain("'recruiter_query_ambiguous'");
    // Call outcome needs BOTH release and allow_calls; attempt audited.
    expect(SQL_40100).toMatch(
      /WHEN \(_result->'card'->>'phone_released'\)::boolean\s+AND \(_result->'card'->>'allow_calls'\)::boolean\s+THEN 'recruiter_call_card' ELSE 'recruiter_call_blocked' END/);
    expect(SQL_40100).toContain("INSERT INTO public.recruiter_contact_attempts");
    expect(SQL_40100).toContain("INSERT INTO public.telegram_pending_actions");
    // Replay returns the recorded outcome without re-acting.
    expect(SQL_40100).toMatch(/'is_new', false, 'result_code', _existing\.result_code/);
  });

  it("action RPC re-authorizes pending message, call, pick, essentials", () => {
    expect(SQL_40100).toMatch(
      /FROM public\.telegram_pending_actions\s+WHERE id = _target_id AND actor_user_id = _actor AND recruiter_id = _recruiter\s+AND telegram_user_id = _telegram_user_id AND state = 'pending'\s+AND expires_at > now\(\) FOR UPDATE/);
    expect(SQL_40100).toMatch(/_thread IS NULL OR _card->>'thread_status' <> 'active'/);
    expect(SQL_40100).toContain(
      "public.current_user_can_conversation_action(_thread, 'reply')");
    // Call tap re-checks consent + opt-out at tap time, not card time.
    expect(SQL_40100).toMatch(
      /ELSIF \(_card->>'phone_released'\)::boolean AND \(_card->>'allow_calls'\)::boolean THEN/);
    expect(SQL_40100).toContain("'recruiter_call_blocked'");
    // Pick/call cards resolve inside the caller's workspace only.
    expect(SQL_40100).toContain(
      "_card := public._recruiter_driver_card(_recruiter, _target_id);");
    expect(SQL_40100).toMatch(
      /FROM public\.telegram_opportunity_drafts\s+WHERE id = _target_id AND actor_user_id = _actor AND recruiter_id = _recruiter[\s\S]*?state = 'awaiting_essential' AND expires_at > now\(\) FOR UPDATE/);
  });

  it("photo RPC: private gate, draft resume, source file remembered", () => {
    expect(SQL_40100).toContain(
      "CREATE OR REPLACE FUNCTION public.telegram_process_quick_post_photo_update(");
    expect(SQL_40100).toMatch(
      /state IN \('awaiting_input','review','awaiting_essential'\)/);
    expect(SQL_40100).toContain("SET source_file_id = _file_id");
    expect(SQL_40100).toContain("'quick_post_photo_guidance'");
    expect(SQL_40100).toContain("'quick_post_photo_denied'");
  });

  it("migration RPC wraps telegram_chat_migrate with a terminal receipt", () => {
    expect(SQL_40100).toContain(
      "_move := public.telegram_chat_migrate(_old_chat_id, _new_chat_id);");
    expect(SQL_40100).toMatch(
      /COALESCE\(\(_move->>'moved'\)::integer,0\) > 0\s+OR _move->>'reason' = 'already_bound'\s+THEN 'chat_migrated' ELSE 'chat_migration_ignored' END/);
    expect(SQL_40100).toMatch(/_existing\.result_code LIKE 'chat_migrat%'/);
  });

  it("begin-essentials only accepts the six known fields from review state", () => {
    expect(SQL_40100).toMatch(
      /_field NOT IN \('exact_pay','home_time','trailer_type','hiring_area','route_type','title'\)/);
    expect(SQL_40100).toMatch(
      /SET state = 'awaiting_essential', pending_field = _field\s+WHERE id = _draft_id AND state = 'review' AND expires_at > now\(\)/);
  });
});

describe("migration 40200 — essential answers, timeline, call audit", () => {
  it("answer patch maps each field; pay shapes stay exact, never a range", () => {
    expect(SQL_40200).toContain("public._telegram_essential_answer_patch(");
    for (const key of ["'cpm'", "'percentage_pay'", "'flat_weekly_pay'",
      "'home_time'", "'trailer_type'", "'route_type'", "'title'",
      "'hiring_city'", "'hiring_state'"]) {
      expect(SQL_40200, key).toContain(key);
    }
    expect(SQL_40200).toMatch(/upper\(btrim\(split_part\(_a, ',', 2\)\)\)/);
  });

  it("awaiting_essential answer wins over new source ingestion, owner-checked", () => {
    expect(SQL_40200).toContain(
      "-- Sequential essentials answer wins over new source ingestion.");
    expect(SQL_40200).toMatch(
      /state = 'awaiting_essential' AND d\.expires_at > now\(\)\s+FOR UPDATE/);
    expect(SQL_40200).toMatch(
      /_linked_user_id IS DISTINCT FROM _draft\.actor_user_id[\s\S]*?_recruiter_id IS DISTINCT FROM _draft\.recruiter_id/);
    expect(SQL_40200).toMatch(/length\(_trimmed\) > 500/);
    expect(SQL_40200).toContain("public._telegram_quick_post_filter_payload(");
    expect(SQL_40200).toContain("'quick_post_essential_answered'");
    expect(SQL_40200).toMatch(/SET state = 'review', pending_field = NULL/);
  });

  it("timeline is owner/active-member only and workspace-scoped throughout", () => {
    expect(SQL_40200).toMatch(
      /CREATE OR REPLACE FUNCTION public\.recruiter_driver_timeline\(\s+_recruiter_id uuid, _driver_user_id uuid\)/);
    expect(SQL_40200).toMatch(/_uid uuid := auth\.uid\(\)/);
    expect(SQL_40200).toMatch(
      /rp\.id = _recruiter_id AND rp\.user_id = _uid/);
    expect(SQL_40200).toMatch(
      /m\.recruiter_id = _recruiter_id\s+AND m\.member_user_id = _uid AND m\.status = 'active'/);
    expect(SQL_40200).toMatch(/RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501'/);
    // Every section filters by this workspace AND this driver.
    const scoped = SQL_40200.match(
      /recruiter_id = _recruiter_id AND (?:[a-z]+\.)?driver_user_id = _driver_user_id/g);
    expect(scoped?.length).toBeGreaterThanOrEqual(4);
    // Phone in the timeline is behind the same consent gate as the bot card.
    expect(SQL_40200).toMatch(
      /'phone', CASE WHEN a\.contact_sharing_consent IS TRUE\s+THEN NULLIF\(btrim\(COALESCE\(a\.driver_phone_snapshot,''\)\),''\) END/);
    expect(SQL_40200).not.toMatch(/'phone',\s*a\.driver_phone_snapshot/);
  });

  it("consent phone gate appears in both card and timeline, nowhere bare", () => {
    const gated = ALL_SQL.match(
      /'phone', CASE WHEN [a-z_]+\.contact_sharing_consent IS TRUE/g);
    expect(gated).toHaveLength(2);
    const released = ALL_SQL.match(
      /'phone_released', \([a-z_]+\.contact_sharing_consent IS TRUE/g);
    expect(released).toHaveLength(2);
  });

  it("log_recruiter_contact_attempt re-checks consent + opt-out for calls", () => {
    expect(SQL_40200).toMatch(
      /IF _kind = 'call' AND NOT \(\s+_a\.contact_sharing_consent IS TRUE\s+AND NULLIF\(btrim\(COALESCE\(_a\.driver_phone_snapshot,''\)\),''\) IS NOT NULL\s+AND COALESCE\(\(SELECT cp\.allow_calls FROM public\.driver_contact_preferences cp\s+WHERE cp\.user_id = _a\.driver_user_id\), true\)\) THEN\s+RETURN false;/);
    expect(SQL_40200).toMatch(
      /FROM public\.opportunity_applications\s+WHERE id = _application_id AND recruiter_id = _recruiter_id/);
    expect(SQL_40200).toMatch(
      /CASE WHEN _channel IN \('web','mini_app','telegram'\) THEN _channel ELSE 'web' END/);
  });

  it("no shared blacklist: decline history stays inside the one workspace", () => {
    expect(ALL_SQL).not.toMatch(/shared[^\n]*blacklist|blacklist[^\n]*shared/i);
    expect(ALL_SQL).not.toMatch(
      /CREATE TABLE[^\n]*blacklist|CREATE(?: OR REPLACE)? FUNCTION[^\n]*blacklist/i);
    // The only mention is the negating design note.
    const mentions = [...ALL_SQL.matchAll(/[^\n]*blacklist[^\n]*/gi)]
      .map((m) => m[0]);
    for (const mention of mentions) expect(mention).toMatch(/no blacklist/i);
    // decline_reason is a per-application column read only via the
    // workspace-scoped timeline, never a cross-company list.
    expect(SQL_40000).toContain("decline_reason text NULL");
    expect(SQL_40200).toContain("'decline_reason', a.decline_reason");
  });
});

describe("retest fixes Dec 19", () => {
  it("parses possessive status and call with question mark", () => {
    expect(parseRecruiterAsk("What's HTP QA Driver's status?"))
      .toEqual({ intent: "status", nameQuery: "HTP QA Driver", messageBody: null });
    expect(parseRecruiterAsk("call HTP QA Driver?")?.intent).toBe("call");
  });
  it("call card states consent guard, no phone", () => {
    const text = composeDriverCardText(card({ phone_released: false, phone: null }), "call");
    expect(text).toContain("Call not placed");
    expect(text).not.toMatch(/\d{3}[- ]\d{3}/);
  });
  it("migration searches snapshot and profile names, auto-starts job paste", () => {
    const sql = readMigration("20261219060000_retest_ask_quickpost_fixes.sql");
    expect(sql).toContain("submission_snapshot->'driver_profile'->>'full_name'");
    expect(sql).toContain("dop.full_name ILIKE");
    expect(sql).toContain("Drop-anywhere Quick Post");
  });
});

describe("message-confirm Cancel clearing", () => {
  const SQL_70000 = readMigration("20261219070000_message_cancel_state_clearing.sql");
  const cancelTerminal = (): Terminal => ({
    isNew: true,
    resultCode: "recruiter_message_cancelled",
    followUpText: "✖️ Message cancelled. Nothing was sent. You can paste a job post or ask about a driver.",
    followUpButtons: [],
  });

  it("Cancel edits the confirm card, removes buttons, and sends no duplicate", async () => {
    const h = harness({ recruiterActionTerminal: cancelTerminal });
    const result = await h.run([
      h.callback(1, composeRecruiterActionData("message_cancel", APP_ID)),
    ]);
    expect(result).toMatchObject({ kind: "ok", processed: 1 });
    expect(h.ledger.processRecruiterActionUpdate.mock.calls[0][0])
      .toMatchObject({ action: "message_cancel", targetId: APP_ID });
    expect(h.gateway.answerCallbackQuery.mock.calls[0][0].text)
      .toContain("Message cancelled. Nothing was sent.");
    expect(h.gateway.editMessageText.mock.calls).toEqual([[
      expect.objectContaining({
        chatId: USER, messageId: 99, buttons: null,
        text: expect.stringContaining("paste a job post"),
      }),
    ]]);
    expect(h.gateway.sendMessage).not.toHaveBeenCalled();
  });

  it("Cancel edit failure still sends visible cancel text", async () => {
    const h = harness({ recruiterActionTerminal: cancelTerminal, editOk: false });
    await h.run([h.callback(1, composeRecruiterActionData("message_cancel", APP_ID))]);
    expect(sentTexts(h)).toEqual([
      "✖️ Message cancelled. Nothing was sent. You can paste a job post or ask about a driver.",
    ]);
  });

  it("short job-like paste as a reply routes to Quick Post, not conversation", () => {
    const job = "CDL driver hiring Dallas dry van home weekly";
    expect(job.length).toBeGreaterThanOrEqual(30);
    expect(classifyUpdate(identity({ text: job, replyToMessageId: 99 })))
      .toEqual({ kind: "quick_post_source", text: job });
  });

  it("migration clears all pending on cancel and on Quick Post draft progress", () => {
    expect(SQL_70000).toMatch(
      /ELSIF _action = 'message_cancel' THEN[\s\S]*?UPDATE public\.telegram_pending_actions\s+SET state = 'cancelled'[\s\S]*?actor_user_id = _actor[\s\S]*?telegram_chat_id = _telegram_chat_id[\s\S]*?kind = 'message_driver'[\s\S]*?state = 'pending';\s+_outcome := 'recruiter_message_cancelled';/);
    expect(SQL_70000).toContain("telegram_pending_actions_clear_older");
    expect(SQL_70000).toContain("telegram_quick_post_clears_pending_message");
    expect(SQL_70000).toMatch(
      /NEW\.state IN \('awaiting_input','extracting','awaiting_essential','review'\)/);
    // Unavailable confirm also clears instead of leaving a stale pending row.
    expect(SQL_70000).toMatch(
      /IF NOT FOUND THEN\s+UPDATE public\.telegram_pending_actions SET state = 'cancelled'/);
  });
});

describe("stale live draft jam fix", () => {
  const SQL_80000 = readMigration("20261219080000_stale_draft_jam_fix.sql");
  it("sweeps expired live drafts and supersedes before every insert path", () => {
    expect(SQL_80000).toMatch(
      /UPDATE public\.telegram_opportunity_drafts\s+SET state = 'expired'[\s\S]*?expires_at <= now\(\)/);
    const supersedes = SQL_80000.match(
      /SET state = CASE WHEN expires_at <= now\(\) THEN 'expired' ELSE 'cancelled' END/g) ?? [];
    expect(supersedes.length).toBe(2); // source + photo insert paths
    expect(SQL_80000).toContain(
      "ARRAY['awaiting_input', 'extracting', 'review', 'awaiting_essential']");
  });
});

describe("skip progression + cancel card cleanup (Dec 19 retest)", () => {
  const SQL_90000 = readMigration("20261219090000_skip_progression_cancel_text.sql");

  it("Skip advances to the next essential instead of looping on pay", () => {
    expect(nextEssentialField({ _skipped_essentials: ["exact_pay"] }))
      .toBe("home_time");
    expect(nextEssentialField({
      _skipped_essentials: ["exact_pay", "home_time", "trailer_type"],
    })).toBe("hiring_area");
    expect(nextEssentialField({
      _skipped_essentials: [
        "exact_pay", "home_time", "trailer_type",
        "hiring_area", "route_type", "title",
      ],
    })).toBeNull();
    // Answered fields still win; junk skipped values are ignored.
    expect(nextEssentialField({ cpm: 0.65, _skipped_essentials: "exact_pay" }))
      .toBe("home_time");
    expect(nextEssentialField({ _skipped_essentials: [42, null] }))
      .toBe("exact_pay");
  });

  it("migration records skipped field and handles cancel/skip text", () => {
    expect(SQL_90000).toContain("'{_skipped_essentials}'");
    expect(SQL_90000).toMatch(
      /lower\(_trimmed\) IN \('cancel','cancel draft','stop'\)[\s\S]*?'quick_post_cancelled'/);
    expect(SQL_90000).toMatch(
      /lower\(_trimmed\) IN \('skip','skip for now'\)[\s\S]*?'quick_post_essential_skipped'/);
    // essential_skip returns the updated payload so the adapter advances.
    expect(SQL_90000).toMatch(
      /RETURNING extracted_payload INTO _payload;[\s\S]*?'payload', COALESCE\(_payload/);
  });

  it("Cancel edit failure deletes the stale card and still acks", async () => {
    const h = harness({
      recruiterActionTerminal: () => ({
        isNew: true,
        resultCode: "recruiter_message_cancelled",
        followUpText: "✖️ Message cancelled. Nothing was sent. You can paste a job post or ask about a driver.",
        followUpButtons: [],
      }),
      editOk: false,
    });
    await h.run([h.callback(1, composeRecruiterActionData("message_cancel", APP_ID))]);
    expect(h.gateway.deleteMessage).toHaveBeenCalledTimes(1);
    expect(h.gateway.deleteMessage.mock.calls[0][0])
      .toMatchObject({ chatId: USER, messageId: 99 });
    expect(sentTexts(h)).toEqual([
      "✖️ Message cancelled. Nothing was sent. You can paste a job post or ask about a driver.",
    ]);
  });
});
