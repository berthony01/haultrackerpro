import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  ArrowLeft,
  Briefcase,
  Plus,
  Pencil,
  PauseCircle,
  PlayCircle,
  XCircle,
  Ban,
  ShieldCheck,
  Inbox,
  Send,
  UserPlus,
  ArrowRight,
  Trash2,
  Search,
  Archive,
} from 'lucide-react';
import { toast } from 'sonner';
import { useRecruiterProfile } from '@/hooks/opportunities/useRecruiterProfile';
import { useUserRole } from '@/hooks/useUserRole';
import { describeRecruiterBlock } from '@/lib/opportunities/describeRecruiterBlock';
import { resolveRecruiterReadiness } from '@/lib/opportunities/resolveRecruiterReadiness';
import { RecruiterReadinessDialog } from './RecruiterReadinessDialog';
import {
  useRecruiterOpportunities,
  useRecruiterStaffOpportunities,
  type Opportunity,
  type RecruiterStaffOpportunityPermissions,
} from '@/hooks/opportunities/useRecruiterOpportunities';
import { RecruiterOpportunityForm, dedupePublishBlockers } from './RecruiterOpportunityForm';
import {
  listingVisibility,
  hiddenBadgeLabel,
  autoAppearCopy,
} from '@/lib/opportunities/listingVisibility';
import type { RecruiterProfile } from '@/lib/opportunities/recruiterEligibility';
import {
  normalizeOpportunityForAuthoring,
  validateOpportunityReadiness,
} from '@/lib/opportunities/opportunityCanonical';
import { payTransparencyBlockers } from '@/lib/recruiterTrust';
// Phase RB-3B-B — Telegram Quick Post draft handoff.
import {
  readTelegramDraftLocator,
  useTelegramOpportunityDraft,
} from '@/hooks/opportunities/useTelegramOpportunityDraft';
import { RecruiterReferralsPanel } from './RecruiterReferralsPanel';
import { useRecruiterBilling } from '@/hooks/opportunities/useRecruiterBilling';
import { getOpportunityPublicationStatus, type RecruiterQaPublicationContext } from '@/lib/opportunities/publicationStatus';
import { useRecruiterQaPublicationContext } from '@/hooks/opportunities/useRecruiterQaPublicationContext';
import { listingStaleState } from '@/lib/recruiterTrust';
import { RecruiterTrustBadge } from './RecruiterTrustBadge';
import { supabase } from '@/integrations/supabase/client';
import { ClosedArchiveSection, ShowMoreList } from './ClosedArchiveSection';
import { newestFirst } from '@/lib/opportunities/closedList';

const OPPORTUNITY_STATUS_LABELS: Record<string,string> = { active:'Active', paused:'Paused', draft:'Draft', closed:'Archived (closed)', removed:'Removed' };
const OPPORTUNITY_ACTIVE_RANK: Record<string,number> = { active:0, paused:1, draft:2 };
function opportunityListState(opportunities: Opportunity[], search: string, statusFilter: string) {
  const q = search.trim().toLowerCase();
  const filtered = opportunities.filter((o) => {
    if (statusFilter !== 'any' && o.status !== statusFilter) return false;
    if (!q) return true;
    return [o.title, o.company_name, (o as any).hiring_city, (o as any).hiring_state].filter(Boolean).join(' ').toLowerCase().includes(q);
  });
  const active = filtered.filter((o) => !['closed','removed'].includes(o.status)).sort((a,b) => (OPPORTUNITY_ACTIVE_RANK[a.status] ?? 9) - (OPPORTUNITY_ACTIVE_RANK[b.status] ?? 9));
  const closed = newestFirst(filtered.filter((o) => ['closed','removed'].includes(o.status)));
  return { filtered, active, closed };
}
/** Every publish blocker for an existing listing, named exactly, so
 * Publish/Activate from Manage never fails with a raw server error or a
 * silent no-op when required fields are missing. */
export function publishBlockersForListing(o: Opportunity): string[] {
  const state = normalizeOpportunityForAuthoring(o as never);
  const base = validateOpportunityReadiness(state);
  const transparency = payTransparencyBlockers({
    pay_model: state.pay_model, cpm: state.cpm,
    flat_weekly_pay: state.flat_weekly_pay,
    percentage_rate: state.percentage_rate,
    salary_amount: state.salary_amount,
    other_weekly_gross: state.other_weekly_gross,
    detention_pay: state.detention_pay, layover_pay: state.layover_pay,
    home_time: state.home_time, equipment_year: state.equipment_year,
    trailer_type: state.trailer_type, title: state.title,
    description: state.description,
  });
  return dedupePublishBlockers(base.blockingReasons, transparency);
}

function OpportunityListFilters({ search, setSearch, statusFilter, setStatusFilter, total, activeCount, closedCount }: any) {
  return (
    <Card className="p-4 border-border/60 space-y-3">
      <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search opportunity, company, city, state…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" /></div>
      <div><label className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Status</label><select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="mt-1 flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"><option value="any">Any status</option>{Object.entries(OPPORTUNITY_STATUS_LABELS).map(([status,label]) => <option key={status} value={status}>{label}</option>)}</select></div>
      <p className="text-xs text-muted-foreground">{total} matching · {activeCount} active first · {closedCount} in closed archive</p>
    </Card>
  );
}

interface Props {
  onBack: () => void;
  initialAction?: 'create';
  onCreationFinished?: () => void;
}

type View = 'list' | 'form' | 'referrals';

export function RecruiterOpportunityManager({ onBack, initialAction, onCreationFinished }: Props) {
  const { profile, isLoading: profileLoading, refetchProfile } = useRecruiterProfile();
  const { intentRecruiter } = useUserRole();
  const { opportunities, isLoading, setStatus, deleteOpportunity, refetch } =
    useRecruiterOpportunities();
  const billing = useRecruiterBilling();
  const publicationContext = useRecruiterQaPublicationContext(
    profile?.id,
    !profileLoading && !!profile && describeRecruiterBlock(profile, { intentRecruiter }).reason !== 'suspended',
  );

  const [view, setView] = useState<View>(() => { try { return sessionStorage.getItem('htp_recruiter_manager_view') === 'referrals' ? 'referrals' : 'list'; } catch { return 'list'; } });
  const [editing, setEditing] = useState<Opportunity | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Opportunity | null>(null);
  // Phase 1P-A4: exactly-one pending action queued behind readiness.
  const [readinessOpen, setReadinessOpen] = useState(false);
  const [pendingAction, setPendingAction] = useState<
    | { kind: 'create' }
    | { kind: 'activate'; id: string }
    | { kind: 'visibility'; id: string }
    | null
  >(null);
  const [oppSearch, setOppSearch] = useState('');
  const [oppStatusFilter, setOppStatusFilter] = useState('any');
  const [deleteBlocked, setDeleteBlocked] = useState<Opportunity | null>(null);

  // Phase RB-3B-B — optional Telegram Quick Post draft locator. Read only
  // AFTER the normal recruiter workspace authorization below is satisfied; the
  // value itself grants nothing and every check happens server-side.
  const [telegramDraftId, setTelegramDraftId] = useState<string | null>(() =>
    typeof window === 'undefined' ? null : readTelegramDraftLocator(window.location.search),
  );
  const telegramDraft = useTelegramOpportunityDraft(telegramDraftId);
  const initialCreateHandled = useRef(false);
  useEffect(() => {
    if (initialAction !== 'create' || initialCreateHandled.current || profileLoading || isLoading || telegramDraftId ||
        describeRecruiterBlock(profile, { intentRecruiter }).reason === 'suspended') return;
    initialCreateHandled.current = true;
    // Uses the same live readiness check as the existing Post Opportunity CTA.
    void gateOrRun({ kind: 'create' });
  }, [initialAction, profileLoading, isLoading, profile?.id, telegramDraftId]);

  const closeTelegramDraft = () => {
    setTelegramDraftId(null);
    if (typeof window !== 'undefined' && window.history?.replaceState) {
      const url = new URL(window.location.href);
      url.searchParams.delete('telegramDraft');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };

  if (profileLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // Suspended remains fully blocked. Incomplete profiles no longer dead-end;
  // they see the manager and are prompted via the inline readiness dialog
  // only when they attempt to create or activate an opportunity.
  const block = describeRecruiterBlock(profile, { intentRecruiter });
  if (block.reason === 'suspended') {
    return <Gate onBack={onBack} title={block.title} body={block.body} Icon={Ban} />;
  }

  // Phase RB-3B-B — Telegram draft edit handoff. Reached only after the normal
  // recruiter authorization above. The form here can never create, update or
  // publish an opportunity: its only write target is the bot draft.
  if (telegramDraftId) {
    if (telegramDraft.isLoading) {
      return (
        <div className="space-y-4" data-testid="telegram-draft-loading">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      );
    }
    if (telegramDraft.unavailable || !telegramDraft.draft) {
      return (
        <Gate
          onBack={closeTelegramDraft}
          title="This Telegram draft isn't available"
          body="It may have expired, already been posted, or been started over. Open Telegram and send /post to begin a new one."
          Icon={Inbox}
        />
      );
    }
    return (
      <RecruiterOpportunityForm
        initial={telegramDraft.draft.payload as unknown as Opportunity}
        telegramDraftMode={{
          draftId: telegramDraft.draft.draftId,
          isSaving: telegramDraft.isSaving,
          onSaveChanges: async (payload) => {
            const result = await telegramDraft.savePayload(
              payload as unknown as Record<string, unknown>,
            );
            if (result.ok) {
              toast.success(
                'Changes saved to your Telegram draft. Return to Telegram and refresh the review before confirming.',
              );
            } else {
              toast.error(
                "Those changes couldn't be saved. The Telegram draft may have expired or already been posted.",
              );
            }
          },
        }}
        onBack={closeTelegramDraft}
        onSaved={closeTelegramDraft}
      />
    );
  }

  if (view === 'form') {
    return (
      <RecruiterOpportunityForm
        initial={editing}
        activeOpportunityLimit={billing.effectiveActiveOpportunityLimit}
        isAtActiveOpportunityLimit={billing.isAtActiveOpportunityLimit}
        activeOpportunityLimitMessage={billing.activeOpportunityLimitMessage}
        onBack={() => { setView('list'); setEditing(null); if (initialAction === 'create') onCreationFinished?.(); }}
        onSaved={() => { setView('list'); setEditing(null); refetch(); if (initialAction === 'create') onCreationFinished?.(); }}
      />
    );
  }


  if (view === 'referrals' && profile) {
    return (
      <RecruiterReferralsPanel
        recruiterId={profile.id}
        onBack={() => setView('list')}
      />
    );
  }

  const handleStatus = (id: string, status: 'active' | 'paused' | 'closed') => {
    setStatus.mutate(
      { id, status },
      {
        onSuccess: () => { toast.success(status === 'closed' ? 'Opportunity archived. Removed from public view; applications, contracts, and audit history are preserved.' : `Opportunity ${status}`); billing.refresh(); },
        onError: (e: Error) => toast.error(e.message),
      }
    );
  };

  const executeCreate = () => { setEditing(null); setView('form'); };
  const executeActivate = (id: string) => handleStatus(id, 'active');

  // Phase 1R-E1 — canonical active-opportunity ceiling.
  const activeLimit = billing.effectiveActiveOpportunityLimit ?? 1;
  const activeUsed = billing.activeCount ?? 0;
  const atActiveLimit = billing.isAtActiveOpportunityLimit ?? false;
  const limitMessage =
    billing.activeOpportunityLimitMessage ??
    `You've reached your plan limit of ${activeLimit} active ${
      activeLimit === 1 ? 'opportunity' : 'opportunities'
    }. Pause or close a listing, or upgrade your plan, to publish another.`;

  const gateOrRun = async (action: { kind: 'create' } | { kind: 'activate'; id: string }) => {
    if (action.kind === 'activate' && atActiveLimit) {
      toast.error(limitMessage);
      return;
    }
    const fresh = await refetchProfile();
    const rr = resolveRecruiterReadiness(fresh);
    if (rr.ready) {
      if (action.kind === 'create') executeCreate();
      else executeActivate(action.id);
      return;
    }
    setPendingAction(action);
    setReadinessOpen(true);
  };

  const openCreate = () => { void gateOrRun({ kind: 'create' }); };
  const openEdit = (o: Opportunity) => { setEditing(o); setView('form'); };
  const requestActivate = (o: Opportunity) => {
    const blockers = publishBlockersForListing(o);
    if (blockers.length > 0) {
      toast.error(
        `This listing cannot publish yet. Missing or incomplete: ${blockers.join(' ')} Opening the form so you can fix each item.`,
      );
      openEdit(o);
      return;
    }
    void gateOrRun({ kind: 'activate', id: o.id });
  };
  const openFixVisibility = (id: string) => {
    setPendingAction({ kind: 'visibility', id });
    setReadinessOpen(true);
  };
  const canActivate = !atActiveLimit;
  const deletionPending = deleteOpportunity?.isPending ?? false;
  const busy = setStatus.isPending || deletionPending;


  const confirmDelete = (event: MouseEvent) => {
    event.preventDefault();
    if (!pendingDelete) return;
    const target = pendingDelete;
    deleteOpportunity.mutate(target.id, {
      onSuccess: () => {
        toast.success('Opportunity deleted permanently');
        setPendingDelete(null);
      },
      onError: (e: Error) => {
        setPendingDelete(null);
        if (/connected applications|related/i.test(e.message)) setDeleteBlocked(target);
        else toast.error(e.message);
      },
    });
  };

  const oppList = opportunityListState(opportunities, oppSearch, oppStatusFilter);
  return (
    <div className="space-y-6 animate-fade-in">
      <Card className="p-6 border-border/60 bg-gradient-to-br from-card via-card to-primary/5">
        <div className="flex flex-wrap items-start gap-4 sm:flex-nowrap">
          <Button variant="ghost" size="icon" onClick={onBack} className="shrink-0" aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="hidden shrink-0 rounded-2xl bg-primary p-3 shadow-primary sm:block">
            <Briefcase className="h-6 w-6 text-primary-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mb-1">
              Manage Opportunities
            </h1>
            <p className="text-sm text-muted-foreground">
              Completed Recruiter profiles can post opportunities immediately. Verification adds trust and a badge; it does not control posting access. Each listing shows its driver visibility separately from its lifecycle status.
            </p>
            <p
              className="mt-2 text-xs font-semibold text-foreground"
              data-testid="active-opportunity-usage"
            >
              {`Active opportunities: ${activeUsed} of ${activeLimit}`}
            </p>
            {/* Phase 1R-E1-R2 — the ceiling applies to ACTIVE listings only. */}
            <p
              className="mt-1 text-xs text-muted-foreground"
              data-testid="active-opportunity-drafts-note"
            >
              Drafts are unlimited. Only active listings count toward your plan
              limit.
            </p>

            {atActiveLimit && (
              <p
                className="mt-1 text-xs text-destructive"
                data-testid="active-opportunity-limit-message"
              >
                {limitMessage}
              </p>
            )}
          </div>
          <Button onClick={openCreate} className="w-full shrink-0 sm:w-auto" data-testid="post-opportunity-cta">
            <Plus className="h-4 w-4" /> Post Opportunity
          </Button>

        </div>
      </Card>

      <Card className="p-5 border-border/60">
        <div className="flex items-start gap-4">
          <div className="rounded-2xl bg-primary/15 p-3 shrink-0">
            <UserPlus className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold text-foreground mb-1">Driver Referrals</h3>
            <p className="text-sm text-muted-foreground mb-3">
              View driver referrals tied to your opportunities and update their status.
              Bonuses, if offered, are paid externally by you — HaulTrackerPro tracks progress only.
            </p>
            <Button onClick={() => setView('referrals')} variant="outline">
              Manage Referrals <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>

      <OpportunityListFilters search={oppSearch} setSearch={setOppSearch} statusFilter={oppStatusFilter} setStatusFilter={setOppStatusFilter} total={oppList.filtered.length} activeCount={oppList.active.length} closedCount={oppList.closed.length} />
      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      ) : opportunities.length === 0 ? (
        <Card className="p-10 border-dashed border-border/60 text-center">
          <div className="mx-auto mb-3 inline-flex rounded-2xl bg-muted/40 p-3">
            <Inbox className="h-6 w-6 text-muted-foreground" />
          </div>
          <h3 className="text-base font-bold text-foreground mb-1">No opportunities yet</h3>
          <p className="text-sm text-muted-foreground mb-4 max-w-md mx-auto">
            Create your first opportunity to start connecting with serious drivers.
          </p>
          <Button onClick={openCreate} data-testid="empty-state-cta">
            <Plus className="h-4 w-4" /> Create Opportunity
          </Button>
        </Card>
      ) : oppList.filtered.length === 0 ? (
        <Card className="p-10 border-dashed border-border/60 text-center"><h3 className="text-base font-bold mb-1">No opportunities match your filters</h3><p className="text-sm text-muted-foreground mb-4">Try clearing search or choosing another status.</p><Button variant="outline" onClick={() => { setOppSearch(''); setOppStatusFilter('any'); }}>Clear filters</Button></Card>
      ) : (
        <div className="space-y-6">
          <ShowMoreList items={oppList.active} resetKey={`${oppSearch}|${oppStatusFilter}`} label="active opportunities" renderItem={(o) => (
            <OpportunityRow key={o.id} o={o} publicationContext={publicationContext.context} profile={profile} onFixVisibility={openFixVisibility} onEdit={() => openEdit(o)} onPause={() => handleStatus(o.id, 'paused')} onActivate={() => requestActivate(o)} onClose={() => handleStatus(o.id, 'closed')} onDelete={() => setPendingDelete(o)} busy={busy} canActivate={canActivate} />
          )} />
          <ClosedArchiveSection title="Closed opportunities" items={oppList.closed} statusLabels={OPPORTUNITY_STATUS_LABELS} forceOpen={['closed','removed'].includes(oppStatusFilter)} resetKey={`${oppSearch}|${oppStatusFilter}`} testId="opportunity-closed-archive" renderItem={(o) => (
            <OpportunityRow key={o.id} o={o} publicationContext={publicationContext.context} profile={profile} onFixVisibility={openFixVisibility} onEdit={() => openEdit(o)} onPause={() => handleStatus(o.id, 'paused')} onActivate={() => requestActivate(o)} onClose={() => handleStatus(o.id, 'closed')} onDelete={() => setPendingDelete(o)} busy={busy} canActivate={canActivate} />
          )} />
        </div>
      )}

      <RecruiterReadinessDialog
        open={readinessOpen}
        onOpenChange={(v) => {
          setReadinessOpen(v);
          if (!v) setPendingAction(null);
        }}
        profile={profile}
        onReady={() => {
          const pending = pendingAction;
          setPendingAction(null);
          if (!pending) return;
          if (pending.kind === 'create') executeCreate();
          else if (pending.kind === 'visibility') {
            // Option A: no predicate change and no repost. D3: only
            // promise auto-appear when no other reason remains for
            // this listing (expiry, QA fixture, pending, and so on).
            const target = opportunities.find((x) => x.id === pending.id);
            const remaining = target
              ? listingVisibility(
                  target,
                  // Profile readiness just passed in the dialog; treat
                  // profile reasons as resolved and re-check the rest.
                  profile,
                  publicationContext.context,
                ).hiddenReasons.filter((r) => !r.fixableInProfile)
              : [];
            toast.success(
              remaining.length > 0
                ? `Saved. This listing is still not showing: ${remaining
                    .map((r) => r.label)
                    .join('; ')}. Once every reason in Manage Opportunities is resolved, it appears automatically. No repost needed.`
                : 'Saved. Your active listing now shows to drivers and on its public page automatically. No repost needed.',
            );
            refetch();
            void refetchProfile();
          } else executeActivate(pending.id);
        }}
        actionLabel={
          pendingAction?.kind === 'visibility'
            ? 'Show my listing to drivers'
            : 'Post Opportunity'
        }
      />

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deletionPending) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete opportunity permanently?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  {`You are about to permanently delete "${pendingDelete?.title ?? ''}" at ${pendingDelete?.company_name ?? ''}.`}
                </p>
                <p>This cannot be undone. Permanent delete only succeeds when there are no connected applications, referrals, offers, contracts, or reports. If records are connected, archive instead: the listing leaves public view and the history is preserved.</p>
                <p>
                  Permanent delete only succeeds when there are no connected applications, referrals, offers, contracts, or reports. If records are connected, archive instead: the listing leaves public view and the history is preserved.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletionPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="confirm-delete-opportunity"
              disabled={deletionPending}
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={deleteBlocked !== null} onOpenChange={(open) => { if (!open) setDeleteBlocked(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive this opportunity instead</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleteBlocked?.title}” has connected records, so permanent delete is blocked to protect applications, contracts, referrals, offers, reports, and audit history. Archiving removes it from public view and keeps those records available in the closed archive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep as is</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (deleteBlocked) { handleStatus(deleteBlocked.id, 'closed'); setOppStatusFilter('closed'); } setDeleteBlocked(null); }}>
              Archive listing
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function OpportunityRow({
  o, onEdit, onPause, onActivate, onClose, onDelete, busy, canActivate,
  canEdit = true, canChangeStatus = true, canDeletePermission = true,
  publicationContext, profile, onFixVisibility, staffView = false,
}: {
  o: Opportunity;
  publicationContext: RecruiterQaPublicationContext;
  /** Owner profile for the hidden-reason badge; undefined = staff view. */
  profile?: RecruiterProfile | null;
  onFixVisibility?: (id: string) => void;
  onEdit: () => void;
  onPause: () => void;
  onActivate: () => void;
  onClose: () => void;
  onDelete: () => void;
  busy: boolean;
  canActivate: boolean;
  /** Phase RC-1D — staff permission visibility. Owner path keeps defaults. */
  staffView?: boolean;
  canEdit?: boolean;
  canChangeStatus?: boolean;
  canDeletePermission?: boolean;
}) {
  const statusVariant: Record<string, 'default' | 'outline' | 'secondary' | 'destructive'> = {
    active: 'default',
    draft: 'outline',
    paused: 'secondary',
    closed: 'destructive',
  };

  const rawPublication = getOpportunityPublicationStatus(o, publicationContext);
  // D1: team (staff) access cannot read the workspace owner profile, so
  // it can never verify driver visibility. A phoneless owner profile
  // hides the listing server-side, so staff must never see an
  // unverified "Live to drivers" badge.
  const publication =
    staffView && rawPublication.key === 'live'
      ? {
          ...rawPublication,
          key: 'visibility_unknown' as const,
          label: 'Visibility not verified',
          description:
            'Team access cannot read the workspace owner profile, so driver visibility is not verified here. This listing shows to drivers and the public only if the owner profile is complete, including a valid company phone (a company website is optional). Ask the workspace owner to check Manage Opportunities.',
          variant: 'outline' as const,
          isDriverVisible: false,
        }
      : rawPublication;
  const visibility = listingVisibility(o, profile, publicationContext);
  const hiddenReasons = visibility.hiddenReasons;
  const showHidden = o.status === 'active' && hiddenReasons.length > 0;
  const canDelete =
    canDeletePermission && (o.status === 'draft' || o.status === 'closed');


  return (
    <Card className="p-5 border-border/60" data-testid={`opportunity-row-${o.id}`}>
      <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h3 className="text-base font-bold text-foreground truncate">{o.title}</h3>
            <Badge variant={statusVariant[o.status] ?? 'outline'} className="capitalize">{o.status === 'closed' ? 'Archived (closed)' : `Listing: ${o.status}`}</Badge>
            {showHidden ? (
              <Badge
                variant="destructive"
                data-testid={`hidden-reason-badge-${o.id}`}
              >
                {hiddenBadgeLabel(hiddenReasons)}
              </Badge>
            ) : (
              <Badge
                variant={publication.variant}
                data-testid={`publication-status-${o.id}`}
                data-publication-state={publication.key}
              >
                {publication.label}
              </Badge>
            )}
          </div>
          <p className="text-sm text-muted-foreground mb-2">{o.company_name}</p>
          {showHidden ? (
            <div
              className="mb-2 space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3"
              data-testid={`hidden-reason-${o.id}`}
              role="alert"
            >
              <p className="text-xs font-semibold text-foreground">
                This active listing is not showing to drivers or on its
                public page yet. To show it:
              </p>
              <ul className="list-disc pl-5 text-xs text-foreground/90 space-y-1">
                {hiddenReasons.map((r) => (
                  <li key={r.code}>{r.label}</li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                {autoAppearCopy(hiddenReasons)}
              </p>
              {onFixVisibility &&
                hiddenReasons.some((r) => r.fixableInProfile) && (
                  <Button
                    size="sm"
                    onClick={() => onFixVisibility(o.id)}
                    data-testid={`fix-visibility-${o.id}`}
                  >
                    Fix now
                  </Button>
                )}
            </div>
          ) : (
            <p
              className="text-xs text-muted-foreground mb-2"
              data-testid={`publication-status-description-${o.id}`}
            >
              {publication.description}
            </p>
          )}
          {o.status === 'active' && (() => {
            const stale = listingStaleState((o as { expires_at?: string | null }).expires_at);
            return <p className={`text-xs mb-2 ${stale.state === 'expired' ? 'font-semibold text-destructive' : 'text-muted-foreground'}`}
              data-testid={`listing-stale-${o.id}`}>{stale.label}</p>;
          })()}
          <div className="flex flex-wrap gap-2 text-xs">
            <RecruiterTrustBadge profile={o as unknown as {
              carrier_dot_number?: string | null; carrier_mc_number?: string | null;
              dot_mc_verification_status?: string | null;
            }} />
            {o.driver_type && <Badge variant="outline">{o.driver_type}</Badge>}
            {o.route_type && <Badge variant="outline">{o.route_type}</Badge>}
            {o.trailer_type && <Badge variant="outline">{o.trailer_type}</Badge>}
            {o.estimated_weekly_gross != null && (
              <Badge variant="outline">
                ${Math.round(Number(o.estimated_weekly_gross)).toLocaleString()}/wk
              </Badge>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground mt-2">
            Created {new Date(o.created_at).toLocaleDateString()}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 lg:flex-col lg:w-44">
          {canEdit && (
            <Button size="sm" variant="outline" onClick={onEdit} disabled={busy}
              data-testid={`edit-opportunity-${o.id}`}>
              <Pencil className="h-4 w-4" /> Edit
            </Button>
          )}
          {canChangeStatus && (o.status === 'active' ? (
            <Button size="sm" variant="outline" onClick={onPause} disabled={busy}>
              <PauseCircle className="h-4 w-4" /> Pause
            </Button>
          ) : o.status === 'draft' ? (
            <Button size="sm" variant="outline" onClick={onActivate} disabled={busy || !canActivate}>
              <Send className="h-4 w-4" /> Publish
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={onActivate} disabled={busy || !canActivate}>
              <PlayCircle className="h-4 w-4" /> Activate
            </Button>
          ))}
          {canChangeStatus && o.status !== 'closed' && (
            <Button size="sm" variant="outline" onClick={onClose} disabled={busy} title="Remove from public view and preserve connected records">
              <Archive className="h-4 w-4" /> Archive listing
            </Button>
          )}
          {o.status === 'closed' && (
            <p className="text-xs text-muted-foreground">Archived: not public. Applications, contracts, and audit history stay preserved.</p>
          )}
          {o.status === 'active' && (
            <Button size="sm" variant="outline" disabled={busy}
              data-testid={`renew-opportunity-${o.id}`}
              onClick={async () => {
                const rpc = supabase.rpc.bind(supabase) as unknown as (
                  name: string, args: Record<string, unknown>) =>
                  PromiseLike<{ data: unknown; error: { message?: string } | null }>;
                const result = await rpc('renew_opportunity_listing', { _opportunity_id: o.id });
                if (result.error) toast.error('Renewal was not confirmed. Only the listing owner can renew.');
                else toast.success('Listing renewed for 30 days. Drivers see it as confirmed open.');
              }}>
              <PlayCircle className="h-4 w-4" /> Renew listing
            </Button>
          )}

          {canDelete && (
            <Button
              size="sm"
              variant="destructive"
              onClick={onDelete}
              disabled={busy}
              data-testid={`delete-opportunity-${o.id}`}
            >
              <Trash2 className="h-4 w-4" /> Delete permanently
            </Button>
          )}
          {canDelete && (
            <p className="text-xs text-muted-foreground">Permanent delete only works with no connected applications, referrals, offers, contracts, or reports.</p>
          )}
        </div>
      </div>
    </Card>
  );
}

function Gate({
  onBack, title, body, Icon,
}: { onBack: () => void; title: string; body: string; Icon: typeof ShieldCheck }) {
  return (
    <div className="space-y-6 animate-fade-in">
      <Card className="p-6 border-border/60 bg-gradient-to-br from-card via-card to-primary/5">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" onClick={onBack} className="shrink-0" aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="rounded-2xl bg-primary p-3 shadow-primary shrink-0">
            <Briefcase className="h-6 w-6 text-primary-foreground" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mb-1">
              Manage Opportunities
            </h1>
          </div>
        </div>
      </Card>
      <Card className="p-10 text-center border-border/60">
        <div className="mx-auto mb-3 inline-flex rounded-2xl bg-muted/40 p-3">
          <Icon className="h-6 w-6 text-muted-foreground" />
        </div>
        <h3 className="text-base font-bold text-foreground mb-1">{title}</h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">{body}</p>
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------
 * Phase RC-1D — RECRUITER STAFF opportunity manager.
 *
 * Separate component so the staff path NEVER mounts useRecruiterProfile,
 * useRecruiterBilling, useUserRole, referrals, readiness, or Agency hooks.
 * Client permission booleans are UX only; the database is authoritative.
 * ---------------------------------------------------------------------- */

export interface RecruiterStaffOpportunityManagerProps {
  recruiterId: string;
  companyName: string | null;
  permissions: RecruiterStaffOpportunityPermissions;
  onBack: () => void;
  initialAction?: 'create';
  onCreationFinished?: () => void;
}

export function RecruiterStaffOpportunityManager({
  recruiterId,
  companyName,
  permissions,
  onBack,
  initialAction,
  onCreationFinished,
}: RecruiterStaffOpportunityManagerProps) {
  const store = useRecruiterStaffOpportunities({ recruiterId, permissions });
  const publicationContext = useRecruiterQaPublicationContext(
    recruiterId, permissions.canViewOpportunities,
  );
  const [view, setView] = useState<'list' | 'form'>('list');
  const [editing, setEditing] = useState<Opportunity | null>(null);
  const [pendingDelete, setPendingDelete] = useState<Opportunity | null>(null);
  const [oppSearch, setOppSearch] = useState('');
  const [oppStatusFilter, setOppStatusFilter] = useState('any');
  const [deleteBlocked, setDeleteBlocked] = useState<Opportunity | null>(null);
  const initialCreateHandled = useRef(false);
  useEffect(() => {
    if (initialAction !== 'create' || initialCreateHandled.current || store.isLoading ||
        !permissions.canViewOpportunities || !permissions.canCreateOpportunities) return;
    initialCreateHandled.current = true;
    setEditing(null); setView('form');
  }, [initialAction, store.isLoading, permissions.canViewOpportunities, permissions.canCreateOpportunities]);

  const deletionPending = store.deleteOpportunity.isPending;
  const busy =
    store.setStatus.isPending ||
    store.updateOpportunity.isPending ||
    deletionPending;

  // Defensive: view permission is required to render anything operational.
  if (!permissions.canViewOpportunities) {
    return (
      <Gate
        onBack={onBack}
        title="Opportunities unavailable"
        body="You do not have permission to view opportunities in this workspace."
        Icon={ShieldCheck}
      />
    );
  }

  if (view === 'form') {
    return (
      <RecruiterOpportunityForm
        initial={editing}
        onBack={() => { setView('list'); setEditing(null); if (initialAction === 'create') onCreationFinished?.(); }}
        onSaved={() => { setView('list'); setEditing(null); void store.refetch(); if (initialAction === 'create') onCreationFinished?.(); }}
        staffController={{
          recruiterId,
          companyName,
          isPending:
            store.createOpportunity.isPending || store.updateOpportunity.isPending,
          permissions: {
            canCreate: permissions.canCreateOpportunities,
            canEdit: permissions.canEditOpportunities,
            canChangeStatus: permissions.canChangeOpportunityStatus,
          },
          create: (payload, handlers) => store.createOpportunity.mutate(payload, handlers),
          update: (id, payload, handlers) =>
            store.updateOpportunity.mutate({ id, data: payload }, handlers),
        }}
      />
    );
  }

  const handleStatus = (id: string, status: 'active' | 'paused' | 'closed') => {
    if (status === 'active') {
      const target = store.opportunities.find((x) => x.id === id);
      const blockers = target ? publishBlockersForListing(target) : [];
      if (target && blockers.length > 0) {
        toast.error(
          `This listing cannot publish yet. Missing or incomplete: ${blockers.join(' ')} Publishing also shows the listing to drivers and the public only if the workspace owner profile is complete, including a valid company phone (a company website is optional). Opening the form so you can fix each item.`,
        );
        setEditing(target);
        setView('form');
        return;
      }
    }
    store.setStatus.mutate(
      { id, status },
      {
        onSuccess: () =>
          toast.success(
            status === 'closed'
              ? 'Opportunity archived. Removed from public view; applications, contracts, and audit history are preserved.'
              : status === 'active'
                ? 'Opportunity active. It shows to drivers and the public only if the workspace owner profile is complete, including a valid company phone (a company website is optional). Visibility is not verified in team access; ask the workspace owner to check Manage Opportunities.'
                : `Opportunity ${status}`,
          ),
        onError: (e: Error) => toast.error(e.message),
      },
    );
  };

  const confirmDelete = (event: MouseEvent) => {
    event.preventDefault();
    if (!pendingDelete) return;
    const target = pendingDelete;
    store.deleteOpportunity.mutate(target.id, {
      onSuccess: () => {
        toast.success('Opportunity deleted permanently');
        setPendingDelete(null);
      },
      onError: (e: Error) => {
        setPendingDelete(null);
        if (/connected applications|related/i.test(e.message)) setDeleteBlocked(target);
        else toast.error(e.message);
      },
    });
  };

  const oppList = opportunityListState(store.opportunities, oppSearch, oppStatusFilter);
  return (
    <div className="space-y-6 animate-fade-in" data-testid="recruiter-staff-opportunity-manager">
      <Card className="p-6 border-border/60 bg-gradient-to-br from-card via-card to-primary/5">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" onClick={onBack} className="shrink-0" aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="rounded-2xl bg-primary p-3 shadow-primary shrink-0">
            <Briefcase className="h-6 w-6 text-primary-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mb-1">
              Manage Opportunities
            </h1>
            <p className="text-sm text-muted-foreground break-words">
              {companyName ?? 'Recruiter workspace'} · team access
            </p>
          </div>
          {permissions.canCreateOpportunities && (
            <Button
              onClick={() => { setEditing(null); setView('form'); }}
              className="shrink-0"
              data-testid="staff-post-opportunity-cta"
            >
              <Plus className="h-4 w-4" /> Post Opportunity
            </Button>
          )}
        </div>
      </Card>

      <OpportunityListFilters search={oppSearch} setSearch={setOppSearch} statusFilter={oppStatusFilter} setStatusFilter={setOppStatusFilter} total={oppList.filtered.length} activeCount={oppList.active.length} closedCount={oppList.closed.length} />
      {store.isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      ) : store.opportunities.length === 0 ? (
        <Card className="p-10 border-dashed border-border/60 text-center">
          <div className="mx-auto mb-3 inline-flex rounded-2xl bg-muted/40 p-3">
            <Inbox className="h-6 w-6 text-muted-foreground" />
          </div>
          <h3 className="text-base font-bold text-foreground mb-1">No opportunities yet</h3>
        </Card>
      ) : oppList.filtered.length === 0 ? (
        <Card className="p-10 border-dashed border-border/60 text-center"><h3 className="text-base font-bold mb-1">No opportunities match your filters</h3><p className="text-sm text-muted-foreground mb-4">Try clearing search or choosing another status.</p><Button variant="outline" onClick={() => { setOppSearch(''); setOppStatusFilter('any'); }}>Clear filters</Button></Card>
      ) : (
        <div className="space-y-6">
          <ShowMoreList items={oppList.active} resetKey={`${oppSearch}|${oppStatusFilter}`} label="active opportunities" renderItem={(o) => (
            <OpportunityRow key={o.id} o={o} onEdit={() => { setEditing(o); setView('form'); }} onPause={() => handleStatus(o.id, 'paused')} onActivate={() => handleStatus(o.id, 'active')} onClose={() => handleStatus(o.id, 'closed')} onDelete={() => setPendingDelete(o)} busy={busy} canActivate={permissions.canChangeOpportunityStatus} publicationContext={publicationContext.context} canEdit={permissions.canEditOpportunities} canChangeStatus={permissions.canChangeOpportunityStatus} canDeletePermission={permissions.canDeleteOpportunities} staffView />
          )} />
          <ClosedArchiveSection title="Closed opportunities" items={oppList.closed} statusLabels={OPPORTUNITY_STATUS_LABELS} forceOpen={['closed','removed'].includes(oppStatusFilter)} resetKey={`${oppSearch}|${oppStatusFilter}`} testId="staff-opportunity-closed-archive" renderItem={(o) => (
            <OpportunityRow key={o.id} o={o} onEdit={() => { setEditing(o); setView('form'); }} onPause={() => handleStatus(o.id, 'paused')} onActivate={() => handleStatus(o.id, 'active')} onClose={() => handleStatus(o.id, 'closed')} onDelete={() => setPendingDelete(o)} busy={busy} canActivate={permissions.canChangeOpportunityStatus} publicationContext={publicationContext.context} canEdit={permissions.canEditOpportunities} canChangeStatus={permissions.canChangeOpportunityStatus} canDeletePermission={permissions.canDeleteOpportunities} staffView />
          )} />
        </div>
      )}

      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open && !deletionPending) setPendingDelete(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete opportunity permanently?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>
                  {`You are about to permanently delete "${pendingDelete?.title ?? ''}" at ${pendingDelete?.company_name ?? ''}.`}
                </p>
                <p>This cannot be undone. Permanent delete only succeeds when there are no connected applications, referrals, offers, contracts, or reports. If records are connected, archive instead: the listing leaves public view and the history is preserved.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletionPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              data-testid="confirm-delete-opportunity"
              disabled={deletionPending}
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <AlertDialog open={deleteBlocked !== null} onOpenChange={(open) => { if (!open) setDeleteBlocked(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive this opportunity instead</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleteBlocked?.title}” has connected records, so permanent delete is blocked to protect applications, contracts, referrals, offers, reports, and audit history. Archiving removes it from public view and keeps those records available in the closed archive.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep as is</AlertDialogCancel>
            <AlertDialogAction onClick={() => { if (deleteBlocked) { handleStatus(deleteBlocked.id, 'closed'); setOppStatusFilter('closed'); } setDeleteBlocked(null); }}>
              Archive listing
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
