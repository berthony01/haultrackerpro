import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

const read = (rel: string) => fs.readFileSync(path.join(process.cwd(), rel), 'utf8');

const REDIRECTS: Record<string, string> = {
  '/trucking-profit-calculator': '/trucking-load-profit-calculator',
  '/tools/load-profit-calculator': '/trucking-load-profit-calculator',
  '/tools/fuel-cost-per-mile': '/trucker-fuel-cost-calculator',
  '/ai-contract-review-for-truckers': '/trucking-contract-review',
  '/owner-operator-expenses-list': '/trucking-expenses-list',
  '/truck-driver-operating-expenses': '/owner-operator-operating-costs',
  '/trucker-cost-per-mile-breakdown': '/trucking-cost-per-mile',
  '/trucking-mileage-expense-guide': '/trucking-cost-per-mile',
};

describe('Fix Batch 3 SEO consolidation', () => {
  it('redirects every duplicate page to its canonical page, no dead route', () => {
    const app = read('src/App.tsx');
    for (const [oldPath, canonical] of Object.entries(REDIRECTS)) {
      expect(app).toContain(
        `<Route path="${oldPath}" element={<Navigate to="${canonical}" replace />} />`,
      );
    }
  });

  it('keeps redirected pages out of sitemap, manifest and llms; contact and status are in', () => {
    const sitemap = read('public/sitemap.xml');
    const manifest = read('vite/seoPublicRoutes.ts');
    const llms = read('public/llms.txt');
    for (const oldPath of Object.keys(REDIRECTS)) {
      expect(sitemap).not.toContain(`haultrackerpro.com${oldPath}<`);
      expect(manifest).not.toContain(`path: "${oldPath}"`);
      expect(llms).not.toContain(`(${oldPath})`);
    }
    expect(sitemap).not.toContain('truck-parking-tracker');
    for (const p of ['/contact', '/status']) {
      expect(sitemap).toContain(`haultrackerpro.com${p}/<`); // re-audit: slash canonical
      expect(manifest).toContain(`path: "${p}"`);
      expect(llms).toContain(`(${p}/)`);
    }
    expect(manifest).not.toContain('AI Trucking Contract Review');
  });

  it('canonical load calculator keeps both gross and rate entry', () => {
    expect(read('src/pages/TruckingLoadProfitCalculator.tsx')).toContain('allowVariantToggle');
    const shared = read('src/components/calculators/SharedCalculators.tsx');
    expect(shared).toContain('Total load pay');
    expect(shared).toContain('Rate per mile');
  });

  it('internal links point at canonical pages, not redirects', () => {
    for (const rel of [
      'src/components/RelatedGuidesSection.tsx',
      'src/components/marketing/MarketingFooter.tsx',
      'src/components/contracts/ContractSeoPage.tsx',
      'src/pages/Landing.tsx',
      'src/pages/HowToUseHaulTrackerPro.tsx',
      'src/pages/TruckingFinanceGuides.tsx',
      'src/pages/resources/LoadProfitCalculatorGuide.tsx',
    ]) {
      const src = read(rel);
      for (const oldPath of Object.keys(REDIRECTS)) {
        expect(src, rel).not.toContain(`'${oldPath}'`);
        expect(src, rel).not.toContain(`"${oldPath}"`);
      }
    }
  });
});

describe('Fix Batch 3 MCP surface', () => {
  it('every MCP tool filters explicitly to the verified own user id', () => {
    expect(read('src/lib/mcp/supabase.ts')).toContain('ownUserId');
    expect(read('src/lib/mcp/tools/list-loads.ts')).toContain('.eq("user_id", userId)');
    expect(read('src/lib/mcp/tools/list-expenses.ts')).toContain('.eq("user_id", userId)');
    const profit = read('src/lib/mcp/tools/profit-summary.ts');
    expect(profit.match(/\.eq\("user_id", userId\)/g)).toHaveLength(2);
    for (const rel of ['src/lib/mcp/tools/list-loads.ts', 'src/lib/mcp/tools/list-expenses.ts']) {
      expect(read(rel)).toContain('.max(50)');
      expect(read(rel)).toContain('ctx.isAuthenticated()');
    }
    expect(read('src/lib/mcp/index.ts')).toContain('never returns delegated');
  });

  it('MCP stays unmarketed on public pages', () => {
    for (const rel of ['src/pages/Pricing.tsx', 'src/pages/Features.tsx', 'public/llms.txt']) {
      expect(read(rel)).not.toMatch(/\bMCP\b/);
    }
  });
});

describe('Fix Batch 3 settings order and honest claims', () => {
  it('settings sections render in locked order with real anchors', () => {
    const s = read('src/components/SettingsView.tsx');
    const order = ['settings-profile', 'settings-pay', 'settings-taxes', 'settings-privacy', 'settings-connections', 'settings-notifications', 'settings-billing', 'settings-data'];
    const idx = order.map((id) => s.indexOf(`id="${id}"`));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    // Anchors are spread through the page, not stacked at the top.
    expect(idx[idx.length - 1] - idx[0]).toBeGreaterThan(5000);
  });

  it('status and contact make no uptime or response-time promise', () => {
    const status = read('src/pages/Status.tsx');
    expect(status).toContain('not an uptime');
    expect(status).toContain('No response-time promise');
    expect(status).toContain('path="/status"');
    const contact = read('src/pages/Contact.tsx');
    expect(contact).toContain('support@haultrackerpro.com');
    expect(contact).toContain('No response-time promise');
    expect(contact).toContain('/status');
  });

  it('quarantine doc is honest about CI triggers and required gate', () => {
    const q = read('docs/ci-quarantine.md');
    expect(q).toContain('cannot write .github/workflows');
    expect(q).toContain('bun run seo:audit');
    expect(q).toContain('phaseDA1');
    expect(q).toContain('still NOT a required gate');
    expect(read('docs/gate-d-migration-drift-plan.md')).toContain('283 files');
  });
});
