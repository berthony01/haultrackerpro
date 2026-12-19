/** Driver Report Card panel: driver-owned proof.
 * Private by default. The driver sees every rating with the rating
 * company named, can dispute with a factual correction note, and chooses
 * exactly what their share link / PDF shows. Free for every verified
 * driver; no Pro gate anywhere in this panel. */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BadgeDollarSign, Copy, Eye, EyeOff, Link2, Loader2, Lock,
  ShieldCheck, Star, TriangleAlert,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import {
  ANTI_BLACKLIST_COPY, REPORT_CATEGORIES, REPORT_SECTIONS, categoryLabel,
  categoryScoreLabel, disputeLabel, ratingDateLabel, reportCardVerdict,
  reportShareUrl, reportSlugProblem,
  type MyReportCard, type ReportCategoryKey, type ReportCategoryScore,
  type ReportRating, type ReportSectionKey,
} from '@/lib/driverReportCard';
import { LiveProofQr, liveProofQrPngDataUrl } from '@/components/proof/LiveProofQr';
import { driverReportCardPdfSections } from '@/lib/driverReportCardPdf';
import { bonusProgressLabel } from '@/lib/driverReportCard';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args?: Record<string, unknown>) =>
  PromiseLike<{ data: unknown; error: { message?: string } | null }>;

/** Equal category cards. Only categories present in the payload render,
 * so the public page shows just what the driver enabled. */
export function ReportCategoryCards({ categories }: {
  categories: Partial<Record<ReportCategoryKey, ReportCategoryScore>>;
}) {
  const cards = REPORT_CATEGORIES.filter(c => categories[c.key]);
  if (cards.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(({ key, label, blurb }) => {
        const c = categories[key];
        const score = categoryScoreLabel(c);
        const scored = c?.score != null;
        const pct = scored ? Math.min(100, Math.max(0, ((c?.score ?? 0) / 5) * 100)) : 0;
        return (
          <section key={key} aria-label={`${label} score`}
            className="flex min-w-0 flex-col rounded-2xl border border-border/60 bg-muted/20 p-5">
            <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
            <p className="mt-2 flex items-baseline gap-1.5">
              <span className={`break-words font-black tracking-tight ${scored ? 'text-3xl' : 'text-lg leading-snug'}`}>{score.value}</span>
              {scored && <Star className="h-5 w-5 shrink-0 self-center text-primary" aria-hidden="true" />}
            </p>
            <div aria-hidden="true" className="mt-3 h-2 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-gradient-to-r from-primary to-warning transition-all"
                style={{ width: `${pct}%` }} />
            </div>
            <p className="mt-2.5 text-sm font-medium">{score.detail}</p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{blurb}</p>
            {c && (c.disputed_count > 0 || c.expired_count > 0) && (
              <p className="mt-2 rounded-lg bg-muted/40 px-2.5 py-1.5 text-xs leading-relaxed text-muted-foreground">
                {c.disputed_count > 0 ? `${c.disputed_count} disputed and excluded while under review. ` : ''}
                {c.expired_count > 0 ? `${c.expired_count} expired after 12 months and no longer counted.` : ''}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** Rating list. The rating company is always named, and a dispute note
 * shows wherever the rating shows. */
export function ReportRatingList({ ratings, onDispute, busy }: {
  ratings: ReportRating[];
  onDispute?: (ratingId: string, note: string) => void;
  busy?: boolean;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (ratings.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border px-5 py-7 text-center">
        <Star className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden="true" />
        <p className="mt-2 font-semibold">No verified ratings yet</p>
        <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
          A rating can only come from a company you actually worked with: a completed
          dispatched load or a verified hire.
        </p>
      </div>
    );
  }
  return (
    <ul className="space-y-3">
      {ratings.map(r => {
        const dispute = disputeLabel(r);
        return (
          <li key={r.id} className="rounded-2xl border border-border/60 bg-muted/10 p-4 sm:p-5">
            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
              <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-black text-primary">
                <Star className="h-3.5 w-3.5" aria-hidden="true" />{r.score}/5
              </span>
              <span>{categoryLabel(r.category)}</span>
              <span>from {r.company_name}</span>
              <span className="text-xs font-normal text-muted-foreground">
                {ratingDateLabel(r.created_at)}
              </span>
              {r.is_expired && (
                <span className="rounded-full border border-border px-2 py-0.5 text-xs font-semibold">
                  Expired history
                </span>
              )}
            </p>
            <p className="mt-2.5 break-words text-sm leading-relaxed">{r.factual_basis}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {r.basis_label}. Expires from scores {ratingDateLabel(r.expires_at)}.
            </p>
            {dispute && (
              <div className="mt-3 rounded-xl border border-warning/30 bg-warning/5 p-3.5 text-sm">
                <p className="font-semibold">{dispute}</p>
                {r.dispute_note && <p className="mt-0.5 break-words">Driver note: {r.dispute_note}</p>}
                {r.company_response && (
                  <p className="mt-1 break-words">
                    <span className="font-semibold">Company response: </span>{r.company_response}
                  </p>
                )}
                {r.moderation_outcome && (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Moderation outcome: {r.moderation_outcome === 'dispute_upheld' ? 'dispute upheld' : 'dispute not upheld'}
                    {r.moderated_at ? ` on ${ratingDateLabel(r.moderated_at)}` : ''}
                    {r.moderation_note ? `. ${r.moderation_note}` : ''}
                  </p>
                )}
              </div>
            )}
            {onDispute && r.dispute_status !== 'upheld' && (
              <div className="mt-3 space-y-2">
                <label className="block text-sm font-semibold">
                  {r.dispute_status === 'none' ? 'Dispute with a factual correction' : 'Update your factual correction'}
                  <Textarea className="mt-1.5 min-h-12" rows={2} maxLength={2000}
                    value={notes[r.id] ?? ''}
                    onChange={e => setNotes(prev => ({ ...prev, [r.id]: e.target.value }))}
                    placeholder="What fact is wrong, and what is correct? Example: POD was uploaded the same day, load paperwork shows it." />
                </label>
                <Button className="min-h-12" variant="outline" disabled={busy}
                  onClick={() => onDispute(r.id, (notes[r.id] ?? '').trim())}>
                  Dispute this rating
                </Button>
                <p className="text-xs text-muted-foreground">
                  While under review this rating is excluded from your scores, and your
                  note shows wherever the rating shows. The company can respond with
                  facts but can never edit or delete your dispute.
                </p>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function DriverReportCardPanel() {
  const [data, setData] = useState<MyReportCard | null>(null);
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [slug, setSlug] = useState('');
  const [headline, setHeadline] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [showName, setShowName] = useState(false);
  const [sections, setSections] = useState<Partial<Record<ReportSectionKey, boolean>>>({});
  const [shareUrl, setShareUrl] = useState('');
  const qrRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    let result: { data: unknown; error: { message?: string } | null };
    try { result = await rpc('get_my_driver_report_card'); }
    catch { setFailed(true); return; }
    const raw = result.data as MyReportCard | null;
    if (result.error || !raw?.settings || !raw.categories
      || !Array.isArray(raw.ratings) || !Array.isArray(raw.bonuses)) {
      setFailed(true); return;
    }
    const card = raw;
    setData(card);
    setSlug(card.settings.share_slug ?? '');
    setHeadline(card.settings.headline ?? '');
    setIsPublic(card.settings.is_public);
    setShowName(card.settings.show_name);
    setSections(card.settings.sections ?? {});
  }, []);

  useEffect(() => { void load(); }, [load]);

  if (failed) return (
    <section className="premium-card p-5 sm:p-6" role="alert">
      <h2 className="flex items-center gap-2 text-lg font-bold">
        <TriangleAlert className="h-5 w-5 shrink-0 text-destructive" aria-hidden="true" />
        Driver Report Card
      </h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        Your report card could not be loaded. Nothing was changed or shared. Try again.
      </p>
      <Button className="mt-3 min-h-12" variant="outline" onClick={() => { setFailed(false); void load(); }}>Try again</Button>
    </section>
  );
  if (!data) return (
    <div role="status" aria-label="Loading your report card" className="premium-card space-y-3 p-5 sm:p-6">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
        Loading your report card…
      </p>
      <div aria-hidden="true" className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="skeleton-shimmer h-28" />
        <div className="skeleton-shimmer h-28" />
      </div>
    </div>
  );

  const verdict = reportCardVerdict(data);
  const problem = reportSlugProblem(slug);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const liveUrl = shareUrl || (data.settings.is_public && data.settings.share_slug
    ? reportShareUrl(origin, data.settings.share_slug) : '');

  const save = async () => {
    if (problem) { setStatus(problem); return; }
    if (isPublic && !slug.trim()) { setStatus('Pick a page name before publishing.'); return; }
    setBusy(true); setStatus('');
    const result = await rpc('update_my_driver_report_card_settings', {
      _is_public: isPublic, _share_slug: slug.trim().toLowerCase() || null,
      _headline: headline.trim() || null, _sections: sections, _show_name: showName,
    });
    setBusy(false);
    if (result.error) {
      setStatus(result.error.message?.includes('slug_taken')
        ? 'That page name is taken. Pick another.'
        : 'Settings could not be saved. Nothing was changed.');
      return;
    }
    setStatus('Report card sharing settings saved.');
    void load();
  };

  const rotateLink = async () => {
    setBusy(true); setStatus('');
    const result = await rpc('rotate_my_driver_report_card_share_link');
    setBusy(false);
    const payload = result.data as { share_token?: string; share_slug?: string | null } | null;
    if (result.error || !payload?.share_token) { setStatus('Share link could not be created.'); return; }
    setShareUrl(reportShareUrl(origin, payload.share_slug ?? data.settings.share_slug ?? null, payload.share_token));
    setStatus('New private share link created. The old private link, and any QR encoding it, no longer opens your report card. Copy it now; for safety it cannot be shown again.' + (data.settings.is_public ? ' Your public page is still published and its page-name link and QR still work until you turn off Publish public page and save.' : ''));
    void load();
  };

  const revokeLink = async () => {
    setBusy(true); setStatus('');
    const result = await rpc('revoke_my_driver_report_card_share_link');
    setBusy(false);
    if (result.error) { setStatus('Share link could not be revoked.'); return; }
    setShareUrl('');
    setStatus('Private share link revoked. QR codes encoding that private link no longer open your report card.' + (data.settings.is_public ? ' Your public page is still published and its page-name link and QR still work until you turn off Publish public page and save.' : '') + ' A PDF already downloaded stays readable as a dated snapshot.');
    void load();
  };

  const dispute = async (ratingId: string, note: string) => {
    if (!note) { setStatus('Write the factual correction first.'); return; }
    setBusy(true); setStatus('');
    const result = await rpc('dispute_driver_report_rating', { _rating_id: ratingId, _note: note });
    setBusy(false);
    if (result.error) { setStatus('Your dispute could not be saved.'); return; }
    setStatus('Dispute saved. This rating is excluded from your scores while under review, and your note shows wherever the rating shows.');
    void load();
  };

  const downloadPdf = async () => {
    const pdfSections = driverReportCardPdfSections(data, data.settings.sections ?? {});
    if (pdfSections.length === 0) {
      setStatus('Turn on at least one section and save sharing settings before downloading the PDF. The PDF only includes sections you share.');
      return;
    }
    const qrPng = liveUrl ? await liveProofQrPngDataUrl(qrRef.current) : null;
    const { saveProofPdf } = await import('@/lib/proofPdf');
    saveProofPdf({
      title: 'Driver Report Card',
      companyName: data.settings.show_name && data.driver_name ? data.driver_name : 'Verified driver',
      headline: data.settings.headline,
      generatedAt: new Date(),
      liveUrl: liveUrl || null,
      qrPngDataUrl: qrPng,
      sections: pdfSections,
    }, 'driver-report-card.pdf');
    setStatus(liveUrl
      ? 'Report card PDF downloaded with a live QR code. The live profile is the current source of truth.'
      : 'Report card PDF downloaded without a live QR. Publish your page or create a share link, then download again for the QR version.');
  };

  const sharingState = data.settings.is_public
    ? { icon: Eye, label: 'Public page published', detail: 'Anyone with your page name sees only the sections you turned on.' }
    : data.settings.has_share_link
      ? { icon: Link2, label: 'Private, share link active', detail: 'Only people you send the link to can open the sections you turned on.' }
      : { icon: Lock, label: 'Private, not shared', detail: 'No recruiter or company can see this report card unless you share it.' };
  const SharingIcon = sharingState.icon;

  return (
    <section aria-label="Driver Report Card" className="premium-card relative min-w-0 space-y-7 overflow-hidden p-5 sm:p-7">
      <div aria-hidden="true"
        className="pointer-events-none absolute -left-16 -top-16 h-44 w-44 rounded-full bg-primary/10 blur-3xl" />
      <header className="relative space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-bold nav-active-label">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" /> Driver Report Card
          </p>
          <p className="flex items-center gap-2 rounded-full border border-success/40 bg-success/10 px-3.5 py-1.5 text-xs font-bold">
            <SharingIcon className="h-4 w-4 text-success" aria-hidden="true" />
            {sharingState.label}
          </p>
        </div>
        <div>
          <h2 className="break-words text-2xl font-black tracking-tight">{verdict.headline}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">{verdict.nextAction}</p>
          <p className="mt-1.5 text-sm font-medium">{sharingState.detail}</p>
        </div>
        <div className="rounded-2xl border border-border/60 bg-muted/20 p-4 sm:p-5">
          <p className="text-sm leading-relaxed">{ANTI_BLACKLIST_COPY}</p>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            Free for every verified driver. No paid plan is needed to see, dispute, or
            share your report card. Category scores show at 3 eligible verified
            ratings, always with count and date range. Ratings expire from scores
            after 12 months.
          </p>
        </div>
      </header>

      <ReportCategoryCards categories={data.categories} />

      {data.bonuses.length > 0 && (
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-lg font-bold tracking-tight"><BadgeDollarSign className="h-5 w-5 text-primary" aria-hidden="true" />Bonus criteria set for you</h3>
          <p className="text-sm text-muted-foreground">
            Terms are locked when the company sets them, before the period starts.
            The goalposts cannot move. HaulTrackerPro tracks progress only; any
            bonus is paid externally by the company and is not guaranteed.
          </p>
          {data.bonuses.map(b => (
            <article key={b.id} className="rounded-2xl border border-primary/25 bg-primary/5 p-4 sm:p-5">
              <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
                <span className="text-2xl font-black tracking-tight text-primary">${Number(b.amount).toLocaleString()}</span>
                {categoryLabel(b.category)} bonus from {b.company_name}
              </p>
              <p className="mt-1 break-words text-sm text-muted-foreground">{b.plain_terms}</p>
              <p className="mt-2 rounded-lg bg-muted/30 px-3 py-2 text-sm leading-relaxed">{bonusProgressLabel(b)}</p>
            </article>
          ))}
        </div>
      )}

      <div className="space-y-3">
        <h3 className="text-lg font-bold tracking-tight">Every rating about you</h3>
        <p className="text-sm text-muted-foreground">
          You see every rating, who gave it, when, and the factual basis. There are
          no anonymous-to-driver ratings and nothing hidden from you.
        </p>
        <ReportRatingList ratings={data.ratings} busy={busy}
          onDispute={(id, note) => void dispute(id, note)} />
      </div>

      <div className="space-y-5 rounded-2xl border border-border/60 bg-muted/10 p-4 sm:p-6">
        <div>
          <h3 className="flex items-center gap-2 text-lg font-bold tracking-tight"><EyeOff className="h-5 w-5 text-primary" aria-hidden="true" />Sharing controls</h3>
          <p className="text-sm text-muted-foreground">
            Private by default. Choose exactly what a share link or public page
            shows, and who you send it to. Sections left off never leave your account.
          </p>
        </div>
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          1. Choose what shows
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {REPORT_SECTIONS.map(section => (
            <label key={section.key} className="flex min-h-14 cursor-pointer items-start justify-between gap-3 rounded-xl border border-border/60 bg-background/40 p-3.5">
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{section.label}</span>
                <span className="block text-xs text-muted-foreground">{section.blurb}</span>
              </span>
              <Switch aria-label={`Show ${section.label}`}
                checked={!!sections[section.key]}
                onCheckedChange={checked => setSections(prev => ({ ...prev, [section.key]: checked }))} />
            </label>
          ))}
          <label className="flex min-h-14 cursor-pointer items-start justify-between gap-3 rounded-xl border border-border/60 bg-background/40 p-3.5">
            <span className="min-w-0">
              <span className="block text-sm font-semibold">Show my name</span>
              <span className="block text-xs text-muted-foreground">Off shows only "Verified driver".</span>
            </span>
            <Switch aria-label="Show my name" checked={showName} onCheckedChange={setShowName} />
          </label>
        </div>

        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          2. Name your page
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold">
            Page name
            <Input className="mt-1 min-h-12" value={slug} maxLength={48}
              onChange={e => setSlug(e.target.value.toLowerCase())}
              placeholder="your-name" aria-describedby="report-slug-help" />
            <span id="report-slug-help" className="mt-1 block text-xs font-normal text-muted-foreground">
              {problem ?? `Your public page would be ${origin}/proof/driver/${slug.trim() || 'your-name'}`}
            </span>
          </label>
          <label className="block text-sm font-semibold">
            Headline (optional)
            <Input className="mt-1 min-h-12" value={headline} maxLength={160}
              onChange={e => setHeadline(e.target.value)}
              placeholder="What companies should know about working with you" />
          </label>
        </div>

        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          3. Publish or keep private
        </p>
        <label className="flex min-h-12 items-center justify-between gap-3 rounded-lg border border-border/60 p-3">
          <span className="min-w-0">
            <span className="block text-sm font-semibold">Publish public page</span>
            <span className="block text-xs text-muted-foreground">Anyone with the page name can view the sections you turned on. Off means share link only.</span>
          </span>
          <Switch aria-label="Publish public page" checked={isPublic} onCheckedChange={setIsPublic} />
        </label>

        <div className="flex flex-wrap gap-2">
          <Button className="btn-orange-glow min-h-12 font-bold" disabled={busy} onClick={() => void save()}>Save sharing settings</Button>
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
            A share link is active. For safety the link itself cannot be shown again.
            Regenerate it to get a fresh private link; the old private link stops working. A published public page stays live until you unpublish it.
          </p>
        )}
        {shareUrl && (
          <div className="flex flex-wrap items-center gap-2">
            <Input readOnly value={shareUrl} aria-label="Your report card share link" className="min-h-12 min-w-0 flex-1" />
            <Button className="min-h-12" variant="outline"
              onClick={() => { void navigator.clipboard?.writeText(shareUrl); setStatus('Share link copied.'); }}>
              <Copy className="mr-2 h-4 w-4" aria-hidden /> Copy link
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-start gap-4">
          <div className="space-y-2">
            <Button className="min-h-12" variant="outline" disabled={busy}
              onClick={() => void downloadPdf()}>Download report card PDF</Button>
            <p className="max-w-md text-xs text-muted-foreground">
              The PDF shows only the sections you saved as shared, with counts, date
              ranges and dispute notes. It carries a live QR code to this profile,
              generated on your device, from your saved settings. Regenerating or revoking stops the old private share link, and any QR code that encodes that private link, from opening the live profile. It does not unpublish a public page; turn off Publish public page and save to close that. A PDF already downloaded stays readable; only its live QR/link stops working.
            </p>
          </div>
          {liveUrl && <LiveProofQr ref={qrRef} url={liveUrl} />}
        </div>
      </div>

      {status && (
        <p role="status" aria-live="polite"
          className="rounded-xl border border-primary/30 bg-primary/10 p-4 text-sm font-medium leading-relaxed">
          {status}
        </p>
      )}
    </section>
  );
}
