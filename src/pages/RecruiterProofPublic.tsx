import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { AppShell } from '@/components/layout/AppShell';
import { BrandedLoading } from '@/components/layout/BrandedLoading';
import SEOHead from '@/components/SEOHead';
import { supabase } from '@/integrations/supabase/client';
import {
  COMPANY_SCORE_BLURB,
  COMPANY_SCORE_LABEL,
  RECRUITER_SCORE_BLURB,
  RECRUITER_SCORE_LABEL,
  driverScoreHeadline,
  moderationOutcomeLabel,
  reviewMilestoneLabel,
  scoreDateRangeLabel,
  type DriverScore,
} from '@/lib/opportunities/verifiedHireReviews';

type PublicProof = Record<string, any>;

function ScoreBlock({ label, blurb, score }: {
  label: string; blurb: string; score: DriverScore;
}) {
  return (
    <section className="premium-card p-5" aria-label={label}>
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-black">
        {driverScoreHeadline(label, score).replace(`${label}: `, '')}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">{blurb}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{scoreDateRangeLabel(score)}</p>
    </section>
  );
}

export default function RecruiterProofPublic() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const [proof, setProof] = useState<PublicProof | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let live = true;
    void (supabase as any).rpc('get_recruiter_proof_public', {
      _slug: slug ?? null,
      _token: params.get('t'),
    }).then(({ data }: any) => {
      if (live) { setProof(data ?? null); setLoading(false); }
    });
    return () => { live = false; };
  }, [slug, params]);

  if (loading) {
    return <AppShell><main className="px-4 py-10"><BrandedLoading label="Loading recruiter proof" /></main></AppShell>;
  }
  if (!proof) {
    return (
      <AppShell>
        <main className="mx-auto max-w-3xl px-4 py-12">
          <SEOHead title="Recruiter proof not available | HaulTrackerPro"
            description="This recruiter proof page is private, revoked, or no longer available."
            path={`/proof/recruiter/${slug ?? ''}`} noindex />
          <h1 className="text-2xl font-black">This recruiter proof is not available</h1>
          <p className="mt-2 text-muted-foreground">
            It may be private, or the share link was rotated or revoked. A PDF or QR code from an
            old link no longer proves current standing. Ask the recruiter for the current live link.
          </p>
          <Button asChild className="mt-5 min-h-11"><Link to="/find-work">See current openings</Link></Button>
        </main>
      </AppShell>
    );
  }

  const scores = proof.scores ?? {};
  const reviews: Array<Record<string, any>> = (Array.isArray(scores.reviews) ? scores.reviews : [])
    .filter((r: Record<string, any>) => !r.withdrawn && !r.withdrawn_at);
  return (
    <AppShell>
      <main className="mx-auto w-full max-w-4xl px-4 py-8" data-testid="recruiter-proof-public">
        <SEOHead
          title={`${proof.recruiter_name ?? 'Recruiter'} proof | HaulTrackerPro`}
          description="Separate Recruiter Score and Company Score from verified driver reviews. Anonymous, never blended."
          path={`/proof/recruiter/${slug ?? ''}`}
        />
        <p className="flex items-center gap-2 text-sm font-semibold text-primary">
          <ShieldCheck className="h-4 w-4" /> Recruiter Proof
        </p>
        <h1 className="mt-2 break-words text-3xl font-black">{proof.recruiter_name ?? 'Recruiter'}</h1>
        <p className="mt-1 text-lg font-semibold text-muted-foreground">{proof.company_name}</p>
        {proof.headline && <p className="mt-2">{proof.headline}</p>}
        <p className="mt-2 text-sm text-muted-foreground">
          {proof.location ? `${proof.location} · ` : ''}
          {proof.dot_number ? `DOT ${proof.dot_number} ` : ''}
          {proof.mc_number ? `MC ${proof.mc_number} ` : ''}
          {proof.dot_mc_verified ? '· DOT/MC checked by HaulTrackerPro' : ''}
        </p>
        <p className="mt-3 text-sm text-muted-foreground">
          Two separate scores from verified drivers only, never blended. Each score needs 3 or
          more verified milestone reviews (30, 60, 90 days and after leaving) before a number
          shows. Anonymous by default, no driver names. The company can respond and appeal; it
          cannot edit, delete or change any rating. This live page is the source of truth.
        </p>

        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          {scores.recruiter_score && (
            <ScoreBlock label={RECRUITER_SCORE_LABEL} blurb={RECRUITER_SCORE_BLURB} score={scores.recruiter_score} />
          )}
          {scores.company_score && (
            <ScoreBlock label={COMPANY_SCORE_LABEL} blurb={COMPANY_SCORE_BLURB} score={scores.company_score} />
          )}
        </div>

        {scores.moderation_summary && (
          <p className="mt-4 text-sm text-muted-foreground">
            Moderation record: {scores.moderation_summary.under_review} under review,{' '}
            {scores.moderation_summary.kept} kept after appeal,{' '}
            {scores.moderation_summary.removed} removed by moderation.
          </p>
        )}

        {reviews.length > 0 && (
          <section className="mt-6 space-y-3" aria-label="Anonymous verified reviews">
            <h2 className="text-lg font-black">Anonymous verified reviews</h2>
            {reviews.map((r) => {
              const outcome = moderationOutcomeLabel(r.moderation_outcome);
              return (
                <article key={r.id} className="premium-card p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline">{reviewMilestoneLabel(r.milestone)}</Badge>
                    {r.recruiter_rating != null && <span className="text-xs font-semibold">Recruiter {r.recruiter_rating}/5</span>}
                    {r.company_rating != null && <span className="text-xs font-semibold">Company {r.company_rating}/5</span>}
                    {r.resolution_status === 'resolved_by_driver' && <Badge variant="outline">Resolved by driver</Badge>}
                    {outcome && <Badge variant="outline">{outcome}</Badge>}
                  </div>
                  <p className="mt-2">{r.body}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Anonymous verified hire · {new Date(r.created_at).toLocaleDateString()}
                  </p>
                  {r.driver_updated_at && (
                    <div className="mt-2 rounded-md bg-muted/40 p-2 text-xs">
                      <p className="font-bold">
                        Updated by driver after response/resolution · {new Date(r.driver_updated_at).toLocaleDateString()}
                      </p>
                      {r.original_body && <p className="mt-1 text-muted-foreground">Original review: {r.original_body}</p>}
                    </div>
                  )}
                  {r.company_response && (
                    <div className="mt-2 rounded-md bg-muted/40 p-2">
                      <p className="text-xs font-bold">Company response</p>
                      <p className="mt-0.5">{r.company_response}</p>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </main>
    </AppShell>
  );
}
