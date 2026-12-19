import { useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Inbox, MessageSquare, Search, RefreshCw, ChevronDown, ChevronRight,
  AlertTriangle, Briefcase, X,
} from 'lucide-react';
import {
  useAdminApplications,
  useAdminContactRequests,
  type AdminApplicationRow,
  type AdminContactRequestRow,
  type DriverProfileLite,
} from '@/hooks/admin/useAdminApplications';
import {
  APPLICATION_STATUS_FILTERS,
  APPLICATION_TYPE_FILTERS,
  CANONICAL_APPLICATION_STATUSES,
  CANONICAL_CONTACT_STATUSES,
  CONTACT_STATUS_FILTERS,
  applicationIntegrityIssues,
  applicationStatusLabel,
  applicationTypeLabel,
  contactIntegrityIssues,
  contactStatusLabel,
  matchesApplicationStatusFilter,
  matchesApplicationTypeFilter,
  matchesContactStatusFilter,
  showingLabel,
  summarizeApplications,
  summarizeContactRequests,
  summarizeSnapshot,
  type IntegrityIssue,
} from '@/lib/admin/adminAlignment';
import { STATUS_BADGE_CLASS, STATUS_LABEL } from '@/lib/opportunities/applicationStatus';

export interface AdminApplicationsNavIntent {
  tab?: 'apps' | 'contact';
  status?: string;
  contactStatus?: string;
  type?: string;
  opportunityId?: string | null;
  opportunityTitle?: string | null;
  search?: string;
}

interface Props {
  intent?: AdminApplicationsNavIntent;
  onViewOpportunity?: (opportunityId: string) => void;
}

function shortId(id: string | null | undefined): string {
  if (!id) return 'Not set';
  return id.length > 8 ? `${id.slice(0, 8)}…` : id;
}

function preview(text: string | null | undefined, n = 140): string {
  if (!text) return '';
  const t = text.trim();
  return t.length > n ? `${t.slice(0, n)}…` : t;
}

function applicantName(profile: DriverProfileLite | null): string {
  return profile?.full_name || profile?.display_name || 'Applicant name not on profile';
}

function applicantLine(profile: DriverProfileLite | null): string {
  if (!profile) return 'No driver profile found';
  const parts = [
    [profile.city, profile.state].filter(Boolean).join(', ') || null,
    profile.cdl_class ? `CDL ${profile.cdl_class}` : null,
    profile.years_experience != null ? `${profile.years_experience} yrs` : null,
    profile.preferred_driver_type,
    profile.preferred_route_type,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Profile found, preferences not filled in';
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

export function AdminApplicationsPanel({ intent, onViewOpportunity }: Props) {
  const [tab, setTab] = useState<'apps' | 'contact'>(intent?.tab ?? 'apps');
  const [opportunityId, setOpportunityId] = useState<string | null>(
    intent?.opportunityId ?? null,
  );
  return (
    <div className="space-y-4">
      <div>
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-primary" />
          <h2 className="text-base font-bold">Recruiter Applications</h2>
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Driver applications and contact requests across recruiter opportunities.
          Read-only. Applicant email and phone are never loaded here.
        </p>
      </div>

      {opportunityId && (
        <Card className="flex flex-wrap items-center justify-between gap-2 p-3 border-primary/40">
          <p className="text-xs">
            Scoped to one opportunity
            {intent?.opportunityTitle ? `: ${intent.opportunityTitle}` : ''}{' '}
            <span className="font-mono text-muted-foreground">({shortId(opportunityId)})</span>.
            Application counts below are for this opportunity only. Contact requests remain platform-wide.
          </p>
          <Button size="sm" variant="outline" onClick={() => setOpportunityId(null)}>
            <X className="h-4 w-4" /> Clear scope
          </Button>
        </Card>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'apps' | 'contact')}>
        <TabsList>
          <TabsTrigger value="apps">
            <Inbox className="h-4 w-4 mr-1" /> Opportunity Applications
          </TabsTrigger>
          <TabsTrigger value="contact">
            <MessageSquare className="h-4 w-4 mr-1" /> Contact Requests
          </TabsTrigger>
        </TabsList>
        <TabsContent value="apps" className="space-y-3">
          <ApplicationsSection
            intent={intent}
            opportunityId={opportunityId}
            onViewOpportunity={onViewOpportunity}
          />
        </TabsContent>
        <TabsContent value="contact" className="space-y-3">
          <ContactRequestsSection intent={intent} onViewOpportunity={onViewOpportunity} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-border/40 bg-background/40 px-3 py-2 min-w-0">
      <div className="text-[9px] uppercase tracking-wider text-muted-foreground font-semibold">
        {label}
      </div>
      <div className="text-foreground font-bold text-sm truncate">{value}</div>
    </div>
  );
}

function ApplicationsSection({
  intent,
  opportunityId,
  onViewOpportunity,
}: {
  intent?: AdminApplicationsNavIntent;
  opportunityId: string | null;
  onViewOpportunity?: (opportunityId: string) => void;
}) {
  const query = useAdminApplications(opportunityId);
  const [search, setSearch] = useState(intent?.search ?? '');
  const [statusFilter, setStatusFilter] = useState(intent?.status ?? 'all');
  const [typeFilter, setTypeFilter] = useState(intent?.type ?? 'all');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? null;

  const summary = useMemo(() => summarizeApplications(rows), [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (!matchesApplicationStatusFilter(r.status, statusFilter)) return false;
      if (!matchesApplicationTypeFilter(r.application_type, typeFilter)) return false;
      if (!q) return true;
      const snapshot = summarizeSnapshot(r.submission_snapshot);
      const hay = [
        r.id, r.status, applicationStatusLabel(r.status), r.application_type,
        applicationTypeLabel(r.application_type),
        r.driver_user_id, r.recruiter_id, r.opportunity_id,
        r.opportunity?.title ?? '', r.opportunity?.company_name ?? '',
        r.recruiter?.recruiter_name ?? '', r.recruiter?.recruiter_email ?? '',
        r.recruiter?.company_name ?? '', r.message ?? '',
        r.driverProfile?.full_name ?? '', r.driverProfile?.display_name ?? '',
        r.driverProfile?.city ?? '', r.driverProfile?.state ?? '',
        snapshot?.driverName ?? '', snapshot?.city ?? '', snapshot?.state ?? '',
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [rows, search, statusFilter, typeFilter]);

  const toggle = (id: string) => setExpanded((p) => {
    const n = new Set(p);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {showingLabel(filtered.length, rows.length, total)}
        </p>
        <Button size="sm" variant="outline" onClick={() => query.refetch()}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">
          Canonical pipeline summary for the {rows.length} loaded applications
          {total != null && total > rows.length
            ? ` of ${total} total. Older applications are not in this summary.`
            : ''}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Mini label="Loaded" value={summary.total} />
          <Mini label="Last 7d" value={summary.last7d} />
          <Mini label="Open pipeline" value={summary.open} />
          <Mini label="Apply / Request info" value={`${summary.byType.apply} / ${summary.byType.request_info}`} />
          <Mini label="Hired" value={summary.hired} />
          <Mini label="Rejected" value={summary.rejected} />
          <Mini label="Withdrawn" value={summary.withdrawn} />
          <Mini label="Unknown status" value={summary.unknown} />
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {CANONICAL_APPLICATION_STATUSES.map((s) => (
            <Badge key={s} variant="outline" className={STATUS_BADGE_CLASS[s]}>
              {STATUS_LABEL[s]}: {summary.byStatus[s]}
            </Badge>
          ))}
          {summary.unknown > 0 && (
            <Badge variant="destructive">Unknown: {summary.unknown}</Badge>
          )}
          {summary.byType.unknown > 0 && (
            <Badge variant="destructive">Unknown type: {summary.byType.unknown}</Badge>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search applicant name, city, recruiter, company, opportunity..."
            className="pl-8"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="sm:w-56" aria-label="Application status filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {APPLICATION_STATUS_FILTERS.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="sm:w-44" aria-label="Application type filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {APPLICATION_TYPE_FILTERS.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ApplicationsList
        isLoading={query.isLoading}
        error={query.error as Error | null}
        onRetry={() => query.refetch()}
        rows={rows}
        filtered={filtered}
        expanded={expanded}
        onToggle={toggle}
        onViewOpportunity={onViewOpportunity}
      />
    </div>
  );
}

function ApplicationsList({
  isLoading, error, onRetry, rows, filtered, expanded, onToggle, onViewOpportunity,
}: {
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  rows: AdminApplicationRow[];
  filtered: AdminApplicationRow[];
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onViewOpportunity?: (opportunityId: string) => void;
}) {
  if (isLoading) {
    return <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>;
  }
  if (error) {
    return (
      <Card className="p-6 border-destructive/40 space-y-3">
        <p className="text-sm text-destructive">Failed to load applications: {error.message}</p>
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" /> Retry
        </Button>
      </Card>
    );
  }
  if (rows.length === 0) {
    return (
      <Card className="p-10 text-center border-dashed border-border/60">
        <p className="text-sm text-muted-foreground">No applications found.</p>
      </Card>
    );
  }
  if (filtered.length === 0) {
    return (
      <Card className="p-10 text-center border-dashed border-border/60">
        <p className="text-sm text-muted-foreground">No loaded applications match your filters.</p>
      </Card>
    );
  }
  return (
    <div className="space-y-2">
      {filtered.map((r) => {
        const isOpen = expanded.has(r.id);
        const issues = applicationIntegrityIssues(r);
        const snapshot = summarizeSnapshot(r.submission_snapshot);
        return (
          <Card key={r.id} className="p-3 border-border/60 bg-card/60">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge
                    variant="outline"
                    className={STATUS_BADGE_CLASS[r.status] ?? 'border-destructive/50 text-destructive'}
                  >
                    {applicationStatusLabel(r.status)}
                  </Badge>
                  <Badge variant="secondary" className="text-[10px]">
                    {applicationTypeLabel(r.application_type)}
                  </Badge>
                  <span className="text-[11px] text-muted-foreground">
                    Submitted {new Date(r.submitted_at ?? r.created_at).toLocaleString()}
                  </span>
                  {r.opportunity?.admin_review_status && (
                    <Badge variant="secondary" className="text-[10px]">
                      review: {r.opportunity.admin_review_status}
                    </Badge>
                  )}
                  {r.opportunity?.status && (
                    <Badge variant="secondary" className="text-[10px]">
                      opp: {r.opportunity.status}
                    </Badge>
                  )}
                  <IntegrityBadges issues={issues} />
                </div>
                <p className="text-sm font-semibold text-foreground mt-1 truncate">
                  {applicantName(r.driverProfile)}
                  {snapshot?.driverName && snapshot.driverName !== applicantName(r.driverProfile)
                    ? ` (snapshot: ${snapshot.driverName})`
                    : ''}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {applicantLine(r.driverProfile)}
                </p>
                <p className="text-xs font-medium text-foreground mt-1 truncate">
                  {r.opportunity?.title || '(untitled opportunity)'}
                  {r.opportunity?.company_name ? ` · ${r.opportunity.company_name}` : ''}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  Recruiter:{' '}
                  {r.recruiter?.recruiter_name || r.recruiter?.company_name || 'Not set'}
                  {r.recruiter?.recruiter_email ? ` · ${r.recruiter.recruiter_email}` : ''}
                  {' · '}Contact sharing consent: {r.contact_sharing_consent ? 'yes' : 'no'}
                  {r.preferred_contact_method ? ` · prefers ${r.preferred_contact_method}` : ''}
                </p>
                {r.message && (
                  <p className="text-[11px] text-muted-foreground mt-1 italic break-words">
                    “{preview(r.message)}”
                  </p>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 mt-1.5 text-[10px] text-muted-foreground font-mono">
                  <span>driver: {shortId(r.driver_user_id)}</span>
                  <span>app: {shortId(r.id)}</span>
                  <span>opp: {shortId(r.opportunity_id)}</span>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <Button size="sm" variant="ghost" onClick={() => onToggle(r.id)}>
                  {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  {isOpen ? 'Hide' : 'Details'}
                </Button>
                {onViewOpportunity && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onViewOpportunity(r.opportunity_id)}
                  >
                    <Briefcase className="h-4 w-4" /> Opportunity
                  </Button>
                )}
              </div>
            </div>
            {isOpen && (
              <div className="mt-2 rounded-md bg-muted/40 p-2 text-[11px] space-y-1">
                <div className="font-mono">application_id: {r.id}</div>
                <div className="font-mono">opportunity_id: {r.opportunity_id}</div>
                <div className="font-mono">recruiter_id: {r.recruiter_id}</div>
                <div className="font-mono">driver_user_id: {r.driver_user_id}</div>
                <div className="font-mono">driver_profile_id: {r.driver_profile_id ?? 'Not set'}</div>
                <div>application_type: {applicationTypeLabel(r.application_type)} ({r.application_type})</div>
                <div>status: {applicationStatusLabel(r.status)} ({r.status})</div>
                <div>submitted_at: {r.submitted_at ?? 'Not set'}</div>
                <div>created_at: {r.created_at}</div>
                <div>updated_at: {r.updated_at}</div>
                <div>withdrawn_at: {r.withdrawn_at ?? 'Not set'}</div>
                <div>
                  contact_sharing_consent: {r.contact_sharing_consent ? 'yes' : 'no'}
                  {r.contact_sharing_consent_at ? ` at ${r.contact_sharing_consent_at}` : ''}
                  {' · '}preferred_contact_method: {r.preferred_contact_method ?? 'Not set'}
                </div>
                <div>
                  snapshot_version: {r.snapshot_version}
                  {' · '}is_legacy: {r.is_legacy ? 'yes' : 'no'}
                </div>
                {r.driverProfile && (
                  <div>
                    Applicant profile: {applicantName(r.driverProfile)} · {applicantLine(r.driverProfile)}
                    {r.driverProfile.endorsements?.length
                      ? ` · endorsements ${r.driverProfile.endorsements.join(', ')}`
                      : ''}
                    {r.driverProfile.trailer_experience?.length
                      ? ` · trailers ${r.driverProfile.trailer_experience.join(', ')}`
                      : ''}
                    {r.driverProfile.preferred_states?.length
                      ? ` · states ${r.driverProfile.preferred_states.join(', ')}`
                      : ''}
                    {r.driverProfile.available_start_date
                      ? ` · available ${r.driverProfile.available_start_date}`
                      : ''}
                    {r.driverProfile.profile_completed != null
                      ? ` · profile completed ${r.driverProfile.profile_completed ? 'yes' : 'no'}`
                      : ''}
                  </div>
                )}
                {snapshot ? (
                  <div>
                    Submission snapshot
                    {snapshot.version != null ? ` v${snapshot.version}` : ''}
                    {snapshot.capturedAt ? ` captured ${snapshot.capturedAt}` : ''}:{' '}
                    {[
                      snapshot.driverName,
                      [snapshot.city, snapshot.state].filter(Boolean).join(', ') || null,
                      snapshot.cdlClass ? `CDL ${snapshot.cdlClass}` : null,
                      snapshot.yearsExperience != null ? `${snapshot.yearsExperience} yrs` : null,
                      snapshot.preferredDriverType,
                      snapshot.preferredRouteType,
                      snapshot.preferredHomeTime,
                      snapshot.opportunityTitle,
                      snapshot.companyName,
                    ].filter(Boolean).join(' · ') || 'no summary fields'}
                  </div>
                ) : (
                  <div>Submission snapshot: empty</div>
                )}
                {r.recruiter && (
                  <div>
                    recruiter verification: {r.recruiter.verification_status ?? 'Not set'} · status: {r.recruiter.status ?? 'Not set'}
                  </div>
                )}
                {issues.length > 0 && (
                  <div className="text-amber-500">
                    Integrity: {issues.map((i) => i.label).join('; ')}
                  </div>
                )}
                {r.message && (
                  <div className="whitespace-pre-wrap break-words">message: {r.message}</div>
                )}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}

function ContactRequestsSection({
  intent,
  onViewOpportunity,
}: {
  intent?: AdminApplicationsNavIntent;
  onViewOpportunity?: (opportunityId: string) => void;
}) {
  const query = useAdminContactRequests();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(intent?.contactStatus ?? 'all');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const rows = query.data?.rows ?? [];
  const total = query.data?.total ?? null;

  const summary = useMemo(() => summarizeContactRequests(rows), [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (!matchesContactStatusFilter(r.status, statusFilter)) return false;
      if (!q) return true;
      const hay = [
        r.id, r.status, contactStatusLabel(r.status),
        r.driver_user_id, r.recruiter_user_id, r.application_id,
        r.application?.status ?? '', r.application?.application_type ?? '',
        r.opportunity?.title ?? '', r.opportunity?.company_name ?? '',
        r.recruiter?.recruiter_name ?? '', r.recruiter?.recruiter_email ?? '',
        r.recruiter?.company_name ?? '', r.driver_note ?? '', r.recruiter_note ?? '',
        r.driverProfile?.full_name ?? '', r.driverProfile?.display_name ?? '',
        r.driverProfile?.city ?? '', r.driverProfile?.state ?? '',
      ].join(' ').toLowerCase();
      return hay.includes(q);
    });
  }, [rows, search, statusFilter]);

  const toggle = (id: string) => setExpanded((p) => {
    const n = new Set(p);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    return n;
  });

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {showingLabel(filtered.length, rows.length, total)}
        </p>
        <Button size="sm" variant="outline" onClick={() => query.refetch()}>
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-1">
          Canonical contact summary for the {rows.length} loaded requests
          {total != null && total > rows.length
            ? ` of ${total} total. Older requests are not in this summary.`
            : ''}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Mini label="Loaded" value={summary.total} />
          <Mini label="Last 7d" value={summary.last7d} />
          <Mini label="Pending" value={summary.byStatus.pending} />
          <Mini label="Approved" value={summary.byStatus.approved} />
          <Mini label="Declined" value={summary.byStatus.declined} />
          <Mini label="Expired" value={summary.byStatus.expired} />
          <Mini label="Responded (any)" value={summary.responded} />
          <Mini label="Unknown status" value={summary.unknown} />
        </div>
        <div className="flex flex-wrap gap-1.5 mt-2">
          {CANONICAL_CONTACT_STATUSES.map((s) => (
            <Badge key={s} variant="outline">
              {contactStatusLabel(s)}: {summary.byStatus[s]}
            </Badge>
          ))}
          {summary.unknown > 0 && (
            <Badge variant="destructive">Unknown: {summary.unknown}</Badge>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search applicant name, recruiter, company, opportunity..."
            className="pl-8"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="sm:w-56" aria-label="Contact request status filter">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CONTACT_STATUS_FILTERS.map((o) => (
              <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <ContactRequestsList
        isLoading={query.isLoading}
        error={query.error as Error | null}
        onRetry={() => query.refetch()}
        rows={rows}
        filtered={filtered}
        expanded={expanded}
        onToggle={toggle}
        onViewOpportunity={onViewOpportunity}
      />
    </div>
  );
}

function ContactRequestsList({
  isLoading, error, onRetry, rows, filtered, expanded, onToggle, onViewOpportunity,
}: {
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
  rows: AdminContactRequestRow[];
  filtered: AdminContactRequestRow[];
  expanded: Set<string>;
  onToggle: (id: string) => void;
  onViewOpportunity?: (opportunityId: string) => void;
}) {
  if (isLoading) {
    return <div className="space-y-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 w-full" />)}</div>;
  }
  if (error) {
    return (
      <Card className="p-6 border-destructive/40 space-y-3">
        <p className="text-sm text-destructive">Failed to load contact requests: {error.message}</p>
        <Button size="sm" variant="outline" onClick={onRetry}>
          <RefreshCw className="h-4 w-4" /> Retry
        </Button>
      </Card>
    );
  }
  if (rows.length === 0) {
    return (
      <Card className="p-10 text-center border-dashed border-border/60">
        <p className="text-sm text-muted-foreground">No contact requests found.</p>
      </Card>
    );
  }
  if (filtered.length === 0) {
    return (
      <Card className="p-10 text-center border-dashed border-border/60">
        <p className="text-sm text-muted-foreground">No loaded contact requests match your filters.</p>
      </Card>
    );
  }
  return (
    <div className="space-y-2">
      {filtered.map((r) => {
        const isOpen = expanded.has(r.id);
        const issues = contactIntegrityIssues(r);
        return (
          <Card key={r.id} className="p-3 border-border/60 bg-card/60">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{contactStatusLabel(r.status)}</Badge>
                  {r.application && (
                    <Badge variant="secondary" className="text-[10px]">
                      application: {applicationStatusLabel(r.application.status)} ·{' '}
                      {applicationTypeLabel(r.application.application_type)}
                    </Badge>
                  )}
                  <span className="text-[11px] text-muted-foreground">
                    {new Date(r.created_at).toLocaleString()}
                  </span>
                  {r.responded_at && (
                    <Badge variant="secondary" className="text-[10px]">
                      responded {new Date(r.responded_at).toLocaleDateString()}
                    </Badge>
                  )}
                  <IntegrityBadges issues={issues} />
                </div>
                <p className="text-sm font-semibold text-foreground mt-1 truncate">
                  {applicantName(r.driverProfile)}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {applicantLine(r.driverProfile)}
                </p>
                <p className="text-xs font-medium text-foreground mt-1 truncate">
                  {r.opportunity?.title || '(untitled opportunity)'}
                  {r.opportunity?.company_name ? ` · ${r.opportunity.company_name}` : ''}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  Recruiter:{' '}
                  {r.recruiter?.recruiter_name || r.recruiter?.company_name || 'Not set'}
                  {r.recruiter?.recruiter_email ? ` · ${r.recruiter.recruiter_email}` : ''}
                  {r.application
                    ? ` · consent ${r.application.contact_sharing_consent ? 'yes' : 'no'}`
                    : ''}
                </p>
                {r.recruiter_note && (
                  <p className="text-[11px] text-muted-foreground mt-1 break-words">
                    <span className="font-semibold">Recruiter note:</span> “{preview(r.recruiter_note)}”
                  </p>
                )}
                {r.driver_note && (
                  <p className="text-[11px] text-muted-foreground mt-0.5 break-words">
                    <span className="font-semibold">Driver note:</span> “{preview(r.driver_note)}”
                  </p>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1 mt-1.5 text-[10px] text-muted-foreground font-mono">
                  <span>driver: {shortId(r.driver_user_id)}</span>
                  <span>recruiter-user: {shortId(r.recruiter_user_id)}</span>
                  <span>request: {shortId(r.id)}</span>
                  <span>app: {shortId(r.application_id)}</span>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <Button size="sm" variant="ghost" onClick={() => onToggle(r.id)}>
                  {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                  {isOpen ? 'Hide' : 'Details'}
                </Button>
                {onViewOpportunity && r.application?.opportunity_id && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onViewOpportunity(r.application!.opportunity_id)}
                  >
                    <Briefcase className="h-4 w-4" /> Opportunity
                  </Button>
                )}
              </div>
            </div>
            {isOpen && (
              <div className="mt-2 rounded-md bg-muted/40 p-2 text-[11px] space-y-1">
                <div className="font-mono">request_id: {r.id}</div>
                <div className="font-mono">application_id: {r.application_id}</div>
                <div className="font-mono">driver_user_id: {r.driver_user_id}</div>
                <div className="font-mono">recruiter_user_id: {r.recruiter_user_id}</div>
                <div>status: {contactStatusLabel(r.status)} ({r.status})</div>
                <div>created_at: {r.created_at}</div>
                <div>updated_at: {r.updated_at}</div>
                <div>responded_at: {r.responded_at ?? 'Not set'}</div>
                {r.application && (
                  <div>
                    application: {applicationStatusLabel(r.application.status)} ·{' '}
                    {applicationTypeLabel(r.application.application_type)} · submitted{' '}
                    {r.application.submitted_at ?? r.application.created_at} · consent{' '}
                    {r.application.contact_sharing_consent ? 'yes' : 'no'} · preferred{' '}
                    {r.application.preferred_contact_method ?? 'Not set'}
                  </div>
                )}
                {r.driverProfile && (
                  <div>
                    Applicant profile: {applicantName(r.driverProfile)} · {applicantLine(r.driverProfile)}
                  </div>
                )}
                {r.opportunity && (
                  <div>
                    opportunity: {r.opportunity.title ?? 'Not set'} · {r.opportunity.company_name ?? 'Not set'} ·{' '}
                    {r.opportunity.status ?? 'Not set'} / review {r.opportunity.admin_review_status ?? 'Not set'}
                  </div>
                )}
                {r.recruiter && (
                  <div>
                    recruiter verification: {r.recruiter.verification_status ?? 'Not set'} · status: {r.recruiter.status ?? 'Not set'}
                  </div>
                )}
                {issues.length > 0 && (
                  <div className="text-amber-500">
                    Integrity: {issues.map((i) => i.label).join('; ')}
                  </div>
                )}
                {r.recruiter_note && (
                  <div className="whitespace-pre-wrap break-words">recruiter_note: {r.recruiter_note}</div>
                )}
                {r.driver_note && (
                  <div className="whitespace-pre-wrap break-words">driver_note: {r.driver_note}</div>
                )}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
}
