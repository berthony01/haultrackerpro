/** Permanent load timeline: who did what, when. Confirm, accept, reject,
 * cancel, status, reminders, documents, detention, pay and settlement
 * events from load_events, plus Telegram documents. Export packet included. */
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';

interface EventRow {
  id: string; event_type: string; source_channel: string;
  from_status: string | null; to_status: string | null;
  metadata: Record<string, unknown> | null; created_at: string;
  actor_user_id: string | null;
}
interface DocRow {
  id: string; kind: string; status: string; created_at: string;
}

const LABEL: Record<string, string> = {
  created: 'Load created', confirmed: 'Dispatcher confirmed',
  accepted: 'Driver accepted', rejected: 'Driver rejected',
  cancelled: 'Load cancelled', lifecycle: 'Status update',
  status_changed: 'Status changed', updated: 'Load updated',
  reminder: 'Reminder sent', document: 'Document attached',
  detention: 'Detention', settlement: 'Settlement',
};

export function LoadTimeline({ loadId, reference }: { loadId: string; reference?: string | null }) {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [docs, setDocs] = useState<DocRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const db = supabase as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (c: string, v: string) => {
              order: (c: string, o: object) => PromiseLike<{ data: unknown; error: unknown }>;
            };
          };
        };
      };
      const [e, d] = await Promise.all([
        db.from('load_events').select('*').eq('load_id', loadId).order('created_at', { ascending: true }),
        db.from('telegram_load_documents').select('id,kind,status,created_at').eq('load_id', loadId).order('created_at', { ascending: true }),
      ]);
      if (!live) return;
      if (e.error) { setError('Timeline could not be loaded for this load.'); return; }
      setEvents((e.data as EventRow[]) ?? []);
      setDocs(d.error ? [] : ((d.data as DocRow[]) ?? []));
    })();
    return () => { live = false; };
  }, [loadId]);

  const exportPacket = () => {
    const packet = {
      load_id: loadId, reference: reference ?? null,
      exported_at: new Date().toISOString(), events, documents: docs,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `load-timeline-${reference || loadId}.json`; a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section aria-label="Load timeline" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-bold">Load timeline</h3>
        <Button variant="outline" className="min-h-11" onClick={exportPacket}>Export packet</Button>
      </div>
      {error && <p className="text-sm text-muted-foreground">{error}</p>}
      {!error && events.length === 0 && (
        <p className="text-sm text-muted-foreground">No timeline events recorded yet for this load.</p>
      )}
      <ol className="space-y-2">
        {events.map((e) => (
          <li key={e.id} className="rounded-xl border border-border/60 bg-card px-3 py-2 text-sm">
            <span className="font-semibold">{LABEL[e.event_type] ?? e.event_type}</span>
            {e.metadata?.to_stage ? <span> · {String(e.metadata.to_stage).replaceAll('_', ' ')}</span> : null}
            {e.metadata?.kind ? <span> · {String(e.metadata.kind)}</span> : null}
            <span className="block text-xs text-muted-foreground">
              {new Date(e.created_at).toLocaleString()} · via {e.source_channel}
            </span>
          </li>
        ))}
      </ol>
      {docs.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Documents: {docs.map((d) => `${d.kind.toUpperCase()} (${d.status.replaceAll('_', ' ')})`).join(', ')}
        </p>
      )}
    </section>
  );
}
