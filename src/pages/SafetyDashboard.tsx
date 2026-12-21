import { Suspense, useMemo, useState } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { useNavigate } from 'react-router-dom';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, ArrowLeftRight, CalendarClock, Check, ChevronLeft, ChevronRight, ClipboardList, FileWarning, FolderOpen, LogOut, RefreshCw, Search, ShieldCheck, SlidersHorizontal, Sparkles, Truck, Users, X } from 'lucide-react';
import { MobileBottomNav, SignedInMobileNav, openGuidedHelpOrGuide } from '@/components/layout/MobileBottomNav';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AppShell } from '@/components/layout/AppShell';
import { PendingInvitations } from '@/components/invites/PendingInvitations';
import { BrandedLoading } from '@/components/layout/BrandedLoading';
import SEOHead from '@/components/SEOHead';
import { OnboardingChecklistCard } from '@/components/OnboardingChecklistCard';
import { useAuth } from '@/hooks/useAuth';
import { useViewMode } from '@/hooks/useViewMode';
import { useRecruiterProfile } from '@/hooks/opportunities/useRecruiterProfile';
import { dispatchRpc, useDispatchWorkspace } from '@/hooks/useDispatchWorkspace';
const SafetyFleetAssets = lazyWithRetry(() => import('@/components/safety/SafetyFleetAssets').then((m) => ({ default: m.SafetyFleetAssets })), 'SafetyFleetAssets');
import { WorkspaceTabBar, TabPanel, useWorkspaceTab } from '@/components/layout/WorkspaceTabs';
import { SafetyDriverExpiry, SafetyIncidents, SafetyCancelNotes } from '@/components/safety/SafetyRecords';
import { supabase } from '@/integrations/supabase/client';
import { FeedbackButton } from '@/components/FeedbackButton';
import { localDispatchDate, validDeliveryDate, type DispatchLoad } from '@/lib/dispatchWorkspace';

/**
 * Fix Batch 2: safety home. The safety preset (view + status + alerts, no
 * dispatch, no pay) finally has its own route instead of living only as a
 * permission map inside the carrier shell. This page never renders pay,
 * settlements, or rates, even though the shared dispatch read returns them
 * for dispatcher roles: safety fields are picked explicitly below.
 */
export function SafetySkeleton() {
  return (
    <div className="space-y-5" role="status" aria-busy="true" aria-label="Loading safety workspace" data-testid="safety-skeleton">
      <div className="space-y-2">
        <div className="h-4 w-36 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        <div className="h-8 w-72 max-w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
        <div className="h-4 w-96 max-w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
      </div>
      {[0, 1, 2].map((i) => (
        <div key={i} className="premium-card space-y-3 p-5">
          <div className="h-5 w-48 animate-pulse rounded bg-muted motion-reduce:animate-none" />
          <div className="h-4 w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        </div>
      ))}
      <span className="sr-only">Loading safety workspace</span>
    </div>
  );
}

function SafetyWorkspace({ recruiterId, companyName }: { recruiterId: string; companyName: string }) {
  // Fleet scale: server pagination (25/page) + status/driver filters.
  const [offset, setOffset] = useState(0);
  const [statusFilter, setStatusFilter] = useState('');
  const [driverFilter, setDriverFilter] = useState('');
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<'exceptions' | 'pickup' | 'driver'>('exceptions');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const query = useMemo(
    () => ({ relationship: driverFilter, bucket: 'active' as const, status: statusFilter, offset, date: localDispatchDate(), driverOffset: 0 }),
    [driverFilter, statusFilter, offset],
  );
  const workspace = useDispatchWorkspace(recruiterId, query);
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<{ loadId: string; status: 'completed' | 'cancelled' } | null>(null);
  const [deliveryDates, setDeliveryDates] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [cancelReason,setCancelReason]=useState('');
  const safetyTabs=[{value:'today',label:'Today'},{value:'loads',label:'Loads'},{value:'drivers',label:'Drivers'},{value:'fleet',label:'Fleet & Docs'},{value:'incidents',label:'Incidents'},{value:'more',label:'More'}];
  const {active:tab,setActive:setTab}=useWorkspaceTab(safetyTabs,'today');

  const allLoads = workspace.page?.loads ?? [];
  const today0 = localDispatchDate();
  const isException = (l: DispatchLoad) =>
    l.driver_response_status === 'pending' || (l.status === 'pending' && l.load_date < today0);
  const loads = allLoads
    .filter((l) => {
      const q = search.trim().toLowerCase();
      return !q || [l.load_reference, l.display_name, l.pickup_location, l.dropoff_location]
        .some((v) => (v ?? '').toLowerCase().includes(q));
    })
    .sort((a, b) =>
      sortMode === 'exceptions'
        ? Number(isException(b)) - Number(isException(a)) || a.load_date.localeCompare(b.load_date)
        : sortMode === 'driver'
          ? a.display_name.localeCompare(b.display_name)
          : a.load_date.localeCompare(b.load_date),
    );
  const today = localDispatchDate();
  const awaitingAccept = loads.filter((l) => l.driver_response_status === 'pending');
  const pastPickup = loads.filter((l) => l.status === 'pending' && l.load_date < today);
  const alerts = [
    ...awaitingAccept.map((l) => ({ load: l, reason: 'Driver has not accepted yet' })),
    ...pastPickup
      .filter((l) => l.driver_response_status !== 'pending')
      .map((l) => ({ load: l, reason: 'Pickup date passed and load is still pending' })),
  ];

  async function updateStatus(load: DispatchLoad, status: 'completed' | 'cancelled') {
    if (!workspace.verified || !workspace.permissions.status || busyId) return;
    const delivery = deliveryDates[load.id] ?? today;
    if (status === 'completed' && !validDeliveryDate(delivery, load.load_date)) {
      setFeedback('Enter the actual delivery date, no earlier than pickup and not in the future.');
      return;
    }
    setBusyId(load.id);
    setFeedback(null);
    const result = await dispatchRpc('dispatch_mini_status', {
      _recruiter_id: recruiterId,
      _relationship_id: load.relationship_id,
      _load_id: load.id,
      _expected_status: load.status,
      _new_status: status,
      _actual_delivery_date: status === 'completed' ? delivery : null,
      _local_today: today,
      _idempotency_key: `safety-${load.id}-${status}-${delivery}`,
    });
    setBusyId(null);
    if (result.error || !(result.data as { id?: string } | null)?.id) {
      setFeedback('Status was not confirmed. Refresh and try again; no success is assumed.');
    } else {
      if(status==='cancelled'){ const note=await (supabase as any).rpc('record_safety_cancel_note',{_recruiter_id:recruiterId,_load_id:load.id,_reason:cancelReason.trim()}); if(note.error){setFeedback(`Cancellation confirmed, but the reason note was not saved. Your reason is kept below: ${cancelReason.trim()}`);}else{setFeedback(`Cancellation confirmed. Reason saved: ${cancelReason.trim()}`);setCancelReason('');} } else setFeedback('Delivery confirmed.');
    }
    void workspace.refresh(true);
  }

  if (workspace.loading && !workspace.page) return <><SafetySkeleton /><SignedInMobileNav /></>;
  if (workspace.error) {
    return (
      <div role="alert" className="premium-card space-y-3 p-5">
        <h1 className="text-xl font-bold">Safety workspace unavailable</h1>
        <p className="text-sm text-muted-foreground">{workspace.error}</p>
        <Button variant="outline" className="min-h-11" onClick={() => void workspace.refresh()}>Try again</Button>
      </div>
    );
  }
  if (!workspace.permissions.view) {
    return (
      <div role="alert" className="premium-card space-y-2 p-5">
        <h1 className="text-xl font-bold">Safety access required</h1>
        <p className="text-sm text-muted-foreground">
          Your company owner controls safety access: view loads, update status, and get alerts.
          Safety access never includes dispatching loads or editing pay.
        </p>
        <SignedInMobileNav />
      </div>
    );
  }

  return (
    <div className="space-y-3 lg:space-y-5" data-testid="safety-home" data-mobile-role-home="safety">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold nav-active-label">Safety workspace</p>
          <h1 className="break-words text-2xl font-black">Which loads need follow-up?</h1>
          <p className="text-sm font-semibold">{companyName}</p>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            Alerts and expiry first, then loads. <span className="hidden lg:inline">Watch active loads, follow up on alerts, and update status. </span>Pay and settlements are not shown here and cannot be edited from safety access.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Fix Batch 5: the primary is a real queue or an honest empty
              state. With nothing waiting, Refresh is the only action. */}
          {alerts.length > 0 ? (
            <Button className="min-h-11" data-testid="safety-primary-action" onClick={() => {
              setTab('loads'); requestAnimationFrame(()=>document.getElementById(`safety-load-${alerts[0].load.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
            }}>
              Review {alerts.length} alert{alerts.length === 1 ? '' : 's'} on this page
            </Button>
          ) : loads.length === 0 ? (
            <Button className="min-h-11" data-testid="safety-primary-action" onClick={() => void workspace.refresh()} disabled={workspace.loading}>
              <RefreshCw className={`h-4 w-4 ${workspace.loading ? 'animate-spin motion-reduce:animate-none' : ''}`} /> Check for loads
            </Button>
          ) : null}
          <FeedbackButton source={{ role: 'safety', workspaceId: recruiterId, companyName }} />
          {(alerts.length > 0 || loads.length > 0) && (
            <Button variant="outline" className="min-h-11" onClick={() => void workspace.refresh()} disabled={workspace.loading}>
              <RefreshCw className={`h-4 w-4 ${workspace.loading ? 'animate-spin motion-reduce:animate-none' : ''}`} /> Refresh
            </Button>
          )}
        </div>
      </header>

      <WorkspaceTabBar tabs={safetyTabs.map(t=>t.value==='today'?{...t,badge:alerts.length}:t)} active={tab} onChange={setTab} label="Safety sections" className="hidden lg:block" />
      {/* Phone bottom nav: Today/Loads/Drivers + More. Fleet, incidents,
          and setup live in More. Drivers stays expiry dates only. */}
      <MobileBottomNav
        label="Safety"
        items={[
          { id: 'today', label: 'Today', icon: CalendarClock, badge: alerts.length, active: tab === 'today', onClick: () => setTab('today') },
          { id: 'loads', label: 'Loads', icon: Truck, active: tab === 'loads', onClick: () => setTab('loads') },
          { id: 'drivers', label: 'Drivers', icon: Users, active: tab === 'drivers', onClick: () => setTab('drivers') },
        ]}
        moreActive={['fleet', 'incidents', 'more'].includes(tab)}
        moreItems={[
          { label: 'Fleet & Docs', icon: FolderOpen, active: tab === 'fleet', onClick: () => setTab('fleet') },
          { label: 'Incidents', icon: FileWarning, active: tab === 'incidents', onClick: () => setTab('incidents') },
          { label: 'Safety setup', icon: ClipboardList, active: tab === 'more', onClick: () => setTab('more') },
          { label: 'Back to Recruiter', icon: ArrowLeft, onClick: () => navigate('/dashboard') },
          { label: 'Switch Workspace', icon: ArrowLeftRight, description: 'Choose a different workspace on this account.', onClick: () => navigate('/start') },
          { label: 'Guided Help', icon: Sparkles, description: 'Step-by-step help. Free.', onClick: () => openGuidedHelpOrGuide(navigate) },
          { label: 'Sign Out', icon: LogOut, onClick: () => void signOut() },
        ]}
      />
      {feedback && <p role="status" className="premium-card p-4 text-sm font-semibold">{feedback}</p>}

      {tab==='today' && <section id="safety-alerts" aria-label="Safety alerts" className="premium-card space-y-3 p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <AlertTriangle className="h-5 w-5 text-primary" /> Alerts on this page ({alerts.length})
        </h2>
        <p className="text-xs text-muted-foreground">
          Page scope only: these alerts come from the loads shown below, after search and
          filters. They are not a full company queue.
        </p>
        {alerts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No alerts on this page. This list only covers the loads shown below, after
            your search and filters. Check the next page for more loads. Private Telegram
            safety alerts follow your notification preferences.
          </p>
        ) : (
          alerts.map(({ load, reason }) => (
            <button key={`${load.id}-${reason}`} type="button" data-testid="safety-alert-row"
              className="block min-h-11 w-full rounded-xl border border-border/60 p-3 text-left hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              onClick={() => {setTab('loads'); requestAnimationFrame(()=>document.getElementById(`safety-load-${load.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));}}>
              <p className="text-sm font-bold">{load.load_reference || 'Reference not supplied'} · {load.display_name}</p>
              <p className="text-sm text-muted-foreground">{reason}. {load.pickup_location} to {load.dropoff_location}. Tap to open this load.</p>
            </button>
          ))
        )}
      </section>}
      {tab==='today' && <button type="button" data-testid="safety-expiry-door" onClick={() => setTab('drivers')}
        className="premium-card flex min-h-11 w-full flex-wrap items-center justify-between gap-2 p-4 text-left hover:border-primary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
        <span className="text-sm font-bold">Driver expiry dates</span>
        <span className="text-sm text-muted-foreground">CDL, medical, and annual review expiry. Dates and status only.</span>
      </button>}

      {tab==='loads' && <section aria-label="Fleet controls" className="space-y-3">
        {/* Dec 21, 2026 role-first: one search field and one Filter button.
            Sort, status, and driver collapse behind Filter on phone and
            desktop alike; active filters stay visible as removable chips
            so the first screen is loads, not controls. */}
        <div className="flex gap-2">
          <div className="relative min-w-0 flex-1">
            <Label htmlFor="safety-search" className="sr-only">Search this page</Label>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input id="safety-search" className="min-h-11 pl-9" placeholder="Search load ref, driver, city…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button type="button" variant="outline" className="min-h-11 shrink-0" aria-expanded={filtersOpen} aria-controls="safety-filter-panel" data-testid="safety-filter-button" onClick={() => setFiltersOpen((o) => !o)}>
            <SlidersHorizontal className="h-4 w-4" /> Filter
            {(sortMode !== 'exceptions' || statusFilter || driverFilter) && (
              <span className="rounded-full bg-primary px-1.5 text-xs font-bold text-primary-foreground">
                {[sortMode !== 'exceptions', !!statusFilter, !!driverFilter].filter(Boolean).length}
              </span>
            )}
          </Button>
        </div>
        {(sortMode !== 'exceptions' || statusFilter || driverFilter) && (
          <div className="flex flex-wrap gap-2" aria-label="Active filters">
            {sortMode !== 'exceptions' && (
              <button type="button" data-testid="safety-filter-chip" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/50 px-3 text-sm font-semibold" onClick={() => setSortMode('exceptions')}>
                Sort: {sortMode === 'pickup' ? 'Pickup date' : 'Driver name'} <X className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Remove sort filter</span>
              </button>
            )}
            {statusFilter && (
              <button type="button" data-testid="safety-filter-chip" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/50 px-3 text-sm font-semibold capitalize" onClick={() => { setStatusFilter(''); setOffset(0); }}>
                Status: {statusFilter.replace('_', ' ')} <X className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Remove status filter</span>
              </button>
            )}
            {driverFilter && (
              <button type="button" data-testid="safety-filter-chip" className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-primary/50 px-3 text-sm font-semibold" onClick={() => { setDriverFilter(''); setOffset(0); }}>
                Driver: {(workspace.page?.drivers ?? []).find((d) => d.relationship_id === driverFilter)?.display_name ?? 'Selected driver'} <X className="h-4 w-4" aria-hidden="true" /><span className="sr-only">Remove driver filter</span>
              </button>
            )}
          </div>
        )}
        {filtersOpen && (
          <div id="safety-filter-panel" className="premium-card grid gap-3 p-4 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="safety-sort">Sort</Label>
              <select id="safety-sort" className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm" value={sortMode} onChange={(e) => setSortMode(e.target.value as typeof sortMode)}>
                <option value="exceptions">Exceptions first</option>
                <option value="pickup">Pickup date</option>
                <option value="driver">Driver name</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="safety-status">Status</Label>
              <select id="safety-status" className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setOffset(0); }}>
                <option value="">All active</option>
                <option value="pending">Pending</option>
                <option value="en_route">En route</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="safety-driver">Driver</Label>
              <select id="safety-driver" className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm" value={driverFilter} onChange={(e) => { setDriverFilter(e.target.value); setOffset(0); }}>
                <option value="">All connected drivers ({workspace.page?.driver_total ?? 0})</option>
                {(workspace.page?.drivers ?? []).map((d) => (
                  <option key={d.relationship_id} value={d.relationship_id}>{d.display_name}</option>
                ))}
              </select>
            </div>
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Showing {loads.length} of {workspace.page?.total ?? 0} active loads · page {Math.floor(offset / 25) + 1}.
          Truck, trailer, and document-expiry records are in Fleet &amp; Docs. No pay is shown here.
        </p>
      </section>}

      {tab==='fleet' && <>{/* Fleet records are safety records. Write follows the safety status grant, not dispatch create. */}
      <Suspense fallback={<div className="premium-card h-32 animate-pulse motion-reduce:animate-none" aria-label="Loading fleet records" />}>
        <SafetyFleetAssets recruiterId={recruiterId} canWrite={workspace.permissions.status} />
      </Suspense></>}
      {tab==='drivers' && <SafetyDriverExpiry recruiterId={recruiterId} canWrite={workspace.permissions.status} />}
      {tab==='incidents' && <><SafetyIncidents recruiterId={recruiterId} canWrite={workspace.permissions.status} /><SafetyCancelNotes recruiterId={recruiterId} /></>}

      {tab==='loads' && <section aria-label="Active loads" className="space-y-3">
        <h2 className="text-lg font-bold">Active loads ({workspace.page?.total ?? loads.length})</h2>
        {loads.length === 0 ? (
          <div className="premium-card p-6 text-center">
            <Truck className="mx-auto mb-3 h-7 w-7 text-muted-foreground" />
            <p className="font-semibold">No active loads right now.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              When dispatch assigns a load to a connected driver, it appears here with its status.
            </p>
          </div>
        ) : (
          loads.map((load, loadIndex) => (
            <article key={load.id} id={`safety-load-${load.id}`} className="premium-card scroll-mt-24 space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Load reference</p>
                  <h3 className="break-words text-lg font-bold">{load.load_reference || 'Reference not supplied'}</h3>
                  <p className="text-sm font-medium">{load.display_name}</p>
                </div>
                <span className="rounded-full border border-border/60 px-2.5 py-1 text-xs font-bold capitalize">
                  {load.status.replace('_', ' ')}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">
                Pickup {load.pickup_location} on {load.load_date}. Delivery {load.dropoff_location}
                {load.dropoff_date ? `, scheduled ${load.dropoff_date}` : ''}.
              </p>
              {load.driver_response_status && (
                <p className="text-xs font-semibold">
                  Driver response: {load.driver_response_status === 'pending' ? 'Awaiting accept' : load.driver_response_status}
                </p>
              )}
              {workspace.permissions.status && ['pending', 'en_route'].includes(load.status) && (
                <div className="space-y-2">
                  <div className="space-y-1">
                    <Label htmlFor={`safety-delivery-${load.id}`}>Actual delivery date</Label>
                    <Input
                      id={`safety-delivery-${load.id}`}
                      type="date"
                      min={load.load_date}
                      max={today}
                      value={deliveryDates[load.id] ?? today}
                      onChange={(e) => setDeliveryDates((d) => ({ ...d, [load.id]: e.target.value }))}
                    />
                  </div>
                  {confirming?.loadId === load.id ? (
                    <div className="space-y-2 rounded-xl border border-primary/30 p-3" role="group" aria-label="Confirm status change">
                      <p className="text-sm font-semibold">
                        {confirming.status === 'completed'
                          ? `Confirm delivery on ${deliveryDates[load.id] ?? today}?`
                          : 'Confirm cancelling this load? A reason is required.'}
                      </p>
                      {confirming.status==='cancelled' && <Input aria-label="Cancellation reason" placeholder="Reason for cancelling" className="min-h-12" value={cancelReason} onChange={e=>setCancelReason(e.target.value)} />}
                      <div className="flex flex-wrap gap-2">
                        <Button className="min-h-11 flex-1" disabled={busyId === load.id || (confirming.status==='cancelled' && cancelReason.trim().length<3)}
                          onClick={() => { const st = confirming.status; setConfirming(null); void updateStatus(load, st); }}>
                          <Check className="h-4 w-4" /> Yes, confirm
                        </Button>
                        <Button variant="outline" className="min-h-11 flex-1" onClick={() => setConfirming(null)}>
                          Go back
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button variant={loadIndex === 0 && alerts.length === 0 ? 'default' : 'outline'} className="min-h-11 flex-1" disabled={busyId === load.id} onClick={() => setConfirming({ loadId: load.id, status: 'completed' })}>
                        <Check className="h-4 w-4" /> Mark delivered
                      </Button>
                      <Button variant="outline" className="min-h-11 flex-1" disabled={busyId === load.id} onClick={() => setConfirming({ loadId: load.id, status: 'cancelled' })}>
                        <X className="h-4 w-4" /> Cancel load
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </article>
          ))
        )}
        <div className="flex items-center justify-between gap-2">
          <Button variant="outline" className="min-h-11" disabled={offset === 0 || workspace.loading} onClick={() => setOffset(Math.max(0, offset - 25))}>
            <ChevronLeft className="h-4 w-4" /> Previous
          </Button>
          <span className="text-xs text-muted-foreground">Page {Math.floor(offset / 25) + 1}</span>
          <Button variant="outline" className="min-h-11" disabled={offset + 25 >= (workspace.page?.total ?? 0) || workspace.loading} onClick={() => setOffset(offset + 25)}>
            Next <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </section>}

      {tab==='more' && <OnboardingChecklistCard
        title="Safety setup checklist"
        testId="safety-onboarding-checklist"
        items={[
          { key: 'access', label: 'Safety access is active for this company', done: workspace.permissions.view },
          { key: 'status', label: 'You can update load status', done: workspace.permissions.status },
          { key: 'loads', label: 'Active loads are visible below', done: loads.length > 0 },
          { key: 'alerts', label: 'Check your notification preferences for load alerts', done: false, optional: true, actionLabel: 'Notification settings', onAction: () => navigate('/dashboard?page=settings#settings-notifications') },
        ]}
      />}

    </div>
  );
}

function OwnerSafety() {
  const { profile, isLoading } = useRecruiterProfile();
  if (isLoading) return <BrandedLoading label="Loading company" />;
  if (!profile?.id) {
    return (
      <div role="alert" className="premium-card space-y-2 p-5">
        <h1 className="text-xl font-bold">Company workspace not verified</h1>
        <p className="text-sm text-muted-foreground">Return to your workspace and check your recruiter setup.</p>
      </div>
    );
  }
  return <SafetyWorkspace key={profile.id} recruiterId={profile.id} companyName={profile.company_name ?? 'Your company'} />;
}

export default function SafetyDashboard() {
  const { user } = useAuth();
  const access = useViewMode();
  let content: React.ReactNode;
  if (access.isLoading) content = <SafetySkeleton />;
  else if (access.recruiterAccessKind === 'capability' && access.recruiterCapabilityStatus === 'active' && access.recruiterOperationsAllowed) {
    content = <OwnerSafety key={user?.id} />;
  } else if (access.staffLoading) content = <BrandedLoading label="Checking team access" />;
  else if (access.staffSelectionRequired) {
    content = (
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">Choose your safety workspace</h1>
        {access.staffWorkspaces.map((workspace) => (
          <Button key={workspace.membershipId} variant="outline" className="min-h-11 w-full whitespace-normal" onClick={() => access.selectStaffWorkspace(workspace.recruiterId)}>
            {workspace.companyName}
          </Button>
        ))}
      </div>
    );
  } else if (access.recruiterAccessKind === 'staff' && access.selectedStaffWorkspace) {
    const workspace = access.selectedStaffWorkspace;
    content = (
      <>
        <SafetyWorkspace key={workspace.membershipId} recruiterId={workspace.recruiterId} companyName={workspace.companyName} />
        {access.staffWorkspaces.length > 1 && (
          <Button variant="outline" className="mt-4 min-h-11" onClick={access.clearStaffWorkspaceSelection}>
            Change company workspace
          </Button>
        )}
      </>
    );
  } else {
    content = (
      <div className="premium-card space-y-2 p-5">
        <h1 className="flex items-center gap-2 text-xl font-bold">
          <ShieldCheck className="h-5 w-5 text-primary" /> No safety workspace connected
        </h1>
        <p className="text-sm text-muted-foreground">
          If your company owner already invited this exact email, the invitation appears below under Pending invitations and in your email. Otherwise ask them to invite you as a team member with the Safety preset:
          view loads, update status, and get alerts. Safety access never includes
          dispatching loads or editing pay or settlements.
        </p>
      </div>
    );
  }
  const scopedNav =
    (access.recruiterAccessKind === 'capability' && access.recruiterCapabilityStatus === 'active' && access.recruiterOperationsAllowed) ||
    (access.recruiterAccessKind === 'staff' && !!access.selectedStaffWorkspace);
  return (
    // SafetyWorkspace renders its own bottom nav; the empty fragment keeps
    // AppShell bottom clearance. Other states get the generic nav.
    <AppShell mobileNav={scopedNav && !access.isLoading ? <></> : <SignedInMobileNav />}>
      <main className="mx-auto w-full min-w-0 max-w-5xl space-y-3 px-4 py-4 lg:space-y-6 lg:py-6">
        <SEOHead title="Safety | HaulTrackerPro" description="Your company safety workspace." path="/safety" noindex />
        <div className="hidden flex-wrap gap-2 lg:flex">
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/dashboard">Back to Recruiter</Link>
          </Button>
          <Button asChild variant="ghost" className="min-h-11">
            <Link to="/start">Switch workspace</Link>
          </Button>
        </div>
        {content}
        {/* Dec 21, 2026 role-first: alerts first; invitations sit below
            the work, never before it. */}
        <PendingInvitations onAccepted={() => window.location.reload()} />
      </main>
    </AppShell>
  );
}
