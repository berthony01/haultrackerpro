/**
 * SEO Sitemap Audit
 *
 * Compares the maintained allowlist of public, indexable routes against
 * the URLs in public/sitemap.xml. Fails (exit 1) on any mismatch.
 *
 * Run with: npx tsx scripts/audit-sitemap.ts
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { SEO_PUBLIC_ROUTES } from "../vite/seoPublicRoutes";

const BASE_URL = 'https://haultrackerpro.com';

// Routes that MUST appear in the sitemap (public, indexable).
// Keep in sync with src/App.tsx public routes that do NOT set noindex.
const EXPECTED_PUBLIC_ROUTES: string[] = [
  '/',
  '/find-work',
  '/features',
  '/pricing',
  '/recruiters',
  '/faq',
  '/starter-kit',
  '/terms',
  '/privacy',
  '/truck-driver-tax-deductions',
  '/owner-operator-expense-tracker',
  '/trucker-bookkeeping-guide',
  '/truck-driver-expenses',
  '/truck-driver-per-diem',
  '/owner-operator-salary',
  '/trucking-cost-per-mile',
  '/trucking-expenses-list',
  '/trucking-finance-guides',
  '/fuel-cost-per-mile-trucking',
  '/trucking-maintenance-cost-per-mile',
  '/truck-driver-fuel-expenses',
  '/trucking-expense-categories',
  '/owner-operator-tax-write-offs',
  '/trucker-fuel-cost-calculator',
  '/owner-operator-operating-costs',
  '/trucking-cost-per-mile-calculator',
  '/trucking-load-profit-calculator',
  '/how-to-use-haultrackerpro',
  '/trucking-contract-review',
  '/owner-operator-contract-review',
  '/lease-purchase-contract-red-flags',
  '/trucking-escrow-agreement-review',
  '/1099-truck-driver-contract-protection',
  '/resources',
  '/resources/truck-driver-profit-tracking',
  '/resources/load-profit-calculator',
  '/resources/real-rpm-trucking',
  '/resources/1099-truck-driver-expenses',
  '/resources/trucking-contract-clarity',
  '/resources/driver-referral-tracking',
  '/resources/trucking-recruiter-tools',
  '/about',
  '/assistants-agencies',
  '/recruiter/features',
  '/recruiter/faq',
  '/recruiter/guide',
  '/recruiter/updates',
  '/haultrackerpro-vs-spreadsheets',
  '/haultrackerpro-vs-quickbooks',
  '/best-truck-driver-profit-tracker',
  '/contact',
  '/status',
];

// Routes that MUST NOT appear in the sitemap.
// Private, protected, post-submit, or otherwise noindexed.
const FORBIDDEN_ROUTES: string[] = [
  '/dashboard',
  '/auth',
  '/admin',
  '/reset-password',
  '/install',
  '/parking',
  '/updates',
  '/starter-kit/thanks',
  '/landing',
  '/trucking-profit-calculator',
  '/tools/load-profit-calculator',
  '/tools/fuel-cost-per-mile',
  '/ai-contract-review-for-truckers',
  '/owner-operator-expenses-list',
  '/truck-driver-operating-expenses',
  '/trucker-cost-per-mile-breakdown',
  '/trucking-mileage-expense-guide',
  '/resources/truck-parking-tracker',
];

function pathFromUrl(url: string): string {
  try {
    return new URL(url).pathname.replace(/\/$/, '') || '/';
  } catch {
    return url;
  }
}

function parseSitemap(xml: string): string[] {
  const matches = xml.match(/<loc>([^<]+)<\/loc>/g) ?? [];
  return matches.map((m) => pathFromUrl(m.replace(/<\/?loc>/g, '').trim()));
}

function main() {
  const sitemapPath = resolve(process.cwd(), 'public/sitemap.xml');
  const xml = readFileSync(sitemapPath, 'utf8');
  const sitemapPaths = new Set(parseSitemap(xml));
  // Re-audit fix: canonical sitemap URLs must be the trailing-slash route
  // files the host serves; non-slash URLs fetched the SPA shell live.
  const nonSlash = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
    .map((m) => m[1].trim()).filter((u) => !u.endsWith('/'));
  if (nonSlash.length) {
    console.error('Sitemap canonical audit FAILED, missing trailing slash:', nonSlash);
    process.exit(1);
  }

  const expected = new Set(EXPECTED_PUBLIC_ROUTES.map((p) => p.replace(/\/$/, '') || '/'));
  const forbidden = new Set(FORBIDDEN_ROUTES.map((p) => p.replace(/\/$/, '') || '/'));

  const missing: string[] = [];
  for (const route of expected) {
    if (!sitemapPaths.has(route)) missing.push(route);
  }

  const unexpected: string[] = [];
  for (const route of sitemapPaths) {
    if (forbidden.has(route)) unexpected.push(route);
  }

  const stale: string[] = [];
  for (const route of sitemapPaths) {
    if (!expected.has(route) && !forbidden.has(route)) stale.push(route);
  }

  
// Phase 1: manifest must match sitemap + allowlist exactly.
const manifestPaths = SEO_PUBLIC_ROUTES.map((r) => r.path);
const manifestSet = new Set(manifestPaths);
const manifestMissing = EXPECTED_PUBLIC_ROUTES.filter((r) => !manifestSet.has(r));
const manifestExtra = manifestPaths.filter((r) => !expected.has(r));
const dupTitles = SEO_PUBLIC_ROUTES.length - new Set(SEO_PUBLIC_ROUTES.map((r) => r.title)).size;
const dupDescriptions = SEO_PUBLIC_ROUTES.length - new Set(SEO_PUBLIC_ROUTES.map((r) => r.description)).size;
const blankMeta = SEO_PUBLIC_ROUTES.filter((r) => !r.title.trim() || !r.description.trim());
if (manifestMissing.length || manifestExtra.length || dupTitles || dupDescriptions || blankMeta.length) {
  console.error("SEO manifest audit FAILED.", { manifestMissing, manifestExtra, dupTitles, dupDescriptions, blankMeta: blankMeta.map((r) => r.path) });
  process.exit(1);
}
// Fix Batch 4: llms.txt must list exactly the same 52 routes.
const llms = readFileSync(resolve(process.cwd(), 'public/llms.txt'), 'utf8');
// llms.txt links are absolute canonical URLs (Dec 20 2026 SEO queue).
const llmsPaths = new Set([...llms.matchAll(/\]\((https:\/\/haultrackerpro\.com[^)]*)\)/g)].map((m) => pathFromUrl(m[1])));
const llmsMissing = EXPECTED_PUBLIC_ROUTES.filter((r) => !llmsPaths.has(r));
const llmsExtra = [...llmsPaths].filter((r) => !expected.has(r));
if (llmsMissing.length || llmsExtra.length) {
  console.error('llms.txt audit FAILED.', { llmsMissing, llmsExtra });
  process.exit(1);
}
console.log(`  llms.txt routes: ${llmsPaths.size} (agrees with sitemap and manifest)`);
console.log(`\nSEO sitemap audit — ${BASE_URL}`);
  console.log(`  Sitemap entries: ${sitemapPaths.size}`);
  console.log(`  Expected public routes: ${expected.size}`);

  if (missing.length) {
    console.error('\n❌ Missing from sitemap (should be added):');
    missing.forEach((r) => console.error(`  - ${BASE_URL}${r}`));
  }

  if (unexpected.length) {
    console.error('\n❌ Forbidden routes present in sitemap (must be removed):');
    unexpected.forEach((r) => console.error(`  - ${BASE_URL}${r}`));
  }

  if (stale.length) {
    console.warn('\n⚠️  Sitemap entries not in allowlist (review):');
    stale.forEach((r) => console.warn(`  - ${BASE_URL}${r}`));
  }

  if (missing.length || unexpected.length) {
    console.error('\nSitemap audit FAILED.\n');
    process.exit(1);
  }

  console.log('\n✅ Sitemap audit passed.\n');
}

main();
