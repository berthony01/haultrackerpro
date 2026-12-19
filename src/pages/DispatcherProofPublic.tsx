/** Public/share Dispatcher Proof Profile page.
 * Opens only when the dispatcher published the slug page or the visitor
 * holds a live share-link token. Shows only enabled sections, aggregate
 * only: no driver names, no pay, no private money. A signed-in driver
 * with a completed dispatched load can leave a verified review here. */
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BadgeCheck, ShieldCheck, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { AppShell } from '@/components/layout/AppShell';
import { BrandedLoading } from '@/components/layout/BrandedLoading';
import SEOHead from '@/components/SEOHead';
import { supabase } from '@/integrations/supabase/client';
import { ProofMetricCards } from '@/components/dispatch/DispatcherProofProfile';
import { proofVerdict, type PublicProof } from '@/lib/dispatcherProof';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  REVIEW_WITHDRAW_BUTTON, REVIEW_WITHDRAW_CONFIRM_BODY,
  REVIEW_WITHDRAW_CONFIRM_TITLE, REVIEW_WITHDRAWN_OWN_NOTE,
  withdrawnByDriverLabel,
} from '@/lib/reviewWithdraw';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args: Record<string, unknown>) =>
  PromiseLike<{ data: unknown; error: { message?: string } | null }>;

interface ReviewState {
  signed_in: boolean;
  eligible: boolean;
  relationship_id?: string | null;
  review?: { id: string; rating: number; body: string; original_rating?: number | null;
    driver_updated_at?: string | null; resolved_at?: string | null;
    has_dispatcher_response?: boolean; is_anonymous: boolean; moderation_status: string;
    withdrawn_at?: string | null } | null;
}

export default function DispatcherProofPublic() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const token = params.get('t');
  const [proof, setProof] = useState<PublicProof | null>(null);
  const [loading, setLoading] = useState(true);
  const [reviewState, setReviewState] = useState<ReviewState | null>(null);
  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');
  const [anonymous, setAnonymous] = useState(true);
  const [markResolved, setMarkResolved] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);

  const load = useCallback(async () => {
    const result = await rpc('get_dispatcher_proof_public', {
      _slug: slug ?? null, _token: token,
    });
    setProof((result.data as PublicProof | null) ?? null);
    setLoading(false);
    const state = await rpc('my_dispatcher_review_state', {
      _slug: slug ?? null, _token: token,
    });
    if (!state.error && state.data) {
      const parsed = state.data as ReviewState;
      setReviewState(parsed);
      if (parsed.review) {
        setRating(parsed.review.rating);
        setBody(parsed.review.body);
        setAnonymous(parsed.review.is_anonymous);
      }
    }
  }, [slug, token]);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <AppShell><main className="px-4 py-10"><BrandedLoading label="Loading proof profile" /></main></AppShell>;

  if (!proof) return (
    <AppShell><main className="mx-auto w-full max-w-3xl px-4 py-12">
      <SEOHead title="Proof profile not available | HaulTrackerPro"
        description="This dispatcher proof profile is private or the link no longer works."
        path={`/proof/dispatcher/${slug ?? ''}`} noindex />
      <h1 className="text-2xl font-black">This proof profile is not available</h1>
      <p className="mt-2 text-muted-foreground">
        It may be private, or the share link may have been revoked or replaced.
        Ask the dispatcher for a fresh link.
      </p>
      <Button asChild className="mt-5 min-h-12"><Link to="/find-work">See driving jobs</Link></Button>
    </main></AppShell>
  );

  const verdict = proofVerdict(proof.metrics);
  const submitReview = async () => {
    if (!reviewState?.relationship_id) return;
    if (!body.trim()) { setStatus('Write your review first.'); return; }
    setBusy(true); setStatus('');
    // Existing review: resolution-only driver update. Only you, the
    // driver who wrote it, can change the rating or mark it resolved.
    const result = reviewState.review
      ? await rpc('update_dispatcher_review_resolution', {
          _review_id: reviewState.review.id, _rating: rating,
          _body: body.trim(), _mark_resolved: markResolved, _is_anonymous: anonymous,
        })
      : await rpc('submit_dispatcher_review', {
          _relationship_id: reviewState.relationship_id, _rating: rating,
          _body: body.trim(), _is_anonymous: anonymous,
        });
    setBusy(false);
    if (result.error) { setStatus('Your review could not be saved.'); return; }
    setStatus(markResolved
      ? 'Saved and marked resolved by you. Your original review stays on record.'
      : 'Review saved. Thank you for keeping it real.');
    void load();
  };

  const withdrawReview = async () => {
    if (!reviewState?.review) return;
    setConfirmWithdraw(false);
    setBusy(true); setStatus('');
    const result = await rpc('withdraw_my_dispatcher_review', {
      _review_id: reviewState.review.id,
    });
    setBusy(false);
    if (result.error) {
      setStatus('Your review was not withdrawn. Only you, the driver who wrote it, can withdraw it.');
      return;
    }
    setStatus(REVIEW_WITHDRAWN_OWN_NOTE);
    void load();
  };

  const reportReview = async (id: string) => {
    const result = await rpc('report_dispatcher_review', { _review_id: id });
    setStatus(result.error
      ? 'Sign in to report a review.'
      : 'Review reported and flagged for moderation. It stays visible until a moderator decides.');
  };

  return (
    <AppShell><main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-8" data-testid="dispatcher-proof-public">
      <SEOHead title={`${proof.company_name} dispatcher proof | HaulTrackerPro`}
        description={`Verified dispatch proof for ${proof.company_name}, built from real HaulTrackerPro dispatch records.`}
        path={`/proof/dispatcher/${slug ?? ''}`} noindex={!!token} />
      <header>
        <p className="flex items-center gap-2 text-sm font-semibold text-primary">
          <ShieldCheck className="h-4 w-4" aria-hidden /> Dispatcher Proof Profile
        </p>
        <h1 className="mt-2 break-words text-3xl font-black">{proof.company_name}</h1>
        {proof.headline && <p className="mt-1 break-words text-lg text-muted-foreground">{proof.headline}</p>}
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {proof.location && <span>{proof.location}</span>}
          {proof.dot_number && <span>DOT {proof.dot_number}</span>}
          {proof.mc_number && <span>MC {proof.mc_number}</span>}
          {proof.dot_mc_verified && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs font-semibold text-foreground">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> DOT/MC verified
            </span>
          )}
        </p>
        <p className="mt-3 break-words text-base font-semibold">{verdict.headline}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Every number below comes from real dispatch records on HaulTrackerPro.
          Driver names, pay and private money are never shown. Small samples are labelled, not dressed up.
        </p>
      </header>

      <ProofMetricCards metrics={proof.metrics} onReportReview={id => void reportReview(id)} />

      {reviewState?.eligible && reviewState.relationship_id && reviewState.review?.withdrawn_at && (
        <section className="premium-card space-y-3 p-4 sm:p-5" aria-label="Your withdrawn review">
          <h2 className="text-lg font-bold">
            {withdrawnByDriverLabel(reviewState.review.withdrawn_at, true)}
          </h2>
          <p className="text-sm text-muted-foreground">{REVIEW_WITHDRAWN_OWN_NOTE}</p>
        </section>
      )}
      {reviewState?.eligible && reviewState.relationship_id && !reviewState.review?.withdrawn_at && (
        <section className="premium-card space-y-3 p-4 sm:p-5" aria-label="Leave a verified review">
          <h2 className="text-lg font-bold">
            {reviewState.review ? 'Your verified review' : 'Worked with this dispatcher?'}
          </h2>
          <p className="text-sm text-muted-foreground">
            You completed a dispatched load with this company, so your review is verified. Reviews and scores are free for every verified driver. No paid plan is needed to write, update, or read them.
            Anonymous is on by default. The dispatcher can respond but can never delete your review.
            Only you can withdraw your review, free, at any time.
          </p>
          {reviewState.review && (
            <p className="text-sm text-muted-foreground">
              Only you can update this review or mark it resolved. The company cannot edit,
              delete, or change your score, and you never have to change anything because
              they responded. Your original review stays on record and updates are labelled
              with the date.
              {reviewState.review.original_rating != null
                && reviewState.review.original_rating !== reviewState.review.rating
                ? ` Original rating: ${reviewState.review.original_rating}/5.` : ''}
              {reviewState.review.resolved_at ? ' You marked this resolved.' : ''}
            </p>
          )}
          <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Your rating">
            {[1, 2, 3, 4, 5].map(value => (
              <Button key={value} type="button" variant={rating === value ? 'default' : 'outline'}
                className="min-h-12 min-w-12" role="radio" aria-checked={rating === value}
                aria-label={`${value} star${value === 1 ? '' : 's'}`}
                onClick={() => setRating(value)}>
                <Star className="h-4 w-4" aria-hidden />{value}
              </Button>
            ))}
          </div>
          <label className="block text-sm font-semibold">
            Your review
            <Textarea className="mt-1" rows={4} maxLength={2000} value={body}
              onChange={e => setBody(e.target.value)}
              placeholder="How was communication, detention handling, paperwork and respect for your time?" />
          </label>
          <label className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border/60 p-3">
            <span className="text-sm font-semibold">Post anonymously</span>
            <Switch aria-label="Post anonymously" checked={anonymous} onCheckedChange={setAnonymous} />
          </label>
          {reviewState.review && !reviewState.review.resolved_at && (
            <label className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border/60 p-3">
              <span className="min-w-0 text-sm font-semibold">
                Mark resolved
                <span className="block text-xs font-normal text-muted-foreground">
                  Only if the company actually fixed it. Your call, nobody else's.
                </span>
              </span>
              <Switch aria-label="Mark resolved" checked={markResolved} onCheckedChange={setMarkResolved} />
            </label>
          )}
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-12" disabled={busy} onClick={() => void submitReview()}>
              {reviewState.review ? 'Update review' : 'Post verified review'}
            </Button>
            {reviewState.review && (
              <Button variant="outline" className="min-h-12" disabled={busy}
                onClick={() => setConfirmWithdraw(true)}>
                {REVIEW_WITHDRAW_BUTTON}
              </Button>
            )}
          </div>
        </section>
      )}
      <Dialog open={confirmWithdraw} onOpenChange={setConfirmWithdraw}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{REVIEW_WITHDRAW_CONFIRM_TITLE}</DialogTitle>
            <DialogDescription>{REVIEW_WITHDRAW_CONFIRM_BODY}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" className="min-h-12" onClick={() => setConfirmWithdraw(false)}>
              Keep my review
            </Button>
            <Button variant="destructive" className="min-h-12" disabled={busy}
              onClick={() => void withdrawReview()}>
              Withdraw review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      {status && <p role="status" className="text-sm font-medium">{status}</p>}
    </main></AppShell>
  );
}
