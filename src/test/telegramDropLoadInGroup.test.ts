// Drop-a-load-in-group: deterministic parser + mocked flow.
// No real Telegram group, no paid AI, no database. The in-memory ledger
// mirrors the SQL RPC contract (mapped driver, loads_dispatch authorization,
// duplicate reference, confirm-before-post); SQL itself is checked statically.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  composeDropLoadData,
  composeDropLoadReviewCard,
  extractDropLoadCommand,
  isDetectedDispatchFormat,
  parseDropLoadData,
  parseDropLoadText,
  type ParsedDropLoad,
} from "../../supabase/functions/_shared/telegram-drop-load";
import {
  classifyUpdate,
  runTelegramPoll,
  type TelegramPollLedger,
  type TelegramTerminalResult,
} from "../../supabase/functions/_shared/telegram-poll-ingest";

const root = resolve(__dirname, "../..");
const SQL = readFileSync(
  resolve(root, "supabase/migrations/20261217210000_telegram_drop_load_in_group.sql"), "utf8");
const NOW = new Date("2026-12-17T12:00:00Z");
const parse = (t: string) => parseDropLoadText(t, { now: NOW });

describe("drop-load parser — real dispatch formats", () => {
  it("labelled multi-line dispatch with flat rate", () => {
    const p = parse([
      "Load #ABC1234",
      "Pickup: Dallas, TX 12/18/2026 08:00",
      "Delivery: Atlanta, GA 12/19/2026",
      "780 loaded miles, DH 40",
      "Rate: $1,850 flat",
      "Equipment: Dry Van",
    ].join("\n"));
    expect(p).toMatchObject({
      pickup_location: "Dallas, TX", dropoff_location: "Atlanta, GA",
      pickup_date: "2026-12-18", delivery_date: "2026-12-19", pickup_time: "08:00",
      load_reference: "ABC1234", equipment: "Dry Van",
      loaded_miles: 780, deadhead_miles: 40, total_miles: 820,
      flat_rate_amount: 1850, estimated_pay: 1850, pay_model: "flat_rate", missing: [],
    });
  });

  it("one-line lane with bare money and miles", () => {
    const p = parse("Dallas, TX to Atlanta, GA 12/18 $1850 780 mi ref XYZ789");
    expect(p).toMatchObject({
      pickup_location: "Dallas, TX", dropoff_location: "Atlanta, GA",
      pickup_date: "2026-12-18", load_reference: "XYZ789",
      loaded_miles: 780, estimated_pay: 1850, missing: [],
    });
  });

  it("inline PU/DEL with per-mile pay computes agreed pay to the cent", () => {
    const p = parse("PU Houston, TX 12/20 6am DEL Memphis, TN 12/21 $2.45/mi 600 loaded miles Trip ID: T-1123");
    expect(p).toMatchObject({
      pickup_location: "Houston, TX", dropoff_location: "Memphis, TN",
      pickup_date: "2026-12-20", delivery_date: "2026-12-21", pickup_time: "06:00",
      load_reference: "T-1123", rate_per_mile: 2.45, loaded_miles: 600,
      estimated_pay: 1470, pay_model: "loaded_miles_only", missing: [],
    });
  });

  it("rate-con style, bare MM/DD rolls to next year, reefer detected", () => {
    const p = parse("RATE CON Load# 55A123 PU: Fort Worth, TX 01/05 DEL: Kansas City, MO 01/06 550 mi $1,400 reefer");
    expect(p).toMatchObject({
      pickup_location: "Fort Worth, TX", dropoff_location: "Kansas City, MO",
      pickup_date: "2027-01-05", delivery_date: "2027-01-06",
      load_reference: "55A123", equipment: "Reefer", estimated_pay: 1400, missing: [],
    });
  });

  it("facility + street lines still find city/state", () => {
    const p = parse([
      "Pickup: Acme Warehouse", "123 Main St, Dallas, TX 75001",
      "Delivery: Beta DC", "9 Elm St, Austin, TX 78701",
      "12/22/2026 Load #ZZ999 $900 200 miles",
    ].join("\n"));
    expect(p.pickup_location).toBe("Dallas, TX");
    expect(p.dropoff_location).toBe("Austin, TX");
    expect(p.missing).toEqual([]);
  });

  it("arrow lane, ISO dates, total-miles pay model", () => {
    const p = parse("Chicago, IL -> St. Louis, MO pickup 2026-12-21 delivery 2026-12-22 total 300 miles $2.00 per mile Ref: QW1234 flatbed");
    expect(p.pickup_location).toBe("Chicago, IL");
    expect(p.dropoff_location).toContain("Louis, MO");
    expect(p.equipment).toBe("Flatbed");
    expect(p.estimated_pay).toBe(600);
    expect(p.missing).toEqual([]);
  });

  it("month-name dates and cents-exact per-mile math", () => {
    const p = parse("Pickup Dec 20, 2026 Dallas, TX Delivery Dec 21, 2026 Tulsa, OK 257.10 mi $2.01/mi Load #M12345");
    expect(p.pickup_date).toBe("2026-12-20");
    expect(p.delivery_date).toBe("2026-12-21");
    expect(p.estimated_pay).toBe(516.77);
  });
});

describe("drop-load parser — missing fields and edge cases", () => {
  it("lane only reports every missing required field", () => {
    const p = parse("Dallas, TX -> Chicago, IL");
    expect(p.missing).toEqual(expect.arrayContaining([
      "pickup date",
      "load reference (for example Load #ABC123)",
      "agreed pay (flat amount or per-mile rate with miles)",
    ]));
    expect(p.estimated_pay).toBeNull();
  });

  it("per-mile rate without miles is incomplete, never zero pay", () => {
    const p = parse("Dallas, TX to Atlanta, GA 12/18 $2.45/mi Load #AB1234");
    expect(p.estimated_pay).toBeNull();
    expect(p.missing.join(" ")).toMatch(/miles/);
  });

  it("invalid calendar date is not accepted", () => {
    const p = parse("Dallas, TX to Atlanta, GA 02/30/2026 $900 Load #AB1234");
    expect(p.pickup_date).toBeNull();
    expect(p.missing).toContain("pickup date");
  });

  it("delivery before pickup warns", () => {
    const p = parse("Pickup: Dallas, TX 12/20/2026 Delivery: Atlanta, GA 12/19/2026 $900 Load #AB1234");
    expect(p.warnings.join(" ")).toMatch(/before pickup/);
  });

  it("small accessorial money does not become agreed pay when a load amount exists", () => {
    const p = parse("Dallas, TX to Atlanta, GA 12/18 Load #AB1234 detention $75 rate $1,850 780 mi");
    expect(p.flat_rate_amount).toBe(1850);
  });

  it("reference without a digit is not a reference", () => {
    const p = parse("Dallas, TX to Atlanta, GA 12/18 $900 Load #ABCDEF");
    expect(p.load_reference).toBeNull();
  });

  it("empty and garbage text parse to all-missing, no crash", () => {
    for (const t of ["", "   ", "hello there", "$$$$", "12/18"]) {
      const p = parse(t);
      expect(p.estimated_pay).toBeNull();
      expect(p.missing.length).toBeGreaterThan(0);
    }
  });
});

describe("ambient detection — strong signals only", () => {
  it.each([
    "Load #ABC1234 Pickup: Dallas, TX 12/18/2026 Delivery: Atlanta, GA Rate: $1,850 780 mi Dry Van",
    "Dallas, TX to Atlanta, GA 12/18 $1850 780 mi ref XYZ789",
    "PU Houston, TX 12/20 DEL Memphis, TN 12/21 $2.45/mi 600 loaded miles Trip ID: T-1123",
  ])("detects dispatch format: %s", (t) => {
    expect(isDetectedDispatchFormat(t, { now: NOW })).toBe(true);
  });

  it.each([
    "hey driver are you picking up in Dallas, TX tomorrow?",
    "Pickup tomorrow morning, call me when loaded",
    "thanks, delivered in Dallas, TX heading home now",
    "Dallas, TX to Atlanta, GA is a long drive, be safe",
    "Can you do Dallas, TX to Atlanta, GA?",
    "/delivered@HaulTrackerBot ABC1234",
    "ok",
    "Rate is good on that one, $1850 nice",
  ])("ignores normal chat: %s", (t) => {
    expect(isDetectedDispatchFormat(t, { now: NOW })).toBe(false);
  });

  it("explicit /load command extraction", () => {
    expect(extractDropLoadCommand("/load Dallas, TX to Atlanta, GA")).toBe("Dallas, TX to Atlanta, GA");
    expect(extractDropLoadCommand("/load@HaulTrackerBot\nPickup: Dallas, TX")).toBe("Pickup: Dallas, TX");
    expect(extractDropLoadCommand("/load")).toBe("");
    expect(extractDropLoadCommand("/loads Dallas")).toBeNull();
    expect(extractDropLoadCommand("load Dallas")).toBeNull();
  });

  it("callback data round-trips and rejects malformed payloads", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    expect(parseDropLoadData(composeDropLoadData("confirm", id))).toEqual({ action: "confirm", proposalId: id });
    expect(parseDropLoadData(composeDropLoadData("edit", id))?.action).toBe("edit");
    expect(parseDropLoadData(composeDropLoadData("cancel", id))?.action).toBe("cancel");
    expect(parseDropLoadData("l1:c:not-a-uuid")).toBeNull();
    expect(parseDropLoadData("g1:a:" + id)).toBeNull();
    expect(composeDropLoadData("confirm", "nope")).toBeNull();
  });

  it("review card shows parsed + missing and confirm-before-post", () => {
    const card = composeDropLoadReviewCard({ parsed: parse("Dallas, TX -> Chicago, IL"), driverName: "Test Driver" });
    expect(card).toMatch(/nothing is saved yet/i);
    expect(card).toMatch(/Missing:/);
    expect(card).toMatch(/Test Driver/);
  });
});

// ── Mocked flow through the real poll orchestrator ────────────────────────
const CHAT = -1001234567890;
const DISPATCHER = 7001;
const STRANGER = 7002;
const PROPOSAL = "22222222-2222-4222-8222-222222222222";
const LOAD_TEXT = "Load #ABC1234 Pickup: Dallas, TX 12/18/2026 Delivery: Atlanta, GA 12/19/2026 780 mi Rate: $1,850 Dry Van";

function world(options: { mapped?: boolean; authorized?: number[] } = {}) {
  const mapped = options.mapped ?? true;
  const authorized = new Set(options.authorized ?? [DISPATCHER]);
  const state = {
    proposals: new Map<string, { parsed: ParsedDropLoad; status: string }>(),
    loads: [] as Array<{ reference: string | null; pay: number | null }>,
    receipts: new Map<number, string>(),
  };
  const sent: Array<{ chatId: number; text: string; buttons?: unknown }> = [];
  const answers: string[] = [];

  const ledger: TelegramPollLedger = {
    claimLease: async () => ({ leaseToken: "lease", nextOffset: 1 }),
    releaseLease: async () => true,
    advanceCursor: async (_t, id) => id + 1,
    recordIgnoredUpdate: async (i) => ({ isNew: true, resultCode: i.resultCode }),
    processStartUpdate: async () => ({ isNew: true, resultCode: "link_rejected" }),
    processBindUpdate: async () => ({ isNew: true, resultCode: "bind_rejected" }),
    processDropLoadUpdate: async (i): Promise<TelegramTerminalResult> => {
      if (state.receipts.has(i.updateId)) {
        return { isNew: false, resultCode: state.receipts.get(i.updateId) as never };
      }
      let code: string;
      if (!mapped) code = "drop_load_unmapped";
      else if (i.parsed.load_reference
        && (state.loads.some((l) => l.reference === i.parsed.load_reference)
          || [...state.proposals.values()].some((p) => p.status === "pending"
            && p.parsed.load_reference === i.parsed.load_reference))) code = "drop_load_duplicate";
      else {
        state.proposals.set(PROPOSAL, { parsed: i.parsed, status: "pending" });
        code = "drop_load_proposed";
      }
      state.receipts.set(i.updateId, code);
      return {
        isNew: true, resultCode: code as never,
        dropLoadProposalId: code === "drop_load_proposed" ? PROPOSAL : null,
        dropLoadDriverName: "Test Driver", dropLoadParsed: i.parsed,
      };
    },
    processDropLoadActionUpdate: async (i): Promise<TelegramTerminalResult> => {
      if (state.receipts.has(i.updateId)) {
        return { isNew: false, resultCode: state.receipts.get(i.updateId) as never };
      }
      const proposal = i.proposalId ? state.proposals.get(i.proposalId) : undefined;
      let code: string;
      if (!proposal || !i.action) code = "drop_load_invalid";
      else if (proposal.status !== "pending") code = "drop_load_already_handled";
      else if (!authorized.has(i.telegramUserId)) code = "drop_load_denied";
      else if (i.action === "edit") code = "drop_load_edit";
      else if (i.action === "cancel") { proposal.status = "cancelled"; code = "drop_load_cancelled"; }
      else if (proposal.parsed.missing.length > 0) code = "drop_load_incomplete";
      else {
        proposal.status = "confirmed";
        state.loads.push({ reference: proposal.parsed.load_reference, pay: proposal.parsed.estimated_pay });
        code = "drop_load_confirmed";
      }
      state.receipts.set(i.updateId, code);
      return {
        isNew: true, resultCode: code as never,
        dropLoadReference: proposal?.parsed.load_reference ?? null,
      };
    },
  };

  let updates: unknown[] = [];
  const gateway = {
    getUpdates: async () => ({ ok: true, status: 200, result: updates }),
    sendMessage: async (i: { chatId: number; text: string; buttons?: unknown }) => {
      sent.push(i);
      return { ok: true, status: 200, result: { message_id: sent.length } };
    },
    answerCallbackQuery: async (i: { text: string }) => {
      answers.push(i.text);
      return { ok: true, status: 200, result: true };
    },
  };
  const sha256 = async () => "a".repeat(64);
  const run = async (batch: unknown[]) => {
    updates = batch;
    return runTelegramPoll({ ledger, gateway, sha256 });
  };
  const msg = (updateId: number, text: string, user = DISPATCHER) => ({
    update_id: updateId,
    message: { message_id: updateId * 10, from: { id: user }, chat: { id: CHAT, type: "supergroup" }, text },
  });
  const tap = (updateId: number, action: "confirm" | "edit" | "cancel", user = DISPATCHER) => ({
    update_id: updateId,
    callback_query: {
      id: `cb-${updateId}`, from: { id: user },
      message: { message_id: 99, chat: { id: CHAT, type: "supergroup" } },
      data: composeDropLoadData(action, PROPOSAL),
    },
  });
  return { state, sent, answers, run, msg, tap };
}

describe("drop-load flow (mocked ledger, real orchestrator)", () => {
  it("/load posts a review card with Confirm/Edit/Cancel and creates nothing", async () => {
    const w = world();
    const r = await w.run([w.msg(1, `/load ${LOAD_TEXT}`)]);
    expect(r.kind).toBe("ok");
    expect(w.state.loads).toHaveLength(0);
    expect(w.sent).toHaveLength(1);
    expect(w.sent[0].text).toMatch(/Load review/);
    expect(w.sent[0].text).toMatch(/Dallas, TX/);
    expect(w.sent[0].text).toMatch(/\$1,850\.00/);
    const buttons = JSON.stringify(w.sent[0].buttons);
    expect(buttons).toMatch(/Confirm Load/);
    expect(buttons).toMatch(/Edit/);
    expect(buttons).toMatch(/Cancel/);
  });

  it("detected dispatch format (no command) also posts a review card", async () => {
    const w = world();
    await w.run([w.msg(1, LOAD_TEXT)]);
    expect(w.sent[0]?.text).toMatch(/Load review/);
    expect(w.state.loads).toHaveLength(0);
  });

  it("normal group chat is ignored with no reply", async () => {
    const w = world();
    const r = await w.run([w.msg(1, "hey driver, how is the road today?")]);
    expect(r.kind === "ok" && r.resultCodes).toEqual(["non_private_message"]);
    expect(w.sent).toHaveLength(0);
  });

  it("confirm by authorized dispatcher creates exactly one load; double-tap is safe", async () => {
    const w = world();
    await w.run([w.msg(1, `/load ${LOAD_TEXT}`)]);
    await w.run([w.tap(2, "confirm")]);
    expect(w.state.loads).toEqual([{ reference: "ABC1234", pay: 1850 }]);
    expect(w.sent.some((m) => /confirmed/i.test(m.text))).toBe(true);
    const again = await w.run([w.tap(3, "confirm")]);
    expect(again.kind === "ok" && again.resultCodes).toEqual(["drop_load_already_handled"]);
    expect(w.state.loads).toHaveLength(1);
  });

  it("unauthorized confirm is rejected cleanly and creates nothing", async () => {
    const w = world();
    await w.run([w.msg(1, `/load ${LOAD_TEXT}`)]);
    const r = await w.run([w.tap(2, "confirm", STRANGER)]);
    expect(r.kind === "ok" && r.resultCodes).toEqual(["drop_load_denied"]);
    expect(w.state.loads).toHaveLength(0);
    expect(w.answers.join(" ")).toMatch(/not authorized/i);
  });

  it("cancel discards the review; later confirm does nothing", async () => {
    const w = world();
    await w.run([w.msg(1, `/load ${LOAD_TEXT}`)]);
    await w.run([w.tap(2, "cancel")]);
    const r = await w.run([w.tap(3, "confirm")]);
    expect(r.kind === "ok" && r.resultCodes).toEqual(["drop_load_already_handled"]);
    expect(w.state.loads).toHaveLength(0);
  });

  it("edit gives resend instructions and keeps the review pending", async () => {
    const w = world();
    await w.run([w.msg(1, `/load ${LOAD_TEXT}`)]);
    const r = await w.run([w.tap(2, "edit")]);
    expect(r.kind === "ok" && r.resultCodes).toEqual(["drop_load_edit"]);
    expect(w.sent.some((m) => /resend the corrected load/i.test(m.text))).toBe(true);
    expect(w.state.loads).toHaveLength(0);
  });

  it("unmapped group gets a clean message and no load", async () => {
    const w = world({ mapped: false });
    const r = await w.run([w.msg(1, `/load ${LOAD_TEXT}`)]);
    expect(r.kind === "ok" && r.resultCodes).toEqual(["drop_load_unmapped"]);
    expect(w.sent[0].text).toMatch(/not connected to a driver/i);
    expect(w.state.loads).toHaveLength(0);
    expect(w.state.proposals.size).toBe(0);
  });

  it("duplicate reference in review is blocked at intake", async () => {
    const w = world();
    await w.run([w.msg(1, `/load ${LOAD_TEXT}`)]);
    const r = await w.run([w.msg(2, `/load ${LOAD_TEXT}`)]);
    expect(r.kind === "ok" && r.resultCodes).toEqual(["drop_load_duplicate"]);
    expect(w.state.loads).toHaveLength(0);
  });

  it("missing fields: card lists them and confirm is refused", async () => {
    const w = world();
    await w.run([w.msg(1, "/load Dallas, TX -> Chicago, IL")]);
    expect(w.sent[0].text).toMatch(/Missing:/);
    const r = await w.run([w.tap(2, "confirm")]);
    expect(r.kind === "ok" && r.resultCodes).toEqual(["drop_load_incomplete"]);
    expect(w.state.loads).toHaveLength(0);
  });

  it("classification: /load in private chat is not a group drop", () => {
    const c = classifyUpdate({
      updateId: 1, telegramUserId: DISPATCHER, telegramChatId: DISPATCHER,
      chatType: "private", text: `/load ${LOAD_TEXT}`,
    } as never);
    expect(c.kind).not.toBe("drop_load_message");
  });
});

describe("drop-load SQL contract (static)", () => {
  it("proposal table is RLS-enabled, zero policies, service-role only", () => {
    expect(SQL).toMatch(/CREATE TABLE IF NOT EXISTS public\.telegram_drop_load_proposals/);
    expect(SQL).toMatch(/ALTER TABLE public\.telegram_drop_load_proposals ENABLE ROW LEVEL SECURITY/);
    expect(SQL).not.toMatch(/CREATE POLICY/);
    expect(SQL).toMatch(/REVOKE ALL ON public\.telegram_drop_load_proposals FROM authenticated/);
    expect(SQL).toMatch(/GRANT ALL ON public\.telegram_drop_load_proposals TO service_role/);
    expect(SQL).not.toMatch(/GRANT [^;]* TO (anon|authenticated)/);
  });

  it("intake never creates a load; driver comes from the binding mapping", () => {
    const body = SQL.split("telegram_process_drop_load_update(")[1].split("telegram_process_drop_load_action(")[0];
    expect(body).not.toMatch(/telegram_dispatch_create_driver_load|INSERT INTO public\.loads/);
    expect(body).toMatch(/carrier_driver_relationship_id IS NULL/);
    expect(body).toMatch(/drop_load_unmapped/);
    expect(body).toMatch(/drop_load_duplicate/);
  });

  it("confirm re-checks loads_dispatch and uses the canonical wrapper idempotently", () => {
    const body = SQL.split("telegram_process_drop_load_action(")[1];
    expect(body).toMatch(/current_user_can_dispatch_load_action\([\s\S]*'loads_dispatch'\)/);
    expect(body).toMatch(/telegram_dispatch_create_driver_load\(/);
    expect(body).toMatch(/'tg-drop-load:v1:' \|\| _p\.id::text/);
    expect(body).toMatch(/drop_load_incomplete/);
    expect(body).toMatch(/drop_load_already_handled/);
  });

  it("receipt vocabulary keeps every prior code and adds drop_load_* codes", () => {
    for (const code of ["link_success", "bind_success", "dispatch_review_proposed",
      "quick_post_created", "drop_load_proposed", "drop_load_confirmed",
      "drop_load_unmapped", "drop_load_denied"]) {
      expect(SQL).toContain(`'${code}'`);
    }
  });

  it("both RPCs are security definer, lease-checked, service-role only", () => {
    for (const fn of ["telegram_process_drop_load_update", "telegram_process_drop_load_action"]) {
      expect(SQL).toMatch(new RegExp(`CREATE OR REPLACE FUNCTION public\\.${fn}\\(`));
      expect(SQL).toMatch(new RegExp(`GRANT EXECUTE ON FUNCTION public\\.${fn}\\([^)]*\\) TO service_role`));
      expect(SQL).toMatch(new RegExp(`REVOKE ALL ON FUNCTION public\\.${fn}\\([^)]*\\) FROM authenticated`));
    }
    expect(SQL.match(/SECURITY DEFINER/g)?.length).toBeGreaterThanOrEqual(2);
    expect(SQL.match(/telegram_poll_lease_invalid/g)?.length).toBeGreaterThanOrEqual(2);
  });
});
