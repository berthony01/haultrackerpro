/**
 * Guided assistant without spend: deterministic data-intent router +
 * keyword search over guided-help topics/docs. No model calls. Anything
 * outside intents/search falls back to guided help, honestly labeled.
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

export interface GuidedSearchHit { label: string; body?: string; to?: string; score: number }

/** Keyword search over guided topics (labels, bodies, link hints). */
export function searchGuidedTopics(audience: GuideAudience, query: string): GuidedSearchHit[] {
  const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  if (!terms.length) return [];
  const hits: GuidedSearchHit[] = [];
  const walk = (topics: GuideTopic[]) => {
    for (const t of topics) {
      const hay = `${t.label} ${t.body ?? ''} ${(t.links ?? []).map((l) => `${l.label} ${l.hint}`).join(' ')}`.toLowerCase();
      const score = terms.reduce((s, term) => s + (hay.includes(term) ? 1 : 0), 0);
      if (score > 0) hits.push({ label: t.label, body: t.body, to: t.links?.[0]?.to, score });
      if (t.children) walk(t.children);
    }
  };
  walk(GUIDE_TOPICS[audience] ?? []);
  return hits.sort((a, b) => b.score - a.score).slice(0, 5);
}

export function guidedAnswer(question: string, audience: GuideAudience, data: GuidedDataSnapshot = {}): { text: string; hits: GuidedSearchHit[] } {
  const intent = answerGuidedIntent(question, data);
  if (intent) return { text: intent, hits: [] };
  const hits = searchGuidedTopics(audience, question);
  if (hits.length) return { text: 'Here is the closest guided help:', hits };
  return { text: 'I can answer from your numbers (this week, best lane, who owes you, deadhead) or search guided help. Try one of those, or browse the topics below. This is guided help, not AI.', hits: [] };
}
