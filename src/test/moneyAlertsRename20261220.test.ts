import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
// Collapse all whitespace (including newlines) so wording split across
// lines in JSX, e.g. "Smart\nAlerts" in an email template, is still caught.
const normalized = (path: string) => read(path).replace(/\s+/g, ' ');
const LINE = 'Automatic money warnings from your numbers. No AI.';

const emailTemplateDir =
  'supabase/functions/_shared/transactional-email-templates';
const emailTemplates = [
  `${emailTemplateDir}/lifecycle-day0.tsx`,
  `${emailTemplateDir}/welcome.tsx`,
  `${emailTemplateDir}/lifecycle-day7.tsx`,
];

const surfaces = [
  'src/components/SmartAlertsCard.tsx',
  'src/components/AlertsView.tsx',
  'src/pages/Index.tsx',
  'src/components/SettingsView.tsx',
  'src/lib/featureList.ts',
  'src/pages/HowToUseHaulTrackerPro.tsx',
  'src/pages/Pricing.tsx',
  'src/pages/FAQ.tsx',
  'src/components/assistant/guidedTopics.ts',
  ...emailTemplates,
];

describe('Money Alerts rename Dec 20 2026', () => {
  it('uses Money Alerts with the exact No AI line on every planned surface', () => {
    for (const file of surfaces) {
      expect(normalized(file), file).toMatch(/Money [Aa]lerts/);
    }
    for (const file of surfaces.filter((f) => f !== 'src/pages/Index.tsx')) {
      expect(normalized(file), file).toContain(LINE);
    }
  });

  it('has no user-facing Smart Alerts wording left (internal names/comments only)', () => {
    for (const file of surfaces) {
      const lines = read(file)
        .split('\n')
        .filter((line) => !line.trim().startsWith('//') && !line.includes('{/*'));
      // Normalized join catches "Smart" and "Alerts" split across lines.
      expect(lines.join(' ').replace(/\s+/g, ' '), file).not.toMatch(
        /Smart\s+[Aa]lerts/,
      );
    }
  });

  it('scans every transactional email template, multiline included', () => {
    const templates = readdirSync(resolve(process.cwd(), emailTemplateDir))
      .filter((name) => name.endsWith('.tsx'))
      .map((name) => `${emailTemplateDir}/${name}`);
    expect(templates.length).toBeGreaterThan(0);
    for (const file of templates) {
      expect(normalized(file), file).not.toMatch(/Smart\s+[Aa]lerts/);
    }
    for (const file of emailTemplates) {
      expect(normalized(file), file).toMatch(/Money Alerts/);
      expect(normalized(file), file).toContain(LINE);
    }
  });

  it('renames basic and advanced tiers without changing tier wording', () => {
    const pricing = read('src/pages/Pricing.tsx');
    expect(pricing).toContain("'Basic Money Alerts'");
    expect(pricing).toContain("'Advanced Money Alerts with dollar impact (profit drops, RPM dips).");
    expect(pricing).toContain("{ feature: 'Money Alerts', free: 'Basic', pro: 'All (advanced included)' }");
    const faq = read('src/pages/FAQ.tsx');
    expect(faq).toContain('basic Money Alerts');
    expect(faq).toContain('advanced Money Alerts');
  });
});
