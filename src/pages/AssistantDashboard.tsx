import { useState } from 'react';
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
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
} from 'lucide-react';
import {
  PERMISSION_LABELS,
  firstAllowedAssistantPage,
  hasPerm,
  type AssistantPermissionKey,
} from '@/lib/assistantPermissions';
import {
  useMyAssistantAudit,
  useMyPendingAssistantInvites,
  formatAuditAction,
} from '@/hooks/useAssistantAudit';
import { useMyAgency } from '@/hooks/useAgency';
import { ASSISTANT_AGENCY_PLANS } from '@/lib/agencyPlans';
import { MyProfessionalProfileCard } from '@/components/profiles/ProfessionalProfileCard';
import { LiveAssistantWorkQueue } from '@/components/LockedBatchCPanels';
import { OnboardingChecklistCard } from '@/components/OnboardingChecklistCard';

export default function AssistantDashboard() {
  const { user } = useAuth();
  const { managedDrivers, isLoadingManagedDrivers, beginActingAs } = useActingContext();
  const { driverWorkspaceAllowed, isLoading: workspaceLoading, setViewMode } = useViewMode();
  const navigate = useNavigate();
  const { data: invites, refetch: refetchInvites, isFetching: invitesFetching } = useMyPendingAssistantInvites();
  const { data: activity } = useMyAssistantAudit(20);
  const { data: agency } = useMyAgency();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [enablingTools, setEnablingTools] = useState(false);

  async function acceptPending(id: string) {
    setAcceptingId(id);
    try {
      await acceptPendingAssistantInvite(id);
      await qc.invalidateQueries({ queryKey: ['managed-drivers'] });
      await qc.invalidateQueries({ queryKey: ['my-pending-assistant-invites'] });
      await qc.invalidateQueries({ queryKey: ['user-capabilities'] });
      toast({ title: 'Invitation accepted', description: 'Driver tools are on. You can start managing right away.' });
    } catch (e: any) {
      const message = String(e?.message ?? '');
      const needsAgency =
        /one driver free|three|3 free|4th|fourth|Multiple driver clients|paid Agency|Agency Starter|direct assistant.*limit|free.*limit/i.test(message);
      toast({
        title: 'Could not accept here',
        description: needsAgency
          ? 'You already help 3 drivers for free. A 4th driver needs Agency Starter ($29/month, up to 10 clients) — create an agency below, then accept again.'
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

  return (
    <AppShell>
    <div className="container mx-auto max-w-5xl px-4 py-6 space-y-6">
      <PageNav home={{ label: 'Assistant', to: '/assistant' }} trail={[{ label: 'Assistant Access Center' }]} />
      {/* Fix Batch 5: invitations and managed drivers are the first screen.
          Explanation and workspace switches sit below the work. */}
      <div>
        <p className="text-sm font-semibold text-primary">Assistant Access Center</p>
        <h1 className="text-2xl font-black tracking-tight">Who needs your help today?</h1>
      </div>

      {/* Free direct-assistant limit: X of 3, upgrade path at the limit */}
      <section
        data-testid="assistant-free-limit"
        className="premium-card flex flex-wrap items-center justify-between gap-3 p-4"
      >
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-black">
            {agency
              ? 'Agency workspace active'
              : `${Math.min(activeCount, freeDriverLimit)} of ${freeDriverLimit} free drivers`}
          </p>
          <p className="text-xs text-muted-foreground max-w-xl">
            {agency
              ? 'Your driver clients follow your agency plan limits. Paid agency clients can stay on Driver Free.'
              : atFreeLimit
                ? `You are at the free direct limit. A 4th driver needs ${starterPlan.label} ($${starterPlan.monthlyPrice}/month, up to ${starterPlan.limits.activeClientLimit} driver clients, 7-day trial). Paid agency clients can stay on Driver Free.`
                : `Direct help is free for up to ${freeDriverLimit} drivers, as long as each driver has Driver Pro or an active Pro trial. A 4th driver needs ${starterPlan.label} ($${starterPlan.monthlyPrice}/month, up to ${starterPlan.limits.activeClientLimit} clients).`}
          </p>
        </div>
        {!agency && (
          <Button
            size="sm"
            variant={atFreeLimit ? 'default' : 'outline'}
            className="min-h-11 shrink-0"
            data-testid="assistant-free-limit-upgrade"
            onClick={() => navigate('/agency')}
          >
            {atFreeLimit ? 'Upgrade for a 4th driver' : 'See Agency plans'}
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        )}
      </section>

      {/* Pending invites */}
      {pendingCount > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-medium text-muted-foreground">Pending invitations</h2>
          <div className="premium-card divide-y divide-border/60">
            {invites!.map((inv) => (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-3 p-3 text-sm"
                data-testid="pending-invite-row"
              >
                <div className="min-w-0">
                  <p className="font-medium truncate">Invitation for {inv.invite_email}</p>
                  <p className="text-xs text-muted-foreground">
                    Sent {new Date(inv.invited_at).toLocaleString()}
                  </p>
                </div>
                <Button size="sm" className="min-h-11" disabled={acceptingId === inv.id} onClick={() => void acceptPending(inv.id)}>
                  {acceptingId === inv.id ? 'Accepting…' : 'Accept'}
                </Button>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            Nothing is accepted until you tap Accept. {ASSISTANT_ACCEPT_CONSENT}
          </p>
        </section>
      )}

      {/* Managed drivers */}
      <section id="assistant-managed-drivers" className="scroll-mt-24 space-y-2">
        <h2 className="text-sm font-medium text-muted-foreground">Managed drivers</h2>
        {isLoadingManagedDrivers ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : managedDrivers.length === 0 ? (
          <Card className="premium-card">
            <CardContent className="py-8 text-center space-y-3">
              <p className="font-medium">No approved drivers yet</p>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                Once a driver invites you, their account will appear here. You can help with
                loads, expenses, fuel logs, and reports after they approve your access.
              </p>
              <p className="text-sm text-muted-foreground max-w-md mx-auto">
                A driver invites you from their account. When the invitation lands,
                it appears at the top of this page and you tap Accept. Nothing is
                shared with you before that.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <Button size="sm" className="min-h-11" disabled={invitesFetching} onClick={() => void refetchInvites()} data-testid="assistant-empty-primary">
                  {invitesFetching ? 'Checking…' : 'Check for invitations'}
                </Button>
                <Button size="sm" variant="outline" className="min-h-11" onClick={() => navigate('/dashboard')}>
                  <LayoutDashboard className="mr-1.5 h-3.5 w-3.5" />
                  Open Driver Dashboard
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {managedDrivers.map((d) => {
              const perms = Object.keys(d.permissions ?? {}).filter(
                (k) => (d.permissions as any)[k],
              ) as AssistantPermissionKey[];
              return (
                <Card key={d.delegate_id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <CardTitle className="truncate text-base">
                          {d.driver_name || d.driver_email}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground truncate">
                          {d.driver_email}
                        </p>
                        {d.last_active_at && (
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Last active {new Date(d.last_active_at).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                      <Badge variant="secondary" className="shrink-0">
                        <ShieldCheck className="mr-1 h-3 w-3" />
                        Active
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {perms.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {perms.slice(0, 5).map((p) => (
                          <Badge
                            key={p}
                            variant="outline"
                            className="text-[11px] font-normal"
                          >
                            {PERMISSION_LABELS[p]}
                          </Badge>
                        ))}
                        {perms.length > 5 && (
                          <Badge variant="outline" className="text-[11px] font-normal">
                            +{perms.length - 5}
                          </Badge>
                        )}
                      </div>
                    )}
                    <fieldset className="flex min-w-0 flex-wrap gap-2" disabled={!canEnterDriver}>
                      <Button size="sm" className="min-h-11" onClick={() => enter(d.driver_user_id, `/dashboard?page=${firstAllowedAssistantPage(d.permissions)}`)}>
                        Start managing
                        <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
                      </Button>
                      {hasPerm(d.permissions, 'view_dashboard') && (
                        <QuickAction
                          icon={<LayoutDashboard className="h-3.5 w-3.5" />}
                          label="Dashboard"
                          onClick={() => enter(d.driver_user_id, '/dashboard')}
                        />
                      )}
                      {hasPerm(d.permissions, 'manage_loads') && (
                        <QuickAction
                          icon={<Truck className="h-3.5 w-3.5" />}
                          label="Add load"
                          onClick={() => enter(d.driver_user_id, '/dashboard?page=add')}
                        />
                      )}
                      {hasPerm(d.permissions, 'manage_expenses') && (
                        <QuickAction
                          icon={<DollarSign className="h-3.5 w-3.5" />}
                          label="Add expense"
                          onClick={() =>
                            enter(d.driver_user_id, '/dashboard?page=add_expense')
                          }
                        />
                      )}
                      {hasPerm(d.permissions, 'manage_fuel') && (
                        <QuickAction
                          icon={<Fuel className="h-3.5 w-3.5" />}
                          label="Add fuel"
                          onClick={() =>
                            enter(d.driver_user_id, '/dashboard?page=add_fuel')
                          }
                        />
                      )}
                      {hasPerm(d.permissions, 'view_reports') && (
                        <QuickAction
                          icon={<BarChart3 className="h-3.5 w-3.5" />}
                          label="Reports"
                          onClick={() => enter(d.driver_user_id, '/dashboard?page=reports')}
                        />
                      )}
                      {hasPerm(d.permissions, 'manage_settings_limited') && (
                        <QuickAction
                          icon={<Settings2 className="h-3.5 w-3.5" />}
                          label="Limited settings"
                          onClick={() => enter(d.driver_user_id, '/assistant/settings')}
                        />
                      )}
                    </fieldset>
                    {!canEnterDriver && !workspaceLoading && (
                      <div className="space-y-2">
                        <p className="text-xs text-muted-foreground">
                          One free step left: turn on Driver tools on your own account so the
                          managing workspace can open. No plan or charge.
                        </p>
                        <Button size="sm" variant="outline" disabled={enablingTools} onClick={() => void turnOnDriverTools()}>
                          {enablingTools ? 'Turning on…' : 'Turn on Driver tools (free)'}
                        </Button>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      <header className="premium-card flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="space-y-1 min-w-0">
          <h2 className="text-lg font-black flex items-center gap-2">
            <Users className="h-5 w-5 text-primary" />
            Assistant Access Center
          </h2>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Drivers who've invited you appear above. Choose a driver to start managing their
            paperwork — loads, expenses, fuel logs, and reports — within the permissions
            they granted you. This isn't a separate dashboard or analytics workspace.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" className="min-h-11" data-testid="assistant-switch-workspace" onClick={() => navigate('/start')}>
            <ArrowLeftRight className="mr-1.5 h-3.5 w-3.5" />
            Switch Workspace
          </Button>
          <Button variant="outline" size="sm" className="min-h-11" data-testid="assistant-ai-assistant-link" onClick={() => navigate('/ai-assistant')}>
            Guided Help
          </Button>
        </div>
      </header>

      <LiveAssistantWorkQueue />
      <OnboardingChecklistCard
        title="Assistant setup checklist"
        testId="assistant-onboarding-checklist"
        items={[
          { key: 'invite', label: 'Accept a driver invitation', done: managedDrivers.length > 0 },
          { key: 'driver', label: 'Open an approved driver workspace', done: managedDrivers.length > 0 },
          { key: 'pay', label: 'Pay changes always wait for the driver to approve', done: managedDrivers.length > 0, optional: true },
        ]}
      />
      {/* Lightweight access summary — intentionally not dashboard-like. */}
      <div className="grid grid-cols-2 gap-3 max-w-md">
        <StatCard icon={<Users className="h-4 w-4" />} label="Approved drivers" value={activeCount} />
        <StatCard icon={<Inbox className="h-4 w-4" />} label="Pending invites" value={pendingCount} />
      </div>

      <MyProfessionalProfileCard context="assistant" />

      {/* Recent activity */}
      <section className="space-y-2">
        <h2 className="text-sm font-medium text-muted-foreground">My recent activity</h2>
        {!activity || activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">No recent activity yet.</p>
        ) : (
          <div className="rounded-md border divide-y">
            {activity.slice(0, 15).map((a) => (
              <div key={a.id} className="flex items-start gap-3 p-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="truncate">
                    <span className="text-muted-foreground">
                      {formatAuditAction(a.action, a.entity_type)}
                    </span>{' '}
                    for <span className="font-medium">{a.driver_email ?? 'driver'}</span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(a.created_at).toLocaleString()}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Assistant → Agency upsell (secondary) */}
      <Card data-testid="assistant-agency-cta" className="border-dashed">
        <CardContent className="py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-medium text-sm flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              {atFreeLimit ? 'Ready for a 4th driver?' : 'Want to manage multiple drivers as a business?'}
            </p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xl">
              Direct help covers up to {freeDriverLimit} Pro or trial drivers free. Create an
              Agency Workspace to organize more clients, packages, and a team in one place —
              {starterPlan.label} is ${starterPlan.monthlyPrice}/month for up to{' '}
              {starterPlan.limits.activeClientLimit} clients, and paid agency clients can stay
              on Driver Free. Drivers still individually approve who can act on their account.
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => navigate('/agency')}>
            {agency ? 'Open Agency Console' : 'Create Agency Workspace'}
            <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
          </Button>
        </CardContent>
      </Card>
    </div>
    </AppShell>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-md border bg-card p-3">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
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
    <Button variant="outline" size="sm" className="min-h-11 text-xs" onClick={onClick}>
      <span className="mr-1.5">{icon}</span>
      {label}
    </Button>
  );
}
