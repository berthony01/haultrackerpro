/**
 * Re-audit residual fixes (Dec 18, 2026): production canonical prerender
 * serving, duplicate 15-datasets feature entry, export deterministic
 * ordering, bot group membership enforcement, agency preset apply and
 * in-place client switcher, admin premium inner-row tokens.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  applySeoRoute,
  canonicalUrlFor,
  findSeoRoute,
  redirectsFileFor,
} from '../../vite/seoPrerenderPlugin';
import { SEO_PUBLIC_ROUTES } from '../../vite/seoPublicRoutes';
import { EXPORT_TABLES, exportRowId, fetchAllRows } from '@/lib/fullDataExport';
import {
  classifyChatMember,
  membershipWarningText,
} from '../../supabase/functions/_shared/telegram-membership';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const INDEX_HTML = read('index.html');

describe('1 canonical trailing-slash prerender serving', () => {
  it('canonical and og:url are the slash route file for every public route', () => {
    for (const route of SEO_PUBLIC_ROUTES) {
      const html = applySeoRoute(INDEX_HTML, route);
      const canonical = canonicalUrlFor(route.path);
      expect(canonical.endsWith('/')).toBe(true);
      expect(html).toContain(`rel="canonical" href="${canonical}"`);
      expect(html).toContain(`property="og:url" content="${canonical}"`);
      expect(html).toContain('data-prerender="true"');
      expect(html).not.toContain('htp-spin');
    }
    expect(canonicalUrlFor('/features')).toBe('https://haultrackerpro.com/features/');
    expect(canonicalUrlFor('/')).toBe('https://haultrackerpro.com/');
  });

  it('sitemap and llms.txt list only slash canonicals', () => {
    const locs = [...read('public/sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => m[1].trim());
    expect(locs).toHaveLength(51);
    expect(locs.every((u) => u.endsWith('/'))).toBe(true);
    const llmsLinks = [...read('public/llms.txt').matchAll(/\]\((\/[^)]*)\)/g)].map((m) => m[1]);
    expect(llmsLinks.every((u) => u.endsWith('/'))).toBe(true);
  });

  it('_redirects 301s non-slash public URLs and never shadows prerender', () => {
    const redirects = redirectsFileFor();
    for (const route of SEO_PUBLIC_ROUTES) {
      if (route.path === '/') continue;
      expect(redirects).toContain(`${route.path} ${route.path}/ 301`);
      expect(redirects).not.toContain(`${route.path} /index.html`);
      expect(redirects).not.toContain(`${route.path}/* /index.html`);
    }
    expect(redirects).toContain('/dashboard/* /index.html 200');
    expect(redirects).toContain('/telegram/* /index.html 200');
    expect(redirects.split('\n')).not.toContain('/* /index.html 200');
  });

  it('build writes route twins and _redirects; SEOHead matches canonical', () => {
    const plugin = read('vite/seoPrerenderPlugin.ts');
    expect(plugin).toContain('}.html`');
    expect(plugin).toContain('"_redirects"');
    expect(read('src/components/SEOHead.tsx')).toContain('canonicalPath');
  });
});

describe('2 duplicate features export entry removed', () => {
  it('one Full Data Export entry, no 15 datasets claim anywhere in featureList', () => {
    const features = read('src/lib/featureList.ts');
    expect(features).not.toContain('15 datasets');
    expect(features.match(/title: 'Full Data Export'/g)).toHaveLength(1);
    const titles = [...features.matchAll(/title: '([^']+)'/g)].map((m) => m[1]);
    expect(new Set(titles).size).toBe(titles.length);
  });
});

describe('3 export deterministic ordering', () => {
  it('every export table declares a unique order column', () => {
    for (const spec of EXPORT_TABLES) {
      expect(spec.orderColumn).toBe(spec.table === 'professional_profiles' ? 'user_id' : 'id');
    }
    const settings = read('src/components/SettingsView.tsx');
    expect(settings).toContain('.order(spec.orderColumn, { ascending: true })');
    expect(settings).toContain(".order('id', { ascending: true })");
  });

  it('duplicate page rows fail loudly instead of duplicating the export', async () => {
    const pages = [[{ id: 'a' }, { id: 'b' }], [{ id: 'b' }]];
    let call = 0;
    await expect(
      fetchAllRows(async () => ({ data: pages[call++], error: null }), 2, exportRowId('id')),
    ).rejects.toThrow('pages shifted');
    const ok = await fetchAllRows(
      async () => ({ data: [{ id: 'x' }], error: null }), 2, exportRowId('id'),
    );
    expect(ok).toEqual([{ id: 'x' }]);
  });
});

describe('4 bot group membership enforcement', () => {
  it('classifies getChatMember states', () => {
    expect(classifyChatMember({ status: 'member' })).toBe('in');
    expect(classifyChatMember({ status: 'administrator' })).toBe('in');
    expect(classifyChatMember({ status: 'creator' })).toBe('in');
    expect(classifyChatMember({ status: 'restricted', is_member: true })).toBe('in');
    expect(classifyChatMember({ status: 'restricted', is_member: false })).toBe('out');
    expect(classifyChatMember({ status: 'left' })).toBe('out');
    expect(classifyChatMember({ status: 'kicked' })).toBe('out');
    expect(classifyChatMember(null)).toBe('unknown');
    expect(classifyChatMember({})).toBe('unknown');
  });

  it('warns only when out or unverified, never names private money', () => {
    expect(membershipWarningText('in')).toBeNull();
    expect(membershipWarningText('out')).toContain('not in this Telegram group');
    expect(membershipWarningText('unknown')).toContain('Could not verify');
  });

  it('adapter checks mapped driver on bind and drop-load via getChatMember', () => {
    const bot = read('supabase/functions/telegram-poll/index.ts');
    expect(bot).toContain('"getChatMember"');
    expect(bot).toContain('driverMembershipWarning');
    expect(bot).toContain('terminal.membershipWarning');
    expect(bot).toContain('reaudit-residuals-2026-12-18');
    const ingest = read('supabase/functions/_shared/telegram-poll-ingest.ts');
    expect(ingest).toContain('membershipWarning');
  });
});

describe('5 agency presets apply and in-place switcher', () => {
  it('package editor applies Paperwork, Bookkeeper, Full Office presets', () => {
    const src = read('src/components/agency/ServicePackagesSection.tsx');
    expect(src).toContain('applyPreset');
    expect(src).toContain('presetPermissions(preset)');
    expect(src).toContain('Apply {ASSISTANT_PRESETS[k].label}');
    expect(src).toContain('driver still has to approve');
  });

  it('agency home switcher opens assigned client records in place', () => {
    const dash = read('src/pages/AgencyDashboard.tsx');
    expect(dash).toContain('<AgencyClientSwitcher agencyId={agency.id} />');
    const switcher = read('src/components/agency/AgencyClientSwitcher.tsx');
    expect(switcher).toContain('agency-client-switcher');
    expect(switcher).toContain('beginActingAs(selected.driver_user_id)');
    expect(switcher).toContain('c.member_user_id === user?.id');
  });
});

describe('6 admin inner rows use premium tokens', () => {
  it('no hard-coded white surfaces remain in AdminOverviewPremium', () => {
    const src = read('src/components/admin/AdminOverviewPremium.tsx');
    expect(src).not.toContain('bg-white');
    expect(src).not.toContain('ring-white');
    expect(src).not.toContain('text-white');
    expect(src).toContain('bg-muted/40');
    expect(src).toContain('premium-card');
  });
});
