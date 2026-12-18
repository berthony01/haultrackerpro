import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  resolveAiMode, aiSpendAllowed, reserveAiUsage, callGatewayBounded,
  DAILY_CAPS, INPUT_CAPS, MAX_TOKENS,
} from '../../supabase/functions/_shared/ai-guard';
import {
  laneAdviceText, weeklyReportText, taxTipsText, parseExpensesDeterministic,
  parseNumberWords, parseOpportunityDeterministic, parseRateconDeterministic,
  analyzeContractDeterministic, rewriteClauseDeterministic, articleOutlineDeterministic,
} from '../../supabase/functions/_shared/deterministic';
import { parseExpensesText } from '@/lib/parseExpenseText';
import { guidedAnswer, classifyGuidedIntent, searchGuidedTopics } from '@/lib/guidedAssistant';

const env = (m: Record<string, string>) => (n: string) => m[n];

describe('AI_MODE master switch', () => {
  it('defaults to deterministic (zero spend) when unset or garbage', () => {
    expect(resolveAiMode(env({}))).toBe('deterministic');
    expect(resolveAiMode(env({ AI_MODE: 'banana' }))).toBe('deterministic');
    expect(aiSpendAllowed('parse_opportunity', env({}))).toBe(false);
    expect(aiSpendAllowed('analyze_contract', env({ AI_CONTRACT_ENABLED: 'true' }))).toBe(false);
  });
  it('requires AI_MODE=ai AND per-feature flag', () => {
    expect(aiSpendAllowed('parse_expense', env({ AI_MODE: 'ai' }))).toBe(false);
    expect(aiSpendAllowed('parse_expense', env({ AI_MODE: 'ai', AI_INSIGHT_ENABLED: 'true' }))).toBe(true);
    expect(aiSpendAllowed('rewrite_clause', env({ AI_MODE: 'ai', AI_INSIGHT_ENABLED: 'true' }))).toBe(false);
    expect(aiSpendAllowed('assistant_chat', env({ AI_MODE: 'deterministic', ASSISTANT_CHAT_ENABLED: 'true' }))).toBe(false);
  });
  it('caps match Bert-approved spec', () => {
    expect(DAILY_CAPS.parse_expense).toBe(30);
    expect(DAILY_CAPS.parse_ratecon).toBe(30);
    expect(DAILY_CAPS.parse_opportunity).toBe(20);
    expect(DAILY_CAPS.lane_advice).toBe(4);
    expect(DAILY_CAPS.weekly_report).toBe(4);
    expect(DAILY_CAPS.tax_tips).toBe(4);
    expect(DAILY_CAPS.rewrite_clause).toBe(10);
    expect(DAILY_CAPS.analyze_contract).toBe(5);
    expect(DAILY_CAPS.article_draft).toBe(5);
    expect(INPUT_CAPS.parse_opportunity).toBe(20000);
    expect(MAX_TOKENS.parse_expense).toBeGreaterThan(0);
  });
});

describe('reserve-then-call ledger (mocked, no paid calls)', () => {
  it('passes cap + workspace to RPC and fails closed on error', async () => {
    const rpc = vi.fn(async () => ({ data: { allowed: true, usage_id: 'u1', alert_80: true }, error: null }));
    const r = await reserveAiUsage({ rpc }, { userId: 'user-1', workspaceId: 'ws-1', feature: 'parse_opportunity', inputChars: 100, model: 'm' });
    expect(r.allowed).toBe(true);
    expect(r.alert_80).toBe(true);
    expect(rpc).toHaveBeenCalledWith('ai_reserve_usage', expect.objectContaining({ _daily_cap: 20, _workspace_id: 'ws-1' }));
    const bad = await reserveAiUsage({ rpc: async () => ({ data: null, error: { message: 'x' } }) },
      { userId: 'u', feature: 'parse_expense', inputChars: 1, model: 'm' });
    expect(bad.allowed).toBe(false);
  });
  it('gateway call is bounded: max_tokens, abort signal, no retry', async () => {
    const fetchFn = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }] }), { status: 200 }));
    const out = await callGatewayBounded({ apiKey: 'k', feature: 'lane_advice', model: 'm', systemPrompt: 's', userPrompt: 'u', fetchFn: fetchFn as never });
    expect(out.content).toBe('ok');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const body = JSON.parse((fetchFn.mock.calls[0][1] as RequestInit).body as string);
    expect(body.max_tokens).toBe(MAX_TOKENS.lane_advice);
    expect((fetchFn.mock.calls[0][1] as RequestInit).signal).toBeTruthy();
  });
});

describe('deterministic templates', () => {
  it('lane advice uses real numbers and not-enough-data guard', () => {
    const t = laneAdviceText({ totalLoads: 20, avgRPM: 2.4, overallDeadheadPct: 30, potentialWeeklyGain: 180,
      bestLane: { route: 'Dallas → Houston', avgRPM: 3.1, count: 6 }, worstLane: { route: 'Dallas → Laredo', avgRPM: 1.8, count: 5 } });
    expect(t).toContain('Dallas → Houston');
    expect(t).toContain('$3.10/mi');
    expect(t).toContain('30%');
    expect(laneAdviceText({ totalLoads: 2 })).toContain('Not enough lane data');
  });
  it('weekly report flags deadhead and unpaid', () => {
    const t = weeklyReportText({ totalLoads: 5, estimatedRevenue: 6000, avgRPM: 2.5, deadheadPct: 31, unpaidLoads: 2, unpaidEstimated: 2400, weekExpenses: 1500 });
    expect(t).toContain('31%');
    expect(t).toContain('awaiting payment');
    expect(weeklyReportText({ totalLoads: 0 })).toContain('No loads');
  });
  it('tax checklist lists missing categories with disclaimer', () => {
    const t = taxTipsText({ estimatedTax: 4200, grossRevenue: 40000, netProfit: 18000, expenseCategories: { Fuel: 9000, Other: 300 } });
    expect(t).toContain('No expenses logged yet');
    expect(t).toContain('not tax advice');
  });
});

describe('deterministic parsers', () => {
  it('expense: number words + multi-split + dictionary', () => {
    expect(parseNumberWords('forty five')).toBe(45);
    expect(parseNumberWords('one hundred twenty')).toBe(120);
    const multi = parseExpensesDeterministic('forty five dollars for fuel and $12 lunch at Subway');
    expect(multi).toHaveLength(2);
    expect(multi[0]).toMatchObject({ amount: 45, category: 'Fuel' });
    expect(multi[1]).toMatchObject({ amount: 12, category: 'Meals' });
    const ui = parseExpensesText('$40 tolls and 25 dollars parking');
    expect(ui).toHaveLength(2);
    expect(ui[0].category).toBe('Tolls');
  });
  it('opportunity: single cpm, explicit states, negation, requirements', () => {
    const o = parseOpportunityDeterministic(
      'ABC Logistics hiring company drivers\nRegional dry van out of Dallas, TX. Pay $0.65/mile, average 2,800 miles per week. Home weekends. No forced dispatch. Pets allowed. Sign-on bonus $2,000. 2 years experience required. CDL-A required. Call 555-123-4567');
    expect(o.cpm).toBe(0.65);
    expect(o.company_name).toBe('ABC Logistics');
    expect(o.hiring_state).toBe('TX');
    expect(o.forced_dispatch).toBe(false);
    expect(o.pets_allowed).toBe(true);
    expect(o.sign_on_bonus).toBe(2000);
    expect(o.min_years_experience).toBe(2);
    expect(o.required_cdl_class).toBe('A');
    expect(String(o.description)).not.toContain('555');
  });
  it('opportunity: range omits cpm and preserves pay wording', () => {
    const o = parseOpportunityDeterministic('Hiring OTR drivers\nPay $0.70-$0.75 per mile depending on experience. Reefer freight out of Memphis, TN.');
    expect(o.cpm).toBeUndefined();
    expect(o.pay_model).toBe('mixed');
    expect(String(o.description)).toContain('0.70');
  });
  it('ratecon: labels, mileage warning, never estimated_pay', () => {
    const r = parseRateconDeterministic('Pickup: Dallas, TX\nDelivery: Houston, TX\nLoaded miles: 240\nDeadhead miles: 40\nTotal miles: 300\nRate per mile: $2.50');
    expect(r.pickup_location).toBe('Dallas, TX');
    expect(r.loaded_miles).toBe(240);
    expect(r.mileage_warning).toBeTruthy();
    expect(r.estimated_pay).toBeUndefined();
  });
  it('contract lexicon + clause template + article outline', () => {
    const a = analyzeContractDeterministic('Driver escrow of $2,500 will be deducted weekly. Company may chargeback any claim. This agreement includes a non-compete for 12 months.');
    expect(a.clauses.map((c) => c.clause_type)).toContain('escrow');
    expect(a.plain_summary).toContain('not AI');
    const rw = rewriteClauseDeterministic('An escrow account of $2,500 shall be funded by weekly deductions of $100.');
    expect(rw.plain_english).toContain('escrow');
    expect(rw.reminder).toContain('not legal advice');
    const art = articleOutlineDeterministic({ topic: 'Deadhead Miles Guide', related_links: ['/pricing'] });
    expect(art.slug).toBe('deadhead-miles-guide');
    expect(art.content).toContain('## ');
  });
});

describe('guided assistant (no spend)', () => {
  it('routes data intents and searches topics', () => {
    expect(classifyGuidedIntent('what did I make this week')).toBe('week_earnings');
    expect(guidedAnswer('what did I make this week', 'self_driver', { weekRevenue: 5200, weekLoads: 4 }).text).toContain('$5,200');
    expect(searchGuidedTopics('self_driver', 'add load').length).toBeGreaterThan(0);
    expect(guidedAnswer('quantum bananas', 'self_driver').text).toContain('not AI');
  });
});

describe('edge + migration wiring (source checks)', () => {
  const read = (f: string) => readFileSync(join(process.cwd(), f), 'utf8');
  it('ai-insight gates direct parse_opportunity pre-spend, delegated unchanged', () => {
    const s = read('supabase/functions/ai-insight/index.ts');
    expect(s).toContain('resolve_recruiter_actor_for_user');
    expect(s).toContain('Recruiter workspace access required');
    expect(s).toContain('resolveDelegatedRecruiterCapability');
    expect(s).toContain('aiSpendAllowed');
    expect(s).toContain('reserveAiUsage');
    expect(s).not.toContain('$80/day for 2024-2025');
  });
  it('all AI edge functions use the master switch', () => {
    for (const f of ['analyze-contract', 'rewrite-contract-clause', 'generate-resource-article-draft']) {
      expect(read(`supabase/functions/${f}/index.ts`)).toContain('aiSpendAllowed');
    }
    expect(read('supabase/functions/assistant-chat/index.ts')).toContain('AI_MODE');
  });
  it('migration is additive with service-role-only RPCs', () => {
    const m = read('supabase/migrations/20261218010000_ai_spend_closure.sql');
    expect(m).toContain('CREATE TABLE IF NOT EXISTS public.ai_usage');
    expect(m).toContain('ai_budget_config');
    expect(m).toContain('budget_exhausted');
    expect(m).toContain('resolve_recruiter_actor_for_user');
    expect(m).toContain("GRANT EXECUTE ON FUNCTION public.resolve_recruiter_actor_for_user(uuid) TO service_role");
    expect(m).not.toMatch(/DROP TABLE|DELETE FROM/);
  });
  it('UI default path makes no ai-insight calls outside paste extraction', () => {
    for (const f of ['SmartLoadAdvisor', 'TaxEstimateCard', 'WeeklyCloseout', 'VoiceExpenseModal', 'ScanLoadModal']) {
      expect(read(`src/components/${f}.tsx`)).not.toContain('ai-insight');
    }
  });
});
