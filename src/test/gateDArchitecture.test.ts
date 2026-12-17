import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
describe('Gate D architecture cleanup', () => {
  it('dead calculateEstimatedPay is gone with zero callers', () => {
    expect(readFileSync('src/lib/types.ts', 'utf8')).not.toContain('calculateEstimatedPay');
  });
  it('QueryClient has documented defaults', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    expect(app).toContain('staleTime: 60_000');
    expect(app).toContain('refetchOnWindowFocus: false');
  });
  it('every edge function has an explicit config entry', () => {
    const config = readFileSync('supabase/config.toml', 'utf8');
    const fns = readdirSync('supabase/functions', { withFileTypes: true })
      .filter((d) => d.isDirectory() && d.name !== '_shared').map((d) => d.name);
    for (const fn of fns) expect(config, fn).toContain(`[functions.${fn}]`);
  });
  it('drift plan and identical manifest exist', () => {
    expect(existsSync('docs/gate-d-migration-drift-plan.md')).toBe(true);
    const manifest = readFileSync('docs/gate-d-identical-candidate-manifest.txt', 'utf8');
    expect(manifest).toContain('Byte-identical');
    expect(manifest.trim().split('\n').length).toBeGreaterThan(31);
  });
});
