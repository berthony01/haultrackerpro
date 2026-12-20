import {
  RECRUITER_STAFF_PERMISSION_KEYS,
  RECRUITER_STAFF_PERMISSION_LABELS,
} from '@/lib/recruiterStaffPermissions';

/** Plain door name from the granted permissions, for the invite card. */
export function pendingInviteDoorLabel(permissions: Record<string, boolean> | null | undefined): string {
  if (permissions?.loads_dispatch === true) return 'Dispatch seat';
  if (permissions?.loads_view === true || permissions?.loads_update_status === true) return 'Safety seat';
  return 'Company workspace seat';
}

export function grantedStaffPermissionLabels(
  permissions: Record<string, boolean> | null | undefined,
): string[] {
  return RECRUITER_STAFF_PERMISSION_KEYS
    .filter((key) => permissions?.[key] === true)
    .map((key) => RECRUITER_STAFF_PERMISSION_LABELS[key]);
}
