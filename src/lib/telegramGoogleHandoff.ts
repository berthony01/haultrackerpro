import { supabase } from '@/integrations/supabase/client';
import { readMiniAppRuntime, type MiniAppView } from '@/lib/telegramMiniApp';

/**
 * Google sign-in for the Telegram Mini App (Dec 20, 2026).
 *
 * Google blocks OAuth inside embedded webviews (403 disallowed_useragent),
 * and a session created in the phone's real browser is invisible to the
 * Mini App webview. So the Mini App starts a short-lived, single-use,
 * server-verified handoff, the real browser completes Google sign-in, and
 * the Mini App confirms the email and redeems the handoff for a session.
 * Nothing here fakes a sign-in: every step is verified server-side.
 */

export type GoogleHandoffPurpose = 'sign-in' | 'sign-up';
export type GoogleHandoffIntent = 'driver' | 'recruiter';

export interface GoogleHandoffResult {
  status?: string;
  code?: string;
  email?: string;
  view?: string;
  purpose?: string;
  intent?: string;
  tokenHash?: string;
  errorCode?: string;
}

const HANDOFF_ORIGINS = new Set([
  'https://haultrackerpro.com',
  'https://www.haultrackerpro.com',
  'https://haultrackerpro.pages.dev',
]);

/** External-browser return page URL. Only known HaulTracker origins are
 * trusted; anything else (preview/Lovable) falls back to production. */
export function googleHandoffReturnUrl(origin: string, code: string): string {
  const base = HANDOFF_ORIGINS.has(origin) ? origin : 'https://haultrackerpro.com';
  return `${base}/telegram-google?handoff=${encodeURIComponent(code)}`;
}

export function isValidHandoffCode(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

export function googleHandoffErrorMessage(errorCode: string | undefined): string {
  switch (errorCode) {
    case 'handoff_expired':
      return 'That Google sign-in expired. Tap Continue with Google to start again, or sign in with email and password.';
    case 'handoff_rate_limited':
      return 'Too many Google sign-in attempts. Wait a few minutes, or sign in with email and password.';
    case 'telegram_connection_conflict':
      return 'This Telegram account and that HaulTracker account are not connected to each other. Sign in to the connected account, or manage the connection on the website.';
    case 'telegram_session_expired':
      return 'Close this window and reopen the Mini App from the bot, then try Google sign-in again.';
    case 'handoff_conflict':
      return 'That Google sign-in was already used for a different account. Start again from the Mini App.';
    case 'sign_in_required':
      return 'Please finish signing in with Google in your browser first.';
    default:
      return 'Google sign-in could not be completed. Please try again, or sign in with email and password.';
  }
}

async function invokeHandoff(body: Record<string, unknown>): Promise<GoogleHandoffResult> {
  try {
    const { data, error } = await supabase.functions.invoke('telegram-mini-app', {
      timeout: 15000,
      body,
    });
    if (!error && data && typeof data === 'object') return data as GoogleHandoffResult;
    let errorCode: string | undefined;
    try {
      const response = (error as { context?: Response } | null)?.context;
      if (response instanceof Response) {
        const payload = await response.clone().json();
        if (typeof payload?.code === 'string') errorCode = payload.code;
      }
    } catch { /* Never expose raw transport or server details. */ }
    return { errorCode: errorCode ?? 'mini_app_unavailable' };
  } catch {
    return { errorCode: 'mini_app_unavailable' };
  }
}

export async function startGoogleHandoff(view: MiniAppView, purpose: GoogleHandoffPurpose, intent: GoogleHandoffIntent): Promise<GoogleHandoffResult> {
  const runtime = readMiniAppRuntime();
  if (!runtime?.initData) return { errorCode: 'telegram_session_expired' };
  return invokeHandoff({ action: 'google_start', initData: runtime.initData, view, purpose, intent });
}

export async function pollGoogleHandoff(code: string): Promise<GoogleHandoffResult> {
  const runtime = readMiniAppRuntime();
  if (!runtime?.initData) return { errorCode: 'telegram_session_expired' };
  return invokeHandoff({ action: 'google_poll', initData: runtime.initData, code });
}

export async function redeemGoogleHandoff(code: string): Promise<GoogleHandoffResult> {
  const runtime = readMiniAppRuntime();
  if (!runtime?.initData) return { errorCode: 'telegram_session_expired' };
  return invokeHandoff({ action: 'google_redeem', initData: runtime.initData, code });
}

export async function completeGoogleHandoff(code: string): Promise<GoogleHandoffResult> {
  return invokeHandoff({ action: 'google_complete', code });
}

/** Open the return page in the phone's real browser, where Google allows
 * sign-in. Telegram's openLink leaves the Mini App; window.open is the
 * non-Telegram fallback. */
export function openGoogleHandoffBrowser(code: string): void {
  const url = googleHandoffReturnUrl(window.location.origin, code);
  const runtime = readMiniAppRuntime();
  if (runtime?.initData && runtime.openLink) runtime.openLink(url);
  else window.open(url, '_blank', 'noopener,noreferrer');
}
