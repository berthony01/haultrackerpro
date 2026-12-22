import { useState, useMemo } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription,
} from '@/components/ui/sheet';
import {
  CheckCircle2, XCircle, Flag, Trash2, Eye, RefreshCw, Briefcase,
  ShieldAlert, AlertTriangle, Search, Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useAdminOpportunities,
  type AdminOpportunity,
  type ReviewFilter,
} from '@/hooks/admin/useAdminOpportunities';
import {
  calculateOpportunityFinancials,
  profitScoreLabel,
} from '@/lib/opportunities/opportunityProfit';
import { getOpportunityPublicationStatus } from '@/lib/opportunities/publicationStatus';
import {
  listingVisibility,
  hiddenBadgeLabel,
  autoAppearCopy,
} from '@/lib/opportunities/listingVisibility';
import type { RecruiterProfile } from '@/lib/opportunities/recruiterEligibility';
import { formatCpmRate } from '@/lib/opportunities/cpmDisplay';
import {
  moderationDecision,
  opportunityIntegrityIssues,
  showingLabel,
  type IntegrityIssue,
  type ModerationAction,
} from '@/lib/admin/adminAlignment';

// Bert lock (Dec 21, 2026): a published opportunity goes live right away,
// no approval step. This panel therefore opens on Active (live) listings,
// with All next, so live work is visible immediately. Review-state filters
// and the moderation controls on each listing stay available.
const FILTERS: { value: ReviewFilter; label: string }[] = [
  { value: 'active', label: 'Active (live)' },
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending review' },
  { value: 'approved', label: 'Approved review' },
  { value: 'flagged', label: 'Flagged review' },
  { value: 'rejected', label: 'Rejected review' },
  { value: 'removed', label: 'Removed' },
];

interface Props {
  initialFilter?: ReviewFilter;
  initialSearch?: string;
  onViewApplications?: (opportunity: AdminOpportunity) => void;
}

export function AdminOpportunitiesPanel({
  initialFilter = 'active',
  initialSearch = '',
  onViewApplications,
}: Props) {
  const [filter, setFilter] = useState<ReviewFilter>(initialFilter);
  const [search, setSearch] = useState(initialSearch);
  const [scopedOpportunityId, setScopedOpportunityId] = useState<string | null>(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(initialSearch.trim())
      ? initialSearch.trim()
      : null,
  );
  const [detailId, setDetailId] = useState<string | null>(null);
  const {
    opportunities, total, truncated, aggregateTruncated, aggregateLimit,
    filterCounts, isLoading, error, refetch, approve, reject, flag, remove,
  } = useAdminOpportunities(filter, scopedOpportunityId);

  const busy =
    approve.isPending || reject.isPending || flag.isPending || remove.isPending;

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return opportunities;
    return opportunities.filter((o) =>
      [
        o.id, o.title, o.company_name, o.status, o.admin_review_status,
        o.recruiter_id, o.recruiter?.recruiter_name ?? '',
        o.recruiter?.company_name ?? '', o.recruiter?.recruiter_email ?? '',
        o.hiring_city ?? '', o.hiring_state ?? '',
      ].join(' ').toLowerCase().includes(q),
    );
  }, [opportunities, search]);

  // The drawer reads the live row by id, never a stale copy. After a
  // moderation action the drawer closes so nobody acts on old state.
  const detail = detailId
    ? opportunities.find((o) => o.id === detailId) ?? null
    : null;

  const mutations: Record<ModerationAction, typeof approve> = {
    approve,
    reject,
    flag,
    remove,
  };
  const labels: Record<ModerationAction, string> = {
    approve: 'Approve',
    reject: 'Reject',
    flag: 'Flag',
    remove: 'Remove',
  };

  const run = (action: ModerationAction, o: AdminOpportunity) => {
    const decision = moderationDecision(action, o);
    if (!decision.allowed) {
      toast.error(decision.reason);
      return;
    }
    const label = labels[action];
    if (
      !confirm(
        `${label} "${o.title}"?\nCurrent: status ${o.status}, review ${o.admin_review_status}.\n${decision.reason}`,
      )
    ) {
      return;
    }
    mutations[action].mutate(o.id, {
      onSuccess: () => {
        toast.success(`Opportunity ${label.toLowerCase()}d`.replace('flagd', 'flagged'));
        setDetailId((current) => (current === o.id ? null : current));
      },
      onError: (e: Error) => toast.error(e.message),
    });
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground" data-testid="admin-opportunities-live-note">
        Published opportunities go live right away, with no approval step.
        Active (live) listings show first; use All to see every listing.
        Moderation controls stay on each listing.
        {filterCounts
          ? ` ${filterCounts.active ?? 0} active of ${filterCounts.all ?? 0} total.`
          : ''}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Opportunity filters">
          {FILTERS.map((f) => (
            <Button
              key={f.value}
              size="sm"
              variant={filter === f.value ? 'default' : 'outline'}
              aria-pressed={filter === f.value}
              data-testid={`admin-opp-filter-${f.value}`}
              onClick={() => { setScopedOpportunityId(null); setSearch(''); setFilter(f.value); }}
            >
              {f.label}
              {filterCounts ? ` · ${filterCounts[f.value] ?? 0}` : ''}
            </Button>
          ))}
        </div>
        <Button size="sm" variant="outline" onClick={() => refetch()}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="relative">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search loaded opportunities by title, company, recruiter, or id..."
          className="pl-8"
        />
      </div>

      {scopedOpportunityId && (
        <Card className="flex flex-wrap items-center justify-between gap-2 p-3 border-primary/40">
          <p className="text-xs">
            Scoped to one opportunity from a cross-link. Clear the scope to browse the full list.
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setScopedOpportunityId(null);
              setSearch('');
            }}
          >
            Clear scope
          </Button>
        </Card>
      )}
      <p className="text-xs text-muted-foreground">
        {showingLabel(visible.length, opportunities.length, total)}
        {truncated
          ? ' Search only covers the loaded rows. Narrow the review filter to reach older rows.'
          : ''}
        {aggregateTruncated
          ? ` Applicant counts are minimums from the latest ${aggregateLimit.toLocaleString()} applications for these opportunities.`
          : ' Applicant counts cover all applications for the loaded opportunities.'}
      </p>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      ) : error ? (
        <Card className="p-6 border-destructive/40 space-y-3">
          <p className="text-sm text-destructive">
            Failed to load opportunities: {(error as Error).message}
          </p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4" /> Retry
          </Button>
        </Card>
      ) : visible.length === 0 ? (
        <Card className="p-10 text-center border-dashed border-border/60">
          <div className="mx-auto mb-3 inline-flex rounded-2xl bg-muted/40 p-3">
            <Briefcase className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="text-sm text-muted-foreground">
            {opportunities.length === 0
              ? 'No opportunities in this view.'
              : 'No loaded opportunities match your search.'}
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {visible.map((o) => (
            <Row
              key={o.id}
              o={o}
              busy={busy}
              aggregateTruncated={aggregateTruncated}
              onModerate={(action) => run(action, o)}
              onView={() => setDetailId(o.id)}
              onViewApplications={
                onViewApplications ? () => onViewApplications(o) : undefined
              }
            />
          ))}
        </div>
      )}

      <Sheet open={!!detailId} onOpenChange={(open) => !open && setDetailId(null)}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
          {detail ? (
            <DetailDrawer
              o={detail}
              busy={busy}
              aggregateTruncated={aggregateTruncated}
              onModerate={(action) => run(action, detail)}
              onViewApplications={
                onViewApplications
                  ? () => {
                      setDetailId(null);
                      onViewApplications(detail);
                    }
                  : undefined
              }
            />
          ) : detailId ? (
            <div className="space-y-3 pt-6">
              <p className="text-sm text-muted-foreground">
                This opportunity is no longer in the loaded view. It may have
                changed state or moved out of this filter.
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => refetch()}>
                  <RefreshCw className="h-4 w-4" /> Refresh
                </Button>
                <Button size="sm" onClick={() => setDetailId(null)}>Close</Button>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  );
}


/** Hidden reason for an active listing (Option A): same predicate mirror
 * as Manage Opportunities, so Bert sees why an active listing is not
 * showing to drivers or the public. QA fixtures are not checked here. */
function adminHiddenReasons(o: AdminOpportunity) {
  if (o.status !== 'active') return [];
  return listingVisibility(
    o,
    (o.recruiter ?? null) as RecruiterProfile | null,
    'unknown',
  ).hiddenReasons;
}

function adminPublication(o: AdminOpportunity) {
  const status = getOpportunityPublicationStatus(o, 'unknown');
  if (status.key === 'visibility_unknown') {
    return {
      ...status,
      label: 'Meets live criteria',
      description:
        'Active and approved, and the recruiter profile meets the live criteria. QA-only visibility is not checked in this admin view.',
    };
  }
  return status;
}

function IntegrityBadges({ issues }: { issues: IntegrityIssue[] }) {
  if (issues.length === 0) return null;
  return (
    <>
      {issues.map((issue) => (
        <Badge
          key={issue.code}
          variant="outline"
          className="border-amber-500/50 text-amber-500 text-[10px]"
          title={issue.label}
        >
          <AlertTriangle className="h-3 w-3 mr-1" />
          {issue.label}
        </Badge>
      ))}
    </>
  );
}

function ModerationButtons({
  o, busy, onModerate, compact = false,
}: {
  o: AdminOpportunity;
  busy: boolean;
  onModerate: (action: ModerationAction) => void;
  compact?: boolean;
}) {
  const actions: { action: ModerationAction; label: string; icon: typeof CheckCircle2; variant?: 'default' | 'outline' | 'destructive' }[] = [
    { action: 'approve', label: 'Approve', icon: CheckCircle2 },
    { action: 'reject', label: 'Reject', icon: XCircle, variant: 'outline' },
    { action: 'flag', label: 'Flag', icon: Flag, variant: 'outline' },
    { action: 'remove', label: 'Remove', icon: Trash2, variant: 'destructive' },
  ];
  return (
    <>
      {actions.map(({ action, label, icon: Icon, variant }) => {
        const decision = moderationDecision(action, o);
        return (
          <Button
            key={action}
            size="sm"
            variant={variant ?? 'default'}
            disabled={busy || !decision.allowed}
            title={decision.allowed ? decision.reason : decision.reason}
            onClick={() => onModerate(action)}
            className={compact ? '' : undefined}
          >
            <Icon className="h-4 w-4" /> {label}
          </Button>
        );
      })}
    </>
  );
}

function ApplicantSummary({
  o, aggregateTruncated,
}: {
  o: AdminOpportunity;
  aggregateTruncated: boolean;
}) {
  const a = o.applicants;
  const suffix = aggregateTruncated ? '+' : '';
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
      <Stat label="Applicants" value={`${a.total}${suffix}`} />
      <Stat label="New / Open" value={`${a.newCount}${suffix} / ${a.open}${suffix}`} />
      <Stat label="Apply / Info" value={`${a.apply}${suffix} / ${a.requestInfo}${suffix}`} />
      <Stat
        label="Hired / Rej / Wdn"
        value={`${a.hired}${suffix} / ${a.rejected}${suffix} / ${a.withdrawn}${suffix}`}
      />
    </div>
  );
}

function Row({
  o, onModerate, onView, onViewApplications, busy, aggregateTruncated,
}: {
  o: AdminOpportunity;
  onModerate: (action: ModerationAction) => void;
  onView: () => void;
  onViewApplications?: () => void;
  busy: boolean;
  aggregateTruncated: boolean;
}) {
  const f = useMemo(() => calculateOpportunityFinancials(o), [o]);
  const score = profitScoreLabel(f.profitScore);
  const publication = adminPublication(o);
  const hiddenReasons = adminHiddenReasons(o);
  const issues = opportunityIntegrityIssues(o);

  const reviewVariant: Record<string, 'default' | 'outline' | 'secondary' | 'destructive'> = {
    approved: 'default',
    pending: 'outline',
    rejected: 'destructive',
    flagged: 'secondary',
  };
  const statusVariant: Record<string, 'default' | 'outline' | 'secondary' | 'destructive'> = {
    active: 'default',
    draft: 'outline',
    paused: 'secondary',
    closed: 'destructive',
    removed: 'destructive',
  };

  return (
    <Card className="p-4 border-border/60 bg-card/60">
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h3 className="text-sm font-bold text-foreground truncate">{o.title}</h3>
            <Badge variant={statusVariant[o.status] ?? 'outline'} className="capitalize">
              {o.status}
            </Badge>
            <Badge
              variant={reviewVariant[o.admin_review_status] ?? 'outline'}
              className="capitalize"
            >
              Review: {o.admin_review_status}
            </Badge>
            {hiddenReasons.length > 0 ? (
              <Badge
                variant="destructive"
                data-testid={`admin-hidden-reason-badge-${o.id}`}
              >
                {hiddenBadgeLabel(hiddenReasons)}
              </Badge>
            ) : (
              <Badge variant={publication.variant}>{publication.label}</Badge>
            )}
            <Badge variant="outline" className="capitalize">{score.label}</Badge>
            <IntegrityBadges issues={issues} />
          </div>
          <p className="text-xs text-muted-foreground mb-2">
            {o.company_name}
            {o.recruiter && (
              <>
                {' · '}
                <span className="capitalize">
                  Recruiter: {o.recruiter.recruiter_name} ({o.recruiter.verification_status})
                </span>
              </>
            )}
          </p>
          {hiddenReasons.length > 0 && (
            <div
              className="mb-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3"
              data-testid={`admin-hidden-reason-${o.id}`}
              role="alert"
            >
              <p className="text-xs font-semibold text-foreground">
                Active but not showing to drivers or the public. Reason:
              </p>
              <ul className="list-disc pl-5 text-xs text-foreground/90 space-y-1">
                {hiddenReasons.map((r) => (
                  <li key={r.code}>{r.label}</li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                {autoAppearCopy(hiddenReasons, 'admin')}
              </p>
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
            <Stat label="Est. Gross" value={f.estimatedGross != null ? `$${Math.round(f.estimatedGross).toLocaleString()}/wk` : 'Not set'} />
            <Stat label="Est. Net" value={f.estimatedNet != null ? `$${Math.round(f.estimatedNet).toLocaleString()}/wk` : 'Not set'} />
            <Stat label="Eff RPM" value={f.effectiveRpm != null ? `$${f.effectiveRpm.toFixed(2)}` : 'Not set'} />
            <Stat label="Score" value={String(f.profitScore)} />
          </div>
          <div className="mt-2">
            <ApplicantSummary o={o} aggregateTruncated={aggregateTruncated} />
          </div>
          <p className="text-[10px] text-muted-foreground mt-2">
            Created {new Date(o.created_at).toLocaleDateString()}
            {o.published_at && ` · Published ${new Date(o.published_at).toLocaleDateString()}`}
            {o.expires_at && ` · Expires ${new Date(o.expires_at).toLocaleDateString()}`}
            {o.applicants.latestAt &&
              ` · Latest application ${new Date(o.applicants.latestAt).toLocaleDateString()}`}
            {o.deadhead_paid === false && ' · Unpaid deadhead'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 lg:flex-col lg:w-44">
          <Button size="sm" variant="outline" onClick={onView}>
            <Eye className="h-4 w-4" /> Details
          </Button>
          {onViewApplications && (
            <Button size="sm" variant="outline" onClick={onViewApplications}>
              <Users className="h-4 w-4" /> Applicants ({o.applicants.total}
              {aggregateTruncated ? '+' : ''})
            </Button>
          )}
          <ModerationButtons o={o} busy={busy} onModerate={onModerate} />
        </div>
      </div>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/40 bg-background/40 px-2 py-1.5">
      <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold">
        {label}
      </div>
      <div className="text-foreground font-bold">{value}</div>
    </div>
  );
}

function fmt(value: unknown): string {
  if (value == null || value === '') return 'Not set';
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'Not set';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

function money(value: number | null | undefined): string {
  return value != null ? `$${value.toLocaleString()}` : 'Not set';
}

function dateTime(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString() : 'Not set';
}

function DetailDrawer({
  o, busy, aggregateTruncated, onModerate, onViewApplications,
}: {
  o: AdminOpportunity;
  busy: boolean;
  aggregateTruncated: boolean;
  onModerate: (action: ModerationAction) => void;
  onViewApplications?: () => void;
}) {
  const f = calculateOpportunityFinancials(o);
  const publication = adminPublication(o);
  const hiddenReasons = adminHiddenReasons(o);
  const issues = opportunityIntegrityIssues(o);
  const warnings: string[] = [];
  if (f.hasUnpaidDeadhead) warnings.push('Deadhead is unpaid');
  if (f.hasUnknownDeadheadPay) warnings.push('Deadhead pay not disclosed');
  if (f.hasLeaseRisk) warnings.push('Lease payment present');
  if (f.hasHighDeductionRisk) warnings.push('High known deductions');
  if (f.missingPayData) warnings.push('Missing key pay data');

  return (
    <>
      <SheetHeader>
        <SheetTitle>{o.title}</SheetTitle>
        <SheetDescription>{o.company_name}</SheetDescription>
      </SheetHeader>

      <div className="space-y-4 mt-4 text-sm">
        <div className="flex flex-wrap gap-2">
          {hiddenReasons.length > 0 ? (
            <Badge variant="destructive" data-testid={`admin-hidden-reason-badge-${o.id}`}>
              {hiddenBadgeLabel(hiddenReasons)}
            </Badge>
          ) : (
            <Badge variant={publication.variant}>{publication.label}</Badge>
          )}
          <IntegrityBadges issues={issues} />
        </div>
        {hiddenReasons.length > 0 ? (
          <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3" data-testid={`admin-hidden-reason-${o.id}`} role="alert">
            <p className="text-xs font-semibold text-foreground">
              Active but not showing to drivers or the public. Reason:
            </p>
            <ul className="list-disc pl-5 text-xs text-foreground/90 space-y-1">
              {hiddenReasons.map((r) => (
                <li key={r.code}>{r.label}</li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              {autoAppearCopy(hiddenReasons, 'admin')}
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{publication.description}</p>
        )}

        <Section title="Applicants">
          <ApplicantSummary o={o} aggregateTruncated={aggregateTruncated} />
          <p className="text-[11px] text-muted-foreground mt-2">
            Latest application: {dateTime(o.applicants.latestAt)}
            {aggregateTruncated
              ? '. Counts are minimums because the aggregate read hit its cap.'
              : ''}
          </p>
          {onViewApplications && (
            <Button size="sm" variant="outline" className="mt-2" onClick={onViewApplications}>
              <Users className="h-4 w-4" /> View applicants
            </Button>
          )}
        </Section>

        <Section title="Moderation">
          <div className="flex flex-wrap gap-2">
            <ModerationButtons o={o} busy={busy} onModerate={onModerate} compact />
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            Removed and closed listings cannot be approved back to active here.
            Disabled actions show the reason on hover.
          </p>
        </Section>

        <Section title="Recruiter">
          {o.recruiter ? (
            <div className="space-y-1 text-xs">
              <div><b>{o.recruiter.recruiter_name}</b> · {o.recruiter.recruiter_email ?? 'Not set'}</div>
              <div className="text-muted-foreground">
                Company: {o.recruiter.company_name ?? 'Not set'} · Verification:{' '}
                {o.recruiter.verification_status} · Status: {o.recruiter.status}
              </div>
              <div className="font-mono text-muted-foreground">recruiter_id: {o.recruiter_id}</div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No recruiter linked. recruiter_id: {o.recruiter_id}
            </p>
          )}
        </Section>

        <Section title="Profit Intelligence">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <KV k="Estimated Gross" v={f.estimatedGross != null ? `$${Math.round(f.estimatedGross).toLocaleString()}/wk` : 'Not set'} />
            <KV k="Estimated Net" v={f.estimatedNet != null ? `$${Math.round(f.estimatedNet).toLocaleString()}/wk` : 'Not set'} />
            <KV k="Effective RPM" v={f.effectiveRpm != null ? `$${f.effectiveRpm.toFixed(2)}` : 'Not set'} />
            <KV k="Net RPM" v={f.netRpm != null ? `$${f.netRpm.toFixed(2)}` : 'Not set'} />
            <KV k="Deadhead %" v={f.deadheadPercentage != null ? `${f.deadheadPercentage.toFixed(1)}%` : 'Not set'} />
            <KV k="Profit Score" v={`${f.profitScore} / 100`} />
          </div>
        </Section>

        {warnings.length > 0 && (
          <Section title="Warnings">
            <ul className="space-y-1 text-xs">
              {warnings.map((w) => (
                <li key={w} className="flex items-center gap-2 text-amber-500">
                  <AlertTriangle className="h-3.5 w-3.5" /> {w}
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Pay and Route">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <KV k="Pay model" v={fmt(o.pay_model)} />
            <KV k="CPM" v={o.cpm != null ? `${formatCpmRate(o.cpm)}/mile` : 'Not set'} />
            <KV k="Percentage pay" v={o.percentage_pay != null ? `${o.percentage_pay}%` : 'Not set'} />
            <KV k="Percentage basis" v={fmt(o.percentage_basis_label)} />
            <KV k="Weekly revenue basis" v={money(o.percentage_weekly_revenue_basis)} />
            <KV k="Flat weekly" v={money(o.flat_weekly_pay)} />
            <KV k="Salary" v={o.salary_amount != null ? `${money(o.salary_amount)} ${fmt(o.salary_frequency)}` : 'Not set'} />
            <KV k="Other pay method" v={fmt(o.other_pay_method_label)} />
            <KV k="Other weekly gross" v={money(o.other_weekly_gross)} />
            <KV k="Estimated weekly gross" v={money(o.estimated_weekly_gross)} />
            <KV k="Sign-on bonus" v={money(o.sign_on_bonus)} />
            <KV k="Driver type" v={fmt(o.driver_type)} />
            <KV k="Employment model" v={fmt(o.employment_model)} />
            <KV k="Team configuration" v={fmt(o.team_configuration)} />
            <KV k="Route type" v={fmt(o.route_type)} />
            <KV k="Trailer" v={fmt(o.trailer_type)} />
            <KV k="Home time" v={fmt(o.home_time)} />
            <KV k="Hiring city" v={fmt(o.hiring_city)} />
            <KV k="Hiring state" v={fmt(o.hiring_state)} />
            <KV k="Hiring states" v={fmt(o.hiring_states)} />
            <KV k="Typical lanes" v={fmt(o.typical_lanes)} />
          </div>
        </Section>

        <Section title="Miles, Deductions and Terms">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <KV k="Weekly miles" v={fmt(o.estimated_weekly_miles)} />
            <KV k="Loaded miles" v={fmt(o.estimated_loaded_miles)} />
            <KV k="Deadhead miles" v={fmt(o.estimated_deadhead_miles)} />
            <KV k="Deadhead paid" v={fmt(o.deadhead_paid)} />
            <KV k="Fuel paid by" v={fmt(o.fuel_paid_by)} />
            <KV k="Lease payment" v={o.lease_payment != null ? `${money(o.lease_payment)} ${fmt(o.lease_payment_frequency)}` : 'Not set'} />
            <KV k="Insurance deductions" v={o.insurance_deductions != null ? `${money(o.insurance_deductions)} ${fmt(o.insurance_deduction_frequency)}` : 'Not set'} />
            <KV k="Maintenance deductions" v={o.maintenance_deductions != null ? `${money(o.maintenance_deductions)} ${fmt(o.maintenance_deduction_frequency)}` : 'Not set'} />
            <KV k="Other deductions" v={o.other_deductions != null ? `${money(o.other_deductions)} ${fmt(o.other_deduction_frequency)}` : 'Not set'} />
            <KV k="Escrow required" v={fmt(o.escrow_required)} />
            <KV k="Escrow state" v={fmt(o.escrow_required_state)} />
            <KV k="Escrow amount" v={o.escrow_amount != null ? `${money(o.escrow_amount)} ${fmt(o.escrow_amount_frequency)}` : 'Not set'} />
            <KV k="Detention pay" v={fmt(o.detention_pay)} />
            <KV k="Layover pay" v={fmt(o.layover_pay)} />
            <KV k="Forced dispatch" v={fmt(o.forced_dispatch)} />
            <KV k="Pets allowed" v={fmt(o.pets_allowed)} />
            <KV k="Riders allowed" v={fmt(o.riders_allowed)} />
            <KV k="Equipment year" v={fmt(o.equipment_year)} />
          </div>
        </Section>

        <Section title="Requirements and Carrier">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <KV k="Required CDL class" v={fmt(o.required_cdl_class)} />
            <KV k="Required endorsements" v={fmt(o.required_endorsements)} />
            <KV k="Minimum years experience" v={fmt(o.min_years_experience)} />
            <KV k="Carrier DOT" v={fmt(o.carrier_dot_number)} />
            <KV k="Carrier MC" v={fmt(o.carrier_mc_number)} />
            <KV k="DOT/MC verification" v={fmt(o.dot_mc_verification_status)} />
            <KV k="Canonical version" v={fmt(o.canonical_version)} />
            <KV k="View count" v={fmt(o.view_count)} />
          </div>
          {o.requirements && (
            <p className="text-xs text-muted-foreground whitespace-pre-wrap mt-2">
              Requirements: {o.requirements}
            </p>
          )}
          {o.benefits && (
            <p className="text-xs text-muted-foreground whitespace-pre-wrap mt-2">
              Benefits: {o.benefits}
            </p>
          )}
          {o.actual_benefits && (
            <p className="text-xs text-muted-foreground whitespace-pre-wrap mt-2">
              Actual benefits: {o.actual_benefits}
            </p>
          )}
        </Section>

        <Section title="Status">
          <div className="grid grid-cols-2 gap-2 text-xs">
            <KV k="Opportunity id" v={o.id} />
            <KV k="Status" v={o.status} />
            <KV k="Review" v={o.admin_review_status} />
            <KV k="Publication" v={publication.label} />
            <KV k="Created" v={dateTime(o.created_at)} />
            <KV k="Updated" v={dateTime(o.updated_at)} />
            <KV k="Published" v={dateTime(o.published_at)} />
            <KV k="Expires" v={dateTime(o.expires_at)} />
            <KV k="Last confirmed" v={dateTime(o.last_confirmed_at)} />
            <KV k="Transparency" v={o.transparency_confirmed ? 'Confirmed' : 'No'} />
            <KV k="Featured" v={o.featured ? 'Yes' : 'No'} />
          </div>
          {issues.length > 0 && (
            <p className="text-xs text-amber-500 mt-2">
              Integrity: {issues.map((i) => i.label).join('; ')}
            </p>
          )}
        </Section>

        {o.description && (
          <Section title="Description">
            <p className="text-xs text-muted-foreground whitespace-pre-wrap">{o.description}</p>
          </Section>
        )}

        <div className="flex items-center gap-2 text-[11px] text-muted-foreground pt-2 border-t border-border/40">
          <ShieldAlert className="h-3.5 w-3.5" /> Admin moderation only. Driver-facing and public pages only show eligible active opportunities: approved, published, unexpired, not a QA fixture, with a complete recruiter workspace including a valid company phone.
        </div>
      </div>
    </>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground mb-2">
        {title}
      </p>
      {children}
    </div>
  );
}

function KV({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-md border border-border/40 bg-background/40 px-2 py-1.5">
      <div className="text-[9px] uppercase tracking-wider text-muted-foreground">{k}</div>
      <div className="text-foreground font-medium break-words">{v}</div>
    </div>
  );
}
