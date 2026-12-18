// Drop-a-load-in-group — deterministic parser + review card (no paid AI).
//
// A dispatcher drops load text in a driver-mapped Telegram group, either with
// the explicit `/load` command or as a strongly-signalled dispatch message.
// This module only PARSES and RENDERS. It never creates a load: the database
// RPCs own binding/driver resolution, authorization, duplicate protection and
// the confirm-before-post state machine. Nothing here trusts chat text as
// identity or authority.
//
// Runtime-neutral: no env, no network, no database, no external libraries.

export const DROP_LOAD_ENABLED = true as const;
export const DROP_LOAD_CALLBACK_PREFIX = "l1:";
const CALLBACK_PATTERN = /^l1:(c|e|x|u):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const DROP_LOAD_MAX_TEXT = 4000;

export type DropLoadAction = "confirm" | "edit" | "cancel" | "undo";
/** Locked Batch A: a confirmed load can be undone for 10 minutes. */
export const DROP_LOAD_UNDO_WINDOW_MINUTES = 10;

export interface ParsedDropLoad {
  pickup_location: string | null;
  dropoff_location: string | null;
  pickup_date: string | null; // YYYY-MM-DD
  delivery_date: string | null;
  pickup_time: string | null; // HH:MM 24h, display/notes only
  delivery_time: string | null;
  load_reference: string | null;
  equipment: string | null;
  loaded_miles: number | null;
  deadhead_miles: number | null;
  total_miles: number | null;
  flat_rate_amount: number | null;
  rate_per_mile: number | null;
  /** Agreed pay in dollars, cents-exact, derived deterministically. */
  estimated_pay: number | null;
  pay_model: "flat_rate" | "loaded_miles_only" | "total_miles" | null;
  missing: string[];
  warnings: string[];
  /** Strong-signal score used by the ambient-format detector. */
  signal_score: number;
}

const US_STATES = new Set([
  "AL","AK","AZ","AR","CA","CO","CT","DE","FL","GA","HI","ID","IL","IN","IA","KS","KY","LA","ME","MD","MA","MI","MN","MS","MO","MT","NE","NV","NH","NJ","NM","NY","NC","ND","OH","OK","OR","PA","RI","SC","SD","TN","TX","UT","VT","VA","WA","WV","WI","WY","DC",
]);

const EQUIPMENT: Array<[RegExp, string]> = [
  [/\bdry\s*van\b/i, "Dry Van"],
  [/\breefer\b|\brefrigerated\b/i, "Reefer"],
  [/\bstep\s*deck\b/i, "Step Deck"],
  [/\bflat\s*bed\b|\bflatbed\b/i, "Flatbed"],
  [/\bpower\s*only\b/i, "Power Only"],
  [/\bbox\s*truck\b/i, "Box Truck"],
  [/\bsprinter\b/i, "Sprinter"],
  [/\bhot\s*shot\b|\bhotshot\b/i, "Hotshot"],
  [/\bconestoga\b/i, "Conestoga"],
  [/\brgn\b/i, "RGN"],
  [/\btanker\b/i, "Tanker"],
  [/\bcurtain\s*(?:side|van)?\b/i, "Curtain Side"],
  [/\b53\s*(?:'|ft|foot)?\s*(?:van|dry)?\b/i, "53' Van"],
];

function normalize(text: string): string {
  let out = text;
  try { out = out.normalize("NFKC"); } catch { /* keep raw */ }
  return out
    .replace(/[​-‏‪-‮⁠﻿­]/g, "")
    .replace(/[   -   　]/g, " ")
    .replace(/[🚛🚚📦📍📌🔹▪️•·]/g, " ");
}

function titleCity(raw: string): string {
  return raw.trim().replace(/\s+/g, " ").toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(/\bMc([a-z])/g, (_m, c: string) => `Mc${c.toUpperCase()}`)
    .replace(/\bSt\b/g, "St").replace(/\bFt\b/g, "Ft");
}

/** Find "City, ST" (or "City ST 12345") in a segment. Returns "City, ST". */
function cityStateIn(segment: string): string | null {
  const re = /([A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*){0,3})\s*,\s*([A-Za-z]{2})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(segment)) !== null) {
    const state = m[2].toUpperCase();
    if (!US_STATES.has(state)) continue;
    // Trim leading label words accidentally captured ("Pickup Dallas").
    let city = m[1].trim();
    city = city.replace(/^(?:pick\s*up|pickup|pu|delivery|deliver|del|drop\s*off|dropoff|drop|origin|destination|from|to|at|in|near|load|shipper|receiver|consignee)\s+/i, "");
    if (city.length < 2) continue;
    return `${titleCity(city)}, ${state}`;
  }
  const zip = /([A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*){0,3})\s+([A-Za-z]{2})\s+\d{5}(?:-\d{4})?\b/g;
  while ((m = zip.exec(segment)) !== null) {
    const state = m[2].toUpperCase();
    if (!US_STATES.has(state)) continue;
    let city = m[1].trim().replace(/^(?:pick\s*up|pickup|pu|delivery|deliver|del|drop|origin|destination|from|to|at|in)\s+/i, "");
    if (city.length < 2) continue;
    return `${titleCity(city)}, ${state}`;
  }
  return null;
}

function validDate(y: number, mo: number, d: number): string | null {
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2020 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

const MONTHS: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4,
  may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9,
  september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

interface FoundDate { date: string; index: number; raw: string }

function findDates(text: string, now: Date): FoundDate[] {
  const found: FoundDate[] = [];
  const push = (date: string | null, index: number, raw: string) => {
    if (date) found.push({ date, index, raw });
  };
  let m: RegExpExecArray | null;
  const iso = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/g;
  while ((m = iso.exec(text)) !== null) push(validDate(+m[1], +m[2], +m[3]), m.index, m[0]);
  const slash = /\b(\d{1,2})[/](\d{1,2})(?:[/](\d{2,4}))?\b/g;
  while ((m = slash.exec(text)) !== null) {
    let y = m[3] ? +m[3] : now.getFullYear();
    if (y < 100) y += 2000;
    let date = validDate(y, +m[1], +m[2]);
    // A bare MM/DD far in the past almost always means next year (Dec -> Jan).
    if (date && !m[3]) {
      const today = validDate(now.getFullYear(), now.getMonth() + 1, now.getDate());
      if (today && date < today) {
        const diffDays = (Date.parse(today) - Date.parse(date)) / 86400000;
        if (diffDays > 60) date = validDate(y + 1, +m[1], +m[2]);
      }
    }
    push(date, m.index, m[0]);
  }
  const named = /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(20\d{2}))?\b/gi;
  while ((m = named.exec(text)) !== null) {
    const y = m[3] ? +m[3] : now.getFullYear();
    push(validDate(y, MONTHS[m[1].toLowerCase().replace(".", "")] ?? 0, +m[2]), m.index, m[0]);
  }
  return found.sort((a, b) => a.index - b.index);
}

function timeIn(segment: string): string | null {
  const m = /\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i.exec(segment)
    ?? /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(segment);
  if (!m) return null;
  let h = +m[1];
  const min = m[2] ? +m[2] : 0;
  const ap = (m[3] ?? "").toLowerCase();
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

function money(raw: string): number {
  return Math.round(parseFloat(raw.replace(/[$,]/g, "")) * 100) / 100;
}

/** `/load` or `/load@HaulTrackerBot` plus the dispatch text (may be multiline). */
export function extractDropLoadCommand(text: unknown): string | null {
  if (typeof text !== "string") return null;
  const m = /^\/load(?:@HaulTrackerBot)?(?:\s+([\s\S]*))?$/i.exec(text.trim());
  if (!m) return null;
  return (m[1] ?? "").trim();
}

export function isDropLoadCallbackData(data: unknown): boolean {
  return typeof data === "string" && data.startsWith(DROP_LOAD_CALLBACK_PREFIX);
}

export function composeDropLoadData(action: DropLoadAction, proposalId: string): string | null {
  if (!UUID.test(proposalId)) return null;
  const letter = action === "confirm" ? "c" : action === "edit" ? "e" : action === "undo" ? "u" : "x";
  const data = `${DROP_LOAD_CALLBACK_PREFIX}${letter}:${proposalId}`;
  return new TextEncoder().encode(data).length <= 64 ? data : null;
}

export function parseDropLoadData(data: unknown): { action: DropLoadAction; proposalId: string } | null {
  if (typeof data !== "string" || data.length > 64) return null;
  const m = CALLBACK_PATTERN.exec(data);
  if (!m || !UUID.test(m[2])) return null;
  return {
    action: m[1] === "c" ? "confirm" : m[1] === "e" ? "edit" : m[1] === "u" ? "undo" : "cancel",
    proposalId: m[2],
  };
}

export function parseDropLoadText(rawText: string, options: { now?: Date } = {}): ParsedDropLoad {
  const now = options.now ?? new Date();
  const text = normalize(typeof rawText === "string" ? rawText : "").slice(0, DROP_LOAD_MAX_TEXT);
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const warnings: string[] = [];
  let score = 0;

  // ── Locations ──────────────────────────────────────────────────────────
  // Label segments work inline ("PU Houston, TX 12/20 DEL Memphis, TN") and
  // per line ("Pickup: Dallas, TX"). A segment runs to the next label or
  // newline; a facility line before the city line is covered by also looking
  // at the following line when the segment itself has no city/state.
  let pickup: string | null = null;
  let dropoff: string | null = null;
  let pickupSegment = "";
  let dropSegment = "";
  const labelRe = /(?:\b(?:pick\s*up|pickup|origin|shipper|live\s*load|load\s*at)\b|\bPU\b)\s*(?:date|appt|appointment)?\s*[:\-]?\s*|(?:\b(?:delivery|deliver|drop\s*off|dropoff|destination|receiver|consignee|unload)\b|\bDEL\b|\bdrop\b\s*[:\-])\s*(?:date|appt|appointment)?\s*[:\-]?\s*/gi;
  const labelHits: Array<{ kind: "pickup" | "drop"; start: number; end: number }> = [];
  let lm: RegExpExecArray | null;
  while ((lm = labelRe.exec(text)) !== null) {
    const raw = lm[0].toLowerCase();
    const kind = /delivery|deliver|drop|destination|receiver|consignee|unload|^del\b/.test(raw.trim()) ? "drop" : "pickup";
    labelHits.push({ kind, start: lm.index, end: lm.index + lm[0].length });
    if (labelHits.length > 12) break;
  }
  for (let i = 0; i < labelHits.length; i++) {
    const hit = labelHits[i];
    const segEnd = Math.min(
      labelHits[i + 1]?.start ?? text.length,
      hit.end + 160,
    );
    let segment = text.slice(hit.end, segEnd);
    const newlineAt = segment.indexOf("\n");
    const firstLine = newlineAt >= 0 ? segment.slice(0, newlineAt) : segment;
    const city = cityStateIn(firstLine) ?? cityStateIn(segment);
    if (hit.kind === "pickup" && !pickup) {
      pickupSegment = segment;
      pickup = city;
      if (pickup) score += 1;
    } else if (hit.kind === "drop" && !dropoff) {
      dropSegment = segment;
      dropoff = city;
      if (dropoff) score += 1;
    }
  }
  if (!pickup || !dropoff) {
    // Lane forms: "Dallas, TX -> Atlanta, GA", "Dallas, TX to Atlanta, GA",
    // "from Dallas, TX to Atlanta, GA", "Dallas, TX - Atlanta, GA".
    const lane = /([A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*){0,3}\s*,\s*[A-Za-z]{2})\s*(?:->|\u2192|=>|\u2014|\u2013|\bto\b|-)\s*([A-Za-z][A-Za-z.'-]*(?:\s+[A-Za-z][A-Za-z.'-]*){0,3}\s*,\s*[A-Za-z]{2})/i.exec(text);
    if (lane) {
      pickup = pickup ?? cityStateIn(lane[1]);
      dropoff = dropoff ?? cityStateIn(lane[2]);
    }
  }
  if (pickup && dropoff) score += 2;

  // ── Dates / times ──────────────────────────────────────────────────────
  const dates = findDates(text, now);
  let pickupDate: string | null = pickupSegment ? findDates(pickupSegment, now)[0]?.date ?? null : null;
  let deliveryDate: string | null = dropSegment ? findDates(dropSegment, now)[0]?.date ?? null : null;
  if (!pickupDate && dates.length > 0) pickupDate = dates[0].date;
  if (!deliveryDate && dates.length > 1) {
    const second = dates.find((d) => d.date !== pickupDate) ?? dates[1];
    if (second && second.date !== pickupDate) deliveryDate = second.date;
  }
  if (pickupDate) score += 1;
  if (deliveryDate && pickupDate && deliveryDate < pickupDate) {
    warnings.push("Delivery date is before pickup date. Check the dates.");
  }
  const pickupTime = pickupSegment ? timeIn(pickupSegment) : null;
  const deliveryTime = dropSegment ? timeIn(dropSegment) : null;

  // ── Reference ──────────────────────────────────────────────────────────
  let reference: string | null = null;
  const refMatch = /\b(?:load|trip|ref(?:erence)?|bol|order|confirmation|conf)\s*(?:#|no\.?|number|id)?\s*[:#]?\s*([A-Za-z0-9][A-Za-z0-9-]{2,23})\b/i.exec(text);
  if (refMatch) {
    const candidate = refMatch[1].toUpperCase();
    if (/\d/.test(candidate) && !/^\d{1,2}[/-]\d{1,2}/.test(candidate)) {
      reference = candidate;
      score += 2;
    }
  }

  // ── Miles ──────────────────────────────────────────────────────────────
  let loaded: number | null = null;
  let deadhead: number | null = null;
  let total: number | null = null;
  const mileRe = /([\d,]+(?:\.\d+)?)\s*(?:mi|miles?)\b/gi;
  let mm: RegExpExecArray | null;
  const bareMiles: number[] = [];
  while ((mm = mileRe.exec(text)) !== null) {
    const value = parseFloat(mm[1].replace(/,/g, ""));
    if (!Number.isFinite(value) || value <= 0 || value > 100000) continue;
    const before = text.slice(Math.max(0, mm.index - 32), mm.index).toLowerCase();
    if (/\b(?:dh|dead\s*head|deadhead|empty)\b/.test(before)) deadhead = deadhead ?? value;
    else if (/\btotal\b/.test(before)) total = total ?? value;
    else if (/\b(?:loaded|line\s*haul|linehaul|trip|route|distance)\b/.test(before)) loaded = loaded ?? value;
    else bareMiles.push(value);
  }
  const qualified = /([\d,]+(?:\.\d+)?)\s+(loaded|dead\s*head|deadhead|dh|empty|total)\s*(?:mi|miles?)\b/gi;
  let qm: RegExpExecArray | null;
  while ((qm = qualified.exec(text)) !== null) {
    const value = parseFloat(qm[1].replace(/,/g, ""));
    if (!Number.isFinite(value) || value <= 0 || value > 100000) continue;
    const kind = qm[2].toLowerCase();
    if (kind === "loaded") loaded = loaded ?? value;
    else if (kind === "total") total = total ?? value;
    else deadhead = deadhead ?? value;
  }
  if (deadhead === null) {
    const dh = /\b(?:dh|dead\s*head|deadhead|empty)\s*[:\-]?\s*([\d,]+(?:\.\d+)?)\b/i.exec(text);
    if (dh) {
      const value = parseFloat(dh[1].replace(/,/g, ""));
      if (value > 0 && value <= 100000) deadhead = value;
    }
  }
  if (loaded === null && bareMiles.length > 0) loaded = bareMiles[0];
  if (total === null && loaded !== null && deadhead !== null) total = loaded + deadhead;
  if (loaded !== null || total !== null) score += 1;
  if (loaded !== null && deadhead !== null && total !== null
      && Math.abs(total - (loaded + deadhead)) > 2) {
    warnings.push("Total miles do not match loaded + deadhead miles.");
  }

  // ── Pay ────────────────────────────────────────────────────────────────
  let ratePerMile: number | null = null;
  const rpm = /\$\s*([\d,]+(?:\.\d{1,4})?)\s*(?:\/\s*(?:mi|mile)|per\s+mile|rpm\b)/i.exec(text)
    ?? /\b([\d]+(?:\.\d{1,4})?)\s*(?:\/\s*(?:mi|mile)|per\s+mile|rpm\b)/i.exec(text);
  if (rpm) {
    const v = parseFloat(rpm[1].replace(/,/g, ""));
    if (v > 0 && v <= 100) ratePerMile = Math.round(v * 10000) / 10000;
  }
  let flat: number | null = null;
  const labeledMoney = /\b(?:rate|pay|flat(?:\s*rate)?|total|gross|agreed|line\s*haul|linehaul|amount|price)\b[^$\n]{0,24}\$\s*([\d,]+(?:\.\d{1,2})?)/i.exec(text);
  const anyMoney = /\$\s*([\d,]+(?:\.\d{1,2})?)/g;
  const moneyValues: number[] = [];
  let am: RegExpExecArray | null;
  while ((am = anyMoney.exec(text)) !== null) {
    const v = money(am[1]);
    // Skip the per-mile figure itself and small accessorial-looking amounts
    // when a larger load amount is present.
    if (ratePerMile !== null && Math.abs(v - ratePerMile) < 0.0001) continue;
    if (v >= 50 && v <= 1000000) moneyValues.push(v);
  }
  if (labeledMoney) {
    const v = money(labeledMoney[1]);
    if (v >= 50 && (ratePerMile === null || Math.abs(v - ratePerMile) >= 0.0001)) flat = v;
  }
  if (flat === null && moneyValues.length > 0) flat = Math.max(...moneyValues);
  if (flat !== null || ratePerMile !== null) score += 2;
  if (flat !== null && ratePerMile !== null) {
    warnings.push("Both a flat amount and a per-mile rate were found. The flat amount is used as agreed pay.");
  }

  // ── Equipment ──────────────────────────────────────────────────────────
  let equipment: string | null = null;
  const equipLabel = /\b(?:equipment|trailer|equip)\s*[:\-]\s*([A-Za-z0-9' -]{2,30})/i.exec(text);
  if (equipLabel) {
    const raw = equipLabel[1].trim().replace(/\s+/g, " ");
    equipment = EQUIPMENT.find(([re]) => re.test(raw))?.[1] ?? titleCity(raw).slice(0, 40);
  } else {
    equipment = EQUIPMENT.find(([re]) => re.test(text))?.[1] ?? null;
  }
  if (equipment) score += 1;
  if (/\b(?:load|dispatch|rate\s*con(?:firmation)?|pickup|delivery)\b/i.test(text)) score += 1;

  // ── Agreed pay + missing ───────────────────────────────────────────────
  let payModel: ParsedDropLoad["pay_model"] = null;
  let estimated: number | null = null;
  if (flat !== null) {
    payModel = "flat_rate";
    estimated = flat;
  } else if (ratePerMile !== null && loaded !== null) {
    payModel = "loaded_miles_only";
    estimated = Math.round(loaded * ratePerMile * 100) / 100;
  } else if (ratePerMile !== null && total !== null) {
    payModel = "total_miles";
    estimated = Math.round(total * ratePerMile * 100) / 100;
  }

  const missing: string[] = [];
  if (!pickup) missing.push("pickup city/state");
  if (!dropoff) missing.push("delivery city/state");
  if (!pickupDate) missing.push("pickup date");
  if (!reference) missing.push("load reference (for example Load #ABC123)");
  if (estimated === null) {
    missing.push(ratePerMile !== null
      ? "miles (needed with a per-mile rate) or a flat agreed amount"
      : "agreed pay (flat amount or per-mile rate with miles)");
  }

  return {
    pickup_location: pickup,
    dropoff_location: dropoff,
    pickup_date: pickupDate,
    delivery_date: deliveryDate,
    pickup_time: pickupTime,
    delivery_time: deliveryTime,
    load_reference: reference,
    equipment,
    loaded_miles: loaded,
    deadhead_miles: deadhead,
    total_miles: total,
    flat_rate_amount: flat,
    rate_per_mile: ratePerMile,
    estimated_pay: estimated,
    pay_model: payModel,
    missing,
    warnings,
    signal_score: score,
  };
}

/**
 * Ambient (no /load command) detection. Deliberately strict so normal group
 * chat never triggers a review card: a full lane (both city/state) plus money
 * or a labelled reference, plus enough supporting signals, is required.
 * Status reports (/delivered REF) and questions are never dispatch drops.
 */
export function isDetectedDispatchFormat(rawText: string, options: { now?: Date } = {}): boolean {
  if (typeof rawText !== "string") return false;
  const text = rawText.trim();
  if (text.length < 20 || text.length > DROP_LOAD_MAX_TEXT) return false;
  if (text.startsWith("/")) return false;
  if (/^\s*(?:hi|hey|hello|thanks|thank you|ok|okay|yes|no)\b/i.test(text) && text.length < 80) return false;
  const parsed = parseDropLoadText(text, options);
  if (!parsed.pickup_location || !parsed.dropoff_location) return false;
  if (parsed.flat_rate_amount === null && parsed.rate_per_mile === null
      && parsed.load_reference === null) return false;
  return parsed.signal_score >= 6;
}

function fmtMoney(v: number): string {
  return `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Bounded review card. Only parsed fields are echoed, never raw group text. */
export function composeDropLoadReviewCard(input: {
  parsed: ParsedDropLoad;
  driverName: string | null;
}): string {
  const p = input.parsed;
  const lines: string[] = [];
  lines.push("Load review — nothing is saved yet.");
  if (input.driverName) lines.push(`Driver: ${input.driverName}`);
  lines.push(`Pickup: ${p.pickup_location ?? "missing"}${p.pickup_date ? ` · ${p.pickup_date}` : ""}${p.pickup_time ? ` ${p.pickup_time}` : ""}`);
  lines.push(`Delivery: ${p.dropoff_location ?? "missing"}${p.delivery_date ? ` · ${p.delivery_date}` : ""}${p.delivery_time ? ` ${p.delivery_time}` : ""}`);
  if (p.load_reference) lines.push(`Load ref: ${p.load_reference}`);
  const miles: string[] = [];
  if (p.loaded_miles !== null) miles.push(`${p.loaded_miles} loaded mi`);
  if (p.deadhead_miles !== null) miles.push(`${p.deadhead_miles} DH mi`);
  if (p.total_miles !== null) miles.push(`${p.total_miles} total mi`);
  if (miles.length) lines.push(`Miles: ${miles.join(" · ")}`);
  if (p.equipment) lines.push(`Equipment: ${p.equipment}`);
  if (p.estimated_pay !== null) {
    const basis = p.pay_model === "flat_rate"
      ? "flat"
      : p.rate_per_mile !== null ? `$${p.rate_per_mile}/mi` : "";
    lines.push(`Agreed pay: ${fmtMoney(p.estimated_pay)}${basis ? ` (${basis})` : ""}`);
  }
  for (const w of p.warnings) lines.push(`Check: ${w}`);
  if (p.missing.length > 0) {
    lines.push(`Missing: ${p.missing.join("; ")}.`);
    lines.push("Tap Edit, then resend the corrected load with /load. Confirm will not save until the missing fields are present.");
  } else {
    lines.push("An authorized dispatcher must tap Confirm within 30 minutes. Edit resends a corrected /load; Cancel discards this review.");
  }
  return lines.join("\n").slice(0, 1500);
}

export function dropLoadUndoButtons(proposalId: string): Array<Array<{ text: string; callbackData: string }>> | null {
  const undo = composeDropLoadData("undo", proposalId);
  if (!undo) return null;
  return [[{ text: `↩️ Undo (10 min)`, callbackData: undo }]];
}

export function dropLoadReviewButtons(proposalId: string): Array<Array<{ text: string; callbackData: string }>> | null {
  const confirm = composeDropLoadData("confirm", proposalId);
  const edit = composeDropLoadData("edit", proposalId);
  const cancel = composeDropLoadData("cancel", proposalId);
  if (!confirm || !edit || !cancel) return null;
  return [[
    { text: "✅ Confirm Load", callbackData: confirm },
    { text: "✏️ Edit", callbackData: edit },
    { text: "✖️ Cancel", callbackData: cancel },
  ]];
}

export type DropLoadIntakeResultCode =
  | "drop_load_proposed"
  | "drop_load_unmapped"
  | "drop_load_duplicate"
  | "drop_load_invalid";
export type DropLoadActionResultCode =
  | "drop_load_confirmed"
  | "drop_load_cancelled"
  | "drop_load_edit"
  | "drop_load_already_handled"
  | "drop_load_expired"
  | "drop_load_denied"
  | "drop_load_incomplete"
  | "drop_load_duplicate"
  | "drop_load_undone"
  | "drop_load_undo_expired"
  | "drop_load_invalid";
export type DropLoadResultCode = DropLoadIntakeResultCode | DropLoadActionResultCode;

export const DROP_LOAD_RESULT_CODES: readonly DropLoadResultCode[] = [
  "drop_load_proposed", "drop_load_unmapped", "drop_load_duplicate", "drop_load_invalid",
  "drop_load_confirmed", "drop_load_cancelled", "drop_load_edit",
  "drop_load_already_handled", "drop_load_expired", "drop_load_denied",
  "drop_load_incomplete", "drop_load_duplicate", "drop_load_undone", "drop_load_undo_expired",
];

export const DROP_LOAD_ANSWERS: Record<DropLoadResultCode, string> = {
  drop_load_proposed: "Load review posted. Nothing is saved until an authorized dispatcher confirms.",
  drop_load_unmapped: "This group is not connected to a driver yet. Connect it for a driver in Recruiter Settings, then drop the load again. No load was created.",
  drop_load_duplicate: "That load is already on the driver's board or already in review. No duplicate was created.",
  drop_load_invalid: "That load could not be read. Send it as /load plus pickup, delivery, date, load ref and agreed pay. No load was created.",
  drop_load_confirmed: "Confirmed. The load is on the driver's board as pending.",
  drop_load_cancelled: "Cancelled. No load was created.",
  drop_load_edit: "Edit: resend the corrected load in this group starting with /load. The new review replaces this one when you cancel it, or just confirm the new card. Nothing is saved yet.",
  drop_load_already_handled: "This load review was already handled.",
  drop_load_expired: "This load review expired. Drop the load again with /load. No load was created.",
  drop_load_denied: "You are not authorized to confirm loads for this driver. No load was created.",
  drop_load_incomplete: "This review is missing required fields. Tap Edit and resend the corrected load with /load. No load was created.",
  drop_load_undone: "Undone. The confirmed load was cancelled and the audit log keeps the record.",
  drop_load_undo_expired: "The 10-minute undo window has passed, or the load already moved. Cancel it from Dispatch if needed.",
};
