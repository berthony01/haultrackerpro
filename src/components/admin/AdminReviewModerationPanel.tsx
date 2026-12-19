import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { moderationOutcomeLabel, reviewMilestoneLabel } from '@/lib/opportunities/verifiedHireReviews';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;

/**
 * Moderation queue for verified hire reviews. A reported review stays
 * visible until an admin hides it here. The company can respond to a
 * review but can never edit or delete it; hiding is moderation only.
 */
export function AdminReviewModerationPanel() {
  const [rows, setRows] = useState<Array<Record<string, any>>>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await rpc('admin_list_reported_recruiter_reviews');
    setLoading(false);
    if (error) { setFailed(true); return; }
    setFailed(false);
    setRows(Array.isArray(data) ? data as Array<Record<string, any>> : []);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const act = async (reviewId: string, action: 'hide' | 'restore' | 'dismiss_reports') => {
    setBusyId(reviewId);
    const { error } = await rpc('admin_moderate_recruiter_review', {
      _review_id: reviewId, _action: action, _note: note.trim() || null,
    });
    setBusyId(null);
    if (error) { setFeedback('Moderation action was not saved.'); return; }
    setFeedback(action === 'hide'
      ? 'Review hidden by moderation. It no longer shows publicly.'
      : 'Review is published again.');
    await load();
  };

  return (
    <Card className="p-5 border-border/60 space-y-3" data-testid="admin-review-moderation">
      <div>
        <h2 className="text-base font-black">Verified hire review moderation</h2>
        <p className="text-sm text-muted-foreground">
          Reported reviews stay visible until you hide them. Companies can respond but never
          edit or delete a review.
        </p>
      </div>
      <div>
        <label className="text-xs font-semibold text-muted-foreground" htmlFor="review-moderation-note">
          Moderation note (saved with the action)
        </label>
        <Input id="review-moderation-note" value={note} maxLength={500}
          onChange={(e) => setNote(e.target.value)} placeholder="Why this action was taken" />
      </div>
      {feedback && <p role="status" className="text-sm">{feedback}</p>}
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading reported reviews…</p>
      ) : failed ? (
        <p className="text-sm text-muted-foreground">
          Review queue could not load. Admin access is required.
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reported or hidden verified hire reviews.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="rounded-lg border border-border/60 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">{r.rating}/5</span>
                <Badge variant="outline">{reviewMilestoneLabel(r.milestone)}</Badge>
                <Badge variant="outline">{moderationOutcomeLabel(r.moderation_outcome, r.moderation_reason_category) ?? r.moderation_status}</Badge>
                <Badge variant="outline">{r.report_count} report{r.report_count === 1 ? '' : 's'}</Badge>
              </div>
              <p className="mt-1 text-sm">{r.body}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {r.author_label} · {r.company_name ?? 'Company'} · reasons:{' '}
                {Array.isArray(r.reasons) && r.reasons.length ? r.reasons.join(', ') : 'none recorded'}
              </p>
              {r.company_response && (
                <p className="mt-1 text-sm"><span className="font-semibold">Company response:</span> {r.company_response}</p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                {r.moderation_status !== 'hidden' && (
                  <Button size="sm" variant="destructive" className="min-h-11"
                    disabled={busyId === r.id} onClick={() => void act(r.id, 'hide')}>
                    Hide review
                  </Button>
                )}
                {r.moderation_status === 'hidden' && (
                  <Button size="sm" className="min-h-11"
                    disabled={busyId === r.id} onClick={() => void act(r.id, 'restore')}>
                    Restore review
                  </Button>
                )}
                {r.moderation_status === 'reported' && (
                  <Button size="sm" variant="outline" className="min-h-11"
                    disabled={busyId === r.id} onClick={() => void act(r.id, 'dismiss_reports')}>
                    Dismiss reports, keep published
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
