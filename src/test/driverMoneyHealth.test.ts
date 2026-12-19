import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { computeScorecard } from '@/hooks/useDriverScorecard';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('driver money health, no gamification leftover', () => {
  it('top dashboard nudge is settlement protection, not driver score/rank', () => {
    const src = read('src/components/MilestoneNudges.tsx');
    expect(src).toContain('Check Agreed Pay Against Your Settlement');
    expect(src).toContain('Protect My Pay');
    expect(src).not.toMatch(/Unlock Your Driver Score|rank across|scorecard_teaser/);
  });

  it('money-health surfaces have no Bronze-Platinum tiers or ranking copy', () => {
    for (const p of [
      'src/components/DriverScorecard.tsx',
      'src/components/ProInsightCard.tsx',
      'src/components/premium/DriverScoreGauge.tsx',
      'src/hooks/useDriverScorecard.ts',
      'src/pages/FAQ.tsx',
      'src/pages/HowToUseHaulTrackerPro.tsx',
      'src/pages/Pricing.tsx',
    ]) {
      expect(read(p), p).not.toMatch(/Bronze|Silver|Gold|Platinum|tier ranking|estimated Driver Score|Unlock Your Driver Score/);
    }
    expect(read('src/components/DriverScorecard.tsx')).toContain('Money Health');
    expect(read('src/components/premium/DriverScoreGauge.tsx')).toContain('Money Health Index');
  });

  it('calculation is four money metrics only, max 100, no tier field', () => {
    const result = computeScorecard([], []);
    expect(result.metrics.map((m) => m.label)).toEqual([
      'RPM Performance',
      'Deadhead Efficiency',
      'Expense Control',
      'Profit Trend',
    ]);
    expect(result.totalScore).toBeLessThanOrEqual(100);
    expect(result).not.toHaveProperty('tier');
  });
});
