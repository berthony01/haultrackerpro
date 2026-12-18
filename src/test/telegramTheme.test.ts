import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(path), 'utf8');

describe('Telegram Mini App premium theme', () => {
  it('uses the website app-shell dark and orange tokens', () => {
    const mini = read('src/styles/telegram-mini-app.css');
    expect(mini).toContain('--background: 220 51% 5%');
    expect(mini).toContain('--card: 220 46% 9%');
    expect(mini).toContain('--primary: 25 100% 33%');
    expect(mini).toContain('--primary-glow: 22 100% 58%');
    expect(mini).toContain('color-scheme: dark');
  });

  it('dispatch has no separate hardcoded palette', () => {
    const dispatch = read('src/styles/dispatch-workspace.css');
    expect(dispatch).not.toMatch(/#[0-9a-f]{6}/i);
    expect(dispatch).toContain('background: hsl(var(--primary))');
    expect(dispatch).toContain('background: hsl(var(--card))');
    expect(dispatch).toContain('box-shadow: var(--shadow-primary)');
  });

  it('sets Telegram chrome to the platform background', () => {
    const page = read('src/pages/TelegramMiniApp.tsx');
    expect(page).toContain("setHeaderColor?.('#070B14')");
    expect(page).toContain("setBackgroundColor?.('#070B14')");
    expect(page).toContain("setBottomBarColor?.('#0D1422')");
  });
});
// Back-office Dispatch shares DispatchWorkspace; token classes are asserted in contract/role suites.
