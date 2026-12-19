import { useState } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, Building2, CheckCircle2, Eye, LockKeyhole, ShieldCheck, UserCheck } from 'lucide-react';
import { acceptAssistantInviteByToken, ASSISTANT_ACCEPT_CONSENT } from '@/lib/assistantAccept';

export default function AssistantInviteAccept() {
  const { token } = useParams<{ token: string }>();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState<'idle' | 'accepting' | 'success' | 'error'>('idle');
  const [error, setError] = useState<string | null>(null);
  const [needsAgency, setNeedsAgency] = useState(false);

  if (loading) {
    return <main className="mx-auto w-full max-w-2xl px-4 py-10" aria-busy="true">
      <div className="premium-card space-y-4 p-6 sm:p-8">
        <div className="h-10 w-10 animate-pulse rounded-2xl bg-muted" />
        <div className="h-8 w-72 max-w-full animate-pulse rounded bg-muted" />
        <div className="h-4 w-full animate-pulse rounded bg-muted" />
      </div>
    </main>;
  }
  if (!user) {
    const next = encodeURIComponent(`/assistant/invite/${token ?? ''}`);
    return <Navigate to={`/auth?next=${next}`} replace />;
  }

  async function accept() {
    if (!token) return;
    setStatus('accepting');
    setError(null);
    setNeedsAgency(false);
    try {
      await acceptAssistantInviteByToken(token);
      setStatus('success');
      await qc.invalidateQueries({ queryKey: ['managed-drivers'] });
      await qc.invalidateQueries({ queryKey: ['user-capabilities'] });
      toast({ title: 'Invitation accepted', description: 'You can now help this driver inside the access they granted.' });
    } catch (e: any) {
      const message = String(e?.message ?? '');
      if (/one driver free|three|3 free|4th|fourth|Multiple driver clients|paid Agency|Agency Starter|direct assistant.*limit|free.*limit/i.test(message)) {
        setNeedsAgency(true);
        setError(
          'You already help 3 drivers for free, which is the direct assistant limit. ' +
          'A 4th driver needs an Agency Workspace. Start the agency 7-day trial, then open this invitation again and accept. ' +
          'Agency Starter is $29/month after the trial, covers up to 10 driver clients, and needs no card upfront. Paid agency clients can stay on Driver Free.',
        );
      } else if (/no longer has Pro/i.test(message)) {
        setError('This driver no longer has Driver Pro, so direct assistant access cannot start. Ask the driver to restart Pro or its 7-day trial, then accept again.');
      } else if (/different email/i.test(message)) {
        setError('This invitation was sent to a different email address. Sign in with the exact email the invitation was sent to, then accept again.');
      } else {
        setError('We could not accept this invitation. It may have already been used, cancelled, or expired. Ask the driver to send a fresh invite.');
      }
      setStatus('error');
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-8 sm:px-6 sm:py-12">
      <section className="premium-card overflow-hidden" aria-labelledby="assistant-invite-heading">
        <div className="bg-[radial-gradient(ellipse_at_top_right,hsl(25_100%_50%/0.16),transparent_55%)] p-5 sm:p-8">
          <p className="text-label">Driver assistant invitation</p>
          <h1 id="assistant-invite-heading" className="mt-2 text-3xl font-black tracking-tight">Help a driver, inside clear limits</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground sm:text-base">
            The driver chose your permissions before sending this invite. You only see and do what they granted.
          </p>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <Info icon={Eye} title="Granted access only" body="No billing, plan, or account settings." />
            <Info icon={ShieldCheck} title="Driver stays in control" body="They can review activity and revoke access anytime." />
            <Info icon={UserCheck} title="Free for 3 drivers" body="Direct help is free for up to 3 Pro or trial drivers." />
          </div>
        </div>

        <div className="space-y-5 p-5 sm:p-8">
          {status === 'idle' && (
            <>
              <div className="rounded-2xl border border-border/60 bg-muted/10 p-4">
                <p className="text-sm font-bold">Before you accept</p>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{ASSISTANT_ACCEPT_CONSENT}</p>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                  Signed in as <strong className="break-all text-foreground">{user.email}</strong>. This must match the email the driver invited.
                </p>
              </div>
              <p className="flex gap-2 text-sm leading-relaxed text-muted-foreground">
                <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                Helping a 4th driver needs an Agency Workspace. Agency Starter is $29/month after a 7-day trial and covers up to 10 clients.
              </p>
              <Button className="min-h-12 w-full" onClick={accept}>Accept invitation</Button>
              <Button variant="outline" className="min-h-12 w-full" onClick={() => navigate('/assistant')}>Not now</Button>
              <p className="text-center text-xs text-muted-foreground">Not now accepts nothing. The invitation stays waiting on your My drivers home until it expires or the driver cancels it.</p>
            </>
          )}

          {status === 'accepting' && (
            <div role="status" className="space-y-3 py-4 text-center">
              <div className="mx-auto h-10 w-10 animate-pulse rounded-2xl bg-primary/15" />
              <p className="font-bold">Accepting invitation…</p>
              <p className="text-sm text-muted-foreground">Checking the invite, driver plan, and your free-driver limit.</p>
            </div>
          )}

          {status === 'success' && (
            <>
              <div className="rounded-2xl border border-primary/25 bg-primary/[0.04] p-5 text-center">
                <CheckCircle2 className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
                <h2 className="mt-3 text-xl font-black">You are in</h2>
                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                  The driver now shows on your My drivers home, with the access they granted listed on their card.
                </p>
              </div>
              <Button className="min-h-12 w-full" onClick={() => navigate('/assistant')}>Go to My drivers home</Button>
            </>
          )}

          {status === 'error' && (
            <>
              <div role="alert" className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
                <div>
                  <p className="font-bold">Invitation not accepted</p>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{error}</p>
                </div>
              </div>
              {needsAgency ? (
                <>
                  <Button className="min-h-12 w-full" onClick={() => navigate('/agency')}>Create agency and start 7-day trial</Button>
                  <p className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
                    <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    Keep this invitation link private. After your agency trial starts, open it again and accept.
                  </p>
                  <Button variant="outline" className="min-h-12 w-full" onClick={accept}>Accept again</Button>
                </>
              ) : (
                <>
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Make sure you are signed in with the exact email address the invitation was sent to.
                  </p>
                  <Button variant="outline" className="min-h-12 w-full" onClick={accept}>Try again</Button>
                </>
              )}
            </>
          )}
        </div>
      </section>
    </main>
  );
}

function Info({ icon: Icon, title, body }: { icon: typeof Eye; title: string; body: string }) {
  return <div className="rounded-2xl border border-border/60 bg-background/30 p-4">
    <Icon className="h-5 w-5 text-primary" aria-hidden="true" />
    <p className="mt-3 text-sm font-bold">{title}</p>
    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{body}</p>
  </div>;
}
