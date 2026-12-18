// Removed in Batch 1 (Dec 18, 2026): the shared parking finder is
// retired. /parking now lists only the driver's own saved spots.
// Kept as a no-op so stale imports render nothing.
export function ParkingFinder(_props: { hasAccess?: boolean; subscriptionLoading?: boolean }) {
  return null;
}
