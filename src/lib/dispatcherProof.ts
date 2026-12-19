/** Dispatcher Proof Profile: pure types + honest formatting.
 *
 * Every number here comes from the server RPCs in
 * 20261219040400_dispatcher_proof_profile.sql, which aggregate canonical
 * records only (dispatched loads, driver accept/decline, accessorial
 * capture, POD paperwork, repeat drivers, verified reviews). There is no
 * on-time metric because canonical loads have no appointment vs actual
 * arrival timestamps. Rates below the sample thresholds arrive as null
 * and must render as "not enough data yet", never as a made-up number.
 */

export const PROOF_SECTIONS = [
  { key: 'volume', label: 'Loads dispatched', blurb: 'Dispatched, completed, cancelled and in-progress load counts.' },
  { key: 'completion', label: 'Completion rate', blurb: 'Completed share of finished loads. Needs 10 finished loads.' },
  { key: 'acceptance', label: 'Driver acceptance', blurb: 'Accepted vs declined dispatched loads, plus median response time. Needs 10 responses.' },
  { key: 'accessorials', label: 'Detention and accessorial capture', blurb: 'Completed loads with detention or accessorial time captured. Counts only, never amounts. Needs 10 completed loads.' },
  { key: 'paperwork', label: 'Paperwork completion', blurb: 'Completed loads with POD recorded. Needs 10 completed loads.' },
  { key: 'retention', label: 'Repeat drivers', blurb: 'Drivers who completed more than one load. No driver names. Needs 5 drivers.' },
  { key: 'reviews', label: 'Verified driver reviews', blurb: 'Reviews only from drivers with a completed dispatched load. Average needs 3 reviews.' },
] as const;

export type ProofSectionKey = (typeof PROOF_SECTIONS)[number]['key'];

export interface ProofSettings {
  is_public: boolean;
  share_slug: string | null;
  share_enabled: boolean;
  has_share_link: boolean;
  headline: string | null;
  sections: Partial<Record<ProofSectionKey, boolean>>;
  show_location: boolean;
  show_dot_mc: boolean;
}

export interface ProofReview {
  id: string;
  // Null on a withdrawn review: the company sees only the
  // "Withdrawn by driver" marker with the date.
  rating: number | null;
  body: string | null;
  is_anonymous: boolean | null;
  withdrawn?: boolean;
  withdrawn_at?: string | null;
  display_name: string | null;
  dispatcher_response: string | null;
  responded_at?: string | null;
  original_rating?: number | null;
  original_body?: string | null;
  driver_updated_at?: string | null;
  resolved_at?: string | null;
  moderation_status?: string;
  report_count?: number;
  created_at: string;
  source?: string;
}

export interface ProofMetrics {
  thresholds?: { rate_min_sample: number; repeat_driver_min_sample: number; review_average_min_sample: number };
  date_from: string | null;
  date_to: string | null;
  volume?: { dispatched: number; completed: number; cancelled: number; in_progress: number; sample_size: number; insufficient_sample: boolean };
  completion?: { completed: number; cancelled: number; sample_size: number; rate: number | null; insufficient_sample: boolean };
  acceptance?: { accepted: number; declined: number; awaiting_response: number; sample_size: number; rate: number | null; median_response_hours: number | null; response_sample_size: number; insufficient_sample: boolean };
  accessorials?: { completed_loads: number; loads_with_capture: number; approved_or_included: number; denied: number; awaiting_decision: number; sample_size: number; capture_rate: number | null; insufficient_sample: boolean };
  paperwork?: { completed_loads: number; pod_recorded: number; sample_size: number; rate: number | null; insufficient_sample: boolean };
  retention?: { drivers_with_completed_loads: number; repeat_drivers: number; active_relationships: number; sample_size: number; repeat_share: number | null; insufficient_sample: boolean };
  reviews?: { count: number; sample_size: number; average_rating: number | null; driver_score?: number | null; driver_score_threshold?: number; review_date_from?: string | null; review_date_to?: string | null; insufficient_sample: boolean; items: ProofReview[] };
}

export interface OwnerProof {
  company_name: string | null;
  is_owner: boolean;
  settings: ProofSettings;
  metrics: ProofMetrics;
  moderation_reviews: ProofReview[];
}

export interface PublicProof {
  company_name: string;
  headline: string | null;
  location: string | null;
  dot_number: string | null;
  mc_number: string | null;
  dot_mc_verified: boolean;
  sections: Partial<Record<ProofSectionKey, boolean>>;
  metrics: ProofMetrics;
}

export const pct = (rate: number | null | undefined): string =>
  rate == null ? 'Not enough data yet' : `${Math.round(rate * 100)}%`;

export const sampleLabel = (sample: number, noun: string, insufficient: boolean): string =>
  insufficient
    ? `Based on ${sample} ${noun} so far. Not enough data yet for a rate.`
    : `Based on ${sample} ${noun}.`;

export const dateRangeLabel = (m: ProofMetrics): string => {
  if (!m.date_from || !m.date_to) return 'No dispatched loads recorded yet.';
  const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  return m.date_from === m.date_to
    ? `Loads recorded on ${fmt(m.date_from)}.`
    : `Loads recorded ${fmt(m.date_from)} to ${fmt(m.date_to)}.`;
};

/** Top verdict, plain words. Never invents strength the data cannot back. */
export function proofVerdict(m: ProofMetrics): { headline: string; nextAction: string } {
  const dispatched = m.volume?.dispatched ?? 0;
  const completed = m.volume?.completed ?? 0;
  if (dispatched === 0) {
    return {
      headline: 'No proof yet. No dispatched loads are recorded for this company.',
      nextAction: 'Dispatch your first load to a connected driver. Proof builds from real loads only.',
    };
  }
  if (completed < 10) {
    return {
      headline: `Early proof: ${completed} completed load${completed === 1 ? '' : 's'} recorded. Rates unlock at 10 finished loads so small samples never mislead.`,
      nextAction: 'Keep dispatching in HaulTrackerPro. Share the link when you are ready; counts show honestly even before rates unlock.',
    };
  }
  const completion = m.completion?.rate;
  const reviews = m.reviews?.count ?? 0;
  return {
    headline: `${completed} completed loads recorded${completion != null ? `, ${pct(completion)} completion on finished loads` : ''}${reviews > 0 ? `, ${reviews} verified driver review${reviews === 1 ? '' : 's'}` : ''}.`,
    nextAction: reviews === 0
      ? 'Ask drivers who finished loads with you to leave a verified review from your share link.'
      : 'Share your proof link with drivers and carriers. You control which sections they see.',
  };
}

export const slugProblem = (slug: string): string | null => {
  const s = slug.trim().toLowerCase();
  if (!s) return null;
  if (!/^[a-z0-9][a-z0-9-]{2,47}$/.test(s)) {
    return 'Use 3 to 48 lowercase letters, numbers or dashes, starting with a letter or number.';
  }
  if (['admin', 'api', 'auth', 'dashboard', 'dispatch', 'login', 'proof', 'recruiter', 'settings', 'support'].includes(s)) {
    return 'That name is reserved. Pick another.';
  }
  return null;
};

export const proofShareUrl = (origin: string, slug: string | null, token?: string | null): string => {
  const path = slug ? `/proof/dispatcher/${slug}` : '/proof/dispatcher';
  return token ? `${origin}${path}?t=${encodeURIComponent(token)}` : `${origin}${path}`;
};

/** Verified anonymous driver score label. Score only at 3+ verified
 * reviews; count and date range always show. No driver names. */
export function driverScoreLabel(m: ProofMetrics): { value: string; detail: string } {
  const r = m.reviews;
  const count = r?.count ?? 0;
  const range = r?.review_date_from
    ? ` Reviews recorded ${r.review_date_from}${r.review_date_to && r.review_date_to !== r.review_date_from ? ` to ${r.review_date_to}` : ''}.`
    : '';
  if (!r || r.driver_score == null) {
    return {
      value: 'Not enough verified driver reviews yet',
      detail: `${count} verified review${count === 1 ? '' : 's'} so far. The driver score shows at 3 verified reviews so one review never defines it.${range}`,
    };
  }
  return {
    value: `${r.driver_score} / 5 driver score`,
    detail: `From ${count} verified driver reviews. Anonymous by default; no driver names.${range}`,
  };
}
