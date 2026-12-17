/**
 * Gate C item 16: onboarding sample load marking.
 * A sample saved as-is carries a notes tag (same pattern as [dh_pay:...]).
 * Tagged loads are excluded from financial summaries, reports, and tax
 * estimates, and are labeled in the loads list with a guided removal path.
 * Editing any sample field before saving makes it a real load (no tag).
 */
export const SAMPLE_LOAD_TAG = '[sample_load]';

export function isSampleLoad(load: { notes?: string | null } | null | undefined): boolean {
  return !!load?.notes && load.notes.includes(SAMPLE_LOAD_TAG);
}

export function excludeSampleLoads<T extends { notes?: string | null }>(loads: T[]): T[] {
  return loads.filter((l) => !isSampleLoad(l));
}

export function withSampleTag(notes: string | null | undefined): string {
  const base = (notes ?? '').trim();
  if (base.includes(SAMPLE_LOAD_TAG)) return base;
  return base ? `${base} ${SAMPLE_LOAD_TAG}` : SAMPLE_LOAD_TAG;
}

export function stripSampleTag(notes: string | null | undefined): string {
  return (notes ?? '').replace(SAMPLE_LOAD_TAG, '').replace(/\s+/g, ' ').trim();
}
