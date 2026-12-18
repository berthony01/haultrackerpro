/**
 * Gate B marketing design tokens. One source for the public dark navy theme.
 * CTA text is near-black on the bright orange: white on hsl(25,95%,53%)
 * computes to 2.78:1 and fails WCAG AA, near-black computes to about 6.4:1.
 * Bright orange stays for icons and text on navy, where it passes.
 */
export const MARKETING = {
  bg: '#070B14',
  surface: 'hsl(220, 20%, 10%)',
  card: 'hsl(220, 22%, 12%)',
  border: 'hsl(220, 16%, 16%)',
  borderStrong: 'hsl(220, 16%, 18%)',
  amber: 'hsl(25, 95%, 53%)',
  amberBright: 'hsl(25, 95%, 60%)',
  ctaInk: 'hsl(220, 20%, 10%)',
  textMuted: 'hsl(220, 14%, 72%)',
  textDim: 'hsl(220, 12%, 64%)',
  footerDim: 'hsl(220, 10%, 62%)',
} as const;
