// Removed in Batch 1 (Dec 18, 2026): shared parking verifications are
// retired. Private saved spots only. Kept as no-ops for stale imports.
export interface ParkingVerificationRow {
  id: string;
  parking_id: string;
  verified_status: 'available' | 'limited' | 'full';
  created_at: string;
}
export function useRecentParkingVerifications() {
  return { data: [] as ParkingVerificationRow[], isLoading: false };
}
export function useParkingVerificationsForLocation(_parkingId: string | null) {
  return { data: [] as ParkingVerificationRow[], isLoading: false };
}
export function useSubmitParkingVerification() {
  return { mutate: () => {}, mutateAsync: async () => {}, isPending: false };
}
