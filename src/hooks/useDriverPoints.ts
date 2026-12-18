// Removed in Batch 1 (Dec 18, 2026): driver points and tiers are retired.
// These stubs return empty values and never query the database.
export function useDriverPoints() {
  return { data: undefined, isLoading: false };
}
export function tierFor(_total: number): { name: string; color: string } {
  return { name: '', color: '' };
}
export function nextTierProgress(_total: number): null {
  return null;
}
