/**
 * Fix Batch 1 (Dec 18, 2026): parking removal, Guided Help / honest AI
 * claims, driver home money-first. Source contracts plus pure-function
 * checks. No live accounts, no network.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { computeScorecard } from '@/hooks/useDriverScorecard';
import { resolveBuildSha } from '../../vite/htpBuildShaPlugin';

const read = (p: string) => readFileSync(p, 'utf8');

describe('Fix Batch 1 parking removal', () => {
  it('driver home has no Parking quick action, rewards, or leaderboard', () => {
    const src = read('src/components/DashboardView.tsx');
    expect(src).not.toMatch(/ParkingCircle|Activity & Rewards|DriverLeaderboardCard|DriverIntelligenceCard/);
    expect(src).not.toMatch(/onNavigate\('parking'\)/);
  });

  it('driver home is money-first with one primary Add load action', () => {
    const src = read('src/components/DashboardView.tsx');
    const moneyIdx = src.indexOf('data-testid="money-first-home"');
    const periodIdx = src.indexOf('Selected period');
    expect(moneyIdx).toBeGreaterThan(-1);
    expect(moneyIdx).toBeLessThan(periodIdx);
    expect(src).toContain('Net this week');
    expect(src).toContain('Pending payment');
    expect(src).toContain('Paid short');
    expect(src).toContain('Add load');
    expect(src).toContain('h-14');
  });

  it('/parking lists only own saved spots, no reports or points', () => {
    const page = read('src/pages/Parking.tsx');
    const hook = read('src/hooks/useParkingLocations.ts');
    expect(hook).toContain(".eq('created_by', user!.id)");
    expect(page).toContain('My parking spots');
    expect(page).not.toMatch(/points|reports today|Driver Network|real time/i);
    expect(hook).not.toContain('parking_reports');
  });

  it('public surfaces carry no community parking or points claims', () => {
    for (const p of [
      'src/lib/featureList.ts', 'src/pages/Pricing.tsx',
      'src/pages/HowToUseHaulTrackerPro.tsx', 'src/pages/Landing.tsx',
      'src/lib/releaseNotes.ts', 'src/pages/resources/ResourcesHub.tsx',
      'public/sitemap.xml', 'public/llms.txt',
    ]) {
      const src = read(p);
      expect(src, p).not.toMatch(/leaderboard|community parking|driver reports|earn points|points, streaks/i);
    }
    expect(read('public/sitemap.xml')).not.toContain('truck-parking-tracker');
  });

  it('admin has no Parking tab or driver leaderboard', () => {
    const admin = read('src/pages/Admin.tsx');
    const sidebar = read('src/components/admin/AdminSidebar.tsx');
    expect(admin).not.toContain('value="parking"');
    expect(sidebar).not.toContain("value: 'parking'");
    expect(admin).not.toMatch(/Weekly Leaderboard|Driver points &/);
  });

  it('load logging no longer awards points', () => {
    expect(read('src/pages/Index.tsx')).not.toContain('award_load_points');
  });
});

describe('Fix Batch 1 Guided Help and honest AI claims', () => {
  it('assistant is renamed Guided Help, optional AI accurately labeled', () => {
    const src = read('src/components/assistant/HaulTrackerAssistantLauncher.tsx');
    expect(src).toContain("ASSISTANT_NAME = 'Guided Help'");
    expect(src).toContain("AI_LABEL = 'Optional AI · Not available yet'");
    expect(src).not.toMatch(/HaulTracker Assistant|AI answers/);
    expect(read('src/components/BottomNav.tsx')).toContain("label: 'Guided Help'");
    expect(read('src/components/premium/AppSidebar.tsx')).toContain("label: 'Guided Help'");
  });

  it('public, FAQ, features, how-to, and contract pages make no AI promise', () => {
    for (const p of [
      'src/pages/FAQ.tsx', 'src/pages/Features.tsx',
      'src/pages/HowToUseHaulTrackerPro.tsx', 'src/lib/featureList.ts',
      'src/pages/AiContractReviewForTruckers.tsx',
      'src/pages/TruckingContractReview.tsx',
      'src/components/contracts/ContractSeoPage.tsx',
      'src/pages/recruiter/RecruiterGuide.tsx',
      'src/pages/recruiter/RecruiterFAQ.tsx',
      'src/components/landing/RecruiterLanding.tsx',
    ]) {
      const src = read(p);
      expect(src, p).not.toMatch(/AI-assisted|AI contract|AI Voice|AI Receipt|AI parses|AI creates|AI answers|AI review/);
    }
  });
});

describe('Fix Batch 1 scorecard and build stamp', () => {
  it('scorecard has 4 money metrics, no streak, max 100', () => {
    const result = computeScorecard([], [], 0);
    expect(result.metrics).toHaveLength(4);
    expect(result.metrics.map((m) => m.label)).not.toContain('Logging Streak');
    expect(result.metrics.reduce((s, m) => s + m.maxScore, 0)).toBe(100);
  });

  it('build sha falls back to the batch stamp when env and git are absent', () => {
    const stamp = 'a'.repeat(40);
    expect(resolveBuildSha({}, () => null, () => stamp)).toBe(stamp);
    expect(resolveBuildSha({}, () => null, () => null)).toBe('unknown');
  });
});
