import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/use-toast';
import { acceptPendingAssistantInvite, enableDriverTools, ASSISTANT_ACCEPT_CONSENT } from '@/lib/assistantAccept';
import { AppShell } from '@/components/layout/AppShell';
import { PageNav } from '@/components/layout/PageNav';
import { useActingContext } from '@/hooks/useActingContext';
import { useAuth } from '@/hooks/useAuth';
import { useViewMode } from '@/hooks/useViewMode';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import {
  Users,
  ArrowRight,
  ShieldCheck,
  Inbox,
  Truck,
  DollarSign,
  Fuel,
  BarChart3,
  Settings2,
  LayoutDashboard,
  Building2,
  ArrowLeftRight,
  Lock,
  Search,
  History,
  MailCheck,
  CircleCheck,
  Landmark,
} from 'lucide-react';
import {
  firstAllowedAssistantPage,
  hasPerm,
  type AssistantPermissionKey,
} from '@/lib/assistantPermissions';
import {
  useMyAssistantAuditPage,
  useMyPendingAssistantInvites,
  formatAuditAction,
} from '@/hooks/useAssistantAudit';
import { ActivityPagedList } from '@/components/assistants/ActivityPagedList';
import { useMyAgency } from '@/hooks/useAgency';
import { ASSISTANT_AGENCY_PLANS } from '@/lib/agencyPlans';
import { MyProfessionalProfileCard } from '@/components/profiles/ProfessionalProfileCard';
import { LiveAssistantWorkQueue } from '@/components/LockedBatchCPanels';
import { OnboardingChecklistCard } from '@/components/OnboardingChecklistCard';
import { openHaulTrackerAssistant } from '@/components/assistant/HaulTrackerAssistantLauncher';
import { PendingInvitations } from '@/components/invites/PendingInvitations';
import { FeedbackButton } from '@/components/FeedbackButton';
import { MobileBottomNav, openGuidedHelpOrGuide } from '@/components/layout/MobileBottomNav';
import { WorkspaceTabBar, useWorkspaceTab } from '@/components/layout/WorkspaceTabs';
import { BookOpen, LogOut, Sparkles, UserRound } from 'lucide-react';

/** Plain words a driver and assistant both understand. Server keys unchanged. */
export const PLAIN_PERMISSION_LABELS: Record<AssistantPermissionKey, string> = {
  view_loads: 'See loads',
  manage_loads: 'Add and edit loads',
  manage_expenses: 'Add and edit expenses',
  manage_fuel: 'Add and edit fuel',
  view_reports: 'See reports',
  export_reports: 'Download reports',
  view_dashboard: 'See dashboard numbers',
  manage_settings_limited: 'Change a few settings',
  settlements_view: 'See settlements',
  settlements_manage: 'Work on settlements',
  settlements_finalize: 'Finish settlements',
};

function grantedKeys(perms: Record<string, boolean> | null | undefined): AssistantPermissionKey[] {
  return (Object.keys(PLAIN_PERMISSION_LABELS) as AssistantPermissionKey[]).filter(
    (k) => perms?.[k] === true,
  );
}

function PermissionChips({ perms }: { perms: Record<string, boolean> | null | undefined }) {
  const keys = grantedKeys(perms);
  if (keys.length === 0) {
    return <p className="text-sm text-muted-foreground">No areas opened yet. The driver chooses what you can see.</p>;
  }
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="What you can do">
      {keys.map((k) => (
        <li key={k}>
          <Badge variant="outline" className="min-h-7 text-xs font-medium">
            <CircleCheck className="mr-1 h-3.5 w-3.5 text-primary" aria-hidden />
            {PLAIN_PERMISSION_LABELS[k]}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export default function AssistantDashboard() {
  const { user, signOut } = useAuth();
  const assistantTabs = [{ value: 'drivers', label: 'Drivers' }, { value: 'activity', label: 'Activity' }, { value: 'more', label: 'More' }];
  const { active: tab, setActive: setTab } = useWorkspaceTab(assistantTabs, 'drivers');
  const {
    managedDrivers,
    isLoadingManagedDrivers,
    isErrorManagedDrivers,
    refetchManagedDrivers,
    beginActingAs,
  } = useActingContext();
  const { driverWorkspaceAllowed, isLoading: workspaceLoading, setViewMode } = useViewMode();
  const navigate = useNavigate();
  const invitesQuery = useMyPendingAssistantInvites();
  const { data: invites, refetch: refetchInvites, isFetching: invitesFetching } = invitesQuery;
  const [activityPage,setActivityPage]=useState(1); const [activityEntity,setActivityEntity]=useState(""); const [activityDays,setActivityDays]=useState(0); const [activityPerson,setActivityPerson]=useState(""); const activityQuery = useMyAssistantAuditPage(activityPage,activityEntity,activityDays,activityPerson);
  const activity = activityQuery.data?.rows; const activityTotal = activityQuery.data?.total ?? 0;
  const { data: agency } = useMyAgency();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [enablingTools, setEnablingTools] = useState(false);
  const [driverSearch, setDriverSearch] = useState('');

  async function acceptPending(id: string) {
    setAcceptingId(id);
    try {
      await acceptPendingAssistantInvite(id);
      await qc.invalidateQueries({ queryKey: ['managed-drivers'] });
      await qc.invalidateQueries({ queryKey: ['my-pending-assistant-invites'] });
      await qc.invalidateQueries({ queryKey: ['user-capabilities'] });
      toast({ title: 'Invitation accepted', description: 'That driver now shows under My drivers. Open their card to start helping.' });
    } catch (e: any) {
      const message = String(e?.message ?? '');
      const needsAgency =
        /one driver free|three|3 free|4th|fourth|Multiple driver clients|paid Agency|Agency Starter|direct assistant.*limit|free.*limit/i.test(message);
      toast({
        title: 'Could not accept here',
        description: needsAgency
          ? 'You already help 3 drivers for free. A 4th driver needs Agency Starter ($29/month, up to 10 clients). Create an agency below, then accept again.'
          : (e?.message ?? 'Open the invite link from your email instead.'),
        variant: 'destructive',
      });
    } finally {
      setAcceptingId(null);
    }
  }

  async function turnOnDriverTools() {
    setEnablingTools(true);
    const ok = await enableDriverTools();
    await qc.invalidateQueries({ queryKey: ['user-capabilities'] });
    setEnablingTools(false);
    toast(ok
      ? { title: 'Driver tools are on', description: 'Start managing is unlocked.' }
      : { title: 'Could not turn on Driver tools', description: 'Try Switch Workspace and choose Enable Driver tools.', variant: 'destructive' });
  }

  const canEnterDriver = !workspaceLoading && driverWorkspaceAllowed;

  function enter(driverUserId: string, path: string) {
    if (!canEnterDriver) return;
    setViewMode('driver');
    beginActingAs(driverUserId);
    navigate(path);
  }

  const visibleDrivers = useMemo(() => {
    const q = driverSearch.trim().toLowerCase();
    if (!q) return managedDrivers;
    return managedDrivers.filter((d) =>
      `${d.driver_name ?? ''} ${d.driver_email}`.toLowerCase().includes(q),
    );
  }, [managedDrivers, driverSearch]);

  if (!user) {
    return (
      <AppShell>
        <div className="container mx-auto px-4 py-8">
          <p>Please sign in to view your assistant dashboard.</p>
        </div>
      </AppShell>
    );
  }

  const pendingCount = invites?.length ?? 0;
  const activeCount = managedDrivers.length;
  const freeDriverLimit = ASSISTANT_AGENCY_PLANS.assistant_free.limits.activeClientLimit ?? 3;
  const starterPlan = ASSISTANT_AGENCY_PLANS.agency_starter;
  const atFreeLimit = !agency && activeCount >= freeDriverLimit;
  const summaryLoading = isLoadingManagedDrivers || invitesQuery.isLoading;
  const summaryError = !summaryLoading && (isErrorManagedDrivers || invitesQuery.isError);
  const verdict = summaryLoading
    ? 'Loading the drivers who approved you.'
    : summaryError
      ? 'Your drivers and invitations could not be verified. This does not mean access was removed; try again below.'
    : pendingCount > 0
      ? `${pendingCount} invitation${pendingCount === 1 ? '' : 's'} waiting for your answer. Nothing is shared until you accept.`
      : activeCount > 0
        ? `You help ${activeCount} driver${activeCount === 1 ? '' : 's'}. Pick a driver below to open their workspace.`
        : 'No driver has approved you yet. When one invites you, the invitation shows up here first.';

  return (
    <AppShell mobileNav={<></>}>
    <div className="container mx-auto max-w-6xl px-4 py-4 lg:py-6 space-y-4 lg:space-y-6">
      <PageNav home={{ label: 'Assistant', to: '/assistant' }} trail={[{ label: 'My drivers' }]} />

      {/* Verdict first: what this page is, in plain words. */}
      <header data-mobile-role-home="assistant" className="premium-card space-y-3 p-4 lg:space-y-4 lg:p-5 sm:p-6">
        <div className="space-y-2">
          <p className="text-sm font-semibold text-primary">Assistant Access Center · My drivers home</p>
          <h1 className="text-2xl font-black tracking-tight lg:text-3xl">Who needs your help today?</h1>
          <p className="max-w-3xl text-base text-muted-foreground" role="status">{verdict}</p>
        </div>
        <ol className="hidden gap-2 text-sm sm:grid-cols-3 lg:grid">
          {[
            '1. A driver invites you. You accept here.',
            '2. Open that driver. You only see what they allowed.',
            '3. Do the paperwork. Changes save to their account.',
          ].map((step) => (
            <li key={step} className="rounded-xl border bg-background/60 px-3 py-2.5 font-medium">{step}</li>
          ))}
        </ol>
        <ul className="hidden flex-wrap gap-2 text-xs font-medium lg:flex" aria-label="Your limits">
          <li className="inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3"><ShieldCheck className="h-4 w-4 text-primary" aria-hidden /> Only drivers who approved you</li>
          <li className="inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3"><Lock className="h-4 w-4 text-primary" aria-hidden /> Billing and account settings stay private</li>
          <li className="inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3"><Users className="h-4 w-4 text-primary" aria-hidden /> Driver can remove you anytime</li>
        </ul>
        <div><FeedbackButton source={{ role: 'assistant', workspaceId: agency?.id ?? null, companyName: agency?.name ?? null }} /></div>
      </header>

      <WorkspaceTabBar tabs={assistantTabs.map((t) => t.value === 'drivers' ? { ...t, badge: pendingCount } : t)} active={tab} onChange={setTab} label="Assistant sections" className="hidden lg:block" />
      <MobileBottomNav
        label="Assistant"
        items={[
          { id: 'drivers', label: 'Drivers', icon: Users, badge: pendingCount, active: tab === 'drivers', onClick: () => setTab('drivers') },
          { id: 'activity', label: 'Activity', icon: History, active: tab === 'activity', onClick: () => setTab('activity') },
        ]}
        moreActive={tab === 'more'}
        moreItems={[
          { label: 'My tools & profile', icon: UserRound, active: tab === 'more', onClick: () => setTab('more') },
          { label: 'Switch Workspace', icon: ArrowLeftRight, description: 'Choose a different workspace on this account.', onClick: () => navigate('/start') },
          { label: 'Guided Help', icon: Sparkles, description: 'Step-by-step help. Free.', onClick: () => openGuidedHelpOrGuide(navigate) },
          { label: 'Read the assistant guide', icon: BookOpen, onClick: () => navigate('/docs/roles-access-relationships') },
          { label: 'Sign Out', icon: LogOut, onClick: () => void signOut() },
        ]}
      />

      {tab === 'drivers' && (<>
      {/* Company workspace (Dispatch/Safety) invites for this exact email. */}
      <PendingInvitations showAssistant={false} />

      {/* Summary strip + free-3 rule / Agency gate in one place. */}
      <section aria-label="Your assistant summary" className="grid grid-cols-2 gap-2 lg:gap-3 sm:grid-cols-3">
        <StatCard icon={<Users className="h-5 w-5" />} label="Drivers you help" value={summaryLoading || summaryError ? '—' : activeCount} note={summaryLoading ? 'Checking' : summaryError ? 'Could not verify' : 'Approved drivers, active now'} />
        <StatCard icon={<Inbox className="h-5 w-5" />} label="Invitations waiting" value={summaryLoading || summaryError ? '—' : pendingCount} note={summaryLoading ? 'Checking' : summaryError ? 'Could not verify' : 'Pending invites. No access until you accept'} />
        <div
          data-testid="assistant-free-limit"
          className="premium-card flex flex-col justify-between gap-3 p-4"
        >
          <div className="space-y-1">
            <p className="text-sm font-black">
              {agency
                ? 'Agency workspace active'
                : `${Math.min(activeCount, freeDriverLimit)} of ${freeDriverLimit} free drivers`}
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {agency
                ? 'Your driver clients follow your agency plan limits. Paid agency clients can stay on Driver Free.'
                : atFreeLimit
                  ? `You are at the free limit. A 4th driver needs ${starterPlan.label} ($${starterPlan.monthlyPrice}/month, up to ${starterPlan.limits.activeClientLimit} driver clients, 7-day trial). Paid agency clients can stay on Driver Free.`
                  : `Helping is free for up to ${freeDriverLimit} drivers, as long as each driver has Driver Pro or an active Pro trial. You pay no HaulTrackerPro fee. A 4th driver needs ${starterPlan.label} ($${starterPlan.monthlyPrice}/month, up to ${starterPlan.limits.activeClientLimit} clients).`}
            </p>
          </div>
          {!agency && (
            <Button
              variant={atFreeLimit ? 'default' : 'outline'}
              className="min-h-12 self-start"
              data-testid="assistant-free-limit-upgrade"
              onClick={() => navigate('/agency')}
            >
              {atFreeLimit ? 'Upgrade for a 4th driver' : 'See Agency plans'}
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          )}
        </div>
      </section>

      {/* Pending invitations: answer these first. */}
      <section aria-labelledby="assistant-invites-heading" className="space-y-3">
        <div>
          <h2 id="assistant-invites-heading" className="text-xl font-black">Pending invitations</h2>
          <p className="text-sm text-muted-foreground">A driver asked for your help. Check what they would let you do before you accept.</p>
        </div>
        {invitesQuery.isLoading ? (
          <div className="premium-card animate-pulse p-5" role="status" aria-label="Loading invitations">
            <div className="h-5 w-56 rounded bg-muted" />
            <div className="mt-3 h-4 w-80 max-w-full rounded bg-muted" />
          </div>
        ) : invitesQuery.isError ? (
          <div className="premium-card space-y-3 p-5" role="alert">
            <p className="font-bold">Invitations could not load.</p>
            <p className="text-sm text-muted-foreground">This does not mean you have none. Try again.</p>
            <Button className="min-h-12" variant="outline" onClick={() => void refetchInvites()}>Try again</Button>
          </div>
        ) : pendingCount === 0 ? (
          <p className="premium-card flex items-center gap-2 p-4 text-sm text-muted-foreground">
            <MailCheck className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            No invitations waiting. New ones appear here and in your email.
          </p>
        ) : (
          <div className="grid gap-3">
            {invites!.map((inv) => (
              <article
                key={inv.id}
                className="premium-card space-y-3 p-5"
                data-testid="pending-invite-row"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3 className="font-black">A driver invited you to help</h3>
                    <p className="break-all text-sm text-muted-foreground">
                      Sent to {inv.invite_email} on {new Date(inv.invited_at).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant="secondary" className="min-h-7 shrink-0">Waiting for you</Badge>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-bold">If you accept, you can:</p>
                  <PermissionChips perms={inv.permissions} />
                  <p className="text-sm text-muted-foreground">
                    You cannot see billing, plan, or account settings. Pay changes wait for the driver to approve.
                    The driver can remove you anytime and access ends right away.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button className="min-h-12 px-5" disabled={acceptingId === inv.id} onClick={() => void acceptPending(inv.id)}>
                    {acceptingId === inv.id ? 'Accepting…' : 'Accept invitation'}
                  </Button>
                  <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
                    Nothing is accepted until you tap Accept. {ASSISTANT_ACCEPT_CONSENT}
                  </p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* My drivers: open one driver workspace. */}
      <section id="assistant-managed-drivers" aria-labelledby="assistant-my-drivers-heading" className="scroll-mt-24 space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="assistant-my-drivers-heading" className="text-xl font-black">My drivers</h2>
            <p className="text-sm text-muted-foreground">
              Managed drivers who approved you. Open one driver at a time. You only see what that driver allowed.
            </p>
          </div>
          {activeCount > 1 && (
            <label className="relative block w-full sm:w-72">
              <span className="sr-only">Search my drivers</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                value={driverSearch}
                onChange={(e) => setDriverSearch(e.target.value)}
                placeholder="Search by name or email"
                className="min-h-12 pl-9"
              />
            </label>
          )}
        </div>

        {isLoadingManagedDrivers ? (
          <div className="grid gap-3 md:grid-cols-2" role="status" aria-label="Loading my drivers">
            {[0, 1].map((i) => (
              <div key={i} className="premium-card animate-pulse space-y-3 p-5">
                <div className="h-6 w-48 rounded bg-muted" />
                <div className="h-4 w-64 max-w-full rounded bg-muted" />
                <div className="h-12 w-40 rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : isErrorManagedDrivers ? (
          <div className="premium-card space-y-3 p-5" role="alert">
            <p className="font-bold">Your drivers could not load.</p>
            <p className="text-sm text-muted-foreground">This does not mean access was removed. Try again.</p>
            <Button className="min-h-12" variant="outline" onClick={() => refetchManagedDrivers?.()}>Try again</Button>
          </div>
        ) : managedDrivers.length === 0 ? (
          <div className="premium-card space-y-3 px-5 py-8 text-center">
            <Users className="mx-auto h-10 w-10 text-primary" aria-hidden />
            <p className="text-lg font-black">No approved drivers yet</p>
            <p className="mx-auto max-w-xl text-sm leading-relaxed text-muted-foreground">
              A driver invites you from their own account, using your exact email. The invitation appears
              at the top of this page. Tap Accept, then that driver shows up here. Nothing is shared
              with you before that, and you cannot invite yourself.
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <Button className="min-h-12 px-5" disabled={invitesFetching} onClick={() => void refetchInvites()} data-testid="assistant-empty-primary">
                {invitesFetching ? 'Checking…' : 'Check for invitations'}
              </Button>
              <Button variant="outline" className="min-h-12 px-5" onClick={() => navigate('/dashboard')}>
                <LayoutDashboard className="mr-1.5 h-4 w-4" />
                Open Driver Dashboard (your own)
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              That button opens your own driver account, not a driver you help. Drivers you help open from their card here.
            </p>
          </div>
        ) : visibleDrivers.length === 0 ? (
          <div className="premium-card space-y-3 p-5 text-center">
            <p className="font-bold">No driver matches “{driverSearch}”.</p>
            <Button variant="outline" className="min-h-12" onClick={() => setDriverSearch('')}>Clear search</Button>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {visibleDrivers.map((d) => {
              const name = d.driver_name || d.driver_email;
              return (
                <article key={d.delegate_id} className="premium-card flex flex-col gap-4 p-5" data-testid="assistant-driver-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary" aria-hidden>
                        <Truck className="h-6 w-6" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-lg font-black">{name}</h3>
                        <p className="truncate text-sm text-muted-foreground">{d.driver_email}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {d.accepted_at ? `Helping since ${new Date(d.accepted_at).toLocaleDateString()}` : 'Access active'}
                          {d.last_active_at ? ` · Last active ${new Date(d.last_active_at).toLocaleDateString()}` : ''}
                        </p>
                      </div>
                    </div>
                    <Badge variant="secondary" className="min-h-7 shrink-0">
                      <ShieldCheck className="mr-1 h-3.5 w-3.5" aria-hidden />
                      Active
                    </Badge>
                  </div>

                  <div className="space-y-2">
                    <p className="text-sm font-bold">What {name} lets you do</p>
                    <PermissionChips perms={d.permissions} />
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Always private: billing, plan, and account settings. Pay changes wait for {name} to approve.
                      {` ${name} can remove you anytime; access ends right away. To stop helping, ask ${name} to remove you.`}
                    </p>
                  </div>

                  <fieldset className="mt-auto space-y-3" disabled={!canEnterDriver}>
                    <div>
                      <Button
                        className="min-h-12 w-full px-5 text-base sm:w-auto"
                        onClick={() => enter(d.driver_user_id, `/dashboard?page=${firstAllowedAssistantPage(d.permissions)}`)}
                      >
                        Start managing
                        <ArrowRight className="ml-1.5 h-4 w-4" />
                      </Button>
                      <p className="mt-1.5 text-xs text-muted-foreground">
                        Opens {name}&rsquo;s workspace, not yours. A yellow bar at the top always shows whose account you are in.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {hasPerm(d.permissions, 'view_dashboard') && (
                        <QuickAction icon={<LayoutDashboard className="h-4 w-4" />} label={`Open ${name}'s dashboard`} onClick={() => enter(d.driver_user_id, '/dashboard')} />
                      )}
                      {hasPerm(d.permissions, 'manage_loads') && (
                        <QuickAction icon={<Truck className="h-4 w-4" />} label="Add a load" onClick={() => enter(d.driver_user_id, '/dashboard?page=add')} />
                      )}
                      {hasPerm(d.permissions, 'manage_expenses') && (
                        <QuickAction icon={<DollarSign className="h-4 w-4" />} label="Add expense" onClick={() => enter(d.driver_user_id, '/dashboard?page=add_expense')} />
                      )}
                      {hasPerm(d.permissions, 'manage_fuel') && (
                        <QuickAction icon={<Fuel className="h-4 w-4" />} label="Add fuel" onClick={() => enter(d.driver_user_id, '/dashboard?page=add_fuel')} />
                      )}
                      {hasPerm(d.permissions, 'view_reports') && (
                        <QuickAction icon={<BarChart3 className="h-4 w-4" />} label="See reports" onClick={() => enter(d.driver_user_id, '/dashboard?page=reports')} />
                      )}
                      {hasPerm(d.permissions, 'settlements_view') && (
                        <QuickAction icon={<Landmark className="h-4 w-4" />} label="See settlements" onClick={() => enter(d.driver_user_id, '/dashboard?page=settlements')} />
                      )}
                      {hasPerm(d.permissions, 'manage_settings_limited') && (
                        <QuickAction icon={<Settings2 className="h-4 w-4" />} label="Settings you can change" onClick={() => enter(d.driver_user_id, '/assistant/settings')} />
                      )}
                    </div>
                  </fieldset>
                  {!canEnterDriver && !workspaceLoading && (
                    <div className="space-y-2 rounded-xl border border-dashed p-3">
                      <p className="text-sm text-muted-foreground">
                        One free step left: turn on Driver tools on your own account so {name}&rsquo;s workspace can open. No plan or charge.
                      </p>
                      <Button variant="outline" className="min-h-12" disabled={enablingTools} onClick={() => void turnOnDriverTools()}>
                        {enablingTools ? 'Turning on…' : 'Turn on Driver tools (free)'}
                      </Button>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Work queue right after the drivers it belongs to. */}
      <LiveAssistantWorkQueue />
      </>)}

      {tab === 'more' && (<>

      {/* Your tools: switch workspace or get plain help. */}
      <section className="premium-card flex flex-wrap items-center justify-between gap-3 p-5" aria-label="Your assistant tools">
        <div className="min-w-0 space-y-1">
          <h2 className="flex items-center gap-2 text-lg font-black">
            <Users className="h-5 w-5 text-primary" aria-hidden />
            Assistant Access Center
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            This page is your home base for drivers who invited you. It isn't a separate dashboard or
            analytics workspace. Open a driver above to do their paperwork: loads, expenses, fuel, and reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="min-h-12" data-testid="assistant-switch-workspace" onClick={() => navigate('/start')}>
            <ArrowLeftRight className="mr-1.5 h-4 w-4" />
            Switch Workspace
          </Button>
          <Button variant="outline" className="min-h-12" data-testid="assistant-guided-help-link"
            onClick={() => { if (!openHaulTrackerAssistant()) navigate('/docs/roles-access-relationships'); }}>
            Guided Help (free)
          </Button>
          <Button variant="outline" className="min-h-12" onClick={() => navigate('/docs/roles-access-relationships')}>
            Read the assistant guide
          </Button>
        </div>
      </section>

      <OnboardingChecklistCard
        title="Assistant setup checklist"
        testId="assistant-onboarding-checklist"
        items={[
          { key: 'invite', label: 'Accept a driver invitation', done: managedDrivers.length > 0 },
          { key: 'driver', label: 'Open an approved driver workspace', done: managedDrivers.length > 0 },
          { key: 'pay', label: 'Pay changes always wait for the driver to approve', done: managedDrivers.length > 0, optional: true },
        ]}
      />

      <MyProfessionalProfileCard context="assistant" />
      </>)}

      {tab === 'activity' && (<>

      {/* Your recent work, so you can prove what you did. */}
      <section aria-labelledby="assistant-activity-heading" className="space-y-3">
        <div>
          <h2 id="assistant-activity-heading" className="flex items-center gap-2 text-xl font-black">
            <History className="h-5 w-5 text-primary" aria-hidden /> My recent activity
          </h2>
          <p className="text-sm text-muted-foreground">What you did in each driver&rsquo;s account. The driver can see this too.</p>
        </div>
        {activityQuery.isLoading ? (
          <div className="premium-card animate-pulse space-y-3 p-5" role="status" aria-label="Loading activity">
            <div className="h-4 w-72 max-w-full rounded bg-muted" />
            <div className="h-4 w-56 max-w-full rounded bg-muted" />
          </div>
        ) : activityQuery.isError ? (
          <div className="premium-card space-y-3 p-5" role="alert">
            <p className="font-bold">Activity could not load.</p>
            <Button variant="outline" className="min-h-12" onClick={() => void activityQuery.refetch()}>Try again</Button>
          </div>
        ) : !activity || (activity.length === 0 && !activityEntity && !activityDays && !activityPerson) ? (
          <p className="premium-card p-4 text-sm text-muted-foreground">
            Nothing yet. When you add or change something for a driver, it shows up here.
          </p>
        ) : (
          <ActivityPagedList rows={activity} total={activityTotal} page={activityPage} setPage={setActivityPage} entity={activityEntity} setEntity={setActivityEntity} days={activityDays} setDays={setActivityDays} who="driver" person={activityPerson} setPerson={setActivityPerson} />
        )}
      </section>

      </>)}

      {tab === 'more' && (<>
      {/* Agency path, stated once at the end. */}
      <section data-testid="assistant-agency-cta" className="premium-card flex flex-wrap items-center justify-between gap-3 border-dashed p-5">
        <div className="min-w-0 space-y-1">
          <p className="flex items-center gap-2 font-black">
            <Building2 className="h-5 w-5 text-primary" aria-hidden />
            {atFreeLimit ? 'Ready for a 4th driver?' : 'Want to manage multiple drivers as a business?'}
          </p>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Direct help covers up to {freeDriverLimit} Pro or trial drivers free. An Agency Workspace
            organizes more clients, packages, and a team in one place. {starterPlan.label} is
            ${starterPlan.monthlyPrice}/month for up to {starterPlan.limits.activeClientLimit} clients
            after a 7-day trial, and paid agency clients can stay on Driver Free. Each driver still
            approves who can act on their account.
          </p>
        </div>
        <Button variant="outline" className="min-h-12" onClick={() => navigate('/agency')}>
          {agency ? 'Open Agency Console' : 'Create Agency Workspace'}
          <ArrowRight className="ml-1.5 h-4 w-4" />
        </Button>
      </section>
      </>)}
    </div>
    </AppShell>
  );
}

function StatCard({
  icon,
  label,
  value,
  note,
}: {
  icon: React.ReactNode;
  label: string;
  value: number | string;
  note: string;
}) {
  return (
    <div className="premium-card p-4">
      <div className="flex items-center gap-2 text-sm font-bold text-muted-foreground">
        <span className="text-primary" aria-hidden>{icon}</span>
        {label}
      </div>
      <div className="mt-1 text-3xl font-black tabular-nums">{value}</div>
      <p className="text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function QuickAction({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <Button variant="outline" className="min-h-12 text-sm" onClick={onClick}>
      <span className="mr-1.5" aria-hidden>{icon}</span>
      {label}
    </Button>
  );
}
