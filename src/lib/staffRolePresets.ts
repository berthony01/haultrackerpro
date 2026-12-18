/** Locked Batch A (Dec 18): named staff role presets. A preset is only a
 * permission map applied in the team editor; the database resolver stays the
 * authority and anti-escalation still applies. Safety = view + status +
 * alerts, never dispatch, never pay/settlement edit. */
import {
  RECRUITER_STAFF_PERMISSION_KEYS,
  type ParsedRecruiterStaffPermissions,
  type RecruiterStaffPermissionKey,
} from './recruiterStaffPermissions';

export type StaffRolePresetId = 'safety' | 'dispatcher' | 'view_only';

export interface StaffRolePreset {
  id: StaffRolePresetId;
  label: string;
  description: string;
  grants: readonly RecruiterStaffPermissionKey[];
}

export const STAFF_ROLE_PRESETS: readonly StaffRolePreset[] = [
  {
    id: 'safety',
    label: 'Safety',
    description: 'See driver loads, update load status and get safety alerts. Cannot dispatch loads or edit pay or settlements.',
    grants: ['loads_view', 'loads_update_status'],
  },
  {
    id: 'dispatcher',
    label: 'Dispatcher',
    description: 'See driver loads, dispatch loads to connected drivers and update load status.',
    grants: ['loads_view', 'loads_dispatch', 'loads_update_status'],
  },
  {
    id: 'view_only',
    label: 'View only',
    description: 'See driver loads. Cannot change anything.',
    grants: ['loads_view'],
  },
] as const;

/** Permissions a preset must never grant, whatever the editor state was. */
export const SAFETY_NEVER_GRANTS: readonly RecruiterStaffPermissionKey[] = [
  'loads_dispatch',
  'settlements_view',
  'settlements_prepare',
  'settlements_finalize',
  'reports_export',
  'team_manage',
] as const;

export function applyStaffRolePreset(
  presetId: StaffRolePresetId,
  current: ParsedRecruiterStaffPermissions,
): ParsedRecruiterStaffPermissions {
  const preset = STAFF_ROLE_PRESETS.find(p => p.id === presetId);
  if (!preset) return { ...current };
  const next = { ...current };
  // A preset replaces the load/dispatch/settlement slice exactly, so picking
  // Safety strips dispatch and pay access even if they were on before.
  const slice: RecruiterStaffPermissionKey[] = [
    'loads_view', 'loads_dispatch', 'loads_update_status',
    'settlements_view', 'settlements_prepare', 'settlements_finalize',
  ];
  for (const key of slice) next[key] = preset.grants.includes(key);
  return next;
}

export function emptyStaffPermissions(): ParsedRecruiterStaffPermissions {
  const out = {} as ParsedRecruiterStaffPermissions;
  for (const key of RECRUITER_STAFF_PERMISSION_KEYS) out[key] = false;
  return out;
}
