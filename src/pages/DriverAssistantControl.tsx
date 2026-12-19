import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { PageNav } from '@/components/layout/PageNav';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import {
  ArrowRight, Building2, CheckCircle2, Clock3, Eye, History, Inbox,
  LockKeyhole, MailCheck, ShieldCheck, Sparkles, UserCheck, Users,
} from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { PayEditApprovalPanel } from '@/components/assistant/PayEditApprovalPanel';
import { InviteAssistantDialog } from '@/components/assistants/InviteAssistantDialog';
import { DriverAssistantActivityLog } from '@/components/assistants/DriverAssistantActivityLog';
import { useSubscription } from '@/hooks/useSubscription';
import { driverProState } from '@/lib/planTrials';
import { useAuth } from '@/hooks/useAuth';
import { useAssistants } from '@/hooks/useAssistants';
import { useAssistantsWithSource, type AssistantWithSourceRow } from '@/hooks/useAssistantsWithSource';
import {
  useMyAgencyRequests, useMyDriverAgencyAudit, useMyPendingDelegations,
  useRevokeAgencyDelegation, formatAgencyAuditAction,
} from '@/hooks/useAgencyWorkflow';
import { ASSISTANT_PERMISSION_KEYS, PERMISSION_LABELS } from '@/lib/assistantPermissions';
import { openHaulTrackerAssistant } from '@/components/assistant/HaulTrackerAssistantLauncher';

/**
 * Driver Assistant Control. Every source is scoped server-side to the
 * signed-in driver; this page never accepts a driver id from the URL.
 */
export default function DriverAssistantControl() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const assistantsQuery = useAssistantsWithSource();
  const pendingQuery = useMyPendingDelegations();
  const requestsQuery = useMyAgencyRequests();
  const auditQuery = useMyDriverAgencyAudit(50);
  const sub = useSubscription();
  const pro = driverProState(sub.planKey, sub.status, sub.currentPeriodEnd);
  const hasProAccess = pro.paidPro || pro.trialActive;

  if (loading) {
    return <AppShell><main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6" aria-busy="true">
      <div className="premium-card space-y-4 p-6 sm:p-8">
        <div className="h-4 w-36 animate-pulse rounded bg-muted" />
        <div className="h-10 w-72 max-w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-full max-w-xl animate-pulse rounded bg-muted" />
      </div>
    </main></AppShell>;
  }
  if (!user) {
    return <AppShell><main className="mx-auto w-full max-w-xl px-4 py-10 sm:px-6">
      <section className="premium-card space-y-4 p-6 text-center sm:p-8">
        <ShieldCheck className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
        <h1 className="text-2xl font-black tracking-tight">Sign in to manage assistant access</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">Only you can see who helps with your account, what they can do, and when access ends.</p>
        <Button asChild className="min-h-12 w-full"><Link to="/auth?next=%2Fdriver%2Fassistant-control">Sign in</Link></Button>
      </section>
    </main></AppShell>;
  }

  const assistants = assistantsQuery.data ?? [];
  const active = assistants.filter((a) => a.status === 'active');
  const pendingInvites = assistants.filter((a) => a.status === 'pending');
  const past = assistants.filter((a) => a.status === 'revoked' || a.status === 'expired');
  const pendingApprovals = pendingQuery.data ?? [];
  const waitingCount = pendingApprovals.length + pendingInvites.length;
  const summaryLoading = assistantsQuery.isLoading || pendingQuery.isLoading;
  const summaryError = !summaryLoading && (!!assistantsQuery.error || !!pendingQuery.error);
  const verdict = summaryLoading
    ? 'Checking who has access to your account.'
    : summaryError
      ? 'Assistant access could not be verified. Nothing was changed; try again below.'
      : pendingApprovals.length > 0
        ? `${pendingApprovals.length} agency ${pendingApprovals.length === 1 ? 'request needs' : 'requests need'} your decision.`
        : active.length > 0
          ? `${active.length} ${active.length === 1 ? 'person has' : 'people have'} access you approved.${pendingInvites.length > 0 ? ` ${pendingInvites.length} invite${pendingInvites.length === 1 ? '' : 's'} waiting to be accepted.` : ''}`
          : pendingInvites.length > 0
            ? `Nobody has assistant access yet. ${pendingInvites.length} invite${pendingInvites.length === 1 ? ' is' : 's are'} waiting to be accepted.`
            : 'Nobody has assistant access right now.';

  return (
    <AppShell>
      <main className="mx-auto w-full max-w-6xl space-y-5 px-4 py-6 sm:space-y-6 sm:px-6 sm:py-8">
        <PageNav trail={[{ label: 'Assistant control' }]} />

        <header className="premium-card overflow-hidden">
          <div className="bg-[radial-gradient(ellipse_at_top_right,hsl(25_100%_50%/0.16),transparent_55%)] p-5 sm:p-8">
            <p className="text-label">Driver workspace</p>
            <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <h1 className="text-3xl font-black tracking-tight sm:text-4xl">Assistant control</h1>
                <p className="mt-3 text-base font-semibold leading-relaxed">{verdict}</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
                  Invite a trusted helper, choose exactly what they can see and do, watch their activity, and end access anytime.
                </p>
              </div>
              <Badge className="min-h-8 px-3" variant={hasProAccess ? 'default' : 'secondary'}>
                {pro.trialActive ? 'Driver Pro trial active' : hasProAccess ? 'Driver Pro active' : 'Driver Free'}
              </Badge>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-3" aria-label="Assistant access summary">
              <SummaryStat label="Active assistants" value={summaryLoading || summaryError ? '—' : active.length} note={summaryLoading ? 'Checking' : summaryError ? 'Could not verify' : 'Access you approved'} />
              <SummaryStat label="Waiting" value={summaryLoading || summaryError ? '—' : waitingCount} note={summaryLoading ? 'Checking' : summaryError ? 'Could not verify' : 'Invites and agency approvals'} />
              <SummaryStat label="Your control" value="Anytime" note="Revoke access immediately" />
            </div>

            <ol className="mt-5 grid gap-3 text-sm sm:grid-cols-3">
              <Step icon={MailCheck} title="1. Invite" body="Send an invite to the assistant's exact email." />
              <Step icon={Eye} title="2. Choose access" body="Pick a plain preset, then adjust permissions." />
              <Step icon={LockKeyhole} title="3. Stay in control" body="Review activity and revoke whenever you want." />
            </ol>
            <div className="mt-5 flex flex-col gap-2 sm:flex-row">
              <Button variant="outline" className="min-h-12" data-testid="assistant-control-guided-help"
                onClick={() => { if (!openHaulTrackerAssistant()) navigate('/docs/roles-access-relationships'); }}>
                Guided Help (free)
              </Button>
              <Button variant="outline" className="min-h-12" onClick={() => navigate('/docs/roles-access-relationships')}>
                Read the assistant guide
              </Button>
            </div>
          </div>
        </header>

        <PayEditApprovalPanel />

        <section className="premium-card overflow-hidden" data-testid="invite-assistant-card" aria-labelledby="invite-assistant-heading">
          <div className="grid gap-0 lg:grid-cols-[1.35fr_1fr]">
            <div className="space-y-4 p-5 sm:p-7">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Users className="h-5 w-5" aria-hidden="true" /></span>
                <div>
                  <h2 id="invite-assistant-heading" className="text-xl font-black tracking-tight">Invite your own assistant</h2>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
                    {hasProAccess
                      ? pro.trialActive
                        ? 'Your Driver Pro trial includes one direct assistant. Invite them now and choose their access before they accept.'
                        : 'Driver Pro includes one direct assistant. Choose their access before they accept.'
                      : 'A direct assistant needs Driver Pro or its 7-day trial. If a paid agency manages your account, you can stay on Driver Free.'}
                  </p>
                </div>
              </div>
              <ul className="grid gap-2 text-sm sm:grid-cols-2">
                {['Assistant pays no HaulTrackerPro fee', 'Direct assistant can help up to 3 Pro or trial drivers free', 'Billing and account settings stay private', 'Pay edits still need your OK'].map((item) => (
                  <li key={item} className="flex gap-2 rounded-xl border border-border/60 bg-muted/10 p-3">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" /><span>{item}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-col gap-2 sm:flex-row">
                {hasProAccess ? <InviteAssistantDialog /> : (
                  <>
                    <Button className="min-h-12" onClick={() => navigate('/pricing')}>See Driver Pro and 7-day trial <ArrowRight className="ml-2 h-4 w-4" /></Button>
                    <Button variant="outline" className="min-h-12" onClick={() => navigate('/assistants-agencies')}>How agencies work</Button>
                  </>
                )}
              </div>
            </div>
            <aside className="border-t border-border/60 bg-muted/10 p-5 sm:p-7 lg:border-l lg:border-t-0">
              <Sparkles className="h-5 w-5 text-primary" aria-hidden="true" />
              <h3 className="mt-3 font-bold">When an agency is the better door</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                A direct assistant helping a 4th driver needs an Agency Workspace. Agency Starter is $29/month after a 7-day trial, covers up to 10 driver clients, and paid agency clients can stay on Driver Free.
              </p>
              <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
                HaulTrackerPro does <b>not</b> process payments between drivers and assistants or agencies. Service payment is handled outside the platform.
              </p>
            </aside>
          </div>
        </section>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <SectionCard icon={Inbox} title="Agency approvals" badge={pendingApprovals.length ? `${pendingApprovals.length} waiting` : undefined}
            description="Nothing starts until you approve the agency, the person, and their permissions.">
            <QueryState query={pendingQuery} empty={pendingApprovals.length === 0} emptyTitle="No agency approvals waiting"
              emptyBody="When an agency asks to assign someone to your account, you will review it here first.">
              <div className="space-y-3">
                {pendingApprovals.map((r) => (
                  <article key={r.id} className="rounded-2xl border border-primary/25 bg-primary/[0.04] p-4">
                    <p className="font-bold">{r.agency_name}</p>
                    <p className="mt-1 break-all text-sm text-muted-foreground">Wants to assign {r.member_email}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{r.package_name ?? 'Custom request'} · requested {new Date(r.created_at).toLocaleDateString()}</p>
                    <Button className="mt-4 min-h-12 w-full" onClick={() => navigate('/driver/agency-approvals')}>Review request</Button>
                  </article>
                ))}
              </div>
            </QueryState>
          </SectionCard>

          <SectionCard icon={MailCheck} title="Pending invites" badge={pendingInvites.length ? String(pendingInvites.length) : undefined}
            description="Invited people have no access until they sign in with the exact email and accept.">
            <QueryState query={assistantsQuery} empty={pendingInvites.length === 0} emptyTitle="No invites waiting"
              emptyBody="Create an invite above when you are ready. You can cancel it here before it is accepted.">
              <div className="space-y-3">{pendingInvites.map((a) => <AssistantRow key={a.id} row={a} />)}</div>
            </QueryState>
          </SectionCard>
        </div>

        <SectionCard icon={UserCheck} title="Active assistants" badge={active.length ? String(active.length) : undefined}
          description="These people can act only inside the access shown on their card.">
          <QueryState query={assistantsQuery} empty={active.length === 0} emptyTitle="No active assistants"
            emptyBody="Your account is private. Invite a direct assistant or approve an agency only when you want help.">
            <div className="grid gap-3 lg:grid-cols-2">{active.map((a) => <AssistantRow key={a.id} row={a} />)}</div>
          </QueryState>
        </SectionCard>

        <div className="grid items-start gap-5 lg:grid-cols-2">
          <SectionCard icon={History} title="Direct assistant activity"
            description="Recent actions by assistants you invited directly.">
            <DriverAssistantActivityLog />
          </SectionCard>

          <SectionCard icon={Building2} title="Agency activity"
            description="Recent agency actions involving your account.">
            <QueryState query={auditQuery} empty={!auditQuery.data?.length} emptyTitle="No agency activity yet"
              emptyBody="Agency approvals, delegation changes, and work on your account will appear here.">
              <div className="divide-y rounded-2xl border border-border/60">
                {(auditQuery.data ?? []).slice(0, 12).map((r) => (
                  <div key={r.id} className="p-3.5 text-sm">
                    <p className="font-medium">{formatAgencyAuditAction(r.action, r.entity_type)}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</p>
                  </div>
                ))}
              </div>
            </QueryState>
          </SectionCard>
        </div>

        <details className="premium-card group p-5 sm:p-6">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 font-bold">
            <span>Agency requests and past access</span>
            <span className="text-sm font-semibold text-primary group-open:hidden">Show</span>
            <span className="hidden text-sm font-semibold text-primary group-open:inline">Hide</span>
          </summary>
          <div className="mt-5 grid gap-6 lg:grid-cols-2">
            <div>
              <h2 className="font-bold">Your submitted agency requests</h2>
              <div className="mt-3">
                <QueryState query={requestsQuery} empty={!requestsQuery.data?.length} emptyTitle="No agency requests"
                  emptyBody="Submitting a request never grants access by itself.">
                  <div className="space-y-3">
                    {(requestsQuery.data ?? []).map((r) => (
                      <article key={r.id} className="rounded-2xl border border-border/60 p-4 text-sm">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <p className="font-bold">{r.agency_name}</p>
                          <Badge variant="outline">{requestStatusLabel(r.status)}</Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">{r.package_name ?? 'Custom'} · submitted {new Date(r.created_at).toLocaleDateString()}{r.decided_at ? ` · decided ${new Date(r.decided_at).toLocaleDateString()}` : ''}</p>
                        {r.message && <p className="mt-2 text-sm italic text-muted-foreground">“{r.message}”</p>}
                      </article>
                    ))}
                  </div>
                </QueryState>
              </div>
            </div>
            <div>
              <h2 className="font-bold">Past assistants</h2>
              <QueryState query={assistantsQuery} empty={past.length === 0} emptyTitle="No past assistants"
                emptyBody="Revoked or expired access will be listed here for your record.">
                <div className="mt-3 space-y-2">
                  {past.map((a) => (
                    <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 p-3 text-sm">
                      <span className="break-all">{a.invite_email}</span>
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Badge variant="outline">{a.status === 'revoked' ? 'Access ended' : 'Expired'}</Badge>
                        {a.revoked_at && <>ended {new Date(a.revoked_at).toLocaleDateString()}</>}
                      </span>
                    </div>
                  ))}
                </div>
              </QueryState>
            </div>
          </div>
        </details>
      </main>
    </AppShell>
  );
}

function SummaryStat({ label, value, note }: { label: string; value: number | string; note: string }) {
  return <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
    <p className="text-label">{label}</p>
    <p className="mt-2 text-3xl font-black tracking-tight">{value}</p>
    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{note}</p>
  </div>;
}

function Step({ icon: Icon, title, body }: { icon: typeof MailCheck; title: string; body: string }) {
  return <li className="rounded-2xl border border-border/60 bg-background/30 p-4">
    <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
    <p className="mt-3 font-bold">{title}</p>
    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{body}</p>
  </li>;
}

function SectionCard({ icon: Icon, title, description, badge, children }: {
  icon: typeof Users; title: string; description: string; badge?: string; children: React.ReactNode;
}) {
  return <section className="premium-card space-y-4 p-5 sm:p-6" aria-label={title}>
    <div className="flex items-start gap-3">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Icon className="h-5 w-5" aria-hidden="true" /></span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-black tracking-tight">{title}</h2>
          {badge && <Badge>{badge}</Badge>}
        </div>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
      </div>
    </div>
    {children}
  </section>;
}

function EmptyState({ title, body }: { title: string; body: string }) {
  return <div className="rounded-2xl border border-dashed border-border bg-muted/10 px-5 py-7 text-center">
    <CheckCircle2 className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
    <p className="mt-3 font-bold">{title}</p>
    <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">{body}</p>
  </div>;
}

function QueryState({ query, empty, emptyTitle, emptyBody, children }: {
  query: { isLoading: boolean; error: unknown; refetch: () => unknown };
  empty: boolean; emptyTitle: string; emptyBody: string; children: React.ReactNode;
}) {
  if (query.isLoading) return <div className="space-y-3" role="status" aria-label="Loading">
    <div className="h-24 animate-pulse rounded-2xl bg-muted/60" />
    <div className="h-24 animate-pulse rounded-2xl bg-muted/40" />
  </div>;
  if (query.error) return <div role="alert" className="space-y-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
    <p className="font-bold">This section could not be verified.</p>
    <p className="text-sm text-muted-foreground">Nothing was changed. Try loading it again.</p>
    <Button variant="outline" className="min-h-12" onClick={() => void query.refetch()}>Try again</Button>
  </div>;
  if (empty) return <EmptyState title={emptyTitle} body={emptyBody} />;
  return <>{children}</>;
}

function requestStatusLabel(s: string): string {
  return {
    pending: 'Awaiting agency', approved: 'Approved by agency', declined: 'Declined',
    cancelled: 'Cancelled', converted_to_client: 'Active client',
  }[s] ?? s;
}

function initials(email: string) {
  return (email.trim()[0] ?? 'A').toUpperCase();
}

function AssistantRow({ row }: { row: AssistantWithSourceRow }) {
  const { toast } = useToast();
  const { revoke } = useAssistants();
  const revokeDelegation = useRevokeAgencyDelegation();
  const isAgency = row.source === 'agency' && !!row.delegation_id;
  const [busy, setBusy] = useState(false);
  const permsGranted = ASSISTANT_PERMISSION_KEYS.filter((k) => row.permissions?.[k]);
  const pending = row.status === 'pending';

  async function handleRevoke() {
    setBusy(true);
    try {
      if (isAgency && row.delegation_id) {
        await revokeDelegation.mutateAsync(row.delegation_id);
        toast({ title: 'Agency access revoked', description: `${row.invite_email} can no longer act on your account.` });
      } else {
        await revoke.mutateAsync(row.id);
        toast({
          title: pending ? 'Invite cancelled' : 'Assistant revoked',
          description: pending ? `${row.invite_email} can no longer accept this invite.` : `${row.invite_email} no longer has access.`,
        });
      }
    } catch (e: any) {
      toast({ title: pending ? 'Could not cancel invite' : 'Could not revoke access', description: e?.message ?? 'Nothing was changed. Try again.', variant: 'destructive' });
    } finally { setBusy(false); }
  }

  return (
    <article className="rounded-2xl border border-border/60 bg-muted/10 p-4 sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-primary/25 bg-primary/10 font-black text-primary">{initials(row.invite_email)}</span>
        <div className="min-w-0 flex-1">
          <p className="break-all font-bold">{row.invite_email}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <Badge variant={row.status === 'active' ? 'default' : 'secondary'}>{pending ? 'Waiting to accept' : row.status === 'active' ? 'Active' : row.status === 'revoked' ? 'Access ended' : 'Expired'}</Badge>
            <Badge variant="outline">{isAgency ? `via ${row.agency_name ?? 'agency'}` : 'Direct invite'}</Badge>
          </div>
        </div>
      </div>

      <div className="mt-4">
        <p className="text-label">Access you chose</p>
        {permsGranted.length === 0 ? (
          <p className="mt-2 text-sm font-semibold text-destructive">No permissions granted. This assistant cannot open protected work areas.</p>
        ) : (
          <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Granted permissions">
            {permsGranted.map((k) => <li key={k}><Badge variant="secondary" className="min-h-7 whitespace-normal text-left">{PERMISSION_LABELS[k]}</Badge></li>)}
          </ul>
        )}
      </div>

      <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
        <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
        {pending
          ? `Invited ${new Date(row.invited_at).toLocaleDateString()} · no access yet`
          : `${row.accepted_at ? `Joined ${new Date(row.accepted_at).toLocaleDateString()} · ` : ''}${row.last_active_at ? `Last active ${new Date(row.last_active_at).toLocaleDateString()}` : 'No activity yet'}`}
      </p>

      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button variant="outline" className="mt-4 min-h-12 w-full border-destructive/40 text-destructive hover:bg-destructive/5" disabled={busy}>
            {isAgency ? 'End agency access' : pending ? 'Cancel invite' : 'Revoke access'}
          </Button>
        </AlertDialogTrigger>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>{isAgency ? 'End agency access?' : pending ? 'Cancel this invite?' : 'Revoke this assistant?'}</AlertDialogTitle>
            <AlertDialogDescription>
              {isAgency
                ? `${row.invite_email} will lose access immediately, and the agency relationship with ${row.agency_name ?? 'the agency'} will end. Past work records remain, but they do not grant ongoing access.`
                : pending
                  ? `${row.invite_email} will no longer be able to accept this invite. They never had access from it.`
                  : `${row.invite_email} will lose access immediately. You can invite them again later.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-12" disabled={busy}>Keep as is</AlertDialogCancel>
            <AlertDialogAction className="min-h-12 bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={busy} onClick={handleRevoke}>
              {busy ? 'Working…' : isAgency ? 'End agency access' : pending ? 'Cancel invite' : 'Revoke access'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}
