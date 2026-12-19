import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useActingContext } from '@/hooks/useActingContext';
import { useDriverConversationThreads } from '@/hooks/conversations/useConversations';
import { conversationUrl, matchingConversation } from '@/lib/conversations/conversationNavigation';
import { useEffect, useMemo, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import {
  ArrowLeft,
  Inbox,
  RefreshCw,
  Eye,
  X,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  PhoneCall,
  HelpCircle,
  ThumbsUp,
  XCircle,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  useOpportunityApplications,
  type DriverResponseType,
} from '@/hooks/opportunities/useOpportunityApplications';
import {
  useRecruiterContactRequests,
  latestRequestForApp,
  type RecruiterContactRequest,
} from '@/hooks/opportunities/useRecruiterContactRequests';
import { ContractAttachment } from '@/components/contracts/ContractAttachment';
import {
  STATUS_LABEL,
  STATUS_BADGE_CLASS,
  DRIVER_PIPELINE_GROUPS,
  isTerminal,
} from '@/lib/opportunities/applicationStatus';
import { ApplicationTimeline } from './ApplicationTimeline';
import { ClosedArchiveSection } from './ClosedArchiveSection';
import { newestFirst } from '@/lib/opportunities/closedList';
import { supabase } from '@/integrations/supabase/client';
import { canReviewRecruiter } from '@/lib/recruiterTrust';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  REVIEW_MILESTONES,
  type ReviewMilestone,
} from '@/lib/opportunities/verifiedHireReviews';
import {
  REVIEW_WITHDRAW_BUTTON,
  REVIEW_WITHDRAW_CONFIRM_BODY,
  REVIEW_WITHDRAW_CONFIRM_TITLE,
  REVIEW_WITHDRAWN_OWN_NOTE,
  withdrawnByDriverLabel,
} from '@/lib/reviewWithdraw';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface Props {
  onBack: () => void;
  onViewOpportunity?: (opportunityId: string) => void;
}

function StatusBadge({ status }: { status: string }) {
  return (
    <Badge
      variant="outline"
      className={STATUS_BADGE_CLASS[status] ?? 'bg-muted text-foreground border-border'}
    >
      {STATUS_LABEL[status] ?? status}
    </Badge>
  );
}

function fmtDate(d?: string | null) {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

const RESPONSE_OPTIONS: { value: DriverResponseType; label: string; icon: any }[] = [
  { value: 'still_interested', label: 'Still Interested', icon: ThumbsUp },
  { value: 'request_callback', label: 'Request Callback', icon: PhoneCall },
  { value: 'need_more_info', label: 'Need More Info', icon: HelpCircle },
  { value: 'not_interested', label: 'Not Interested', icon: XCircle },
];

export function DriverApplicationsPanel({ onBack, onViewOpportunity }: Props) {
  const { user } = useAuth();
  const { isActingAsAssistant } = useActingContext();
  const { threads } = useDriverConversationThreads(!!user && !isActingAsAssistant);
  const {
    driverApplications,
    isLoadingDriver,
    isErrorDriver,
    refetchDriver,
    withdrawApplication,
    recordDriverResponse,
  } = useOpportunityApplications();

  const appIds = useMemo(
    () => (driverApplications as any[]).map((a) => a.id),
    [driverApplications],
  );
  const { requests: contactRequests, respond: respondContact } =
    useRecruiterContactRequests(appIds);

  const [pendingId, setPendingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [respondModal, setRespondModal] = useState<{
    applicationId: string;
    responseType: DriverResponseType;
    label: string;
  } | null>(null);
  const [responseNote, setResponseNote] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('any');

  const filteredApplications = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (driverApplications as any[]).filter((a) => {
      if (statusFilter !== 'any' && a.status !== statusFilter) return false;
      if (!q) return true;
      return [a.opportunities?.title, a.opportunities?.company_name, a.opportunities?.hiring_city, a.opportunities?.hiring_state]
        .filter(Boolean).join(' ').toLowerCase().includes(q);
    });
  }, [driverApplications, search, statusFilter]);

  const grouped = useMemo(() => {
    const m = new Map<string, any[]>();
    DRIVER_PIPELINE_GROUPS.forEach((g) => m.set(g.key, []));
    filteredApplications.forEach((a) => {
      const g = DRIVER_PIPELINE_GROUPS.find((x) => x.statuses.includes(a.status));
      if (g) m.get(g.key)!.push(a);
    });
    return m;
  }, [filteredApplications]);

  const handleWithdraw = (id: string) => {
    setPendingId(id);
    withdrawApplication.mutate(id, {
      onSuccess: () => toast.success('Request withdrawn'),
      onError: (e: Error) => toast.error(e.message || 'Failed to withdraw'),
      onSettled: () => setPendingId(null),
    });
  };

  const openRespond = (applicationId: string, responseType: DriverResponseType, label: string) => {
    setResponseNote('');
    setRespondModal({ applicationId, responseType, label });
  };

  const submitRespond = () => {
    if (!respondModal) return;
    const { applicationId, responseType, label } = respondModal;
    setRespondModal(null);
    setPendingId(applicationId);
    recordDriverResponse.mutate(
      { applicationId, responseType, note: responseNote.trim() || undefined },
      {
        onSuccess: () => toast.success(`Sent: ${label}`),
        onError: (e: Error) => toast.error(e.message || 'Failed to send'),
        onSettled: () => setPendingId(null),
      },
    );
  };

  const renderCard = (a: any) => {
    const opp = a.opportunities;
    const conversation = a.driver_user_id === user?.id ? matchingConversation(threads, a.opportunity_id, user?.id, opp?.recruiter_id) : null;
    const canWithdraw = !isTerminal(a.status);
    const isOpen = !!expanded[a.id];
    return (
      <Card key={a.id} className="p-5 border-border/60">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-foreground">{opp?.title || 'Opportunity'}</h3>
            <p className="text-xs text-muted-foreground">
              {opp?.company_name}
              {opp?.hiring_city || opp?.hiring_state ? (
                <> · {[opp?.hiring_city, opp?.hiring_state].filter(Boolean).join(', ')}</>
              ) : null}
            </p>
          </div>
          <StatusBadge status={a.status} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs mb-3">
          <Field label="Submitted" value={fmtDate(a.created_at)} />
          <Field label="Last Activity" value={fmtDate(a.updated_at)} />
          <Field label="Contact" value={a.preferred_contact_method || '—'} />
          <Field label="Type" value={(a.application_type || '').replace('_', ' ')} />
        </div>

        {a.message && (
          <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-sm text-foreground/90 mb-3 whitespace-pre-wrap">
            {a.message}
          </div>
        )}

        <DriverContactRequestBlock
          applicationId={a.id}
          request={latestRequestForApp(contactRequests, a.id)}
          isPending={pendingId === a.id}
          onRespond={(decision) => {
            const req = latestRequestForApp(contactRequests, a.id);
            if (!req) return;
            setPendingId(a.id);
            respondContact.mutate(
              { requestId: req.id, decision },
              {
                onSuccess: () =>
                  toast.success(decision === 'approved' ? 'Contact approved' : 'Contact declined'),
                onError: (e: Error) => toast.error(e.message || 'Failed'),
                onSettled: () => setPendingId(null),
              },
            );
          }}
        />

        <div className="mb-3">
          <ContractAttachment applicationId={a.id} role="driver" />
        </div>

        <div className="flex flex-wrap gap-2 mb-3">
          {conversation && <Button asChild variant="outline" size="sm"><Link to={conversationUrl('driver', conversation.id)}>View Conversation</Link></Button>}
          {opp?.id && onViewOpportunity && (
            <Button variant="outline" size="sm" onClick={() => onViewOpportunity(opp.id)}>
              <Eye className="h-4 w-4" /> View Opportunity
            </Button>
          )}
          {!isTerminal(a.status) &&
            RESPONSE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <Button
                  key={opt.value}
                  variant="outline"
                  size="sm"
                  onClick={() => openRespond(a.id, opt.value, opt.label)}
                  disabled={pendingId === a.id}
                >
                  <Icon className="h-4 w-4" /> {opt.label}
                </Button>
              );
            })}
          {canWithdraw && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => handleWithdraw(a.id)}
              disabled={pendingId === a.id || withdrawApplication.isPending}
            >
              <X className="h-4 w-4" /> Withdraw
            </Button>
          )}
        </div>

        {canReviewRecruiter(a.status) && <PostHireReviewForm applicationId={a.id} />}

        <button
          type="button"
          className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          onClick={() => setExpanded((m) => ({ ...m, [a.id]: !m[a.id] }))}
        >
          {isOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          {isOpen ? 'Hide activity' : 'Show activity'}
        </button>
        {isOpen && (
          <div className="mt-3 rounded-lg border border-border/60 bg-muted/20 p-3">
            <ApplicationTimeline applicationId={a.id} />
          </div>
        )}
      </Card>
    );
  };

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
      </div>

      <Card className="p-6 border-border/60 bg-gradient-to-br from-card via-card to-primary/5">
        <h1 className="text-2xl font-black tracking-tight text-foreground mb-1">Hiring Pipeline</h1>
        <p className="text-sm text-muted-foreground">
          Active requests stay first. Hired, rejected, and withdrawn requests move to the closed archive below.
        </p>
      </Card>

      <Card className="p-4 border-border/60 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search opportunity, company, city, state…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <div>
          <label className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold" htmlFor="driver-request-status">Status</label>
          <select id="driver-request-status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="mt-1 flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="any">Any status</option>
            {Object.entries(STATUS_LABEL).filter(([status]) => status !== 'contacted').map(([status, label]) => (
              <option key={status} value={status}>{label}</option>
            ))}
          </select>
        </div>
        <p className="text-xs text-muted-foreground">{filteredApplications.length} matching · {(grouped.get('closed') ?? []).length} closed in archive</p>
      </Card>

      {isErrorDriver ? (
        <EmptyState
          title="Unable to load your requests"
          body="Something went wrong while loading your opportunity requests."
          action={
            <Button variant="outline" onClick={() => refetchDriver()}>
              <RefreshCw className="h-4 w-4" /> Retry
            </Button>
          }
        />
      ) : isLoadingDriver ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-32 w-full" />
          ))}
        </div>
      ) : driverApplications.length === 0 ? (
        <EmptyState
          title="You haven't requested any opportunities yet"
          body="When you request info on an opportunity it will show up here."
        />
      ) : (
        filteredApplications.length === 0 ? (
          <EmptyState title="No requests match your filters" body="Try clearing search or choosing another status." action={<Button variant="outline" onClick={() => { setSearch(''); setStatusFilter('any'); }}>Clear filters</Button>} />
        ) : (
        <div className="space-y-6">
          {DRIVER_PIPELINE_GROUPS.filter((g) => g.key !== 'closed').map((g) => {
            const apps = grouped.get(g.key) ?? [];
            if (apps.length === 0) return null;
            return (
              <section key={g.key} className="space-y-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">
                    {g.label}
                  </h2>
                  <Badge variant="outline" className="bg-muted/50">
                    {apps.length}
                  </Badge>
                </div>
                <div className="space-y-3">{apps.map(renderCard)}</div>
              </section>
            );
          })}
          <ClosedArchiveSection
            items={newestFirst(grouped.get('closed') ?? [])}
            statusLabels={STATUS_LABEL}
            renderItem={renderCard}
            forceOpen={['hired', 'rejected', 'withdrawn'].includes(statusFilter)}
            resetKey={`${search}|${statusFilter}`}
            testId="driver-closed-archive"
          />
        </div>
        )
      )}

      <Dialog open={!!respondModal} onOpenChange={(o) => { if (!o) setRespondModal(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-primary" />
              {respondModal?.label}
            </DialogTitle>
            <DialogDescription>
              Send a structured response to the recruiter. Add an optional short note (200 char max).
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={responseNote}
            onChange={(e) => setResponseNote(e.target.value.slice(0, 200))}
            maxLength={200}
            placeholder="Optional note…"
            className="min-h-[80px]"
          />
          <p className="text-[10px] text-muted-foreground text-right">{responseNote.length}/200</p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setRespondModal(null)}>Cancel</Button>
            <Button onClick={submitRespond} disabled={recordDriverResponse.isPending}>
              Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PostHireReviewForm({ applicationId }: { applicationId: string }) {
  const [rating, setRating] = useState(5);
  const [recruiterRating, setRecruiterRating] = useState(5);
  const [companyRating, setCompanyRating] = useState(5);
  const [body, setBody] = useState('');
  const [milestone, setMilestone] = useState<ReviewMilestone>('30_day');
  const [anonymous, setAnonymous] = useState(true);
  const [leftCompany, setLeftCompany] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [milestoneState, setMilestoneState] = useState<Record<string, {
    eligible: boolean; unlock_at: string | null; submitted: boolean;
    review_id: string | null; withdrawn_at: string | null;
  }> | null>(null);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const rpc = supabase.rpc.bind(supabase) as unknown as (
      name: string, args: Record<string, unknown>) =>
      PromiseLike<{ data: unknown; error: unknown }>;
    void rpc('my_verified_hire_review_status', { _application_id: applicationId })
      .then((result) => {
        if (cancelled || result.error || !result.data) return;
        const rows = (result.data as { milestones?: Array<Record<string, any>> }).milestones ?? [];
        const map: Record<string, {
          eligible: boolean; unlock_at: string | null; submitted: boolean;
          review_id: string | null; withdrawn_at: string | null;
        }> = {};
        rows.forEach((row) => {
          map[row.milestone] = {
            eligible: row.eligible === true,
            unlock_at: row.unlock_at ?? null,
            submitted: row.submitted === true,
            review_id: row.review_id ?? null,
            withdrawn_at: row.withdrawn_at ?? null,
          };
        });
        setMilestoneState(map);
        const firstEligible = REVIEW_MILESTONES.find((m) => map[m.value]?.eligible && !map[m.value]?.submitted)
          ?? REVIEW_MILESTONES.find((m) => map[m.value]?.eligible);
        if (firstEligible) setMilestone(firstEligible.value);
      });
    return () => { cancelled = true; };
  }, [applicationId]);

  const selectedState = milestoneState?.[milestone];
  const submit = async () => {
    if (!body.trim()) { setFeedback('Write a short review first.'); return; }
    if (milestone === 'exit' && !leftCompany) {
      setFeedback('Confirm you left the company for an exit review.');
      return;
    }
    setBusy(true);
    const rpc = supabase.rpc.bind(supabase) as unknown as (
      name: string, args: Record<string, unknown>) =>
      PromiseLike<{ data: unknown; error: { message?: string } | null }>;
    const result = await rpc('submit_verified_hire_review', {
      _application_id: applicationId,
      _milestone: milestone,
      _rating: rating,
      _body: body.trim(),
      _anonymous: anonymous,
      _left_company: milestone === 'exit' ? leftCompany : false,
      _recruiter_rating: recruiterRating,
      _company_rating: companyRating,
    });
    setBusy(false);
    if (result.error) {
      const message = String(result.error.message ?? '');
      setFeedback(message.includes('review_already_submitted')
        ? 'This milestone review is already saved and cannot be overwritten. After the company responds or claims a resolution, you can send a resolution update, or you can withdraw your review.'
        : message.includes('review_withdrawn')
        ? 'You withdrew this review. Withdrawing is final, so it cannot be saved again.'
        : message.includes('review_milestone_not_reached')
        ? 'That milestone has not been reached yet based on your recorded hire date.'
        : message.includes('review_exit_attestation_required')
          ? 'Confirm you left the company for an exit review.'
          : 'Review was not confirmed. Reviews are accepted only after a completed hire and at the milestone you picked.');
      return;
    }
    setFeedback(anonymous
      ? 'Review saved anonymously as a verified hire review. The company can respond but cannot edit or delete it.'
      : 'Review saved with your name as a verified hire review. The company can respond but cannot edit or delete it.');
    const saved = result.data as { id?: string } | null;
    setMilestoneState((prev) => prev ? {
      ...prev,
      [milestone]: {
        eligible: true,
        unlock_at: prev[milestone]?.unlock_at ?? null,
        submitted: true,
        review_id: saved?.id ?? prev[milestone]?.review_id ?? null,
        withdrawn_at: null,
      },
    } : prev);
  };

  const selectedWithdrawn = !!selectedState?.withdrawn_at;
  const withdraw = async () => {
    const reviewId = selectedState?.review_id;
    if (!reviewId) return;
    setConfirmWithdraw(false);
    setBusy(true);
    const rpc = supabase.rpc.bind(supabase) as unknown as (
      name: string, args: Record<string, unknown>) =>
      PromiseLike<{ data: unknown; error: { message?: string } | null }>;
    const result = await rpc('withdraw_my_recruiter_review', { _review_id: reviewId });
    setBusy(false);
    if (result.error) {
      setFeedback('Your review was not withdrawn. Only you, the driver who wrote it, can withdraw it.');
      return;
    }
    const withdrawnAt = (result.data as { withdrawn_at?: string } | null)?.withdrawn_at
      ?? new Date().toISOString();
    setMilestoneState((prev) => prev ? {
      ...prev,
      [milestone]: { ...prev[milestone], withdrawn_at: withdrawnAt },
    } : prev);
    setFeedback(REVIEW_WITHDRAWN_OWN_NOTE);
  };

  return <div className="mb-3 rounded-lg border border-border/60 bg-muted/20 p-3">
    <p className="text-sm font-semibold">Verified hire review</p>
    <p className="mt-1 text-xs text-muted-foreground">
      You were hired through this application. Reviews and scores are free for every verified driver, no Pro needed. Review at 30, 60 and 90 days and after leaving.
      One review per milestone. Anonymous is the default, and the company can respond but
      never edit or delete your review. Only you can withdraw your review, free, at any time.
    </p>
    <div className="mt-2">
      <Label htmlFor={`review-milestone-${applicationId}`}>Milestone</Label>
      <select
        id={`review-milestone-${applicationId}`}
        value={milestone}
        onChange={(e) => setMilestone(e.target.value as ReviewMilestone)}
        className="mt-1 flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
      >
        {REVIEW_MILESTONES.map((m) => {
          const state = milestoneState?.[m.value];
          const locked = state ? !state.eligible : false;
          return (
            <option key={m.value} value={m.value} disabled={locked}>
              {m.label}
              {state?.withdrawn_at ? ' (withdrawn by you)'
                : state?.submitted ? ' (saved)' : ''}
              {locked && state?.unlock_at
                ? ` (unlocks ${new Date(state.unlock_at).toLocaleDateString()})` : ''}
            </option>
          );
        })}
      </select>
      <p className="mt-1 text-xs text-muted-foreground">
        {REVIEW_MILESTONES.find((m) => m.value === milestone)?.hint}
        {selectedState && !selectedState.eligible && selectedState.unlock_at
          ? ` Unlocks ${new Date(selectedState.unlock_at).toLocaleDateString()}.` : ''}
      </p>
    </div>
    {selectedWithdrawn ? (
      <div className="mt-3 rounded-md bg-muted/40 p-3">
        <p className="text-sm font-semibold">
          {withdrawnByDriverLabel(selectedState?.withdrawn_at, true)}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{REVIEW_WITHDRAWN_OWN_NOTE}</p>
      </div>
    ) : (<>
    <div className="mt-3 space-y-3">
      <div>
        <p className="text-sm font-semibold">Recruiter rating</p>
        <p className="text-xs text-muted-foreground">The individual recruiter: honesty of the pitch, communication, pay and home-time promise accuracy.</p>
        <div className="mt-1 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Recruiter rating">
          {[1, 2, 3, 4, 5].map(n => <Button key={n} size="sm" variant={recruiterRating === n ? 'default' : 'outline'}
            aria-checked={recruiterRating === n} role="radio"
            onClick={() => { setRecruiterRating(n); setRating(Math.round((n + companyRating) / 2)); }}>{n}</Button>)}
        </div>
      </div>
      <div>
        <p className="text-sm font-semibold">Company rating</p>
        <p className="text-xs text-muted-foreground">The company after hire: pay, home time, equipment, dispatch and respect.</p>
        <div className="mt-1 flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Company rating">
          {[1, 2, 3, 4, 5].map(n => <Button key={n} size="sm" variant={companyRating === n ? 'default' : 'outline'}
            aria-checked={companyRating === n} role="radio"
            onClick={() => { setCompanyRating(n); setRating(Math.round((recruiterRating + n) / 2)); }}>{n}</Button>)}
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Recruiter Score and Company Score stay separate and are never blended. Each shows only after 3 verified milestone reviews.</p>
    </div>
    <Textarea className="mt-2" value={body} maxLength={2000}
      onChange={e => setBody(e.target.value)}
      placeholder="How was pay accuracy, home time and communication after hire?" />
    <div className="mt-2 flex items-start gap-2">
      <Checkbox id={`review-anonymous-${applicationId}`} checked={anonymous}
        onCheckedChange={(v) => setAnonymous(v === true)} className="mt-0.5" />
      <Label htmlFor={`review-anonymous-${applicationId}`} className="text-sm font-normal leading-snug cursor-pointer">
        Post anonymously as “Anonymous verified hire” (recommended). Uncheck only if you want
        your name shown.
      </Label>
    </div>
    {milestone === 'exit' && (
      <div className="mt-2 flex items-start gap-2">
        <Checkbox id={`review-exit-${applicationId}`} checked={leftCompany}
          onCheckedChange={(v) => setLeftCompany(v === true)} className="mt-0.5" />
        <Label htmlFor={`review-exit-${applicationId}`} className="text-sm font-normal leading-snug cursor-pointer">
          I confirm I left this company.
        </Label>
      </div>
    )}
    <div className="mt-2 flex flex-wrap gap-2">
      <Button size="sm" className="min-h-11" disabled={busy || !!selectedState?.submitted} onClick={() => void submit()}>
        {busy ? 'Saving…' : selectedState?.submitted ? 'Milestone review saved' : 'Save milestone review'}
      </Button>
      {selectedState?.submitted && selectedState.review_id && (
        <Button size="sm" variant="outline" className="min-h-11" disabled={busy}
          onClick={() => setConfirmWithdraw(true)}>
          {REVIEW_WITHDRAW_BUTTON}
        </Button>
      )}
    </div>
    {selectedState?.submitted && (
      <p className="mt-2 text-xs text-muted-foreground">
        A saved milestone review cannot be overwritten. After the company responds or claims a
        resolution, you can send a resolution update from the review list, or withdraw it here.
      </p>
    )}
    </>)}
    {feedback && <p role="status" className="mt-2 text-sm">{feedback}</p>}
    <Dialog open={confirmWithdraw} onOpenChange={setConfirmWithdraw}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{REVIEW_WITHDRAW_CONFIRM_TITLE}</DialogTitle>
          <DialogDescription>{REVIEW_WITHDRAW_CONFIRM_BODY}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" className="min-h-11" onClick={() => setConfirmWithdraw(false)}>
            Keep my review
          </Button>
          <Button variant="destructive" className="min-h-11" disabled={busy}
            onClick={() => void withdraw()}>
            Withdraw review
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>;
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="text-sm text-foreground capitalize">{value}</p>
    </div>
  );
}

function EmptyState({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <Card className="p-10 border-dashed border-border/60 text-center">
      <div className="mx-auto mb-3 inline-flex rounded-2xl bg-muted/40 p-3">
        <Inbox className="h-6 w-6 text-muted-foreground" />
      </div>
      <h3 className="text-base font-bold text-foreground mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground mb-4 max-w-md mx-auto">{body}</p>
      {action}
    </Card>
  );
}

function DriverContactRequestBlock({
  applicationId,
  request,
  isPending,
  onRespond,
}: {
  applicationId: string;
  request: RecruiterContactRequest | null;
  isPending: boolean;
  onRespond: (decision: 'approved' | 'declined') => void;
}) {
  if (!request) return null;

  if (request.status === 'pending') {
    return (
      <div className="rounded-lg border border-primary/40 bg-primary/5 p-4 mb-3">
        <p className="text-sm font-bold text-foreground flex items-center gap-2">
          <PhoneCall className="h-4 w-4 text-primary" /> Recruiter Requested Contact
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          The recruiter would like permission to contact you about this opportunity.
        </p>
        {request.recruiter_note && (
          <p className="mt-2 text-xs italic text-foreground/80">"{request.recruiter_note}"</p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onRespond('approved')} disabled={isPending}>
            <ThumbsUp className="h-4 w-4" /> Allow Contact
          </Button>
          <Button variant="ghost" size="sm" onClick={() => onRespond('declined')} disabled={isPending}>
            <XCircle className="h-4 w-4" /> Decline
          </Button>
        </div>
      </div>
    );
  }

  if (request.status === 'approved') {
    return (
      <div className="rounded-lg border border-green-500/40 bg-green-500/5 p-3 mb-3 text-xs text-foreground/80">
        Contact access approved. The recruiter can now reach you about this opportunity.
      </div>
    );
  }

  if (request.status === 'declined') {
    return (
      <div className="rounded-lg border border-border/60 bg-muted/30 p-3 mb-3 text-xs text-muted-foreground">
        Contact request declined.
      </div>
    );
  }

  if (request.status === 'expired') {
    return (
      <div className="rounded-lg border border-border/60 bg-muted/30 p-3 mb-3 text-xs text-muted-foreground">
        Contact request expired.
      </div>
    );
  }

  return null;
}

