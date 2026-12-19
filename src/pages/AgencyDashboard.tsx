import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { PageNav } from '@/components/layout/PageNav';
import { useAuth } from '@/hooks/useAuth';
import { AgencyLifecycleNote } from '@/components/LockedBatchB2Panels';
import { AgencyLifecycleActions, AgencyOnboardingPanel } from '@/components/LockedBatchCPanels';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Building2, Copy, Users, ShieldCheck } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  useAgencyMembers,
  useAgencyMutations,
  useMyAgency,
} from '@/hooks/useAgency';
import { useToast } from '@/hooks/use-toast';
import { useAgencyClients, useAgencyPackages } from '@/hooks/useAgencyWorkflow';
import { useAgencyEntitlement } from '@/hooks/useAgencyEntitlement';
import { ASSISTANT_AGENCY_PLANS } from '@/lib/agencyPlans';
import { useAgencyWorkspacePermissions } from '@/hooks/useAgencyWorkspacePermissions';
import { ServicePackagesSection } from '@/components/agency/ServicePackagesSection';
import { ClientRequestsSection } from '@/components/agency/ClientRequestsSection';
import { ClientListSection } from '@/components/agency/ClientListSection';
import { WorkQueueSection } from '@/components/agency/WorkQueueSection';
import { AgencyAuditSection } from '@/components/agency/AgencyAuditSection';
import { AgencyTeamPanel } from '@/components/agency/AgencyTeamPanel';
import { AgencyClientSwitcher } from '@/components/agency/AgencyClientSwitcher';

import { AgencySettlementsPanel } from '@/components/settlements/AgencySettlementsPanel';
import { AgencySlugCard } from '@/components/agency/AgencySlugCard';
import { AgencyPlanLimitsCard } from '@/components/agency/AgencyPlanLimitsCard';
import { TrialOfferCard } from '@/components/billing/TrialOfferCard';
import {
  MyProfessionalProfileCard,
  ProfessionalProfileSummaryCard,
} from '@/components/profiles/ProfessionalProfileCard';
import { useAuthorizedProfessionalProfiles } from '@/hooks/useProfessionalProfile';
import { agencyVisibleTab } from '@/lib/dashboardControls';

/**
 * Private agency area. Anyone signed-in can create one personal agency profile
 * to manage their bookkeeping side-hustle. Members never gain access to a
 * driver's account just by joining — driver delegation stays explicit through
 * Driver Assistants invites.
 */
export default function AgencyDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: agency, isLoading, isError: agencyError, refetch: refetchAgency } = useMyAgency();
  // AM-1C-B: AM-1B workspace permissions gate the Packages and Requests tabs.
  // Role labels never decide those tabs. Fails closed while unsettled/errored.
  const {
    canViewPackages,
    canManagePackages,
    canViewClientRequests,
    canManageClientRequests,
    canViewClients,
    // AM-1C-D: delegation authority is a workspace permission, never a role.
    canManageDelegations,
    // AM-1C-E: Work Item authority is a workspace permission, never a role.
    canViewAllWorkItems,
    canManageWorkItems,
    // AM-1C-FG: Activity and Team read visibility are workspace permissions,
    // never role labels. Neither grants any write/governance authority.
    canViewAudit,
    canViewTeam,
  } = useAgencyWorkspacePermissions(agency?.id);


  // Notification deep-link: /agency?workItem=:id focuses the work queue tab.
  const focusedWorkItemId = new URLSearchParams(location.search).get('workItem');
  const [activeTab, setActiveTab] = useState<string>('');
  // A work item deep link focuses the queue above the tabs. It must not
  // blank the tab area, so the stored tab is left alone here.

  if (!user) {
    return (
      <AppShell>
        <div className="container mx-auto px-4 py-8">
          <p>Please sign in.</p>
        </div>
      </AppShell>
    );
  }
  if (isLoading) {
    return (
      <AppShell>
        <div className="container mx-auto px-4 py-8">
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </AppShell>
    );
  }
  if (agencyError) {
    // A failed load is not proof that no agency exists. Never offer to
    // create a second agency on an error.
    return (
      <AppShell>
        <div className="container mx-auto max-w-3xl px-4 py-8">
          <div role="alert" className="premium-card space-y-3 p-5">
            <h1 className="text-xl font-black">Agency could not be loaded</h1>
            <p className="text-sm text-muted-foreground">
              Your agency was not checked, so creating a new one is not offered here.
              Check your connection and try again.
            </p>
            <Button className="min-h-11" onClick={() => void refetchAgency()}>Try again</Button>
          </div>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell>
    <div className="container mx-auto max-w-3xl px-4 py-6 space-y-6">
      <PageNav home={{ label: 'Agency', to: '/agency' }} trail={[{ label: 'Agency Console' }]} />
      {/* Fix Batch 5: the work queue is the first screen. Header explanation,
          lifecycle note, and tabs all sit below the day's work. */}
      <div>
        <p className="text-sm font-semibold text-primary">Agency Console</p>
        <h1 className="text-2xl font-black tracking-tight">What work needs doing today?</h1>
      </div>

      {!agency ? (
        <><CreateAgencyCard /><AgencyLifecycleNote /></>
      ) : (
        (() => {
          const role = agency.my_role;
          const isOwner = role === 'agency_owner';
          
          // Packages and Requests are decided by AM-1B workspace permissions
          // only; the remaining tabs stay on their existing rules.
          const showPackages = canViewPackages || canManagePackages;
          const showRequests = canViewClientRequests || canManageClientRequests;
          // Fix Batch 2: work queue is the agency home. Daily work first,
          // setup and admin tools after. Tab values are unchanged.
          const tabs: { value: string; label: string; show: boolean }[] = [
            { value: 'requests', label: 'Requests', show: showRequests },
            // AM-1C-C: Clients visibility is the read-only `clients_view`
            // workspace permission, never a role label.
            { value: 'clients', label: 'Clients', show: canViewClients },
            // Settlements are visible to every active member; PostgreSQL, not
            // this tab, decides who may prepare or change a statement.
            { value: 'settlements', label: 'Settlements', show: true },
            { value: 'overview', label: 'Setup', show: true },
            { value: 'packages', label: 'Packages', show: showPackages },
            // AM-1C-FG: Activity visibility is the read-only `audit_view`
            // workspace permission, never a role label.
            { value: 'activity', label: 'Activity', show: canViewAudit },
            // RW-1: Team visibility is the read-only `team_view` workspace
            // permission. The owner sees it because the resolver returns all
            // permissions true for the canonical owner. Write controls inside
            // the panel remain canonical-owner-only.
            { value: 'team', label: 'Team', show: canViewTeam },

          ].filter((t) => t.show);

          const safeActive = agencyVisibleTab(activeTab, tabs.map((t) => t.value));
          const visibleTabValues = new Set(tabs.map((t) => t.value));
          return (
            <div className="space-y-4">
            <section aria-label="Agency funnel" data-testid="agency-funnel" className="premium-card space-y-2 p-4">
              <h2 className="text-base font-black">Your agency funnel</h2>
              <ol className="flex flex-wrap gap-2 text-xs font-semibold">
                {['Request link', 'Driver approves', 'Preset scopes', 'Work queue', 'Review'].map((s, i) => (
                  <li key={s} className="rounded-full border px-3 py-1.5">{i + 1}. {s}</li>
                ))}
              </ol>
              <p className="text-xs text-muted-foreground">
                Switch into a client assigned to you right here. The banner always names whose data you are in.
                Presets Paperwork, Bookkeeper and Full Office apply in Packages and at invite time; the driver approves and can revoke instantly.
              </p>
              {canViewClients && <AgencyClientSwitcher agencyId={agency.id} />}
              <div className="flex flex-wrap gap-2">
                {visibleTabValues.has('clients') && <Button variant="outline" size="sm" className="min-h-11" onClick={() => setActiveTab('clients')}>All clients</Button>}
                {visibleTabValues.has('requests') && <Button variant="outline" size="sm" className="min-h-11" onClick={() => setActiveTab('requests')}>Client requests</Button>}
                {visibleTabValues.has('packages') && <Button variant="outline" size="sm" className="min-h-11" onClick={() => setActiveTab('packages')}>Packages and presets</Button>}
                {!visibleTabValues.has('clients') && !visibleTabValues.has('requests') && !visibleTabValues.has('packages') && (
                  <p className="text-xs text-muted-foreground">Client, request, and package tools are not in your granted agency permissions. Your work queue above still shows work assigned to you.</p>
                )}
              </div>
            </section>
            <WorkQueueSection
              agencyId={agency.id}
              focusedWorkItemId={focusedWorkItemId}
              canViewAllWorkItems={canViewAllWorkItems}
              canManageWorkItems={canManageWorkItems}
            />
            <Tabs value={safeActive} onValueChange={setActiveTab} className="space-y-4">
              <TabsList className="flex h-auto w-full flex-wrap justify-start" data-testid="agency-tabs">
                {tabs.map((t) => (
                  <TabsTrigger key={t.value} value={t.value}>{t.label}</TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="overview" className="space-y-4">
                <MyProfessionalProfileCard context="agency" />
                <AgencyDetailCard agency={agency} canViewTeam={canViewTeam} />
                {isOwner && <TrialOfferCard family="agency" />}
                {isOwner && <AgencyPlanLimitsCard agencyId={agency.id} />}
                <AgencyOnboardingPanel agencyId={agency.id} />
                <AgencyLifecycleActionsMount agencyId={agency.id} isOwner={isOwner} />
                {!isOwner && (
                  <p className="text-xs text-muted-foreground">
                    Billing and plan limits are managed by the agency owner.
                  </p>
                )}
              </TabsContent>
              {showPackages && (
                <TabsContent value="packages">
                  <ServicePackagesSection agencyId={agency.id} />
                </TabsContent>
              )}
              {showRequests && (
                <TabsContent value="requests">
                  {/* AM-1C-D: delegation authority is the `delegations_manage`
                      workspace permission, resolved inside the section itself.
                      No role-derived delegation prop is passed. */}
                  <ClientRequestsSection agencyId={agency.id} />
                </TabsContent>
              )}
              {canViewClients && (
                <TabsContent value="clients">
                  {/* AM-1C-D: End access is delegation authority
                      (`delegations_manage`); clients_view is read-only and
                      never grants revocation. */}
                  <ClientListSection
                    agencyId={agency.id}
                    canManageDelegations={canManageDelegations}
                  />
                </TabsContent>
              )}

              <TabsContent value="settlements">
                <AgencySettlementsPanel agencyId={agency.id} />
              </TabsContent>
              {canViewAudit && (
                <TabsContent value="activity">
                  <AgencyAuditSection agencyId={agency.id} />

                </TabsContent>
              )}
              {canViewTeam && (
                <TabsContent value="team">
                  {/* RW-1: read-only roster for `team_view`; invite, revoke and
                      permission assignment inside the panel are gated on the
                      canonical Agency owner only. */}
                  <AgencyTeamPanel
                    agencyId={agency.id}
                    isOwner={isOwner}
                    canViewTeam={canViewTeam}
                  />
                </TabsContent>
              )}

            </Tabs>
              <header className="premium-card space-y-2 p-4">
                <div className="flex items-center gap-2">
                  <Building2 className="h-6 w-6 text-primary" />
                  <h2 className="text-lg font-black">Agency Console</h2>
                </div>
                <p className="text-sm text-muted-foreground">
                  Back-office workspace for managing client drivers. This is a separate
                  workspace from your Driver Dashboard and recruiter home — nothing
                  you do here touches your own loads, expenses, or fuel logs.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button variant="outline" size="sm" className="min-h-11" onClick={() => navigate('/start')}>
                    Switch Workspace
                  </Button>
                  <Button variant="outline" size="sm" className="min-h-11" data-testid="agency-ai-assistant-link" onClick={() => navigate('/ai-assistant')}>
                    Guided Help
                  </Button>
                </div>
              </header>
              <AgencyLifecycleNote />
              {/* Onboarding checklist mounted on the work-queue home, not
                  buried in Setup. It hides itself once setup is complete. */}
              <AgencySetupChecklist
                agencyId={agency.id}
                isOwner={isOwner}
                canManagePackages={canManagePackages}
                visibleTabs={visibleTabValues}
                onOpenTab={setActiveTab}
              />
            </div>
          );
        })()
      )}
    </div>
    </AppShell>
  );
}

function CreateAgencyCard() {
  const { create } = useAgencyMutations();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [email, setEmail] = useState('');

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Create your agency profile</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          For people who want to manage paperwork for multiple truckers as a side
          hustle or small business. Drivers still approve each delegation before
          anyone can access their account. This profile just keeps your business
          identity, packages, and team in one place.
        </p>
        <div className="rounded-md border border-primary/30 bg-primary/5 p-3 text-sm space-y-1" data-testid="agency-price-disclosure">
          <p className="font-semibold">Price, before you create anything</p>
          <p className="text-muted-foreground">
            Creating the profile is free and charges nothing. Running the agency is
            paid: Starter ${ASSISTANT_AGENCY_PLANS.agency_starter.monthlyPrice}/month,
            Team ${ASSISTANT_AGENCY_PLANS.agency_team.monthlyPrice}/month,
            Growth ${ASSISTANT_AGENCY_PLANS.agency_growth.monthlyPrice}/month.
            Until you subscribe, the request link, packages, client requests,
            delegations, work items, and adding members or clients stay locked.
            Viewing your profile and billing stay open. After you create the
            agency, you can start a 7-day free trial of Agency Starter
            ($29/month after, no card upfront) or choose a paid plan.
            Nothing is charged without checkout.
          </p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="ag-name">Agency name</Label>
          <Input
            id="ag-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Sunrise Back Office"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ag-desc">Description (optional)</Label>
          <Textarea
            id="ag-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What services do you offer?"
            rows={3}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="ag-email">Contact email (optional)</Label>
          <Input
            id="ag-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@business.com"
          />
        </div>
        <Button
          disabled={create.isPending || name.trim().length < 2}
          onClick={async () => {
            try {
              await create.mutateAsync({
                name: name.trim(),
                description: description.trim() || undefined,
                contact_email: email.trim() || undefined,
              });
              toast({ title: 'Agency created' });
            } catch (e: any) {
              toast({
                title: 'Could not create agency',
                description: e?.message,
                variant: 'destructive',
              });
            }
          }}
        >
          Create agency
        </Button>
      </CardContent>
    </Card>
  );
}

function AgencyDetailCard({
  agency,
  canViewTeam,
}: {
  agency: NonNullable<ReturnType<typeof useMyAgency>['data']>;
  /**
   * AM-1C-FG: read-only presentation only. The safe RPC still returns the
   * caller's own membership when this is false, so the card stays mounted.
   * This never enables invite / revoke / permission assignment.
   */
  canViewTeam: boolean;
}) {

  const { update } = useAgencyMutations();
  const { data: members } = useAgencyMembers(agency.id);
  const { data: clients } = useAgencyClients(agency.id);
  const { toast } = useToast();

  const [name, setName] = useState(agency.name);
  const [desc, setDesc] = useState(agency.description ?? '');
  const [email, setEmail] = useState(agency.contact_email ?? '');
  const isOwner = agency.my_role === 'agency_owner';


  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base">{agency.name}</CardTitle>
            <Badge variant="outline">{agency.my_role.replace('agency_', '')}</Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {isOwner ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="agn">Agency name</Label>
                <Input id="agn" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="agd">Description</Label>
                <Textarea
                  id="agd"
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="age">Contact email</Label>
                <Input
                  id="age"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <Button
                variant="outline"
                size="sm"
                disabled={update.isPending}
                onClick={async () => {
                  try {
                    await update.mutateAsync({
                      name: name.trim(),
                      description: desc.trim() || null,
                      contact_email: email.trim() || null,
                      status: 'active',
                    });
                    toast({ title: 'Agency updated' });
                  } catch (e: any) {
                    toast({
                      title: 'Could not save',
                      description: e?.message,
                      variant: 'destructive',
                    });
                  }
                }}
              >
                Save changes
              </Button>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{agency.description ?? '—'}</p>
          )}
        </CardContent>
      </Card>

      <AgencySlugCard agencyId={agency.id} isOwner={isOwner} />

      <div className="grid grid-cols-2 gap-3">
        <Stat
          label="Active clients"
          value={(clients ?? []).length}
          icon={<Users className="h-4 w-4" />}
        />
        <Stat
          label={canViewTeam ? 'Active members' : 'Your active membership'}
          value={(members ?? []).filter((m) => m.status === 'active').length}
          icon={<ShieldCheck className="h-4 w-4" />}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        Members do <strong>not</strong> automatically get access to any driver's account.
        Access starts when a driver approves an agency delegation request here, or
        invites an assistant directly through Driver Assistants. Use the agency path
        for client work so assignments, packages, and audit stay together.
      </p>

    </div>
  );
}

function AgencySetupChecklist({
  agencyId,
  isOwner,
  canManagePackages,
  visibleTabs,
  onOpenTab,
}: {
  agencyId: string;
  isOwner: boolean;
  canManagePackages: boolean;
  visibleTabs: ReadonlySet<string>;
  onOpenTab: (tab: string) => void;
}) {
  const { entitlement, hasRow, isLoading: entitlementLoading } = useAgencyEntitlement(agencyId);
  const { data: packages } = useAgencyPackages(agencyId, { enabled: canManagePackages });
  const { data: clients } = useAgencyClients(agencyId);
  const { data: members } = useAgencyMembers(agencyId);

  const paidActive = hasRow && ['active', 'trialing', 'manual_beta'] // trial-allowlist: Stripe status value, not user copy.includes(entitlement.status);
  const steps = [
    {
      label: 'Subscribe to an agency plan',
      detail: paidActive
        ? 'Plan is active. Agency operations are unlocked.'
        : `Paid-only workspace. Starter is $${ASSISTANT_AGENCY_PLANS.agency_starter.monthlyPrice}/month. Operations stay locked until you subscribe.`,
      done: paidActive,
      action: isOwner ? { label: 'See plans below', tab: 'overview' } : undefined,
    },
    {
      label: 'Create a service package',
      detail: (packages?.length ?? 0) > 0
        ? `${packages!.length} package${packages!.length === 1 ? '' : 's'} ready for drivers to pick.`
        : 'Drivers pick a package when they request your help.',
      done: (packages?.length ?? 0) > 0,
      action: { label: 'Open Packages', tab: 'packages' },
    },
    {
      label: 'Share your request link',
      detail: 'Send drivers your private request link or custom slug from the overview card below.',
      done: paidActive && (packages?.length ?? 0) > 0,
      action: { label: 'Open Requests', tab: 'requests' },
    },
    {
      label: 'First driver approves delegation',
      detail: (clients?.length ?? 0) > 0
        ? `${clients!.length} active client${clients!.length === 1 ? '' : 's'}. Open their records from the Clients tab.`
        : 'Assign a member to a client request, send the delegation request, and the driver approves it.',
      done: (clients?.length ?? 0) > 0,
      action: { label: 'Open Clients', tab: 'clients' },
    },
    {
      label: 'Invite your team (optional)',
      detail: (members ?? []).filter((m) => m.status === 'active').length > 1
        ? 'Team members are active.'
        : 'Solo is fine. Invite teammates when the client list grows.',
      done: (members ?? []).filter((m) => m.status === 'active').length > 1,
      action: { label: 'Open Team', tab: 'team' },
    },
  ];
  const doneCount = steps.filter((step) => step.done).length;
  if (!entitlementLoading && doneCount >= 4) return null;

  return (
    <Card data-testid="agency-setup-checklist">
      <CardHeader>
        <CardTitle className="text-base">Agency setup checklist ({doneCount} of {steps.length})</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {steps.map((step) => (
          <div key={step.label} className="flex flex-wrap items-start justify-between gap-2 text-sm">
            <div className="min-w-0">
              <p className="font-medium">
                <span aria-hidden>{step.done ? '\u2713 ' : '\u25cb '}</span>
                {step.label}
              </p>
              <p className="text-xs text-muted-foreground">{step.detail}</p>
            </div>
            {!step.done && step.action && visibleTabs.has(step.action.tab) && (
              <Button size="sm" variant="outline" className="min-h-11" onClick={() => onOpenTab(step.action!.tab)}>
                {step.action.label}
              </Button>
            )}
            {!step.done && step.action && !visibleTabs.has(step.action.tab) && (
              <span className="text-xs text-muted-foreground">Not in your granted permissions</span>
            )}
          </div>
        ))}
        {!isOwner && (
          <p className="text-xs text-muted-foreground">
            Billing is owner-managed. If a step is locked by plan limits, ask your agency owner to upgrade.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function Stat({
  label,
  value,
  icon,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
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


function AgencyLifecycleActionsMount({ agencyId, isOwner }: { agencyId: string; isOwner: boolean }) {
  const { data: members } = useAgencyMembers(agencyId);
  return (
    <AgencyLifecycleActions
      agencyId={agencyId}
      isOwner={isOwner}
      isMember={!!members?.length || isOwner}
      members={(members ?? []) as any}
    />
  );
}
