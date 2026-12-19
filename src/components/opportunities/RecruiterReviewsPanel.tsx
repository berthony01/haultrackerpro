/** Verified hire reviews: real hires only, milestone based, anonymous by
 * default, free for every verified driver (no Pro or paid-plan gate).
 * Recruiter Score and Company Score are separate, never blended, and
 * each needs 3+ verified milestone reviews before a number shows. The
 * company can respond and appeal; it can never edit or delete a review
 * or change a score. Only the driver who wrote a review can update it
 * after a response or claimed resolution, and only that driver can
 * withdraw it (free, final). A withdrawn review leaves both scores and
 * shows here only as a "Withdrawn by driver" marker with the date. */
import { useCallback, useEffect, useState } from 'react';
import { Flag, Star } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter,
  DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  REVIEW_WITHDRAW_BUTTON, REVIEW_WITHDRAW_CONFIRM_BODY,
  REVIEW_WITHDRAW_CONFIRM_TITLE, isWithdrawnReview, withdrawnByDriverLabel,
} from '@/lib/reviewWithdraw';
import { Label } from '@/components/ui/label';
import {
  ANTI_COERCION_COPY,
  COMPANY_SCORE_BLURB,
  COMPANY_SCORE_LABEL,
  RECRUITER_SCORE_BLURB,
  RECRUITER_SCORE_LABEL,
  REVIEW_REPORT_REASONS,
  driverScoreHeadline,
  moderationOutcomeLabel,
  reviewAuthorLabel,
  reviewMilestoneLabel,
  scoreDateRangeLabel,
  type DriverScore,
} from '@/lib/opportunities/verifiedHireReviews';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args: Record<string, unknown>) =>
  PromiseLike<{ data: unknown; error: { message?: string } | null }>;

interface Review {
  id: string;
  // Null on a withdrawn review: marker only, no body or ratings.
  rating: number | null;
  recruiter_rating: number | null;
  company_rating: number | null;
  body: string | null;
  milestone: string;
  anonymous: boolean | null;
  withdrawn?: boolean;
  withdrawn_at?: string | null;
  author_label: string;
  company_response: string | null;
  company_responded_at: string | null;
  company_resolution_claimed_at: string | null;
  original_rating: number | null;
  original_recruiter_rating: number | null;
  original_company_rating: number | null;
  original_body: string | null;
  driver_updated_at: string | null;
  resolution_status: string | null;
  resolved_at: string | null;
  moderation_status: string | null;
  moderation_outcome: string | null;
  moderation_reason_category: string | null;
  is_mine: boolean;
  can_report: boolean;
  created_at: string;
  source: string;
}

interface ReviewData {
  count: number;
  score_threshold?: number;
  recruiter_score?: DriverScore;
  company_score?: DriverScore;
  can_respond?: boolean;
  can_moderate?: boolean;
  moderation_summary?: { under_review: number; kept: number; removed: number };
  reviews: Review[];
}

function ScoreCard({ label, blurb, score }: {
  label: string; blurb: string; score?: DriverScore;
}) {
  const insufficient = !score || score.insufficient_sample || score.score == null;
  return (
    <div className="rounded-md border border-border/60 bg-background/60 p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
      {insufficient ? (
        <p className="mt-1 text-sm font-semibold">
          Not enough verified driver reviews yet
          <span className="block text-xs font-normal text-muted-foreground">
            {score?.review_count ?? 0} of {score?.threshold ?? 3} verified milestone reviews needed before a score shows.
          </span>
        </p>
      ) : (
        <p className="mt-1 flex items-center gap-1 text-lg font-black">
          <Star className="h-4 w-4 text-primary" aria-hidden />
          {score.score}
          <span className="text-xs font-normal text-muted-foreground">
            from {score.review_count} verified driver reviews
          </span>
        </p>
      )}
      <p className="mt-1 text-xs text-muted-foreground">{blurb}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{scoreDateRangeLabel(score)}</p>
      <span className="sr-only">{driverScoreHeadline(label, score)}</span>
    </div>
  );
}

export function RecruiterReviewsPanel({ recruiterId }: { recruiterId: string }) {
  const [data, setData] = useState<ReviewData | null>(null);
  const [failed, setFailed] = useState(false);
  const [responseDrafts, setResponseDrafts] = useState<Record<string, string>>({});
  const [claimsResolution, setClaimsResolution] = useState<Record<string, boolean>>({});
  const [reportReasons, setReportReasons] = useState<Record<string, string>>({});
  const [updateDrafts, setUpdateDrafts] = useState<Record<string, {
    body: string; recruiter: number; company: number; resolved: boolean;
  }>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const result = await rpc('list_recruiter_reviews', { _recruiter_id: recruiterId });
    if (result.error || !result.data) { setFailed(true); return; }
    setFailed(false);
    setData(result.data as ReviewData);
  }, [recruiterId]);

  useEffect(() => {
    let cancelled = false;
    void rpc('list_recruiter_reviews', { _recruiter_id: recruiterId }).then((result) => {
      if (cancelled) return;
      if (result.error || !result.data) { setFailed(true); return; }
      setData(result.data as ReviewData);
    });
    return () => { cancelled = true; };
  }, [recruiterId]);

  const respond = async (reviewId: string) => {
    const response = (responseDrafts[reviewId] ?? '').trim();
    if (!response) { setFeedback('Write the company response first.'); return; }
    setBusyId(reviewId);
    const result = await rpc('respond_to_recruiter_review', {
      _review_id: reviewId,
      _response: response,
      _claims_resolution: claimsResolution[reviewId] === true,
    });
    setBusyId(null);
    if (result.error) {
      setFeedback('Response was not saved. Only the company owner or authorized staff can respond.');
      return;
    }
    setFeedback('Company response saved. The review and its ratings cannot be edited or deleted by the company. Only the driver can update it.');
    await load();
  };

  const report = async (reviewId: string) => {
    setBusyId(reviewId);
    const result = await rpc('report_recruiter_review', {
      _review_id: reviewId,
      _reason: reportReasons[reviewId] ?? 'other',
      _details: null,
    });
    setBusyId(null);
    if (result.error) { setFeedback('Report was not saved.'); return; }
    setFeedback(result.data === 'already_reported'
      ? 'You already reported this review. Moderation has it.'
      : 'Reported for moderation. The review stays visible until moderation decides.');
    await load();
  };

  const withdraw = async (reviewId: string) => {
    setConfirmWithdrawId(null);
    setBusyId(reviewId);
    const result = await rpc('withdraw_my_recruiter_review', { _review_id: reviewId });
    setBusyId(null);
    if (result.error) {
      setFeedback('Your review was not withdrawn. Only you, the driver who wrote it, can withdraw it.');
      return;
    }
    setFeedback('Review withdrawn by you. It no longer counts in either score, and the company sees only "Withdrawn by driver" with the date.');
    await load();
  };

  const draftFor = (r: Review) => updateDrafts[r.id] ?? {
    body: r.body ?? '',
    recruiter: r.recruiter_rating ?? r.rating ?? 5,
    company: r.company_rating ?? r.rating ?? 5,
    resolved: r.resolution_status === 'resolved_by_driver',
  };

  const updateResolution = async (r: Review) => {
    const draft = draftFor(r);
    if (!draft.body.trim()) { setFeedback('Write your updated review first.'); return; }
    setBusyId(r.id);
    const result = await rpc('update_my_review_resolution', {
      _review_id: r.id,
      _rating: Math.round((draft.recruiter + draft.company) / 2),
      _body: draft.body.trim(),
      _recruiter_rating: draft.recruiter,
      _company_rating: draft.company,
      _mark_resolved: draft.resolved,
    });
    setBusyId(null);
    if (result.error) {
      const message = String(result.error.message ?? '');
      setFeedback(message.includes('review_update_author_only')
        ? 'Only the driver who wrote this review can update it.'
        : message.includes('review_resolution_requires_response')
          ? 'Resolution updates open after the company responds or claims a resolution.'
          : 'Update was not saved.');
      return;
    }
    setFeedback(draft.resolved
      ? 'Marked resolved by you. Your original review stays on record and scores now use your updated ratings.'
      : 'Review updated by you. Your original review stays on record.');
    await load();
  };

  if (failed) return null;
  const reviews = Array.isArray(data?.reviews) ? data.reviews : [];
  return (
    <section aria-label="Driver reviews after hire" className="rounded-lg border border-border/60 bg-muted/20 p-3">
      <p className="text-sm font-semibold">Verified hire reviews and driver scores</p>
      <p className="mt-0.5 text-xs text-muted-foreground">
        Free for every verified driver. Only drivers hired through HaulTrackerPro can review,
        at 30, 60 and 90 days and after leaving. Anonymous by default. Recruiter Score and
        Company Score are separate and never blended. The company can respond and appeal,
        never edit, delete or change a score. Only the driver who wrote a review can
        withdraw it, free, at any time.
      </p>
      {!data ? (
        <p className="mt-1 text-xs text-muted-foreground">Loading real hire reviews…</p>
      ) : (
        <>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <ScoreCard label={RECRUITER_SCORE_LABEL} blurb={RECRUITER_SCORE_BLURB} score={data.recruiter_score} />
            <ScoreCard label={COMPANY_SCORE_LABEL} blurb={COMPANY_SCORE_BLURB} score={data.company_score} />
          </div>
          {data.moderation_summary && (
            <p className="mt-2 text-xs text-muted-foreground">
              Moderation record: {data.moderation_summary.under_review} under review,{' '}
              {data.moderation_summary.kept} kept after appeal,{' '}
              {data.moderation_summary.removed} removed by moderation.
            </p>
          )}
          {reviews.length === 0 ? (
            <p className="mt-2 text-xs text-muted-foreground">
              No verified hire reviews yet. Reviews appear only after a driver is hired through
              HaulTrackerPro, reaches a milestone, and chooses to write one.
            </p>
          ) : (
            <ul className="mt-2 space-y-3">
              {reviews.slice(0, 10).map((r) => {
                if (isWithdrawnReview(r)) {
                  return (
                    <li key={r.id} className="rounded-md border border-border/50 bg-background/60 p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline">{reviewMilestoneLabel(r.milestone)}</Badge>
                        <span className="font-semibold">
                          {withdrawnByDriverLabel(r.withdrawn_at, r.is_mine)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        The driver withdrew this review. It does not count in either score.
                      </p>
                    </li>
                  );
                }
                const outcome = moderationOutcomeLabel(r.moderation_outcome, r.moderation_reason_category);
                const canDriverUpdate = r.is_mine
                  && (!!r.company_response || !!r.company_resolution_claimed_at);
                const draft = draftFor(r);
                return (
                  <li key={r.id} className="rounded-md border border-border/50 bg-background/60 p-3 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline">{reviewMilestoneLabel(r.milestone)}</Badge>
                      {r.recruiter_rating != null && (
                        <span className="text-xs font-semibold">Recruiter {r.recruiter_rating}/5</span>
                      )}
                      {r.company_rating != null && (
                        <span className="text-xs font-semibold">Company {r.company_rating}/5</span>
                      )}
                      {r.anonymous && <Badge variant="outline">Anonymous</Badge>}
                      {r.resolution_status === 'resolved_by_driver' && (
                        <Badge variant="outline">Resolved by driver</Badge>
                      )}
                      {outcome && <Badge variant="outline">{outcome}</Badge>}
                    </div>
                    <p className="mt-1">{r.body}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {reviewAuthorLabel(r)} · {r.source} · {new Date(r.created_at).toLocaleDateString()}
                    </p>
                    {r.driver_updated_at && (
                      <div className="mt-2 rounded-md bg-muted/40 p-2 text-xs">
                        <p className="font-bold">
                          Updated by driver after response/resolution ·{' '}
                          {new Date(r.driver_updated_at).toLocaleDateString()}
                        </p>
                        {r.original_body && (
                          <p className="mt-1 text-muted-foreground">
                            Original review: {r.original_body}
                            {r.original_recruiter_rating != null
                              ? ` (Recruiter ${r.original_recruiter_rating}/5` : ''}
                            {r.original_company_rating != null
                              ? `, Company ${r.original_company_rating}/5)` : r.original_recruiter_rating != null ? ')' : ''}
                          </p>
                        )}
                      </div>
                    )}
                    {r.company_response && (
                      <div className="mt-2 rounded-md bg-muted/40 p-2">
                        <p className="text-xs font-bold">
                          Company response
                          {r.company_resolution_claimed_at ? ' · company claims resolution' : ''}
                        </p>
                        <p className="mt-0.5">{r.company_response}</p>
                        {r.company_responded_at && (
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {new Date(r.company_responded_at).toLocaleDateString()}
                          </p>
                        )}
                      </div>
                    )}
                    {canDriverUpdate && (
                      <div className="mt-2 space-y-2 rounded-md border border-primary/30 p-2">
                        <p className="text-sm font-semibold">Update your review or mark resolved</p>
                        <p className="text-xs text-muted-foreground">{ANTI_COERCION_COPY}</p>
                        <div className="flex flex-wrap gap-3">
                          <div>
                            <p className="text-xs font-semibold">Recruiter rating</p>
                            <div className="mt-1 flex gap-1" role="radiogroup" aria-label="Updated recruiter rating">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Button key={n} size="sm" variant={draft.recruiter === n ? 'default' : 'outline'}
                                  aria-checked={draft.recruiter === n} role="radio"
                                  onClick={() => setUpdateDrafts((m) => ({ ...m, [r.id]: { ...draft, recruiter: n } }))}>{n}</Button>
                              ))}
                            </div>
                          </div>
                          <div>
                            <p className="text-xs font-semibold">Company rating</p>
                            <div className="mt-1 flex gap-1" role="radiogroup" aria-label="Updated company rating">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Button key={n} size="sm" variant={draft.company === n ? 'default' : 'outline'}
                                  aria-checked={draft.company === n} role="radio"
                                  onClick={() => setUpdateDrafts((m) => ({ ...m, [r.id]: { ...draft, company: n } }))}>{n}</Button>
                              ))}
                            </div>
                          </div>
                        </div>
                        <Textarea
                          aria-label="Updated review text"
                          value={draft.body}
                          maxLength={2000}
                          onChange={(e) => setUpdateDrafts((m) => ({ ...m, [r.id]: { ...draft, body: e.target.value } }))}
                        />
                        <div className="flex items-start gap-2">
                          <Checkbox id={`resolved-${r.id}`} checked={draft.resolved}
                            onCheckedChange={(v) => setUpdateDrafts((m) => ({ ...m, [r.id]: { ...draft, resolved: v === true } }))}
                            className="mt-0.5" />
                          <Label htmlFor={`resolved-${r.id}`} className="text-sm font-normal cursor-pointer">
                            Mark resolved. Only you, the driver who wrote this review, can do this.
                          </Label>
                        </div>
                        <Button size="sm" className="min-h-11" disabled={busyId === r.id}
                          onClick={() => void updateResolution(r)}>
                          Save my update
                        </Button>
                      </div>
                    )}
                    {data.can_respond && (
                      <div className="mt-2 space-y-2">
                        <Textarea
                          aria-label={`Company response to review ${r.id}`}
                          value={responseDrafts[r.id] ?? r.company_response ?? ''}
                          maxLength={1000}
                          onChange={(e) => setResponseDrafts((m) => ({ ...m, [r.id]: e.target.value }))}
                          placeholder="Respond as the company. You cannot edit, delete or change the ratings."
                        />
                        <div className="flex items-start gap-2">
                          <Checkbox id={`claims-resolution-${r.id}`}
                            checked={claimsResolution[r.id] === true}
                            onCheckedChange={(v) => setClaimsResolution((m) => ({ ...m, [r.id]: v === true }))}
                            className="mt-0.5" />
                          <Label htmlFor={`claims-resolution-${r.id}`} className="text-sm font-normal cursor-pointer">
                            We believe this is resolved. The driver alone decides whether to update
                            the review or mark it resolved.
                          </Label>
                        </div>
                        <Button size="sm" className="min-h-11" disabled={busyId === r.id}
                          onClick={() => void respond(r.id)}>
                          {r.company_response ? 'Update company response' : 'Post company response'}
                        </Button>
                      </div>
                    )}
                    {r.is_mine && (
                      <div className="mt-2">
                        <Button size="sm" variant="outline" className="min-h-11"
                          disabled={busyId === r.id}
                          onClick={() => setConfirmWithdrawId(r.id)}>
                          {REVIEW_WITHDRAW_BUTTON}
                        </Button>
                      </div>
                    )}
                    {r.can_report && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <label className="text-xs text-muted-foreground" htmlFor={`report-reason-${r.id}`}>
                          {data.can_respond ? 'Appeal reason' : 'Report reason'}
                        </label>
                        <select
                          id={`report-reason-${r.id}`}
                          value={reportReasons[r.id] ?? 'other'}
                          onChange={(e) => setReportReasons((m) => ({ ...m, [r.id]: e.target.value }))}
                          className="min-h-11 rounded-md border border-input bg-background px-2 py-1 text-sm"
                        >
                          {REVIEW_REPORT_REASONS.map((reason) => (
                            <option key={reason.value} value={reason.value}>{reason.label}</option>
                          ))}
                        </select>
                        <Button size="sm" variant="outline" className="min-h-11"
                          disabled={busyId === r.id} onClick={() => void report(r.id)}>
                          <Flag className="h-4 w-4" /> {data.can_respond ? 'Appeal to moderation' : 'Report review'}
                        </Button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
      {feedback && <p role="status" className="mt-2 text-sm">{feedback}</p>}
      <Dialog open={!!confirmWithdrawId}
        onOpenChange={(o) => { if (!o) setConfirmWithdrawId(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{REVIEW_WITHDRAW_CONFIRM_TITLE}</DialogTitle>
            <DialogDescription>{REVIEW_WITHDRAW_CONFIRM_BODY}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost" className="min-h-11"
              onClick={() => setConfirmWithdrawId(null)}>
              Keep my review
            </Button>
            <Button variant="destructive" className="min-h-11"
              disabled={busyId === confirmWithdrawId}
              onClick={() => { if (confirmWithdrawId) void withdraw(confirmWithdrawId); }}>
              Withdraw review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
