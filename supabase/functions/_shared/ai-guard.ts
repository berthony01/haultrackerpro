// Batch 1 AI spend closure (Dec 18, 2026). Master switch + caps + bounds.
// Default is deterministic: zero gateway calls unless AI_MODE=ai AND the
// per-feature flag is explicitly "true". Pure helpers are unit-tested with
// mocks; no paid AI call is made by tests.
export type AiMode = "off" | "deterministic" | "ai";
export type AiFeature =
  | "lane_advice" | "weekly_report" | "tax_tips" | "parse_expense"
  | "parse_ratecon" | "parse_opportunity" | "analyze_contract"
  | "rewrite_clause" | "article_draft" | "assistant_chat";

export const FEATURE_FLAG: Record<AiFeature, string> = {
  lane_advice: "AI_INSIGHT_ENABLED", weekly_report: "AI_INSIGHT_ENABLED",
  tax_tips: "AI_INSIGHT_ENABLED", parse_expense: "AI_INSIGHT_ENABLED",
  parse_ratecon: "AI_INSIGHT_ENABLED", parse_opportunity: "AI_INSIGHT_ENABLED",
  analyze_contract: "AI_CONTRACT_ENABLED", rewrite_clause: "AI_REWRITE_ENABLED",
  article_draft: "AI_ARTICLE_ENABLED", assistant_chat: "ASSISTANT_CHAT_ENABLED",
};

/** Bert-approved daily caps (Dec 18). parse_opportunity is per recruiter
 *  workspace; analyze_contract per recruiter workspace; rest per user. */
export const DAILY_CAPS: Record<AiFeature, number> = {
  lane_advice: 4, weekly_report: 4, tax_tips: 4,
  parse_expense: 30, parse_ratecon: 30, parse_opportunity: 20,
  analyze_contract: 5, rewrite_clause: 10, article_draft: 5,
  assistant_chat: 20,
};

export const INPUT_CAPS: Record<AiFeature, number> = {
  lane_advice: 8000, weekly_report: 8000, tax_tips: 8000,
  parse_expense: 4000, parse_ratecon: 20000, parse_opportunity: 20000,
  analyze_contract: 120000, rewrite_clause: 5000, article_draft: 6000,
  assistant_chat: 2000,
};

export const MAX_TOKENS: Record<AiFeature, number> = {
  lane_advice: 400, weekly_report: 900, tax_tips: 600,
  parse_expense: 800, parse_ratecon: 1500, parse_opportunity: 1500,
  analyze_contract: 4000, rewrite_clause: 900, article_draft: 6000,
  assistant_chat: 768,
};

export const GATEWAY_TIMEOUT_MS = 30000;
export const GATEWAY_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";

type EnvGet = (name: string) => string | undefined;

export function resolveAiMode(get: EnvGet): AiMode {
  const raw = (get("AI_MODE") ?? "").trim().toLowerCase();
  if (raw === "ai") return "ai";
  if (raw === "off") return "off";
  return "deterministic"; // default, also for unset/garbage: fail closed on spend
}

/** True only when paid AI may be called for this feature. */
export function aiSpendAllowed(feature: AiFeature, get: EnvGet): boolean {
  if (resolveAiMode(get) !== "ai") return false;
  return (get(FEATURE_FLAG[feature]) ?? "").trim().toLowerCase() === "true";
}

export interface ReserveResult {
  allowed: boolean;
  reason?: string;
  usage_id?: string;
  alert_80?: boolean;
  day_used?: number;
  month_used?: number;
  month_ceiling?: number;
  duplicate?: boolean;
}

export interface GuardDbClient {
  rpc(fn: string, args: Record<string, unknown>): Promise<{ data: unknown; error: unknown }>;
}

/** Reserve-then-call: ledger row + daily cap + monthly budget circuit
 *  breaker are enforced atomically in ai_reserve_usage (service role).
 *  Fails closed: any RPC error means no gateway call. */
export async function reserveAiUsage(
  client: GuardDbClient,
  input: {
    userId: string; workspaceId?: string | null; feature: AiFeature;
    inputChars: number; model: string; idempotencyKey?: string | null;
  },
): Promise<ReserveResult> {
  const { data, error } = await client.rpc("ai_reserve_usage", {
    _user_id: input.userId,
    _workspace_id: input.workspaceId ?? null,
    _feature: input.feature,
    _daily_cap: DAILY_CAPS[input.feature],
    _input_chars: Math.max(0, Math.floor(input.inputChars)),
    _model: input.model,
    _idempotency_key: input.idempotencyKey ?? null,
  });
  if (error || !data || typeof data !== "object") {
    return { allowed: false, reason: "ledger_unavailable" };
  }
  const r = data as Record<string, unknown>;
  return {
    allowed: r.allowed === true,
    reason: typeof r.reason === "string" ? r.reason : undefined,
    usage_id: typeof r.usage_id === "string" ? r.usage_id : undefined,
    alert_80: r.alert_80 === true,
    day_used: typeof r.day_used === "number" ? r.day_used : undefined,
    month_used: typeof r.month_used === "number" ? r.month_used : undefined,
    month_ceiling: typeof r.month_ceiling === "number" ? r.month_ceiling : undefined,
    duplicate: r.duplicate === true,
  };
}

export async function finalizeAiUsage(
  client: GuardDbClient, usageId: string | undefined, status: "completed" | "failed",
): Promise<void> {
  if (!usageId) return;
  try {
    await client.rpc("ai_finalize_usage", { _usage_id: usageId, _status: status });
  } catch { /* ledger finalize is best-effort; reservation already counted */ }
}

/** Bounded gateway call: max_tokens, 30s abort, no retry, response cap. */
export async function callGatewayBounded(input: {
  apiKey: string; feature: AiFeature; model: string;
  systemPrompt: string; userPrompt: string;
  tools?: unknown[]; toolChoice?: unknown; responseFormat?: unknown;
  fetchFn?: typeof fetch;
}): Promise<{ content: string; toolCalls?: unknown[] }> {
  const body: Record<string, unknown> = {
    model: input.model,
    max_tokens: MAX_TOKENS[input.feature],
    messages: [
      { role: "system", content: input.systemPrompt },
      { role: "user", content: input.userPrompt },
    ],
  };
  if (input.tools) { body.tools = input.tools; body.tool_choice = input.toolChoice; }
  if (input.responseFormat) body.response_format = input.responseFormat;
  const fetchFn = input.fetchFn ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GATEWAY_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetchFn(GATEWAY_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${input.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally { clearTimeout(timer); }
  if (!res.ok) {
    await res.text().catch(() => "");
    if (res.status === 429) throw new Error("AI rate limit exceeded. Please try again in a moment.");
    if (res.status === 402) throw new Error("AI credits exhausted. Please contact support.");
    throw new Error(`AI gateway error: ${res.status}`);
  }
  const text = (await res.text()).slice(0, 512_000);
  const data = JSON.parse(text);
  const choice = data.choices?.[0];
  return { content: choice?.message?.content || "", toolCalls: choice?.message?.tool_calls };
}

export function deterministicPayload(extra: Record<string, unknown> = {}) {
  return { mode: "deterministic", ai_used: false, ...extra };
}
