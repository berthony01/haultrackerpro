import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');
const page = src('components/opportunities/recruiter/RecruiterAccessPage.tsx');
const bottom = src('components/BottomNav.tsx');

describe('Step 5 recruiter one navigation + shorter Home (Dec 21 2026)', () => {
  it('problem and get-line open Home, same both screens', () => {
    expect(page).toContain('Who is ready to hire, and what job needs attention?');
    expect(page).toContain('Pipeline numbers, your next hiring action, jobs, drivers, money, and team.');
    expect(page).not.toContain('text-muted-foreground lg:hidden" data-testid="recruiter-opportunity-line"');
  });
  it('one phone navigation: door row gone, bottom bar carries doors in More', () => {
    expect(page).not.toContain('recruiter-door-row');
    expect(page).not.toContain('5-door-row');
    expect(bottom).toContain("label: 'Jobs and tools'");
    expect(bottom).toContain('tab=jobs');
    expect(bottom).toContain("label: 'How recruiting works'");
    expect(bottom).toContain('tab=more');
    expect(bottom).toContain('tab=money');
    expect(bottom).toContain('tab=team');
  });
  it('new-request badge on Applicants, shell-level count (fix loop D1; behavior in recruiterBadgeShell20261221)', () => {
    expect(bottom).toContain('recruiter-new-request-badge');
    expect(bottom).toContain("item.id === 'recruiter-access:applications'");
    // Count no longer depends on Home mounting.
    expect(page).not.toContain('onNewRequestsChange');
    const index = src('pages/Index.tsx');
    expect(index).toContain('useRecruiterNewRequests({');
    expect(index).toContain('recruiterNewRequests={recruiterNewRequests}');
    const hook = src('hooks/opportunities/useRecruiterNewRequests.ts');
    expect(hook).toContain("['opportunity_applications', 'recruiter', recruiterId]");
    expect(hook).toContain("['recruiter_staff_applications', userId, recruiterId]");
    expect(hook).toContain('refetchInterval: 60_000');
    // Desktop Drivers tab badge kept
    expect(page).toContain("badge:snapshot.newReq");
  });
  it('no number twice on phone Home; response rate exactly once both screens (fix loop D2/D4)', () => {
    expect(page).not.toContain('waiting for your response`');
    expect(page).toContain('Drivers waiting for your response');
    expect(page).not.toContain('Response rate {snapshot.responseRate}% across');
    // Response Rate stat has no phone-hiding class and the nth-child
    // hiding that swallowed it is gone; it is one of four phone stats.
    expect(page).not.toContain('nth-child(n+5)');
    expect(page).toContain('<SnapshotStat label="Response Rate"');
    expect((page.match(/label="Response Rate"/g) ?? []).length).toBe(1);
    // Waiting count: badge is the phone keeper; stat is desktop-only.
    expect(page).toContain('<SnapshotStat className="hidden lg:block" label="New Driver Requests"');
    expect(page).toContain('<SnapshotStat className="hidden lg:block" label="Active Opportunities"');
  });
  it('Home order: pipeline < recent < stages/company/plan (fix loop D3)', () => {
    const iPipe = page.indexOf('recruiter-pipeline-first');
    const iRecent = page.indexOf('3-recent-posts');
    const iStages = page.indexOf('recruiter-home-details');
    const iCompany = page.indexOf('recruiter-company-details');
    const iPlan = page.indexOf('4-plan');
    const iTools = page.indexOf('<ToolsGrid');
    expect(iPipe).toBeGreaterThan(-1);
    expect(iPipe).toBeLessThan(iRecent);
    expect(iRecent).toBeLessThan(iStages);
    expect(iRecent).toBeLessThan(iCompany);
    expect(iRecent).toBeLessThan(iPlan);
    expect(iRecent).toBeLessThan(iTools);
  });
  it('chapters collapse, never delete: stages, checklist, company, plan', () => {
    expect(page).toContain('recruiter-home-details');
    expect(page).toContain('Pipeline stages and setup checklist');
    expect(page).toContain('recruiter-company-details');
    expect(page).toContain('recruiter-plan-details');
    expect(page).not.toContain('hidden lg:block"><PipelineSummary');
    expect(page).not.toContain('hidden p-5 border-border/60 lg:block" data-testid="recruiter-company-context"');
    expect(page).toContain('<PipelineSummary');
    expect(page).toContain('<OnboardingChecklistCard');
    expect(page).toContain('<BillingSummary');
    expect(page).toContain('<NextSteps');
  });
  it('tabs, deep links, billing truth and prices unchanged', () => {
    expect(page).toContain("{value:'home',label:'Home'},{value:'jobs',label:'Jobs'},{value:'drivers',label:'Drivers',badge:snapshot.newReq},{value:'money',label:'Money'},{value:'team',label:'Team'},{value:'more',label:'More'}");
    expect(page).toContain('Included, no Stripe subscription');
    const faq = src('pages/FAQ.tsx');
    expect(faq).toContain('Starter ($19/month)');
    expect(faq).toContain('Growth ($49/month)');
    expect(faq).toContain('Fleet ($149/month)');
  });
  it('44px targets on Home actions and summaries', () => {
    expect(page).toContain('className="mt-auto min-h-11 w-full"');
    expect(page).toContain('min-h-11 min-w-11');
    expect((page.match(/min-h-11 cursor-pointer/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
  it('guide, guided help, FAQ, feature list match shipped behavior', () => {
    const guide = src('pages/HowToUseHaulTrackerPro.tsx');
    expect(guide).toContain('who is ready to hire and what job needs attention');
    expect(guide).not.toContain('one door row to Jobs, Drivers, Money, and More');
    expect(src('components/assistant/guidedTopics.ts')).toContain('recruiter-home');
    expect(src('pages/FAQ.tsx')).toContain('one bottom bar does all the moving around');
    expect(src('lib/featureList.ts')).toContain('Recruiter Home: Pipeline First');
    expect(src('pages/recruiter/RecruiterGuide.tsx')).toContain('one bottom bar, Home, Dispatch, Postings, Applicants');
    // Fix loop D4: no stale computer-layout claim; badge truth everywhere.
    expect(guide).not.toContain('stay on the computer layout');
    expect(guide).toContain('even if you open Postings or Applicants first');
    expect(src('pages/recruiter/RecruiterGuide.tsx')).toContain('even when you open Postings, Applicants, or Reports first');
    expect(src('pages/FAQ.tsx')).toContain('even when you open a recruiter section directly');
    expect(src('components/assistant/guidedTopics.ts')).toContain('wherever you are in the recruiter workspace');
    expect(src('lib/featureList.ts')).toContain('stays correct on every recruiter screen');
  });
});
