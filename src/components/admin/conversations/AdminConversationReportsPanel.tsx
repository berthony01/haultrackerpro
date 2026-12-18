/**
 * Batch D admin moderation queue for in-thread conversation reports.
 * Moderator scope is enforced server-side in admin-api; this panel only
 * renders what that endpoint returns (no message bodies, masked actors).
 */
import { useCallback, useEffect, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Flag, RefreshCw } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { MODERATION_ACTIONS, type ModerationAction } from '@/lib/lockedBatchD';

interface ReportRow {
  id: string;
  thread_id: string;
  reason: string;
  details: string | null;
  status: string;
  reporter_actor_type: string;
  reported_actor_type: string;
  thread_status: string | null;
  message_count: number;
  created_at: string;
}

async function adminApi(action: string, method: 'GET' | 'POST', body?: unknown) {
  const session = (await supabase.auth.getSession()).data.session;
  if (!session?.access_token) return null;
  const url = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/admin-api?action=${action}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      'Content-Type': 'application/json',
    },
    body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
  });
  if (!res.ok) return null;
  return res.json();
}

export function AdminConversationReportsPanel() {
  const [reports, setReports] = useState<ReportRow[] | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    const data = await adminApi('list-conversation-reports', 'GET');
    setReports(Array.isArray(data?.reports) ? data.reports : null);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const act = async (id: string, action: ModerationAction) => {
    setBusyId(id); setFeedback(null);
    const data = await adminApi('resolve-conversation-report', 'POST', { report_id: id, action });
    setBusyId(null);
    if (!data?.ok) { setFeedback('That action could not be completed. Refresh and try again.'); return; }
    setFeedback('Report updated.');
    await load();
  };

  return (
    <div className="space-y-4" data-testid="admin-conversation-reports">
      <Card className="p-4 border-border/60">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Flag className="h-4 w-4 text-primary" aria-hidden="true" /> Conversation reports
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Reports filed inside driver and recruiter conversations. Moderator scope required.
              Message text is not shown here; open the thread only when a report needs it.
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="mr-1 h-4 w-4" aria-hidden="true" /> Refresh
          </Button>
        </div>
        {feedback && <p role="status" className="mt-2 text-sm">{feedback}</p>}
      </Card>
      {reports === null ? (
        <Card className="p-6 border-border/60">
          <p className="text-sm text-muted-foreground">
            Reports unavailable. This queue needs moderator admin scope.
          </p>
        </Card>
      ) : reports.length === 0 ? (
        <Card className="p-6 border-border/60">
          <p className="text-sm text-muted-foreground">No open conversation reports. The queue is clear.</p>
        </Card>
      ) : reports.map((r) => (
        <Card key={r.id} className="space-y-3 p-4 border-border/60">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="destructive">{r.reason}</Badge>
            <Badge variant="outline">{r.status}</Badge>
            <span className="text-xs text-muted-foreground">
              {r.reporter_actor_type} reported {r.reported_actor_type} · thread {r.thread_status ?? 'unknown'} · {r.message_count} messages · {new Date(r.created_at).toLocaleString()}
            </span>
          </div>
          {r.details && <p className="break-words text-sm">{r.details}</p>}
          <div className="flex flex-wrap gap-2">
            {MODERATION_ACTIONS.map((a) => (
              <Button key={a.key} size="sm" variant={a.key === 'dismiss' ? 'outline' : 'default'}
                className="min-h-[44px]" disabled={busyId === r.id}
                onClick={() => void act(r.id, a.key)}>
                {a.label}
              </Button>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}
