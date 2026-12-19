/** Dispatcher Proof Profile (dispatcher first; recruiter proof later).
 * Verified metrics from canonical dispatch records only. Private by
 * default: the owner picks sections, publishes a slug page and/or creates
 * a revocable share link. Driver names, pay and private money never show.
 * Rates below sample thresholds render as "not enough data yet". */
import { useCallback, useEffect, useRef, useState } from 'react';
import { BadgeCheck, Copy, Link2, ShieldCheck, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import {
  PROOF_SECTIONS, dateRangeLabel, driverScoreLabel, pct, proofShareUrl,
  proofVerdict, sampleLabel, slugProblem,
  type OwnerProof, type ProofMetrics, type ProofReview, type ProofSectionKey,
} from '@/lib/dispatcherProof';
import { LiveProofQr, liveProofQrPngDataUrl } from '@/components/proof/LiveProofQr';
import { dispatcherProofPdfSections } from '@/lib/dispatcherProofPdf';
import { isWithdrawnReview, withdrawnByDriverLabel } from '@/lib/reviewWithdraw';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args: Record<string, unknown>) =>
  PromiseLike<{ data: unknown; error: { message?: string } | null }>;

function Card({ title, value, detail }: { title: string; value: string; detail: string }) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-border/60 bg-muted/20 p-4">
      <p className="text-sm font-semibold text-muted-foreground">{title}</p>
      <p className="mt-1 break-words text-2xl font-black">{value}</p>
      <p className="mt-1 text-sm text-muted-foreground">{detail}</p>
    </section>
  );
}

export function ProofReviewList({ reviews, onReport }: {
  reviews: ProofReview[];
  onReport?: (id: string) => void;
}) {
  if (reviews.length === 0) {
    return <p className="text-sm text-muted-foreground">
      No verified driver reviews yet. Reviews appear only after a driver completes a dispatched load and chooses to write one.
    </p>;
  }
  return (
    <ul className="space-y-3">
      {reviews.map(r => isWithdrawnReview(r) ? (
        <li key={r.id} className="rounded-xl border border-border/60 p-4">
          <p className="text-sm font-semibold">{withdrawnByDriverLabel(r.withdrawn_at)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            The driver withdrew this review. It does not count in the driver score.
          </p>
        </li>
      ) : (
        <li key={r.id} className="rounded-xl border border-border/60 p-4">
          <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 text-primary" aria-hidden />{r.rating}/5</span>
            <span>{r.is_anonymous || !r.display_name ? 'Verified driver (anonymous)' : r.display_name}</span>
            <span className="text-xs font-normal text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}</span>
          </p>
          <p className="mt-1 break-words text-sm">{r.body}</p>
          {r.driver_updated_at && (
            <p className="mt-1 text-xs text-muted-foreground">
              Updated by driver after response/resolution on {new Date(r.driver_updated_at).toLocaleDateString()}.
              {r.original_rating != null && r.original_rating !== r.rating
                ? ` Original rating: ${r.original_rating}/5.` : ''}
              {r.resolved_at ? ' Marked resolved by the driver.' : ''}
            </p>
          )}
          {!r.driver_updated_at && r.resolved_at && (
            <p className="mt-1 text-xs text-muted-foreground">Marked resolved by the driver.</p>
          )}
          <p className="mt-1 text-xs text-muted-foreground">{r.source ?? 'Verified dispatch relationship on HaulTrackerPro'}</p>
          {r.dispatcher_response && (
            <div className="mt-2 rounded-lg bg-muted/40 p-3 text-sm">
              <p className="font-semibold">Dispatcher response</p>
              <p className="mt-0.5 break-words">{r.dispatcher_response}</p>
            </div>
          )}
          {onReport && (
            <Button variant="ghost" className="mt-1 min-h-11 px-2 text-xs" onClick={() => onReport(r.id)}>
              Report this review
            </Button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** Equal proof cards. Only sections present in metrics render, so the
 * public page automatically shows just what the dispatcher enabled. */
export function ProofMetricCards({ metrics, onReportReview }: {
  metrics: ProofMetrics;
  onReportReview?: (id: string) => void;
}) {
  const m = metrics;
  const cards: React.ReactNode[] = [];
  if (m.volume) cards.push(
    <Card key="volume" title="Loads dispatched"
      value={`${m.volume.dispatched} dispatched`}
      detail={`${m.volume.completed} completed · ${m.volume.cancelled} cancelled · ${m.volume.in_progress} in progress. ${dateRangeLabel(m)}`} />);
  if (m.completion) cards.push(
    <Card key="completion" title="Completion rate" value={pct(m.completion.rate)}
      detail={`${m.completion.completed} completed, ${m.completion.cancelled} cancelled. ${sampleLabel(m.completion.sample_size, 'finished loads', m.completion.insufficient_sample)}`} />);
  if (m.acceptance) cards.push(
    <Card key="acceptance" title="Driver acceptance" value={pct(m.acceptance.rate)}
      detail={`${m.acceptance.accepted} accepted, ${m.acceptance.declined} declined, ${m.acceptance.awaiting_response} awaiting response.${m.acceptance.median_response_hours != null ? ` Median response ${m.acceptance.median_response_hours}h from load created.` : ''} ${sampleLabel(m.acceptance.sample_size, 'driver responses', m.acceptance.insufficient_sample)}`} />);
  if (m.accessorials) cards.push(
    <Card key="accessorials" title="Detention and accessorial capture" value={pct(m.accessorials.capture_rate)}
      detail={`${m.accessorials.loads_with_capture} of ${m.accessorials.completed_loads} completed loads had detention or accessorial time captured. ${m.accessorials.approved_or_included} approved or included, ${m.accessorials.denied} denied, ${m.accessorials.awaiting_decision} awaiting decision. Amounts stay private. ${sampleLabel(m.accessorials.sample_size, 'completed loads', m.accessorials.insufficient_sample)}`} />);
  if (m.paperwork) cards.push(
    <Card key="paperwork" title="Paperwork completion" value={pct(m.paperwork.rate)}
      detail={`${m.paperwork.pod_recorded} of ${m.paperwork.completed_loads} completed loads have POD recorded. ${sampleLabel(m.paperwork.sample_size, 'completed loads', m.paperwork.insufficient_sample)}`} />);
  if (m.retention) cards.push(
    <Card key="retention" title="Repeat drivers" value={pct(m.retention.repeat_share)}
      detail={`${m.retention.repeat_drivers} of ${m.retention.drivers_with_completed_loads} drivers completed more than one load. ${m.retention.active_relationships} active driver connections. Driver names stay private. ${sampleLabel(m.retention.sample_size, 'drivers', m.retention.insufficient_sample)}`} />);

  return (
    <div className="space-y-4">
      {cards.length > 0 && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">{cards}</div>
      )}
      {m.reviews && (
        <section className="rounded-xl border border-border/60 bg-muted/20 p-4">
          <p className="text-sm font-semibold text-muted-foreground">Verified anonymous driver score</p>
          <p className="mt-1 text-2xl font-black">{driverScoreLabel(m).value}</p>
          <p className="mt-1 text-sm text-muted-foreground">{driverScoreLabel(m).detail}</p>
          <div className="mt-3"><ProofReviewList reviews={m.reviews.items ?? []} onReport={onReportReview} /></div>
        </section>
      )}
    </div>
  );
}

export function DispatcherProofProfile({ recruiterId }: { recruiterId: string }) {
  const [data, setData] = useState<OwnerProof | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [slug, setSlug] = useState('');
  const [headline, setHeadline] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [showLocation, setShowLocation] = useState(false);
  const [showDotMc, setShowDotMc] = useState(false);
  const [sections, setSections] = useState<Partial<Record<ProofSectionKey, boolean>>>({});
  const [shareUrl, setShareUrl] = useState('');
  const [responses, setResponses] = useState<Record<string, string>>({});
  const qrRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    const result = await rpc('get_dispatcher_proof_owner', { _recruiter_id: recruiterId });
    const raw = result?.data as OwnerProof | null;
    if (!result || result.error || !raw?.settings || !raw.metrics) { setFailed(true); return; }
    const proof = raw;
    setData(proof);
    setSlug(proof.settings.share_slug ?? '');
    setHeadline(proof.settings.headline ?? '');
    setIsPublic(proof.settings.is_public);
    setShowLocation(proof.settings.show_location);
    setShowDotMc(proof.settings.show_dot_mc);
    setSections(proof.settings.sections ?? {});
  }, [recruiterId]);

  useEffect(() => { void load(); }, [load]);

  if (failed) return (
    <section className="premium-card p-5" role="alert">
      <h2 className="text-lg font-bold">Dispatcher Proof Profile</h2>
      <p className="mt-1 text-sm text-muted-foreground">Your proof profile could not be loaded. Check your Dispatch access, then try again.</p>
      <Button className="mt-3 min-h-12" variant="outline" onClick={() => { setFailed(false); void load(); }}>Try again</Button>
    </section>
  );
  if (!data) return <p role="status" className="premium-card p-5 text-sm text-muted-foreground">Loading your proof profile…</p>;

  const verdict = proofVerdict(data.metrics);
  const problem = slugProblem(slug);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  // Live URL for QR/PDF comes from saved settings (public slug) or the
  // share link created in this session. An older share link cannot be
  // re-shown because only its hash is stored; regenerate to print a QR.
  const liveUrl = shareUrl || (data.settings.is_public && data.settings.share_slug
    ? proofShareUrl(origin, data.settings.share_slug) : '');

  const downloadPdf = async () => {
    const pdfSections = dispatcherProofPdfSections(data.metrics, data.settings.sections ?? {});
    if (pdfSections.length === 0) {
      setStatus('Turn on at least one section and save privacy settings before downloading the PDF. The PDF only includes sections you share.');
      return;
    }
    const qrPng = liveUrl ? await liveProofQrPngDataUrl(qrRef.current) : null;
    const { saveProofPdf } = await import('@/lib/proofPdf');
    saveProofPdf({
      title: 'Dispatcher Proof Profile',
      companyName: data.company_name ?? 'Your company',
      headline: data.settings.headline,
      generatedAt: new Date(),
      liveUrl: liveUrl || null,
      qrPngDataUrl: qrPng,
      sections: pdfSections,
    }, 'dispatcher-proof-profile.pdf');
    setStatus(liveUrl
      ? 'Proof PDF downloaded with a live QR code. The live profile is the current source of truth.'
      : 'Proof PDF downloaded without a live QR. Publish your page or create a share link, then download again for the QR version.');
  };

  const save = async () => {
    if (problem) { setStatus(problem); return; }
    if (isPublic && !slug.trim()) { setStatus('Pick a page name before publishing.'); return; }
    setBusy(true); setStatus('');
    const result = await rpc('update_dispatcher_proof_settings', {
      _recruiter_id: recruiterId, _is_public: isPublic,
      _share_slug: slug.trim().toLowerCase() || null,
      _headline: headline.trim() || null, _sections: sections,
      _show_location: showLocation, _show_dot_mc: showDotMc,
    });
    setBusy(false);
    if (result.error) {
      setStatus(result.error.message?.includes('slug_taken')
        ? 'That page name is taken. Pick another.'
        : 'Settings could not be saved. Nothing was changed.');
      return;
    }
    setStatus('Proof profile settings saved.');
    void load();
  };

  const rotateLink = async () => {
    setBusy(true); setStatus('');
    const result = await rpc('rotate_dispatcher_proof_share_link', { _recruiter_id: recruiterId });
    setBusy(false);
    const payload = result.data as { share_token?: string; share_slug?: string | null } | null;
    if (result.error || !payload?.share_token) { setStatus('Share link could not be created.'); return; }
    setShareUrl(proofShareUrl(origin, payload.share_slug ?? data.settings.share_slug ?? null, payload.share_token));
    setStatus('New private share link created. The old private link, and any QR encoding it, no longer opens your proof. Copy it now; for safety it cannot be shown again.' + (data.settings.is_public ? ' Your public page is still published and its page-name link and QR still work until you turn off Publish public page and save.' : ''));
    void load();
  };

  const revokeLink = async () => {
    setBusy(true); setStatus('');
    const result = await rpc('revoke_dispatcher_proof_share_link', { _recruiter_id: recruiterId });
    setBusy(false);
    if (result.error) { setStatus('Share link could not be revoked.'); return; }
    setShareUrl('');
    setStatus('Private share link revoked. QR codes encoding that private link no longer open your proof.' + (data.settings.is_public ? ' Your public page is still published and its page-name link and QR still work until you turn off Publish public page and save.' : '') + ' A PDF already downloaded stays readable as a dated snapshot.');
    void load();
  };

  const respond = async (reviewId: string) => {
    const text = (responses[reviewId] ?? '').trim();
    if (!text) { setStatus('Write a response first.'); return; }
    setBusy(true);
    const result = await rpc('respond_to_dispatcher_review', { _review_id: reviewId, _response: text });
    setBusy(false);
    if (result.error) { setStatus('Response could not be saved.'); return; }
    setStatus('Response saved. Reviews cannot be deleted; your response shows with the review.');
    void load();
  };

  return (
    <section aria-label="Dispatcher Proof Profile" className="premium-card min-w-0 space-y-5 p-4 sm:p-5">
      <header>
        <p className="flex items-center gap-2 text-sm font-semibold nav-active-label">
          <ShieldCheck className="h-4 w-4" aria-hidden /> Dispatcher Proof Profile
        </p>
        <h2 className="mt-1 break-words text-xl font-bold">{verdict.headline}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{verdict.nextAction}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Built only from real dispatch records. No driver names, no pay, no private money. Nothing is shared until you turn sections on below.
        </p>
      </header>

      <ProofMetricCards metrics={data.metrics} />

      {data.is_owner ? (
        <div className="space-y-4 rounded-xl border border-border/60 p-4">
          <div>
            <h3 className="font-bold">Privacy controls</h3>
            <p className="text-sm text-muted-foreground">
              Private by default. Choose exactly what a share link or public page shows. Sections left off never leave your workspace.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {PROOF_SECTIONS.map(section => (
              <label key={section.key} className="flex min-h-12 items-start justify-between gap-3 rounded-lg border border-border/60 p-3">
                <span className="min-w-0">
                  <span className="block text-sm font-semibold">{section.label}</span>
                  <span className="block text-xs text-muted-foreground">{section.blurb}</span>
                </span>
                <Switch aria-label={`Show ${section.label}`}
                  checked={!!sections[section.key]}
                  onCheckedChange={checked => setSections(prev => ({ ...prev, [section.key]: checked }))} />
              </label>
            ))}
            <label className="flex min-h-12 items-start justify-between gap-3 rounded-lg border border-border/60 p-3">
              <span className="min-w-0">
                <span className="block text-sm font-semibold">Company city and state</span>
                <span className="block text-xs text-muted-foreground">Off unless you turn it on.</span>
              </span>
              <Switch aria-label="Show company city and state" checked={showLocation} onCheckedChange={setShowLocation} />
            </label>
            <label className="flex min-h-12 items-start justify-between gap-3 rounded-lg border border-border/60 p-3">
              <span className="min-w-0">
                <span className="block text-sm font-semibold">DOT and MC numbers</span>
                <span className="block text-xs text-muted-foreground">Shows a verified badge only when HaulTrackerPro has verified them.</span>
              </span>
              <Switch aria-label="Show DOT and MC numbers" checked={showDotMc} onCheckedChange={setShowDotMc} />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold">
              Page name
              <Input className="mt-1 min-h-12" value={slug} maxLength={48}
                onChange={e => setSlug(e.target.value.toLowerCase())}
                placeholder="your-company" aria-describedby="proof-slug-help" />
              <span id="proof-slug-help" className="mt-1 block text-xs font-normal text-muted-foreground">
                {problem ?? `Your public page would be ${origin}/proof/dispatcher/${slug.trim() || 'your-company'}`}
              </span>
            </label>
            <label className="block text-sm font-semibold">
              Headline (optional)
              <Input className="mt-1 min-h-12" value={headline} maxLength={160}
                onChange={e => setHeadline(e.target.value)}
                placeholder="What drivers should know about working with you" />
            </label>
          </div>

          <label className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border/60 p-3">
            <span className="min-w-0">
              <span className="block text-sm font-semibold">Publish public page</span>
              <span className="block text-xs text-muted-foreground">Anyone with the page name can view the sections you turned on. Off means share link only.</span>
            </span>
            <Switch aria-label="Publish public page" checked={isPublic} onCheckedChange={setIsPublic} />
          </label>

          <div className="flex flex-wrap gap-2">
            <Button className="min-h-12" disabled={busy} onClick={() => void save()}>Save privacy settings</Button>
            <Button className="min-h-12" variant="outline" disabled={busy} onClick={() => void rotateLink()}>
              <Link2 className="mr-2 h-4 w-4" aria-hidden />
              {data.settings.has_share_link ? 'Regenerate share link' : 'Create share link'}
            </Button>
            {data.settings.has_share_link && (
              <Button className="min-h-12" variant="outline" disabled={busy} onClick={() => void revokeLink()}>
                Revoke share link
              </Button>
            )}
          </div>
          {data.settings.has_share_link && !shareUrl && (
            <p className="text-sm text-muted-foreground">
              A share link is active. For safety the link itself cannot be shown again. Regenerate it to get a fresh private link; the old private link stops working. A published public page stays live until you unpublish it.
            </p>
          )}
          {shareUrl && (
            <div className="flex flex-wrap items-center gap-2">
              <Input readOnly value={shareUrl} aria-label="Your proof share link" className="min-h-12 min-w-0 flex-1" />
              <Button className="min-h-12" variant="outline"
                onClick={() => { void navigator.clipboard?.writeText(shareUrl); setStatus('Share link copied.'); }}>
                <Copy className="mr-2 h-4 w-4" aria-hidden /> Copy link
              </Button>
            </div>
          )}
          <div className="flex flex-wrap items-start gap-4">
            <div className="space-y-2">
              <Button className="min-h-12" variant="outline" disabled={busy}
                onClick={() => void downloadPdf()}>Download proof PDF</Button>
              <p className="max-w-md text-xs text-muted-foreground">
                The PDF shows only the sections you saved as shared, with sample sizes,
                date ranges and insufficient-sample labels. It carries a live QR code to
                this profile, from your saved settings. Regenerating or revoking stops the old private share link, and any QR code that encodes that private link, from opening the live profile. It does not unpublish a public page; turn off Publish public page and save to close that. A PDF already downloaded stays readable; only its live QR/link stops working.
              </p>
            </div>
            {liveUrl && <LiveProofQr ref={qrRef} url={liveUrl} />}
          </div>
          {data.settings.is_public && data.settings.share_slug && (
            <p className="text-sm text-muted-foreground">
              Public page: <span className="break-all font-medium text-foreground">{proofShareUrl(origin, data.settings.share_slug)}</span>
            </p>
          )}
        </div>
      ) : (
        <p className="rounded-xl border border-border/60 p-4 text-sm text-muted-foreground">
          You can view this proof profile. Only the company owner can change privacy settings or share links.
        </p>
      )}

      <div className="space-y-3">
        <h3 className="flex items-center gap-2 font-bold">
          <BadgeCheck className="h-4 w-4" aria-hidden /> Driver reviews and responses
        </h3>
        <p className="text-sm text-muted-foreground">
          Reviews come only from drivers who completed a dispatched load, and they are free for every verified driver. No paid plan gates writing, updating, or viewing reviews and scores. Anonymous reviews stay anonymous, even here.
          You can respond to any review. Reviews cannot be deleted; reported reviews are flagged for moderation.
          Only the driver who wrote a review can withdraw it. A withdrawn review shows here
          only as "Withdrawn by driver" with the date and no longer counts in the driver score.
        </p>
        {data.moderation_reviews.length === 0
          ? <p className="text-sm text-muted-foreground">No verified driver reviews yet.</p>
          : data.moderation_reviews.map(review => isWithdrawnReview(review) ? (
            <div key={review.id} className="rounded-xl border border-border/60 p-4">
              <p className="text-sm font-semibold">{withdrawnByDriverLabel(review.withdrawn_at)}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                The driver withdrew this review. It does not count in the driver score,
                and its text and rating are no longer shown.
              </p>
            </div>
          ) : (
            <div key={review.id} className="rounded-xl border border-border/60 p-4">
              <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                <span className="inline-flex items-center gap-1"><Star className="h-4 w-4 text-primary" aria-hidden />{review.rating}/5</span>
                <span>{review.is_anonymous || !review.display_name ? 'Verified driver (anonymous)' : review.display_name}</span>
                <span className="text-xs font-normal text-muted-foreground">
                  {review.moderation_status === 'hidden' ? 'Hidden by moderation'
                    : review.moderation_status === 'flagged' ? `Flagged for moderation (${review.report_count ?? 0} report${review.report_count === 1 ? '' : 's'})`
                    : 'Visible'}
                </span>
              </p>
              <p className="mt-1 break-words text-sm">{review.body}</p>
              {review.dispatcher_response && (
                <p className="mt-2 rounded-lg bg-muted/40 p-3 text-sm"><span className="font-semibold">Your response: </span>{review.dispatcher_response}</p>
              )}
              <label className="mt-3 block text-sm font-semibold">
                {review.dispatcher_response ? 'Update your response' : 'Respond to this review'}
                <Textarea className="mt-1" rows={3} maxLength={2000}
                  value={responses[review.id] ?? ''}
                  onChange={e => setResponses(prev => ({ ...prev, [review.id]: e.target.value }))}
                  placeholder="Thank the driver, or explain what changed." />
              </label>
              <Button className="mt-2 min-h-12" variant="outline" disabled={busy}
                onClick={() => void respond(review.id)}>Save response</Button>
            </div>
          ))}
      </div>

      {status && <p role="status" className="text-sm font-medium">{status}</p>}
    </section>
  );
}
