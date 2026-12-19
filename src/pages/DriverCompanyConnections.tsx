import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Building2, CheckCircle2, Eye, Lock, MailCheck, ShieldCheck, UserCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { COMPANY_CONNECTION_CONSENT } from '@/components/dispatch/CompanyDriverConnectionsPanel';
import { useActingContext } from '@/hooks/useActingContext';
import { AppShell } from '@/components/layout/AppShell';
import {
  useCompanyConnectionAction, useCompanyDriverConnections, type CompanyDriverConnection,
} from '@/hooks/useCompanyDriverConnections';
import { useViewMode } from '@/hooks/useViewMode';
import {
  useAcceptMyCarrierDriverRelationship, useDeclineMyCarrierDriverRelationship,
  useEndCarrierDriverRelationship,
} from '@/hooks/settlements/useSettlementData';
import SEOHead from '@/components/SEOHead';
import { DriverReportCardPanel } from '@/components/proof/DriverReportCardPanel';

function initials(name?: string | null) {
  const parts = (name || 'Company workspace').trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || 'C';
}

function CompanyMark({ name }: { name?: string | null }) {
  return (
    <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 text-sm font-black tracking-wide text-primary">
      {initials(name)}
    </span>
  );
}

function DriverConnections() {
  const query = useCompanyDriverConnections();
  const respond = useCompanyConnectionAction();
  const acceptLegacy = useAcceptMyCarrierDriverRelationship();
  const declineLegacy = useDeclineMyCarrierDriverRelationship();
  const disconnect = useEndCarrierDriverRelationship();
  const [disconnecting, setDisconnecting] = useState<CompanyDriverConnection | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; error?: boolean } | null>(null);
  const busy = respond.isPending || acceptLegacy.isPending || declineLegacy.isPending || disconnect.isPending;

  async function handleResponse(id: string, accept: boolean, legacy = false) {
    setFeedback(null);
    try {
      if (legacy) {
        const mutation = accept ? acceptLegacy : declineLegacy;
        await mutation.mutateAsync({ _relationship_id: id });
      } else {
        const response = await respond.mutateAsync({
          fn: 'company_driver_respond', args: { _invite_id: id, _accept: accept },
        }) as { status?: string; relationship_id?: string } | null;
        if (response?.status !== (accept ? 'accepted' : 'declined') || (accept && !response.relationship_id)) {
          throw new Error('Unconfirmed response');
        }
      }
      setFeedback({ message: accept ? 'Company connected. Look for assigned loads under Loads.' : 'Request declined.' });
    } catch {
      setFeedback({ message: 'Your response could not be confirmed. Refresh your connections and try again.', error: true });
    }
  }

  async function handleDisconnect() {
    if (!disconnecting) return;
    setFeedback(null);
    try {
      await disconnect.mutateAsync({ _relationship_id: disconnecting.id });
      setDisconnecting(null);
      setFeedback({ message: 'Company disconnected. Your load and settlement history stays in your account.' });
    } catch {
      setDisconnecting(null);
      setFeedback({ message: 'The disconnect could not be confirmed. Refresh your connections and try again.', error: true });
    }
  }

  if (query.isLoading) return <p role="status" className="premium-card p-6 text-sm text-muted-foreground">Loading company connections…</p>;
  if (query.error) return (
    <div role="alert" className="premium-card space-y-3 p-6">
      <p>Company connections could not be verified.</p>
      <Button className="min-h-12" variant="outline" onClick={() => void query.refetch()}>Retry</Button>
    </div>
  );
  const invites = [
    ...(query.data?.invites ?? []).map(invite => ({ ...invite, legacy: false as const })),
    ...(query.data?.relationships ?? []).filter(row => row.status === 'invited').map(row => ({ ...row, legacy: true, expires_at: null })),
  ];
  const connected = (query.data?.relationships ?? []).filter(row => row.status === 'active');
  return (
    <div className="space-y-5">
      {feedback && <p role={feedback.error ? 'alert' : 'status'} className="rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm font-medium">{feedback.message}</p>}
      <div className="grid grid-cols-2 gap-3" aria-label="Connection summary">
        <div className="premium-card p-4 sm:p-5">
          <p className="text-label">Requests to review</p>
          <p className="mt-2 text-3xl font-black tracking-tight">{invites.length}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Nothing connects until you approve it.</p>
        </div>
        <div className="premium-card p-4 sm:p-5">
          <p className="text-label">Connected companies</p>
          <p className="mt-2 text-3xl font-black tracking-tight">{connected.length}</p>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Only approved companies can assign work.</p>
        </div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
      <section className="premium-card space-y-4 p-5 sm:p-6" aria-labelledby="pending-company-connections">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><MailCheck className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 id="pending-company-connections" className="text-lg font-bold tracking-tight">Requests to review</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">Review the company name and consent details before accepting or declining.</p>
          </div>
        </div>
        {invites.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-muted/10 px-5 py-8 text-center">
            <CheckCircle2 className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
            <p className="mt-3 font-semibold">No pending requests</p>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">Ask your company to invite the verified email you use here. You can return to the dashboard without connecting.</p>
          </div>
        )}
        {invites.map(invite => (
          <article key={invite.id} className="space-y-4 rounded-2xl border border-primary/25 bg-primary/[0.04] p-4 sm:p-5">
            <div className="flex min-w-0 items-center gap-3">
              <CompanyMark name={invite.company_name} />
              <div className="min-w-0">
                <h3 className="break-words text-lg font-bold tracking-tight">{invite.company_name || 'Company workspace'}</h3>
                <p className="text-xs font-semibold uppercase tracking-widest text-primary">Waiting for your approval</p>
              </div>
            </div>
            <p className="text-sm leading-relaxed text-muted-foreground">{COMPANY_CONNECTION_CONSENT}</p>
            {invite.expires_at && <p className="text-xs text-muted-foreground">Request expires {invite.expires_at.slice(0, 10)}.</p>}
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="min-h-12 flex-1" disabled={busy} onClick={() => void handleResponse(invite.id, true, invite.legacy)}>Accept connection</Button>
              <Button className="min-h-12 flex-1" variant="outline" disabled={busy} onClick={() => void handleResponse(invite.id, false, invite.legacy)}>Decline</Button>
            </div>
          </article>
        ))}
      </section>
      <section className="premium-card space-y-4 p-5 sm:p-6" aria-labelledby="active-company-connections">
        <div className="flex items-start gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Building2 className="h-5 w-5" aria-hidden="true" /></span>
          <div className="min-w-0">
            <h2 id="active-company-connections" className="text-lg font-bold tracking-tight">Connected companies</h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">These companies can assign work under the access you approved.</p>
          </div>
        </div>
        {connected.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-muted/10 px-5 py-8 text-center">
            <Building2 className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <p className="mt-3 font-semibold">No companies connected yet</p>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">After you accept a request, that company will appear here. You can disconnect later and keep your existing records.</p>
          </div>
        )}
        {connected.map(company => (
          <div key={company.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/60 bg-muted/10 p-4">
            <div className="flex min-w-0 items-center gap-3">
              <CompanyMark name={company.company_name} />
              <div className="min-w-0">
                <p className="break-words font-bold">{company.company_name || 'Company workspace'}</p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-primary"><CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Connected</p>
              </div>
            </div>
            <Button className="min-h-12" variant="outline" disabled={busy} onClick={() => setDisconnecting(company)}>Disconnect</Button>
          </div>
        ))}
      </section>
      </div>
      <AlertDialog open={!!disconnecting} onOpenChange={open => { if (!open && !busy) setDisconnecting(null); }}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">Disconnect from {disconnecting?.company_name}?</AlertDialogTitle>
            <AlertDialogDescription>Your company will lose access to assign and update these loads. Your records remain in your account.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={busy}>Keep connected</AlertDialogCancel>
            <Button className="min-h-12" variant="destructive" disabled={busy} onClick={() => void handleDisconnect()}>Disconnect company</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function DriverCompanyConnections() {
  const access = useViewMode();
  const acting = useActingContext();
  const loading = access.isLoading || acting.isLoadingManagedDrivers;
  const allowed = !loading && !access.error && access.driverWorkspaceAllowed && !acting.isActingAsAssistant;
  return (
    <AppShell><main className="w-full px-4 py-6 sm:px-6 sm:py-8">
      <SEOHead title="Company connections | HaulTrackerPro" description="Manage company connections to your driver account." path="/driver/company-connections" noindex />
      <div className="mx-auto w-full max-w-6xl space-y-5 sm:space-y-6">
      <Button asChild variant="ghost" className="min-h-12 gap-2 px-2">
        <Link to="/dashboard" onClick={() => { if (allowed) access.setViewMode('driver'); }}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to dashboard
        </Link>
      </Button>
      <header className="premium-card overflow-hidden">
        <div className="bg-[radial-gradient(ellipse_at_top_right,hsl(25_100%_50%/0.16),transparent_55%)] p-5 sm:p-8">
          <p className="text-label">Driver workspace</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Company connections</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">Choose which companies can assign loads to your driver account, and review every request before you approve it.</p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
              <UserCheck className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-bold">You approve first</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Approval lets a company assign and update its loads and share settlements with you.</p>
            </div>
            <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
              <Lock className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-bold">Your money stays private</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Your other loads, personal expenses, tax settings, and account access stay private.</p>
            </div>
            <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
              <Eye className="h-5 w-5 text-primary" aria-hidden="true" />
              <h2 className="mt-3 text-sm font-bold">You see your record</h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Your report card below is yours. You choose if, and what, to share.</p>
            </div>
          </div>
          <p className="mt-5 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span><span className="font-bold text-foreground">Why connections matter.</span> A connection is permission you grant, and permission you can take back.</span>
          </p>
        </div>
      </header>
      {loading ? <p role="status" className="premium-card p-6 text-sm text-muted-foreground">Checking your driver access…</p> : allowed ? (<><DriverConnections /><DriverReportCardPanel /></>) : (
        <div role="alert" className="premium-card space-y-3 p-6">
          <p>Open your own active driver workspace to review company requests.</p>
          <Button asChild className="min-h-12"><Link to="/start">Choose a workspace</Link></Button>
        </div>
      )}
      </div>
    </main></AppShell>
  );
}
