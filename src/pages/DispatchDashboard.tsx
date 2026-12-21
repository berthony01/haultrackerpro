import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useViewMode } from '@/hooks/useViewMode';
import { useActingContext } from '@/hooks/useActingContext';
import { useRecruiterProfile } from '@/hooks/opportunities/useRecruiterProfile';
import { useRecruiterStaffPermissions } from '@/hooks/recruiter/useRecruiterStaffPermissions';
import { DispatchWorkspace } from '@/components/telegram/DispatchWorkspace';
import { CompanyDriverConnectionsPanel } from '@/components/dispatch/CompanyDriverConnectionsPanel';
import { DispatcherProofProfile } from '@/components/dispatch/DispatcherProofProfile';
import { CompanyRateDriverPanel } from '@/components/dispatch/CompanyRateDriverPanel';
import SEOHead from '@/components/SEOHead';
import { AppShell } from '@/components/layout/AppShell';
import { BrandedLoading } from '@/components/layout/BrandedLoading';
import { PendingInvitations } from '@/components/invites/PendingInvitations';
import { WorkspaceTabBar, TabPanel, useWorkspaceTab } from '@/components/layout/WorkspaceTabs';
import { FeedbackButton } from '@/components/FeedbackButton';

function ScopedDispatch({ recruiterId, companyName, owner, sharedText = '' }: { recruiterId: string; companyName: string; owner: boolean; sharedText?: string }) {
  const perms = useRecruiterStaffPermissions(recruiterId);
  const [searchParams] = useSearchParams();
  // Gate C post-hire handoff: /dispatch?connectEmail=<driver email>
  const connectEmail = searchParams.get('connectEmail') ?? '';
  const tabs = [{value:'loads',label:'Loads'}, ...(owner?[{value:'drivers',label:'Drivers'}]:[]), ...((owner||perms.canDispatchLoads||perms.canUpdateLoadStatus)?[{value:'proof',label:'Proof'}]:[]), ...((owner||perms.canDispatchLoads)?[{value:'rate',label:'Rate'}]:[])];
  const {active, setActive} = useWorkspaceTab(tabs, connectEmail && owner ? 'drivers' : 'loads');
  if (perms.isLoading) return <p role="status" className="premium-card p-5 text-sm text-muted-foreground">Loading Dispatch permissions…</p>;
  if (perms.error || !perms.canViewLoads) return (
    <div role="alert">
      <h1 className="text-2xl font-bold">Dispatch access required</h1>
      <p className="mt-2 text-muted-foreground">Your company owner controls access to view, assign, and update loads.</p>
      <Button className="mt-4 min-h-12" variant="outline" onClick={perms.refetch}>Check access again</Button>
    </div>
  );
  const viewOnly = !owner && !perms.canDispatchLoads && !perms.canUpdateLoadStatus;
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold nav-active-label">Company workspace</p>
          <p className="break-words text-xl font-bold">{companyName}</p>
          <p className="mt-2 max-w-xl text-sm text-muted-foreground">
            {viewOnly
              ? 'You have view-only access. You can see loads and status, but cannot assign loads, change status, or see agreed pay.'
              : 'The website and Telegram Mini App share assignments and load history. Enter the driver’s agreed pay when assigning a load.'}
          </p>
        </div>
        <FeedbackButton source={{ role: 'dispatcher', workspaceId: recruiterId, companyName }} />
      </header>
      <WorkspaceTabBar tabs={tabs} active={active} onChange={setActive} label="Dispatch sections" />
      <TabPanel active={active} value="loads"><div className="premium-card min-w-0 p-3 sm:p-5"><DispatchWorkspace recruiterId={recruiterId} sharedText={sharedText} /></div></TabPanel>
      {owner && <TabPanel active={active} value="drivers"><CompanyDriverConnectionsPanel recruiterId={recruiterId} initialEmail={connectEmail} /></TabPanel>}
      {(owner||perms.canDispatchLoads||perms.canUpdateLoadStatus) && <TabPanel active={active} value="proof"><DispatcherProofProfile recruiterId={recruiterId} /></TabPanel>}
      {(owner || perms.canDispatchLoads) && <TabPanel active={active} value="rate"><CompanyRateDriverPanel recruiterId={recruiterId} /></TabPanel>}
    </div>
  );
}
function OwnerDispatch({ sharedText = '' }: { sharedText?: string }) {
  const { profile, isLoading } = useRecruiterProfile();
  if (isLoading) return <p role="status" className="premium-card p-5 text-sm text-muted-foreground">Loading company…</p>;
  if (!profile?.id) return <div role="alert" className="premium-card space-y-3 p-5"><h1 className="text-xl font-bold">Company workspace not verified</h1><p className="text-sm text-muted-foreground">Your company workspace could not be verified. Return to your workspace and check your recruiter setup.</p></div>;
  return <ScopedDispatch key={profile.id} recruiterId={profile.id} companyName={profile.company_name ?? 'Your company'} owner sharedText={sharedText} />;
}
export default function DispatchDashboard() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  // PWA share target: a load texted/emailed to the dispatcher can be shared
  // straight into Dispatch; it lands in Add Load paste for review, never auto-posted.
  const sharedText = [searchParams.get('sharedTitle'), searchParams.get('sharedText'), searchParams.get('sharedUrl')].filter(Boolean).join('\n');
  const access = useViewMode();
  const acting = useActingContext();
  const { isLoading, error, recruiterHubAllowed, setViewMode } = access;
  const { isActingAsAssistant } = acting;
  useEffect(() => {
    if (!isLoading && !error && recruiterHubAllowed && !isActingAsAssistant) setViewMode('recruiter');
  }, [isLoading, error, recruiterHubAllowed, setViewMode, isActingAsAssistant]);

  let content: React.ReactNode;
  if (access.isLoading || acting.isLoadingManagedDrivers) content = <BrandedLoading label="Loading Dispatch workspace" />;
  else if (access.error || acting.isActingAsAssistant) content = <div role="alert" className="premium-card space-y-2 p-5"><h1 className="text-xl font-bold">Dispatch access required</h1><p className="text-sm text-muted-foreground">Dispatch is available in your own authorized company workspace.</p></div>;
  else if (access.recruiterAccessKind === 'capability' && access.recruiterCapabilityStatus === 'active' && access.recruiterOperationsAllowed) content = <OwnerDispatch key={user?.id} sharedText={sharedText} />;
  else if (access.staffLoading && access.recruiterCapabilityStatus === 'setup') content = <p role="status" className="premium-card p-5 text-sm text-muted-foreground">Checking team access…</p>;
  else if (access.recruiterCapabilityStatus !== null && access.recruiterAccessKind !== 'staff' && !access.staffSelectionRequired) content = <div role="alert" className="premium-card space-y-2 p-5"><h1 className="text-xl font-bold">Active company access required</h1><p className="text-sm text-muted-foreground">Check your workspace setup, then return to Dispatch.</p></div>;
  else if (access.staffLoading) content = <p role="status" className="premium-card p-5 text-sm text-muted-foreground">Checking team access…</p>;
  else if (access.staffWorkspaceError) content = <div role="alert" className="premium-card space-y-2 p-5"><h1 className="text-xl font-bold">Team access not verified</h1><p className="text-sm text-muted-foreground">Team access could not be verified. Try again from your workspace.</p></div>;
  else if (access.staffSelectionRequired) content = (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">Choose your Dispatch workspace</h1>
      {access.staffWorkspaces.map(workspace => (
        <Button className="min-h-12 w-full whitespace-normal" variant="outline" key={workspace.membershipId} onClick={() => access.selectStaffWorkspace(workspace.recruiterId)}>
          {workspace.companyName}
        </Button>
      ))}
    </div>
  );
  else if (access.recruiterAccessKind === 'staff' && access.recruiterHubAllowed && access.selectedStaffWorkspace) {
    const workspace = access.selectedStaffWorkspace;
    content = (
      <>
        <ScopedDispatch key={workspace.membershipId} recruiterId={workspace.recruiterId} companyName={workspace.companyName} owner={false} sharedText={sharedText} />
        {access.staffWorkspaces.length > 1 && <Button variant="outline" className="mt-4 min-h-12" onClick={access.clearStaffWorkspaceSelection}>Change company workspace</Button>}
      </>
    );
  } else content = (
    <div>
      <h1 className="text-2xl font-bold">No Dispatch workspace connected</h1>
      <p className="mt-2 text-muted-foreground">Ask your company owner to invite you as a team member with Dispatch permissions. If they already invited this exact email, the invitation appears above under Pending invitations and in your email. Drivers receive assigned loads in their own Driver dashboard.</p>
    </div>
  );

  return (
    <AppShell>
    <main className="mx-auto w-full min-w-0 max-w-5xl space-y-6 px-4 py-6">
      <SEOHead title="Dispatch | HaulTrackerPro" description="Your company Dispatch workspace." path="/dispatch" noindex />
      <Button asChild variant="outline" className="min-h-12">
        <Link to={access.recruiterHubAllowed ? '/dashboard?page=recruiter-access' : '/dashboard'}>Back to Recruiter</Link>
      </Button>
      <PendingInvitations onAccepted={() => window.location.reload()} />
      {content}
    </main>
    </AppShell>
  );
}
