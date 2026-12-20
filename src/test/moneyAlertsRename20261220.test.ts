import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');
const LINE = 'Automatic money warnings from your numbers. No AI.';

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
];

describe('Money Alerts rename Dec 20 2026', () => {
  it('uses Money Alerts with the exact No AI line on every planned surface', () => {
    for (const file of surfaces) {
      const text = read(file);
      expect(text, file).toMatch(/Money [Aa]lerts/);
    }
    for (const file of surfaces.filter((f) => f !== 'src/pages/Index.tsx')) {
      expect(read(file), file).toContain(LINE);
    }
  });

  it('has no user-facing Smart Alerts wording left (internal names/comments only)', () => {
    for (const file of surfaces) {
      const lines = read(file)
        .split('\n')
        .filter((line) => !line.trim().startsWith('//') && !line.includes('{/*'));
      expect(lines.join('\n'), file).not.toMatch(/Smart [Aa]lerts/);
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
