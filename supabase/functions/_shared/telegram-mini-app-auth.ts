// Verify Telegram's public-key signature without obtaining the bot token.
// https://core.telegram.org/bots/webapps#validating-data-for-third-party-use
export const TELEGRAM_MINI_APP_BOT_ID = "8810994124";
export const TELEGRAM_MINI_APP_PUBLIC_KEY = "e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d";
export const TELEGRAM_MINI_APP_MAX_AGE_SECONDS = 86400;

export type VerifiedMiniAppIdentity = { telegramUserId: number; authDate: number };

export async function verifyTelegramMiniAppIdentity(
  raw: unknown,
  options: { botId?: string; nowSeconds?: number; publicKey?: string } = {},
): Promise<VerifiedMiniAppIdentity | null> {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > 8192) return null;
  const botId = options.botId ?? TELEGRAM_MINI_APP_BOT_ID;
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!/^[1-9][0-9]{0,15}$/.test(botId) || !Number.isSafeInteger(now)) return null;
  const params = new URLSearchParams(raw);
  const fields = new Map<string, string>();
  for (const [key, value] of params) {
    if (!/^[a-z_]+$/.test(key) || fields.has(key)) return null;
    fields.set(key, value);
  }
  const signature = fields.get("signature") ?? "";
  const date = fields.get("auth_date") ?? "";
  if (!/^[A-Za-z0-9_-]{86}(?:==)?$/.test(signature) || !/^[0-9]{1,12}$/.test(date)) return null;
  const authDate = Number(date);
  if (!Number.isSafeInteger(authDate) || authDate <= 0 || authDate > now + 30 || now - authDate > TELEGRAM_MINI_APP_MAX_AGE_SECONDS) return null;
  try {
    const user = JSON.parse(fields.get("user") ?? "null");
    if (!user || typeof user !== "object" || Array.isArray(user) ||
        !Number.isSafeInteger(user.id) || user.id <= 0 || user.is_bot === true) return null;
    const keyHex = options.publicKey ?? TELEGRAM_MINI_APP_PUBLIC_KEY;
    if (!/^[0-9a-f]{64}$/.test(keyHex)) return null;
    const keyBytes = Uint8Array.from(keyHex.match(/../g)!, hex => parseInt(hex, 16));
    const key = await crypto.subtle.importKey("raw", keyBytes, { name: "Ed25519" }, false, ["verify"]);
    const normalized = signature.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
    const bytes = Uint8Array.from(atob(normalized + "=="), char => char.charCodeAt(0));
    const check = `${botId}:WebAppData\n` + [...fields.keys()]
      .filter(key => key !== "hash" && key !== "signature").sort()
      .map(key => `${key}=${fields.get(key)}`).join("\n");
    const valid = await crypto.subtle.verify("Ed25519", key, bytes, new TextEncoder().encode(check));
    return valid ? { telegramUserId: user.id, authDate } : null;
  } catch {
    return null;
  }
}

export type MiniAppAccount = { id: string; emailConfirmed: boolean; anonymous: boolean; email?: string | null };

/** Google sign-in handoff (Dec 20, 2026). Google blocks OAuth inside the
 * Telegram embedded webview, and a browser session cannot be seen by the
 * Mini App webview. The handoff is server-issued, single-use, short-lived,
 * bound to the verified Telegram identity at start and to the authenticated
 * HaulTracker user at browser completion. Only the code hash is stored. */
export const GOOGLE_HANDOFF_TTL_SECONDS = 600;
export const GOOGLE_HANDOFF_VIEWS = ['home','post','opportunities','applications','conversations','dispatch','account','today','loads','money','more','inbox','jobs','assistant'] as const;
export type GoogleHandoffRecord = {
  id: string; telegramUserId: number; userId: string | null; email: string | null;
  view: string; purpose: string; intent: string; status: string; expiresAt: number;
};
export interface GoogleHandoffPorts {
  createHandoff: (input: { telegramUserId: number; view: string; purpose: string; intent: string; codeHash: string; expiresAt: number }) => Promise<'created' | 'rate_limited'>;
  findHandoff: (codeHash: string) => Promise<GoogleHandoffRecord | null>;
  bindHandoff: (id: string, userId: string, email: string) => Promise<boolean>;
  claimHandoff: (id: string) => Promise<boolean>;
  finishHandoff: (id: string, ok: boolean) => Promise<void>;
  mintSessionToken: (email: string) => Promise<string | null>;
  hashCode: (code: string) => Promise<string>;
  newCode: () => string;
}
export type MiniAppLink = { userId: string; telegramUserId: number };
export interface MiniAppAuthPorts {
  verifyIdentity: (raw: unknown) => Promise<VerifiedMiniAppIdentity | null>;
  authenticate: (authorization: string) => Promise<MiniAppAccount | null>;
  readLinks: (userId: string, telegramUserId: number) => Promise<{ account: MiniAppLink | null; telegram: MiniAppLink | null }>;
  issueToken: (authorization: string) => Promise<string>;
  consumeToken: (token: string, telegramUserId: number, userId: string) => Promise<boolean>;
  googleHandoff?: GoogleHandoffPorts;
  nowSeconds?: () => number;
}

const APP_ORIGINS = new Set([
  "https://haultrackerpro.com", "https://www.haultrackerpro.com",
  "https://haultrackerpro.pages.dev",
  "https://haultrackerpro.lovable.app",
  "https://id-preview--6d28fa14-57dc-418b-9196-19e144f0e8df.lovable.app",
]);

async function boundedJson(request: Request): Promise<Record<string, unknown>> {
  const length = request.headers.get("content-length");
  if (length && (!/^[0-9]+$/.test(length) || Number(length) > 16384)) throw new Error("body_limit");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("body_invalid");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const part = await reader.read();
    if (part.done) break;
    size += part.value.length;
    if (size > 16384) { await reader.cancel(); throw new Error("body_limit"); }
    chunks.push(part.value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.length; }
  const value = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(all));
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("body_invalid");
  return value;
}

function linkState(links: Awaited<ReturnType<MiniAppAuthPorts["readLinks"]>>, userId: string, telegramUserId: number) {
  if (!links.account && !links.telegram) return "not_linked";
  return links.account?.userId === userId && links.telegram?.userId === userId &&
    links.account.telegramUserId === telegramUserId && links.telegram.telegramUserId === telegramUserId
    ? "linked" : "conflict";
}

export function createTelegramMiniAppHandler(ports: MiniAppAuthPorts) {
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get("origin") ?? "";
    const allowed = APP_ORIGINS.has(origin);
    const headers: Record<string, string> = {
      "Content-Type": "application/json", "Cache-Control": "no-store", "Pragma": "no-cache", "Vary": "Origin",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
    };
    if (allowed) headers["Access-Control-Allow-Origin"] = origin;
    const reply = (value: Record<string, unknown>, status = 200) => new Response(JSON.stringify(value), { status, headers });
    if (!allowed) return reply({ code: "origin_denied" }, 403);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return reply({ code: "method_not_allowed" }, 405);
    const authorization = request.headers.get("authorization") ?? "";
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") return reply({ code: "invalid_request" }, 415);
    let body: Record<string, unknown>;
    try { body = await boundedJson(request); } catch { return reply({ code: "invalid_request" }, 400); }
    const action = body.action;
    const allowedKeys: Record<string, string[]> = {
      status: ["action", "initData"],
      connect: ["action", "initData"],
      google_start: ["action", "initData", "view", "purpose", "intent"],
      google_complete: ["action", "code"],
      google_poll: ["action", "initData", "code"],
      google_redeem: ["action", "initData", "code"],
    };
    if (typeof action !== "string" || !(action in allowedKeys) ||
        Object.keys(body).some(key => !allowedKeys[action].includes(key))) {
      return reply({ code: "invalid_request" }, 400);
    }
    const now = ports.nowSeconds?.() ?? Math.floor(Date.now() / 1000);
    try {
      if (action.startsWith("google_")) {
        const handoff = ports.googleHandoff;
        if (!handoff) return reply({ code: "mini_app_unavailable" }, 503);

        if (action === "google_start") {
          const identity = await ports.verifyIdentity(body.initData);
          if (!identity) return reply({ code: "telegram_session_expired" }, 401);
          // Starting a sign-in handoff is a fresh, explicit action, same
          // 300-second freshness rule as connecting identities.
          if (now - identity.authDate > 300) return reply({ code: "telegram_session_expired" }, 401);
          const view = typeof body.view === "string" && (GOOGLE_HANDOFF_VIEWS as readonly string[]).includes(body.view) ? body.view : "home";
          const purpose = body.purpose === "sign-up" ? "sign-up" : "sign-in";
          const intent = body.intent === "recruiter" ? "recruiter" : "driver";
          const code = handoff.newCode();
          if (!/^[0-9a-f]{64}$/.test(code)) throw new Error("unavailable");
          const created = await handoff.createHandoff({
            telegramUserId: identity.telegramUserId, view, purpose, intent,
            codeHash: await handoff.hashCode(code),
            expiresAt: now + GOOGLE_HANDOFF_TTL_SECONDS,
          });
          if (created === "rate_limited") return reply({ code: "handoff_rate_limited" }, 429);
          return reply({ status: "pending", code, expiresInSeconds: GOOGLE_HANDOFF_TTL_SECONDS });
        }

        const code = typeof body.code === "string" && /^[0-9a-f]{64}$/.test(body.code) ? body.code : null;
        if (!code) return reply({ code: "handoff_not_found" }, 404);
        const record = await handoff.findHandoff(await handoff.hashCode(code));
        if (!record || record.status === "superseded" || record.status === "redeemed") {
          return reply({ code: "handoff_not_found" }, 404);
        }
        if (record.expiresAt <= now || record.status === "expired") {
          return reply({ code: "handoff_expired" }, 410);
        }

        if (action === "google_complete") {
          // Real-browser completion: the bearer token is the exact account
          // that finished Google sign-in. No client-supplied IDs are read.
          if (!/^Bearer [^\s]+$/i.test(authorization)) return reply({ code: "sign_in_required" }, 401);
          const user = await ports.authenticate(authorization);
          if (!user || user.anonymous || !user.emailConfirmed || !/^[0-9a-f-]{36}$/i.test(user.id) || !user.email) {
            return reply({ code: "sign_in_required" }, 401);
          }
          if (record.status === "approved" || record.status === "redeeming") {
            if (record.userId === user.id) return reply({ status: "approved", email: record.email, view: record.view });
            return reply({ code: "handoff_conflict" }, 409);
          }
          if (record.status !== "pending") return reply({ code: "handoff_not_found" }, 404);
          const links = linkState(await ports.readLinks(user.id, record.telegramUserId), user.id, record.telegramUserId);
          if (links === "conflict") return reply({ code: "telegram_connection_conflict" }, 409);
          if (!await handoff.bindHandoff(record.id, user.id, user.email)) {
            return reply({ code: "handoff_conflict" }, 409);
          }
          return reply({ status: "approved", email: user.email, view: record.view });
        }

        // google_poll / google_redeem: only the same verified Telegram
        // identity that started the handoff may see or redeem it. A wrong
        // Telegram identity gets the same answer as an unknown code.
        const identity = await ports.verifyIdentity(body.initData);
        if (!identity) return reply({ code: "telegram_session_expired" }, 401);
        if (identity.telegramUserId !== record.telegramUserId) {
          return reply({ code: "handoff_not_found" }, 404);
        }
        if (action === "google_poll") {
          if (record.status === "pending") return reply({ status: "pending" });
          if (record.status === "approved" || record.status === "redeeming") {
            return reply({ status: "approved", email: record.email, view: record.view, purpose: record.purpose, intent: record.intent });
          }
          return reply({ code: "handoff_not_found" }, 404);
        }
        // google_redeem: explicit confirm in the Mini App after the email
        // was shown. Single-use claim happens before minting so a replay
        // can never mint a second session token.
        if (record.status !== "approved" || !record.userId || !record.email) {
          return reply({ code: "handoff_not_ready" }, 409);
        }
        const links = linkState(await ports.readLinks(record.userId, record.telegramUserId), record.userId, record.telegramUserId);
        if (links === "conflict") return reply({ code: "telegram_connection_conflict" }, 409);
        if (!await handoff.claimHandoff(record.id)) return reply({ code: "handoff_not_ready" }, 409);
        let tokenHash: string | null = null;
        try { tokenHash = await handoff.mintSessionToken(record.email); } catch { tokenHash = null; }
        await handoff.finishHandoff(record.id, !!tokenHash);
        if (!tokenHash) return reply({ code: "mini_app_unavailable" }, 503);
        return reply({ status: "redeemed", tokenHash, email: record.email, view: record.view, purpose: record.purpose, intent: record.intent });
      }

      if (!/^Bearer [^\s]+$/i.test(authorization)) return reply({ code: "sign_in_required" }, 401);
      const identity = await ports.verifyIdentity(body.initData);
      if (!identity) return reply({ code: "telegram_session_expired" }, 401);
      const user = await ports.authenticate(authorization);
      if (!user || user.anonymous || !user.emailConfirmed || !/^[0-9a-f-]{36}$/i.test(user.id)) return reply({ code: "sign_in_required" }, 401);
      const current = linkState(await ports.readLinks(user.id, identity.telegramUserId), user.id, identity.telegramUserId);
      if (current === "conflict") return reply({ code: "telegram_connection_conflict" }, 409);
      if (action === "status" || current === "linked") return reply({ status: current });
      // Connecting identities is a fresh, explicit action. Existing linked
      // sessions can work all day without discarding an unfinished form.
      if (now - identity.authDate > 300) return reply({ code: "telegram_session_expired" }, 401);
      const token = await ports.issueToken(authorization);
      if (!/^[0-9a-f]{64}$/.test(token)) throw new Error("unavailable");
      if (!await ports.consumeToken(token, identity.telegramUserId, user.id)) throw new Error("unavailable");
      const connected = linkState(await ports.readLinks(user.id, identity.telegramUserId), user.id, identity.telegramUserId);
      if (connected !== "linked") return reply({ code: "telegram_connection_conflict" }, 409);
      return reply({ status: "linked" });
    } catch {
      return reply({ code: "mini_app_unavailable" }, 503);
    }
  };
}
