import { useCallback, useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useUserRole, type UserRole } from '@/hooks/useUserRole';
import { useUserCapabilities } from '@/hooks/useUserCapabilities';
import { useRecruiterStaffWorkspace } from '@/hooks/recruiter/useRecruiterStaffWorkspace';
import {
  computeWorkspaceAccess,
  type WorkspaceRole,
} from '@/lib/workspaceAccess';
import type { UserCapabilitiesView, UserCapabilityRow } from '@/lib/userCapabilities';

const LEGACY_UNSCOPED_KEY = 'htp_view_mode';
const STORAGE_PREFIX = 'htp_view_mode:';
/** Phase 1S-A8 — transient, one-shot workspace choice hint written by
 *  `/auth` and `/start`. Preference ONLY: never grants capability access. */
const WORKSPACE_INTENT_KEY = 'htp_workspace_intent';

function scopedKey(userId: string): string {
  return `${STORAGE_PREFIX}${userId}`;
}

/** Same-tab selection signal: every mounted useViewMode instance hears an
 *  explicit switch. Carries a PREFERENCE only — each instance still validates
 *  it against its own trusted capability view before exposing it. */
type SelectionListener = (userId: string, next: WorkspaceRole) => void;
const selectionListeners = new Set<SelectionListener>();
export function __viewModeListenerCount(): number { return selectionListeners.size; }

function readStored(key: string): WorkspaceRole | null {
  try {
    const v = localStorage.getItem(key);
    return v === 'driver' || v === 'recruiter' ? v : null;
  } catch {
    return null;
  }
}

function writeStored(key: string, v: WorkspaceRole) {
  try { localStorage.setItem(key, v); } catch {}
}

function clearStored(key: string) {
  try { localStorage.removeItem(key); } catch {}
}

/** Read the transient workspace intent. Only `driver`/`recruiter` are
 *  accepted; anything else (including a forged value) is treated as null. */
function readWorkspaceIntent(): WorkspaceRole | null {
  try {
    const v = sessionStorage.getItem(WORKSPACE_INTENT_KEY);
    return v === 'driver' || v === 'recruiter' ? v : null;
  } catch {
    return null;
  }
}

function clearWorkspaceIntent() {
  try { sessionStorage.removeItem(WORKSPACE_INTENT_KEY); } catch {}
}


/**
 * Phase 1J-B1 — Capability-driven, user-bound view mode with a
 * synchronous render-time access gate.
 *
 * `effectiveRole` is derived synchronously on every render from the
 * currently validated capability view. It is non-null only when all of
 * these hold on THIS render:
 *   - auth, capability, and role are not loading
 *   - an authenticated `user.id` is present
 *   - no capability error
 *   - the current selection (in-memory or scoped storage) is allowed by
 *     the validated capability rows
 * Otherwise `effectiveRole` is `null` immediately, before any effect
 * runs. A reconciliation effect may still persist/clear the scoped
 * storage preference and normalize in-memory state to the next allowed
 * workspace, but it is NEVER the sole access guard.
 *
 * Storage is bound to `htp_view_mode:<userId>`. The legacy unscoped
 * `htp_view_mode` key is proactively cleared and never trusted. Admin
 * status is NOT an authorization signal.
 */
export function useViewMode() {
  const { user, loading: authLoading } = useAuth();
  const capabilities = useUserCapabilities();
  const { role: preferredRole, isLoading: roleLoading } = useUserRole();
  const staff = useRecruiterStaffWorkspace();

  const userId = user?.id ?? null;
  const rows = capabilities.rows as readonly UserCapabilityRow[] | undefined;
  const hasError = !!capabilities.error;
  const isLoading =
    authLoading || capabilities.isLoading || roleLoading;
  // Staff discovery is tracked SEPARATELY: a slow/failing staff lookup must
  // never gate an otherwise valid driver workspace.
  const staffLoading = staff.isLoading;

  // Stable trusted view: a plain object holding only the validated rows.
  // Every downstream consumer re-derives access from these rows.
  const trustedView = useMemo<UserCapabilitiesView | null>(() => {
    if (hasError || !rows) return null;
    return { rows: rows as UserCapabilityRow[] } as UserCapabilitiesView;
  }, [rows, hasError]);

  const decisions = useMemo(
    () => computeWorkspaceAccess(trustedView),
    [trustedView],
  );

  // -------------------------------------------------------------------
  // Phase RC-1C — STAFF workspace overlay.
  //
  // Additive organizational entry ONLY. It may grant recruiter HUB entry
  // when the personal recruiter capability is ABSENT (null) or still in
  // unfinished 'setup' and a validated staff workspace is selected.
  // Dec 20, 2026 defect: an accepted dispatcher whose own recruiter
  // capability sat in 'setup' had an active membership but no Dispatch
  // workspace, because setup blocked the overlay. Setup grants no
  // operations, so it must not hide a granted staff seat. The overlay
  // NEVER bypasses active / suspended / revoked capability states and
  // NEVER grants recruiter operations.
  // -------------------------------------------------------------------
  const personalRecruiterStatus = decisions.recruiterCapabilityStatus;
  const selectedStaffWorkspace = staff.selectedWorkspace;
  const staffOverlayEligible =
    personalRecruiterStatus === null || personalRecruiterStatus === 'setup';
  const staffOverlayActive =
    !!userId &&
    !!trustedView &&
    staffOverlayEligible &&
    !!selectedStaffWorkspace;

  const recruiterHubAllowed = decisions.recruiterHubAllowed || staffOverlayActive;
  // Operations remain capability-derived only. Staff is always false.
  const recruiterOperationsAllowed = decisions.recruiterOperationsAllowed;

  const recruiterAccessKind: 'capability' | 'staff' | null =
    staffOverlayActive
      ? 'staff'
      : personalRecruiterStatus !== null
        ? 'capability'
        : null;

  /** Shell/navigation status — NOT a personal capability claim. */
  const recruiterWorkspaceStatus =
    personalRecruiterStatus ?? (staffOverlayActive ? ('active' as const) : null);

  // In-memory selection tracks explicit switches only. It is validated
  // synchronously on every render before being exposed as `effectiveRole`.
  const [selection, setSelection] = useState<WorkspaceRole | null>(null);

  // Same-tab sync: adopt another instance's explicit switch for the SAME user.
  // setSelection with an equal value is a no-op, so this cannot loop.
  useEffect(() => {
    if (!userId) return;
    const listener: SelectionListener = (uid, next) => {
      if (uid === userId) setSelection(next);
    };
    selectionListeners.add(listener);
    return () => { selectionListeners.delete(listener); };
  }, [userId]);

  // Legacy unscoped key must never be trusted; clear it once on mount.
  useEffect(() => {
    try { localStorage.removeItem(LEGACY_UNSCOPED_KEY); } catch {}
  }, []);

  /** Combined hub authorization: capability rows OR validated staff overlay. */
  const workspaceAllowed = useCallback(
    (role: WorkspaceRole | null): boolean => {
      if (role === 'driver') return decisions.driverWorkspaceAllowed;
      if (role === 'recruiter') return recruiterHubAllowed;
      return false;
    },
    [decisions.driverWorkspaceAllowed, recruiterHubAllowed],
  );

  // -------------------------------------------------------------------
  // SYNCHRONOUS render-time access gate.
  // No effect has run yet. This is the source of truth for consumers.
  // -------------------------------------------------------------------
  const effectiveRole: WorkspaceRole | null = useMemo(() => {
    if (isLoading) return null;
    if (!userId) return null;
    if (!trustedView) return null;

    // Transient one-shot workspace intent (explicit Driver/Recruiter
    // choice on /auth or /start) takes precedence over stored preference
    // and preferredRole — but ONLY when the CURRENT validated access
    // allows it. A forged/stale intent grants nothing.
    const intent = readWorkspaceIntent();
    if (intent && workspaceAllowed(intent)) {
      return intent;
    }

    // Honor an explicit in-memory selection only if it is still allowed.
    if (selection && workspaceAllowed(selection)) {
      return selection;
    }

    // Otherwise resolve from scoped stored preference + preferred role
    // hint, then fall back. Fails closed — never synthesizes driver.
    const stored = readStored(scopedKey(userId));
    if (stored && workspaceAllowed(stored)) return stored;
    const preferred =
      preferredRole === 'driver' || preferredRole === 'recruiter'
        ? (preferredRole as WorkspaceRole)
        : null;
    if (preferred && workspaceAllowed(preferred)) return preferred;
    if (decisions.driverWorkspaceAllowed) return 'driver';
    if (recruiterHubAllowed) return 'recruiter';
    return null;
  }, [
    isLoading,
    userId,
    trustedView,
    selection,
    preferredRole,
    workspaceAllowed,
    decisions.driverWorkspaceAllowed,
    recruiterHubAllowed,
  ]);

  // Reconciliation effect: persist/clear scoped storage and normalize
  // in-memory selection. Runs AFTER render; never the access guard.
  useEffect(() => {
    if (isLoading) return;
    if (!userId) {
      if (selection !== null) setSelection(null);
      return;
    }
    if (!trustedView) {
      if (selection !== null) setSelection(null);
      return;
    }
    const key = scopedKey(userId);

    const intent = readWorkspaceIntent();
    if (intent) {
      clearWorkspaceIntent();
      if (workspaceAllowed(intent)) {
        writeStored(key, intent);
        if (selection !== intent) setSelection(intent);
        return;
      }
    }

    const stored = readStored(key);
    if (stored && !workspaceAllowed(stored)) {
      clearStored(key);
    }
    // Drop any stale selection that is no longer allowed.
    if (selection && !workspaceAllowed(selection)) {
      setSelection(null);
    }
  }, [isLoading, userId, trustedView, selection, workspaceAllowed]);


  const setViewMode = useCallback(
    (next: WorkspaceRole) => {
      if (!userId) return;
      if (!trustedView) return;
      if (!workspaceAllowed(next)) return;
      setSelection(next);
      writeStored(scopedKey(userId), next);
      selectionListeners.forEach((l) => l(userId, next));
    },
    [userId, trustedView, workspaceAllowed],
  );

  return {
    effectiveRole,
    viewMode: effectiveRole,
    setViewMode,
    canSwitch: decisions.driverWorkspaceAllowed && recruiterHubAllowed,
    isLoading,
    error: capabilities.error ?? null,
    driverWorkspaceAllowed: decisions.driverWorkspaceAllowed,
    recruiterHubAllowed,
    recruiterOperationsAllowed,
    driverCapabilityStatus: decisions.driverCapabilityStatus,
    /** Personal recruiter capability status (owner/capability semantics). */
    recruiterCapabilityStatus: personalRecruiterStatus,
    /** Shell/navigation recruiter status (capability OR staff overlay). */
    recruiterWorkspaceStatus,
    recruiterAccessKind,
    // ---- RC-1C staff workspace entry context ----
    staffWorkspaces: staff.workspaces,
    selectedStaffWorkspace: staffOverlayActive ? selectedStaffWorkspace : null,
    staffSelectionRequired: staffOverlayEligible && staff.requiresSelection,
    /** Separate from `error`: staff discovery failure must never block driver use. */
    staffWorkspaceError: staff.error,
    /** Separate from `isLoading`: staff discovery settle state. */
    staffLoading,
    selectStaffWorkspace: staff.selectWorkspace,
    clearStaffWorkspaceSelection: staff.clearSelection,
  };
}

// Re-export UserRole type for backward compatibility with any callers
// that imported it from this module.
export type { UserRole };
