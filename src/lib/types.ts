// Re-export the DB-driven Load type from the hook
export type { Load, LoadInsert, LoadUpdate } from '@/hooks/useLoads';

export interface WeekSummary {
  weekLabel: string;
  startDate: string;
  endDate: string;
  totalLoads: number;
  totalLoadedMiles: number;
  totalDeadheadMiles: number;
  totalEstimatedPay: number;
  totalActualPay: number;
  avgRatePerMile: number;
}

