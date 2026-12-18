// Gate A auth fixes (Dec 17, 2026): direct Supabase Google OAuth,
// Stripe origin allowlists include haultrackerpro.pages.dev, and the
// Reports Upgrade button no longer renders a blank page.

import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildGoogleOAuthRedirectUrl,
  googleSignInErrorMessage,
  startGoogleSignIn,
  GOOGLE_NOT_SET_UP_MESSAGE,
  GOOGLE_FAILED_MESSAGE,
  type GoogleOAuthClient,
} from '../lib/googleOAuth';
import { resolveDashboardNavigation } from '../lib/dashboardWorkspacePolicy';
import {
  isAllowedRecruiterOrigin,
  RECRUITER_ALLOWED_ORIGINS,
} from '../../supabase/functions/_shared/recruiter-checkout';
import {
  isAllowedAgencyOrigin,
  AGENCY_ALLOWED_ORIGINS,
} from '../../supabase/functions/_shared/agency-checkout';

const PAGES_DEV = 'https://haultrackerpro.pages.dev';

describe('Gate A: Google OAuth redirect URL', () => {
  it('plain driver lands on origin root', () => {
    expect(
      buildGoogleOAuthRedirectUrl(PAGES_DEV, { isRecruiter: false, effectiveNext: null }),
    ).toBe(`${PAGES_DEV}/`);
  });

  it('recruiter keeps legacy intent param', () => {
    expect(
      buildGoogleOAuthRedirectUrl('https://haultrackerpro.com', {
        isRecruiter: true,
        effectiveNext: null,
      }),
    ).toBe('https://haultrackerpro.com/?intent=recruiter');
  });

  it('assistant/agency next is preserved and encoded', () => {
    expect(
      buildGoogleOAuthRedirectUrl(PAGES_DEV, { isRecruiter: false, effectiveNext: '/assistant' }),
    ).toBe(`${PAGES_DEV}/?next=%2Fassistant`);
    expect(
      buildGoogleOAuthRedirectUrl(PAGES_DEV, { isRecruiter: true, effectiveNext: '/agency' }),
    ).toBe(`${PAGES_DEV}/?intent=recruiter&next=%2Fagency`);
  });
});

describe('Gate A: Google OAuth error messages are plain', () => {
  it('provider not enabled maps to not-set-up message', () => {
    expect(
      googleSignInErrorMessage(new Error('Unsupported provider: provider is not enabled')),
    ).toBe(GOOGLE_NOT_SET_UP_MESSAGE);
    expect(googleSignInErrorMessage({ message: 'validation_failed' })).toBe(
      GOOGLE_NOT_SET_UP_MESSAGE,
    );
  });

  it('other errors map to the generic plain message', () => {
    expect(googleSignInErrorMessage(new Error('network down'))).toBe(GOOGLE_FAILED_MESSAGE);
    expect(googleSignInErrorMessage(null)).toBe(GOOGLE_FAILED_MESSAGE);
  });
});

function fakeClient(result: {
  data: { url: string | null } | null;
  error: { message: string } | null;
}): { client: GoogleOAuthClient; calls: unknown[] } {
  const calls: unknown[] = [];
  return {
    calls,
    client: {
      auth: {
        signInWithOAuth: async (args) => {
          calls.push(args);
          return result;
        },
      },
    },
  };
}

describe('Gate A: startGoogleSignIn', () => {
  it('calls supabase google provider with redirectTo and navigates to authorize URL', async () => {
    const { client, calls } = fakeClient({
      data: { url: 'https://example.supabase.co/auth/v1/authorize?provider=google' },
      error: null,
    });
    const navigate = vi.fn();
    const fetchFn = vi.fn(async () => ({ status: 0, text: async () => '' })) as unknown as typeof fetch;
    const err = await startGoogleSignIn(client, `${PAGES_DEV}/?next=%2Fassistant`, {
      navigate,
      fetchFn,
    });
    expect(err).toBeNull();
    expect(calls).toEqual([
      {
        provider: 'google',
        options: { redirectTo: `${PAGES_DEV}/?next=%2Fassistant`, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
      },
    ]);
    expect(navigate).toHaveBeenCalledWith(
      'https://example.supabase.co/auth/v1/authorize?provider=google',
    );
  });

  it('provider-not-configured authorize error shows plain message, no navigation', async () => {
    const { client } = fakeClient({
      data: { url: 'https://example.supabase.co/auth/v1/authorize?provider=google' },
      error: null,
    });
    const navigate = vi.fn();
    const fetchFn = vi.fn(async () => ({
      status: 400,
      text: async () =>
        '{"code":400,"error_code":"validation_failed","msg":"Unsupported provider: provider is not enabled"}',
    })) as unknown as typeof fetch;
    const err = await startGoogleSignIn(client, `${PAGES_DEV}/`, { navigate, fetchFn });
    expect(err).toBe(GOOGLE_NOT_SET_UP_MESSAGE);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('supabase-returned error shows plain message, no navigation', async () => {
    const { client } = fakeClient({
      data: null,
      error: { message: 'Unsupported provider: provider is not enabled' },
    });
    const navigate = vi.fn();
    const err = await startGoogleSignIn(client, `${PAGES_DEV}/`, {
      navigate,
      fetchFn: vi.fn() as unknown as typeof fetch,
    });
    expect(err).toBe(GOOGLE_NOT_SET_UP_MESSAGE);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('preflight uncertainty falls through to navigation', async () => {
    const { client } = fakeClient({
      data: { url: 'https://example.supabase.co/auth/v1/authorize?provider=google' },
      error: null,
    });
    const navigate = vi.fn();
    const fetchFn = vi.fn(async () => {
      throw new Error('CORS');
    }) as unknown as typeof fetch;
    const err = await startGoogleSignIn(client, `${PAGES_DEV}/`, { navigate, fetchFn });
    expect(err).toBeNull();
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});

describe('Gate A: Reports Upgrade navigation', () => {
  const driver = {
    effectiveWorkspace: 'driver' as const,
    recruiterCapabilityStatus: null,
    recruiterHubAllowed: false,
    recruiterOperationsAllowed: false,
  };

  it('driver upgrade maps to settings (which links to pricing), never blank', () => {
    const d = resolveDashboardNavigation({ requestedPage: 'upgrade', ...driver });
    expect(d).toEqual({ page: 'settings', recruiterSubview: null, unresolved: false });
  });

  it('active recruiter upgrade maps to settings', () => {
    const d = resolveDashboardNavigation({
      requestedPage: 'upgrade',
      effectiveWorkspace: 'recruiter',
      recruiterCapabilityStatus: 'active',
      recruiterHubAllowed: true,
      recruiterOperationsAllowed: true,
    });
    expect(d.page).toBe('settings');
    expect(d.unresolved).toBe(false);
  });

  it('suspended recruiter upgrade still collapses to hub, no widening', () => {
    const d = resolveDashboardNavigation({
      requestedPage: 'upgrade',
      effectiveWorkspace: 'recruiter',
      recruiterCapabilityStatus: 'suspended',
      recruiterHubAllowed: true,
      recruiterOperationsAllowed: false,
    });
    expect(d).toEqual({
      page: 'recruiter-access',
      recruiterSubview: 'hub',
      unresolved: false,
    });
  });

  it('normal driver pages are unchanged', () => {
    expect(resolveDashboardNavigation({ requestedPage: 'reports', ...driver }).page).toBe(
      'reports',
    );
    expect(resolveDashboardNavigation({ requestedPage: 'settings', ...driver }).page).toBe(
      'settings',
    );
  });
});

describe('Gate A: Stripe origin allowlists include pages.dev', () => {
  it('recruiter and agency checkout allow pages.dev, reject arbitrary', () => {
    expect(RECRUITER_ALLOWED_ORIGINS).toContain(PAGES_DEV);
    expect(AGENCY_ALLOWED_ORIGINS).toContain(PAGES_DEV);
    expect(isAllowedRecruiterOrigin(PAGES_DEV)).toBe(true);
    expect(isAllowedAgencyOrigin(PAGES_DEV)).toBe(true);
    expect(isAllowedRecruiterOrigin('https://evil.example.com')).toBe(false);
    expect(isAllowedAgencyOrigin('https://haultrackerpro.pages.dev.evil.com')).toBe(false);
  });

  it('driver checkout and all three portals list pages.dev in source', () => {
    const files = [
      'supabase/functions/create-checkout/index.ts',
      'supabase/functions/customer-portal/index.ts',
      'supabase/functions/recruiter-billing-portal/index.ts',
      'supabase/functions/agency-customer-portal/index.ts',
    ];
    for (const f of files) {
      const src = readFileSync(resolve(process.cwd(), f), 'utf8');
      expect(src, f).toContain(`"${PAGES_DEV}"`);
    }
  });

  it('Auth page no longer uses the Lovable OAuth broker', () => {
    const src = readFileSync(resolve(process.cwd(), 'src/pages/Auth.tsx'), 'utf8');
    expect(src).not.toContain('integrations/lovable');
    expect(src).not.toContain('cloud-auth');
    expect(src).toContain('startGoogleSignIn(supabase');
  });
});
