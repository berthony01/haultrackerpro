/**
 * Telegram dispatch group-to-driver mapping (Bert approved Dec 17, 2026).
 * Pure helpers plus source and migration contract assertions. No network,
 * no database, no Telegram messages.
 */
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: vi.fn(async () => ({ data: null, error: null })) },
}));

import { parseDispatchGroups, parseDispatchPreselect } from "@/hooks/useTelegramDispatchGroups";
import { friendlyDispatchBindError } from "@/hooks/useTelegramDispatchBind";
import { miniAppGroupChatId, type TelegramMiniAppRuntime } from "@/lib/telegramMiniApp";

const read = (relativePath: string) => readFileSync(resolve(process.cwd(), relativePath), "utf8");

const runtime = (chat?: { id?: number; type?: string }): TelegramMiniAppRuntime =>
  ({ initData: "x", initDataUnsafe: chat ? { chat } : {} }) as TelegramMiniAppRuntime;

describe("group context detection", () => {
  it("returns the chat id only for group and supergroup context", () => {
    expect(miniAppGroupChatId(runtime({ id: -100123, type: "supergroup" }))).toBe(-100123);
    expect(miniAppGroupChatId(runtime({ id: -456, type: "group" }))).toBe(-456);
  });

  it("treats private bot entry as unknown context, never a guess", () => {
    expect(miniAppGroupChatId(runtime({ id: 789, type: "private" }))).toBeNull();
    expect(miniAppGroupChatId(runtime())).toBeNull();
    expect(miniAppGroupChatId(null)).toBeNull();
    expect(miniAppGroupChatId(undefined)).toBeNull();
    expect(miniAppGroupChatId(runtime({ id: 0, type: "group" }))).toBeNull();
  });
});

describe("dispatch groups parsing", () => {
  it("parses groups and drivers, keeping unmapped groups visible", () => {
    const parsed = parseDispatchGroups({
      groups: [
        { binding_id: "b1", telegram_chat_id: "-1001", chat_type: "supergroup", bound_at: "2026-12-17T00:00:00Z", relationship_id: "r1", driver_name: "Driver One", driver_connected: true },
        { binding_id: "b2", telegram_chat_id: "-1002", chat_type: "group", bound_at: "2026-12-16T00:00:00Z", relationship_id: null, driver_name: null, driver_connected: false },
      ],
      drivers: [
        { relationship_id: "r1", driver_name: "Driver One", has_group: true },
        { relationship_id: "r2", driver_name: "Driver Two", has_group: false },
      ],
    });
    expect(parsed?.groups).toHaveLength(2);
    expect(parsed?.groups[1].relationship_id).toBeNull();
    expect(parsed?.drivers[0].has_group).toBe(true);
  });

  it("rejects malformed payloads instead of guessing", () => {
    expect(parseDispatchGroups(null)).toBeNull();
    expect(parseDispatchGroups({ groups: [] })).toBeNull();
    expect(parseDispatchGroups({ groups: [{ telegram_chat_id: "-1" }], drivers: [] })).toBeNull();
    expect(parseDispatchGroups({ groups: [], drivers: [{ driver_name: "x" }] })).toBeNull();
  });
});

describe("preselect parsing", () => {
  it("accepts group and single-mapped sources only", () => {
    expect(parseDispatchPreselect({ relationship_id: "r1", driver_name: "A", source: "group" })?.source).toBe("group");
    expect(parseDispatchPreselect({ relationship_id: "r1", driver_name: "A", source: "single_mapped" })?.source).toBe("single_mapped");
    expect(parseDispatchPreselect({ relationship_id: "r1", source: "guess" })).toEqual({
      relationship_id: null, driver_name: null, source: null,
    });
    expect(parseDispatchPreselect({ relationship_id: null, driver_name: null, source: null })).toEqual({
      relationship_id: null, driver_name: null, source: null,
    });
    expect(parseDispatchPreselect("nope")).toBeNull();
  });
});

describe("bind errors", () => {
  it("explains the new mapping rejections in plain words", () => {
    expect(friendlyDispatchBindError({ message: "telegram_driver_group_already_connected" }, "fallback"))
      .toContain("already has a Telegram group connected");
    expect(friendlyDispatchBindError({ message: "telegram_dispatch_driver_not_connected" }, "fallback"))
      .toContain("not connected to this workspace");
  });
});

describe("source contract", () => {
  const section = read("src/components/opportunities/recruiter/DispatchTelegramGroupSection.tsx");
  const hook = read("src/hooks/useTelegramDispatchBind.ts");
  const groupsHook = read("src/hooks/useTelegramDispatchGroups.ts");
  const workspace = read("src/components/telegram/DispatchWorkspace.tsx");
  const form = read("src/components/telegram/dispatch/DispatchLoadForm.tsx");

  it("picker issues the driver-carrying token and lists connected groups with unbind", () => {
    expect(section).toContain("Connect group for driver");
    expect(section).toContain("Connected groups");
    expect(section).toContain("group connected");
    expect(section).toContain("groups.unbind");
    expect(hook).toContain("_carrier_driver_relationship_id");
    expect(groupsHook).toContain("list_telegram_dispatch_groups");
    expect(groupsHook).toContain("revoke_telegram_dispatch_group");
  });

  it("dispatch form preselects honestly and keeps manual override", () => {
    expect(workspace).toContain("fetchDispatchPreselect");
    expect(workspace).toContain("miniAppGroupChatId");
    expect(workspace).toContain("Preselected from this Telegram group. You can change the driver.");
    expect(form).toContain("initialRelationshipId");
    expect(form).toContain("manual override preserved");
  });
});

describe("migration contract", () => {
  const files = readdirSync(resolve(process.cwd(), "supabase/migrations"))
    .filter(name => name.includes("telegram_group_driver_mapping"));
  it("ships exactly one additive idempotent migration", () => {
    expect(files).toHaveLength(1);
    const sql = read(`supabase/migrations/${files[0]}`);
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS carrier_driver_relationship_id");
    expect(sql).toContain("telegram_chat_bindings_active_relationship_unique");
    expect(sql).toContain("WHERE status = 'active' AND carrier_driver_relationship_id IS NOT NULL");
    expect(sql).toContain("issue_telegram_dispatch_bind_token(\n  _recruiter_id uuid,\n  _carrier_driver_relationship_id uuid\n)");
    expect(sql).toContain("list_telegram_dispatch_groups");
    expect(sql).toContain("revoke_telegram_dispatch_group");
    expect(sql).toContain("telegram_dispatch_preselect");
    expect(sql).toContain("current_user_has_recruiter_permission(_recruiter_id, 'loads_dispatch')");
    expect(sql).not.toMatch(/DROP TABLE|DROP COLUMN|DELETE FROM/i);
  });
});
