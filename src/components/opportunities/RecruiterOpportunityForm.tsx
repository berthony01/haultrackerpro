// Phase 1O-A — Free-text-first, four-stage recruiter opportunity authoring.
//
// Reconstructs the recruiter authoring experience into four progressively
// disclosed stages (Write & Extract, Essentials, Optional Details, Review &
// Publish). Persistence semantics, canonical calculations, mutations, and
// publication-readiness rules are unchanged — only the authoring UX and the
// Review composition are new.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from '@/components/ui/accordion';
import {
  ArrowLeft, ArrowRight, Save, Send, Sparkles, Plus, Trash2, AlertTriangle,
  CheckCircle2, Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useRecruiterOpportunities,
  type Opportunity,
  type OpportunityInsert,
  type OpportunityUpdate,
} from '@/hooks/opportunities/useRecruiterOpportunities';
import { useRecruiterProfile } from '@/hooks/opportunities/useRecruiterProfile';

import {
  AUTHORING_CDL_CLASS_VALUES,
  buildOpportunityPersistencePayload,
  EMPTY_AUTHORING_STATE,
  normalizeAuthoringCdlClass,
  normalizeAuthoringEndorsements,
  normalizeOpportunityForAuthoring,
  projectLegacyDriverType,
  projectLegacyPayModel,
  ROUTE_TYPE_VALUES,
  TRAILER_TYPE_VALUES,
  validateOpportunityReadiness,
  type CanonicalAuthoringMixedComponent,
  type CanonicalEmploymentModel,
  type CanonicalOpportunityAuthoringState,
  type CanonicalPayModel,
  type CanonicalTeamConfiguration,
  type EscrowRequiredState,
  type OpportunityPersistencePayload,
  type RecurringFrequency,
  type YesNoUnknown,
} from '@/lib/opportunities/opportunityCanonical';
import { payTransparencyBlockers } from '@/lib/recruiterTrust';
import { formatCpmRate } from '@/lib/opportunities/cpmDisplay';
import {
  PasteOpportunityDialog,
  extractOpportunityFromText,
  type ExtractedOpportunity,
} from './PasteOpportunityDialog';
import { RecruiterReadinessDialog } from './RecruiterReadinessDialog';
import { resolveRecruiterReadiness } from '@/lib/opportunities/resolveRecruiterReadiness';


interface Props {
  initial?: Opportunity | null;
  /** Phase 1R-E1 — canonical active-opportunity ceiling, supplied by the manager. */
  activeOpportunityLimit?: number | null;
  isAtActiveOpportunityLimit?: boolean;
  activeOpportunityLimitMessage?: string | null;
  onBack: () => void;
  onSaved: () => void;
  /**
   * Phase RC-1D — optional externally supplied STAFF controller. When present
   * the exported wrapper renders the shared core directly and NO owner hook
   * (recruiter profile, readiness self-heal, billing) is ever mounted.
   */
  staffController?: RecruiterOpportunityStaffController | null;
  /**
   * Phase RB-3B-B — optional Telegram Quick Post draft edit mode. When present
   * the form edits the bot draft ONLY: no opportunity is created or updated,
   * publishing is unavailable, and Save Changes writes the canonical payload
   * back to the draft through the actor-scoped RPC.
   */
  telegramDraftMode?: RecruiterOpportunityTelegramDraftMode | null;
}

/** Phase RB-3B-B — Telegram draft edit contract supplied by the manager. */
export interface RecruiterOpportunityTelegramDraftMode {
  draftId: string;
  isSaving: boolean;
  onSaveChanges: (payload: OpportunityPersistencePayload) => void | Promise<void>;
}

/** Phase RC-1D — staff authoring controller supplied by the staff manager. */
export interface RecruiterOpportunityStaffController {
  recruiterId: string;
  companyName: string | null;
  isPending: boolean;
  permissions: {
    canCreate: boolean;
    canEdit: boolean;
    canChangeStatus: boolean;
  };
  create: (
    payload: OpportunityInsert,
    handlers: { onSuccess: () => void; onError: (e: Error) => void },
  ) => void;
  update: (
    id: string,
    payload: OpportunityUpdate,
    handlers: { onSuccess: () => void; onError: (e: Error) => void },
  ) => void;
}

/**
 * Phase RC-1D — pure staff permission matrix for a save attempt.
 *
 * New draft            => create
 * New publish          => create + change_status
 * Existing, no status  => edit
 * Existing w/ status   => edit + change_status
 */
export function staffCanSubmitOpportunity(args: {
  isExisting: boolean;
  currentStatus: string | null;
  mode: 'draft' | 'publish';
  permissions: { canCreate: boolean; canEdit: boolean; canChangeStatus: boolean };
}): boolean {
  const { isExisting, currentStatus, mode, permissions } = args;
  if (!isExisting) {
    if (!permissions.canCreate) return false;
    return mode === 'draft' ? true : permissions.canChangeStatus;
  }
  if (!permissions.canEdit) return false;
  const targetStatus = mode === 'publish' ? 'active' : 'draft';
  const statusChanges = currentStatus !== targetStatus;
  return statusChanges ? permissions.canChangeStatus : true;
}

const STAFF_PERMISSION_MESSAGE =
  'You do not have permission to perform this action in this workspace.';



const EMPLOYMENT_OPTIONS: Array<{ value: CanonicalEmploymentModel; label: string }> = [
  { value: 'company_driver', label: 'W-2 Company Driver' },
  { value: 'contractor_1099', label: '1099 Contractor' },
  { value: 'owner_operator', label: 'Owner-Operator' },
  { value: 'lease_purchase', label: 'Lease Purchase' },
];
const TEAM_OPTIONS: Array<{ value: CanonicalTeamConfiguration; label: string }> = [
  { value: 'solo', label: 'Solo' },
  { value: 'team', label: 'Team' },
  { value: 'solo_or_team', label: 'Solo or Team' },
];
const PAY_OPTIONS: Array<{ value: CanonicalPayModel; label: string }> = [
  { value: 'cpm', label: 'CPM' },
  { value: 'percentage', label: 'Percentage' },
  { value: 'flat_weekly', label: 'Flat Weekly' },
  { value: 'salary', label: 'Salary' },
  { value: 'mixed', label: 'Mixed' },
  { value: 'other', label: 'Other' },
];
const FREQ_OPTIONS: Array<{ value: RecurringFrequency; label: string }> = [
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'annual', label: 'Annual' },
];
const FUEL_PAID_BY = ['Company', 'Driver', 'Split', 'Not Disclosed'];

/**
 * Fixed set of 48 contiguous US state codes. Excludes AK, HI, DC, and all
 * territories per the Phase 1O-A Hiring Coverage contract.
 */
export const LOWER_48_STATE_CODES: readonly string[] = [
  'AL','AR','AZ','CA','CO','CT','DE','FL','GA','IA',
  'ID','IL','IN','KS','KY','LA','MA','MD','ME','MI',
  'MN','MO','MS','MT','NC','ND','NE','NH','NJ','NM',
  'NV','NY','OH','OK','OR','PA','RI','SC','SD','TN',
  'TX','UT','VA','VT','WA','WI','WV','WY',
] as const;

const LOWER_48_SET = new Set(LOWER_48_STATE_CODES);

export type HiringCoverageMode = 'nationwide' | 'selected' | 'local';

export function inferHiringCoverageMode(state: CanonicalOpportunityAuthoringState): HiringCoverageMode {
  const hs = state.hiring_states;
  if (
    hs.length === LOWER_48_STATE_CODES.length &&
    hs.every((c) => LOWER_48_SET.has(c))
  ) {
    return 'nationwide';
  }
  if (hs.length >= 1) return 'selected';
  return 'local';
}

function applyCoverageMode(
  s: CanonicalOpportunityAuthoringState,
  mode: HiringCoverageMode,
): CanonicalOpportunityAuthoringState {
  if (mode === 'nationwide') {
    return { ...s, hiring_states: [...LOWER_48_STATE_CODES], hiring_city: '', hiring_state: '' };
  }
  if (mode === 'selected') {
    const prior = inferHiringCoverageMode(s);
    return {
      ...s,
      hiring_city: '',
      hiring_state: '',
      hiring_states: prior === 'nationwide' ? [] : s.hiring_states,
    };
  }
  return { ...s, hiring_states: [] };
}

type StageKey = 'write' | 'essentials' | 'optional' | 'review';
const STAGES: Array<{ key: StageKey; label: string }> = [
  { key: 'write', label: 'Write & Extract' },
  { key: 'essentials', label: 'Essentials' },
  { key: 'optional', label: 'Optional Details' },
  { key: 'review', label: 'Review & Publish' },
];

type State = CanonicalOpportunityAuthoringState;

/* ---------------- helpers to derive state changes ---------------- */

function applyEmploymentChange(state: State, next: CanonicalEmploymentModel): State {
  const isCompany = next === 'company_driver';
  const isCostBearing = next === 'contractor_1099' || next === 'owner_operator' || next === 'lease_purchase';
  const leaseRelevant = next === 'lease_purchase';
  return {
    ...state,
    employment_model: next,
    legacy_team_row: false,
    fuel_paid_by: isCompany ? '' : state.fuel_paid_by,
    insurance_amount: isCostBearing ? state.insurance_amount : '',
    insurance_frequency: isCostBearing ? state.insurance_frequency : null,
    maintenance_amount: isCostBearing ? state.maintenance_amount : '',
    maintenance_frequency: isCostBearing ? state.maintenance_frequency : null,
    other_cost_amount: isCostBearing ? state.other_cost_amount : '',
    other_cost_frequency: isCostBearing ? state.other_cost_frequency : null,
    escrow_required_state: isCostBearing ? state.escrow_required_state : 'unspecified',
    escrow_amount: isCostBearing ? state.escrow_amount : '',
    escrow_frequency: isCostBearing ? state.escrow_frequency : null,
    lease_amount: leaseRelevant ? state.lease_amount : '',
    lease_frequency: leaseRelevant ? state.lease_frequency : null,
  };
}

function applyPayModelChange(state: State, next: CanonicalPayModel): State {
  return {
    ...state,
    pay_model: next,
    cpm: next === 'cpm' ? state.cpm : '',
    percentage_rate: next === 'percentage' ? state.percentage_rate : '',
    percentage_basis_label: next === 'percentage' ? state.percentage_basis_label : '',
    percentage_weekly_revenue_basis: next === 'percentage' ? state.percentage_weekly_revenue_basis : '',
    flat_weekly_pay: next === 'flat_weekly' ? state.flat_weekly_pay : '',
    salary_amount: next === 'salary' ? state.salary_amount : '',
    salary_frequency: next === 'salary' ? state.salary_frequency : null,
    mixed_pay_components: next === 'mixed' ? state.mixed_pay_components : [],
    other_pay_method_label: next === 'other' ? state.other_pay_method_label : '',
    other_weekly_gross: next === 'other' ? state.other_weekly_gross : '',
  };
}

/* ---------------- structured qualification criteria (CF-1C-B) ---------------- */

/**
 * Recruiter-visible endorsement chips. `S` is deliberately absent — the Driver
 * Work Profile cannot record it, so it could never be matched.
 */
export const AUTHORING_ENDORSEMENT_OPTIONS: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'H', label: 'H — Hazmat' },
  { code: 'N', label: 'N — Tanker' },
  { code: 'X', label: 'X — Hazmat + Tanker' },
  { code: 'T', label: 'T — Doubles/Triples' },
  { code: 'P', label: 'P — Passenger' },
];

/**
 * Optional structured criteria HaulTracker can compare against Driver Work
 * Profiles. Purely presentational — nothing here blocks publication.
 */
function StructuredQualificationCriteria({
  state, set,
}: {
  state: State;
  set: <K extends keyof State>(k: K, v: State[K]) => void;
}) {
  const toggleEndorsement = (code: string) => {
    const on = state.required_endorsements.includes(code);
    const next = on
      ? state.required_endorsements.filter((c) => c !== code)
      : [...state.required_endorsements, code];
    set('required_endorsements', normalizeAuthoringEndorsements(next));
  };

  return (
    <div
      className="space-y-4 rounded-lg border border-border/60 bg-muted/20 p-4"
      data-testid="structured-qualification-criteria"
    >
      <div>
        <p className="text-xs font-black uppercase tracking-wider text-primary">
          Structured Criteria (optional)
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          HaulTracker compares these against Driver Work Profiles. Leave anything blank if you
          have no hard requirement. Every other rule belongs in Requirements below.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Field label="Minimum CDL experience (years)" helper="Blank means no structured minimum.">
          <Input
            type="number"
            min={0}
            step="0.5"
            inputMode="decimal"
            value={state.min_years_experience}
            onChange={(e) => set('min_years_experience', e.target.value)}
            placeholder="2"
            aria-label="Minimum CDL experience (years)"
            data-testid="criteria-min-years"
          />
        </Field>
        <Field label="Required CDL class">
          <Select
            value={state.required_cdl_class || 'none'}
            onValueChange={(v) => set('required_cdl_class', v === 'none' ? '' : normalizeAuthoringCdlClass(v))}
          >
            <SelectTrigger aria-label="Required CDL class" data-testid="criteria-cdl-class">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None</SelectItem>
              {AUTHORING_CDL_CLASS_VALUES.map((c) => (
                <SelectItem key={c} value={c}>{`Class ${c}`}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <Field label="Required endorsements" helper="Select only endorsements a driver must already hold.">
        <div className="flex flex-wrap gap-2" data-testid="criteria-endorsements">
          {AUTHORING_ENDORSEMENT_OPTIONS.map((o) => {
            const on = state.required_endorsements.includes(o.code);
            return (
              <button
                key={o.code}
                type="button"
                onClick={() => toggleEndorsement(o.code)}
                aria-pressed={on}
                aria-label={`Required endorsement ${o.code}`}
                data-testid={`criteria-endorsement-${o.code}`}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  on
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-card text-muted-foreground border-border/60 hover:border-primary/40 hover:text-foreground'
                }`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
      </Field>
    </div>
  );
}

/* ---------------- paste merge ---------------- */

/**
 * Pure extractor merge. Extracted values only ever fill fields the recruiter
 * has left neutral; a recruiter-entered value is never overwritten. Nothing is
 * inferred locally from route/trailer/driver type, title, description, or the
 * free-text requirements.
 */
export function mergePasteIntoState(current: State, data: ExtractedOpportunity): State {
  const next = { ...current };
  const strFill = (key: keyof State, value?: string) => {
    if (typeof value !== 'string' || !value.trim()) return;
    const cur = next[key];
    if (typeof cur === 'string' && !cur.trim()) (next[key] as string) = value;
  };
  const numFill = (key: keyof State, value?: number) => {
    if (typeof value !== 'number' || !Number.isFinite(value)) return;
    if (next[key] === '') (next[key] as string) = String(value);
  };

  strFill('title', data.title);
  strFill('company_name', data.company_name);
  strFill('hiring_city', data.hiring_city);
  strFill('hiring_state', data.hiring_state);
  strFill('description', data.description);
  strFill('detention_pay', data.detention_pay);
  strFill('layover_pay', data.layover_pay);
  strFill('home_time', data.home_time);
  strFill('equipment_year', data.equipment_year);
  strFill('fuel_paid_by', data.fuel_paid_by);
  strFill('typical_lanes', data.typical_lanes);
  const requirements = data.requirements?.trim() ? data.requirements : data.benefits?.trim() ? data.benefits : undefined;
  strFill('requirements', requirements);

  if (Array.isArray(data.hiring_states) && data.hiring_states.length && next.hiring_states.length === 0) {
    next.hiring_states = [...data.hiring_states];
  }

  if (data.driver_type) {
    const proj = projectLegacyDriverType(data.driver_type);
    if (next.employment_model === 'unknown' && proj.employment_model !== 'unknown') {
      next.employment_model = proj.employment_model;
    }
    if (next.team_configuration === 'unspecified' && proj.team_configuration !== 'unspecified') {
      next.team_configuration = proj.team_configuration;
    }
  }
  if (data.route_type && !next.route_type) next.route_type = data.route_type;
  if (data.trailer_type && !next.trailer_type) next.trailer_type = data.trailer_type;

  if (data.pay_model && next.pay_model === 'unknown') {
    const pm = projectLegacyPayModel(data.pay_model);
    if (pm !== 'unknown') next.pay_model = pm;
  }

  numFill('cpm', data.cpm);
  numFill('percentage_rate', data.percentage_pay);
  numFill('flat_weekly_pay', data.flat_weekly_pay);
  numFill('recruiter_provided_weekly_gross', data.estimated_weekly_gross);
  numFill('estimated_weekly_miles', data.estimated_weekly_miles);
  numFill('estimated_loaded_miles', data.estimated_loaded_miles);
  numFill('estimated_deadhead_miles', data.estimated_deadhead_miles);
  numFill('sign_on_bonus', data.sign_on_bonus);
  numFill('insurance_amount', data.insurance_deductions);
  numFill('escrow_amount', data.escrow_amount);
  numFill('lease_amount', data.lease_payment);
  numFill('maintenance_amount', data.maintenance_deductions);
  numFill('other_cost_amount', data.other_deductions);

  if (typeof data.deadhead_paid === 'boolean' && next.deadhead_paid === 'unknown') {
    next.deadhead_paid = data.deadhead_paid ? 'yes' : 'no';
  }
  if (typeof data.forced_dispatch === 'boolean' && next.forced_dispatch === 'unknown') {
    next.forced_dispatch = data.forced_dispatch ? 'yes' : 'no';
  }
  if (typeof data.pets_allowed === 'boolean' && next.pets_allowed === 'unknown') {
    next.pets_allowed = data.pets_allowed ? 'yes' : 'no';
  }
  if (typeof data.riders_allowed === 'boolean' && next.riders_allowed === 'unknown') {
    next.riders_allowed = data.riders_allowed ? 'yes' : 'no';
  }
  if (data.escrow_required === true && next.escrow_required_state === 'unspecified') {
    next.escrow_required_state = 'required';
  }

  // Structured qualification criteria — fill only when the recruiter left the
  // field neutral, and only from explicitly extracted values.
  if (
    !next.min_years_experience.trim()
    && typeof data.min_years_experience === 'number'
    && Number.isFinite(data.min_years_experience)
    && data.min_years_experience >= 0
  ) {
    next.min_years_experience = String(data.min_years_experience);
  }
  if (!next.required_cdl_class.trim()) {
    const cls = normalizeAuthoringCdlClass(data.required_cdl_class);
    if (cls) next.required_cdl_class = cls;
  }
  if (next.required_endorsements.length === 0) {
    const codes = normalizeAuthoringEndorsements(data.required_endorsements);
    if (codes.length > 0) next.required_endorsements = codes;
  }

  return next;
}

/* ---------------- optional-details blockers ---------------- */

export type OptionalBlockerGroup = 'mileage' | 'bonuses' | 'costs';
export interface OptionalDetailsBlocker { group: OptionalBlockerGroup; message: string }

/**
 * Publish blockers whose only fix lives in Optional Details. These do NOT
 * only arise from entries the recruiter started there: the extractor fills
 * insurance/maintenance/other/lease amounts, escrow, loaded miles and the
 * recruiter-provided gross, and an amount without its frequency (or a gross
 * that conflicts with derived pay) then blocks publishing. The form uses
 * this to auto-open the exact accordion group and to warn on Essentials and
 * Review, so "you can skip Optional" never hides a blocker.
 */
export function optionalDetailsBlockers(
  state: State,
  blockingReasons: string[],
): OptionalDetailsBlocker[] {
  const out: OptionalDetailsBlocker[] = [];
  const add = (group: OptionalBlockerGroup, message: string) => {
    if (!out.some((b) => b.group === group && b.message === message)) out.push({ group, message });
  };
  for (const reason of blockingReasons) {
    if (reason.includes('Loaded miles cannot be zero')
      || reason.includes('Recruiter-provided weekly gross differs')) add('mileage', reason);
    else if (/^(Insurance|Maintenance|Other recurring cost|Lease payment|Escrow) /.test(reason)
      || reason.includes('stale escrow amount')) add('costs', reason);
  }
  // The generic invalid-numeric blocker names no field; map it to the
  // Optional group that actually holds an invalid value, if any.
  if (blockingReasons.some((r) => r.includes('Fix invalid numeric values'))) {
    const invalid = (v: string) => v.trim() !== '' && (!Number.isFinite(Number(v)) || Number(v) < 0);
    // Name the exact field, never a generic "invalid numeric" notice.
    const fields: [OptionalBlockerGroup, string, string][] = [
      ['mileage', 'Loaded Miles', state.estimated_loaded_miles],
      ['mileage', 'Deadhead Miles', state.estimated_deadhead_miles],
      ['mileage', 'Recruiter-provided Weekly Gross', state.recruiter_provided_weekly_gross],
      ...(state.pay_model === 'cpm'
        ? []
        : [['mileage', 'Total Weekly Miles', state.estimated_weekly_miles] as [OptionalBlockerGroup, string, string]]),
      ['bonuses', 'Sign-On Bonus', state.sign_on_bonus],
      ['costs', 'Insurance amount', state.insurance_amount],
      ['costs', 'Maintenance amount', state.maintenance_amount],
      ['costs', 'Other recurring cost amount', state.other_cost_amount],
      ['costs', 'Lease payment amount', state.lease_amount],
      ['costs', 'Escrow deduction amount', state.escrow_amount],
    ];
    for (const [group, label, value] of fields) {
      if (invalid(value)) {
        add(group, `${label} must be a number that is zero or greater. Fix it or clear the field.`);
      }
    }
  }
  return out;
}


/* ---------------- blocker dedupe (S9) ---------------- */

/**
 * Canonical validation and pay-transparency rules overlap by design (both
 * guard home time, exact pay, trailer/equipment). Merging the two lists
 * verbatim showed duplicate pairs and an inflated blocker count. Dedupe by
 * field: when the canonical list already names the field, the transparency
 * restatement of the same field is dropped. Transparency-only blockers
 * (detention, layover, bait copy) always survive.
 */
export function dedupePublishBlockers(
  canonical: string[],
  transparency: string[],
): string[] {
  const has = (re: RegExp) => canonical.some((r) => re.test(r));
  const drop = (msg: string): boolean => {
    if (msg === 'Publish requires home time.') return has(/^Home time is required/);
    if (msg.startsWith('Publish requires the exact CPM rate')) return has(/^CPM /);
    if (msg.startsWith('Publish requires the exact flat weekly pay')) return has(/^Flat weekly pay /);
    if (msg.startsWith('Publish requires the exact percentage rate')) return has(/^Percentage rate /);
    if (msg.startsWith('Publish requires the exact salary amount')) return has(/^Salary amount /);
    if (msg.startsWith('Publish requires the supported weekly gross')) return has(/^Supported weekly gross /);
    if (msg.startsWith('Publish requires a selected pay model')) return has(/^Select a pay model/);
    if (msg.startsWith('Publish requires equipment details')) return has(/^Select a trailer type/);
    return false;
  };
  return Array.from(new Set([...canonical, ...transparency.filter((t) => !drop(t))]));
}

/* ---------------- essentials inline errors (S3) ---------------- */

export type EssentialsFieldKey =
  | 'title' | 'company_name' | 'employment_model' | 'team_configuration'
  | 'route_type' | 'trailer_type' | 'hiring_coverage' | 'home_time'
  | 'pay_model' | 'cpm' | 'estimated_weekly_miles' | 'deadhead_paid'
  | 'percentage_rate' | 'percentage_basis_label'
  | 'percentage_weekly_revenue_basis' | 'flat_weekly_pay' | 'salary_amount'
  | 'salary_frequency' | 'mixed_pay_components' | 'other_pay_method_label'
  | 'other_weekly_gross' | 'detention_pay' | 'layover_pay' | 'description'
  | 'estimated_loaded_miles' | 'recruiter_provided_weekly_gross';

/** Field-keyed publish errors for everything that lives on Essentials. */
export function essentialsFieldErrors(
  state: State,
  coverageMode: HiringCoverageMode | null,
): Partial<Record<EssentialsFieldKey, string>> {
  const e: Partial<Record<EssentialsFieldKey, string>> = {};
  const num = (v: string) => {
    const t = v.trim();
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) ? n : NaN;
  };
  if (!state.title.trim()) e.title = 'Opportunity title is required.';
  if (!state.company_name.trim()) e.company_name = 'Company name is required.';
  if (state.employment_model === 'unknown') e.employment_model = 'Select an employment arrangement.';
  if (state.team_configuration === 'unspecified') e.team_configuration = 'Select a driving configuration (Solo, Team, or Solo or Team).';
  if (!(ROUTE_TYPE_VALUES as readonly string[]).includes(state.route_type)) e.route_type = 'Select a route type.';
  if (!(TRAILER_TYPE_VALUES as readonly string[]).includes(state.trailer_type)) e.trailer_type = 'Select a trailer type.';
  const hasCityState = !!state.hiring_city.trim() && !!state.hiring_state.trim();
  if (!coverageMode) {
    e.hiring_coverage = 'Choose how drivers find this job: Nationwide, Selected States, or Local / Metro Area.';
  } else if (!hasCityState && state.hiring_states.length === 0) {
    e.hiring_coverage = coverageMode === 'local'
      ? 'Add the hiring city and state, or choose another coverage.'
      : 'Select at least one hiring state.';
  }
  if (!state.home_time.trim()) e.home_time = 'Home time is required.';
  if (state.pay_model === 'unknown') e.pay_model = 'Select a pay model.';
  if (state.pay_model === 'cpm') {
    const cpm = num(state.cpm);
    if (cpm === null || !Number.isFinite(cpm) || cpm <= 0) e.cpm = 'CPM must be greater than zero.';
    else if (cpm > 5) e.cpm = 'CPM must be entered in dollars per mile (example: 75 cents = 0.75).';
    const total = num(state.estimated_weekly_miles);
    if (total === null || !Number.isFinite(total) || total <= 0)
      e.estimated_weekly_miles = 'Total weekly miles must be greater than zero for CPM pay.';
    if (state.deadhead_paid === 'unknown')
      e.deadhead_paid = 'Specify whether deadhead miles are paid (yes or no).';
  } else if (state.pay_model === 'percentage') {
    const rate = num(state.percentage_rate);
    if (rate === null || !Number.isFinite(rate) || rate <= 0) e.percentage_rate = 'Percentage rate must be greater than zero.';
    if (!state.percentage_basis_label.trim()) e.percentage_basis_label = 'Percentage basis label is required.';
    const basis = num(state.percentage_weekly_revenue_basis);
    if (basis === null || !Number.isFinite(basis) || basis <= 0)
      e.percentage_weekly_revenue_basis = 'Percentage weekly revenue basis must be greater than zero.';
  } else if (state.pay_model === 'flat_weekly') {
    const flat = num(state.flat_weekly_pay);
    if (flat === null || !Number.isFinite(flat) || flat <= 0) e.flat_weekly_pay = 'Flat weekly pay must be greater than zero.';
  } else if (state.pay_model === 'salary') {
    const amt = num(state.salary_amount);
    if (amt === null || !Number.isFinite(amt) || amt <= 0) e.salary_amount = 'Salary amount must be greater than zero.';
    if (!state.salary_frequency) e.salary_frequency = 'Salary pay period is required.';
  } else if (state.pay_model === 'mixed') {
    const complete = state.mixed_pay_components.filter(
      (c) => c.label.trim() && num(c.amount) !== null && (num(c.amount) as number) >= 0 && !!c.frequency,
    );
    if (complete.length < 2) {
      const partial: string[] = [];
      state.mixed_pay_components.forEach((c, i) => {
        if (!c.label.trim() && (c.amount.trim() || c.frequency != null))
          partial.push(`component ${i + 1} needs a label`);
        const n = num(c.amount);
        if (c.amount.trim() && (n === null || !Number.isFinite(n) || n < 0))
          partial.push(`component ${i + 1} amount must be zero or greater`);
        if (c.amount.trim() && !c.frequency)
          partial.push(`component ${i + 1} needs a frequency`);
      });
      e.mixed_pay_components =
        'Mixed pay requires at least two complete components (label, amount, frequency).' +
        (partial.length ? ` Missing: ${partial.join('; ')}.` : '');
    }
  } else if (state.pay_model === 'other') {
    if (!state.other_pay_method_label.trim()) e.other_pay_method_label = 'Pay method label is required for “Other”.';
    const gross = num(state.other_weekly_gross);
    if (gross === null || !Number.isFinite(gross) || gross <= 0)
      e.other_weekly_gross = 'Supported weekly gross must be greater than zero for “Other”.';
  }
  // Canonical/transparency blockers that used to surface only on Review:
  // loaded-miles zero, the CPM gross ceiling, and bait-range copy now get
  // an inline error on the field that fixes them.
  if (state.pay_model === 'cpm') {
    const loaded = num(state.estimated_loaded_miles);
    if (loaded !== null && Number.isFinite(loaded) && loaded === 0)
      e.estimated_loaded_miles = 'Loaded miles cannot be zero when provided. Enter the loaded miles or clear the field.';
    const cpmN = num(state.cpm);
    const totalN = num(state.estimated_weekly_miles);
    const grossN = num(state.recruiter_provided_weekly_gross);
    if (
      cpmN !== null && Number.isFinite(cpmN) && cpmN > 0 && cpmN <= 5 &&
      totalN !== null && Number.isFinite(totalN) && totalN > 0 &&
      grossN !== null && Number.isFinite(grossN) && grossN > cpmN * totalN * 1.1
    ) {
      e.recruiter_provided_weekly_gross =
        'This weekly gross is higher than the CPM rate times total weekly miles allows. Correct the gross, the rate, or the miles before publishing.';
    }
  }
  const baitIn = (copy: string): boolean => {
    const range = copy.match(/\$\s?([\d,]+)\s*(?:-|to)\s*\$\s?([\d,]+)/i);
    if (range) {
      const lo = Number(range[1].replace(/,/g, ''));
      const hi = Number(range[2].replace(/,/g, ''));
      if (lo > 0 && hi / lo >= 1.5) return true;
    }
    return /\bup to\s+\$[\d,]+/i.test(copy);
  };
  if (!e.title && baitIn(state.title))
    e.title = 'Remove the wide pay range or "up to" pay claim from the title. Publish the exact pay basis instead.';
  if (!e.description && baitIn(state.description))
    e.description = 'Remove the wide pay range or "up to" pay claim from the description. Publish the exact pay basis instead.';
  if (!state.detention_pay.trim())
    e.detention_pay = 'Write the detention rate, or None if detention is not paid.';
  if (!state.layover_pay.trim())
    e.layover_pay = 'Write the layover rate, or None if layover is not paid.';
  if (!state.description.trim()) e.description = 'Description is required.';
  return e;
}

/* ---------------- exact pay basis for preview (S4) ---------------- */

/** The exact pay basis drivers will be paid, never just the model name. */
export function exactPayBasisLabel(state: State): string | null {
  const num = (v: string) => {
    const n = Number(v.trim());
    return v.trim() && Number.isFinite(n) && n > 0 ? n : null;
  };
  const money = (n: number) => `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
  // Rates keep their exact decimals: a $0.655 CPM must preview as $0.655,
  // never rounded up to $0.66 (three-decimal CPM rates are real).
  const rateMoney = (n: number) => formatCpmRate(n);
  switch (state.pay_model) {
    case 'cpm': {
      const cpm = num(state.cpm);
      if (cpm === null) return 'CPM';
      const parts = [`${rateMoney(cpm)}/mi CPM`];
      const total = num(state.estimated_weekly_miles);
      if (total !== null) parts.push(`${total.toLocaleString()} total mi/wk`);
      if (state.deadhead_paid === 'yes') parts.push('deadhead paid');
      if (state.deadhead_paid === 'no') parts.push('deadhead not paid');
      return parts.join(' · ');
    }
    case 'percentage': {
      const rate = num(state.percentage_rate);
      if (rate === null) return 'Percentage';
      const label = state.percentage_basis_label.trim();
      const basis = num(state.percentage_weekly_revenue_basis);
      return `${rate}%${label ? ` of ${label}` : ''}${basis !== null ? ` (basis ${money(basis)}/wk)` : ''}`;
    }
    case 'flat_weekly': {
      const flat = num(state.flat_weekly_pay);
      return flat === null ? 'Flat Weekly' : `${money(flat)}/wk flat`;
    }
    case 'salary': {
      const amt = num(state.salary_amount);
      if (amt === null) return 'Salary';
      const per = state.salary_frequency
        ? FREQ_OPTIONS.find((o) => o.value === state.salary_frequency)?.label.toLowerCase()
        : null;
      return `${money(amt)} salary${per ? ` (${per})` : ''}`;
    }
    case 'mixed': {
      const parts = state.mixed_pay_components
        .filter((c) => c.label.trim() && num(c.amount) !== null)
        .map((c) => `${c.label.trim()} ${money(num(c.amount) as number)}${c.frequency ? `/${c.frequency}` : ''}`);
      return parts.length ? `Mixed: ${parts.join(' + ')}` : 'Mixed';
    }
    case 'other': {
      const gross = num(state.other_weekly_gross);
      const label = state.other_pay_method_label.trim() || 'Other';
      return gross === null ? label : `${label}: ${money(gross)}/wk supported gross`;
    }
    default:
      return null;
  }
}


/* ---------------- unsaved-work recovery copy (S7 follow-up) ---------------- */

export interface StoredDraftRecovery {
  state: State;
  stage: StageKey;
  coverageMode: HiringCoverageMode | null;
  rawText: string;
  savedAt: string;
}

/** Recovery copies expire: stale unsaved work is deleted, never offered. */
export const DRAFT_RECOVERY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Validate a stored recovery copy before it is offered. Anything corrupted,
 * from a future shape, or older than the expiry is rejected (the caller
 * deletes it) instead of being restored into the form. Known fields are
 * type-checked against the empty authoring state; unknown keys are dropped.
 */
export function parseStoredDraftRecovery(
  raw: string,
  now: number = Date.now(),
): StoredDraftRecovery | null {
  if (!raw || raw.length > 262_144) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const rec = parsed as Record<string, unknown>;
  if (typeof rec.savedAt !== 'string') return null;
  const savedMs = Date.parse(rec.savedAt);
  if (!Number.isFinite(savedMs)) return null;
  if (savedMs > now + 24 * 60 * 60 * 1000) return null;
  if (now - savedMs > DRAFT_RECOVERY_MAX_AGE_MS) return null;
  if (!rec.state || typeof rec.state !== 'object' || Array.isArray(rec.state)) return null;
  const rawState = rec.state as Record<string, unknown>;
  const state: Record<string, unknown> = { ...EMPTY_AUTHORING_STATE };
  for (const [key, emptyVal] of Object.entries(EMPTY_AUTHORING_STATE)) {
    const v = rawState[key];
    if (v === undefined) continue;
    if (Array.isArray(emptyVal)) {
      if (!Array.isArray(v)) return null;
      if (key === 'mixed_pay_components') {
        const comps: CanonicalAuthoringMixedComponent[] = [];
        for (const c of v) {
          if (!c || typeof c !== 'object') return null;
          const comp = c as Record<string, unknown>;
          if (typeof comp.label !== 'string' || typeof comp.amount !== 'string') return null;
          if (comp.frequency !== null && typeof comp.frequency !== 'string') return null;
          comps.push({
            label: comp.label,
            amount: comp.amount,
            frequency: comp.frequency as RecurringFrequency | null,
          });
        }
        state[key] = comps;
      } else {
        if (!v.every((x) => typeof x === 'string')) return null;
        state[key] = [...v];
      }
    } else if (typeof emptyVal === 'boolean') {
      if (typeof v !== 'boolean') return null;
      state[key] = v;
    } else if (emptyVal === null) {
      if (v !== null && typeof v !== 'string') return null;
      state[key] = v;
    } else {
      if (typeof v !== 'string') return null;
      state[key] = v;
    }
  }
  const stage = rec.stage as StageKey;
  if (stage !== 'write' && stage !== 'essentials' && stage !== 'optional' && stage !== 'review') return null;
  const coverageMode = rec.coverageMode as HiringCoverageMode | null;
  if (
    coverageMode !== null && coverageMode !== 'nationwide' &&
    coverageMode !== 'selected' && coverageMode !== 'local'
  ) return null;
  if (rec.rawText !== undefined && typeof rec.rawText !== 'string') return null;
  return {
    state: state as unknown as State,
    stage,
    coverageMode,
    rawText: typeof rec.rawText === 'string' ? rec.rawText : '',
    savedAt: rec.savedAt,
  };
}

/**
 * Recovery storage key, scoped to the signed-in workspace so one account
 * is never offered another account's unsaved work on a shared device.
 * Returns null while the workspace identity is still loading: no copy is
 * read or written unscoped.
 */
export function draftRecoveryStorageKey(args: {
  scopeId: string | null;
  initialId?: string | null;
  staffRecruiterId?: string | null;
  telegramDraftId?: string | null;
}): string | null {
  if (args.telegramDraftId) return `htp-opp-form:v2:telegram:${args.telegramDraftId}`;
  if (!args.scopeId) return null;
  if (args.initialId) return `htp-opp-form:v2:${args.scopeId}:edit:${args.initialId}`;
  if (args.staffRecruiterId) return `htp-opp-form:v2:${args.scopeId}:staff-new`;
  return `htp-opp-form:v2:${args.scopeId}:new`;
}

/* ---------------- form ---------------- */

/**
 * Phase RC-1D — internal controller consumed by the shared authoring core.
 * The core mounts NO owner hook; owner behavior is supplied by
 * `OwnerBoundRecruiterOpportunityForm`, staff behavior by the staff manager.
 */
interface OpportunityFormController {
  mode: 'owner' | 'staff';
  /** Workspace identity the unsaved-work recovery copy is scoped to. */
  recoveryScopeId: string | null;
  isPending: boolean;
  defaultCompanyName: string | null;
  create: (
    payload: OpportunityInsert,
    handlers: { onSuccess: () => void; onError: (e: Error) => void },
  ) => void;
  update: (
    id: string,
    payload: OpportunityUpdate,
    handlers: { onSuccess: () => void; onError: (e: Error) => void },
  ) => void;
  /** Owner: readiness defense-in-depth. Staff: always true (server authoritative). */
  confirmPublishReady: () => Promise<boolean>;
  staffPermissions?: { canCreate: boolean; canEdit: boolean; canChangeStatus: boolean };
}

/**
 * Exported wrapper — intentionally hook-free so the staff path never mounts
 * owner recruiter-profile / readiness / billing logic.
 */
export function RecruiterOpportunityForm(props: Props) {
  const staff = props.staffController ?? null;
  if (staff) {
    const controller: OpportunityFormController = {
      mode: 'staff',
      recoveryScopeId: staff.recruiterId,
      isPending: staff.isPending,
      defaultCompanyName: staff.companyName,
      create: staff.create,
      update: staff.update,
      confirmPublishReady: () => Promise.resolve(true),
      staffPermissions: staff.permissions,
    };
    return <RecruiterOpportunityFormCore {...props} controller={controller} />;
  }
  return <OwnerBoundRecruiterOpportunityForm {...props} />;
}

function OwnerBoundRecruiterOpportunityForm(props: Props) {
  const { createOpportunity, updateOpportunity } = useRecruiterOpportunities();
  const { profile, refetchProfile } = useRecruiterProfile();
  const [readinessOpen, setReadinessOpen] = useState(false);
  const resolverRef = useRef<((v: boolean) => void) | null>(null);

  const settle = (v: boolean) => {
    const resolve = resolverRef.current;
    resolverRef.current = null;
    resolve?.(v);
  };

  const controller: OpportunityFormController = {
    mode: 'owner',
    recoveryScopeId:
      (profile as { id?: string; user_id?: string } | null)?.id ??
      (profile as { id?: string; user_id?: string } | null)?.user_id ??
      null,
    isPending: createOpportunity.isPending || updateOpportunity.isPending,
    defaultCompanyName: profile?.company_name ?? null,
    create: (payload, handlers) => createOpportunity.mutate(payload, handlers),
    update: (id, payload, handlers) =>
      updateOpportunity.mutate({ id, data: payload }, handlers),
    // Phase 1P-A1 — publish defense-in-depth: refetch the recruiter profile
    // immediately before the mutation and abort into the readiness dialog if
    // the caller no longer satisfies posting requirements.
    confirmPublishReady: async () => {
      const fresh = await refetchProfile();
      const rr = resolveRecruiterReadiness(fresh);
      if (rr.ready) return true;
      return new Promise<boolean>((resolve) => {
        resolverRef.current = resolve;
        setReadinessOpen(true);
      });
    },
  };

  return (
    <>
      <RecruiterOpportunityFormCore {...props} controller={controller} />
      <RecruiterReadinessDialog
        open={readinessOpen}
        onOpenChange={(v) => {
          setReadinessOpen(v);
          if (!v) settle(false);
        }}
        profile={profile}
        onReady={() => settle(true)}
        actionLabel="Publish"
      />
    </>
  );
}

function RecruiterOpportunityFormCore({
  initial,
  activeOpportunityLimit,
  isAtActiveOpportunityLimit,
  activeOpportunityLimitMessage,
  onBack,
  onSaved,
  controller,
  telegramDraftMode,
  staffController,
}: Props & { controller: OpportunityFormController }) {
  // Phase RB-3B-B — Telegram draft edit mode. Nothing here can create or
  // publish an opportunity; the only write target is the bot draft.
  const telegramDraft = telegramDraftMode ?? null;


  // Phase 1R-E1 — publishing a listing that is not already active consumes
  // one slot against the canonical active-opportunity ceiling.
  const publishConsumesSlot = initial?.status !== 'active';
  const activeLimit = activeOpportunityLimit ?? 1;
  const atActiveLimit = publishConsumesSlot && isAtActiveOpportunityLimit === true;
  const activeLimitMessage =
    activeOpportunityLimitMessage ??
    `You've reached your plan limit of ${activeLimit} active ${
      activeLimit === 1 ? 'opportunity' : 'opportunities'
    }. Pause or close a listing, or upgrade your plan, to publish another.`;



  const [state, setState] = useState<State>(() =>
    initial ? normalizeOpportunityForAuthoring(initial) : { ...EMPTY_AUTHORING_STATE },
  );
  const [stage, setStage] = useState<StageKey>(initial ? 'essentials' : 'write');
  // Coverage mode is user-driven, not purely derived — clicking "Selected States"
  // from an empty state must open the state grid without pre-seeding hiring_states.
  // We initialise from the (possibly hydrated) canonical state and thereafter
  // update on explicit user selection or on paste-merge results that resolve it.
  const initialMode = useMemo<HiringCoverageMode | null>(() => {
    const start = initial
      ? normalizeOpportunityForAuthoring(initial)
      : EMPTY_AUTHORING_STATE;
    // S5: never pre-select a coverage the recruiter did not choose. A new
    // form (or a legacy row with no coverage data) starts unselected.
    const hasCoverage =
      start.hiring_states.length > 0 ||
      !!start.hiring_city.trim() ||
      !!start.hiring_state.trim();
    return hasCoverage ? inferHiringCoverageMode(start) : null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [coverageMode, setCoverageMode] = useState<HiringCoverageMode | null>(initialMode);
  const [pasteOpen, setPasteOpen] = useState(false);
  // S3: inline Essentials errors appear once a field is touched (blurred)
  // or after a Continue attempt, never as a wall of red on first open.
  const [touchedFields, setTouchedFields] = useState<Set<string>>(new Set());
  const [essentialsAttempted, setEssentialsAttempted] = useState(false);
  const touchField = (key: string) =>
    setTouchedFields((cur) => (cur.has(key) ? cur : new Set(cur).add(key)));
  // S7: discard confirmation + unpublish confirmation are inline, never
  // window.confirm (unreliable in embedded webviews).
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [confirmUnpublish, setConfirmUnpublish] = useState(false);
  const discardBannerRef = useRef<HTMLDivElement | null>(null);
  const unpublishBannerRef = useRef<HTMLDivElement | null>(null);
  // The confirm banners render at the top of a long form while Save Draft /
  // Back can be clicked at the bottom: scroll to and focus the banner so
  // the click never looks like it did nothing.
  useEffect(() => {
    if (!confirmUnpublish) return;
    const el = unpublishBannerRef.current;
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    el?.querySelector<HTMLElement>('[data-testid="unpublish-confirm-yes"]')?.focus();
  }, [confirmUnpublish]);
  useEffect(() => {
    if (!confirmDiscard) return;
    const el = discardBannerRef.current;
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    el?.querySelector<HTMLElement>('[data-testid="discard-confirm-no"]')?.focus();
  }, [confirmDiscard]);
  const [rawText, setRawText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const hydratedRef = useRef(!!initial);

  // S7 draft safety: in-progress work is mirrored to localStorage so a
  // refresh does not lose it. Recovery is offered, never auto-applied, and
  // the stored copy is cleared on a successful save or explicit discard.
  // Scoped to the signed-in workspace (owner profile / staff workspace /
  // Telegram draft). While the owner profile is still loading the key is
  // null and nothing is read or written: an unscoped copy could be offered
  // to a different account on a shared device.
  const storageKey = draftRecoveryStorageKey({
    scopeId: controller.recoveryScopeId,
    initialId: initial?.id ?? null,
    staffRecruiterId: staffController?.recruiterId ?? null,
    telegramDraftId: telegramDraft?.draftId ?? null,
  });
  const initialSnapshotRef = useRef<string>(
    JSON.stringify(
      initial ? normalizeOpportunityForAuthoring(initial) : EMPTY_AUTHORING_STATE,
    ),
  );
  const [recovery, setRecovery] = useState<StoredDraftRecovery | null>(null);
  const recoveryCheckedKeyRef = useRef<string | null>(null);

  const isDirty = useMemo(() => {
    if (rawText.trim()) return true;
    const snapshot = JSON.parse(initialSnapshotRef.current) as State;
    const current: State = { ...state };
    // Company-name autofill from the profile is not user work.
    if (!initial && current.company_name === (controller.defaultCompanyName ?? '')) {
      current.company_name = snapshot.company_name;
    }
    return JSON.stringify(current) !== initialSnapshotRef.current;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, rawText]);

  useEffect(() => {
    // Delete pre-scoping recovery copies (htp-opp-form:new / :edit: / :staff:
    // / :telegram:) on sight: they are not tied to an account, so offering
    // one could expose the previous recruiter's unsaved work.
    try {
      const legacy: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith('htp-opp-form:') && !k.startsWith('htp-opp-form:v2:')) {
          legacy.push(k);
        }
      }
      legacy.forEach((k) => window.localStorage.removeItem(k));
    } catch {
      /* storage unavailable */
    }
    if (!storageKey || recoveryCheckedKeyRef.current === storageKey) return;
    recoveryCheckedKeyRef.current = storageKey;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const parsed = parseStoredDraftRecovery(raw);
      if (!parsed) {
        // Corrupted, future-shape, or expired copy: delete, never offer.
        window.localStorage.removeItem(storageKey);
        return;
      }
      if (JSON.stringify(parsed.state) !== initialSnapshotRef.current) {
        setRecovery(parsed);
      }
    } catch {
      /* storage unavailable: recovery simply does not offer itself */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(() => {
    if (!isDirty || !storageKey) return;
    try {
      window.localStorage.setItem(
        storageKey,
        JSON.stringify({
          state,
          stage,
          coverageMode,
          rawText,
          savedAt: new Date().toISOString(),
        }),
      );
    } catch {
      /* storage full/blocked: form keeps working without recovery */
    }
  }, [isDirty, state, stage, coverageMode, rawText, storageKey]);

  const clearStoredDraft = () => {
    if (!storageKey) return;
    try {
      window.localStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (initial && !hydratedRef.current) {
      const norm = normalizeOpportunityForAuthoring(initial);
      setState(norm);
      setCoverageMode(
        norm.hiring_states.length > 0 ||
          !!norm.hiring_city.trim() ||
          !!norm.hiring_state.trim()
          ? inferHiringCoverageMode(norm)
          : null,
      );
      hydratedRef.current = true;
      return;
    }
    if (!initial && controller.defaultCompanyName) {
      setState((cur) =>
        cur.company_name
          ? cur
          : { ...cur, company_name: controller.defaultCompanyName ?? '' },
      );
    }
  }, [initial, controller.defaultCompanyName]);

  const set = <K extends keyof State>(k: K, v: State[K]) =>
    setState((s) => ({ ...s, [k]: v }));

  const readiness = useMemo(() => {
    const base = validateOpportunityReadiness(state);
    // Locked Batch B1: pay transparency is required to publish. Exact pay,
    // detention and layover terms, home time, equipment. No bait ranges.
    const transparency = payTransparencyBlockers({
      pay_model: state.pay_model, cpm: state.cpm, flat_weekly_pay: state.flat_weekly_pay,
      percentage_rate: state.percentage_rate, salary_amount: state.salary_amount,
      other_weekly_gross: state.other_weekly_gross, detention_pay: state.detention_pay,
      layover_pay: state.layover_pay, home_time: state.home_time,
      equipment_year: state.equipment_year, trailer_type: state.trailer_type,
      title: state.title, description: state.description,
    });
    const blockingReasons = dedupePublishBlockers(base.blockingReasons, transparency);
    return { ...base, blockingReasons, canPublish: base.canPublish && transparency.length === 0 };
  }, [state]);
  const essentialsErrors = useMemo(
    () => essentialsFieldErrors(state, coverageMode),
    [state, coverageMode],
  );
  const showEssentialsError = (key: EssentialsFieldKey): string | undefined =>
    essentialsAttempted || touchedFields.has(key)
      ? essentialsErrors[key]
      : undefined;
  const pending = controller.isPending;

  // Optional Details accordions are controlled so a group holding a publish
  // blocker (often extractor-filled) opens itself instead of staying
  // collapsed while Review only names the blocker.
  const [openOptionalGroups, setOpenOptionalGroups] = useState<string[]>([]);
  const optionalBlockers = useMemo(
    () => optionalDetailsBlockers(state, readiness.blockingReasons),
    [state, readiness.blockingReasons],
  );
  const optionalBlockerGroupKey = Array.from(new Set(optionalBlockers.map((b) => b.group))).sort().join(',');
  useEffect(() => {
    if (!optionalBlockerGroupKey) return;
    const groups = optionalBlockerGroupKey.split(',');
    setOpenOptionalGroups((cur) => Array.from(new Set([...cur, ...groups])));
  }, [optionalBlockerGroupKey]);
  const essentialsMissing = Object.values(essentialsErrors).filter(
    (v): v is string => !!v,
  );
  const essentialsMissingNotice = essentialsAttempted &&
    essentialsMissing.length > 0 && (
      <div
        className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-2"
        role="alert"
        data-testid="essentials-missing-notice"
      >
        <p className="text-xs font-bold text-foreground">
          Still missing or incomplete before this can publish:
        </p>
        <ul className="list-disc pl-5 text-xs text-foreground/90 space-y-1">
          {essentialsMissing.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
      </div>
    );
  const draftBlockers = readiness.canSaveDraft
    ? []
    : [
        ...readiness.blockingReasons.filter(
          (r) =>
            r.startsWith('Opportunity title') ||
            r.startsWith('Company name'),
        ),
        // Name every invalid numeric field exactly; never generic.
        ...(
          [
            ['CPM Rate', state.cpm],
            ['Total Weekly Miles', state.estimated_weekly_miles],
            ['Loaded Miles', state.estimated_loaded_miles],
            ['Deadhead Miles', state.estimated_deadhead_miles],
            ['Percentage Rate', state.percentage_rate],
            ['Percentage Weekly Revenue Basis', state.percentage_weekly_revenue_basis],
            ['Flat Weekly Pay', state.flat_weekly_pay],
            ['Salary Amount', state.salary_amount],
            ['Supported Weekly Gross', state.other_weekly_gross],
            ['Recruiter-provided Weekly Gross', state.recruiter_provided_weekly_gross],
            ['Sign-On Bonus', state.sign_on_bonus],
            ['Insurance amount', state.insurance_amount],
            ['Maintenance amount', state.maintenance_amount],
            ['Other recurring cost amount', state.other_cost_amount],
            ['Lease payment amount', state.lease_amount],
            ['Escrow deduction amount', state.escrow_amount],
          ] as [string, string][]
        )
          .filter(
            ([, v]) =>
              v.trim() !== '' &&
              (!Number.isFinite(Number(v)) || Number(v) < 0),
          )
          .map(
            ([label]) =>
              `${label} must be a number that is zero or greater. Fix it or clear the field.`,
          ),
      ];
  const saveDraftReasonNotice = !telegramDraft &&
    draftBlockers.length > 0 && (
      <p
        className="text-xs font-semibold text-destructive"
        role="alert"
        data-testid="save-draft-reason"
      >
        Save Draft needs: {draftBlockers.join(' ')}
      </p>
    );
  const optionalBlockerNotice = optionalBlockers.length > 0 && (
    <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 space-y-2" role="alert" data-testid="optional-blockers-notice">
      <p className="text-xs font-bold text-foreground">
        Optional Details has {optionalBlockers.length === 1 ? 'an entry' : 'entries'} that must be completed or cleared before publishing:
      </p>
      <ul className="list-disc pl-5 text-xs text-foreground/90 space-y-1">
        {optionalBlockers.map((b) => <li key={`${b.group}-${b.message}`}>{b.message}</li>)}
      </ul>
      {stage !== 'optional' && (
        <Button type="button" size="sm" variant="outline" onClick={() => setStage('optional')} data-testid="open-optional-blockers">
          Open Optional Details to fix
        </Button>
      )}
    </div>
  );

  // Phase RC-1D — staff permission matrix for each save target.
  const staffPerms = controller.staffPermissions ?? null;
  const staffCanSaveDraft =
    !staffPerms ||
    staffCanSubmitOpportunity({
      isExisting: !!initial?.id,
      currentStatus: initial?.status ?? null,
      mode: 'draft',
      permissions: staffPerms,
    });
  const staffCanPublish =
    !staffPerms ||
    staffCanSubmitOpportunity({
      isExisting: !!initial?.id,
      currentStatus: initial?.status ?? null,
      mode: 'publish',
      permissions: staffPerms,
    });
  // D2: staff publish must name the owner-profile gate it cannot verify,
  // and the permission notice must appear on Essentials and Optional
  // Details too, not only on Review where the disabled buttons sit.
  const staffOwnerProfileNotice = controller.mode === 'staff' && (
    <div
      className="rounded-lg border border-warning/40 bg-warning/10 p-3"
      role="note"
      data-testid="staff-owner-profile-notice"
    >
      <p className="text-xs text-foreground/90">
        Team access: publishing shows this listing to drivers and the
        public only if the workspace owner profile is complete, including
        a valid company phone (a company website is optional). You cannot
        verify or fix the owner profile here. If the listing does not
        show, ask the workspace owner to check Manage Opportunities,
        where the exact hidden reason is named.
      </p>
    </div>
  );
  const staffPermissionNotice = staffPerms &&
    (!staffCanSaveDraft || !staffCanPublish) && (
      <p
        className="text-xs font-semibold text-destructive"
        role="alert"
        data-testid="staff-permission-message"
      >
        {STAFF_PERMISSION_MESSAGE}
        {!staffCanSaveDraft && !staffCanPublish
          ? ' Save Draft and Publish are disabled for your team access.'
          : !staffCanSaveDraft
            ? ' Save Draft is disabled for your team access.'
            : ' Publish is disabled for your team access.'}
      </p>
    );

  // Phase RB-3B-B — the ONLY write in Telegram draft edit mode. It targets the
  // bot draft through the actor-scoped RPC supplied by the manager; no
  // opportunity is created, updated or published here.
  const saveTelegramDraft = async () => {
    if (!telegramDraft) return;
    await telegramDraft.onSaveChanges(buildOpportunityPersistencePayload(state, 'draft'));
  };

  const save = async (mode: 'draft' | 'publish') => {
    // Defence in depth: the draft-edit UI never renders these actions.
    if (telegramDraft) return;
    if (mode === 'draft' && !staffCanSaveDraft) {
      toast.error(STAFF_PERMISSION_MESSAGE);
      return;
    }
    if (mode === 'publish' && !staffCanPublish) {
      toast.error(STAFF_PERMISSION_MESSAGE);
      return;
    }
    if (mode === 'draft' && !readiness.canSaveDraft) {
      toast.error(
        `Draft cannot save yet. Missing or incomplete: ${readiness.blockingReasons.join(' ')}`,
      );
      setEssentialsAttempted(true);
      setStage('essentials');
      return;
    }
    if (mode === 'publish' && !readiness.canPublish) {
      toast.error(
        `Cannot publish yet. Missing or incomplete: ${readiness.blockingReasons.join(' ')}`,
      );
      setEssentialsAttempted(true);
      if (Object.keys(essentialsErrors).length > 0) setStage('essentials');
      else if (optionalBlockers.length > 0) setStage('optional');
      else setStage('review');
      return;
    }
    if (mode === 'publish' && atActiveLimit) {
      toast.error(activeLimitMessage);
      return;
    }

    if (mode === 'publish') {
      const ready = await controller.confirmPublishReady();
      if (!ready) return;
    }
    const payload = buildOpportunityPersistencePayload(state, mode);
    const onSuccess = () => {
      clearStoredDraft();
      toast.success(
        mode === 'publish'
          ? controller.mode === 'staff'
            ? 'Opportunity published. It shows to drivers and the public only if the workspace owner profile is complete, including a valid company phone (a company website is optional). Visibility is not verified in team access; ask the workspace owner to check Manage Opportunities.'
            : 'Opportunity published — live to drivers now'
          : 'Draft saved',
      );
      onSaved();
    };
    const onError = (e: Error) => {
      const cause = (e as Error & { cause?: unknown }).cause;
      const detail =
        cause && typeof cause === 'object' && cause !== null && 'message' in cause
          ? String((cause as { message?: unknown }).message ?? '')
          : '';
      toast.error(detail ? `${e.message} — ${detail}` : e.message);
    };
    if (initial?.id) {
      controller.update(initial.id, payload, { onSuccess, onError });
    } else {
      controller.create(payload, { onSuccess, onError });
    }
  };



  const isActiveListing = initial?.status === 'active';
  const saveDraftLabel = isActiveListing
    ? 'Save as Draft (unpublishes this listing)'
    : 'Save Draft';
  const handleSaveDraft = () => {
    if (isActiveListing && !confirmUnpublish) {
      setConfirmUnpublish(true);
      return;
    }
    setConfirmUnpublish(false);
    void save('draft');
  };
  const handleBack = () => {
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onBack();
  };

  const handleExtracted = (data: ExtractedOpportunity) => {
    setState((cur) => {
      const merged = mergePasteIntoState(cur, data);
      // If the extractor resolved coverage information, reflect it in the
      // user-visible mode; otherwise leave the current selection alone.
      const hasCoverage =
        merged.hiring_states.length > 0 ||
        !!merged.hiring_city.trim() ||
        !!merged.hiring_state.trim();
      if (hasCoverage) setCoverageMode(inferHiringCoverageMode(merged));
      return merged;
    });
  };


  const runInlineExtract = async () => {
    setExtracting(true);
    try {
      const parsed = await extractOpportunityFromText(rawText);
      handleExtracted(parsed);
      toast.success('Fields extracted. Review and adjust before submitting.');
      setEssentialsAttempted(true);
      setStage('essentials');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Extraction failed');
    } finally {
      setExtracting(false);
    }
  };

  const em = state.employment_model;
  const isCompany = em === 'company_driver';
  const isCostBearing = em === 'contractor_1099' || em === 'owner_operator' || em === 'lease_purchase';
  const leaseRelevant = em === 'lease_purchase';

  const stageIndex = STAGES.findIndex((s) => s.key === stage);
  const goNext = () => {
    if (stage === 'essentials') {
      const firstKey = (Object.keys(essentialsErrors) as EssentialsFieldKey[])[0];
      if (firstKey) {
        // S3: stay on Essentials, reveal inline errors, focus the first
        // invalid field. Stage tabs remain available for anyone who wants
        // the full Review checklist instead.
        setEssentialsAttempted(true);
        requestAnimationFrame(() => {
          const el = document.querySelector<HTMLElement>(
            `[data-field-key="${firstKey}"] input, [data-field-key="${firstKey}"] textarea, [data-field-key="${firstKey}"] button, [data-field-key="${firstKey}"] [tabindex]`,
          );
          el?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
          el?.focus();
        });
        return;
      }
    }
    if (stageIndex < STAGES.length - 1) setStage(STAGES[stageIndex + 1].key);
  };
  const goPrev = () => {
    if (stageIndex > 0) setStage(STAGES[stageIndex - 1].key);
  };

  return (
    <div className="animate-fade-in pb-16 space-y-5" data-testid="recruiter-opportunity-form">
      {/* Header */}
      <div className="flex flex-col gap-3 mb-2">
        <button
          onClick={handleBack}
          className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground self-start"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground">
              {telegramDraft
                ? 'Edit Telegram Draft'
                : initial ? 'Edit Opportunity' : 'Post Opportunity'}
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl mt-1">
              {telegramDraft
                ? 'Correct anything that was missed. Nothing is posted here — save your changes, then return to Telegram and refresh the review before confirming.'
                : 'Required details adapt to the selected employment arrangement and pay model. Review the live calculation before publishing.'}
            </p>
          </div>
          {telegramDraft ? (
            <Button
              type="button"
              size="sm"
              onClick={() => { void saveTelegramDraft(); }}
              disabled={telegramDraft.isSaving}
              data-testid="save-telegram-draft-changes-header"
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Save className="h-4 w-4" /> Save Changes
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => setPasteOpen(true)}
              disabled={pending}
              className="bg-primary text-primary-foreground hover:bg-primary/90"
            >
              <Sparkles className="h-4 w-4" /> Paste to auto-fill
            </Button>
          )}
        </div>
      </div>

      {recovery && (
        <div
          className="rounded-lg border border-warning/40 bg-warning/10 p-3 space-y-2"
          role="alert"
          data-testid="draft-recovery-banner"
        >
          <p className="text-xs font-bold text-foreground">
            Unsaved work from {new Date(recovery.savedAt).toLocaleString()} was recovered
            on this device. Restore it, or discard it and keep what is on screen.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              data-testid="draft-recovery-restore"
              onClick={() => {
                setState(recovery.state);
                setStage(
                  telegramDraft && recovery.stage === 'write'
                    ? 'essentials'
                    : recovery.stage,
                );
                setCoverageMode(recovery.coverageMode);
                setRawText(recovery.rawText ?? '');
                setRecovery(null);
              }}
            >
              Restore unsaved work
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid="draft-recovery-discard"
              onClick={() => {
                clearStoredDraft();
                setRecovery(null);
              }}
            >
              Discard recovered work
            </Button>
          </div>
        </div>
      )}

      {confirmDiscard && (
        <div
          ref={discardBannerRef}
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-2"
          role="alert"
          data-testid="discard-confirm-banner"
        >
          <p className="text-xs font-bold text-foreground">
            You have unsaved changes. Leaving now closes the form. A recovery
            copy of this work stays on this device for your account, so you
            can restore it when you come back. Leave, or keep editing?
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="destructive"
              data-testid="discard-confirm-yes"
              onClick={() => {
                setConfirmDiscard(false);
                onBack();
              }}
            >
              Leave (recovery copy stays)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid="discard-confirm-no"
              onClick={() => setConfirmDiscard(false)}
            >
              Keep editing
            </Button>
          </div>
        </div>
      )}

      {confirmUnpublish && (
        <div
          ref={unpublishBannerRef}
          className="rounded-lg border border-warning/40 bg-warning/10 p-3 space-y-2"
          role="alert"
          data-testid="unpublish-confirm-banner"
        >
          <p className="text-xs font-bold text-foreground">
            This listing is live. Saving as a draft unpublishes it: drivers
            will no longer see it until you publish again.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              data-testid="unpublish-confirm-yes"
              onClick={() => {
                setConfirmUnpublish(false);
                void save('draft');
              }}
            >
              Yes, save as draft and unpublish
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid="unpublish-confirm-no"
              onClick={() => setConfirmUnpublish(false)}
            >
              Keep it published
            </Button>
          </div>
        </div>
      )}

      <PasteOpportunityDialog
        open={pasteOpen}
        onOpenChange={setPasteOpen}
        onExtracted={(data) => {
          handleExtracted(data);
          setEssentialsAttempted(true);
          setStage('essentials');
        }}
      />

      {/* Owner readiness dialog is rendered by OwnerBoundRecruiterOpportunityForm. */}




      {/* Stage navigation. RB-3B-B hides Write & Extract in Telegram draft
          mode: the extraction already happened in the bot and must not rerun. */}
      <StageTabs
        current={stage}
        onSelect={setStage}
        hiddenStages={telegramDraft ? ['write'] : undefined}
      />

      {/* Stage panels — only the active stage is mounted; state is preserved in useState above. */}
      {stage === 'write' && (
        <Card className="p-5 sm:p-6 border-border/60 space-y-4" data-testid="stage-write">
          <StageHeader
            step={1}
            title="Write & Extract"
            subtitle="Paste a job posting or type it freely. Our extractor pre-fills the form so you only review."
          />
            <Field
              label="Write or paste the opportunity"
              helper={
                rawText.trim().length < 30
                  ? `Add ${30 - rawText.trim().length} more character${30 - rawText.trim().length === 1 ? '' : 's'} to unlock Extract details (30 minimum), or tap Continue and fill Essentials yourself.`
                  : 'Extract details is unlocked. Nothing publishes until you publish on Review.'
              }
            >
            <Textarea
              rows={12}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={'Example:\n\nABC Logistics is hiring company drivers for regional dry van runs out of Dallas, TX. Pay is $0.65/mile, average 2,800 miles per week. Home weekends. No-touch freight. Sign-on bonus $2,000.'}
              aria-label="Write or paste the opportunity"
              className="font-mono text-xs"
            />
          </Field>
          <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-xs text-muted-foreground">
              We send only what you paste to the extractor. Nothing is published until you publish; Save Draft on Review saves a private draft.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={runInlineExtract}
                disabled={extracting || rawText.trim().length < 30}
              >
                {extracting
                  ? <><Loader2 className="h-4 w-4 animate-spin" /> Extracting…</>
                  : <><Sparkles className="h-4 w-4" /> Extract details</>}
              </Button>
              <Button type="button" onClick={goNext}>
                Continue <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {stage === 'essentials' && (
        <Card className="p-5 sm:p-6 border-border/60 space-y-5" data-testid="stage-essentials">
          <StageHeader
            step={2}
            title="Essentials"
            subtitle="Confirm the fields drivers must see. Optional details come next."
          />
          {staffOwnerProfileNotice}
          {staffPermissionNotice}
          {optionalBlockerNotice}
          {essentialsMissingNotice}
          {saveDraftReasonNotice}

          <Field label="Opportunity Title" required fieldKey="title"
            error={showEssentialsError('title')}
            helper={`${state.title.length}/100 characters`}>
            <Input value={state.title} onChange={(e) => set('title', e.target.value.slice(0, 100))}
              onBlur={() => touchField('title')}
              placeholder="Regional Dry Van Driver" aria-label="Opportunity Title" />
          </Field>
          <Field label="Company Name" required fieldKey="company_name"
            error={showEssentialsError('company_name')}>
            <Input value={state.company_name} onChange={(e) => set('company_name', e.target.value)}
              onBlur={() => touchField('company_name')}
              placeholder="ABC Logistics LLC" aria-label="Company Name" />
          </Field>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Employment Arrangement" required fieldKey="employment_model" error={showEssentialsError('employment_model')}>
              <ChipRow<CanonicalEmploymentModel>
                value={state.employment_model === 'unknown' ? null : state.employment_model}
                options={EMPLOYMENT_OPTIONS}
                onChange={(v) => setState((s) => applyEmploymentChange(s, v))}
                onBlur={() => touchField('employment_model')}
                testId="employment-arrangement"
              />
            </Field>
            <Field label="Driving Configuration" required fieldKey="team_configuration" error={showEssentialsError('team_configuration')}>
              <ChipRow<CanonicalTeamConfiguration>
                value={state.team_configuration === 'unspecified' ? null : state.team_configuration}
                options={TEAM_OPTIONS}
                onChange={(v) => set('team_configuration', v)}
                onBlur={() => touchField('team_configuration')}
                testId="driving-configuration"
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Field label="Route Type" required fieldKey="route_type" error={showEssentialsError('route_type')}>
              <SelectField
                ariaLabel="Route Type"
                value={state.route_type}
                options={ROUTE_TYPE_VALUES as readonly string[]}
                onBlur={() => touchField('route_type')}
                onChange={(v) => set('route_type', v)}
              />
            </Field>
            <Field label="Trailer Type" required fieldKey="trailer_type" error={showEssentialsError('trailer_type')}>
              <SelectField
                ariaLabel="Trailer Type"
                value={state.trailer_type}
                options={TRAILER_TYPE_VALUES as readonly string[]}
                onBlur={() => touchField('trailer_type')}
                onChange={(v) => set('trailer_type', v)}
              />
            </Field>
          </div>

          <HiringCoverageEditor
            state={state}
            mode={coverageMode}
            onModeChange={(m) => {
              setCoverageMode(m);
              setState((s) => applyCoverageMode(s, m));
            }}
            onCityChange={(v) => set('hiring_city', v)}
            onStateChange={(v) => set('hiring_state', v.toUpperCase().slice(0, 2))}
            onStatesChange={(list) => set('hiring_states', list)}
            onBlur={() => touchField('hiring_coverage')}
            error={showEssentialsError('hiring_coverage')}
          />


          <Field label="Home Time" required fieldKey="home_time"
            error={showEssentialsError('home_time')}>
            <Input value={state.home_time} onChange={(e) => set('home_time', e.target.value)}
              onBlur={() => touchField('home_time')}
              placeholder="Home weekly, every 2 weeks…" aria-label="Home Time" />
          </Field>

          <div className="pt-2">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
              Main Pay Model
            </p>
            <Field label="Pay Model" required fieldKey="pay_model" error={showEssentialsError('pay_model')}>
              <ChipRow<CanonicalPayModel>
                value={state.pay_model === 'unknown' ? null : state.pay_model}
                options={PAY_OPTIONS}
                onChange={(v) => setState((s) => applyPayModelChange(s, v))}
                onBlur={() => touchField('pay_model')}
                testId="pay-model"
              />
            </Field>

            {state.pay_model === 'cpm' && (
              <div className="mt-4 space-y-4" data-testid="cpm-required-fields">
                <div>
                  <NumField label="CPM Rate ($/mi)" required fieldKey="cpm" step="0.0001" error={showEssentialsError('cpm')} onBlur={() => touchField('cpm')} value={state.cpm} onChange={(v) => set('cpm', v)} />
                  <p className="mt-1 text-xs text-muted-foreground">
                    Enter dollars per mile as a decimal: 75 cents = 0.75.
                  </p>
                </div>
                {/* Audit fix: weekly miles and deadhead-paid are publish
                    blockers for CPM (validateOpportunityReadiness), so they
                    live here in Essentials when CPM is selected, not in the
                    collapsed Optional mileage accordion. */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <Field label="Total Weekly Miles" required fieldKey="estimated_weekly_miles"
                    error={showEssentialsError('estimated_weekly_miles')}>
                    <Input type="number" inputMode="decimal" min={0} step="0.01"
                      aria-label="Total Weekly Miles" value={state.estimated_weekly_miles}
                      onBlur={() => touchField('estimated_weekly_miles')}
                      onChange={(e) => set('estimated_weekly_miles', e.target.value)} />
                  </Field>
                  <Field label="Deadhead Paid?" required fieldKey="deadhead_paid"
                    error={showEssentialsError('deadhead_paid')}>
                    <YesNoSelect ariaLabel="Deadhead Paid?" value={state.deadhead_paid}
                      onBlur={() => touchField('deadhead_paid')}
                      onChange={(v) => set('deadhead_paid', v)} />
                  </Field>
                </div>
              </div>
            )}
            {state.pay_model === 'percentage' && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <NumField label="Percentage (%)" required fieldKey="percentage_rate" error={showEssentialsError('percentage_rate')} onBlur={() => touchField('percentage_rate')} value={state.percentage_rate} onChange={(v) => set('percentage_rate', v)} />
                <Field label="Percentage Basis Label" required fieldKey="percentage_basis_label"
                  error={showEssentialsError('percentage_basis_label')}>
                  <Input value={state.percentage_basis_label} onChange={(e) => set('percentage_basis_label', e.target.value)}
                    onBlur={() => touchField('percentage_basis_label')}
                    placeholder="Gross line-haul revenue" aria-label="Percentage Basis Label" />
                </Field>
                <NumField label="Weekly Revenue Basis ($)" required fieldKey="percentage_weekly_revenue_basis"
                  error={showEssentialsError('percentage_weekly_revenue_basis')}
                  onBlur={() => touchField('percentage_weekly_revenue_basis')}
                  value={state.percentage_weekly_revenue_basis}
                  onChange={(v) => set('percentage_weekly_revenue_basis', v)} />
              </div>
            )}
            {state.pay_model === 'flat_weekly' && (
              <div className="mt-4">
                <NumField label="Flat Weekly Pay ($)" required fieldKey="flat_weekly_pay" error={showEssentialsError('flat_weekly_pay')} onBlur={() => touchField('flat_weekly_pay')} value={state.flat_weekly_pay} onChange={(v) => set('flat_weekly_pay', v)} />
              </div>
            )}
            {state.pay_model === 'salary' && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <NumField label="Salary Amount ($)" required fieldKey="salary_amount" error={showEssentialsError('salary_amount')} onBlur={() => touchField('salary_amount')} value={state.salary_amount} onChange={(v) => set('salary_amount', v)} />
                <Field label="Salary Pay Period" required fieldKey="salary_frequency" error={showEssentialsError('salary_frequency')}>
                  <FreqSelect value={state.salary_frequency} onChange={(v) => set('salary_frequency', v)} onBlur={() => touchField('salary_frequency')} ariaLabel="Salary Pay Period" />
                </Field>
              </div>
            )}
            {state.pay_model === 'mixed' && (
              <div className="mt-4" data-field-key="mixed_pay_components" onBlur={() => touchField('mixed_pay_components')}>
                <MixedComponentsEditor
                  components={state.mixed_pay_components}
                  onChange={(comps) => set('mixed_pay_components', comps)}
                />
                {showEssentialsError('mixed_pay_components') && (
                  <p className="mt-2 text-xs text-destructive" role="alert" data-testid="field-error-mixed_pay_components">
                    {showEssentialsError('mixed_pay_components')}
                  </p>
                )}
              </div>
            )}
            {state.pay_model === 'other' && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label="Pay Method Label" required fieldKey="other_pay_method_label"
                  error={showEssentialsError('other_pay_method_label')}>
                  <Input value={state.other_pay_method_label} onChange={(e) => set('other_pay_method_label', e.target.value)}
                    onBlur={() => touchField('other_pay_method_label')}
                    placeholder="Guarantee + activity bonuses" aria-label="Pay Method Label" />
                </Field>
                <NumField label="Supported Weekly Gross ($)" required fieldKey="other_weekly_gross"
                  error={showEssentialsError('other_weekly_gross')}
                  onBlur={() => touchField('other_weekly_gross')}
                  value={state.other_weekly_gross}
                  onChange={(v) => set('other_weekly_gross', v)} />
              </div>
            )}
          </div>

          {/* Two-minute journey fix: detention, layover and description are
              required to publish, so they live in Essentials. Before, they
              hid inside collapsed "Optional Details" accordions and the
              recruiter only found the blockers on Review, then hunted. */}
          <div className="space-y-4 rounded-lg border border-primary/20 bg-primary/[0.04] p-3" data-testid="required-to-publish">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Required to publish
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Field label="Detention Pay" required fieldKey="detention_pay"
                error={showEssentialsError('detention_pay')}
                helper="Write the rate, or None if detention is not paid.">
                <Input value={state.detention_pay} onChange={(e) => set('detention_pay', e.target.value)}
                  onBlur={() => touchField('detention_pay')}
                  placeholder="$25/hr after 2 hrs, or None" aria-label="Detention Pay" />
              </Field>
              <Field label="Layover Pay" required fieldKey="layover_pay"
                error={showEssentialsError('layover_pay')}
                helper="Write the rate, or None if layover is not paid.">
                <Input value={state.layover_pay} onChange={(e) => set('layover_pay', e.target.value)}
                  onBlur={() => touchField('layover_pay')}
                  placeholder="$150/day, or None" aria-label="Layover Pay" />
              </Field>
            </div>
            <Field label="Description" required fieldKey="description"
              error={showEssentialsError('description')}
              helper={`${state.description.length}/800 characters`}>
              <Textarea rows={4} value={state.description}
                onBlur={() => touchField('description')}
                onChange={(e) => set('description', e.target.value.slice(0, 800))}
                placeholder="Briefly describe the role, lanes, and expectations."
                aria-label="Description" />
            </Field>
          </div>

          <StageNav
            onPrev={goPrev}
            onNext={goNext}
            isFirst={false}
            isLast={false}
            onSaveDraft={telegramDraft ? undefined : handleSaveDraft}
            saveDraftDisabled={pending || !readiness.canSaveDraft || !staffCanSaveDraft}
            saveDraftLabel={saveDraftLabel}
          />
        </Card>
      )}

      {stage === 'optional' && (
        <Card className="p-5 sm:p-6 border-border/60 space-y-4" data-testid="stage-optional">
          <StageHeader
            step={3}
            title="Optional Details"
            subtitle="You can skip this step unless an entry here is incomplete: required publish fields are in Essentials, plus the accuracy confirmation on Review. If the extractor or you filled costs, escrow, loaded miles or a weekly gross here, complete or clear that entry before publishing; entries that block publishing are opened below."
          />
          {staffOwnerProfileNotice}
          {staffPermissionNotice}
          {optionalBlockerNotice}
          {saveDraftReasonNotice}
          <Accordion type="multiple" className="w-full" value={openOptionalGroups} onValueChange={setOpenOptionalGroups}>
            {/* Mileage & Runs */}
            <AccordionItem value="mileage" data-testid="group-mileage">
              <AccordionTrigger>Mileage & Runs</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-4 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {state.pay_model !== 'cpm' && (
                      <NumField label="Total Weekly Miles" value={state.estimated_weekly_miles}
                        onChange={(v) => set('estimated_weekly_miles', v)} />
                    )}
                    <NumField label="Loaded Miles" value={state.estimated_loaded_miles}
                      fieldKey="estimated_loaded_miles"
                      error={essentialsErrors.estimated_loaded_miles}
                      onChange={(v) => set('estimated_loaded_miles', v)} />
                    <NumField label="Deadhead Miles" value={state.estimated_deadhead_miles}
                      onChange={(v) => set('estimated_deadhead_miles', v)} />
                  </div>
                  {state.pay_model !== 'cpm' && (
                    <Field label="Deadhead Paid?">
                      <YesNoSelect ariaLabel="Deadhead Paid?" value={state.deadhead_paid}
                        onChange={(v) => set('deadhead_paid', v)} />
                    </Field>
                  )}
                  <NumField label="Recruiter-provided Weekly Gross ($)" value={state.recruiter_provided_weekly_gross}
                    fieldKey="recruiter_provided_weekly_gross"
                    error={essentialsErrors.recruiter_provided_weekly_gross}
                    onChange={(v) => set('recruiter_provided_weekly_gross', v)} />
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Bonuses & Accessorial Pay */}
            <AccordionItem value="bonuses" data-testid="group-bonuses">
              <AccordionTrigger>Bonuses & Accessorial Pay</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-4 pt-2">
                  <NumField label="Sign-On Bonus ($)" value={state.sign_on_bonus} onChange={(v) => set('sign_on_bonus', v)} />
                  <p className="text-xs text-muted-foreground">
                    One-time incentives are displayed separately from weekly earnings. Never included in gross, net, or RPM.
                  </p>
                  <p className="text-xs text-muted-foreground" data-testid="referral-bonus-pointer">
                    Looking for the driver referral bonus? It is not a
                    per-opportunity field. It is set once for the company
                    (amount, payment trigger, and terms) in the recruiter
                    profile under Driver Referral Bonus, and can be updated
                    later in Driver Referrals. Drivers see those terms when
                    they refer another driver to this opportunity.
                  </p>
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Costs & Operating Terms */}
            <AccordionItem value="costs" data-testid="group-costs">
              <AccordionTrigger>Costs & Operating Terms</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-4 pt-2">
                  {isCompany && (
                    <p className="text-xs text-muted-foreground rounded-md bg-muted/30 px-3 py-2">
                      Operating-cost fields do not apply to W-2 company-driver opportunities.
                    </p>
                  )}

                  {!isCompany && (
                    <Field label="Fuel Paid By">
                      <Select value={state.fuel_paid_by || 'unset'}
                        onValueChange={(v) => set('fuel_paid_by', v === 'unset' ? '' : v)}>
                        <SelectTrigger aria-label="Fuel Paid By"><SelectValue placeholder="Not disclosed" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="unset">Not disclosed</SelectItem>
                          {FUEL_PAID_BY.map((f) => <SelectItem key={f} value={f}>{f}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </Field>
                  )}

                  {(isCostBearing || [state.insurance_amount, state.maintenance_amount, state.other_cost_amount, state.lease_amount, state.escrow_amount].some((v) => v.trim() !== '')
                    || state.insurance_frequency != null || state.maintenance_frequency != null
                    || state.other_cost_frequency != null || state.lease_frequency != null
                    || state.escrow_frequency != null) && (
                    <div className="space-y-4" data-testid="cost-fields">
                      <CostRow label="Insurance" amount={state.insurance_amount} frequency={state.insurance_frequency}
                        onAmount={(v) => set('insurance_amount', v)} onFrequency={(v) => set('insurance_frequency', v)} />
                      <CostRow label="Maintenance" amount={state.maintenance_amount} frequency={state.maintenance_frequency}
                        onAmount={(v) => set('maintenance_amount', v)} onFrequency={(v) => set('maintenance_frequency', v)} />
                      <CostRow label="Other recurring cost" amount={state.other_cost_amount} frequency={state.other_cost_frequency}
                        onAmount={(v) => set('other_cost_amount', v)} onFrequency={(v) => set('other_cost_frequency', v)} />
                      {(leaseRelevant || state.lease_amount.trim() !== '' || state.lease_frequency != null) && (
                        <CostRow label="Lease payment" amount={state.lease_amount} frequency={state.lease_frequency}
                          onAmount={(v) => set('lease_amount', v)} onFrequency={(v) => set('lease_frequency', v)} />
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <Field label="Escrow Required?">
                          <Select
                            value={state.escrow_required_state}
                            onValueChange={(v) => set('escrow_required_state',
                              (v === 'unspecified' ? 'unspecified' : v) as EscrowRequiredState | 'unspecified')}
                          >
                            <SelectTrigger aria-label="Escrow Required?"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="unspecified">Not disclosed</SelectItem>
                              <SelectItem value="required">Required</SelectItem>
                              <SelectItem value="not_required">Not required</SelectItem>
                              <SelectItem value="not_disclosed">Explicitly not disclosed</SelectItem>
                            </SelectContent>
                          </Select>
                        </Field>
                        {(state.escrow_required_state === 'required' || state.escrow_amount.trim() !== '' || state.escrow_frequency != null) && (
                          <>
                            <NumField label="Escrow Deduction Amount ($ per period)" value={state.escrow_amount}
                              onChange={(v) => set('escrow_amount', v)} />
                            <Field label="Escrow Deduction Frequency">
                              <FreqSelect ariaLabel="Escrow Deduction Frequency" value={state.escrow_frequency}
                                onChange={(v) => set('escrow_frequency', v)} />
                            </Field>
                          </>
                        )}
                      </div>
                      {state.escrow_required_state === 'required' && (
                        <p className="text-xs text-muted-foreground">
                          Enter the amount deducted each selected period, not the total escrow target.
                        </p>
                      )}
                      {state.escrow_required_state !== 'required' && (state.escrow_amount.trim() !== '' || state.escrow_frequency != null) && (
                        <p className="text-xs text-muted-foreground">
                          Escrow is not marked required, so clear this stale escrow amount and frequency before publishing.
                        </p>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <Field label="Forced Dispatch?">
                      <YesNoSelect ariaLabel="Forced Dispatch?" value={state.forced_dispatch}
                        onChange={(v) => set('forced_dispatch', v)} />
                    </Field>
                    <Field label="Pets Allowed?">
                      <YesNoSelect ariaLabel="Pets Allowed?" value={state.pets_allowed}
                        onChange={(v) => set('pets_allowed', v)} />
                    </Field>
                    <Field label="Riders Allowed?">
                      <YesNoSelect ariaLabel="Riders Allowed?" value={state.riders_allowed}
                        onChange={(v) => set('riders_allowed', v)} />
                    </Field>
                  </div>
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Benefits & Equipment */}
            <AccordionItem value="benefits" data-testid="group-benefits">
              <AccordionTrigger>Benefits & Equipment</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-4 pt-2">
                  <Field label="Equipment Year / Truck Info">
                    <Input value={state.equipment_year} onChange={(e) => set('equipment_year', e.target.value)}
                      placeholder="2020–2024 Freightliner Cascadia" aria-label="Equipment Year / Truck Info" />
                  </Field>
                  <Field label="Actual Benefits (health, retirement, PTO)">
                    <Textarea rows={3} value={state.actual_benefits}
                      onChange={(e) => set('actual_benefits', e.target.value)}
                      placeholder="Medical after 60 days, 401k with match, 2 weeks PTO"
                      aria-label="Actual Benefits" />
                  </Field>
                </div>
              </AccordionContent>
            </AccordionItem>

            {/* Driver Requirements & Description */}
            <AccordionItem value="requirements" data-testid="group-requirements">
              <AccordionTrigger>Driver Requirements & Lanes</AccordionTrigger>
              <AccordionContent>
                <div className="space-y-4 pt-2">
                  <Field label="Typical Lanes" helper='One per line — "Dallas, TX → Houston, TX"'>
                    <Textarea rows={3} value={state.typical_lanes}
                      onChange={(e) => set('typical_lanes', e.target.value)}
                      placeholder={'Dallas, TX → Houston, TX\nMidwest → Southeast'}
                      aria-label="Typical Lanes" />
                  </Field>
                  <StructuredQualificationCriteria state={state} set={set} />
                  <Field label="Requirements" helper="Experience, CDL class, endorsements, MVR/drug test.">
                    <Textarea rows={4} value={state.requirements}
                      onChange={(e) => set('requirements', e.target.value)}
                      placeholder={'• 1 year OTR experience\n• Class A CDL\n• Clean MVR last 3 years'}
                      aria-label="Requirements" />
                  </Field>
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>

          <StageNav
            onPrev={goPrev}
            onNext={goNext}
            isFirst={false}
            isLast={false}
            onSaveDraft={telegramDraft ? undefined : handleSaveDraft}
            saveDraftDisabled={pending || !readiness.canSaveDraft || !staffCanSaveDraft}
            saveDraftLabel={saveDraftLabel}
          />
        </Card>
      )}

      {stage === 'review' && (
        <div className="space-y-5" data-testid="stage-review">
          <StageHeader
            step={4}
            title="Review & Publish"
            subtitle="Confirm the checklist and preview drivers will see. Publish when you're ready."
          />

          {staffOwnerProfileNotice}
          {staffPermissionNotice}
          {optionalBlockerNotice}
          {saveDraftReasonNotice}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <PublicationChecklist readiness={readiness} />
            <DriverPreview state={state} readiness={readiness} coverageMode={coverageMode} />
          </div>

          <Card className="p-5 sm:p-6 border-border/60 space-y-4">
            <label className="flex min-h-[44px] items-center gap-3 cursor-pointer">
              <Checkbox
                checked={state.transparency_confirmed}
                onCheckedChange={(v) => set('transparency_confirmed', !!v)}
                className="mt-0.5"
                aria-label="Transparency confirmation"
              />
              <span className="text-sm text-foreground leading-snug">
                I confirm this opportunity is accurate: pay, miles, costs, and estimated earnings are labeled
                with their source.
              </span>
            </label>
            {!state.transparency_confirmed && (
              <p
                className="text-xs font-semibold text-destructive"
                data-testid="transparency-required-notice"
              >
                Required before publishing: confirm the opportunity is
                accurate by checking the box above.
              </p>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3" data-testid="form-actions">
              <Button variant="outline" onClick={goPrev} type="button">
                <ArrowLeft className="h-4 w-4" /> Back
              </Button>
              {telegramDraft ? (
                <Button
                  type="button"
                  onClick={() => { void saveTelegramDraft(); }}
                  data-testid="save-telegram-draft-changes"
                  disabled={telegramDraft.isSaving}
                >
                  <Save className="h-4 w-4" /> Save Changes
                </Button>
              ) : (
                <>
                  <Button variant="outline" onClick={handleSaveDraft}
                    data-testid="save-draft-opportunity"
                    disabled={pending || !readiness.canSaveDraft || !staffCanSaveDraft}>
                    <Save className="h-4 w-4" /> {saveDraftLabel}
                  </Button>
                  <Button onClick={() => save('publish')}
                    data-testid="publish-opportunity"
                    disabled={pending || !readiness.canPublish || atActiveLimit || !staffCanPublish}>
                    <Send className="h-4 w-4" /> Publish Opportunity

                  </Button>
                </>
              )}
            </div>
            {telegramDraft && (
              <p
                className="mt-3 text-xs text-muted-foreground sm:text-right"
                data-testid="telegram-draft-return-hint"
              >
                Nothing is posted from this page. Save your changes, then open{' '}
                <a
                  href="https://t.me/HaulTrackerBot"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-primary underline-offset-2 hover:underline"
                >
                  @HaulTrackerBot
                </a>
                , tap Refresh Review, then tap Confirm to post.
              </p>
            )}
            {/* Staff permission notice renders at the top of every stage
                (Essentials, Optional Details, Review), D2. */}
            {atActiveLimit && (
              <p
                className="mt-3 text-xs text-destructive sm:text-right"
                data-testid="form-active-opportunity-limit-message"
              >
                {activeLimitMessage}
              </p>
            )}


          </Card>
        </div>
      )}
    </div>
  );
}

/* ---------------- stage primitives ---------------- */

function StageTabs({
  current,
  onSelect,
  hiddenStages,
}: {
  current: StageKey;
  onSelect: (k: StageKey) => void;
  /** RB-3B-B — stages suppressed in Telegram draft edit mode. */
  hiddenStages?: StageKey[];
}) {
  return (
    <div
      role="tablist"
      aria-label="Opportunity authoring stages"
      className="flex flex-wrap gap-2"
      data-testid="stage-tabs"
    >
      {STAGES.map((s, i) => {
        if (hiddenStages?.includes(s.key)) return null;
        const active = s.key === current;
        return (
          <button
            key={s.key}
            type="button"
            role="tab"
            aria-selected={active}
            aria-current={active ? 'step' : undefined}
            onClick={() => onSelect(s.key)}
            data-testid={`stage-tab-${s.key}`}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
              active
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card text-muted-foreground border-border/60 hover:border-primary/40 hover:text-foreground'
            }`}
          >
            <span className="tabular-nums text-xs opacity-70 mr-1.5">{i + 1}</span>
            {s.label}
          </button>
        );
      })}
    </div>
  );
}

function StageHeader({ step, title, subtitle }: { step: number; title: string; subtitle: string }) {
  return (
    <div>
      <p className="text-xs font-black uppercase tracking-widest text-primary">Step {step} of {STAGES.length}</p>
      <h2 className="text-lg font-black text-foreground mt-1">{title}</h2>
      <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
    </div>
  );
}

function StageNav({
  onPrev, onNext, isFirst, isLast, onSaveDraft, saveDraftDisabled, saveDraftLabel,
}: {
  onPrev: () => void;
  onNext: () => void;
  isFirst: boolean;
  isLast: boolean;
  onSaveDraft?: () => void;
  saveDraftDisabled?: boolean;
  saveDraftLabel?: string;
}) {
  return (
    <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-3 pt-2">
      <Button type="button" variant="outline" onClick={onPrev} disabled={isFirst}>
        <ArrowLeft className="h-4 w-4" /> Back
      </Button>
      <div className="flex flex-col-reverse sm:flex-row gap-3">
        {onSaveDraft && (
          <Button
            type="button"
            variant="outline"
            onClick={onSaveDraft}
            disabled={saveDraftDisabled}
            data-testid="save-draft-opportunity-early"
          >
            <Save className="h-4 w-4" /> {saveDraftLabel ?? 'Save Draft'}
          </Button>
        )}
        <Button type="button" onClick={onNext} disabled={isLast}>
          Continue <ArrowRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/* ---------------- hiring coverage ---------------- */

function HiringCoverageEditor({
  state, mode, onModeChange, onCityChange, onStateChange, onStatesChange, error, onBlur,
}: {
  state: State;
  mode: HiringCoverageMode | null;
  error?: string;
  onBlur?: () => void;
  onModeChange: (m: HiringCoverageMode) => void;
  onCityChange: (v: string) => void;
  onStateChange: (v: string) => void;
  onStatesChange: (list: string[]) => void;
}) {
  const modeOptions: Array<{ value: HiringCoverageMode; label: string }> = [
    { value: 'nationwide', label: 'Nationwide — Lower 48' },
    { value: 'selected', label: 'Selected States' },
    { value: 'local', label: 'Local / Metro Area' },
  ];

  const toggleState = (code: string) => {
    const has = state.hiring_states.includes(code);
    const next = has
      ? state.hiring_states.filter((c) => c !== code)
      : [...state.hiring_states, code].sort();
    onStatesChange(next);
  };

  return (
    <div className="space-y-3" data-testid="hiring-coverage" onBlur={onBlur}>
      <Field
        label="Hiring Coverage"
        required
        fieldKey="hiring_coverage"
        error={error}
        helper={mode === null ? 'Choose how drivers find this job.' : undefined}
      >
        <div className="flex flex-wrap gap-2" data-testid="hiring-coverage-modes" role="radiogroup" aria-label="Hiring Coverage">
          {modeOptions.map((o) => {
            const active = o.value === mode;
            return (
              <button
                key={o.value}
                type="button"
                role="radio"
                aria-checked={active}
                aria-pressed={active}
                onClick={() => onModeChange(o.value)}
                data-testid={`coverage-mode-${o.value}`}
                className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-card text-muted-foreground border-border/60 hover:border-primary/40 hover:text-foreground'
                }`}
              >
                {o.label}
              </button>
            );
          })}
        </div>
      </Field>

      {mode === 'nationwide' && (
        <p className="text-xs text-muted-foreground rounded-md bg-muted/30 px-3 py-2" data-testid="coverage-nationwide-hint">
          Drivers in all 48 contiguous states will see this opportunity.
        </p>
      )}

      {mode === 'selected' && (
        <div className="space-y-2" data-testid="coverage-selected">
          <p className="text-xs text-muted-foreground">
            Choose one or more contiguous states. AK, HI, and DC are not eligible.
          </p>
          <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-8 gap-2">
            {LOWER_48_STATE_CODES.map((code) => {
              const on = state.hiring_states.includes(code);
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => toggleState(code)}
                  aria-pressed={on}
                  aria-label={`Hiring state ${code}`}
                  data-testid={`coverage-state-${code}`}
                  className={`min-h-[44px] px-2 py-1.5 rounded-md text-xs font-bold border transition-colors ${
                    on
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'bg-card text-muted-foreground border-border/60 hover:border-primary/40 hover:text-foreground'
                  }`}
                >
                  {code}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            {state.hiring_states.length} state{state.hiring_states.length === 1 ? '' : 's'} selected.
          </p>
        </div>
      )}

      {mode === 'local' && (
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_120px] gap-4" data-testid="coverage-local">
          <Field label="Hiring City" required>
            <Input value={state.hiring_city} onChange={(e) => onCityChange(e.target.value)}
              placeholder="Dallas" aria-label="Hiring City" />
          </Field>
          <Field label="Hiring State" required>
            <Input value={state.hiring_state} onChange={(e) => onStateChange(e.target.value)}
              placeholder="TX" aria-label="Hiring State" />
          </Field>
        </div>
      )}
    </div>
  );
}

/* ---------------- review composition ---------------- */

function PublicationChecklist({
  readiness,
}: { readiness: ReturnType<typeof validateOpportunityReadiness> }) {
  const blockers = readiness.blockingReasons;
  const warnings = readiness.warnings;
  const ok = blockers.length === 0;

  return (
    <Card className="p-5 sm:p-6 border-border/60 space-y-4" data-testid="publication-checklist">
      <div>
        <p className="text-xs font-black uppercase tracking-widest text-primary">Publication Checklist</p>
        <p className="text-xs text-muted-foreground mt-1">
          Complete the required details before publishing. Warnings do not block publication.
        </p>
      </div>

      {ok && (
        <div
          className="flex items-start gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3"
          data-testid="publish-ok"
        >
          <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
          <div>
            <p className="text-xs font-bold text-foreground">Ready to publish</p>
            <p className="text-xs text-muted-foreground mt-0.5">No required details are missing.</p>
          </div>
        </div>
      )}

      {blockers.length > 0 && (
        <div
          className="rounded-lg border border-destructive/30 bg-destructive/5 p-3"
          data-testid="publish-blockers"
        >
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            <h4 className="text-xs font-bold text-foreground">
              {blockers.length} blocker{blockers.length === 1 ? '' : 's'}
            </h4>
          </div>
          <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-5">
            {blockers.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </div>
      )}

      {warnings.length > 0 && (
        <div
          className="rounded-lg border border-warning/30 bg-warning/5 p-3"
          data-testid="publish-warnings"
        >
          <div className="flex items-center gap-2 mb-2">
            <AlertTriangle className="h-4 w-4 text-warning" />
            <h4 className="text-xs font-bold text-foreground">
              {warnings.length} warning{warnings.length === 1 ? '' : 's'}
            </h4>
          </div>
          <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-5">
            {warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        </div>
      )}
    </Card>
  );
}


function DriverPreview({
  state, readiness, coverageMode,
}: {
  state: State;
  readiness: ReturnType<typeof validateOpportunityReadiness>;
  coverageMode: HiringCoverageMode | null;
}) {
  const fe = readiness.financialEstimate;
  const rows: Array<{ label: string; value: string }> = [];

  const payLabel = state.pay_model === 'unknown'
    ? null
    : PAY_OPTIONS.find((o) => o.value === state.pay_model)?.label ?? null;
  const grossLabel = fe.grossSource === 'derived'
    ? 'Derived'
    : fe.grossSource === 'recruiter_provided'
      ? 'Recruiter-provided'
      : null;

  const payDetails: string[] = [];
  const exactPay = exactPayBasisLabel(state);
  if (exactPay) payDetails.push(exactPay);
  else if (payLabel) payDetails.push(payLabel);
  if (fe.recurringWeeklyGross != null && grossLabel) {
    payDetails.push(`$${Math.round(fe.recurringWeeklyGross).toLocaleString()}/wk (${grossLabel})`);
  }
  if (fe.effectiveRpm != null) payDetails.push(`$${fe.effectiveRpm.toFixed(2)} RPM`);
  if (payDetails.length > 0) rows.push({ label: 'Main pay offer', value: payDetails.join(' · ') });

  const coverageValue = coverageMode === 'nationwide'
    ? 'Nationwide — Lower 48'
    : coverageMode === 'selected'
      ? state.hiring_states.length > 0
        ? `Selected states: ${state.hiring_states.join(', ')}`
        : ''
      : coverageMode === 'local' && state.hiring_city && state.hiring_state
        ? `${state.hiring_city}, ${state.hiring_state}`
        : '';
  if (coverageValue) rows.push({ label: 'Hiring coverage', value: coverageValue });

  const emLabel = state.employment_model === 'unknown'
    ? null
    : EMPLOYMENT_OPTIONS.find((o) => o.value === state.employment_model)?.label ?? null;
  if (emLabel) rows.push({ label: 'Employment arrangement', value: emLabel });

  const teamLabel = state.team_configuration === 'unspecified'
    ? null
    : TEAM_OPTIONS.find((o) => o.value === state.team_configuration)?.label ?? null;
  if (teamLabel) rows.push({ label: 'Driving configuration', value: teamLabel });

  if (state.route_type) rows.push({ label: 'Route type', value: state.route_type });
  if (state.trailer_type) rows.push({ label: 'Trailer type', value: state.trailer_type });
  if (state.home_time.trim()) rows.push({ label: 'Home time', value: state.home_time.trim() });

  // Structured qualification criteria — rendered only when actually declared.
  const minYears = Number(state.min_years_experience.trim());
  if (state.min_years_experience.trim() && Number.isFinite(minYears) && minYears >= 0) {
    rows.push({ label: 'Minimum experience', value: `${minYears}+ years` });
  }
  const criteriaClass = normalizeAuthoringCdlClass(state.required_cdl_class);
  if (criteriaClass) rows.push({ label: 'Required CDL class', value: `Class ${criteriaClass}` });
  const criteriaEndorsements = normalizeAuthoringEndorsements(state.required_endorsements);
  if (criteriaEndorsements.length > 0) {
    rows.push({ label: 'Required endorsements', value: criteriaEndorsements.join(', ') });
  }

  // Optional recurring net — only when actually available and applicable.
  if (fe.netStatus === 'available' && fe.estimatedWeeklyNet != null) {
    rows.push({
      label: 'Estimated weekly net',
      value: `$${Math.round(fe.estimatedWeeklyNet).toLocaleString()} · Before taxes`,
    });
  }

  // One-time incentives — only when > 0, always labeled separately from recurring pay.
  if (fe.oneTimeIncentiveTotal > 0) {
    rows.push({
      label: 'One-time incentives',
      value: `$${Math.round(fe.oneTimeIncentiveTotal).toLocaleString()} (paid separately from weekly earnings)`,
    });
  }

  const title = state.title.trim();
  const company = state.company_name.trim();
  const description = state.description.trim();

  return (
    <Card className="p-5 sm:p-6 border-border/60 space-y-4" data-testid="driver-preview">
      <div>
        <p className="text-xs font-black uppercase tracking-widest text-primary">Driver Preview</p>
        <p className="text-xs text-muted-foreground mt-1">
          This is how the populated opportunity details will appear to drivers.
        </p>
      </div>

      {(title || company) && (
        <div className="space-y-2">
          {title && (
            <h3 className="text-xl font-black text-foreground leading-tight">{title}</h3>
          )}
          {company && (
            <p className="text-sm font-semibold text-muted-foreground">{company}</p>
          )}
        </div>
      )}


      {rows.length > 0 && (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="driver-preview-rows">
          {rows.map((r) => (
            <div
              key={r.label}
              className="rounded-lg border border-border/60 bg-card/40 px-3 py-2"
              data-testid={`preview-row-${r.label.toLowerCase().replace(/[^a-z]+/g, '-')}`}
            >
              <dt className="text-xs uppercase tracking-wider font-semibold text-muted-foreground">
                {r.label}
              </dt>
              <dd className="text-sm font-black text-foreground mt-0.5">{r.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {description && (
        <div className="pt-2 border-t border-border/40">
          <p className="text-xs uppercase tracking-wider font-semibold text-muted-foreground mb-1">
            About this role
          </p>
          <p className="text-sm text-foreground whitespace-pre-line">{description}</p>
        </div>
      )}
    </Card>
  );
}

/* ---------------- primitives ---------------- */

function Field({
  label, required, helper, error, fieldKey, children,
}: {
  label: string;
  required?: boolean;
  helper?: string;
  error?: string;
  fieldKey?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5" data-field-key={fieldKey}>
      <Label className="text-xs font-semibold text-foreground">
        {label} {required && <span className="text-primary">*</span>}
      </Label>
      {children}
      {helper && <p className="text-xs text-muted-foreground">{helper}</p>}
      {error && (
        <p className="text-xs text-destructive" role="alert" data-testid={`field-error-${fieldKey}`}>
          {error}
        </p>
      )}
    </div>
  );
}

function NumField({
  label, value, onChange, required, error, fieldKey, onBlur, step = '0.01',
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  error?: string;
  fieldKey?: string;
  onBlur?: () => void;
  step?: string;
}) {
  return (
    <Field label={label} required={required} error={error} fieldKey={fieldKey}>
      <Input type="number" inputMode="decimal" min={0} step={step} aria-label={label}
        aria-required={required || undefined} aria-invalid={error ? true : undefined}
        value={value} onChange={(e) => onChange(e.target.value)} onBlur={onBlur} />
    </Field>
  );
}

function SelectField({ ariaLabel, value, options, onChange, onBlur }: {
  ariaLabel: string; value: string; options: readonly string[]; onChange: (v: string) => void;
  onBlur?: () => void;
}) {
  return (
    <Select value={value || 'unset'} onValueChange={(v) => onChange(v === 'unset' ? '' : v)}>
      <SelectTrigger aria-label={ariaLabel} onBlur={onBlur}><SelectValue placeholder="Select…" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="unset">Select…</SelectItem>
        {options.map((o) => <SelectItem key={o} value={o}>{o}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function YesNoSelect({ ariaLabel, value, onChange, onBlur }: {
  ariaLabel: string; value: YesNoUnknown; onChange: (v: YesNoUnknown) => void;
  onBlur?: () => void;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as YesNoUnknown)}>
      <SelectTrigger aria-label={ariaLabel} onBlur={onBlur}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="unknown">Not disclosed</SelectItem>
        <SelectItem value="yes">Yes</SelectItem>
        <SelectItem value="no">No</SelectItem>
      </SelectContent>
    </Select>
  );
}

function FreqSelect({ ariaLabel, value, onChange, onBlur }: {
  ariaLabel: string; value: RecurringFrequency | null; onChange: (v: RecurringFrequency | null) => void;
  onBlur?: () => void;
}) {
  return (
    <Select value={value ?? 'unset'} onValueChange={(v) => onChange(v === 'unset' ? null : (v as RecurringFrequency))}>
      <SelectTrigger aria-label={ariaLabel} onBlur={onBlur}><SelectValue placeholder="Not disclosed" /></SelectTrigger>
      <SelectContent>
        <SelectItem value="unset">Not disclosed</SelectItem>
        {FREQ_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function ChipRow<T extends string>({ value, options, onChange, testId, onBlur }: {
  value: T | null;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  testId?: string;
  onBlur?: () => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" data-testid={testId} onBlur={onBlur}>
      {options.map((o) => {
        const selected = value === o.value;
        return (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={`min-h-[44px] px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors ${
              selected
                ? 'bg-primary text-primary-foreground border-primary'
                : 'bg-card text-muted-foreground border-border/60 hover:border-primary/40 hover:text-foreground'
            }`}
            aria-pressed={selected}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function CostRow({ label, amount, frequency, onAmount, onFrequency }: {
  label: string; amount: string; frequency: RecurringFrequency | null;
  onAmount: (v: string) => void; onFrequency: (v: RecurringFrequency | null) => void;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid={`cost-row-${label.toLowerCase().replace(/[^a-z]+/g, '-')}`}>
      <NumField label={`${label} amount ($)`} value={amount} onChange={onAmount} />
      <Field label={`${label} frequency`}>
        <FreqSelect ariaLabel={`${label} frequency`} value={frequency} onChange={onFrequency} />
      </Field>
    </div>
  );
}

function MixedComponentsEditor({ components, onChange }: {
  components: CanonicalAuthoringMixedComponent[];
  onChange: (v: CanonicalAuthoringMixedComponent[]) => void;
}) {
  const update = (i: number, patch: Partial<CanonicalAuthoringMixedComponent>) => {
    onChange(components.map((c, idx) => idx === i ? { ...c, ...patch } : c));
  };
  const add = () => onChange([...components, { label: '', amount: '', frequency: null }]);
  const remove = (i: number) => onChange(components.filter((_, idx) => idx !== i));

  return (
    <div className="space-y-3" data-testid="mixed-components-editor">
      {components.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Add at least two named components (e.g. CPM base + weekly guarantee).
        </p>
      )}
      {components.map((c, i) => (
        <div key={i} className="grid grid-cols-1 sm:grid-cols-[1fr_140px_180px_auto] gap-2 items-end"
          data-testid={`mixed-component-${i}`}>
          <Field label={`Component ${i + 1} label`} required>
            <Input value={c.label} onChange={(e) => update(i, { label: e.target.value })}
              placeholder="CPM base" aria-label={`Mixed component ${i + 1} label`} />
          </Field>
          <NumField label="Amount ($)" required value={c.amount}
            onChange={(v) => update(i, { amount: v })} />
          <Field label="Frequency" required>
            <FreqSelect ariaLabel={`Mixed component ${i + 1} frequency`} value={c.frequency}
              onChange={(v) => update(i, { frequency: v })} />
          </Field>
          <Button variant="outline" size="sm" type="button" onClick={() => remove(i)}
            className="min-h-[44px] min-w-[44px]"
            aria-label={`Remove mixed component ${i + 1}`}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" onClick={add}>
        <Plus className="h-4 w-4" /> Add pay component
      </Button>
    </div>
  );
}
