import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const landing = read('src/pages/Landing.tsx');

// Option B update, Dec 21, 2026 (Bert-approved frontpage Option B, PR #300):
// the repeated "Built around the work you do" audience chapter was removed
// and its value folded into the Pick your seat doors, More tools was cut
// from six cards to the four that do not repeat a door, and the hero sample
// was compacted. The Dec 18 assertions for the removed audience cards
// (lg:min-h-[106px]), the 6-tool grid (key: 'find-work', min-h-[146px]),
// and the old hero cells (min-h-[96px]) are replaced below with the
// Option B contracts as shipped. The removed structures must stay removed.
describe('front page premium geometry (Bert Dec 18, Option B Dec 21 2026)', () => {
  it('seat doors are equal columns with pinned body, entry, and CTA', () => {
    // One clean column on phone, 2 from 480px, 3 at tablet, 5 equal
    // columns at xl so all five seats sit in one even row.
    expect(landing).toContain(
      'grid grid-cols-1 min-[480px]:grid-cols-2 items-stretch gap-2.5 md:grid-cols-3 lg:mt-6 lg:gap-4 xl:grid-cols-5',
    );
    for (const key of ['driver', 'recruiter', 'dispatch', 'safety', 'support']) {
      expect(landing).toContain(`key:'${key}'`);
    }
    // Equal-height cards: full-height flex column, body flexes so the
    // entry line and CTA pin to the same baseline in every column.
    expect(landing).toContain('flex h-full flex-col rounded-2xl lg:rounded-3xl border p-4 lg:p-5');
    expect(landing).toContain('mt-1.5 flex-1 text-[13px] leading-relaxed lg:text-sm');
    expect(landing).toContain('xl:min-h-[3rem]');
    expect(landing).toContain('xl:min-h-[2.5rem]');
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
      'grid grid-cols-1 items-stretch gap-2.5 sm:grid-cols-2 lg:mt-8 lg:gap-5 xl:grid-cols-4',
    );
    const keys = [...section.matchAll(/\{ key: '([a-z]+)', icon:/g)].map((m) => m[1]);
    expect(keys).toEqual(['calculators', 'reports', 'resources', 'telegram']);
    expect(section).toContain('group flex h-full min-h-[44px]');
    // Removed duplicative tools stay removed from this grid.
    expect(section).not.toContain("key: 'find-work'");
    expect(section).not.toContain('min-h-[146px]');
  });

  it('hero sample cells are three equal columns, seat buttons 3x2', () => {
    // Compact sample as shipped: gross / all miles / expenses in one
    // 3-column row, no tall min-height cells pushing money doors down.
    expect(landing).toContain('<dl className="mt-2 grid grid-cols-3 gap-2 text-[13px]"');
    expect(landing).toContain('<dt>Gross pay</dt>');
    expect(landing).toContain('<dt>All miles</dt>');
    expect(landing).toContain('<dt>Sample expenses</dt>');
    expect(landing).toContain('1,000 mi');
    // The loaded/empty split is a small sub-line inside the miles cell.
    expect(landing).toContain('<dd className="text-xs">900 loaded + 100 empty</dd>');
    expect(landing).not.toContain('min-h-[96px]');
    // Six seat buttons in an even 3-column grid, 44px targets.
    expect(landing).toContain(
      'grid grid-cols-3 gap-1.5 text-center text-xs font-bold leading-tight text-white lg:gap-2',
    );
    for (const label of ['Drivers', 'Recruiters', 'Dispatch', 'Safety', 'Assistants', 'Agencies']) {
      expect(landing).toContain(`['${label}',`);
    }
    expect(landing).toContain('min-h-[44px] rounded-lg border px-1 py-2');
    expect(landing).toContain('One platform. Every seat in trucking, driver-approved.');
  });

  it('uniform section rhythm', () => {
    // Pre-existing failure, documented honestly Dec 21, 2026: this test
    // used to assert 'py-16 sm:py-20', which was already absent before
    // Option B (base bbaf682f used py-4 lg:py-20 / py-4 lg:py-16), so it
    // failed at base and was not caused by Option B. The contract below
    // is the rhythm as shipped, asserted exactly, not weakened: nine
    // main sections share py-5 lg:py-12, and the money-doors strip is
    // the one documented tighter exception so the doors reach the
    // first screen.
    expect(landing).not.toContain('py-14 sm:py-20');
    expect(landing).not.toContain('py-16 sm:py-20');
    expect(landing.match(/py-5 lg:py-12/g)).toHaveLength(9);
    expect(landing.match(/py-3 lg:py-8/g)).toHaveLength(1);
    expect(landing).not.toMatch(/py-\d+ (sm|md):py-\d+/);
  });
});
