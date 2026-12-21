import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const read = (p: string) => readFileSync(p, 'utf8');

describe('Gate E strict re-audit fixes', () => {
  it('auth email typo uses an inline suggestion, never a browser confirm popup', () => {
    const auth = read('src/pages/Auth.tsx');
    expect(auth).not.toContain('window.confirm');
    expect(auth).toContain('emailSuggestion');
    expect(auth).toContain('Did you mean');
  });

  it('homepage calculator labels gross and net per mile honestly', () => {
    // Company redesign Dec 21, 2026: static sample became the live hero
    // calculator; gross/net per mile on all miles stay labeled, sample
    // defaults stay labeled, estimate disclaimer stays.
    const calc = read('src/components/home/HeroLoadCalculator.tsx');
    expect(calc).toContain('Net per mile (all miles)');
    expect(calc).toContain('Gross per mile (all miles)');
    expect(calc).toContain('Sample numbers prefilled');
    expect(calc).toContain('Estimate only, not a promise of earnings');
  });

  it('agency and assistant panels show a spinner, not bare loading text', () => {
    const files = [
      'src/components/agency/AgencyAuditSection.tsx',
      'src/components/agency/ClientListSection.tsx',
      'src/components/agency/ClientRequestsSection.tsx',
      'src/components/agency/ServicePackagesSection.tsx',
      'src/components/agency/WorkQueueSection.tsx',
      'src/components/assistants/AssistantsPanel.tsx',
      'src/components/assistants/MyAgencyRequestsSection.tsx',
    ];
    for (const f of files) {
      const t = read(f);
      expect(t, f).toContain('Loader2');
      expect(t, f).not.toContain('<p className="text-sm text-muted-foreground">Loading');
    }
  });

  it('every icon-only Button carries an aria-label', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) { if (e.name !== 'test') walk(p); continue; }
        if (!e.name.endsWith('.tsx')) continue;
        const t = read(p);
        let i = 0;
        while (true) {
          const s = t.indexOf('<Button', i);
          if (s === -1) break;
          let j = s; let depth = 0; let quote: string | null = null;
          while (j < t.length) {
            const c = t[j];
            if (quote) { if (c === quote) quote = null; }
            else if (c === '"' || c === "'" || c === '`') quote = c;
            else if (c === '{') depth++;
            else if (c === '}') depth--;
            else if (c === '>' && depth === 0) break;
            j++;
          }
          const tag = t.slice(s, j + 1);
          if (tag.includes('size="icon"') && !tag.includes('aria-label')) {
            offenders.push(`${p}: ${tag.slice(0, 80)}`);
          }
          i = j + 1;
        }
      }
    };
    walk('src');
    expect(offenders).toEqual([]);
  });

  it('404 page offers home, find work, and sign in with no console noise', () => {
    const nf = read('src/pages/NotFound.tsx');
    expect(nf).not.toContain('console.error');
    expect(nf).toContain('href="/find-work"');
    expect(nf).toContain('href="/auth?mode=login"');
  });

  it('manifest uses the one brand spelling', () => {
    const manifest = JSON.parse(read('public/manifest.webmanifest'));
    expect(manifest.name).toBe('HaulTrackerPro');
    expect(manifest.short_name).toBe('HaulTrackerPro');
  });

  it('pwa plugin does not overwrite the branded manifest', () => {
    expect(read('vite.config.ts')).toContain('manifest: false');
  });

  it('pricing states no card required and cancel any time', () => {
    const pricing = read('src/pages/Pricing.tsx');
    expect(pricing).toContain('no card required');
    expect(pricing).toContain('cancel any time');
  });
});
