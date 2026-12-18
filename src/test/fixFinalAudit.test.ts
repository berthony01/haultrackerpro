/**
 * Final audit fixes (Dec 18, 2026): defects 1-8 regression tests.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { applySeoRoute, findSeoRoute, prerenderBodyFor } from '../../vite/seoPrerenderPlugin';
import { EXPORT_TABLES, EXPORT_SCOPE_NOTE, fetchAllRows, fetchAllByIds } from '@/lib/fullDataExport';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const INDEX_HTML = read('index.html');

describe('1 pricing parking free parity', () => {
  it('private parking spots free on every plan, never Pro-gated', () => {
    const pricing = read('src/pages/Pricing.tsx');
    expect(pricing).toContain('Private parking spots only you can see (free on every plan)');
    expect(pricing).toContain("free: '✓ Included free', pro: '✓ Included free'");
    const features = read('src/lib/featureList.ts');
    expect(features).toMatch(/Private Parking Spots'[^}]*Free on every plan[^}]*pro: false/);
  });
});

describe('2 canonical prerender body', () => {
  const routes = ['/starter-kit', '/trucking-load-profit-calculator', '/features',
    '/how-to-use-haultrackerpro', '/resources', '/recruiters',
    '/trucking-contract-review', '/about', '/assistants-agencies'];
  it.each(routes)('%s initial HTML has visible body, not loading shell', (path) => {
    const route = findSeoRoute(path)!;
    const html = applySeoRoute(INDEX_HTML, route);
    expect(html).toContain('data-prerender="true"');
    expect(html).not.toContain('htp-spin');
    expect(html).toContain(route.description.replace(/&/g, '&amp;'));
    expect(prerenderBodyFor(route)).toContain('<li style=');
  });
  it('re-applying a route to home output swaps the body', () => {
    const home = applySeoRoute(INDEX_HTML, findSeoRoute('/')!);
    const features = applySeoRoute(home, findSeoRoute('/features')!);
    expect(features).toContain('Private parking spots only you can see, free on every plan.');
    expect(features.match(/<main data-prerender/g)).toHaveLength(1);
  });
});

describe('3 recruiter Review not disabled by canPost', () => {
  it('primary Review has no !canPost disable', () => {
    const src = read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx');
    expect(src).not.toMatch(/onApplications\} disabled=\{!canPost\}/);
    expect(src).toContain("data-testid=\"recruiter-primary-action\"");
    expect(src).not.toMatch(/cta="View Requests"[\s\S]{0,120}disabled=\{!canPost\}/);
  });
});

describe('4 export pagination and scope', () => {
  it('fetchAllRows reads past one page and fails loudly', async () => {
    const pages = [Array.from({ length: 3 }, (_, i) => i), [3, 4]];
    let call = 0;
    const rows = await fetchAllRows(async () => ({ data: pages[call++], error: null }), 3);
    expect(rows).toEqual([0, 1, 2, 3, 4]);
    await expect(fetchAllRows(async () => ({ data: null, error: { message: 'boom' } })))
      .rejects.toThrow('boom');
  });
  it('fetchAllByIds chunks settlement items', async () => {
    const rows = await fetchAllByIds(['a', 'b', 'c'], async (chunk) => ({ data: chunk, error: null }), 2);
    expect(rows).toEqual(['a', 'b', 'c']);
  });
  it('table scope includes settlements, documents, parking, opportunities', () => {
    const keys = EXPORT_TABLES.map((t) => t.key);
    for (const k of ['driver_settlements', 'document_records_ratecons',
      'private_parking_spots', 'saved_opportunities', 'opportunity_applications']) {
      expect(keys).toContain(k);
    }
    expect(EXPORT_SCOPE_NOTE).toContain('silently truncated');
    const settings = read('src/components/SettingsView.tsx');
    expect(settings).toContain('fetchAllRows');
    expect(settings).toContain('driver_settlement_items');
    expect(settings).not.toContain('15 datasets');
  });
});

describe('5 Find Work truth cards first', () => {
  it('opportunities mount before conversation', () => {
    const src = read('src/pages/FindWork.tsx');
    expect(src.indexOf('find-work-truth-cards-first')).toBeLessThan(src.indexOf('<DriverWorkConversation'));
    expect(src).toContain('real openings first');
  });
});

describe('6 bot help, undo, membership privacy', () => {
  it('help covers dispatcher, safety, assistant, undo, privacy mode', () => {
    const bot = read('supabase/functions/telegram-poll/index.ts');
    for (const s of ['Dispatcher:', 'Safety:', 'Assistant: no bot access by default',
      'Undo: a confirmed /load can be undone for 10 minutes',
      'Quick Post can be cancelled before you publish',
      'privacy mode', 'Check the driver and safety staff are actually in the group']) {
      expect(bot).toContain(s);
    }
    const ingest = read('supabase/functions/_shared/telegram-poll-ingest.ts');
    expect(ingest).toContain('Privacy warning: this bot only sees commands');
  });
});

describe('7 admin finance honest, agency funnel, referral warning', () => {
  it('finance masking stated, no fake finance scope', () => {
    const panels = read('src/components/LockedBatchCPanels.tsx');
    expect(panels).toContain('no separate finance scope yet');
    expect(panels).toContain('masked');
  });
  it('agency funnel, switcher and presets on agency home', () => {
    const agency = read('src/pages/AgencyDashboard.tsx');
    expect(agency).toContain('data-testid="agency-funnel"');
    expect(agency).toContain('AgencyClientSwitcher'); // re-audit: in-place switcher
    expect(agency).toContain('Paperwork, Bookkeeper and Full Office');
  });
  it('referral timeline note carries payment warning', () => {
    const panel = read('src/components/opportunities/DriverReferralsPanel.tsx');
    expect(panel).toContain('not a payment promise');
  });
});

describe('8 premium design unification', () => {
  it('admin overview uses premium-card tokens, no hard-coded dark panels', () => {
    const admin = read('src/components/admin/AdminOverviewPremium.tsx');
    expect(admin).not.toMatch(/bg-\[#0D111A\]|text-white|border-white/);
    expect(admin).toContain('premium-card');
    const dispatch = read('src/pages/DispatchDashboard.tsx');
    expect(dispatch).toContain('premium-card');
    expect(dispatch).not.toMatch(/bg-\[#/);
  });
});
