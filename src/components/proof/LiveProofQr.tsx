/** Shared live-proof QR (dispatcher proof now, recruiter proof later).
 *
 * The QR is generated entirely on this device with react-qr-code. The
 * live URL, which may carry a private share token, is never sent to an
 * outside QR service. The QR points at the live profile; regenerating or
 * revoking stops QRs that encode the old private link. A published
 * public page stays live until the owner unpublishes it.
 */
import { forwardRef } from 'react';
import QRCode from 'react-qr-code';

export const LiveProofQr = forwardRef<HTMLDivElement, {
  url: string;
  size?: number;
  caption?: string;
}>(function LiveProofQr({ url, size = 168, caption }, ref) {
  return (
    <figure className="inline-flex flex-col items-center gap-2" data-testid="live-proof-qr">
      <div ref={ref} className="rounded-xl bg-white p-4" aria-label={`QR code for ${url}`}>
        <QRCode value={url} size={size} />
      </div>
      <figcaption className="max-w-[220px] text-center text-xs text-muted-foreground">
        {caption ?? 'Scan for the live proof profile. The live profile is always the current source of truth.'}
      </figcaption>
    </figure>
  );
});

/** Rasterize the rendered QR SVG to a PNG data URL for PDF embedding.
 * Fully client-side: the URL never leaves the device. Returns null when
 * the browser cannot rasterize; callers fall back to printing the URL. */
export async function liveProofQrPngDataUrl(
  container: HTMLElement | null, px = 512,
): Promise<string | null> {
  const svg = container?.querySelector('svg');
  if (!svg || typeof document === 'undefined') return null;
  try {
    const xml = new XMLSerializer().serializeToString(svg);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const objectUrl = URL.createObjectURL(blob);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('qr_image_failed'));
        img.src = objectUrl;
      });
      const canvas = document.createElement('canvas');
      canvas.width = px;
      canvas.height = px;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, px, px);
      // White quiet zone around the code so printed QRs stay scannable.
      const pad = Math.round(px * 0.08);
      ctx.drawImage(img, pad, pad, px - pad * 2, px - pad * 2);
      return canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}
