import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import { chromium, type Browser } from 'playwright';
import { cn } from '@/lib/utils';

const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');

/** First cn("...") class string in a ui base file = the base content classes. */
function baseClasses(file: string): string {
  const m = src(file).match(/cn\(\s*"([^"]*inset-x-0[^"]*)"/);
  if (!m) throw new Error(`base classes not found in ${file}`);
  return m[1];
}
/** className="..." on the first DialogContent/AlertDialogContent in a caller file. */
function callerClasses(file: string, nth = 0): string {
  const all = [...src(file).matchAll(/<(?:DialogContent|AlertDialogContent)[^>]*?className="([^"]*)"/gs)];
  if (!all[nth]) throw new Error(`caller classes not found in ${file}[${nth}]`);
  return all[nth][1];
}

const dialogBase = baseClasses('components/ui/dialog.tsx');
const alertBase = baseClasses('components/ui/alert-dialog.tsx');

// [label, merged classes exactly as cn(base, caller) renders, desktop width px]
const cases: Array<[string, string, number]> = [
  ['base dialog', cn(dialogBase), 512],
  ['ResourceArticlesAdmin sm:max-w-3xl', cn(dialogBase, callerClasses('pages/admin/ResourceArticlesAdmin.tsx')), 768],
  ['AdminContractsPanel sm:max-w-3xl', cn(dialogBase, callerClasses('components/admin/contracts/AdminContractsPanel.tsx')), 768],
  ['FeedbackModal sm:max-w-sm', cn(dialogBase, callerClasses('components/FeedbackModal.tsx')), 384],
  ['OnboardingModal sm:max-w-sm p-0-safe', cn(dialogBase, callerClasses('components/OnboardingModal.tsx')), 384],
  ['SendFeedbackModal sm:max-w-sm', cn(dialogBase, callerClasses('components/SendFeedbackModal.tsx')), 384],
  ['InviteAssistantDialog sm:max-w-2xl', cn(dialogBase, callerClasses('components/assistants/InviteAssistantDialog.tsx')), 672],
  ['DriverCompanyConnections alert sm:max-w-lg', cn(alertBase, callerClasses('pages/DriverCompanyConnections.tsx')), 512],
  ['DispatchWorkspace alert sm:max-w-lg', cn(alertBase, callerClasses('components/telegram/DispatchWorkspace.tsx')), 512],
  ['ResourceArticlesAdmin generate sm:max-w-xl', cn(dialogBase, callerClasses('pages/admin/ResourceArticlesAdmin.tsx', 1)), 576],
];

describe('D1 rendered dialog geometry (headless Chromium, Tailwind CSS from real classes)', () => {
  let browser: Browser;
  let html: string;

  beforeAll(async () => {
    const divs = cases
      .map(([label, cls], i) => `<div data-case="${i}" data-label="${label}" class="${cls}"><div style="height:200px">x</div></div>`)
      .join('\n');
    const css = (
      await postcss([
        tailwindcss({
          content: [{ raw: divs, extension: 'html' }],
          corePlugins: { preflight: true },
        } as never) as never,
      ]).process('@tailwind base; @tailwind utilities;', { from: undefined })
    ).css;
    // Real load order: main stylesheet first, then the lazy
    // dispatch-workspace.css chunk (imported by DispatchWorkspace.tsx).
    // Without this, a custom class like .dispatch-dialog can silently
    // override the phone bottom-sheet corners in the real app while
    // this test still passes (D1-residual, Dec 21 2026 audit).
    const dispatchCss = src('styles/dispatch-workspace.css');
    html = `<!doctype html><html><head><style>${css}</style><style>${dispatchCss}</style></head><body>${divs}</body></html>`;
    try {
      browser = await chromium.launch();
    } catch {
      // Local Playwright browser build may differ from the package pin;
      // fall back to any installed Chromium in the Playwright cache.
      const cache = join(homedir(), '.cache', 'ms-playwright');
      const candidates = existsSync(cache)
        ? readdirSync(cache).flatMap((d) => [
            join(cache, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
            join(cache, d, 'chrome-linux64', 'chrome'),
            join(cache, d, 'chrome-linux', 'chrome'),
          ]).filter((c) => existsSync(c))
        : [];
      if (!candidates.length) throw new Error('No Chromium executable found for geometry test');
      browser = await chromium.launch({ executablePath: candidates[0] });
    }
  }, 60000);

  afterAll(async () => {
    await browser?.close();
  });

  async function measure(width: number, height: number) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.setContent(html);
    const rows = await page.evaluate(() =>
      [...document.querySelectorAll('[data-case]')].map((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {
          label: el.getAttribute('data-label'),
          x: r.x,
          width: r.width,
          bottomGap: window.innerHeight - r.bottom,
          radiusTL: parseFloat(cs.borderTopLeftRadius),
          radiusBL: parseFloat(cs.borderBottomLeftRadius),
          radiusBR: parseFloat(cs.borderBottomRightRadius),
          maxHeight: cs.maxHeight,
          overflowY: cs.overflowY,
          paddingBottom: parseFloat(cs.paddingBottom),
        };
      }),
    );
    await page.close();
    return rows;
  }

  it('phone 390 and 639: every caller is a true full-width bottom sheet', async () => {
    for (const w of [390, 639]) {
      const rows = await measure(w, 844);
      rows.forEach((r, i) => {
        expect(r.width, `${cases[i][0]} @${w} width`).toBe(w);
        expect(r.x, `${cases[i][0]} @${w} x`).toBe(0);
        expect(Math.abs(r.bottomGap), `${cases[i][0]} @${w} bottom gap`).toBeLessThan(1);
        expect(r.radiusBL, `${cases[i][0]} @${w} bottom-left radius`).toBe(0);
        expect(r.radiusBR, `${cases[i][0]} @${w} bottom-right radius`).toBe(0);
        expect(r.radiusTL, `${cases[i][0]} @${w} top radius`).toBeGreaterThan(0);
        expect(r.overflowY, `${cases[i][0]} @${w} internal scroll`).toBe('auto');
      });
    }
  }, 60000);

  it('desktop 1440: caller widths restored (768 / 384 / 672 / 576), base 512', async () => {
    const rows = await measure(1440, 900);
    rows.forEach((r, i) => {
      expect(Math.round(r.width), `${cases[i][0]} @1440 width`).toBe(cases[i][2]);
      expect(Math.round(r.x), `${cases[i][0]} @1440 centered`).toBe(Math.round((1440 - cases[i][2]) / 2));
    });
    // sm:rounded-2xl callers keep their desktop radius
    const feedback = rows[3];
    expect(feedback.radiusBL).toBe(16);
    // DispatchWorkspace keeps its 18px dispatch radius on desktop,
    // with dispatch-workspace.css loaded after the main stylesheet
    const dispatch = rows[8];
    expect(dispatch.radiusTL, 'DispatchWorkspace @1440 top radius').toBe(18);
    expect(dispatch.radiusBL, 'DispatchWorkspace @1440 bottom-left radius').toBe(18);
    expect(dispatch.radiusBR, 'DispatchWorkspace @1440 bottom-right radius').toBe(18);
  }, 60000);

  it('640 breakpoint: centered, capped at viewport minus 2rem', async () => {
    const rows = await measure(640, 900);
    rows.forEach((r, i) => {
      expect(Math.round(r.width), `${cases[i][0]} @640 width`).toBe(Math.min(cases[i][2], 640 - 32));
    });
    // at the breakpoint the dispatch radius returns (phone 390/639 above
    // already proves bottom radius 0 with dispatch CSS loaded)
    expect(rows[8].radiusBL, 'DispatchWorkspace @640 bottom-left radius').toBe(18);
    expect(rows[8].radiusBR, 'DispatchWorkspace @640 bottom-right radius').toBe(18);
  }, 60000);

  it('no DialogContent/AlertDialogContent caller keeps unprefixed sizing classes', () => {
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (p.endsWith('.tsx')) {
          const text = readFileSync(p, 'utf8');
          for (const m of text.matchAll(/<(?:DialogContent|AlertDialogContent)[^>]*?className="([^"]*)"/gs)) {
            for (const tok of m[1].split(/\s+/)) {
              if (/^(max-w-|max-h-|rounded($|-))/.test(tok)) offenders.push(`${p}: ${tok}`);
            }
          }
        }
      }
    };
    walk(`${process.cwd()}/src`);
    expect(offenders).toEqual([]);
    // Custom classes on dialog content (only .dispatch-dialog today) must
    // not set an unscoped border-radius in their lazy-chunk CSS: it loads
    // after the main stylesheet and would break the phone sheet corners.
    const dispatchCss = src('styles/dispatch-workspace.css').replace(
      /@media[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g,
      '',
    );
    for (const m of dispatchCss.matchAll(/\.dispatch-dialog\s*\{([^}]*)\}/g)) {
      expect(m[1], 'unscoped .dispatch-dialog rule').not.toContain('border-radius');
    }
  });
});

describe('D2/D3 desktop money-first, no repeated numbers', () => {
  it('This Week KPI row does not repeat gross/net from the money cards', () => {
    const dash = src('components/DashboardView.tsx');
    expect(dash).toContain("activePreset !== 'this_week'");
    expect(dash).toContain('data-testid="kpi-dedupe-note"');
    expect(dash).toContain('dashboard-net-rpm');
    expect(dash).toContain('Loads Completed');
    // hidden fixture testids stay for e2e parity reads
    expect(dash).toContain('dashboard-gross-revenue-v');
    expect(dash).toContain('dashboard-net-profit-v');
  });

  it('grant card and desktop notices render below the money block', () => {
    const dash = src('components/DashboardView.tsx');
    const money = dash.indexOf('data-testid="money-first-home"');
    const grant = dash.indexOf('data-testid="driver-grant-slot"');
    const notices = dash.indexOf('data-testid="desktop-notices-below-money"');
    expect(money).toBeGreaterThan(-1);
    expect(grant).toBeGreaterThan(money);
    expect(notices).toBeGreaterThan(money);
    const index = src('pages/Index.tsx');
    expect(index).toContain('desktopNotices=');
    // notices are supplied through the prop, not rendered above DashboardView
    const dashViewAt = index.indexOf('<DashboardView');
    for (const marker of ['<WhatsNewCard', '<ContractActionsCard role="driver"', '<MilestoneNudges']) {
      const first = index.indexOf(marker);
      expect(first, marker).toBeGreaterThan(dashViewAt);
    }
  });

  it('guide claims match the fixed behavior', () => {
    const g = src('pages/HowToUseHaulTrackerPro.tsx');
    expect(g).toContain('every form and confirmation slides up from the bottom as a full-width sheet');
    expect(g).toContain('Each money number shows once, on phone and computer');
    expect(g).toContain('notices (what is new, contract actions, milestones, reminders, company requests, and a free Driver Pro month claim) sit below the money cards');
  });
});
