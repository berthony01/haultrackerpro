import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft, Building2, CheckCircle2, EyeOff, Inbox, Loader2, MailCheck,
  ShieldCheck, TriangleAlert, UserCheck,
} from 'lucide-react';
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

/** Initial tile so each company reads as a distinct, scannable row. */
function CompanyMark({ name }: { name?: string | null }) {
  const initial = (name ?? 'C').trim().charAt(0).toUpperCase() || 'C';
  return (
    <span aria-hidden="true"
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-base font-black text-primary">
      {initial}
    </span>
  );
}

function SectionHeading({ id, icon: Icon, title, count, blurb }: {
  id: string; icon: typeof MailCheck; title: string; count: number; blurb: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-border/60 bg-muted/30">
          <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
        </span>
        <h2 id={id} className="text-lg font-bold tracking-tight">{title}</h2>
        <span aria-label={`${count} total`}
          className="rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-bold text-primary">
          {count}
        </span>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{blurb}</p>
    </div>
  );
}

function EmptyState({ icon: Icon, title, body }: { icon: typeof Inbox; title: string; body: string }) {
  return (
    <div className="premium-card flex flex-col items-center gap-2 px-5 py-8 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full border border-border/60 bg-muted/30">
        <Icon className="h-5 w-5 text-muted-foreground" aria-hidden="true" />
      </span>
      <p className="font-semibold">{title}</p>
      <p className="max-w-md text-sm leading-relaxed text-muted-foreground">{body}</p>
    </div>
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

  if (query.isLoading) return (
    <div role="status" aria-label="Loading company connections" className="premium-card space-y-3 p-5">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        Loading company connections…
      </p>
      <div aria-hidden="true" className="space-y-2">
        <div className="skeleton-shimmer h-14" />
        <div className="skeleton-shimmer h-14" />
      </div>
    </div>
  );
  if (query.error) return (
    <div role="alert" className="premium-card space-y-3 p-5">
      <p className="flex items-center gap-2 font-semibold">
        <TriangleAlert className="h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
        Company connections could not be verified.
      </p>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Nothing was changed. Check your connection and try again.
      </p>
      <Button className="min-h-12" variant="outline" onClick={() => void query.refetch()}>Retry</Button>
    </div>
  );
  const invites = [
    ...(query.data?.invites ?? []).map(invite => ({ ...invite, legacy: false as const })),
    ...(query.data?.relationships ?? []).filter(row => row.status === 'invited').map(row => ({ ...row, legacy: true, expires_at: null })),
  ];
  const connected = (query.data?.relationships ?? []).filter(row => row.status === 'active');
  return (
    <div className="space-y-8">
      {feedback && (
        <p role={feedback.error ? 'alert' : 'status'}
          className={`flex items-start gap-2.5 rounded-xl border p-4 text-sm font-medium ${feedback.error
            ? 'border-destructive/40 bg-destructive/10'
            : 'border-success/40 bg-success/10'}`}>
          {feedback.error
            ? <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />}
          {feedback.message}
        </p>
      )}
      <section className="space-y-4" aria-labelledby="pending-company-connections">
        <SectionHeading id="pending-company-connections" icon={MailCheck}
          title="Requests to review" count={invites.length}
          blurb="Review the company name and consent details before accepting or declining. Nothing connects until you approve it." />
        {invites.length === 0 && (
          <EmptyState icon={Inbox} title="No pending requests"
            body="Ask your company to invite the verified email you use here. You can return to the dashboard without connecting." />
        )}
        {invites.map(invite => (
          <article key={invite.id} className="premium-card space-y-4 p-5 sm:p-6">
            <div className="flex min-w-0 items-start gap-3.5">
              <CompanyMark name={invite.company_name} />
              <div className="min-w-0 flex-1">
                <h3 className="break-words text-lg font-bold tracking-tight">{invite.company_name || 'Company workspace'}</h3>
                <p className="mt-0.5 text-xs font-semibold uppercase tracking-wider text-primary">
                  Connection request
                </p>
              </div>
              {invite.expires_at && (
                <span className="shrink-0 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
                  Expires {invite.expires_at.slice(0, 10)}
                </span>
              )}
            </div>
            <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                What you are approving
              </p>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{COMPANY_CONNECTION_CONSENT}</p>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="btn-orange-glow min-h-12 flex-1 font-bold" disabled={busy}
                onClick={() => void handleResponse(invite.id, true, invite.legacy)}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />}
                Accept connection
              </Button>
              <Button className="min-h-12 flex-1 sm:flex-none sm:px-8" variant="outline" disabled={busy}
                onClick={() => void handleResponse(invite.id, false, invite.legacy)}>
                Decline
              </Button>
            </div>
          </article>
        ))}
      </section>
      <section className="space-y-4" aria-labelledby="active-company-connections">
        <SectionHeading id="active-company-connections" icon={Building2}
          title="Connected companies" count={connected.length}
          blurb="These companies can assign work under the access you approved. Disconnecting keeps your existing records." />
        {connected.length === 0 && (
          <EmptyState icon={Building2} title="No companies connected yet"
            body="After you accept a request, that company will appear here. You can disconnect later and keep your existing records." />
        )}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {connected.map(company => (
            <div key={company.id} className="premium-card flex min-w-0 flex-wrap items-center gap-3.5 p-4 sm:p-5">
              <CompanyMark name={company.company_name} />
              <div className="min-w-0 flex-1">
                <p className="break-words font-bold">{company.company_name || 'Company workspace'}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-success">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Connected with your approval
                </p>
              </div>
              <Button className="min-h-12" variant="outline" disabled={busy}
                onClick={() => setDisconnecting(company)}>Disconnect</Button>
            </div>
          ))}
        </div>
      </section>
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

const TRUST_POINTS = [
  { icon: UserCheck, label: 'You approve every company' },
  { icon: EyeOff, label: 'Private by default' },
  { icon: ShieldCheck, label: 'No secret blacklist' },
];

export default function DriverCompanyConnections() {
  const access = useViewMode();
  const acting = useActingContext();
  const loading = access.isLoading || acting.isLoadingManagedDrivers;
  const allowed = !loading && !access.error && access.driverWorkspaceAllowed && !acting.isActingAsAssistant;
  return (
    <AppShell><main className="w-full px-4 py-6 sm:px-6 sm:py-8">
      <SEOHead title="Company connections | HaulTrackerPro" description="Manage company connections to your driver account." path="/driver/company-connections" noindex />
      <div className="mx-auto w-full max-w-4xl space-y-8">
      <Button asChild variant="outline" className="min-h-12 gap-2">
        <Link to="/dashboard" onClick={() => { if (allowed) access.setViewMode('driver'); }}>
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to dashboard
        </Link>
      </Button>
      <header className="premium-card relative overflow-hidden p-6 sm:p-8">
        <div aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-primary/15 blur-3xl" />
        <div className="relative space-y-5">
          <div>
            <p className="text-label">Driver workspace</p>
            <h1 className="mt-1.5 text-3xl font-black tracking-tight sm:text-4xl">Company connections</h1>
            <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Choose which companies can assign loads to your driver account, and review
              every request before you approve it. Your report card below belongs to you:
              companies only see what you choose to share.
            </p>
          </div>
          <ul className="flex flex-wrap gap-2" aria-label="How connections protect you">
            {TRUST_POINTS.map(({ icon: Icon, label }) => (
              <li key={label}
                className="flex items-center gap-2 rounded-full border border-primary/25 bg-primary/10 px-3.5 py-2 text-xs font-bold text-foreground">
                <Icon className="h-4 w-4 text-primary" aria-hidden="true" />
                {label}
              </li>
            ))}
          </ul>
          <div className="rounded-xl border border-border/60 bg-muted/20 p-4 sm:p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold">
              <ShieldCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              Why connections matter
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
              Approval lets a company assign and update its loads and share settlements
              with you. Your other loads, personal expenses, tax settings, and account
              access stay private.
            </p>
          </div>
        </div>
      </header>
      {loading ? (
        <p role="status" className="premium-card flex items-center gap-2 p-5 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
          Checking your driver access…
        </p>
      ) : allowed ? (<><DriverConnections /><DriverReportCardPanel /></>) : (
        <div role="alert" className="premium-card space-y-3 p-5 sm:p-6">
          <p className="font-semibold">Open your own active driver workspace to review company requests.</p>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Company connections and your report card are private to your driver account,
            so they only open inside your own workspace.
          </p>
          <Button asChild className="min-h-12"><Link to="/start">Choose a workspace</Link></Button>
        </div>
      )}
      </div>
    </main></AppShell>
  );
}
