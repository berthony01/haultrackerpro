// Removed in Batch 1 (Dec 18, 2026): there is no driver leaderboard.
// These stubs return empty values and never query the database.
export function useDriverLeaderboard(_limit = 10) {
  return { data: [] as never[], isLoading: false };
}
export function useMyLeaderboardRank(_limit = 10) {
  return { rows: [] as never[], me: null, top: [] as never[], isLoading: false };
}
