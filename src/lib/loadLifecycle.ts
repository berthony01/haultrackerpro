export type LifecycleStage =
  | 'awaiting_accept' | 'accepted' | 'en_route' | 'arrived_pickup' | 'loaded'
  | 'arrived_delivery' | 'delivered' | 'pod_uploaded' | 'rejected' | 'cancelled';

export const LIFECYCLE_LABEL: Record<LifecycleStage, string> = {
  awaiting_accept: 'Waiting for driver to accept',
  accepted: 'Accepted',
  en_route: 'En route',
  arrived_pickup: 'Arrived at pickup',
  loaded: 'Loaded',
  arrived_delivery: 'Arrived at delivery',
  delivered: 'Delivered',
  pod_uploaded: 'Delivered, POD uploaded',
  rejected: 'Rejected by driver',
  cancelled: 'Cancelled',
};

export const LIFECYCLE_NEXT: Partial<Record<LifecycleStage, { action: string; label: string }>> = {
  accepted: { action: 'en_route', label: 'En Route' },
  en_route: { action: 'arrived_pickup', label: 'Arrived Pickup' },
  arrived_pickup: { action: 'loaded', label: 'Loaded' },
  loaded: { action: 'arrived_delivery', label: 'Arrived Delivery' },
  arrived_delivery: { action: 'delivered', label: 'Delivered' },
  delivered: { action: 'upload_pod', label: 'Upload POD' },
};

export function stageOf(load: { lifecycle_stage?: string | null; status: string; driver_response_status?: string | null }): LifecycleStage {
  if (load.lifecycle_stage) return load.lifecycle_stage as LifecycleStage;
  if (load.status === 'cancelled') return 'cancelled';
  if (load.status === 'completed') return 'delivered';
  if (load.status === 'en_route') return 'en_route';
  if (load.driver_response_status === 'declined') return 'rejected';
  if (load.driver_response_status === 'accepted') return 'accepted';
  return 'awaiting_accept';
}
