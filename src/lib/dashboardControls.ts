/**
 * Pure control rules for dashboard shells. Kept free of React and data
 * fetching so permission and navigation decisions can be tested directly.
 * A URL hint never grants access by itself: callers pass the already
 * resolved workspace state, and these helpers only choose a safe target.
 */

/** Driver dashboard pages that may be opened from a ?page= hint. */
export const DRIVER_DEEP_LINK_PAGES = new Set<string>([
  'dashboard',
  'loads',
  'expenses',
  'fuel',
  'reports',
  'monthly',
  'alerts',
  'scorecard',
  'closeout',
  'recurring_expenses',
  'settlements',
  'contracts',
  'settings',
  'add_expense',
  'add_fuel',
  'more',
]);

export function resolveDriverDeepLink(input: {
  pageParam: string | null | undefined;
  driverWorkspaceAllowed: boolean | null | undefined;
  effectiveRole: string | null | undefined;
  isActingAsAssistant: boolean;
  workspaceError?: unknown;
}): string | null {
  const { pageParam } = input;
  if (!pageParam || !DRIVER_DEEP_LINK_PAGES.has(pageParam)) return null;
  if (input.workspaceError || input.isActingAsAssistant) return null;
  if (input.driverWorkspaceAllowed !== true || input.effectiveRole !== 'driver') return null;
  return pageParam;
}

/**
 * Bottom navigation active item. Pages that live inside the More sheet
 * light up More, and the add forms light up Add, instead of leaving the
 * bar with no active item at all.
 */
export function bottomNavActiveId(active: string, navIds: readonly string[]): string | null {
  if (navIds.includes(active)) return active;
  if (active === 'add' || active === 'add_expense' || active === 'add_fuel') {
    return navIds.includes('add') ? 'add' : navIds.includes('more') ? 'more' : null;
  }
  if (active.startsWith('recruiter-access')) {
    return navIds.includes('recruiter-access') ? 'recruiter-access' : null;
  }
  return navIds.includes('more') ? 'more' : null;
}

/** AppShell logo destination: the current workspace home, not always driver. */
export function appShellHomeForPath(pathname: string): { to: string; label: string } {
  if (pathname === '/agency' || pathname.startsWith('/agency/')) return { to: '/agency', label: 'Agency Console' };
  if (pathname === '/assistant' || pathname.startsWith('/assistant/')) return { to: '/assistant', label: 'Assistant home' };
  if (pathname === '/dispatch') return { to: '/dispatch', label: 'Dispatch workspace' };
  if (pathname === '/safety') return { to: '/safety', label: 'Safety workspace' };
  if (pathname === '/find-work') return { to: '/find-work', label: 'Find Work' };
  if (pathname === '/conversations') return { to: '/start', label: 'Workspaces' };
  if (pathname.startsWith('/driver/')) return { to: '/dashboard', label: 'Driver dashboard' };
  return { to: '/dashboard', label: 'Driver dashboard' };
}

export const ADMIN_TAB_VALUES = [
  'overview',
  'activation',
  'users',
  'drivers',
  'leads',
  'opportunities',
  'applications',
  'recruiters',
  'recruiter-leaderboard',
  'referrals',
  'contracts',
  'admins',
  'billing',
  'feedback',
  'moderation',
  'emails',
  'audit-logs',
] as const;

export function adminTabFromSearch(search: string): string {
  const tab = new URLSearchParams(search).get('tab');
  return tab && (ADMIN_TAB_VALUES as readonly string[]).includes(tab) ? tab : 'overview';
}

/** First visible agency tab when the stored tab is hidden or unset. */
export function agencyVisibleTab(activeTab: string, visibleValues: readonly string[]): string {
  if (visibleValues.includes(activeTab)) return activeTab;
  return visibleValues[0] ?? '';
}

export function clampPageIndex(currentPage: number, totalPages: number): number {
  if (!Number.isFinite(currentPage) || totalPages <= 0) return 0;
  return Math.min(Math.max(0, Math.trunc(currentPage)), totalPages - 1);
}

/** Settings anchor hash to accordion section value. */
const SETTINGS_HASH_SECTIONS: Record<string, string> = {
  'settings-profile': 'account',
  'settings-pay': 'defaults',
  'settings-taxes': 'taxes',
  'settings-privacy': 'support',
  'settings-connections': 'assistants',
  'settings-notifications': 'notifications',
  'settings-billing': 'billing',
  'settings-data': 'data',
};

export function settingsSectionForHash(hash: string): string | null {
  const key = hash.replace(/^#/, '');
  return SETTINGS_HASH_SECTIONS[key] ?? null;
}

export interface AccessorialCaptureInput {
  kind: string;
  minutes: string;
  amount: string;
  computedDetention: number;
  hasSelectedLoad: boolean;
}

/**
 * Validate a detention or accessorial capture before any RPC call.
 * Returns an error message, or the exact amount to send.
 */
export function validateAccessorialCapture(
  input: AccessorialCaptureInput,
): { error: string } | { amount: number; minutes: number | null } {
  if (!input.hasSelectedLoad) return { error: 'Pick the load this charge belongs to first.' };
  const minutesRaw = input.minutes.trim();
  const minutes = minutesRaw === '' ? null : Number(minutesRaw);
  if (minutes !== null && (!Number.isFinite(minutes) || minutes < 0 || minutes > 100000)) {
    return { error: 'Minutes waited must be a number from 0 to 100000.' };
  }
  if (input.kind === 'detention' && (minutes === null || minutes <= 0)) {
    return { error: 'Enter the minutes waited for detention.' };
  }
  const amountRaw = input.amount.trim();
  const amount = amountRaw === ''
    ? (input.kind === 'detention' ? input.computedDetention : NaN)
    : Number(amountRaw);
  if (!Number.isFinite(amount) || amount <= 0 || amount > 1000000) {
    return { error: 'Enter an amount above $0. Nothing is captured with a zero or blank amount.' };
  }
  return { amount: Math.round(amount * 100) / 100, minutes };
}

/**
 * A rate confirmation attach is ready only with a real file and at
 * least one reviewed extracted field. A PDF with no readable text
 * must never attach with an empty extract.
 */
export function rateconAttachBlocker(input: {
  file: { name: string; type: string; size: number } | null;
  hasSelectedLoad: boolean;
  reviewFieldCount: number | null;
}): string | null {
  if (!input.hasSelectedLoad) return 'Pick the load this rate confirmation belongs to.';
  if (!input.file) return 'Choose the rate confirmation file to attach.';
  if (input.file.size <= 0) return 'That file is empty. Choose the real rate confirmation file.';
  if (input.reviewFieldCount === null) return 'Extract and review the fields before attaching.';
  if (input.reviewFieldCount === 0) {
    return 'No fields could be read, so nothing is attached. Paste the rate confirmation text, extract again, and review the fields.';
  }
  return null;
}

export function isPdfFile(file: { name: string; type: string }): boolean {
  return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}
