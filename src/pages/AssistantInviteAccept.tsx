import { useState } from 'react';
import { useParams, useNavigate, Navigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, AlertCircle } from 'lucide-react';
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

  if (!loading && !user) {
    const next = encodeURIComponent(`/assistant/invite/${token ?? ''}`);
    return <Navigate to={`/auth?next=${next}`} replace />;
  }

  async function accept() {
    if (!token) return;
    setStatus('accepting');
    setError(null);
    try {
      await acceptAssistantInviteByToken(token);
      setStatus('success');
      await qc.invalidateQueries({ queryKey: ['managed-drivers'] });
      await qc.invalidateQueries({ queryKey: ['user-capabilities'] });
      toast({ title: 'Invitation accepted', description: 'You can now manage this driver.' });
    } catch (e: any) {
      const message = String(e?.message ?? '');
      // Free direct limit (3 drivers): a 4th driver needs the Agency path.
      if (/one driver free|three|3 free|4th|fourth|Multiple driver clients|paid Agency|Agency Starter|direct assistant.*limit|free.*limit/i.test(message)) {
        setNeedsAgency(true);
        setError(
          'You already help 3 drivers for free, which is the direct assistant limit. ' +
            'A 4th driver needs an Agency Workspace: create an agency and start its 7-day free trial ' +
            '(Agency Starter is $29/month after the trial, up to 10 driver clients, no card upfront), then come back ' +
            'to this invitation and accept again. Paid agency clients can stay on Driver Free.',
        );
      } else if (/no longer has Pro/i.test(message)) {
        setError('This driver no longer has Driver Pro, so direct assistant access cannot start. Ask the driver to restart Pro or its 7-day trial, then accept again.');
      } else if (/different email/i.test(message)) {
        setError('This invitation was sent to a different email address. Sign in with the exact email the invitation was sent to, then accept again.');
      } else {
        setError('We could not accept this invitation. It may have already been used or revoked. Ask the driver to send a fresh invite.');
      }
      setStatus('error');
    }
  }

  return (
    <div className="container mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>Driver assistant invitation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {status === 'idle' && (
            <>
              <p className="text-sm text-muted-foreground">{ASSISTANT_ACCEPT_CONSENT}</p>
              <Button className="w-full" onClick={accept}>Accept invitation</Button>
            </>
          )}
          {status === 'accepting' && <p className="text-sm">Accepting invitation…</p>}
          {status === 'success' && (
            <>
              <div className="flex items-start gap-2 text-sm">
                <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
                <p>You're in. Driver tools are on, so you can start managing this driver's account right away.</p>
              </div>
              <Button className="w-full" onClick={() => navigate('/assistant')}>
                Go to assistant dashboard
              </Button>
            </>
          )}
          {status === 'error' && (
            <>
              <div className="flex items-start gap-2 text-sm">
                <AlertCircle className="h-5 w-5 text-destructive mt-0.5" />
                <p>{error}</p>
              </div>
              {needsAgency ? (
                <>
                  <Button className="w-full min-h-11" onClick={() => navigate('/agency')}>
                    Create agency and start 7-day trial
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Agency Starter is $29/month after the 7-day trial and covers up to 10 driver
                    clients. Keep this invitation link:
                    after your agency trial starts, open it again and accept.
                  </p>
                  <Button variant="outline" className="w-full" onClick={accept}>Accept again</Button>
                </>
              ) : (
                <>
                  <p className="text-xs text-muted-foreground">
                    Make sure you're signed in with the exact email address the invitation was sent to.
                  </p>
                  <Button variant="outline" className="w-full" onClick={accept}>Try again</Button>
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
