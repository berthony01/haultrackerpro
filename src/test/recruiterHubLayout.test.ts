import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const s = readFileSync(resolve(process.cwd(),'src/components/opportunities/recruiter/RecruiterAccessPage.tsx'),'utf8');
describe('recruiter hub equal layout', () => {
  it('recent job rows first, tools left matches billing+next steps right (Step 5 Dec 21 2026)', () => {
    const layout = s.slice(s.indexOf('recruiter-hub-layout'), s.indexOf('Full billing panel'));
    expect(layout.indexOf('<RecentPosts')).toBeLessThan(layout.indexOf('<ToolsGrid'));
    expect(layout.indexOf('<ToolsGrid')).toBeLessThan(layout.indexOf('<BillingSummary'));
    expect(layout.indexOf('<BillingSummary')).toBeLessThan(layout.indexOf('<NextSteps'));
    expect(layout).toContain('items-stretch');
    expect(layout).toContain('lg:grid-cols-[1.5fr_1fr]');
  });
  it('cards stretch full height, tool rows equal', () => {
    expect(s).toContain('auto-rows-fr');
    expect(s).toContain('flex h-full flex-col p-5 border-border/60');
    expect(s).toContain('lg:grid-cols-2');
  });
});
