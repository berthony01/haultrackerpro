/** QR download helpers. Downloaded QR images carry a white quiet zone
 * (padding) around the code so scanners can read them when printed or
 * pasted onto dark backgrounds. Generation stays on this device; the
 * encoded link is never sent to an outside QR service. */

/** Wrap a rendered QR SVG with white quiet-zone padding. The react-qr-code
 * SVG uses a viewBox of "0 0 N N" where N is the module count; padding of
 * 4 modules on each side is the QR specification quiet zone. */
export function qrSvgWithQuietZone(svg: SVGSVGElement, padModules = 4): string {
  const viewBox = svg.getAttribute('viewBox') ?? '';
  const parts = viewBox.split(/\s+/).map(Number);
  const size = parts.length === 4 && parts[2] > 0 ? parts[2] : 100;
  const total = size + padModules * 2;
  const inner = new XMLSerializer().serializeToString(svg)
    .replace(/<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}">`
    + `<rect width="${total}" height="${total}" fill="#ffffff"/>`
    + `<g transform="translate(${padModules} ${padModules})">${inner}</g></svg>`;
}

/** Download the QR inside a container as an SVG with quiet-zone padding.
 * Returns false when no QR is rendered yet. */
export function downloadQrSvgWithQuietZone(containerId: string, filename: string): boolean {
  const svg = document.getElementById(containerId)?.querySelector('svg');
  if (!svg) return false;
  const blob = new Blob([qrSvgWithQuietZone(svg as SVGSVGElement)],
    { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return true;
}
