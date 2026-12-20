export const MINI_APP_VIEWS = ['home', 'post', 'opportunities', 'applications', 'conversations', 'dispatch', 'account', 'today', 'loads', 'money', 'more', 'inbox', 'jobs', 'assistant'] as const;
/** Driver Mini App tabs (locked Dec 18): own data only, never group money.
 * Batch D adds 'inbox' inside More: the driver's own conversation threads,
 * same records and privacy as the website inbox, never a group surface. */
export const DRIVER_MINI_APP_VIEWS = ['today', 'loads', 'money', 'more', 'inbox', 'jobs'] as const;
export type DriverMiniAppView = typeof DRIVER_MINI_APP_VIEWS[number];
export function isDriverMiniAppView(view: MiniAppView): view is DriverMiniAppView {
  return (DRIVER_MINI_APP_VIEWS as readonly string[]).includes(view);
}
export const DRIVER_PRIVACY_LINE = 'Your loads, expenses and money are private to you. The group only sees assignment and status, never your expenses or net pay, unless you share it.';
export type MiniAppView = typeof MINI_APP_VIEWS[number];
export const MINI_APP_BOT_URL = 'https://t.me/HaulTrackerBot';

export interface TelegramMiniAppRuntime {
  initData: string;
  initDataUnsafe?: {
    chat?: { id?: number; type?: string };
    start_param?: string;
  };
  ready: () => void;
  expand: () => void;
  close: () => void;
  openLink: (url: string) => void;
  openTelegramLink: (url: string) => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  setBottomBarColor?: (color: string) => void;
  enableClosingConfirmation?: () => void;
  disableClosingConfirmation?: () => void;
  onEvent: (event: string, callback: () => void) => void;
  offEvent: (event: string, callback: () => void) => void;
  BackButton: { show: () => void; hide: () => void; onClick: (callback: () => void) => void; offClick: (callback: () => void) => void };
}

declare global { interface Window { Telegram?: { WebApp?: TelegramMiniAppRuntime } } }

/** Telegram group context, present only when the Mini App was opened from a
 * group or supergroup. The usual entry is the private bot chat, which has no
 * chat context, so callers must treat null as "unknown", never as a guess. */
export function miniAppGroupChatId(
  runtime: TelegramMiniAppRuntime | null | undefined,
): number | null {
  const chat = runtime?.initDataUnsafe?.chat;
  if (!chat || (chat.type !== 'group' && chat.type !== 'supergroup')) return null;
  return typeof chat.id === 'number' && Number.isSafeInteger(chat.id) && chat.id !== 0
    ? chat.id
    : null;
}

export function readMiniAppRuntime(): TelegramMiniAppRuntime | null {
  return typeof window !== 'undefined' ? window.Telegram?.WebApp ?? null : null;
}

export function miniAppView(search: string): MiniAppView {
  const query = new URLSearchParams(search);
  const requested = query.get('view') ?? query.get('tgWebAppStartParam') ?? 'home';
  return MINI_APP_VIEWS.includes(requested as MiniAppView) ? requested as MiniAppView : 'home';
}

export function miniAppPath(view: MiniAppView, thread?: string | null): string {
  const query = new URLSearchParams({ view });
  if ((view === 'conversations' || view === 'inbox') && thread && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(thread)) query.set('thread', thread);
  return `/telegram?${query}`;
}

export function isMiniAppLocation(pathname: string, search = ''): boolean {
  if (pathname === '/telegram' || pathname.startsWith('/telegram/')) return true;
  // Google handoff return page carries a one-time code in its URL; it must
  // never reach analytics page-view tracking.
  if (pathname === '/telegram-google') return true;
  const next = new URLSearchParams(search).get('next') ?? '';
  return pathname === '/auth' && (next === '/telegram' || next.startsWith('/telegram?'));
}

export function websitePathForMiniApp(view: MiniAppView): string {
  if (view === 'assistant') return '/assistant';
  if (view === 'jobs') return '/find-work';
  if (view === 'inbox') return '/conversations?workspace=driver';
  if (isDriverMiniAppView(view)) return '/dashboard';
  if (view === 'dispatch') return '/dispatch';
  if (view === 'conversations') return '/conversations?workspace=recruiter';
  if (view === 'post' || view === 'opportunities') return '/dashboard?page=recruiter-access:manager';
  if (view === 'applications') return '/dashboard?page=recruiter-access:applications';
  return '/dashboard?page=recruiter-access';
}

export function openMiniAppWebsite(view: MiniAppView) {
  const url = `https://haultrackerpro.com${websitePathForMiniApp(view)}`;
  const runtime = readMiniAppRuntime();
  if (runtime?.initData && runtime.openLink) runtime.openLink(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}

let sdkPromise: Promise<TelegramMiniAppRuntime | null> | null = null;
export function loadMiniAppRuntime(): Promise<TelegramMiniAppRuntime | null> {
  if (readMiniAppRuntime()) return Promise.resolve(readMiniAppRuntime());
  if (sdkPromise) return sdkPromise;
  sdkPromise = new Promise(resolve => {
    const script = document.createElement('script');
    script.src = 'https://telegram.org/js/telegram-web-app.js';
    script.async = true;
    let finished = false;
    const finish = () => { if (!finished) { finished = true; clearTimeout(timer); resolve(readMiniAppRuntime()); } };
    const timer = setTimeout(finish, 10000);
    script.onload = finish;
    script.onerror = finish;
    document.head.appendChild(script);
  });
  return sdkPromise;
}

export function miniAppConnectionMessage(code: string | null) {
  if (code === 'telegram_session_expired') return 'Close this window and reopen the Mini App from the bot to refresh your Telegram session.';
  if (code === 'telegram_connection_conflict') return 'This Telegram account and HaulTracker account are not connected to each other. Sign in to the connected HaulTracker account, or manage the connection on the website.';
  if (code === 'sign_in_required') return 'Please sign in again with your confirmed HaulTracker account.';
  return 'The Telegram connection could not be verified. Try again or open HaulTrackerPro.com.';
}

/** Only same-origin invite routes may be opened from a pasted link. */
export function invitePathFromInput(raw: string): string | null {
  const match = raw.trim().match(/\/(recruiter|assistant|agency)\/invite\/([A-Za-z0-9._~-]+)/);
  return match ? `/${match[1]}/invite/${match[2]}` : null;
}
