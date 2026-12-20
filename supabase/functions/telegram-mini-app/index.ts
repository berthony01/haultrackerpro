import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { createTelegramMiniAppHandler, verifyTelegramMiniAppIdentity, type GoogleHandoffRecord, type MiniAppLink } from "../_shared/telegram-mini-app-auth.ts";

// Normal HaulTracker sign-in remains required. This endpoint never changes
// an account's role or reads/writes recruiter business data. The Google
// handoff actions mint exactly one single-use magic-link token hash, and
// only after Google sign-in completed in the real browser, the handoff was
// bound to that authenticated user, and the same verified Telegram identity
// confirmed the email inside the Mini App.
const url = Deno.env.get("SUPABASE_URL") ?? "";
const anon = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const asUser = (authorization: string) => createClient(url, anon, { ...options, global: { headers: { Authorization: authorization } } });
const asService = () => createClient(url, service, options);

const HANDOFF_TABLE = "telegram_google_handoffs";
const HANDOFF_COLUMNS = "id,telegram_user_id,user_id,email,view,purpose,intent,status,expires_at";
type HandoffRow = {
  id: string; telegram_user_id: number; user_id: string | null; email: string | null;
  view: string; purpose: string; intent: string; status: string; expires_at: string;
};
const toRecord = (row: HandoffRow): GoogleHandoffRecord => ({
  id: row.id,
  telegramUserId: Number(row.telegram_user_id),
  userId: row.user_id,
  email: row.email,
  view: row.view,
  purpose: row.purpose,
  intent: row.intent,
  status: row.status,
  expiresAt: Math.floor(new Date(row.expires_at).getTime() / 1000),
});
const hex = (bytes: Uint8Array) => [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");

Deno.serve(createTelegramMiniAppHandler({
  verifyIdentity: verifyTelegramMiniAppIdentity,
  async authenticate(authorization) {
    if (!url || !anon || !service) throw new Error("configuration_missing");
    const { data, error } = await asUser(authorization).auth.getUser();
    const user = data.user;
    return !error && user ? { id: user.id, email: user.email ?? null, emailConfirmed: !!user.email_confirmed_at, anonymous: user.is_anonymous === true } : null;
  },
  async readLinks(userId, telegramUserId) {
    const client = asService();
    const [account, telegram] = await Promise.all([
      client.from("telegram_user_links").select("user_id,telegram_user_id").eq("user_id", userId).eq("status", "active").maybeSingle(),
      client.from("telegram_user_links").select("user_id,telegram_user_id").eq("telegram_user_id", telegramUserId).eq("status", "active").maybeSingle(),
    ]);
    if (account.error || telegram.error) throw new Error("connection_unavailable");
    const link = (row: { user_id: string; telegram_user_id: number } | null): MiniAppLink | null =>
      row ? { userId: row.user_id, telegramUserId: Number(row.telegram_user_id) } : null;
    return { account: link(account.data), telegram: link(telegram.data) };
  },
  async issueToken(authorization) {
    const { data, error } = await asUser(authorization).rpc("issue_telegram_link_token");
    if (error || typeof data !== "string") throw new Error("connection_unavailable");
    return data;
  },
  async consumeToken(token, telegramUserId, userId) {
    const { data, error } = await asService().rpc("consume_telegram_link_token", { _raw_token: token, _telegram_user_id: telegramUserId });
    if (error) throw new Error("connection_unavailable");
    const row = Array.isArray(data) ? data[0] : data;
    return row?.user_id === userId && Number(row?.telegram_user_id) === telegramUserId && row?.status === "active";
  },
  googleHandoff: {
    newCode: () => hex(crypto.getRandomValues(new Uint8Array(32))),
    async hashCode(code) {
      return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code))));
    },
    async createHandoff(input) {
      const client = asService();
      // Abuse bound: at most 5 starts per Telegram identity per hour.
      const since = new Date(Date.now() - 3600_000).toISOString();
      const { count, error: countError } = await client
        .from(HANDOFF_TABLE)
        .select("id", { count: "exact", head: true })
        .eq("telegram_user_id", input.telegramUserId)
        .gte("created_at", since);
      if (countError) throw new Error("connection_unavailable");
      if ((count ?? 0) >= 5) return "rate_limited";
      // A newer start supersedes any unfinished handoff for this Telegram
      // identity, so only one code can ever be redeemed.
      const { error: supersedeError } = await client
        .from(HANDOFF_TABLE)
        .update({ status: "superseded" })
        .eq("telegram_user_id", input.telegramUserId)
        .in("status", ["pending", "approved"]);
      if (supersedeError) throw new Error("connection_unavailable");
      const { error } = await client.from(HANDOFF_TABLE).insert({
        code_hash: input.codeHash,
        telegram_user_id: input.telegramUserId,
        view: input.view,
        purpose: input.purpose,
        intent: input.intent,
        status: "pending",
        expires_at: new Date(input.expiresAt * 1000).toISOString(),
      });
      if (error) throw new Error("connection_unavailable");
      return "created";
    },
    async findHandoff(codeHash) {
      const { data, error } = await asService()
        .from(HANDOFF_TABLE)
        .select(HANDOFF_COLUMNS)
        .eq("code_hash", codeHash)
        .maybeSingle();
      if (error) throw new Error("connection_unavailable");
      return data ? toRecord(data as HandoffRow) : null;
    },
    async bindHandoff(id, userId, email) {
      const { data, error } = await asService()
        .from(HANDOFF_TABLE)
        .update({ status: "approved", user_id: userId, email, approved_at: new Date().toISOString() })
        .eq("id", id)
        .eq("status", "pending")
        .gt("expires_at", new Date().toISOString())
        .select("id");
      if (error) throw new Error("connection_unavailable");
      return Array.isArray(data) && data.length === 1;
    },
    async claimHandoff(id) {
      const { data, error } = await asService()
        .from(HANDOFF_TABLE)
        .update({ status: "redeeming" })
        .eq("id", id)
        .eq("status", "approved")
        .gt("expires_at", new Date().toISOString())
        .select("id");
      if (error) throw new Error("connection_unavailable");
      return Array.isArray(data) && data.length === 1;
    },
    async finishHandoff(id, ok) {
      const { error } = await asService()
        .from(HANDOFF_TABLE)
        .update(ok
          ? { status: "redeemed", redeemed_at: new Date().toISOString() }
          : { status: "approved" })
        .eq("id", id)
        .eq("status", "redeeming");
      if (error) throw new Error("connection_unavailable");
    },
    async mintSessionToken(email) {
      // Single-use magic-link token hash for the exact bound account. No
      // email is sent; the hash goes only to the verified Mini App that
      // confirmed this email, over the no-store response.
      const { data, error } = await asService().auth.admin.generateLink({ type: "magiclink", email });
      const tokenHash = data?.properties?.hashed_token;
      return !error && typeof tokenHash === "string" && tokenHash.length > 0 ? tokenHash : null;
    },
  },
}));
