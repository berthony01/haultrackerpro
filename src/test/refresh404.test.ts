/**
 * Refresh / deep-link 404 fix (Dec 18, 2026).
 * Bert refreshed recruiter settings on pages.dev
 * (/dashboard?page=recruiter-access) and got Page Not Found. Root cause:
 * generated _redirects rewrote app prefixes to /app.html; Cloudflare
 * Pages canonicalized that to a 308 redirect to /app, dropping the path.
 * App prefixes must have no rewrite; static shell copies + SPA fallback
 * preserve the URL. /app rescue route covers already-bounced tabs.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  SEO_APP_FALLBACK_PREFIXES,
  redirectsFileFor,
} from '../../vite/seoPrerenderPlugin';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('refresh deep-link serving', () => {
  it('_redirects never rewrites app prefixes to /app.html', () => {
    const redirects = redirectsFileFor();
    expect(redirects).not.toContain('/app.html');
    const lines = redirects.split('\n');
    for (const prefix of SEO_APP_FALLBACK_PREFIXES) {
      expect(lines.some((l) => l.startsWith(`${prefix} `) && !l.endsWith('301'))).toBe(false);
      expect(lines.some((l) => l.startsWith(`${prefix}/* `))).toBe(false);
    }
  });

  it('every dashboard/workspace route prefix has a static shell copy', () => {
    for (const prefix of [
      '/dashboard', '/dispatch', '/safety', '/admin', '/assistant',
      '/agency', '/conversations', '/conversation', '/recruiter',
      '/recruiter/manage', '/recruiter/applications', '/find-work',
      '/start', '/parking', '/updates', '/professional-profile',
      '/driver', '/telegram', '/auth', '/jobs',
    ]) {
      expect(SEO_APP_FALLBACK_PREFIXES).toContain(prefix);
    }
    const plugin = read('vite/seoPrerenderPlugin.ts');
    expect(plugin).toContain('path.join(dir, "index.html")');
    expect(plugin).toContain('`${rel}.html`');
  });

  it('index.html refresh guard covers the same app prefixes', () => {
    const html = read('index.html');
    for (const prefix of SEO_APP_FALLBACK_PREFIXES) {
      if (prefix === '/resources/truck-parking-tracker') continue;
      expect(html).toContain(`'${prefix}'`);
    }
  });

  it('/app rescue route returns bounced tabs to the dashboard', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('path="/app"');
    expect(app).toContain('`/dashboard${location.search}`');
  });
});
