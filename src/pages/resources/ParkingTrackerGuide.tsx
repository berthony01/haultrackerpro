import { Navigate } from 'react-router-dom';

// Removed in Batch 1 (Dec 18, 2026): there is no public parking guide or
// shared parking list. Saved spots are private, inside the driver tools.
export default function ParkingTrackerGuide() {
  return <Navigate to="/resources" replace />;
}
