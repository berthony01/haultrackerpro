/**
 * CPM rate display (Bert, Dec 21, 2026): always at least two decimals, so
 * Tyler's $0.8/mile reads $0.80/mile everywhere. Exact rates keep their
 * extra precision ($0.655 stays $0.655, never rounded up to $0.66), so the
 * display never misstates the rate drivers will be paid.
 */
export function formatCpmRate(value: number | string | null | undefined): string {
  const n = typeof value === 'string' ? Number(value.trim()) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return '$0.00';
  return `$${n.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 6,
  })}`;
}
