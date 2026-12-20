import {
  RECRUITER_STAFF_PERMISSION_KEYS,
  RECRUITER_STAFF_PERMISSION_LABELS,
} from '@/lib/recruiterStaffPermissions';

/**
 * Plain door name from the granted permissions, for the invite card.
 * Truth rules (Dec 20, 2026 strict audit defect 3): Safety is only the
 * Safety preset shape (view + update status, no dispatch, no pay or
 * settlement access). View-only is its own preset. Anything else is a
 * general company workspace seat, never mislabeled Safety.
 */
export function pendingInviteDoorLabel(permissions: Record<string, boolean> | null | undefined): string {
  const granted = RECRUITER_STAFF_PERMISSION_KEYS.filter((key) => permissions?.[key] === true);
  if (permissions?.loads_dispatch === true) return 'Dispatch seat';
  const hasPayAccess = granted.some(
    (key) => key.startsWith('settlements_') || key === 'reports_export',
  );
  if (
    permissions?.loads_view === true &&
    permissions?.loads_update_status === true &&
    !hasPayAccess
  ) {
    return 'Safety seat';
  }
  if (granted.length === 1 && granted[0] === 'loads_view') return 'View-only seat';
  return 'Company workspace seat';
}

export function grantedStaffPermissionLabels(
  permissions: Record<string, boolean> | null | undefined,
): string[] {
  return RECRUITER_STAFF_PERMISSION_KEYS
    .filter((key) => permissions?.[key] === true)
    .map((key) => RECRUITER_STAFF_PERMISSION_LABELS[key]);
}
