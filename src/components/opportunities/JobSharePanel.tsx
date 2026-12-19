import { useState } from 'react';
import { Check, Copy, Mail, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import QRCode from 'react-qr-code';

/**
 * Share a job everywhere. Link carries utm_source per channel plus an
 * optional sharer ref so applications can be attributed. No private data
 * in the link: job id + source only. The QR code is generated on this
 * device only; the tracked link is never sent to an outside QR service.
 */
export function jobShareUrl(jobId: string, source: string, sharerRef?: string | null) {
  const params = new URLSearchParams({ job: jobId, utm_source: source, utm_medium: 'share' });
  if (sharerRef) params.set('ref', sharerRef);
  return `https://haultrackerpro.com/jobs/${jobId}?${params.toString()}`;
}

export function JobSharePanel({
  jobId,
  title,
  companyName,
  sharerRef,
}: {
  jobId: string;
  title: string;
  companyName?: string | null;
  sharerRef?: string | null;
}) {
  const [copied, setCopied] = useState(false);
  const text = `${title}${companyName ? ` at ${companyName}` : ''} — see pay, home time, and equipment before you apply on HaulTrackerPro.`;
  const link = (source: string) => jobShareUrl(jobId, source, sharerRef);
  const channels: { label: string; href: string }[] = [
    { label: 'Facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link('facebook'))}` },
    { label: 'X', href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link('x'))}` },
    { label: 'LinkedIn', href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link('linkedin'))}` },
    { label: 'WhatsApp', href: `https://wa.me/?text=${encodeURIComponent(`${text} ${link('whatsapp')}`)}` },
    { label: 'Telegram', href: `https://t.me/share/url?url=${encodeURIComponent(link('telegram'))}&text=${encodeURIComponent(text)}` },
    { label: 'Email', href: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${text}\n\n${link('email')}`)}` },
  ];
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link('copy'));
      setCopied(true);
      toast.success('Job link copied');
    } catch {
      toast.error('Copy failed. Long-press the link instead.');
    }
  };
  const nativeShare = async () => {
    if (navigator.share) {
      try { await navigator.share({ title, text, url: link('native') }); } catch { /* user cancelled */ }
    } else {
      void copy();
    }
  };
  return (
    <section aria-label="Share this job" className="premium-card space-y-3 p-4 sm:p-5" data-testid="job-share-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold">Share this job</h2>
          <p className="text-sm text-muted-foreground">
            Send it to a driver who fits. The link shows where it was shared from, nothing private.
          </p>
        </div>
        <div className="rounded-lg bg-white p-1" role="img" aria-label="QR code for this job link">
          <QRCode value={link('qr')} size={84} />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button className="min-h-11" onClick={() => void nativeShare()}>
          <Share2 className="h-4 w-4" /> Share
        </Button>
        <Button variant="outline" className="min-h-11" onClick={() => void copy()}>
          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} Copy link
        </Button>
        {channels.map((c) => (
          <Button key={c.label} asChild variant="outline" className="min-h-11">
            <a href={c.href} target="_blank" rel="noreferrer">
              {c.label === 'Email' && <Mail className="h-4 w-4" />}
              {c.label}
            </a>
          </Button>
        ))}
      </div>
    </section>
  );
}
