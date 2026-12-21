import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');

describe('signed-in foundations + driver role-first gaps (Dec 21)', () => {
  it('dialogs and alert dialogs are bottom sheets on phone, centered on desktop', () => {
    for (const f of ['components/ui/dialog.tsx', 'components/ui/alert-dialog.tsx']) {
      const s = src(f);
      expect(s).toContain('inset-x-0 bottom-0');
      expect(s).toContain('max-h-[92dvh]');
      expect(s).toContain('rounded-t-2xl');
      expect(s).toContain('slide-in-from-bottom-8');
      expect(s).toContain('env(safe-area-inset-bottom)');
      expect(s).toContain('sm:left-[50%]');
      expect(s).toContain('sm:translate-x-[-50%]');
    }
    expect(src('components/ui/dialog.tsx')).toContain('h-11 w-11');
    expect(src('components/ui/sheet.tsx')).toContain('slide-in-from-bottom');
  });

  it('foundations already shipped stay in place', () => {
    const css = src('index.css');
    expect(css).toContain('--sticky-tabs-top');
    expect(css).toContain('.app-bottom-clearance');
    expect(css).toContain('--shell-bottom-clearance');
    const help = src('components/assistant/HaulTrackerAssistantLauncher.tsx');
    expect(help).toContain('hidden h-14 w-14');
    expect(help).toContain('lg:flex');
  });

  it('driver first screen states problem and what the driver gets, phone and desktop', () => {
    const dash = src('components/DashboardView.tsx');
    expect(dash).toContain('data-testid="driver-home-promise"');
    expect(dash).toContain('Am I making money on this load, and where is my pay?');
    expect(dash).not.toContain('hidden lg:block text-sm text-muted-foreground">Week net first');
  });

  it('one next action, no repeated amount, same on phone and desktop', () => {
    const dash = src('components/DashboardView.tsx');
    expect(dash).toContain('Check short pay');
    expect(dash).toContain('Review pending pay');
    expect(dash).not.toContain('Check short pay ({formatCurrency(shortTotal)})');
    expect(dash).not.toContain('Review pending pay ({formatCurrency(pendingTotal)})');
    const primary = dash.match(/data-testid="driver-primary-action" className="([^"]+)"/g) ?? [];
    expect(primary.length).toBe(2);
    for (const c of primary) expect(c).not.toContain('lg:hidden');
    expect(dash).toContain("variant={(shortLoads.length > 0 || pendingLoads.length > 0) ? 'outline' : 'default'}");
  });

  it('guide covers bottom sheets and the driver promise', () => {
    const g = src('pages/HowToUseHaulTrackerPro.tsx');
    expect(g).toContain('Pop-ups open as bottom sheets on your phone');
    expect(g).toContain('Each money number shows once');
  });
});
