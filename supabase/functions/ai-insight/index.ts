import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import {
  classifyAiInsightRequest,
  hasDelegationControlField,
  isTrustedServiceCaller,
  resolveDelegatedRecruiterCapability,
  type DelegationDbClient,
} from "./delegation.ts";
import {
  aiSpendAllowed, resolveAiMode, reserveAiUsage, finalizeAiUsage,
  callGatewayBounded, INPUT_CAPS, deterministicPayload, type AiFeature,
} from "../_shared/ai-guard.ts";
import {
  laneAdviceText, weeklyReportText, taxTipsText,
  parseExpensesDeterministic, parseRateconDeterministic,
  parseOpportunityDeterministic,
} from "../_shared/deterministic.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const log = (step: string, details?: unknown) =>
  console.log(`[AI-INSIGHT] ${step}${details ? ` — ${JSON.stringify(details)}` : ""}`);

// ── Model selection per insight type ──────────────────────────────────
const MODEL_MAP: Record<string, string> = {
  lane_advice: "google/gemini-3-flash-preview",
  weekly_report: "google/gemini-3-flash-preview",
  tax_tips: "google/gemini-3-flash-preview",
  parse_expense: "google/gemini-3-flash-preview",
  parse_ratecon: "google/gemini-3-flash-preview",
  parse_opportunity: "google/gemini-3-flash-preview",
};

// ── System prompts ───────────────────────────────────────────────────
const SYSTEM_PROMPTS: Record<string, string> = {
  lane_advice: `You are a trucking business advisor for owner-operators. Given aggregated lane stats (best/worst lanes, RPM, deadhead %), provide 2-3 sentences of specific, actionable advice. Be direct and practical — these are working truck drivers. Reference actual numbers from the data. Do not use markdown headers.`,

  weekly_report: `You are a trucking business analyst writing a weekly performance report for an owner-operator. Given the week's stats (loads, miles, revenue, expenses, deadhead, RPM, fuel costs), write a 3-4 paragraph narrative summary. Highlight the best and worst loads, flag any anomalies (high deadhead >25%, RPM drops, fuel spikes), and mention the estimated quarterly tax set-aside if applicable. Write in a professional but friendly tone. Use dollar amounts and percentages. Do not use markdown headers.`,

  tax_tips: `You are a trucking tax advisor. Given an owner-operator's quarterly expense summary (categories, per diem days, deduction totals), provide 2-3 specific tax optimization suggestions. Mention per-diem logging for days away from home (do not state a dollar rate), potential missed deductions, and any red flags. Be specific with dollar estimates where possible. This is not official tax advice — always note that. Do not use markdown headers.`,

  parse_expense: `You are an expense data extractor for a trucking app. Given natural language text (possibly from voice input), extract one or more expenses. Return structured data using the provided tool.`,

  parse_ratecon: `You are a rate confirmation parser for a trucking app. Extract structured load data from raw OCR text. Rules: (1) loaded_miles = line-haul/trip miles only. (2) deadhead_miles = empty/DH/bobtail miles only — never guess; omit if not explicitly present. (3) total_miles = dispatcher-provided total/all miles when explicitly labeled — keep separate from loaded. (4) Never treat total miles as deadhead. (5) Extract deadhead_rate_per_mile and flat_rate only if explicitly stated. (6) Suggest pay_model_suggestion based on detected fields: 'flat_rate' if flat amount present, 'loaded_plus_deadhead' if separate DH rate present, 'total_miles' if rate + total miles but no loaded miles, otherwise 'loaded_miles_only'. (7) If loaded+deadhead disagree with total by more than 2 miles, set mileage_warning. (8) DATES: only return load_date / dropoff_date / per-stop stop_date when the rate confirmation explicitly shows a full, unambiguous date. If only a partial date (e.g. "5/17" with no year) appears, assume the CURRENT calendar year — never default to a prior year. Never return a date older than 60 days before today or more than 30 days in the future. If the date is ambiguous or the year is uncertain, omit the field entirely (null) rather than guessing. (9) STOPS: use stop_type values Pickup, Stop, or Drop (final delivery). Do not invent stop dates. Use the provided tool.`,

  parse_opportunity: `You are a trucking job-posting parser. Given raw text pasted by a recruiter (job ad, recruiter pitch, internal posting, rate sheet), extract structured opportunity fields using the provided tool. Rules:
(1) CPM = dollars per mile as a decimal (e.g. "65 cents per mile" → 0.65, "$0.58/mi" → 0.58). Never return cents as whole numbers like 65. Emit cpm ONLY when the source states a single, unambiguous dollars-per-mile rate. If the source has different rates for Solo vs Team, a range (e.g. "$0.70-$0.75"), or multiple conditional rates, OMIT cpm entirely — never pick one endpoint of a range. Preserve the exact pay wording in the description field instead.
(2) percentage_pay = percentage as a number 0-100 (e.g. "72% of gross" → 72).
(3) flat_weekly_pay = weekly salary in dollars.
(4) estimated_weekly_miles, estimated_loaded_miles, estimated_deadhead_miles = whole miles only.
(5) pay_model: pick exactly one of cpm | percentage | flat_weekly | salary | mixed | other based on what dominates the posting.
(6) driver_type: company | owner_operator | lease_purchase | 1099 | team — pick the closest match, otherwise omit. Use "team" when the source explicitly mentions team driving. When the source mentions both solo and team, use "team" only if the posting is primarily team-oriented; otherwise omit.
(7) route_type: one of Local | Regional | OTR | Dedicated | Semi-Dedicated.
(8) trailer_type: one of Dry Van | Reefer | Flatbed | Tanker | Car Hauler | Intermodal | Other.
(9) deadhead_paid, escrow_required, forced_dispatch, pets_allowed, riders_allowed: true/false only when clearly stated; omit otherwise (do not guess).
(10) hiring_state: 2-letter US state code (e.g. TX). hiring_states: array of 2-letter codes for multi-state postings. Include ONLY state codes that appear explicitly in the source text. For "Philadelphia, PA | Sacramento, CA", include PA and CA only. Never infer a state from a city name, phone area code, recruiter location, company name, or model knowledge. Never add a state that does not appear in the source.
(11) typical_lanes: short multi-line text of lane pairs like "Dallas, TX → Houston, TX" if mentioned.
(12) requirements: experience, CDL class, endorsements, MVR rules, drug test, age requirements, etc.
(13) description: a clean 1-3 sentence summary of the opportunity. When the pay is complex (multiple rates, ranges, conditional pay) and scalar cpm was omitted, include the exact pay wording from the source here so it survives into review. Include benefits when stated.
(14) Never invent numbers. Omit any field not clearly supported by the text.
(15) Strip recruiter contact info (phone numbers, emails) from all extracted text fields.
(16) STRUCTURED QUALIFICATION CRITERIA — explicit statements only, never inference. These are additive: keep extracting experience, CDL, endorsement, MVR, DUI, SAP, road test, drug test and age rules into the free-text \`requirements\` field exactly as before. Never strip them from \`requirements\` just because a structured field was also emitted.
(17) min_years_experience: emit a number ONLY when the posting explicitly states a minimum or required amount of driving experience (e.g. "2 years experience required", "minimum 18 months" → 1.5). Decimal years are allowed when clearly stated. Do NOT emit for "preferred", "ideal", "a plus", or recruiter wish-list wording. Omit when no explicit minimum is stated. NEVER emit 0 to represent "not provided" — omit the field entirely. The only valid 0 is when the source literally says "0 years" or "no experience required".
(18) required_cdl_class: emit A, B, or C ONLY when the posting explicitly states that CDL class as required. Do NOT infer a class from route type, trailer type, vehicle, job title, or generic "CDL required" wording. Omit when not explicitly stated.
(19) required_endorsements: emit only endorsement codes the posting explicitly requires, from H (Hazmat), N (Tanker), P (Passenger), T (Doubles/Triples), X (combined Hazmat + Tanker). Never emit S. Emit X only when the posting explicitly requires the combined X / Hazmat+Tanker endorsement — do NOT convert a separately stated H and N into X. Do NOT infer N from a tanker trailer, nor H from hazmat freight, unless the posting states the endorsement itself is required. Omit the field entirely when no endorsement is explicitly required.
(20) Never invent qualification criteria. When in doubt, omit the structured field and leave the wording in \`requirements\`.
(21) title: derive from the headline or job title in the source. A headline like "HIRING CDL-A drivers ASAP" may be cleaned to "CDL-A Drivers" or an equivalently faithful title. Never invent a title from a contact name or company guess. Omit when no headline or title is present.
(22) company_name: omit when the source does not name a company. Never derive from a contact name or recruiter name.`,
};

// ── Tool definitions for structured extraction ───────────────────────
const PARSE_EXPENSE_TOOL = {
  type: "function" as const,
  function: {
    name: "extract_expenses",
    description: "Extract one or more expenses from natural language text",
    parameters: {
      type: "object",
      properties: {
        expenses: {
          type: "array",
          items: {
            type: "object",
            properties: {
              amount: { type: "number", description: "Dollar amount" },
              category: {
                type: "string",
                enum: [
                  "Fuel", "Maintenance", "Repairs", "Tires", "Insurance",
                  "Tolls", "Parking", "Permits", "Licensing", "Truck Payment",
                  "Lease Payment", "Phone", "ELD/Software", "Scale/Weigh",
                  "Lumper", "Meals", "Lodging", "Supplies", "Other",
                ],
              },
              notes: { type: "string", description: "Brief description" },
              date: { type: "string", description: "ISO date if mentioned, otherwise null" },
            },
            required: ["amount", "category", "notes"],
          },
        },
      },
      required: ["expenses"],
    },
  },
};

const PARSE_RATECON_TOOL = {
  type: "function" as const,
  function: {
    name: "extract_load",
    description: "Extract structured load data from rate confirmation OCR text",
    parameters: {
      type: "object",
      properties: {
        pickup_location: { type: "string" },
        dropoff_location: { type: "string" },
        load_date: { type: "string", description: "ISO date" },
        dropoff_date: { type: "string", description: "ISO date or null" },
        loaded_miles: { type: "number", description: "Line-haul / trip miles only. Do not include deadhead." },
        deadhead_miles: { type: "number", description: "Empty / deadhead / bobtail miles only. Omit if not explicitly present — never guess." },
        total_miles: { type: "number", description: "Dispatcher-provided total/all miles. Omit if not explicitly labeled." },
        rate_per_mile: { type: "number", description: "Loaded rate per mile." },
        deadhead_rate_per_mile: { type: "number", description: "Separate deadhead rate per mile, only if explicitly stated." },
        flat_rate: { type: "number", description: "Flat-rate dollar amount for the load, only if explicitly stated." },
        estimated_pay: { type: "number" },
        detention_fee: { type: "number" },
        other_fees: { type: "number" },
        notes: { type: "string" },
        pay_model_suggestion: {
          type: "string",
          enum: ["loaded_miles_only", "total_miles", "loaded_plus_deadhead", "flat_rate", "manual"],
        },
        mileage_warning: { type: "string", description: "Set if loaded+deadhead disagrees with total by >2 miles or other ambiguity." },
        stops: {
          type: "array",
          items: {
            type: "object",
            properties: {
              location: { type: "string" },
              stop_type: { type: "string", enum: ["Pickup", "Stop", "Drop", "Dropoff"], description: "Use Pickup, Stop, or Drop. Dropoff is accepted but will be normalized to Drop." },
              stop_order: { type: "number" },
              stop_date: { type: "string", description: "ISO date for this stop, only when the rate confirmation clearly shows a full unambiguous date for THIS stop. Omit otherwise. Same year/sanity rules as load_date apply." },
            },
            required: ["location", "stop_type", "stop_order"],
          },
        },
      },
      required: ["pickup_location", "dropoff_location"],
    },
  },
};

const PARSE_OPPORTUNITY_TOOL = {
  type: "function" as const,
  function: {
    name: "extract_opportunity",
    description: "Extract structured trucking opportunity fields from a pasted job posting",
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        company_name: { type: "string" },
        hiring_city: { type: "string" },
        hiring_state: { type: "string", description: "2-letter US state code" },
        hiring_states: { type: "array", items: { type: "string" }, description: "Array of 2-letter state codes" },
        driver_type: { type: "string", enum: ["company", "owner_operator", "lease_purchase", "1099", "team"] },
        route_type: { type: "string", enum: ["Local", "Regional", "OTR", "Dedicated", "Semi-Dedicated"] },
        trailer_type: { type: "string", enum: ["Dry Van", "Reefer", "Flatbed", "Tanker", "Car Hauler", "Intermodal", "Other"] },
        description: { type: "string", description: "Short 1-3 sentence summary" },
        pay_model: { type: "string", enum: ["cpm", "percentage", "flat_weekly", "salary", "mixed", "other"] },
        cpm: { type: "number", description: "Dollars per mile as decimal (0.65 not 65)" },
        percentage_pay: { type: "number", description: "0-100" },
        flat_weekly_pay: { type: "number" },
        estimated_weekly_gross: { type: "number" },
        estimated_weekly_miles: { type: "number" },
        estimated_loaded_miles: { type: "number" },
        estimated_deadhead_miles: { type: "number" },
        deadhead_paid: { type: "boolean" },
        detention_pay: { type: "string", description: "Free-text like '$25/hr after 2 hrs'" },
        layover_pay: { type: "string" },
        sign_on_bonus: { type: "number" },
        fuel_paid_by: { type: "string", enum: ["Company", "Driver", "Split", "Not Disclosed"] },
        insurance_deductions: { type: "number" },
        escrow_required: { type: "boolean" },
        escrow_amount: { type: "number" },
        lease_payment: { type: "number" },
        maintenance_deductions: { type: "number" },
        other_deductions: { type: "number" },
        home_time: { type: "string", description: "Free-text like 'home weekly' or '2 weeks out, 4 days home'" },
        forced_dispatch: { type: "boolean" },
        pets_allowed: { type: "boolean" },
        riders_allowed: { type: "boolean" },
        equipment_year: { type: "string" },
        typical_lanes: { type: "string", description: "Multi-line lane pairs" },
        requirements: { type: "string", description: "Experience, CDL, endorsements, MVR, etc." },
        min_years_experience: {
          type: "number",
          description: "Explicitly required minimum years of driving experience as a positive number. Omit entirely when not stated — NEVER emit 0 to represent 'not provided'.",
        },
        required_cdl_class: {
          type: "string",
          enum: ["A", "B", "C"],
          description: "Explicitly required CDL class only. Never inferred from route, trailer, vehicle, or job title.",
        },
        required_endorsements: {
          type: "array",
          items: { type: "string", enum: ["H", "N", "P", "T", "X"] },
          description: "Explicitly required endorsement codes only. Never S. X only when the combined Hazmat+Tanker endorsement is explicitly required.",
        },
      },
    },
  },
};

// ── Simple hash for cache key ────────────────────────────────────────
function simpleHash(str: string): string {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

// ── Main handler ─────────────────────────────────────────────────────
serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const apiKey = Deno.env.get("LOVABLE_API_KEY") ?? "";
    const envGet = (n: string) => Deno.env.get(n) ?? undefined;

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
      { auth: { persistSession: false } },
    );

    // Authenticate user
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const token = authHeader.replace("Bearer ", "");

    // RB-3A-0B. Trusted server delegation. Selected ONLY when the bearer token
    // IS this project's own service-role credential — never from a
    // caller-supplied role string, and never logged.
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const trustedServiceCaller = isTrustedServiceCaller(token, serviceRoleKey);

    let body: Record<string, unknown>;
    let userId: string;
    let delegatedActorUserId: string | null = null;

    if (trustedServiceCaller) {
      body = (await req.json()) as Record<string, unknown>;
      const decision = classifyAiInsightRequest({ token, serviceRoleKey, body });
      if (decision.mode !== "delegated") {
        const denied = decision as { status?: number; code?: string; error?: string };
        log("Delegation denied", { code: denied.code ?? "delegation_required" });
        return new Response(JSON.stringify({ error: denied.error ?? "Forbidden" }), {
          status: denied.status ?? 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      // Capability re-validated BEFORE any model credit is spent.
      const capability = await resolveDelegatedRecruiterCapability(
        supabase as unknown as DelegationDbClient,
        decision.actorUserId,
      );
      if (!capability) {
        log("Delegation denied", { code: "actor_not_authorized" });
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      delegatedActorUserId = decision.actorUserId;
      userId = decision.actorUserId;
    } else {
      const { data: userData, error: userError } = await supabase.auth.getUser(token);
      if (userError || !userData.user) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      userId = userData.user.id;

      body = (await req.json()) as Record<string, unknown>;
      if (hasDelegationControlField(body)) {
        log("Delegation denied", { code: "delegation_not_permitted" });
        return new Response(JSON.stringify({ error: "Forbidden" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    const { type, context, weekStart } = body as {
      type: string;
      context: Record<string, unknown>;
      weekStart?: string;
    };

    if (!type || !context) {
      return new Response(JSON.stringify({ error: "type and context are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const systemPrompt = SYSTEM_PROMPTS[type];
    if (!systemPrompt) {
      return new Response(JSON.stringify({ error: `Unknown insight type: ${type}` }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Server-side Pro gating ───────────────────────────────────────
    // Pro types require an active subscription (or admin override):
    // lane_advice, weekly_report, tax_tips, parse_expense, parse_ratecon.
    // parse_opportunity stays outside this Driver Pro gate — it belongs to
    // the recruiter opportunity workflow. Never trust client-side isPro.
    const PRO_TYPES = new Set(["lane_advice", "weekly_report", "tax_tips", "parse_expense", "parse_ratecon"]);
    if (PRO_TYPES.has(type)) {
      const { data: sub } = await supabase
        .from("subscriptions")
        .select("plan_key, status, trial_end")
        .eq("user_id", userId)
        .maybeSingle();
      // Driver Pro: pro plan active, or trialing before trial_end. // trial-allowlist: subscription status literal
      let isPro = !!sub &&
        (sub.plan_key === "pro_monthly" || sub.plan_key === "pro_yearly") &&
        (sub.status === "active" ||
          (sub.status === "trialing" && !!sub.trial_end && Date.parse(sub.trial_end) > Date.now())); // trial-allowlist: subscription status literal
      if (!isPro) {
        const { data: admin } = await supabase
          .from("admin_users")
          .select("user_id")
          .eq("user_id", userId)
          .maybeSingle();
        isPro = !!admin;
      }
      if (!isPro) {
        log("Pro gate blocked", { userId, type });
        return new Response(JSON.stringify({ error: "Pro required" }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }


    // ── parse_opportunity gate (Batch 1 spend closure) ─────────────
    // Direct web callers must be a recruiter owner/staff who can manage
    // opportunities (or admin). Delegated Telegram path already checked
    // capability above and is unchanged. Checked BEFORE any spend, in
    // every AI_MODE, so deterministic extraction is gated too.
    let workspaceId: string | null = null;
    if (type === "parse_opportunity") {
      if (delegatedActorUserId !== null) {
        const cap = await resolveDelegatedRecruiterCapability(
          supabase as unknown as DelegationDbClient, delegatedActorUserId);
        workspaceId = cap?.recruiterId ?? null;
      } else {
        const { data: rows, error: rpcErr } = await supabase.rpc(
          "resolve_recruiter_actor_for_user", { _user_id: userId });
        const permitted = !rpcErr && Array.isArray(rows)
          ? rows.find((r: Record<string, unknown>) => r?.can_manage_opportunities === true)
          : null;
        if (permitted) workspaceId = String(permitted.recruiter_id);
        else {
          const { data: admin } = await supabase.from("admin_users")
            .select("user_id").eq("user_id", userId).maybeSingle();
          if (!admin) {
            log("parse_opportunity gate blocked", { userId });
            return new Response(JSON.stringify({ error: "Recruiter workspace access required" }), {
              status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          }
        }
      }
    }

    // ── Input bounds before any spend ────────────────────────────────
    const feature = type as AiFeature;
    const contextStrEarly = JSON.stringify(context);
    if (contextStrEarly.length > INPUT_CAPS[feature]) {
      return new Response(JSON.stringify({ error: "Input too large" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Deterministic default: zero gateway calls ────────────────────
    if (!aiSpendAllowed(feature, envGet) || !apiKey) {
      const text = typeof (context as Record<string, unknown>)?.text === "string"
        ? String((context as Record<string, unknown>).text) : "";
      let content = ""; let parsed: unknown = null;
      if (type === "lane_advice") content = laneAdviceText(context);
      else if (type === "weekly_report") content = weeklyReportText(context);
      else if (type === "tax_tips") content = taxTipsText(context);
      else if (type === "parse_expense") { parsed = { expenses: parseExpensesDeterministic(text) }; content = JSON.stringify(parsed); }
      else if (type === "parse_ratecon") { parsed = parseRateconDeterministic(text); content = JSON.stringify(parsed); }
      else if (type === "parse_opportunity") { parsed = parseOpportunityDeterministic(text); content = JSON.stringify(parsed); }
      const bodyOut: Record<string, unknown> = deterministicPayload({ content, cached: false });
      if (parsed) bodyOut.parsed = parsed;
      return new Response(JSON.stringify(bodyOut), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const model = MODEL_MAP[type] || "google/gemini-3-flash-preview";
    const contextStr = JSON.stringify(context);
    const contextHash = simpleHash(contextStr);
    log("Processing", {
      type,
      model,
      userId,
      contextHash,
      delegated: delegatedActorUserId !== null,
    });

    // ── For cacheable types, check cache first ───────────────────────
    const cacheableTypes = ["lane_advice", "weekly_report", "tax_tips"];
    if (cacheableTypes.includes(type)) {
      const { data: cached } = await supabase
        .from("ai_insights")
        .select("content, generated_at")
        .eq("user_id", userId)
        .eq("insight_type", type)
        .eq("context_hash", contextHash)
        .order("generated_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (cached) {
        const age = Date.now() - new Date(cached.generated_at).getTime();
        const maxAge = type === "tax_tips" ? 90 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000;
        if (age < maxAge) {
          log("Cache hit", { type, age: Math.round(age / 3600000) + "h" });
          return new Response(JSON.stringify({ content: cached.content, cached: true }), {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          });
        }
      }
    }

    // ── Reserve-then-call ledger (caps + budget breaker) ─────────────
    const reservation = await reserveAiUsage(supabase as never, {
      userId, workspaceId, feature, inputChars: contextStr.length, model,
      idempotencyKey: typeof body.idempotency_key === "string" ? body.idempotency_key : null,
    });
    if (!reservation.allowed) {
      log("AI reserve blocked", { type, reason: reservation.reason });
      // Cap/budget reached: serve deterministic instead of spending.
      const text = typeof (context as Record<string, unknown>)?.text === "string"
        ? String((context as Record<string, unknown>).text) : "";
      let content = ""; let parsed: unknown = null;
      if (type === "lane_advice") content = laneAdviceText(context);
      else if (type === "weekly_report") content = weeklyReportText(context);
      else if (type === "tax_tips") content = taxTipsText(context);
      else if (type === "parse_expense") { parsed = { expenses: parseExpensesDeterministic(text) }; content = JSON.stringify(parsed); }
      else if (type === "parse_ratecon") { parsed = parseRateconDeterministic(text); content = JSON.stringify(parsed); }
      else if (type === "parse_opportunity") { parsed = parseOpportunityDeterministic(text); content = JSON.stringify(parsed); }
      const bodyOut: Record<string, unknown> = deterministicPayload({
        content, cached: false, cap_reason: reservation.reason ?? "cap",
      });
      if (parsed) bodyOut.parsed = parsed;
      return new Response(JSON.stringify(bodyOut), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    if (reservation.alert_80) log("AI budget 80% alert", { month_used: reservation.month_used, month_ceiling: reservation.month_ceiling });

    // ── Call AI (bounded: max_tokens, 30s timeout, no retry) ─────────
    let result: { content: string; toolCalls?: unknown[] };
    const callAI = (tools?: unknown[], toolChoice?: unknown) =>
      callGatewayBounded({ apiKey, feature, model, systemPrompt, userPrompt: contextStr, tools, toolChoice });
    try {

    if (type === "parse_expense") {
      result = await callAI([PARSE_EXPENSE_TOOL], {
        type: "function",
        function: { name: "extract_expenses" },
      });
    } else if (type === "parse_ratecon") {
      result = await callAI([PARSE_RATECON_TOOL], {
        type: "function",
        function: { name: "extract_load" },
      });
    } else if (type === "parse_opportunity") {
      result = await callAI([PARSE_OPPORTUNITY_TOOL], {
        type: "function",
        function: { name: "extract_opportunity" },
      });
    } else {
      result = await callAI();
    }

    } catch (e) {
      await finalizeAiUsage(supabase as never, reservation.usage_id, "failed");
      throw e;
    }
    await finalizeAiUsage(supabase as never, reservation.usage_id, "completed");

    // ── Extract structured data from tool calls ─────────────────────
    let responseContent: string;
    let parsedData: unknown = null;

    if (result.toolCalls && result.toolCalls.length > 0) {
      const tc = result.toolCalls[0] as { function: { arguments: string } };
      try {
        parsedData = JSON.parse(tc.function.arguments);
        responseContent = tc.function.arguments;
      } catch {
        responseContent = result.content || "Failed to parse AI response";
      }
    } else {
      responseContent = result.content;
    }

    // ── Cache cacheable results ─────────────────────────────────────
    if (cacheableTypes.includes(type) && responseContent) {
      await supabase.from("ai_insights").insert({
        user_id: userId,
        insight_type: type,
        content: responseContent,
        context_hash: contextHash,
        week_start: weekStart || null,
      });
      log("Cached result", { type });
    }

    log("Success", { type, contentLength: responseContent.length });

    const responseBody: Record<string, unknown> = {
      content: responseContent,
      cached: false,
    };
    if (parsedData) responseBody.parsed = parsedData;

    return new Response(JSON.stringify(responseBody), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    log("ERROR", { message: msg });
    const isRate = msg.includes("rate limit");
    const isCredits = msg.includes("credits");
    const isUnavailable = msg.includes("AI service unavailable");
    const status = isRate ? 429 : isCredits ? 402 : 500;
    const clientMsg = isRate
      ? "AI rate limit exceeded. Please try again in a moment."
      : isCredits
      ? "AI credits exhausted. Please contact support."
      : isUnavailable
      ? "AI service unavailable."
      : "AI request failed. Please try again.";
    return new Response(JSON.stringify({ error: clientMsg }), {
      status,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
