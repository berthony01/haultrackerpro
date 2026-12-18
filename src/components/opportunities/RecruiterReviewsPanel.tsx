/** Locked Batch B1: post-hire recruiter reviews.
 * Real hires only, enforced server-side. No reviews means the panel says
 * so plainly. Nothing is fabricated, seeded or averaged from thin air. */
import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args: Record<string, unknown>) =>
  PromiseLike<{ data: unknown; error: unknown }>;

interface ReviewData {
  count: number; average_rating: number | null;
  reviews: { id: string; rating: number; body: string; created_at: string; source: string }[];
}

export function RecruiterReviewsPanel({ recruiterId }: { recruiterId: string }) {
  const [data, setData] = useState<ReviewData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void rpc('list_recruiter_reviews', { _recruiter_id: recruiterId }).then(result => {
      if (cancelled) return;
      if (result.error || !result.data) { setFailed(true); return; }
      setData(result.data as ReviewData);
    });
    return () => { cancelled = true; };
  }, [recruiterId]);

  if (failed) return null;
  return <section aria-label="Driver reviews after hire" className="rounded-lg border border-border/60 bg-muted/20 p-3">
    <p className="text-sm font-semibold">Driver reviews after hire</p>
    {!data ? <p className="mt-1 text-xs text-muted-foreground">Loading real hire reviews…</p>
      : data.count === 0
        ? <p className="mt-1 text-xs text-muted-foreground">
            No post-hire reviews yet. Reviews appear only after a driver is hired through HaulTrackerPro and chooses to write one.
          </p>
        : <>
            <p className="mt-1 flex items-center gap-1 text-sm">
              <Star className="h-4 w-4 text-primary" aria-hidden />
              {data.average_rating} average from {data.count} verified hire{data.count === 1 ? '' : 's'}
            </p>
            <ul className="mt-2 space-y-2">
              {(Array.isArray(data.reviews) ? data.reviews : []).slice(0, 5).map(r => <li key={r.id} className="text-sm">
                <span className="font-medium">{r.rating}/5</span> · {r.body}
                <span className="block text-xs text-muted-foreground">{r.source} · {new Date(r.created_at).toLocaleDateString()}</span>
              </li>)}
            </ul>
          </>}
  </section>;
}
