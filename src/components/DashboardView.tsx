import { useState, useMemo, type ReactNode } from 'react';
import { Load } from '@/hooks/useLoads';
import { getEffectiveDate, formatLocation } from '@/lib/loadUtils';
import {
  sumExpectedPay,
  sumActualPay,
  sumLoadedMiles,
  sumDeadheadMiles,
  sumOperatingMiles,
  fleetDeadheadPct,
  getLoadExpectedPay,
} from '@/lib/loadMetrics';
import { excludeCancelled, onlyFinanciallyCompleted, summarizeFinancialPeriod, FINANCIAL_TOOLTIPS } from '@/lib/financialCalculations';
import { Expense } from '@/hooks/useExpenses';
import { FuelLog } from '@/hooks/useFuelLogs';
import { useUserSettings } from '@/hooks/useUserSettings';
import { useCostProfile, computeCostProfileCPM, profileHasUsableData } from '@/hooks/useCostProfile';
import { formatCurrency, formatNumber, weekStartDayToNumber } from '@/lib/loadUtils';
import { StatCard, StatCardSkeleton } from '@/components/StatCard';
import { WeeklyFocusCard } from '@/components/WeeklyFocusCard';
import { DriverProGrantCard } from '@/components/billing/DriverProGrantCard';
// PerformanceTrends + PerformanceCharts removed (duplicated by premium ProfitOverviewChart)
// ProfitOverview removed (duplicated by premium ProfitOverviewChart + KPI row)
import { ProInsightCard } from '@/components/ProInsightCard';
import { TaxEstimateCard } from '@/components/TaxEstimateCard';
import { ProTimeSavedCard } from '@/components/ProTimeSavedCard';
import { TaxReminderBanner } from '@/components/TaxReminderBanner';
import { SmartAlertsCard } from '@/components/SmartAlertsCard';
import { FuelAnalyticsCard } from '@/components/FuelAnalyticsCard';
import { SmartLoadAdvisor } from '@/components/SmartLoadAdvisor';
import { ContributionMarginCard } from '@/components/ContributionMarginCard';
import { PersonalIntelligenceBlocks } from '@/components/PersonalIntelligenceBlocks';
import { WeeklyPulseCard } from '@/components/WeeklyPulseCard';
import { DollarSign, Route, Truck, TrendingUp, TrendingDown, AlertTriangle, MapPin, Plus, ClipboardCheck,
  ReceiptText, FileText, Receipt, Fuel, Gauge } from 'lucide-react';
import { HomeTimeDashboardCard } from '@/components/HomeTimeDashboardCard';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { startOfWeek, endOfWeek, startOfYear, endOfYear, parseISO, isWithinInterval, isValid, format } from 'date-fns';
import {
  getPresetRange as getSharedPresetRange,
  getPreviousComparisonRange,
  isDateInRange,
  type RangePresetKey,
} from '@/lib/reportRanges';
import { Shield } from 'lucide-react';
import { PremiumKpiCard } from '@/components/premium/PremiumKpiCard';
import { ProfitOverviewChart } from '@/components/premium/ProfitOverviewChart';
import { DriverScoreGauge } from '@/components/premium/DriverScoreGauge';
import { RecentLoadsPanel } from '@/components/premium/RecentLoadsPanel';
import { ExpenseDonut } from '@/components/premium/ExpenseDonut';
import { ProfitByLoadTable } from '@/components/premium/ProfitByLoadTable';
import { useDriverScorecard } from '@/hooks/useDriverScorecard';
import { RecommendedOpportunityCard } from '@/components/opportunities/RecommendedOpportunityCard';
import { OnboardingChecklistCard } from '@/components/OnboardingChecklistCard';
import { driverOnboardingChecklist } from '@/lib/lockedBatchC';
import { useCompanyDriverConnections } from '@/hooks/useCompanyDriverConnections';


interface DashboardViewProps {
  loads: Load[];
  expenses?: Expense[];
  fuelLogs?: FuelLog[];
  isLoading?: boolean;
  onNavigate?: (page: string, options?: { filter?: string }) => void;
  smartAlerts?: { alerts: any[]; dismissAlert: { mutate: (key: string) => void } };
  isPro?: boolean;
  /**
   * Phase DA-1 — safe settings of the account the dashboard belongs to. When an
   * assistant is acting for a driver this MUST be the managed driver's narrow
   * report settings, never the signed-in assistant's own settings.
   */
  settingsOverride?: Partial<Record<string, any>> | null;
  /** Phase 1N-B — when true (and onNavigate is present), render the driver
   *  "Recommended Opportunity" card between the primary dashboard grid and
   *  the ProfitByLoadTable. Default false so existing standalone consumers
   *  of DashboardView don't unexpectedly mount opportunity data hooks. */
  showRecommendedOpportunity?: boolean;
  /**
   * Phase DA-1 — true when a direct Driver Assistant is acting for a managed
   * driver. Suppresses widgets/controls bound to the SIGNED-IN user's own
   * personal driver state (home time, personal intelligence,
   * tier-up, reminders, closeout, add/action controls).
   */
  isAssistantView?: boolean;
  /**
   * Optional embedded guided Find Work conversation. Index supplies the full
   * collapsed wrapper only for the canonical self-driver dashboard (same gate
   * as before); DashboardView simply renders the slot in position.
   */
  embeddedChat?: ReactNode;
  /**
   * Mobile-only Notices & next steps strip (Index supplies it, including the
   * company-connection notice and free Pro month grant). Rendered inside
   * Money Alerts block 3 so money blocks 1-2 come first on a phone.
   * The strip itself is lg:hidden; desktop layout is unchanged.
   */
  mobileNotices?: ReactNode;
  /**
   * Desktop notices (Index supplies WhatsNew, contract actions, milestones,
   * role card, company connection, smart reminders). Rendered below the
   * money-first block so the money verdict and next action come first on
   * a computer too, same story as the phone. The node itself is lg-only.
   */
  desktopNotices?: ReactNode;
}

type PresetKey = 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'this_year' | 'all' | 'custom';

const presets: { key: PresetKey; label: string }[] = [
  { key: 'this_week', label: 'This Week' },
  { key: 'last_week', label: 'Last Week' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'this_year', label: 'This Year' },
  { key: 'all', label: 'All Time' },
  { key: 'custom', label: 'Custom' },
];

// Map dashboard preset keys to reportRanges keys where they overlap. The
// dashboard exposes `this_year`, `all`, `custom` which the shared helper does
// not — those stay handled locally below.
const SHARED_KEY: Partial<Record<PresetKey, Exclude<RangePresetKey, 'custom'>>> = {
  this_week: 'this_week',
  last_week: 'last_week',
  this_month: 'this_month',
  last_month: 'last_month',
};

function getPresetRange(key: PresetKey, weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 0): { start: Date; end: Date } {
  const shared = SHARED_KEY[key];
  if (shared) {
    const r = getSharedPresetRange(shared, weekStartsOn);
    // Helper returns YYYY-MM-DD; widen end to 23:59:59.999 so isWithinInterval
    // remains inclusive of timestamped dates (defensive — getEffectiveDate
    // currently returns date-only).
    return { start: parseISO(r.from), end: parseISO(`${r.to}T23:59:59.999`) };
  }
  // Dashboard-only keys (this_year + default fallback) — reportRanges has no
  // matching preset, so keep the math local.
  const now = new Date();
  if (key === 'this_year') return { start: startOfYear(now), end: endOfYear(now) };
  return { start: startOfWeek(now, { weekStartsOn }), end: endOfWeek(now, { weekStartsOn }) };
}

export function getTrendSuffix(key: PresetKey): string {
  switch (key) {
    case 'this_week':
    case 'last_week': return 'vs previous week';
    case 'this_month':
    case 'last_month': return 'vs previous month';
    case 'this_year': return 'vs previous year';
    case 'all': return '';
    case 'custom': return 'vs previous period';
  }
}

/**
 * Null-safe / divide-by-zero-safe trend percentage for KPI chips.
 * Returns null (chip hidden) when:
 *  - curr or prev is null/undefined/non-finite
 *  - prev === 0 (cannot compute % from a zero baseline)
 * Otherwise returns (curr - prev) / |prev| * 100.
 */
export function computeTrendPct(
  curr: number | null | undefined,
  prev: number | null | undefined,
): number | null {
  if (curr == null || prev == null) return null;
  if (!Number.isFinite(curr) || !Number.isFinite(prev)) return null;
  if (prev === 0) return null;
  const result = ((curr - prev) / Math.abs(prev)) * 100;
  if (!Number.isFinite(result)) return null;
  return result;
}

/**
 * Build the "Showing: …" label for the Dashboard date-range pills.
 * Mirrors the Loads-page wording (`MMM d, yyyy` start/end via date-fns `format`).
 * Returns null for Custom when both dates are blank.
 */
export function getShowingLabel(
  key: PresetKey,
  weekStartsOn: 0 | 1 | 2 | 3 | 4 | 5 | 6 = 0,
  customFrom?: string,
  customTo?: string,
  now: Date = new Date(),
): string | null {
  const fmt = (d: Date) => format(d, 'MMM d, yyyy');
  if (key === 'all') return 'Showing: All Time';
  if (key === 'custom') {
    const f = customFrom ? parseISO(customFrom) : null;
    const t = customTo ? parseISO(customTo) : null;
    if (f && t && isValid(f) && isValid(t)) return `Showing: ${fmt(f)} - ${fmt(t)}`;
    return null;
  }
  let start: Date; let end: Date;
  const shared = SHARED_KEY[key];
  if (shared) {
    // Delegate the four shared keys to reportRanges so DateRangeFilter and
    // DashboardView always agree on the underlying calendar window.
    const r = getSharedPresetRange(shared, weekStartsOn);
    start = parseISO(r.from);
    end = parseISO(r.to);
  } else if (key === 'this_year') {
    // Dashboard-only key — reportRanges has no 'this_year' preset.
    start = startOfYear(now); end = endOfYear(now);
  } else {
    return null;
  }
  return `Showing: ${fmt(start)} - ${fmt(end)}`;
}

/**
 * Cancelled-loads footnote shown below the Dashboard KPI strip.
 * Returns null when N <= 0 so callers can render conditionally.
 */
export function getCancelledFootnote(n: number): string | null {
  if (!n || n <= 0) return null;
  return `${n} cancelled load${n === 1 ? '' : 's'} excluded`;
}


export function DashboardView({ loads, expenses = [], fuelLogs = [], isLoading, onNavigate, smartAlerts, isPro = false, settingsOverride = null, showRecommendedOpportunity = false, isAssistantView = false, embeddedChat = null, mobileNotices = null, desktopNotices = null }: DashboardViewProps) {
  const { settings: ownSettings } = useUserSettings();
  // Phase DA-1 — managed-driver safe settings win whenever provided.
  const settings: any = settingsOverride ?? ownSettings;

  const { profile: costProfile } = useCostProfile();
  // Fix Batch 4: checklist done state is real. Connection from the
  // company-connections record; export from the last completed export.
  const connectionsQuery = useCompanyDriverConnections(undefined, !isAssistantView);
  const hasConnection = (connectionsQuery.data?.relationships ?? []).some(
    (r) => ['active', 'approved', 'accepted'].includes(String(r.status).toLowerCase()),
  );
  const hasExported = typeof window !== 'undefined' && Boolean(window.localStorage.getItem('htp_last_export_at'));
  const showPersonalWidgets = !isAssistantView;

  
  const weekStartsOn = weekStartDayToNumber(settings?.week_start_day);
  const [activePreset, setActivePreset] = useState<PresetKey>('this_week');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const trendSuffix = getTrendSuffix(activePreset);

  const showCustom = activePreset === 'custom';

  const filteredLoads = useMemo(() => {
    if (activePreset === 'all') return loads;
    if (activePreset === 'custom') {
      return loads.filter(l => {
        const d = getEffectiveDate(l);
        if (customFrom && d < customFrom) return false;
        if (customTo && d > customTo) return false;
        return true;
      });
    }
    const { start, end } = getPresetRange(activePreset, weekStartsOn);
    return loads.filter(l => {
      const d = parseISO(getEffectiveDate(l));
      return isWithinInterval(d, { start, end });
    });
  }, [loads, activePreset, customFrom, customTo, weekStartsOn]);

  const filteredExpenses = useMemo(() => {
    if (activePreset === 'all') return expenses;
    if (activePreset === 'custom') {
      return expenses.filter(e => {
        const d = e.expense_date;
        if (customFrom && d < customFrom) return false;
        if (customTo && d > customTo) return false;
        return true;
      });
    }
    const { start, end } = getPresetRange(activePreset, weekStartsOn);
    return expenses.filter(e => {
      const d = parseISO(e.expense_date);
      return isWithinInterval(d, { start, end });
    });
  }, [expenses, activePreset, customFrom, customTo, weekStartsOn]);

  const filteredFuelLogs = useMemo(() => {
    if (activePreset === 'all') return fuelLogs;
    if (activePreset === 'custom') {
      return fuelLogs.filter(f => {
        const d = f.date;
        if (customFrom && d < customFrom) return false;
        if (customTo && d > customTo) return false;
        return true;
      });
    }
    const { start, end } = getPresetRange(activePreset, weekStartsOn);
    return fuelLogs.filter(f => {
      const d = parseISO(f.date);
      return isWithinInterval(d, { start, end });
    });
  }, [fuelLogs, activePreset, customFrom, customTo, weekStartsOn]);

  // One canonical period summary, inclusive of single-counted fuel.
  const summary = useMemo(
    () => summarizeFinancialPeriod(filteredLoads, filteredExpenses, filteredFuelLogs),
    [filteredLoads, filteredExpenses, filteredFuelLogs],
  );


  const estimated = summary.estimatedPay;
  const actual = summary.actualPay;
  const loadedMiles = summary.loadedMiles;
  const deadheadMiles = summary.deadheadMiles;

  const activeLoads = useMemo(() => excludeCancelled(filteredLoads), [filteredLoads]);
  const completedLoads = useMemo(() => onlyFinanciallyCompleted(filteredLoads), [filteredLoads]);
  const paidLoads = completedLoads.filter(l => l.actual_pay_received != null);
  const paidEstimated = sumExpectedPay(paidLoads);
  const knownDifference = paidLoads.length > 0 ? actual - paidEstimated : null;

  const totalMiles = summary.totalMiles;
  const deadheadPct = summary.deadheadPct;
  const deadheadColor = deadheadPct < 15 ? 'success' : deadheadPct < 30 ? 'warning' : 'destructive';


  // ---- Premium hero KPI metrics + week-over-week trends ----
  // Driver-facing Gross Revenue uses actual when present, else expected.
  // Only completed loads earn revenue; canonical expenses already include fuel.
  const grossRevenue = summary.grossRevenue;
  const totalExpensesAmt = summary.expensesTotal;
  const netProfit = summary.netProfit;
  const netRPM = summary.netRPM;


  // Previous comparison range — matches the selected preset (not always last week).
  // - this_week → previous calendar week
  // - last_week → week before last
  // - this_month → previous calendar month
  // - last_month → month before last
  // - this_year → previous calendar year
  // - custom → equal-length prior period immediately before customFrom (null if range invalid)
  const prevRange = useMemo<{ start: Date; end: Date } | null>(() => {
    const shared = SHARED_KEY[activePreset];
    if (shared) {
      // Shared keys delegate to reportRanges so dashboard trends use the
      // same previous-period math as future report comparisons.
      const cur = getSharedPresetRange(shared, weekStartsOn);
      const prev = getPreviousComparisonRange(shared, cur, weekStartsOn);
      if (!prev) return null;
      return { start: parseISO(prev.from), end: parseISO(`${prev.to}T23:59:59.999`) };
    }
    if (activePreset === 'custom') {
      if (!customFrom || !customTo) return null;
      const s = parseISO(customFrom);
      const e = parseISO(customTo);
      if (!isValid(s) || !isValid(e) || e < s) return null;
      const prev = getPreviousComparisonRange(
        'custom',
        { key: 'custom', label: 'Custom', from: customFrom, to: customTo },
        weekStartsOn,
      );
      if (!prev) return null;
      return { start: parseISO(prev.from), end: parseISO(`${prev.to}T23:59:59.999`) };
    }
    if (activePreset === 'this_year') {
      // Dashboard-only key — reportRanges has no 'this_year' preset, so the
      // previous-year window stays local.
      const now = new Date();
      const ly = new Date(now.getFullYear() - 1, 0, 1);
      return { start: startOfYear(ly), end: endOfYear(ly) };
    }
    return null;
  }, [activePreset, weekStartsOn, customFrom, customTo]);
  const prevLoads = useMemo(() => {
    if (!prevRange) return [] as Load[];
    return loads.filter(l => {
      const d = parseISO(getEffectiveDate(l));
      return isWithinInterval(d, prevRange);
    });
  }, [loads, prevRange]);
  const prevExpenses = useMemo(() => {
    if (!prevRange) return [] as Expense[];
    return expenses.filter(e => {
      const d = parseISO(e.expense_date);
      return isWithinInterval(d, prevRange);
    });
  }, [expenses, prevRange]);
  const prevFuelLogs = useMemo(() => {
    if (!prevRange) return [] as FuelLog[];
    return fuelLogs.filter(f => {
      const d = parseISO(f.date);
      return isWithinInterval(d, prevRange);
    });
  }, [fuelLogs, prevRange]);
  const prevSummary = useMemo(
    () => summarizeFinancialPeriod(prevLoads, prevExpenses, prevFuelLogs),
    [prevLoads, prevExpenses, prevFuelLogs],
  );
  const prevGross = prevSummary.grossRevenue;
  const prevNet = prevSummary.netProfit;
  const prevPpm = prevSummary.netRPM;
  const pct = computeTrendPct;
  const trendRevenue = pct(grossRevenue, prevGross);
  const trendNet = pct(netProfit, prevNet);
  const trendPpm = pct(netRPM, prevPpm);
  const trendLoads = pct(summary.loadCount, prevSummary.loadCount);


  const scorecard = useDriverScorecard(loads, expenses, settings?.week_start_day);

  // Money-first home (Batch 1): this week's net, money still pending, and
  // short-pay flags are computed for the first screen, independent of the
  // period selector below.
  const weekRange = getSharedPresetRange('this_week', weekStartsOn);
  const weekSummary = summarizeFinancialPeriod(
    loads.filter(l => isDateInRange(getEffectiveDate(l), { from: weekRange.from, to: weekRange.to })),
    expenses.filter(e => isDateInRange(e.expense_date, { from: weekRange.from, to: weekRange.to })),
    fuelLogs.filter(f => isDateInRange(f.date, { from: weekRange.from, to: weekRange.to })),
  );
  const allCompleted = onlyFinanciallyCompleted(loads);
  const pendingLoads = allCompleted.filter(l => l.actual_pay_received == null);
  const pendingTotal = sumExpectedPay(pendingLoads);
  const shortLoads = allCompleted.filter(l => l.actual_pay_received != null && Number(l.actual_pay_received) < sumExpectedPay([l]) - 0.005);
  const shortTotal = shortLoads.reduce((sum, l) => sum + (sumExpectedPay([l]) - Number(l.actual_pay_received)), 0);

  // Mobile driver home block 2: the next load needing action. Earliest
  // scheduled (future) load wins; otherwise the most recent in-progress
  // load. Completed and cancelled loads never count as next.
  const todayKey = format(new Date(), 'yyyy-MM-dd');
  const openLoads = loads.filter(l => (l.status ?? 'completed') !== 'cancelled' && l.status !== 'completed' && l.actual_pay_received == null);
  const nextLoad =
    openLoads.filter(l => getEffectiveDate(l) >= todayKey).sort((a, b) => getEffectiveDate(a).localeCompare(getEffectiveDate(b)))[0] ??
    [...openLoads].sort((a, b) => getEffectiveDate(b).localeCompare(getEffectiveDate(a)))[0] ??
    null;

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="space-y-1">
        <h2 className="text-xl font-black font-heading">Your money this week</h2>
        <p data-testid="driver-home-promise" className="text-sm text-muted-foreground">Am I making money on this load, and where is my pay? Your net, pending pay, and paid-short money come first. Add each load as it happens.</p>
      </div>

      {/* Phase DA-1 — self-only tier-up detection (signed-in user's own state) */}


      {/* === MONEY FIRST: week net, pending, short flags, one primary action === */}
      {!isLoading && (
        <section className="space-y-3" aria-label="Your money this week" data-testid="money-first-home" data-mobile-home-block="1-money-verdict">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3" data-testid="money-cards-compact">
            <div className="premium-card p-3 sm:p-4 col-span-2 sm:col-span-1" data-testid="week-net">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Net this week</p>
              <p className="text-2xl sm:text-3xl font-black font-mono mt-1">{formatCurrency(weekSummary.netProfit)}</p>
              <p className="text-[11px] text-muted-foreground mt-1">Gross {formatCurrency(weekSummary.grossRevenue)} minus costs {formatCurrency(weekSummary.expensesTotal)}, from your records.</p>
            </div>
            <button type="button" data-testid="pending-payment-first"
              className="premium-card p-3 sm:p-4 text-left min-h-[44px] active:scale-[0.99] transition-transform"
              onClick={showPersonalWidgets && onNavigate ? () => onNavigate('loads', { filter: 'missing_pay' }) : undefined}>
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Pending payment</p>
              <p className="text-xl sm:text-3xl font-black font-mono mt-1 break-words">{formatCurrency(pendingTotal)}</p>
              <p className="text-[11px] text-muted-foreground mt-1">{pendingLoads.length === 0 ? 'No completed load is waiting on pay.' : `${pendingLoads.length} completed load${pendingLoads.length === 1 ? '' : 's'} not paid yet. Tap to review.`}</p>
            </button>
            <button type="button" data-testid="short-pay-first"
              className="premium-card p-3 sm:p-4 text-left min-h-[44px] active:scale-[0.99] transition-transform"
              onClick={showPersonalWidgets && onNavigate ? () => onNavigate('loads') : undefined}>
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Paid short</p>
              <p className={`text-xl sm:text-3xl font-black font-mono mt-1 break-words ${shortLoads.length > 0 ? 'text-destructive' : ''}`}>{shortLoads.length > 0 ? formatCurrency(shortTotal) : formatCurrency(0)}</p>
              <p className="text-[11px] text-muted-foreground mt-1">{shortLoads.length === 0 ? 'No load paid less than agreed.' : `${shortLoads.length} load${shortLoads.length === 1 ? '' : 's'} paid less than agreed. Tap to check.`}</p>
            </button>
          </div>
          <div className="lg:hidden premium-card p-4" data-testid="mobile-next-load" data-mobile-home-block="2-next-load">
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Next load</p>
            {nextLoad ? (
              <>
                <p className="mt-1 text-sm font-bold leading-snug">{formatLocation(nextLoad.pickup_location)} → {formatLocation(nextLoad.dropoff_location)}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {(() => { try { return format(parseISO(getEffectiveDate(nextLoad)), 'MMM d, yyyy'); } catch { return getEffectiveDate(nextLoad); } })()}
                  {' \u00b7 '}Est. pay {formatCurrency(getLoadExpectedPay(nextLoad))}
                  {getEffectiveDate(nextLoad) >= todayKey ? ' \u00b7 Scheduled' : ' \u00b7 In progress'}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">No load scheduled or in progress. Add your next load to keep your money current.</p>
            )}
          </div>
          {showPersonalWidgets && onNavigate && (
            <div className="space-y-2">
              {shortLoads.length > 0 ? (
                <Button data-testid="driver-primary-action" className="w-full h-14 gap-2 rounded-xl text-base font-black shadow-primary active:scale-[0.99] transition-all" onClick={() => onNavigate('loads')}>
                  Check short pay
                </Button>
              ) : pendingLoads.length > 0 ? (
                <Button data-testid="driver-primary-action" className="w-full h-14 gap-2 rounded-xl text-base font-black shadow-primary active:scale-[0.99] transition-all" onClick={() => onNavigate('loads', { filter: 'missing_pay' })}>
                  Review pending pay
                </Button>
              ) : null}
              <Button data-testid="driver-add-load" variant={(shortLoads.length > 0 || pendingLoads.length > 0) ? 'outline' : 'default'} className={`w-full gap-2 rounded-xl font-black active:scale-[0.99] transition-all ${(shortLoads.length > 0 || pendingLoads.length > 0) ? 'h-11 text-sm' : 'h-14 text-base shadow-primary'}`} onClick={() => onNavigate('add')}>
                <Plus className="h-5 w-5" /> Add load
              </Button>
              <div className="hidden lg:grid grid-cols-2 gap-2">
                <Button variant="outline" className="h-12 gap-2 rounded-xl font-bold active:scale-[0.99] transition-all" onClick={() => onNavigate('add_expense')}>
                  <Receipt className="h-4 w-4" /> Add expense
                </Button>
                <Button variant="outline" className="h-12 gap-2 rounded-xl font-bold active:scale-[0.99] transition-all" onClick={() => onNavigate('add_fuel')}>
                  <Fuel className="h-4 w-4" /> Add fuel
                </Button>
              </div>
              <Button variant="outline" data-testid="check-settlement-home" className="hidden lg:flex w-full h-12 gap-2 rounded-xl border-primary/30 text-primary font-bold active:scale-[0.99] transition-all" onClick={() => onNavigate('settlements')}>
                <ReceiptText className="h-4 w-4" /> Check settlement
              </Button>
              {loads.length === 0 && (
                <p className="text-xs text-muted-foreground text-center">No loads yet. Tap Add load and enter the pay and miles. Your week net, pending pay, and short-pay flags will show here.</p>
              )}
            </div>
          )}
        </section>
      )}

      {/* Notices below the money block on desktop too (money first, same
          story as phone): free Pro month grant slot plus Index notices.
          On a phone the grant and notices live in the Notices strip in
          Money Alerts block 3. Nothing is hidden; order only. */}
      {!isLoading && (
        <div data-testid="desktop-notices-below-money" className="hidden lg:flex lg:flex-col lg:gap-3 empty:hidden">
          <div data-testid="driver-grant-slot" className="empty:hidden"><DriverProGrantCard /></div>
          {desktopNotices}
        </div>
      )}

      {/* Fix Batch 2: guided first tasks, mounted on the driver home until
          the core steps are done. Done state comes from real records. */}
      {!isLoading && showPersonalWidgets && onNavigate && (
        <div className="hidden lg:block">
        <OnboardingChecklistCard
          title="Get set up in a few steps"
          testId="driver-onboarding-checklist"
          items={driverOnboardingChecklist({
            hasLoad: loads.length > 0,
            hasExpense: expenses.length > 0,
            hasPaySettings: Boolean((settings as Record<string, unknown> | null)?.default_rate_per_mile ?? (settings as Record<string, unknown> | null)?.pay_percentage),
            hasConnection,
            hasExported,
          }).map((item) => ({
            ...item,
            optional: item.key === 'connect' || item.key === 'backup',
            actionLabel: item.key === 'load' ? 'Add load' : item.key === 'expense' ? 'Add expense' : item.key === 'pay' ? 'Open settings' : item.key === 'connect' ? 'Company connections' : 'Export backup',
            onAction: () => {
              if (item.key === 'load') onNavigate('add');
              else if (item.key === 'expense') onNavigate('add_expense');
              else if (item.key === 'connect') window.location.href = '/driver/company-connections';
              else if (item.key === 'backup') window.location.href = '/dashboard?page=settings#settings-data';
              else onNavigate('settings');
            },
          }))}
        />
        </div>
      )}

      {/* Selected period — the date controls scope every total in this region.
          Phone home is the 5-block cut; period detail stays on desktop and
          in Reports, so the selector is desktop-only here. */}
      <div className="hidden lg:block space-y-2">
        <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Selected period</p>
        <div className="flex flex-wrap gap-1.5">
          {presets.map(p => (
            <Button
              key={p.key}
              variant={activePreset === p.key ? 'default' : 'outline'}
              size="sm"
              className={`text-xs min-h-[44px] px-3 rounded-xl active:scale-95 transition-all duration-200 ${activePreset === p.key ? 'shadow-primary' : ''}`}
              onClick={() => setActivePreset(p.key)}
            >
              {p.label}
            </Button>
          ))}
        </div>
        {showCustom && (
          <div className="flex gap-2 items-center animate-fade-in">
            <Input type="date" value={customFrom} onChange={e => setCustomFrom(e.target.value)} className="min-h-11 text-xs flex-1 rounded-xl" />
            <span className="text-xs text-muted-foreground">to</span>
            <Input type="date" value={customTo} onChange={e => setCustomTo(e.target.value)} className="min-h-11 text-xs flex-1 rounded-xl" />
          </div>
        )}
        {(() => {
          const label = getShowingLabel(activePreset, weekStartsOn, customFrom, customTo);
          return label ? (
            <p className="text-[11px] text-muted-foreground font-medium pl-0.5">{label}</p>
          ) : null;
        })()}
        <p className="text-[11px] leading-relaxed text-muted-foreground pl-0.5">
          Metrics use completed loads and recorded costs in this period. If it looks empty, choose All Time to find historical activity.
        </p>
      </div>

      {/* === PRIMARY FINANCIALS (scoped to the selected period) === */}
      {!isLoading && (
        <div className="hidden lg:block space-y-5">
          {activePreset === 'this_week' && (
            <p data-testid="kpi-dedupe-note" className="text-[11px] leading-relaxed text-muted-foreground">
              Gross and net for this week are in the money cards at the top, so they are not repeated here. Pick another period to see its gross and net in this row.
            </p>
          )}
          <div className={`grid grid-cols-2 gap-3 ${activePreset === 'this_week' ? 'lg:grid-cols-2' : 'lg:grid-cols-4'}`}>
            <TooltipProvider>
              {activePreset !== 'this_week' && (<>
              <Tooltip><TooltipTrigger asChild><div data-testid="dashboard-gross-revenue" data-value={grossRevenue}><PremiumKpiCard label="Gross Revenue" value={formatCurrency(grossRevenue)} icon={DollarSign} trendPct={trendRevenue} trendLabel={trendSuffix} delay={0} /></div></TooltipTrigger><TooltipContent side="bottom" className="max-w-[260px] text-xs">{FINANCIAL_TOOLTIPS.grossRevenue} Calculated from your records; not proof that money was received.</TooltipContent></Tooltip>
              <Tooltip><TooltipTrigger asChild><div data-testid="dashboard-net-profit" data-value={netProfit}><PremiumKpiCard label="Net Profit" value={formatCurrency(netProfit)} icon={TrendingUp} trendPct={trendNet} trendLabel={trendSuffix} delay={0.05} /></div></TooltipTrigger><TooltipContent side="bottom" className="max-w-[260px] text-xs">{FINANCIAL_TOOLTIPS.netProfit} Calculated from your records; not proof that money was received.</TooltipContent></Tooltip>
              </>)}
              <Tooltip><TooltipTrigger asChild><div data-testid="dashboard-net-rpm" data-value={netRPM}><PremiumKpiCard label="Net RPM" value={formatCurrency(netRPM)} icon={Route} trendPct={trendPpm} trendLabel={trendSuffix} delay={0.1} /></div></TooltipTrigger><TooltipContent side="bottom" className="max-w-[260px] text-xs">{FINANCIAL_TOOLTIPS.netRPM}</TooltipContent></Tooltip>
              <Tooltip><TooltipTrigger asChild><div><PremiumKpiCard label="Loads Completed" value={summary.loadCount.toString()} icon={Truck} trendPct={trendLoads} trendLabel={trendSuffix} delay={0.15} /></div></TooltipTrigger><TooltipContent side="bottom" className="max-w-[260px] text-xs">Completed loads only; pending, en-route and cancelled excluded.{summary.cancelledCount > 0 ? ` ${summary.cancelledCount} cancelled load${summary.cancelledCount === 1 ? '' : 's'} not counted.` : ''}</TooltipContent></Tooltip>
            </TooltipProvider>
          </div>
          <p className="-mt-2 text-[11px] leading-relaxed text-muted-foreground">
            Gross Revenue and Net Profit are calculated amounts, not confirmation of money received. Record actual pay on each load to track payments.
          </p>

          {/* Hidden E2E fixture — exposes the full KPI set with stable testids.
              Visually hidden (no UI change). Used by tests/e2e/driver-journey.spec.ts. */}
          <div data-testid="dashboard-metrics" className="sr-only" aria-hidden="true">
            <span data-testid="dashboard-gross-revenue-v" data-value={grossRevenue} />
            <span data-testid="dashboard-total-expenses" data-value={totalExpensesAmt} />
            <span data-testid="dashboard-net-profit-v" data-value={netProfit} />
            <span data-testid="dashboard-net-rpm-v" data-value={netRPM} />
            <span data-testid="dashboard-loaded-miles" data-value={loadedMiles} />
            <span data-testid="dashboard-operating-miles" data-value={totalMiles} />
            <span data-testid="dashboard-loaded-rpm" data-value={loadedMiles > 0 ? grossRevenue / loadedMiles : 0} />
            <span data-testid="dashboard-effective-rpm" data-value={summary.effectiveRPM} />
          </div>

          {(() => {
            const footnote = getCancelledFootnote(summary.cancelledCount);
            return footnote ? (
              <p className="text-[11px] text-muted-foreground -mt-2">{footnote}</p>
            ) : null;
          })()}
        </div>
      )}

      {/* === ALERTS === */}
      {!isLoading && showPersonalWidgets && (<div className="hidden lg:block"><TaxReminderBanner settings={settings} isPro={isPro} /></div>)}
      {!isLoading && (showPersonalWidgets || mobileNotices) && (
        <div data-mobile-home-block="3-money-alerts" className="flex flex-col gap-3 lg:contents">
          {showPersonalWidgets && smartAlerts && smartAlerts.alerts.length === 0 && (
            <div className="lg:hidden premium-card p-4" data-testid="mobile-money-alerts-clear">
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Money Alerts</p>
              <p className="mt-1 text-sm text-muted-foreground">All clear. No money alert needs you right now.</p>
            </div>
          )}
          {showPersonalWidgets && smartAlerts && (
            <SmartAlertsCard
              alerts={smartAlerts.alerts}
              onDismiss={(key) => smartAlerts.dismissAlert.mutate(key)}
              onNavigate={onNavigate ? (p) => onNavigate(p) : undefined}
              onViewAll={onNavigate ? () => onNavigate('alerts') : undefined}
              isPro={isPro}
            />
          )}
          {mobileNotices}
        </div>
      )}

      {/* Mobile home blocks 4-5: recent loads, then one door row. Desktop
          keeps Recent Loads inside the period grid below. */}
      {!isLoading && (
        <div className="lg:hidden" data-mobile-home-block="4-recent-loads">
          <RecentLoadsPanel loads={loads} onViewAll={showPersonalWidgets && onNavigate ? () => onNavigate('loads') : undefined} />
        </div>
      )}
      {!isLoading && showPersonalWidgets && onNavigate && (
        <nav aria-label="Driver tools" data-testid="mobile-door-row" data-mobile-home-block="5-door-row" className="lg:hidden grid grid-cols-2 gap-3">
          {[
            { page: 'reports', label: 'Reports' },
            { page: 'settlements', label: 'Settlements' },
            { page: 'expenses', label: 'Expenses' },
            { page: 'more', label: 'More tools' },
          ].map((door) => (
            <Button key={door.page} variant="outline" className="h-12 px-3 rounded-xl text-sm font-bold" onClick={() => onNavigate(door.page)}>
              {door.label}
            </Button>
          ))}
        </nav>
      )}

      {/* Embedded guided Find Work conversation — Index supplies the collapsed
          wrapper (native details, child stays mounted while closed) only for
          the canonical self-driver dashboard. */}
      {!isLoading && embeddedChat && <div className="hidden lg:block">{embeddedChat}</div>}

      {/* === PERIOD DETAIL (charts, score, recent loads) — desktop only;
          charts and insights live off the phone home (Reports on phone). */}
      {!isLoading && (
        <div className="hidden lg:block space-y-5">
          {filteredLoads.length === 0 && (
            <Card className="border-dashed border-muted-foreground/20 shadow-card">
              <CardContent className="py-6 text-center">
                <p className="font-bold text-sm">No loads in this period</p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  {loads.length > 0
                    ? 'Choose another period or select All Time to review your historical activity.'
                    : 'Log your first load to start seeing earnings, miles, and profit here.'}
                </p>
                {loads.length === 0 && showPersonalWidgets && onNavigate && (
                  <Button className="mt-3 gap-2 rounded-xl shadow-primary active:scale-95 transition-all duration-200" onClick={() => onNavigate('add')}>
                    <Plus className="h-4 w-4" /> Log Your First Load
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          {(filteredLoads.length > 0 || filteredExpenses.length > 0) && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch" data-testid="period-detail-grid">
              <div className="lg:col-span-2 flex flex-col gap-4 h-full">
                {filteredLoads.length > 0 && (
                  <div className="flex-1 [&>*]:h-full"><ProfitOverviewChart loads={filteredLoads} expenses={filteredExpenses} fuelLogs={filteredFuelLogs} /></div>
                )}
                {filteredExpenses.length > 0 && <div className="flex-1 [&>*]:h-full"><ExpenseDonut expenses={filteredExpenses} /></div>}
              </div>
              <div className="flex flex-col gap-4 h-full">
                <div className="[&>*]:h-full"><DriverScoreGauge
                  score={scorecard.totalScore}
                  percentileLabel="Last 30 days: RPM, deadhead, expenses, and profit trend. Not a ranking."
                /></div>
                {filteredLoads.length > 0 && (
                  <div className="flex-1 [&>*]:h-full"><RecentLoadsPanel loads={filteredLoads} onViewAll={showPersonalWidgets && onNavigate ? () => onNavigate('loads') : undefined} /></div>
                )}
              </div>
            </div>
          )}

          {showRecommendedOpportunity && onNavigate && (
            <RecommendedOpportunityCard onNavigate={onNavigate} />
          )}

          {filteredLoads.length > 0 && (
            <ProfitByLoadTable loads={filteredLoads} expenses={filteredExpenses} onViewAll={showPersonalWidgets && onNavigate ? () => onNavigate('loads') : undefined} />
          )}
        </div>
      )}

      {!isLoading && (<div className="hidden lg:block"><WeeklyFocusCard loads={loads} /></div>)}

      {/* === ZONE 4 · QUICK SHORTCUTS === */}
      {!isLoading && showPersonalWidgets && (
        <div className="hidden lg:block"><HomeTimeDashboardCard isPro={isPro} onNavigate={onNavigate} /></div>
      )}


      {/* Loading skeletons */}
      {isLoading ? (
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <StatCardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <div className="hidden lg:block space-y-5">
          {/* === ZONE 5 · BUSINESS METRICS (secondary tiles, non-duplicated) === */}
          {(() => {
            // Cost Profile projection (only when user has set up a usable profile)
            let projectedNet: number | null = null;
            let projectedWarnings: string[] = [];
            if (profileHasUsableData(costProfile) && totalMiles > 0) {
              const grossForProj = summary.grossRevenue;
              const { cpm, warnings } = computeCostProfileCPM(costProfile, totalMiles);
              projectedWarnings = warnings;
              // cpm already includes the per-day share (meals + lodging amortized over miles),
              // so do NOT subtract a separate dailyCost — that would double-count it.
              const variableCost = cpm * totalMiles;
              projectedNet = cpm > 0 ? grossForProj - variableCost : null;
            }
            const missingMiles = projectedWarnings.includes('fixed_missing_monthly_miles');

            return (
              <section aria-label="More numbers for this period" data-testid="more-numbers">
              <div className="mb-3">
                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">More numbers for this period</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">These explain the money cards at the top for the period you picked. Pending pay and paid-short money live at the top only, so each number has one home.</p>
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                <StatCard label="Est. Earnings" value={formatCurrency(estimated)} icon={DollarSign} subtitle="Agreed pay on completed loads" />
                <StatCard
                  label="Actual Earnings"
                  value={formatCurrency(actual)}
                  icon={DollarSign}
                  subtitle={paidLoads.length > 0 ? `Actual pay recorded on ${paidLoads.length} load${paidLoads.length === 1 ? '' : 's'}` : 'No actual pay recorded yet'}
                />
                <StatCard label="Loaded Miles" value={formatNumber(loadedMiles)} icon={Route} subtitle="Miles driven with a load" />
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <div className="h-full">
                        <StatCard
                          label="Deadhead %"
                          value={`${deadheadPct.toFixed(1)}%`}
                          icon={MapPin}
                          subtitle={`${formatNumber(deadheadMiles)} empty miles`}
                          variant={deadheadColor === 'success' ? 'success' : deadheadColor === 'warning' ? 'warning' : 'danger'}
                        />
                      </div>
                    </TooltipTrigger>
                    <TooltipContent side="top">
                      <p className="text-xs">High deadhead reduces profit.</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
                {projectedNet != null ? (
                  missingMiles ? (
                    <div
                      className={showPersonalWidgets ? 'h-full cursor-pointer active:scale-95 transition-transform' : 'h-full'}
                      onClick={showPersonalWidgets ? () => onNavigate?.('settings') : undefined}
                    >
                      <StatCard
                        label="Projected Net"
                        value={formatCurrency(projectedNet)}
                        icon={projectedNet >= 0 ? TrendingUp : TrendingDown}
                        subtitle="Set monthly miles to apply fixed costs"
                        variant="warning"
                      />
                    </div>
                  ) : (
                    <StatCard
                      label="Projected Net"
                      value={formatCurrency(projectedNet)}
                      icon={projectedNet >= 0 ? TrendingUp : TrendingDown}
                      subtitle="After your Cost Profile costs"
                      variant={projectedNet >= 0 ? 'success' : 'danger'}
                    />
                  )
                ) : missingMiles ? (
                  <div
                    className={showPersonalWidgets ? 'h-full cursor-pointer active:scale-95 transition-transform' : 'h-full'}
                    onClick={showPersonalWidgets ? () => onNavigate?.('settings') : undefined}
                  >
                    <StatCard
                      label="Projected Net"
                      value="Set miles"
                      icon={AlertTriangle}
                      subtitle="Set monthly miles to apply fixed costs"
                      variant="warning"
                    />
                  </div>
                ) : (
                  <div
                    className={showPersonalWidgets ? 'h-full cursor-pointer active:scale-95 transition-transform' : 'h-full'}
                    onClick={showPersonalWidgets ? () => onNavigate?.('settings') : undefined}
                  >
                    <StatCard
                      label="Projected Net"
                      value="Set up"
                      icon={TrendingUp}
                      subtitle="Add a Cost Profile to see this"
                    />
                  </div>
                )}
                <StatCard
                  label="Known Difference"
                  value={knownDifference != null ? `${knownDifference >= 0 ? '+' : ''}${formatCurrency(knownDifference)}` : 'Not yet'}
                  icon={knownDifference != null && knownDifference < 0 ? TrendingDown : TrendingUp}
                  subtitle={knownDifference != null ? (knownDifference >= 0 ? 'Paid at or above agreed pay' : 'Paid below agreed pay') : 'Record actual pay to compare'}
                  variant={knownDifference == null ? 'default' : knownDifference >= 0 ? 'success' : 'danger'}
                />
              </div>
              </section>
            );
          })()}

          {/* Cost Breakdown: Fixed vs Variable + Contribution Margin */}
          <ContributionMarginCard loads={filteredLoads} expenses={filteredExpenses} fuelLogs={filteredFuelLogs} />


          {/* Fuel Analytics */}
          <FuelAnalyticsCard fuelLogs={fuelLogs} loads={activeLoads} isPro={isPro} onNavigate={showPersonalWidgets ? onNavigate : undefined} />

          {/* Tax Estimate */}
          <TaxEstimateCard loads={activeLoads} expenses={filteredExpenses} settings={settings} isPro={isPro} />

          {/* End actions: one primary, one secondary, side by side so the
              bottom edge stays even. */}
          {showPersonalWidgets && onNavigate && (
            <div className="grid gap-3 sm:grid-cols-2" data-testid="dashboard-end-actions">
              <Button
                className="w-full h-12 gap-2 rounded-xl font-black shadow-primary active:scale-95 transition-all duration-200"
                onClick={() => onNavigate('closeout')}
              >
                <ClipboardCheck className="h-5 w-5" /> Finalize Weekly Summary
              </Button>
              <Button
                variant="outline"
                className="w-full h-12 gap-2 rounded-xl border-primary/30 text-primary font-bold active:scale-95 transition-all duration-200"
                onClick={() => onNavigate('reports')}
              >
                <FileText className="h-5 w-5" /> View Reports
              </Button>
            </div>
          )}

          {/* === HISTORICAL AND ROLLING INSIGHTS — these hooks use their own
              history windows and intentionally do NOT follow the date selector. === */}
          <section className="space-y-4" aria-label="Historical and rolling insights">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Historical and rolling insights</p>
              <p className="text-[11px] text-muted-foreground">These insights use their own history windows and do not follow the date selector.</p>
            </div>

            {/* Weekly Pulse — promoted: Mon/Tue recap of last week + top recommendations */}
            {showPersonalWidgets && <WeeklyPulseCard isPro={isPro} />}

            {/* Personal Intelligence — promoted: best/weakest lanes, broker reliability, margin leaks */}
            {showPersonalWidgets && <PersonalIntelligenceBlocks isPro={isPro} />}

            {/* Smart Load Advisor — promoted */}
            <SmartLoadAdvisor loads={loads} expenses={expenses} isPro={isPro} />

            {/* Personalized Pro Insight — free users only */}
            {showPersonalWidgets && (
              <ProInsightCard
                loads={loads}
                expenses={expenses}
                isPro={isPro}
                onNavigate={onNavigate ? (p) => onNavigate(p) : undefined}
              />
            )}

            {/* Pro Time Saved */}
            {showPersonalWidgets && <ProTimeSavedCard isPro={isPro} weekStartsOn={weekStartsOn} />}
          </section>





          {/* PerformanceTrends + PerformanceCharts removed — superseded by premium ProfitOverviewChart above */}

        </div>
      )}

      {/* Shared end of dashboard: same finish on phone and computer, so
          the page never just stops. */}
      {!isLoading && (
        <footer data-testid="dashboard-end" className="border-t border-border pt-5 pb-1 text-center space-y-2">
          <p className="text-sm font-bold text-foreground">You are at the end of your dashboard.</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {showPersonalWidgets && onNavigate
              ? 'Next step: add each load as it happens, then check pending pay and paid-short money at the top.'
              : 'Next step: check pending pay and paid-short money at the top.'}
          </p>
          {loads.length > 0 && (
            <p className="text-xs text-muted-foreground">
              Latest load record update: {format(
                new Date(Math.max(...loads.map(l => new Date(l.updated_at).getTime()))),
                'MMM d, h:mm a'
              )}
            </p>
          )}
          <p className="text-xs leading-relaxed text-muted-foreground">
            HaulTrackerPro provides tracking tools only. Always verify financial and tax information.
          </p>
          <div className="flex items-center justify-center gap-1.5">
            <Shield className="h-3.5 w-3.5 text-muted-foreground" />
            <p className="text-xs text-muted-foreground">Your data is securely stored and private.</p>
          </div>
        </footer>
      )}
    </div>
  );
}
