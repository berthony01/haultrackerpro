import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;

/**
 * Moderation queue for driver report card disputes. A disputed rating is
 * excluded from scores while open. Upholding hides the rating; rejecting
 * lets it count again. The driver always sees the rating and outcome;
 * there is no secret blacklist.
 */
export function AdminDriverReportDisputePanel() {
  const [rows, setRows] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await rpc('admin_list_driver_report_disputes');
    setLoading(false);
    if (error) { setFailed(true); return; }
    setFailed(false);
    setRows(Array.isArray(data) ? data as Array<Record<string, any>> : []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const act = async (ratingId: string, outcome: 'dispute_upheld' | 'dispute_rejected') => {
    setBusyId(ratingId);
    const { error } = await rpc('admin_moderate_driver_report_dispute', {
      _rating_id: ratingId, _outcome: outcome, _note: note.trim() || null,
    });
    setBusyId(null);
    if (error) {
      setFeedback(String(error.message ?? '').includes('not_open')
        ? 'Already decided. Refreshing queue.'
        : 'Dispute decision was not saved.');
      await load();
      return;
    }
    setFeedback(outcome === 'dispute_upheld'
      ? 'Dispute upheld. The rating is hidden and does not count.'
      : 'Dispute rejected. The rating counts again.');
    await load();
  };

  return (
    <Card className="p-5 border-border/60 space-y-3" data-testid="admin-driver-report-disputes">
      <div>
        <h2 className="text-base font-black">Driver report card disputes</h2>
        <p className="text-sm text-muted-foreground">
          Disputed ratings are excluded from scores while open. Uphold to hide the
          rating, or reject so it counts again. The driver sees every rating and
          the outcome.
        </p>
      </div>
      <div>
        <label className="text-xs font-semibold text-muted-foreground" htmlFor="dispute-moderation-note">
          Moderation note (saved with the decision)
        </label>
        <Input id="dispute-moderation-note" value={note} maxLength={1000}
          onChange={(e) => setNote(e.target.value)} placeholder="Why this decision was taken" />
      </div>
      {feedback && <p role="status" className="text-sm">{feedback}</p>}
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading open disputes…</p>
      ) : failed ? (
        <p className="text-sm text-muted-foreground">
          Dispute queue could not load. Admin access is required.
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No open driver report card disputes.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg border border-border/60 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{r.score}/5</span>
                <Badge variant="outline">{r.category}</Badge>
                <Badge variant="outline">{r.dispute_status}</Badge>
              </div>
              <p className="mt-1 text-sm">{r.factual_basis}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {r.driver_name} · {r.company_name ?? 'Company'}
                {r.disputed_at ? ` · disputed ${new Date(r.disputed_at).toLocaleDateString()}` : ''}
              </p>
              {r.dispute_note && (
                <p className="mt-1 text-sm"><span className="font-semibold">Driver dispute:</span> {r.dispute_note}</p>
              )}
              {r.company_response && (
                <p className="mt-1 text-sm"><span className="font-semibold">Company response:</span> {r.company_response}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" className="min-h-11" disabled={busyId === r.id}
                  onClick={() => void act(r.id, 'dispute_upheld')}>
                  Uphold dispute, hide rating
                </Button>
                <Button size="sm" variant="outline" className="min-h-11" disabled={busyId === r.id}
                  onClick={() => void act(r.id, 'dispute_rejected')}>
                  Reject dispute, rating counts again
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
