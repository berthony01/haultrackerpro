import { useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
import { ArrowLeftRight, BookOpen, Building2, CheckCircle2, Circle, Copy, DollarSign, History, Inbox, LogOut, Package, Settings, Sparkles, UserCog, Users, ShieldCheck } from 'lucide-react';
import { MobileBottomNav, openGuidedHelpOrGuide, type MobileMoreItem, type MobileNavItem } from '@/components/layout/MobileBottomNav';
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
import { openHaulTrackerAssistant } from '@/components/assistant/HaulTrackerAssistantLauncher';
import { FeedbackButton } from '@/components/FeedbackButton';

/**
 * Private agency area. Anyone signed-in can create one personal agency profile
 * to manage their bookkeeping side-hustle. Members never gain access to a
 * driver's account just by joining — driver delegation stays explicit through
 * Driver Assistants invites.
 */
export default function AgencyDashboard() {
  const { user, signOut } = useAuth();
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
  const [searchParams,setSearchParams]=useSearchParams();
  const activeTab=searchParams.get('tab') ?? ((searchParams.get('plan')||searchParams.get('billing')) ? 'overview' : '');
  const setActiveTab=(tab:string)=>{const n=new URLSearchParams(searchParams); n.set('tab',tab); setSearchParams(n);};
  const manageRef = useRef<HTMLDivElement>(null);
  const manageHeadingRef = useRef<HTMLHeadingElement>(null);
  // Every shortcut that changes the middle lane must also bring that lane
  // into view and move focus there. Changing an off-screen tab looked like
  // "nothing happened" from the bottom checklist (Bert, Dec 18 2026).
  const openAgencyTab = (tab: string) => {
    setActiveTab(tab);
    requestAnimationFrame(() => {
      manageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      manageHeadingRef.current?.focus({ preventScroll: true });
    });
  };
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
    // With an agency, the workspace bottom nav renders inside (permission
    // filtered); the empty fragment keeps AppShell bottom clearance.
    // Without one, the generic signed-in nav applies.
    <AppShell mobileNav={agency ? <></> : undefined}>
    <div className="container mx-auto max-w-6xl px-4 py-4 lg:py-6 space-y-4 lg:space-y-6">
      <PageNav home={{ label: 'Agency', to: '/agency' }} trail={[{ label: 'Agency Console' }]} />
      {/* Fix Batch 5: the work queue is the first screen. Header explanation,
          lifecycle note, and tabs all sit below the day's work. */}
      <header data-mobile-role-home="agency" className="premium-card flex flex-wrap items-start justify-between gap-3 p-4 lg:gap-4 lg:p-5">
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-semibold text-primary">Agency Console</p>
          <h1 className="text-2xl font-black tracking-tight sm:text-3xl">What work needs doing today?</h1>
          <p className="hidden max-w-2xl text-sm text-muted-foreground lg:block">
            Manage client drivers from one place. Setup first if anything is unfinished,
            then today&apos;s work queue, then requests, clients, packages, and billing below.
            This workspace never touches your own driver loads or money.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {/* Phone: these three live in the bottom bar More sheet. */}
          <Button variant="outline" className="hidden min-h-11 lg:inline-flex" onClick={() => navigate('/start')}>
            Switch Workspace
          </Button>
          <Button variant="outline" className="hidden min-h-11 lg:inline-flex" data-testid="agency-guided-help" onClick={() => { if (!openHaulTrackerAssistant()) navigate('/how-to-use-haultrackerpro#agency-packages'); }}>
            Guided Help (free)
          </Button>
          <Button variant="outline" className="hidden min-h-11 lg:inline-flex" onClick={() => navigate('/how-to-use-haultrackerpro#agency-packages')}>
            Read the agency guide
          </Button>
          <FeedbackButton source={{ role: 'agency', workspaceId: agency?.id ?? null, companyName: agency?.name ?? null }} />
        </div>
      </header>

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
            { value: 'packages', label: 'Packages', show: showPackages },
            { value: 'settlements', label: 'Settlements', show: true },
            { value: 'overview', label: 'Setup & Billing', show: true },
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
          // Phone bottom nav: Requests / Clients / Money + More, with the
          // same permission gates as the tab row. Money is the existing
          // settlements tab value, so ?tab=settlements deep links hold.
          const agencyNavItems: MobileNavItem[] = [
            ...(showRequests ? [{ id: 'requests', label: 'Requests', icon: Inbox, active: safeActive === 'requests', onClick: () => openAgencyTab('requests') }] : []),
            ...(canViewClients ? [{ id: 'clients', label: 'Clients', icon: Users, active: safeActive === 'clients', onClick: () => openAgencyTab('clients') }] : []),
            { id: 'settlements', label: 'Money', icon: DollarSign, active: safeActive === 'settlements', onClick: () => openAgencyTab('settlements') },
          ];
          const agencyMoreItems: MobileMoreItem[] = [
            ...(showPackages ? [{ label: 'Packages', icon: Package, active: safeActive === 'packages', onClick: () => openAgencyTab('packages') }] : []),
            { label: 'Setup & Billing', icon: Settings, active: safeActive === 'overview', onClick: () => openAgencyTab('overview') },
            ...(canViewAudit ? [{ label: 'Activity', icon: History, active: safeActive === 'activity', onClick: () => openAgencyTab('activity') }] : []),
            ...(canViewTeam ? [{ label: 'Team', icon: UserCog, active: safeActive === 'team', onClick: () => openAgencyTab('team') }] : []),
            { label: 'Switch Workspace', icon: ArrowLeftRight, description: 'Choose a different workspace on this account.', onClick: () => navigate('/start') },
            { label: 'Guided Help', icon: Sparkles, description: 'Step-by-step help. Free.', onClick: () => openGuidedHelpOrGuide(navigate) },
            { label: 'Read the agency guide', icon: BookOpen, onClick: () => navigate('/how-to-use-haultrackerpro#agency-packages') },
            { label: 'Sign Out', icon: LogOut, onClick: () => void signOut() },
          ];
          return (
            <div className="space-y-5">
              <MobileBottomNav
                label="Agency"
                items={agencyNavItems}
                moreItems={agencyMoreItems}
                moreActive={['packages', 'overview', 'activity', 'team'].includes(safeActive)}
              />
              {/* 1. Setup / next action first. Never buried at the bottom. */}
              <AgencySetupChecklist
                agencyId={agency.id}
                agencyName={agency.name}
                isOwner={isOwner}
                canViewPackages={canViewPackages}
                canManagePackages={canManagePackages}
                visibleTabs={visibleTabValues}
                onOpenTab={openAgencyTab}
              />
              {/* 2. Today's work. */}
              <WorkQueueSection
                agencyId={agency.id}
                focusedWorkItemId={focusedWorkItemId}
                canViewAllWorkItems={canViewAllWorkItems}
                canManageWorkItems={canManageWorkItems}
              />
              {/* 3. Plain client funnel. */}
              <section aria-label="How clients come in" data-testid="agency-funnel" className="premium-card hidden space-y-3 p-5 lg:block">
                <div>
                  <h2 className="text-lg font-black">How clients come in</h2>
                  <p className="text-sm text-muted-foreground">Your agency funnel, in plain words. Nothing starts until the driver approves.</p>
                </div>
                <details><summary className="flex min-h-12 cursor-pointer items-center font-bold">Show the 5 steps</summary><ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {[
                    ['Share with drivers who may hire you', 'Copy your link from Setup & Billing. Post it on TikTok or Facebook, send it on WhatsApp, or turn it into a QR code for a flyer or business card.'],
                    ['Driver picks a package', 'The driver opens your link, signs in, picks the help they want, and sends a request. Sending a request gives you no access to their account.'],
                    ['You assign, driver approves access', 'In Requests, assign a team member. The driver then approves the exact access (Paperwork, Bookkeeper and Full Office presets) and can revoke it anytime.'],
                    ['Work lands in your queue', 'Tasks you owe that client, in one list. You only see what the driver approved.'],
                    ['Review and close out', 'Check the work, then mark it done. You charge the driver outside HaulTrackerPro; the package price is display text only.'],
                  ].map(([title, detail], i) => (
                    <li key={title} className="rounded-xl border border-border/70 bg-background/40 p-3">
                      <p className="text-xs font-bold text-primary">Step {i + 1}</p>
                      <p className="mt-1 text-sm font-bold">{title}</p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{detail}</p>
                    </li>
                  ))}
                </ol></details>
                {canViewClients && <AgencyClientSwitcher agencyId={agency.id} />}
                <div className="flex flex-wrap gap-2">
                  {visibleTabValues.has('requests') && <Button variant="outline" className="min-h-11" onClick={() => openAgencyTab('requests')}>Open Requests</Button>}
                  {visibleTabValues.has('clients') && <Button variant="outline" className="min-h-11" onClick={() => openAgencyTab('clients')}>Open Clients</Button>}
                  {visibleTabValues.has('packages') && <Button variant="outline" className="min-h-11" onClick={() => openAgencyTab('packages')}>Open Packages</Button>}
                  {!visibleTabValues.has('clients') && !visibleTabValues.has('requests') && !visibleTabValues.has('packages') && (
                    <p className="text-sm text-muted-foreground">Client, request, and package tools are not in your granted agency permissions. Your work queue above still shows work assigned to you.</p>
                  )}
                </div>
              </section>
              {/* 4. Manage lane. Every shortcut scrolls here and focuses the heading. */}
              <div ref={manageRef} className="scroll-mt-24 space-y-3" data-testid="agency-manage">
                <div>
                  <h2 ref={manageHeadingRef} tabIndex={-1} className="text-lg font-black outline-none">Manage your agency</h2>
                  <p className="hidden text-sm text-muted-foreground lg:block">Requests, clients, packages, settlements, setup, activity, and team. Pick one; it opens right here.</p>
                </div>
                <Tabs value={safeActive} onValueChange={setActiveTab} className="space-y-4">
                  <TabsList className="sticky-workspace-tabs hidden h-auto w-full flex-nowrap justify-start gap-1 overflow-x-auto rounded-2xl border border-border/60 bg-background/95 p-1 shadow-lg backdrop-blur lg:flex" data-testid="agency-tabs">
                    {tabs.map((t) => (
                      <TabsTrigger key={t.value} value={t.value} className="min-h-12 shrink-0 rounded-xl px-4 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">{t.label}</TabsTrigger>
                    ))}
                  </TabsList>
              <TabsContent value="overview" className="space-y-4">
                <MyProfessionalProfileCard context="agency" />
                <AgencyDetailCard agency={agency} canViewTeam={canViewTeam} />
                {isOwner && <TrialOfferCard family="agency" />}
                {isOwner && <AgencyPlanLimitsCard agencyId={agency.id} />}
                <AgencyOnboardingPanel agencyId={agency.id} />
                <AgencyLifecycleActionsMount agencyId={agency.id} agencyName={agency.name} ownerUserId={agency.owner_user_id} isOwner={isOwner} />
                {!isOwner && (
                  <p className="text-xs text-muted-foreground">
                    Billing and plan limits are managed by the agency owner.
                  </p>
                )}
                <AgencyLifecycleNote />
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
              </div>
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
            paid: Starter ${ASSISTANT_AGENCY_PLANS.agency_starter.monthlyPrice}/month
            (up to 10 driver clients), Team ${ASSISTANT_AGENCY_PLANS.agency_team.monthlyPrice}/month
            (up to 25), Growth ${ASSISTANT_AGENCY_PLANS.agency_growth.monthlyPrice}/month
            (up to 100), Scale ${ASSISTANT_AGENCY_PLANS.agency_scale.monthlyPrice}/month
            (up to 250). More than 250 driver clients needs a custom plan — contact us.
            Paid agency clients can stay on Driver Free.
            Until you subscribe, the request link, packages, client requests,
            delegations, work items, and adding members or clients stay locked.
            Viewing your profile and billing stay open. After you create the
            agency, you can start a 7-day free trial of Agency Starter
            ($29/month after, up to 10 driver clients, no card upfront) or choose a paid plan.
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
  agencyName,
  isOwner,
  canViewPackages,
  canManagePackages,
  visibleTabs,
  onOpenTab,
}: {
  agencyId: string;
  agencyName: string;
  isOwner: boolean;
  canViewPackages: boolean;
  canManagePackages: boolean;
  visibleTabs: ReadonlySet<string>;
  onOpenTab: (tab: string) => void;
}) {
  const { entitlement, hasRow, isLoading: entitlementLoading } = useAgencyEntitlement(agencyId);
  // View permission is enough to know whether a package exists. Manage-only
  // members cannot see the list, so that step stays unknown for them instead
  // of falsely showing incomplete.
  const { data: packages, isLoading: packagesLoading } = useAgencyPackages(agencyId, {
    enabled: canViewPackages,
  });
  const { data: clients, isLoading: clientsLoading } = useAgencyClients(agencyId);
  const { data: members, isLoading: membersLoading } = useAgencyMembers(agencyId);

  if (entitlementLoading || clientsLoading || membersLoading || (canViewPackages && packagesLoading)) {
    return (
      <section className="premium-card space-y-3 p-5" data-testid="agency-setup-checklist" aria-busy="true">
        <h2 className="text-lg font-black">Agency setup</h2>
        <p className="text-sm text-muted-foreground">Checking what is done and what is next…</p>
        <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full w-1/3 rounded-full bg-primary/60" /></div>
      </section>
    );
  }

  const paidActive = hasRow && ['active', 'trialing', 'manual_beta'].includes(entitlement.status); // trial-allowlist: Stripe status value, not user copy
  const packageCount = canViewPackages ? (packages?.length ?? 0) : null;
  const clientCount = clients?.length ?? 0;
  const activeMembers = (members ?? []).filter((m) => m.status === 'active').length;

  type Step = {
    label: string;
    detail: string;
    done: boolean;
    optional?: boolean;
    action?: { label: string; tab: string };
  };
  const steps: Step[] = [
    {
      label: 'Agency plan is active',
      detail: paidActive
        ? entitlement.status === 'manual_beta'
          ? 'Manual beta access is active. Agency operations are unlocked; no payment was taken for this access.'
          : 'Plan is active. Agency operations are unlocked.'
        : `Start with Agency Starter at $${ASSISTANT_AGENCY_PLANS.agency_starter.monthlyPrice}/month after a 7-day trial (up to 10 driver clients), or choose Team, Growth, or Scale in Setup & Billing.`,
      done: paidActive,
      action: isOwner ? { label: 'Open Setup & Billing', tab: 'overview' } : undefined,
    },
    {
      label: 'Create a service package',
      detail:
        packageCount === null
          ? 'You can manage packages, but package viewing is not in your granted permissions.'
          : packageCount > 0
            ? `${packageCount} package${packageCount === 1 ? '' : 's'} ready for drivers to pick.`
            : 'Drivers pick a package when they request your help. Create your first one in Packages.',
      done: (packageCount ?? 0) > 0,
      action: { label: 'Open Packages', tab: 'packages' },
    },
    {
      label: 'Share with drivers who may hire you',
      detail:
        paidActive && (packageCount ?? 0) > 0
          ? 'Ready to share. Copy your link from Setup & Billing, then post it on TikTok or Facebook, send it on WhatsApp, or turn it into a QR code for a flyer.'
          : 'Your share link lives in Setup & Billing. Share it with drivers who may hire you after your plan and first package are ready.',
      // Sharing itself happens outside the platform, so never claim it is
      // done. This step completes when the first client arrives.
      done: clientCount > 0,
      action: { label: 'Get my share link', tab: 'overview' },
    },
    {
      label: 'First driver approves access',
      detail:
        clientCount > 0
          ? `${clientCount} active client${clientCount === 1 ? '' : 's'}. Open their records from Clients.`
          : 'When a driver requests help, assign a member in Requests. The driver approves before anyone can act.',
      done: clientCount > 0,
      action: { label: 'Open Requests', tab: 'requests' },
    },
    {
      label: 'Invite your team',
      detail:
        activeMembers > 1
          ? 'Team members are active.'
          : 'Optional. Solo is fine; invite teammates when the client list grows.',
      done: activeMembers > 1,
      optional: true,
      action: { label: 'Open Team', tab: 'team' },
    },
  ];
  const required = steps.filter((step) => !step.optional);
  const doneCount = required.filter((step) => step.done).length;
  const nextStep = required.find((step) => !step.done);
  if (!nextStep) return null;
  const pct = Math.round((doneCount / required.length) * 100);

  return (
    <section className="premium-card space-y-4 p-5" data-testid="agency-setup-checklist" aria-label="Agency setup checklist">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wide text-primary">{agencyName}</p>
          <h2 className="text-xl font-black">Finish setting up your agency</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {doneCount} of {required.length} required steps done. Your next step is highlighted.
            Every button opens the right section below and scrolls you to it.
          </p>
        </div>
        <Badge variant="outline" className="min-h-8 px-3 text-sm">{pct}% ready</Badge>
      </div>
      <div
        className="h-2.5 overflow-hidden rounded-full"
        data-testid="agency-setup-progress-track"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Agency setup ${pct}% complete`}
        style={{ backgroundColor: 'hsl(220 30% 18%)' }}
      >
        <div
          className="h-full rounded-full transition-all"
          data-testid="agency-setup-progress-fill"
          style={{ width: `${pct}%`, backgroundColor: 'hsl(25 100% 50%)' }}
        />
      </div>
      <ol className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {steps.map((step, index) => {
          const isNext = step === nextStep;
          return (
            <li
              key={step.label}
              className={`flex h-full flex-col gap-2 rounded-xl border p-4 ${
                isNext
                  ? 'border-primary/70 bg-primary/10 shadow-[0_0_0_1px_hsl(var(--primary)/0.35)]'
                  : 'border-border/70 bg-background/40'
              }`}
            >
              <div className="flex items-start gap-2">
                {step.done ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden />
                ) : (
                  <Circle className={`mt-0.5 h-5 w-5 shrink-0 ${isNext ? 'text-primary' : 'text-muted-foreground'}`} aria-hidden />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                    {step.optional ? 'Optional' : `Step ${index + 1}`}{isNext ? ' · Next step' : step.done ? ' · Done' : ''}
                  </p>
                  <h3 className="text-base font-black leading-snug">{step.label}</h3>
                </div>
              </div>
              <p className="flex-1 text-sm leading-relaxed text-muted-foreground">{step.detail}</p>
              {!step.done && step.action && visibleTabs.has(step.action.tab) && (
                <Button
                  className="min-h-11 w-full"
                  variant={isNext ? 'default' : 'outline'}
                  onClick={() => onOpenTab(step.action!.tab)}
                >
                  {step.action.label}
                </Button>
              )}
              {!step.done && step.action && !visibleTabs.has(step.action.tab) && (
                <p className="rounded-lg border border-border/70 px-3 py-2 text-sm text-muted-foreground">
                  Not in your granted permissions. Ask the agency owner to grant it.
                </p>
              )}
              {!step.done && !step.action && (
                <p className="rounded-lg border border-border/70 px-3 py-2 text-sm text-muted-foreground">
                  Billing is managed by the agency owner.
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {!isOwner && (
        <p className="text-sm text-muted-foreground">
          Billing and plan limits are owner-managed. If a step is locked, ask your agency owner.
        </p>
      )}
      {canManagePackages && !canViewPackages && (
        <p className="text-sm text-muted-foreground">
          You can create packages in Packages even though viewing existing packages is not granted.
        </p>
      )}
    </section>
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


function AgencyLifecycleActionsMount({ agencyId, agencyName, ownerUserId, isOwner }: { agencyId: string; agencyName: string; ownerUserId?: string; isOwner: boolean }) {
  const { data: members } = useAgencyMembers(agencyId);
  return (
    <AgencyLifecycleActions
      agencyId={agencyId}
      agencyName={agencyName}
      ownerUserId={ownerUserId}
      isOwner={isOwner}
      isMember={!!members?.length || isOwner}
      members={(members ?? []) as any}
    />
  );
}
