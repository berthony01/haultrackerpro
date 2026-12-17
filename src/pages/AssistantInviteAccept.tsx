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
      setError(e?.message ?? 'Unable to accept invitation');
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
              <p className="text-xs text-muted-foreground">
                Make sure you're signed in with the exact email address the invitation was sent to.
              </p>
              <Button variant="outline" className="w-full" onClick={accept}>Try again</Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
