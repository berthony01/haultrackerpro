import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

/**
 * Regression guard for the Dec 20, 2026 blank-page outage: the feedback
 * release bundled two copies of react/react-dom, so hooks crashed with a
 * null dispatcher on every route. resolve.dedupe in vite.config.ts forces
 * a single shared React instance; removing it can silently re-break boot.
 */
describe('vite react dedupe (blank page regression)', () => {
  it('dedupes react, react-dom, router and scheduler', () => {
    const config = fs.readFileSync(
      path.resolve(__dirname, '../../vite.config.ts'),
      'utf8',
    );
    const dedupe = config.match(/dedupe:\s*\[([^\]]+)\]/);
    expect(dedupe, 'vite.config.ts must set resolve.dedupe').not.toBeNull();
    for (const pkg of ['react', 'react-dom', 'react-router', 'react-router-dom', 'scheduler']) {
      expect(dedupe![1]).toContain(`"${pkg}"`);
    }
  });
});
