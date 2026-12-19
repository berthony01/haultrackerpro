// Deterministic substitutes for AI narration/extraction (Batch 1, Dec 18).
// Pure functions, no IO, no model calls. Shared by edge functions (web +
// Telegram Quick Post via ai-insight) and the web UI. Rule: never guess a
// field the source does not support; leave it out for review-before-save.
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? parseFloat(v.replace(/[$,]/g, "")) : NaN;
  return Number.isFinite(n) ? n : null;
};
const money = (n: number) => `$${n.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
const rec = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

// ── Lane advice template ─────────────────────────────────────────────
export function laneAdviceText(context: unknown): string {
  const c = rec(context);
  const best = rec(c.bestLane), worst = rec(c.worstLane);
  const bestRpm = num(best.avgRPM), worstRpm = num(worst.avgRPM), avgRpm = num(c.avgRPM);
  const dh = num(c.overallDeadheadPct), gain = num(c.potentialWeeklyGain);
  const total = num(c.totalLoads) ?? 0;
  if (!best.route || bestRpm == null || total < 5) {
    return "Not enough lane data yet. Log at least 5 loads across 2 or more lanes and your lane insights will rank them by rate per mile from your own numbers.";
  }
  const parts: string[] = [];
  parts.push(`Your best lane is ${best.route} at $${bestRpm.toFixed(2)}/mi over ${num(best.count) ?? 0} loads. Favor reloads on that lane when they are available.`);
  if (worst.route && worstRpm != null && worst.route !== best.route) {
    const gap = bestRpm - worstRpm;
    parts.push(`Your weakest lane is ${worst.route} at $${worstRpm.toFixed(2)}/mi, ${gap > 0 ? `$${gap.toFixed(2)}/mi below your best` : "close to your best"}. ${avgRpm != null ? `Your overall average is $${avgRpm.toFixed(2)}/mi, so quote above that before taking the weak lane again.` : ""}`.trim());
  }
  if (dh != null && dh > 25) parts.push(`Deadhead is ${dh.toFixed(0)}% overall, above the 25% watch line. Line up the next load before delivery to cut empty miles.`);
  else if (dh != null && dh > 0) parts.push(`Deadhead is ${dh.toFixed(0)}% overall, inside a healthy range. Keep booking reloads near your drop-offs.`);
  if (gain != null && gain > 10) parts.push(`Replacing weak-lane runs at your average rate is worth an estimated ${money(gain)} per week.`);
  return parts.join(" ");
}

// ── Weekly report template ───────────────────────────────────────────
export function weeklyReportText(context: unknown): string {
  const c = rec(context);
  const loads = num(c.totalLoads) ?? 0;
  if (loads === 0) return "No loads were logged this week, so there is nothing to summarize yet. Log your loads and this review will show revenue, rate per mile, deadhead, and expenses from your own numbers.";
  const est = num(c.estimatedRevenue), actual = num(c.actualRevenue), rpm = num(c.avgRPM);
  const dh = num(c.deadheadPct), exp = num(c.weekExpenses), unpaid = num(c.unpaidLoads) ?? 0;
  const unpaidEst = num(c.unpaidEstimated), diff = num(c.knownDifference);
  const parts: string[] = [];
  parts.push(`You ran ${loads} load${loads === 1 ? "" : "s"}${c.weekRange ? ` (${c.weekRange})` : ""}${est != null ? ` for an estimated ${money(est)}` : ""}${rpm != null && rpm > 0 ? ` at $${rpm.toFixed(2)} per mile` : ""}.`);
  if (actual != null && actual > 0) parts.push(`Paid so far: ${money(actual)}${diff != null && diff !== 0 ? `, which is ${money(Math.abs(diff))} ${diff > 0 ? "above" : "below"} the estimate on those loads` : ""}.`);
  if (unpaid > 0) parts.push(`${unpaid} load${unpaid === 1 ? " is" : "s are"} still awaiting payment${unpaidEst != null && unpaidEst > 0 ? ` (about ${money(unpaidEst)} expected)` : ""}. Chase the oldest one first.`);
  if (dh != null && dh > 25) parts.push(`Deadhead was ${dh.toFixed(0)}%, above the 25% watch line. That is the fastest leak to fix next week.`);
  else if (dh != null && dh > 0) parts.push(`Deadhead was ${dh.toFixed(0)}%, inside a healthy range.`);
  if (exp != null && exp > 0) parts.push(`Expenses logged this week totaled ${money(exp)}${est != null && est > 0 ? `, about ${((exp / est) * 100).toFixed(0)}% of estimated revenue` : ""}.`);
  if (typeof c.bestLoad === "string" && c.bestLoad) parts.push(`Best load: ${c.bestLoad}. Look for more runs like it.`);
  return parts.join(" ");
}

// ── Tax checklist (versioned figures, never prompt-hardcoded) ────────
export const TAX_FIGURES = {
  version: "2026-12-18",
  // IRS special per-diem for transportation workers; review yearly.
  perDiemPerDay: 80, perDiemYears: "2024-2026 (verify current IRS notice before filing)",
  deductibleCategories: ["Fuel", "Maintenance", "Repairs", "Tires", "Insurance", "Tolls", "Parking", "Permits", "Licensing", "Truck Payment", "Lease Payment", "Phone", "ELD/Software", "Scale/Weigh", "Lumper", "Meals", "Lodging", "Supplies"],
} as const;

export function taxTipsText(context: unknown): string {
  const c = rec(context);
  const cats = rec(c.expenseCategories);
  const present = Object.keys(cats).filter((k) => (num(cats[k]) ?? 0) > 0);
  const missing = TAX_FIGURES.deductibleCategories.filter((k) => !present.includes(k));
  const est = num(c.estimatedTax), gross = num(c.grossRevenue), net = num(c.netProfit);
  const parts: string[] = [];
  if (est != null && est > 0) parts.push(`Your estimated tax set-aside is ${money(est)}${gross != null && gross > 0 ? ` on ${money(gross)} gross` : ""}${net != null ? ` (${money(net)} net profit)` : ""}. Move it to a separate account before it gets spent.`);
  if (missing.length) parts.push(`No expenses logged yet in: ${missing.slice(0, 6).join(", ")}${missing.length > 6 ? ", and more" : ""}. If you paid any of these, log them; every documented deduction lowers taxable profit.`);
  const other = num(cats["Other"]) ?? 0;
  if (other > 0) parts.push(`${money(other)} sits in Other. Recategorize it so deductions land in the right bucket at filing time.`);
  parts.push(`Days away from home may support a per-diem meal deduction (special transportation rate $${TAX_FIGURES.perDiemPerDay}/day, ${TAX_FIGURES.perDiemYears}). Keep a log of days out.`);
  parts.push("Pay quarterly estimates on the IRS due dates to avoid underpayment penalties. This is an educational checklist from your own numbers, not tax advice. Confirm figures with a qualified tax professional.");
  return parts.join(" ");
}

// ── Expense parser: number words + multi-split + dictionary ──────────
const ONES: Record<string, number> = { zero:0, one:1, two:2, three:3, four:4, five:5, six:6, seven:7, eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17, eighteen:18, nineteen:19 };
const TENS: Record<string, number> = { twenty:20, thirty:30, forty:40, fifty:50, sixty:60, seventy:70, eighty:80, ninety:90 };

export function parseNumberWords(text: string): number | null {
  const words = text.toLowerCase().replace(/-/g, " ").split(/\s+/).filter(Boolean);
  let total = 0, current = 0, seen = false;
  for (const w of words) {
    if (w in ONES) { current += ONES[w]; seen = true; }
    else if (w in TENS) { current += TENS[w]; seen = true; }
    else if (w === "hundred" && seen) current = (current || 1) * 100;
    else if (w === "thousand" && seen) { total += (current || 1) * 1000; current = 0; }
    else if (w === "and" && seen) continue;
    else if (seen) break;
  }
  return seen ? total + current : null;
}

const EXPENSE_DICT: [string, string[]][] = [
  ["Fuel", ["fuel","diesel","gas","pilot","loves","love's","flying j","truck stop","shell","chevron","exxon","speedway","circle k","wawa","quiktrip","def"]],
  ["Maintenance", ["oil change","maintenance","filter","lube","alignment","inspection","service"]],
  ["Repairs", ["repair","mechanic","tow","breakdown","body shop","fix"]],
  ["Tires", ["tire","tires","retread","recap","flat"]],
  ["Insurance", ["insurance","premium","policy"]],
  ["Tolls", ["toll","ezpass","ez pass","sunpass","turnpike","bridge"]],
  ["Parking", ["parking","parked","overnight parking"]],
  ["Permits", ["permit","ifta","irp","ucr","oversize"]],
  ["Licensing", ["license","registration","cdl renewal"]],
  ["Truck Payment", ["truck payment","truck loan","truck note"]],
  ["Lease Payment", ["lease payment","lease"]],
  ["Phone", ["phone","verizon","t-mobile","tmobile","at&t","cell"]],
  ["ELD/Software", ["eld","software","subscription","samsara","motive","app"]],
  ["Scale/Weigh", ["scale","weigh","cat scale"]],
  ["Lumper", ["lumper","unload","loading fee"]],
  ["Meals", ["meal","food","lunch","dinner","breakfast","restaurant","mcdonald","subway","denny","snack","coffee"]],
  ["Lodging", ["hotel","motel","lodging","room"]],
  ["Supplies", ["supplies","gloves","straps","chains","bungee","flashlight","cleaning"]],
];

export interface DeterministicExpense { amount: number; category: string; notes: string; date: string | null; confidence: number }

export function parseExpensesDeterministic(text: string): DeterministicExpense[] {
  const raw = String(text ?? "").trim();
  if (!raw) return [];
  // Split multi-expense utterances: "40 fuel and 12 lunch", "fuel $40, tolls $8"
  const segments = raw.split(/\s*(?:,|;|\band\b|\bplus\b)\s*/i).filter((s) => s.trim().length > 2);
  const out: DeterministicExpense[] = [];
  for (const seg of segments.length ? segments : [raw]) {
    const lower = seg.toLowerCase();
    let amount: number | null = null;
    const dollar = seg.match(/\$\s?([\d,]+(?:\.\d{1,2})?)/) || seg.match(/([\d,]+(?:\.\d{1,2})?)\s*(?:dollars?|bucks?)/i);
    if (dollar) amount = parseFloat(dollar[1].replace(/,/g, ""));
    if (amount == null) {
      const cents = seg.match(/([\d,]+(?:\.\d{1,2})?)\s+(\d{2})\b/); // "forty five fifty" handled below; "45 50" dollars+cents
      const words = lower.match(new RegExp(`\\b((?:${[...Object.keys(ONES), ...Object.keys(TENS), "hundred", "thousand", "and"].join("|")})(?:[\\s-]+(?:${[...Object.keys(ONES), ...Object.keys(TENS), "hundred", "thousand", "and"].join("|")}))*)(?:\\s*(?:dollars?|bucks?))?`));
      if (words) {
        const w = words[1].trim();
        // trailing ones word after a tens/hundred amount = cents ("forty five fifty" is ambiguous; only "X dollars Y cents")
        amount = parseNumberWords(w);
        const centsWords = lower.match(/\b(\w+(?:[-\s]\w+)?)\s+cents?\b/);
        if (amount != null && centsWords) {
          const c = parseNumberWords(centsWords[1]);
          if (c != null && c < 100) amount += c / 100;
        }
      } else if (cents && !/\b(miles?|gallons?|lbs?)\b/i.test(seg)) {
        amount = parseFloat(cents[1].replace(/,/g, "")) + parseInt(cents[2]) / 100;
      } else {
        const bare = seg.match(/\b(\d+(?:\.\d{1,2})?)\b/);
        if (bare) amount = parseFloat(bare[1]);
      }
    }
    if (amount == null || amount <= 0) continue;
    let category = "Other";
    for (const [cat, kws] of EXPENSE_DICT) {
      if (kws.some((k) => lower.includes(k))) { category = cat; break; }
    }
    out.push({ amount: Math.round(amount * 100) / 100, category, notes: seg.trim().slice(0, 200), date: null, confidence: category === "Other" ? 0.55 : 0.85 });
  }
  return out;
}

// ── Opportunity parser (shared web paste + Telegram Quick Post) ──────
const STATE_CODES = new Set("AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC".split(" "));
const stripContact = (s: string) => s
  .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "").replace(/(\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}/g, "")
  .replace(/\s{2,}/g, " ").trim();

export function parseOpportunityDeterministic(text: string): Record<string, unknown> {
  const raw = String(text ?? "").slice(0, 20000);
  const lower = raw.toLowerCase();
  const out: Record<string, unknown> = {};
  const lines = raw.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const headline = lines.find((l) => l.length >= 8 && l.length <= 120);
  if (headline) out.title = stripContact(headline.replace(/^(hiring|now hiring|urgent)[:!-]?\s*/i, "")).slice(0, 120) || undefined;
  const company = raw.match(/\b([A-Z][A-Za-z0-9&.'-]*(?:\s+[A-Z][A-Za-z0-9&.'-]*){0,3}\s+(?:Logistics|Transportation|Transport|Trucking|Freight|Carriers?|Lines|Express|Hauling))\b/);
  if (company) out.company_name = company[1].trim();

  // Pay: range/multiple rates -> omit cpm, preserve wording in description.
  const cpmMatches = [...raw.matchAll(/(?:\$\s?(\d?\.\d{2,3})\s*(?:\/|per\s+)?(?:mi|mile|cpm)?|(\d{2,3})\s*(?:cents?|cpm)\s*(?:per\s+)?(?:mi|mile)?)/gi)]
    .map((m) => m[1] ? parseFloat(m[1]) : parseInt(m[2]) / 100)
    .filter((v) => v > 0.2 && v < 3);
  const hasRange = /\$\s?\d?\.\d{2}\s*[-–—]\s*\$?\s?\d?\.\d{2}/.test(raw) || /\d{2,3}\s*[-–—]\s*\d{2,3}\s*(?:cents|cpm)/i.test(raw);
  const pct = raw.match(/(\d{2}(?:\.\d)?)\s*%\s*(?:of\s+)?(?:gross|linehaul|revenue|pay)/i);
  const flatWeekly = raw.match(/\$\s?([\d,]{3,})\s*(?:\/|per\s+)?(?:week|weekly|wk)\b/i) || raw.match(/weekly\s*(?:pay|salary)?\s*(?:of\s*)?\$\s?([\d,]{3,})/i);
  if (!hasRange && cpmMatches.length === 1) out.cpm = cpmMatches[0];
  if (pct) out.percentage_pay = parseFloat(pct[1]);
  if (flatWeekly) out.flat_weekly_pay = parseFloat(flatWeekly[1].replace(/,/g, ""));
  out.pay_model = out.cpm != null ? "cpm" : pct ? "percentage" : flatWeekly ? "flat_weekly" : hasRange || cpmMatches.length > 1 ? "mixed" : "other";
  const signOn = raw.match(/sign[-\s]?on\s+bonus[^$\d]*\$\s?([\d,]+)/i) || raw.match(/\$\s?([\d,]+)\s+sign[-\s]?on/i);
  if (signOn) out.sign_on_bonus = parseFloat(signOn[1].replace(/,/g, ""));
  const weeklyMiles = raw.match(/([\d,]{3,})\s*(?:miles|mi)\s*(?:per|\/)?\s*(?:week|weekly)/i) || raw.match(/(?:average|avg|approx\.?|around|about)\s*([\d,]{3,})\s*(?:miles|mi)\b/i);
  if (weeklyMiles) out.estimated_weekly_miles = parseInt(weeklyMiles[1].replace(/,/g, ""));
  const weeklyGross = raw.match(/\$\s?([\d,]{3,})\s*(?:gross\s*)?(?:per|\/)?\s*(?:week|weekly)/i);
  if (weeklyGross && !flatWeekly) out.estimated_weekly_gross = parseFloat(weeklyGross[1].replace(/,/g, ""));

  if (/\bteam\b/.test(lower) && !/\bsolo\b/.test(lower)) out.driver_type = "team";
  else if (/owner[-\s]?operator/.test(lower)) out.driver_type = "owner_operator";
  else if (/lease[-\s]?purchase/.test(lower)) out.driver_type = "lease_purchase";
  else if (/\b1099\b/.test(lower)) out.driver_type = "1099";
  else if (/company driver/.test(lower)) out.driver_type = "company";
  for (const r of ["Semi-Dedicated", "Dedicated", "Regional", "Local", "OTR"]) {
    if (new RegExp(`\\b${r.replace("-", "[\\s-]")}\\b`, "i").test(raw)) { out.route_type = r; break; }
  }
  for (const t of ["Dry Van", "Reefer", "Flatbed", "Tanker", "Car Hauler", "Intermodal"]) {
    if (new RegExp(`\\b${t.replace(" ", "\\s")}\\b`, "i").test(raw) || (t === "Reefer" && /refrigerated/i.test(raw))) { out.trailer_type = t; break; }
  }
  const boolField = (key: string, yes: RegExp, no: RegExp) => {
    if (no.test(lower)) out[key] = false; else if (yes.test(lower)) out[key] = true;
  };
  boolField("forced_dispatch", /forced dispatch/, /no forced dispatch|non[-\s]?forced/);
  boolField("pets_allowed", /pets? (?:allowed|welcome|ok)/, /no pets/);
  boolField("riders_allowed", /riders? (?:allowed|welcome|ok)|rider policy/, /no riders/);
  boolField("deadhead_paid", /deadhead (?:paid|pay)|paid deadhead|all miles paid/, /deadhead (?:not|un)paid|no deadhead pay/);
  boolField("escrow_required", /escrow/, /no escrow/);
  const escrowAmt = raw.match(/escrow[^$\d]*\$\s?([\d,]+)/i);
  if (escrowAmt) out.escrow_amount = parseFloat(escrowAmt[1].replace(/,/g, ""));
  const home = raw.match(/home\s+(?:daily|nightly|weekly|weekends?|every\s+[\w\s]{2,20})/i) || raw.match(/\d+\s*(?:weeks?|days?)\s+out[,\s]+\d+\s*days?\s+home/i);
  if (home) out.home_time = home[0].trim().slice(0, 80);
  const detention = raw.match(/detention[^.\n]{0,60}/i);
  if (detention && /\$/.test(detention[0])) out.detention_pay = detention[0].trim().slice(0, 80);
  const layover = raw.match(/layover[^.\n]{0,60}/i);
  if (layover && /\$/.test(layover[0])) out.layover_pay = layover[0].trim().slice(0, 80);

  // Explicit state codes only (", TX" style or standalone uppercase code).
  const states = new Set<string>();
  for (const m of raw.matchAll(/,\s*([A-Z]{2})\b/g)) if (STATE_CODES.has(m[1])) states.add(m[1]);
  const cityState = raw.match(/\b([A-Z][a-zA-Z.'-]+(?:\s[A-Z][a-zA-Z.'-]+)?),\s*([A-Z]{2})\b/);
  if (cityState && STATE_CODES.has(cityState[2])) { out.hiring_city = cityState[1]; out.hiring_state = cityState[2]; }
  if (states.size) out.hiring_states = [...states];
  if (!out.hiring_state && states.size === 1) out.hiring_state = [...states][0];

  const lanes = lines.filter((l) => /→|->|\bto\b.+,/.test(l) && /,\s*[A-Z]{2}\b/.test(l)).slice(0, 5);
  if (lanes.length) out.typical_lanes = lanes.map(stripContact).join("\n").slice(0, 500);
  const reqLines = lines.filter((l) => /experience|cdl|endorsement|mvr|dui|sap|drug|road test|age|years old|clean record/i.test(l));
  if (reqLines.length) out.requirements = reqLines.map(stripContact).join("\n").slice(0, 1000);
  const exp = raw.match(/(?:minimum|min\.?|at least|requires?|required:?)\s*(\d+(?:\.\d)?)\s*(years?|yrs?|months?)\b[^.\n]*experience/i)
    || raw.match(/(\d+(?:\.\d)?)\s*(years?|yrs?|months?)\s+(?:of\s+)?experience\s+required/i);
  if (exp) out.min_years_experience = /month/i.test(exp[2]) ? parseFloat(exp[1]) / 12 : parseFloat(exp[1]);
  else if (/no experience required|0 years/i.test(raw)) out.min_years_experience = 0;
  const cdl = raw.match(/cdl[-\s]?([abc])\b[^.\n]*(?:required|must)/i) || raw.match(/(?:required|must have)[^.\n]*cdl[-\s]?([abc])\b/i) || raw.match(/\bclass\s+([abc])\s+cdl\s+required/i);
  if (cdl) out.required_cdl_class = cdl[1].toUpperCase();
  const endorsements = new Set<string>();
  if (/hazmat[^.\n]*(?:endorsement|required)|endorsement[^.\n]*hazmat|\bhazmat \(h\)/i.test(raw)) endorsements.add("H");
  if (/tanker endorsement|endorsement[^.\n]*tanker/i.test(raw)) endorsements.add("N");
  if (/doubles(?:\/triples)? endorsement|endorsement[^.\n]*doubles/i.test(raw)) endorsements.add("T");
  if (/\bx endorsement\b|combined hazmat/i.test(raw)) { endorsements.add("X"); endorsements.delete("H"); endorsements.delete("N"); }
  if (endorsements.size) out.required_endorsements = [...endorsements];

  const excerpt = stripContact(lines.slice(0, 4).join(" ")).slice(0, 600);
  out.description = hasRange || cpmMatches.length > 1
    ? `${excerpt} Pay as stated in source: ${(raw.match(/[^\n.]*(\$\s?\d?\.\d{2}\s*[-–—][^\n.]*|\d{2,3}\s*[-–—]\s*\d{2,3}\s*(?:cents|cpm)[^\n.]*)/i)?.[0] ?? "").trim()}`.slice(0, 800)
    : excerpt;
  for (const k of Object.keys(out)) if (out[k] === undefined || out[k] === "") delete out[k];
  return out;
}

// ── Ratecon label-proximity parser (edge deterministic fallback) ─────
export function parseRateconDeterministic(text: string): Record<string, unknown> {
  const raw = String(text ?? "").slice(0, 20000);
  const out: Record<string, unknown> = {};
  const grab = (re: RegExp) => raw.match(re)?.[1]?.trim();
  const pickup = grab(/(?:pickup|pick[-\s]?up|origin|shipper|pu)\s*(?:location)?\s*[:#-]?\s*([A-Za-z .'-]+,\s*[A-Z]{2})/i);
  const drop = grab(/(?:dropoff|drop[-\s]?off|delivery|destination|consignee|del)\s*(?:location)?\s*[:#-]?\s*([A-Za-z .'-]+,\s*[A-Z]{2})/i);
  if (pickup) out.pickup_location = pickup;
  if (drop) out.dropoff_location = drop;
  const loaded = grab(/(?:loaded|line[-\s]?haul|trip)\s*miles?\s*[:#-]?\s*([\d,]+)/i);
  const dh = grab(/(?:deadhead|empty|bobtail|dh)\s*miles?\s*[:#-]?\s*([\d,]+)/i);
  const total = grab(/(?:total|all)\s*miles?\s*[:#-]?\s*([\d,]+)/i);
  if (loaded) out.loaded_miles = parseInt(loaded.replace(/,/g, ""));
  if (dh) out.deadhead_miles = parseInt(dh.replace(/,/g, ""));
  if (total) out.total_miles = parseInt(total.replace(/,/g, ""));
  const rpm = grab(/(?:rate\s*per\s*mile|rpm)\s*[:#-]?\s*\$?\s?(\d?\.\d{2,3})/i);
  const dhRpm = grab(/deadhead\s*rate\s*[:#-]?\s*\$?\s?(\d?\.\d{2,3})/i);
  const flat = grab(/(?:flat\s*rate|total\s*pay|rate)\s*[:#-]?\s*\$\s?([\d,]+(?:\.\d{2})?)/i);
  if (rpm) out.rate_per_mile = parseFloat(rpm);
  if (dhRpm) out.deadhead_rate_per_mile = parseFloat(dhRpm);
  if (flat && !rpm) out.flat_rate = parseFloat(flat.replace(/,/g, ""));
  const lm = num(out.loaded_miles), dm = num(out.deadhead_miles), tm = num(out.total_miles);
  if (lm != null && dm != null && tm != null && Math.abs(lm + dm - tm) > 2) {
    out.mileage_warning = `Loaded (${lm}) + deadhead (${dm}) does not match total (${tm}). Review miles before saving.`;
  }
  out.pay_model_suggestion = out.flat_rate != null ? "flat_rate" : out.deadhead_rate_per_mile != null ? "loaded_plus_deadhead" : tm != null && lm == null ? "total_miles" : "loaded_miles_only";
  // Never emit estimated_pay: an estimate must not prefill gross revenue.
  return out;
}

// ── Contract risk lexicon + clause templates ─────────────────────────
export const CONTRACT_RISK_LEXICON: { type: string; label: string; re: RegExp; severity: string; explain: string; ask: string }[] = [
  { type: "escrow", label: "Escrow", re: /escrow/i, severity: "high", explain: "Money may be held back from your pay in an escrow account. What matters is the total, the weekly deduction, and exactly when and how it is refunded.", ask: "What is the escrow total, weekly amount, and refund timeline after termination?" },
  { type: "deductions", label: "Deductions", re: /deduct/i, severity: "medium", explain: "The company may deduct amounts from settlements. Check whether each deduction is capped and itemized.", ask: "Can you list every deduction, its cap, and where it appears on the settlement?" },
  { type: "chargebacks", label: "Chargebacks", re: /charge[-\s]?back/i, severity: "high", explain: "Costs may be charged back to you after the fact. Look for what triggers a chargeback and any dollar limit.", ask: "What events trigger a chargeback and is there a maximum amount?" },
  { type: "pay_withholding", label: "Pay withholding", re: /withhold|hold(?:ing)? (?:back )?(?:pay|settlement|final)/i, severity: "high", explain: "Pay or a final settlement may be withheld. Check the conditions and how long withholding can last.", ask: "Under what conditions can pay be withheld, and for how long?" },
  { type: "payment_timing", label: "Payment timing", re: /net\s*\d+|pay(?:ment)? (?:within|every|on)|settlement (?:every|within)/i, severity: "low", explain: "This sets when you get paid. Longer cycles mean you float fuel and expenses longer.", ask: "When exactly does settlement money hit my account each cycle?" },
  { type: "forced_dispatch", label: "Forced dispatch", re: /forced dispatch|must accept|required to accept/i, severity: "high", explain: "You may be required to accept dispatched loads, which limits refusing low-paying freight.", ask: "Can I refuse a load without penalty, and what happens if I do?" },
  { type: "termination_penalties", label: "Termination penalties", re: /terminat[^.]{0,80}(?:penalt|fee|charge|forfeit)|early termination/i, severity: "high", explain: "Ending the agreement early may trigger fees or forfeited money.", ask: "What do I owe if either side ends this early, and what notice is required?" },
  { type: "maintenance_responsibility", label: "Maintenance responsibility", re: /maintenance[^.]{0,60}(?:driver|contractor|your) (?:responsib|expense|cost)|responsible for (?:all )?maintenance/i, severity: "medium", explain: "Maintenance costs may fall on you. Check whether major repairs are included or excluded.", ask: "Which repairs are mine, and is there a maintenance account or cap?" },
  { type: "equipment_liability", label: "Equipment liability", re: /liable for (?:damage|loss|equipment)|responsible for (?:damage|loss) to (?:the )?(?:equipment|trailer|truck)/i, severity: "high", explain: "You may be liable for equipment damage or loss, possibly beyond insurance deductibles.", ask: "What is my maximum liability for equipment damage, and what insurance covers it?" },
  { type: "insurance_responsibility", label: "Insurance responsibility", re: /insurance[^.]{0,60}(?:driver|contractor) (?:shall|must|responsib|pay)/i, severity: "medium", explain: "You may pay for some insurance lines. Confirm which policies and weekly cost.", ask: "Which insurance do I pay for and what is the weekly amount?" },
  { type: "company_discretion", label: "Vague company discretion", re: /sole discretion|at (?:the )?company'?s discretion|as (?:the )?company (?:deems|determines)/i, severity: "medium", explain: "The company can decide this on its own wording. Vague discretion is where surprise charges hide.", ask: "Can this discretion be narrowed with written limits or examples?" },
  { type: "lease_purchase_risk", label: "Lease-purchase risk", re: /lease[-\s]?purchase|lease to own/i, severity: "high", explain: "Lease-purchase ties your income to truck payments. Total cost, balloon payment, and walk-away terms decide if it works.", ask: "What is the total paid over the term, the balloon, and what happens if I walk away?" },
  { type: "non_compete", label: "Non-compete", re: /non[-\s]?compete|shall not (?:work|drive) for/i, severity: "high", explain: "You may be barred from working for competitors after leaving, for a set time and area.", ask: "How long and how wide is the non-compete, and who does it cover?" },
  { type: "non_solicit", label: "Non-solicit", re: /non[-\s]?solicit|shall not solicit/i, severity: "medium", explain: "You may be barred from soliciting the company's customers or drivers after leaving.", ask: "Which customers or drivers does the non-solicit cover and for how long?" },
  { type: "refund_conditions", label: "Refund conditions", re: /refund/i, severity: "medium", explain: "Refunds of deposits or escrow depend on these conditions. Check deadlines and deductions from refunds.", ask: "When is money refunded and what can be taken out first?" },
  { type: "unfair_driver_liability", label: "Broad driver liability", re: /indemnif|hold harmless|unlimited liability/i, severity: "high", explain: "Indemnity language can make you responsible for claims and legal costs. Breadth matters more than the heading.", ask: "Is my indemnity capped, and does it cover the company's own negligence?" },
];

export function analyzeContractDeterministic(text: string) {
  const raw = String(text ?? "");
  const clauses: { clause_type: string; severity: string; summary: string; raw_excerpt: string; metadata: { recommendation: string } }[] = [];
  for (const rule of CONTRACT_RISK_LEXICON) {
    const m = raw.match(new RegExp(`[^.\\n]{0,160}${rule.re.source}[^.\\n]{0,200}`, "i"));
    if (!m) continue;
    // Negated wording ("no escrow", "shall not deduct") is not a risk flag.
    if (/\b(no|not|never|without|none of)\b[^.\n]{0,40}$/i.test(m[0].slice(0, Math.max(0, m[0].search(rule.re))))) continue;
    let severity = rule.severity;
    const dollars = [...m[0].matchAll(/\$\s?([\d,]+)/g)].map((d) => parseFloat(d[1].replace(/,/g, "")));
    if (dollars.some((d) => d >= 5000) && severity === "medium") severity = "high";
    clauses.push({
      clause_type: rule.type, severity,
      summary: `${rule.label}: ${rule.explain}`,
      raw_excerpt: m[0].trim().slice(0, 2000),
      metadata: { recommendation: rule.ask },
    });
  }
  const weight: Record<string, number> = { info: 2, low: 5, medium: 10, high: 18, critical: 30 };
  const score = Math.min(100, clauses.reduce((s, c) => s + (weight[c.severity] ?? 5), 0));
  const tier = score >= 80 ? "severe" : score >= 60 ? "high" : score >= 40 ? "elevated" : score >= 20 ? "moderate" : "low";
  const flags = clauses.filter((c) => c.severity === "high" || c.severity === "critical").slice(0, 5)
    .map((c) => c.summary.split(":")[0]);
  const summary = clauses.length
    ? `Rule-based contract risk flags (not AI, not legal advice): found ${clauses.length} item${clauses.length === 1 ? "" : "s"} to review${flags.length ? `, including ${flags.join(", ")}` : ""}. Each flag quotes the exact contract wording with a question to ask before signing. Novel wording that avoids these keywords can be missed, so read the full contract.`
    : "Rule-based contract risk flags (not AI, not legal advice): no known risk keywords were found in the extracted text. That is not a clean bill of health. Novel wording can be missed, so read the full contract before signing.";
  return { risk_score: score, risk_tier: tier, plain_summary: summary, top_red_flags: flags, clauses };
}

export function rewriteClauseDeterministic(clauseText: string) {
  const raw = String(clauseText ?? "");
  const hit = CONTRACT_RISK_LEXICON.find((r) => r.re.test(raw));
  const dollars = [...raw.matchAll(/\$\s?([\d,]+(?:\.\d{2})?)/g)].map((d) => `$${d[1]}`);
  const percents = [...raw.matchAll(/(\d+(?:\.\d+)?)\s*%/g)].map((p) => `${p[1]}%`);
  const amounts = [...dollars, ...percents];
  return {
    plain_english: hit
      ? `This section appears to cover ${hit.label.toLowerCase()}. ${hit.explain}${amounts.length ? ` Amounts named in the clause: ${amounts.join(", ")}.` : ""} Read it against the full contract, because other sections may add conditions.`
      : `This clause does not match a known risk category in our rule list. ${amounts.length ? `It names these amounts: ${amounts.join(", ")}. ` : ""}Check who must do what, by when, and what happens if they do not. If any sentence is unclear, ask the company to explain it in writing.`,
    why_it_matters: hit
      ? "Clauses like this decide money held back, charged, or owed when something goes wrong or the agreement ends. The exact numbers and deadlines matter more than the heading."
      : "Even routine clauses can carry deadlines, fees, or obligations. Understanding it now is cheaper than disputing it after signing.",
    questions_to_ask: hit
      ? [hit.ask, "Can you show me a worked dollar example of this clause?", "Where does this appear on my settlement statement?"]
      : ["Can you explain this clause in writing with a dollar example?", "What happens if either side does not follow it?", "Does any other section change what this clause says?"],
    reminder: "This explanation is informational only and rule-based, not legal advice. HaulTrackerPro is not a law firm. Read the full contract and consider speaking with a qualified attorney before signing.",
  };
}

// ── Article outline (admin, replaces paid draft by default) ──────────
export function articleOutlineDeterministic(input: { topic: string; audience?: string; angle?: string; target_keyword?: string; related_links?: string[] }) {
  const topic = String(input.topic ?? "Trucking topic").trim();
  const slug = topic.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  const sections = [
    `What ${topic.toLowerCase()} means for ${input.audience || "owner-operators"}`,
    "The numbers to check before you decide",
    "Common mistakes that cost drivers money",
    "A step-by-step way to handle it",
    "When to get professional help",
  ];
  return {
    title: topic, slug,
    seo_title: topic.slice(0, 60),
    meta_description: `Practical guide to ${topic.toLowerCase()} for truck drivers: numbers to check, mistakes to avoid, and next steps.`.slice(0, 160),
    excerpt: `Outline for ${topic}. Expand each section into finished prose before publishing.`,
    content: [`# ${topic}`, "", input.angle ? `Angle: ${input.angle}` : "", input.target_keyword ? `Target keyword: ${input.target_keyword}` : "",
      ...sections.flatMap((s) => [`## ${s}`, "", "Write this section in finished prose with a worked example.", ""]),
      ...(input.related_links?.length ? ["## Related reading", ...input.related_links.map((l) => `- ${l}`)] : [])].join("\n"),
    faq_items: [{ q: `What should drivers know about ${topic.toLowerCase()}?`, a: "Answer in finished prose before publishing." }],
    suggested_internal_links: (input.related_links ?? []).filter((l) => l.startsWith("/")).map((l) => ({ label: l, path: l })),
    disclaimer: "Educational information only. HaulTrackerPro is not a CPA, attorney, or financial advisor.",
  };
}
