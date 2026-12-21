import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const landing = read('src/pages/Landing.tsx');
const heroCalc = read('src/components/home/HeroLoadCalculator.tsx');

// Option B update, Dec 21, 2026 (Bert-approved frontpage Option B, PR #300):
// the repeated "Built around the work you do" audience chapter was removed
// and its value folded into the Pick your seat doors, More tools was cut
// from six cards to the four that do not repeat a door, and the hero sample
// was compacted. The Dec 18 assertions for the removed audience cards
// (lg:min-h-[106px]), the 6-tool grid (key: 'find-work', min-h-[146px]),
// and the old hero cells (min-h-[96px]) are replaced below with the
// Option B contracts as shipped. The removed structures must stay removed.
//
// Seat/footer polish update, Dec 21, 2026 (Bert screenshot): equal-height
// seat rows (auto-rows-fr), reserved secondary row, fixed-height buttons.
//
// Company redesign update, Dec 21, 2026 (Bert, audited plan): the static
// hero sample mockup was replaced by a live dark Load Profit Calculator
// (HeroLoadCalculator), sections became framed panels with one uniform
// rhythm, and seat/tool grids tightened inside those frames. The sample
// cells and 3x2 seat buttons are gone by design; the calculator 2x2
// field grid and result panel are asserted below instead.
describe('front page premium geometry (Bert Dec 18, Option B + company redesign Dec 21 2026)', () => {
  it('seat doors are equal columns with pinned body, entry, and CTA', () => {
    // One clean column on phone, 2 from 480px, 3 at tablet, 5 equal
    // columns at xl so all five seats sit in one even row.
    expect(landing).toContain(
      'grid grid-cols-1 min-[480px]:grid-cols-2 min-[480px]:auto-rows-fr items-stretch gap-3 md:grid-cols-3 lg:mt-6 lg:gap-4 xl:grid-cols-5',
    );
    for (const key of ['driver', 'recruiter', 'dispatch', 'safety', 'support']) {
      expect(landing).toContain(`key:'${key}'`);
    }
    // Equal-height cards: full-height flex column, body flexes so the
    // entry line and CTA pin to the same baseline in every column.
    expect(landing).toContain('flex h-full flex-col rounded-2xl lg:rounded-3xl border p-5');
    expect(landing).toContain('mt-1.5 flex-1 text-sm leading-relaxed');
    expect(landing).toContain('min-[480px]:min-h-[2.75rem]');
    expect(landing).toContain('min-[480px]:min-h-[4.35rem]');
    // The fifth door spans the leftover slot at 2- and 3-column widths
    // instead of leaving an orphan gap, and takes one column at xl.
    expect(landing).toContain('min-[480px]:col-span-2 md:col-span-2 xl:col-span-1');
    // Removed audience chapter stays removed.
    expect(landing).not.toContain('Built around the work you do');
    expect(landing).not.toContain('lg:min-h-[106px]');
    expect(landing).not.toContain('md:order-2');
  });

  it('tools grid is exactly 4 non-duplicative tools, no orphan slot', () => {
    const tools = landing.slice(landing.indexOf('data-testid="secondary-tools-section"'));
    const section = tools.slice(0, tools.indexOf('data-testid="home-blunt-door"'));
    // 1 column phone, 2x2 from sm, one even row of 4 at xl.
    expect(section).toContain(
      'grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 lg:mt-6 lg:gap-4 xl:grid-cols-4',
    );
    const keys = [...section.matchAll(/\{ key: '([a-z]+)', icon:/g)].map((m) => m[1]);
    expect(keys).toEqual(['calculators', 'reports', 'resources', 'telegram']);
    expect(section).toContain('flex h-full flex-col rounded-2xl border p-4 lg:p-5');
    // Removed duplicative tools stay removed from this grid.
    expect(section).not.toContain("key: 'find-work'");
    expect(section).not.toContain('min-h-[146px]');
  });

  it('hero calculator fields are a 2x2 grid with instant result panel', () => {
    // Live calculator as shipped Dec 21, 2026: four fields in two equal
    // columns at every width, 44px inputs, net/RPM result panel, and no
    // static sample cells or seat-button grid pushing money doors down.
    expect(landing).toContain('<HeroLoadCalculator />');
    expect(heroCalc).toContain('grid grid-cols-2 gap-2 lg:mt-3 lg:gap-3');
    expect(heroCalc).toContain('h-11 w-full rounded-lg border');
    expect(heroCalc).toContain('hero-calc-net');
    expect(heroCalc).toContain('hero-calc-net-rpm');
    expect(heroCalc).toContain('hero-calc-gross-rpm');
    expect(landing).not.toContain('Sample load: Atlanta to Miami');
    expect(landing).not.toContain('grid-cols-3 gap-1.5');
    expect(landing).not.toContain('min-h-[96px]');
    expect(heroCalc).toContain('Every seat in trucking, driver-approved.');
  });

  it('uniform section rhythm', () => {
    // Company redesign Dec 21, 2026: every framed section below the hero
    // shares one rhythm, py-4 lg:py-10, eight sections exactly (money
    // doors, seats, connects, trust, starter kit, tools, blunt, closing).
    // The old py-5 lg:py-12 / py-3 lg:py-8 split is gone by design.
    expect(landing).not.toContain('py-14 sm:py-20');
    expect(landing).not.toContain('py-16 sm:py-20');
    expect(landing.match(/py-4 lg:py-10/g)).toHaveLength(8);
    expect(landing).not.toContain('py-5 lg:py-12');
    expect(landing).not.toMatch(/py-\d+ (sm|md):py-\d+/);
  });
});
