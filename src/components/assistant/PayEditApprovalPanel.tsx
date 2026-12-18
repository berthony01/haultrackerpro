import { useCallback, useEffect, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';

interface PayEditRequest {
  id: string;
  entity_type: string;
  field: string;
  old_value: string | null;
  new_value: string | null;
  status: string;
  created_at: string;
}

/**
 * Fix Batch 2: mounted driver approval UI for assistant pay edits.
 * Assistants cannot change pay directly; they file a request and the driver
 * approves or declines here. The decide RPC only records the driver's
 * decision for a pending request owned by the signed-in driver, so this
 * panel says exactly that and never claims the record already changed.
 */
export function PayEditApprovalPanel() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [requests, setRequests] = useState<PayEditRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data, error: err } = await supabase
      .from('assistant_pay_edit_requests' as never)
      .select('id, entity_type, field, old_value, new_value, status, created_at')
      .eq('driver_user_id', user.id)
      .eq('status', 'pending')
      .order('created_at', { ascending: true });
    if (err) {
      setError('Pay edit requests could not be loaded. Nothing was changed.');
      setRequests([]);
    } else {
      setError(null);
      setRequests((data ?? []) as unknown as PayEditRequest[]);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (id: string, approve: boolean) => {
    setBusyId(id);
    const { error: err } = await supabase.rpc('decide_assistant_pay_edit' as never, {
      _request_id: id,
      _approve: approve,
    } as never);
    setBusyId(null);
    if (err) {
      toast({
        title: 'Decision not recorded',
        description: 'The request may already be decided. Refresh and check before trying again.',
        variant: 'destructive',
      });
      void load();
      return;
    }
    toast({
      title: approve ? 'Pay edit approved' : 'Pay edit declined',
      description: approve
        ? 'Your OK is recorded. The assistant can now make this exact change.'
        : 'Your decline is recorded. The change will not be made.',
    });
    void load();
  };

  return (
    <Card data-testid="pay-edit-approval-panel">
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          Pay edits waiting for your OK
          {requests.length > 0 && <Badge variant="default">{requests.length} waiting</Badge>}
        </CardTitle>
        <CardDescription>
          Your assistant cannot change pay on their own. Each request shows the exact
          change. Nothing applies until you approve it here.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading pay edit requests…</p>
        ) : error ? (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">{error}</p>
            <Button variant="outline" className="min-h-11" onClick={() => void load()}>Try again</Button>
          </div>
        ) : requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No pay edits are waiting. When your assistant asks to change pay, the request
            will show here first.
          </p>
        ) : (
          requests.map((r) => (
            <div key={r.id} className="rounded-xl border border-border/60 p-4 space-y-3">
              <p className="text-sm font-bold text-foreground">
                Change {r.field} on this {r.entity_type.replace(/_/g, ' ')}
              </p>
              <p className="text-sm text-muted-foreground">
                From <span className="font-mono font-bold text-foreground">{r.old_value ?? 'not set'}</span>
                {' '}to <span className="font-mono font-bold text-foreground">{r.new_value ?? 'not set'}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                <Button className="min-h-11 flex-1" disabled={busyId === r.id} onClick={() => void decide(r.id, true)}>
                  Approve this change
                </Button>
                <Button variant="outline" className="min-h-11 flex-1" disabled={busyId === r.id} onClick={() => void decide(r.id, false)}>
                  Decline
                </Button>
              </div>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
