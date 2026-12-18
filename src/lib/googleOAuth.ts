/**
 * Direct Supabase Google OAuth (Gate A, Dec 17, 2026).
 *
 * Replaces the Lovable cloud-auth broker, which only works on Lovable
 * registered origins and would break Google sign-in on
 * haultrackerpro.pages.dev and on haultrackerpro.com once hosting moves
 * off Lovable. This talks straight to the project's own Supabase Auth
 * Google provider, so it works on any origin that is in the Supabase
 * redirect allowlist.
 *
 * The Google provider must be enabled in Supabase Auth with Bert's own
 * Google Cloud OAuth client. Until that is configured, starting Google
 * sign-in fails with a plain message and email sign-in keeps working.
 * Nothing here fakes a successful Google sign-in.
 */

export const GOOGLE_NOT_SET_UP_MESSAGE =
  'Google sign-in is not set up yet. Please sign in with your email and password.';
export const GOOGLE_FAILED_MESSAGE =
  "Couldn't start Google sign-in. Please try again, or sign in with your email and password.";

/**
 * Build the post-OAuth redirect URL on the current origin, preserving the
 * existing continuation contract: recruiter keeps the legacy
 * intent=recruiter param, assistant/agency/driver ride on the sanitized
 * next param. PublicRoute honors both after the session lands.
 */
export function buildGoogleOAuthRedirectUrl(
  origin: string,
  opts: { isRecruiter: boolean; effectiveNext: string | null },
): string {
  const params = new URLSearchParams();
  if (opts.isRecruiter) params.set('intent', 'recruiter');
  if (opts.effectiveNext) params.set('next', opts.effectiveNext);
  const qs = params.toString();
  return origin + '/' + (qs ? `?${qs}` : '');
}

/** Map a Supabase Auth error to a plain user message. */
export function googleSignInErrorMessage(error: unknown): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : String(error ?? '');
  const msg = raw.toLowerCase();
  if (
    msg.includes('provider is not enabled') ||
    msg.includes('unsupported provider') ||
    msg.includes('validation_failed') ||
    msg.includes('provider not enabled')
  ) {
    return GOOGLE_NOT_SET_UP_MESSAGE;
  }
  return GOOGLE_FAILED_MESSAGE;
}

export interface GoogleOAuthClient {
  auth: {
    signInWithOAuth: (args: {
      provider: 'google';
      options: { redirectTo: string; skipBrowserRedirect: boolean; queryParams?: Record<string,string> };
    }) => Promise<{
      data: { url: string | null } | null;
      error: { message: string } | null;
    }>;
  };
}

export interface StartGoogleSignInDeps {
  /** Defaults to window.location.assign. Injected in tests. */
  navigate?: (url: string) => void;
  /** Defaults to global fetch. Injected in tests. */
  fetchFn?: typeof fetch;
}

/**
 * Start Google sign-in. Returns null on success (browser is navigating to
 * Google) or a plain error message to show the user.
 *
 * skipBrowserRedirect plus a preflight check on the authorize URL keeps a
 * not-yet-configured Google provider from dumping the user on a raw
 * Supabase JSON error page: an explicit HTTP error from the authorize
 * endpoint becomes the plain not-set-up message. Any uncertainty in the
 * preflight (CORS, network, opaque redirect) falls through to the normal
 * navigation, exactly like a plain signInWithOAuth redirect.
 */
export async function startGoogleSignIn(
  client: GoogleOAuthClient,
  redirectTo: string,
  deps: StartGoogleSignInDeps = {},
): Promise<string | null> {
  const navigate =
    deps.navigate ?? ((url: string) => window.location.assign(url));
  const fetchFn = deps.fetchFn ?? fetch;

  let url: string | null = null;
  try {
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
    });
    if (error) return googleSignInErrorMessage(error);
    url = data?.url ?? null;
  } catch (err) {
    return googleSignInErrorMessage(err);
  }
  if (!url) return GOOGLE_FAILED_MESSAGE;

  try {
    const res = await fetchFn(url, { method: 'GET', redirect: 'manual' });
    if (res.status >= 400) {
      let body = '';
      try {
        body = await res.text();
      } catch {
        /* body is only used to pick the message */
      }
      return googleSignInErrorMessage(new Error(body || `HTTP ${res.status}`));
    }
  } catch {
    /* Preflight could not prove anything. Navigate as usual. */
  }

  navigate(url);
  return null;
}
