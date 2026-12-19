import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, Download, FileDown, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import {
  COMPANY_SCORE_BLURB,
  COMPANY_SCORE_LABEL,
  RECRUITER_PROOF_SECTIONS,
  RECRUITER_SCORE_BLURB,
  RECRUITER_SCORE_LABEL,
  driverScoreHeadline,
  recruiterProofPdfLines,
  recruiterProofShareUrl,
  scoreDateRangeLabel,
  type DriverScore,
  type RecruiterProofSectionKey,
} from '@/lib/opportunities/verifiedHireReviews';
import { LiveProofQr, liveProofQrPngDataUrl } from '@/components/proof/LiveProofQr';
import { downloadQrSvgWithQuietZone } from '@/lib/qrDownload';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;

interface ProofOwner {
  recruiter_name: string | null;
  company_name: string | null;
  is_owner: boolean;
  settings: {
    is_public: boolean;
    share_slug: string | null;
    share_enabled: boolean;
    has_share_link: boolean;
    headline: string | null;
    sections: Partial<Record<RecruiterProofSectionKey, boolean>>;
    show_location: boolean;
    show_dot_mc: boolean;
  };
  scores: {
    recruiter_score: DriverScore;
    company_score: DriverScore;
    moderation_summary: { under_review: number; kept: number; removed: number };
    reviews: Array<Record<string, any>>;
  };
}

function ScoreBlock({ label, blurb, score }: {
  label: string; blurb: string; score: DriverScore;
}) {
  return (
    <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
      <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 font-black">{driverScoreHeadline(label, score).replace(`${label}: `, '')}</p>
      <p className="mt-1 text-xs text-muted-foreground">{blurb}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{scoreDateRangeLabel(score)}</p>
    </div>
  );
}

/**
 * Recruiter Proof owner panel: separate Recruiter Score and Company
 * Score, private by default, section controls, live share link + QR
 * (generated on this device only), rotate/revoke, and a dated PDF
 * snapshot. The live profile is always the source of truth.
 */
export function RecruiterProofPanel({ recruiterId }: { recruiterId: string }) {
  const qc = useQueryClient();
  const [slug, setSlug] = useState('');
  const [headline, setHeadline] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [sections, setSections] = useState<Partial<Record<RecruiterProofSectionKey, boolean>>>({});
  const [showLocation, setShowLocation] = useState(false);
  const [showDotMc, setShowDotMc] = useState(false);
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const qrRef = useRef<HTMLDivElement>(null);

  const owner = useQuery({
    queryKey: ['recruiter-proof-owner', recruiterId],
    enabled: !!recruiterId,
    queryFn: async (): Promise<ProofOwner> => {
      const { data, error } = await rpc('get_recruiter_proof_owner', {
        _recruiter_id: recruiterId,
      });
      if (error) throw error;
      return data as ProofOwner;
    },
  });

  const settings = owner.data?.settings;
  useEffect(() => {
    if (!settings) return;
    setSlug(settings.share_slug ?? '');
    setHeadline(settings.headline ?? '');
    setIsPublic(settings.is_public);
    setSections(settings.sections ?? {});
    setShowLocation(settings.show_location);
    setShowDotMc(settings.show_dot_mc);
  }, [settings?.share_slug, settings?.headline, settings?.is_public]); // eslint-disable-line react-hooks/exhaustive-deps

  if (owner.isLoading) return <Skeleton className="h-40 w-full" />;
  if (owner.isError || !owner.data) return null;

  const data = owner.data;
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://haultrackerpro.com';
  // QR/PDF use saved settings only. An unsaved page name typed in the form
  // must never be encoded into a QR or PDF before it is saved.
  const savedSlug = settings?.share_slug ?? null;
  const liveUrl = shareToken
    ? recruiterProofShareUrl(origin, savedSlug, shareToken)
    : settings?.is_public && savedSlug
      ? recruiterProofShareUrl(origin, savedSlug)
      : '';
  const hasLiveLink = !!liveUrl;

  const save = async () => {
    setBusy(true);
    const { error } = await rpc('update_recruiter_proof_settings', {
      _recruiter_id: recruiterId,
      _is_public: isPublic,
      _share_slug: slug.trim() || null,
      _headline: headline.trim() || null,
      _sections: sections,
      _show_location: showLocation,
      _show_dot_mc: showDotMc,
    });
    setBusy(false);
    if (error) {
      const message = String(error.message ?? '');
      setFeedback(message.includes('slug_taken')
        ? 'That proof name is taken. Pick another.'
        : message.includes('slug_required')
          ? 'Add a proof name before publishing.'
          : 'Proof settings were not saved.');
      return;
    }
    setFeedback('Recruiter proof settings saved. Private sections stay hidden.');
    await qc.invalidateQueries({ queryKey: ['recruiter-proof-owner', recruiterId] });
  };

  const rotate = async () => {
    setBusy(true);
    const { data: result, error } = await rpc('rotate_recruiter_proof_share_link', {
      _recruiter_id: recruiterId,
    });
    setBusy(false);
    if (error || !result) { setFeedback('Share link was not created.'); return; }
    setShareToken((result as { share_token: string }).share_token);
    setFeedback('New private share link created. The old private link, and any QR encoding it, no longer opens your proof. Copy the new link now; for safety it cannot be shown again.' + (settings?.is_public ? ' Your public page is still published and its page-name link and QR still work until you turn off Publish and save.' : ''));
    await qc.invalidateQueries({ queryKey: ['recruiter-proof-owner', recruiterId] });
  };

  const revoke = async () => {
    setBusy(true);
    const { error } = await rpc('revoke_recruiter_proof_share_link', {
      _recruiter_id: recruiterId,
    });
    setBusy(false);
    if (error) { setFeedback('Share link was not revoked.'); return; }
    setShareToken(null);
    setFeedback('Private share link revoked. QR codes encoding that private link no longer open your proof.' + (settings?.is_public ? ' Your public page is still published and its page-name link and QR still work until you turn off Publish and save.' : '') + ' A PDF already downloaded stays readable as a dated snapshot.');
    await qc.invalidateQueries({ queryKey: ['recruiter-proof-owner', recruiterId] });
  };

  const downloadPdf = async () => {
    const { jsPDF } = await import('jspdf');
    const lines = recruiterProofPdfLines({
      recruiterName: data.recruiter_name,
      companyName: data.company_name,
      headline: headline || settings?.headline,
      recruiterScore: sections.recruiter_score ? data.scores.recruiter_score : undefined,
      companyScore: sections.company_score ? data.scores.company_score : undefined,
      moderationSummary: sections.moderation ? data.scores.moderation_summary : null,
      liveUrl,
      generatedAt: new Date(),
    });
    const doc = new jsPDF({ unit: 'pt', format: 'letter', compress: true });
    doc.setFillColor(17, 24, 39);
    doc.rect(0, 0, 612, 92, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(20);
    doc.text('HaulTrackerPro Recruiter Proof', 48, 42);
    doc.setFontSize(11);
    doc.setFont('helvetica', 'normal');
    doc.text('Separate Recruiter Score and Company Score. Live profile is the source of truth.', 48, 64);
    doc.setTextColor(17, 24, 39);
    let y = 128;
    if (liveUrl) {
      const qrPng = await liveProofQrPngDataUrl(qrRef.current);
      if (qrPng) {
        doc.addImage(qrPng, 'PNG', 48, y, 132, 132);
        y += 144;
      }
    }
    for (const line of lines.slice(1)) {
      if (!line) { y += 10; continue; }
      const wrapped = doc.splitTextToSize(line, 516) as string[];
      doc.setFontSize(line.includes('Score:') ? 13 : 11);
      doc.setFont('helvetica', line.includes('Score:') ? 'bold' : 'normal');
      doc.text(wrapped, 48, y);
      y += wrapped.length * 16 + 4;
      if (y > 720) { doc.addPage(); y = 64; }
    }
    doc.save('recruiter-proof.pdf');
    toast.success('Recruiter proof PDF downloaded');
  };

  const downloadQr = () => {
    if (!downloadQrSvgWithQuietZone('recruiter-proof-qr', 'recruiter-proof-qr.svg')) {
      toast.error('Create or publish the live link first.');
    }
  };

  return (
    <Card className="p-5 border-border/60 space-y-5" data-testid="recruiter-proof-panel">
      <div className="flex items-start gap-3">
        <div className="rounded-2xl bg-primary p-3 shrink-0">
          <ShieldCheck className="h-5 w-5 text-primary-foreground" />
        </div>
        <div>
          <h2 className="text-lg font-black tracking-tight">Recruiter Proof</h2>
          <p className="text-sm text-muted-foreground">
            Two separate scores, never blended, from verified driver reviews only. Private by
            default. You choose which sections show. Driver names, pay and private data never
            show. Reviews and scores are free for every verified driver.
          </p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <ScoreBlock label={RECRUITER_SCORE_LABEL} blurb={RECRUITER_SCORE_BLURB} score={data.scores.recruiter_score} />
        <ScoreBlock label={COMPANY_SCORE_LABEL} blurb={COMPANY_SCORE_BLURB} score={data.scores.company_score} />
      </div>
      <p className="text-xs text-muted-foreground">
        Moderation record: {data.scores.moderation_summary.under_review} under review,{' '}
        {data.scores.moderation_summary.kept} kept after appeal,{' '}
        {data.scores.moderation_summary.removed} removed by moderation. You can respond and
        appeal. You cannot edit, delete or change any rating.
      </p>

      {data.is_owner && (
        <section aria-label="Recruiter proof sharing" className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="recruiter-proof-slug">Proof name (live page)</Label>
              <Input id="recruiter-proof-slug" value={slug} maxLength={48}
                onChange={(e) => setSlug(e.target.value.toLowerCase())}
                placeholder="your-name-proof" />
            </div>
            <div>
              <Label htmlFor="recruiter-proof-headline">Headline</Label>
              <Input id="recruiter-proof-headline" value={headline} maxLength={160}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder="What drivers should know first" />
            </div>
          </div>
          <div className="space-y-2">
            {RECRUITER_PROOF_SECTIONS.map((section) => (
              <div key={section.key} className="flex items-start gap-2">
                <Checkbox id={`proof-section-${section.key}`}
                  checked={sections[section.key] === true}
                  onCheckedChange={(v) => setSections((m) => ({ ...m, [section.key]: v === true }))}
                  className="mt-0.5" />
                <Label htmlFor={`proof-section-${section.key}`} className="text-sm font-normal cursor-pointer">
                  <span className="font-semibold">{section.label}</span>
                  <span className="block text-xs text-muted-foreground">{section.blurb}</span>
                </Label>
              </div>
            ))}
            <div className="flex items-start gap-2">
              <Checkbox id="proof-show-location" checked={showLocation}
                onCheckedChange={(v) => setShowLocation(v === true)} className="mt-0.5" />
              <Label htmlFor="proof-show-location" className="text-sm font-normal cursor-pointer">Show company city and state</Label>
            </div>
            <div className="flex items-start gap-2">
              <Checkbox id="proof-show-dotmc" checked={showDotMc}
                onCheckedChange={(v) => setShowDotMc(v === true)} className="mt-0.5" />
              <Label htmlFor="proof-show-dotmc" className="text-sm font-normal cursor-pointer">Show DOT/MC numbers and verification state</Label>
            </div>
            <div className="flex items-start gap-2">
              <Checkbox id="proof-is-public" checked={isPublic}
                onCheckedChange={(v) => setIsPublic(v === true)} className="mt-0.5" />
              <Label htmlFor="proof-is-public" className="text-sm font-normal cursor-pointer">
                Publish the live proof page. Off means private unless someone has your share link.
              </Label>
            </div>
          </div>
          {feedback && <p role="status" className="text-sm">{feedback}</p>}
          <div className="flex flex-wrap gap-2">
            <Button className="min-h-11" disabled={busy} onClick={() => void save()}>
              Save proof settings
            </Button>
            <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => void rotate()}>
              {settings?.has_share_link ? 'Rotate share link' : 'Create share link'}
            </Button>
            {settings?.has_share_link && (
              <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => void revoke()}>
                Revoke share link
              </Button>
            )}
            <Button variant="outline" className="min-h-11" onClick={() => void downloadPdf()}>
              <FileDown className="h-4 w-4" /> Download proof PDF
            </Button>
          </div>
          {hasLiveLink ? (
            <div className="flex flex-wrap items-start gap-4 rounded-lg border border-border/60 p-3">
              <div id="recruiter-proof-qr">
                <LiveProofQr ref={qrRef} url={liveUrl} size={112}
                  caption="Scan for the live recruiter proof profile." />
              </div>
              <div className="min-w-0 flex-1 space-y-2">
                <p className="break-all rounded-md bg-muted/30 p-2 text-xs">{liveUrl}</p>
                <p className="text-xs text-muted-foreground">
                  Live QR, generated on this device only, from your saved settings. It encodes
                  the live proof link and is never sent to an outside QR service. Regenerating or revoking stops the old private share link, and any QR code that encodes that private link, from opening the live profile. It does not unpublish a public page; turn off Publish public page and save to close that. A PDF already downloaded stays readable; only its live QR/link stops working.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" className="min-h-11"
                    onClick={() => void navigator.clipboard?.writeText(liveUrl).then(
                      () => toast.success('Live proof link copied'),
                      () => toast.error('Copy failed. Long-press the link instead.'),
                    )}>
                    <Copy className="h-4 w-4" /> Copy live link
                  </Button>
                  <Button size="sm" variant="outline" className="min-h-11" onClick={downloadQr}>
                    <Download className="h-4 w-4" /> Download QR
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              Publish the page or create a share link to get the live QR code. The PDF still
              downloads as a dated snapshot and names the live profile as the source of truth.
            </p>
          )}
        </section>
      )}
    </Card>
  );
}
