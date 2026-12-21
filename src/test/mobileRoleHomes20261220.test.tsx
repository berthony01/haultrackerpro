import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');

describe('mobile role homes value-first (phase 3)', () => {
  it('recruiter opportunity is clear and truthful on phone', () => {
    const s = src('components/opportunities/recruiter/RecruiterAccessPage.tsx');
    expect(s).toContain('data-testid="recruiter-opportunity-line"');
    expect(s).toContain('First active opportunity free');
    expect(s).toContain('No trucks or DOT/MC needed');
    // Step 5 Dec 21 2026: pipeline stages behind one tap, both screens
    expect(s).toContain('recruiter-home-details');
    expect(s).not.toContain('hidden lg:block"><PipelineSummary');
  });
  it('dispatch view-only permission truth stays visible on phone', () => {
    const s = src('pages/DispatchDashboard.tsx');
    expect(s).toContain("viewOnly ? '' : 'hidden lg:block'");
    expect(s).toContain('cannot assign loads, change status, or see agreed pay');
  });
  it('safety pay truth visible on phone; no CDL image or number fields added', () => {
    const s = src('pages/SafetyDashboard.tsx');
    expect(s).toContain('Pay and settlements are not shown here and cannot be edited from safety access.');
    expect(s.toLowerCase()).not.toContain('cdl_number');
    expect(s.toLowerCase()).not.toContain('cdl_image');
  });
  it('assistant steps and limits behind a tap on phone and desktop, verdict stays (Dec 21 2026 Step 4)', () => {
    const s = src('pages/AssistantDashboard.tsx');
    expect(s).toContain('How helping works');
    expect(s).not.toContain('hidden gap-2 text-sm sm:grid-cols-3 lg:grid');
    expect(s).toContain('Who needs your help today?');
  });
  it('agency funnel below work on phone and desktop, work queue first (Dec 21 2026 Step 4)', () => {
    const s = src('pages/AgencyDashboard.tsx');
    expect(s).not.toContain('premium-card hidden space-y-3 p-5 lg:block');
    expect(s.indexOf('<WorkQueueSection')).toBeLessThan(s.indexOf('data-testid="agency-funnel"'));
    expect(s).toContain('<WorkQueueSection');
  });
  it('admin notes desktop-only, platform health stays', () => {
    const s = src('pages/Admin.tsx');
    expect(s).toContain('Platform health');
    expect(s).toContain('hidden lg:block"><AdminScopeNote');
  });
  it('guide covers every workspace home', () => {
    expect(src('pages/HowToUseHaulTrackerPro.tsx')).toContain('Every workspace home on your phone');
  });
});
