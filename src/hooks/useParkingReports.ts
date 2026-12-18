// Removed in Batch 1 (Dec 18, 2026): shared parking reports are retired.
// Private saved spots only. Kept as no-ops for stale imports.
export function useSubmitParkingReport() {
  return { mutate: () => {}, mutateAsync: async () => {}, isPending: false };
}
