/**
 * Guided assistant without spend: deterministic topic search across guided-help
 * audiences. Data intents answer only when an authorized snapshot is supplied;
 * the launcher does not supply one, so it directs users to Reports instead.
 */
import { GUIDE_TOPICS, type GuideTopic } from '@/components/assistant/guidedTopics';
import type { GuideAudience } from '@/components/assistant/HaulTrackerAssistantLauncher';

export interface GuidedDataSnapshot {
  weekRevenue?: number;
  weekLoads?: number;
  bestLane?: string;
  bestLaneRpm?: number;
  deadheadPct?: number;
  unpaidCount?: number;
  unpaidTotal?: number;
}

export type GuidedIntent =
  | 'week_earnings' | 'best_lane' | 'who_owes_me' | 'deadhead' | 'unknown';

const INTENT_PATTERNS: [GuidedIntent, RegExp][] = [
  ['week_earnings', /what did i (make|earn)|how much.*(this week|week)|week.*(revenue|earnings|pay)/i],
  ['best_lane', /best lane|which lane|top lane/i],
  ['who_owes_me', /who owes|unpaid|awaiting payment|still owed/i],
  ['deadhead', /deadhead|empty miles/i],
];

export function classifyGuidedIntent(question: string): GuidedIntent {
  for (const [intent, re] of INTENT_PATTERNS) if (re.test(question)) return intent;
  return 'unknown';
}

const money = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;

export function answerGuidedIntent(question: string, data: GuidedDataSnapshot): string | null {
  switch (classifyGuidedIntent(question)) {
    case 'week_earnings':
      return data.weekRevenue != null
        ? `This week you have ${data.weekLoads ?? 0} load(s) totaling an estimated ${money(data.weekRevenue)}. See Reports for the full breakdown.`
        : 'Open Reports to see this week\'s revenue from your logged loads.';
    case 'best_lane':
      return data.bestLane
        ? `Your best lane is ${data.bestLane}${data.bestLaneRpm != null ? ` at $${data.bestLaneRpm.toFixed(2)}/mi` : ''}, from your own load history.`
        : 'Log a few loads on the same lanes and Lane Insights will rank them by rate per mile.';
    case 'who_owes_me':
      return data.unpaidCount != null
        ? data.unpaidCount === 0
          ? 'No loads are awaiting payment entry right now.'
          : `${data.unpaidCount} load(s) are awaiting payment${data.unpaidTotal != null ? `, about ${money(data.unpaidTotal)} expected` : ''}.`
        : 'Check your loads list for loads awaiting payment entry.';
    case 'deadhead':
      return data.deadheadPct != null
        ? `Your deadhead is ${data.deadheadPct.toFixed(0)}% of operating miles. Above 25% is the watch line; booking reloads near drop-offs cuts it fastest.`
        : 'Deadhead percentage appears in Reports once loads with miles are logged.';
    default:
      return null;
  }
}

export interface GuidedSearchHit {
  id: string;
  audience: GuideAudience;
  label: string;
  body?: string;
  to?: string;
  links: NonNullable<GuideTopic['links']>;
  score: number;
}

const SEARCH_SYNONYMS: Record<string, string[]> = {
  photo: ['screenshot', 'ocr'],
  paycheck: ['settlement'],
  invite: ['company', 'connections', 'accept'],
  job: ['opportunity', 'quick', 'post'],
  qr: ['qr', 'proof'],
  ai: ['ai', 'guided', 'help'],
};

/** Keyword search over all guided audiences, current audience ranked first. */
export function searchGuidedTopics(audience: GuideAudience, query: string): GuidedSearchHit[] {
  const normalized = query.toLowerCase().trim();
  const terms = normalized.split(/[^a-z0-9/]+/).filter(Boolean);
  if (!terms.length) return [];
  const expanded = terms.flatMap((term) => [term, ...(SEARCH_SYNONYMS[term] ?? [])]);
  const hits: GuidedSearchHit[] = [];
  const seen = new Set<string>();
  const audiences = [audience, ...(Object.keys(GUIDE_TOPICS) as GuideAudience[]).filter((a) => a !== audience)];
  for (const hitAudience of audiences) {
    const walk = (topics: GuideTopic[]) => {
      for (const t of topics) {
        const hay = `${t.id} ${t.label} ${t.body ?? ''} ${t.keywords ?? ''} ${(t.links ?? []).map((l) => `${l.label} ${l.hint}`).join(' ')}`.toLowerCase();
        const phraseScore = normalized.length > 2 && hay.includes(normalized) ? 10 : 0;
        const termScore = expanded.reduce((score, term) => score + (hay.includes(term) ? 1 : 0), 0);
        const audienceScore = hitAudience === audience ? 3 : 0;
        const score = phraseScore + termScore + audienceScore;
        const dedupeKey = `${t.label}|${t.body ?? ''}`;
        if (termScore > 0 && !seen.has(dedupeKey)) {
          seen.add(dedupeKey);
          hits.push({ id: t.id, audience: hitAudience, label: t.label, body: t.body, to: t.links?.[0]?.to, links: t.links ?? [], score });
        }
        if (t.children) walk(t.children);
      }
    };
    walk(GUIDE_TOPICS[hitAudience] ?? []);
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 5);
}

export function guidedAnswer(question: string, audience: GuideAudience, data: GuidedDataSnapshot = {}): { text: string; hits: GuidedSearchHit[] } {
  const intent = answerGuidedIntent(question, data);
  if (intent) return { text: intent, hits: [] };
  const hits = searchGuidedTopics(audience, question);
  if (hits.length) return { text: 'Here is the closest guided help:', hits };
  return { text: 'Search guided help for Company Connections, Driver Report Card, /status, proof and QR, verified reviews, creator referrals, Quick Post, screenshots, plans, or your role. For your own numbers, open Reports. This is guided help, not AI.', hits: [] };
}
