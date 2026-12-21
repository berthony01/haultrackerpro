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
  it('new-request badge on Applicants in bottom bar, wired from Home count', () => {
    expect(bottom).toContain('recruiter-new-request-badge');
    expect(bottom).toContain("item.id === 'recruiter-access:applications'");
    expect(page).toContain('onNewRequestsChange?.(snapshot.newReq)');
    expect(src('pages/Index.tsx')).toContain('recruiterNewRequests={recruiterNewRequests}');
    // Desktop Drivers tab badge kept
    expect(page).toContain("badge:snapshot.newReq");
  });
  it('no number shown twice on Home: waiting count and response rate once', () => {
    expect(page).not.toContain('waiting for your response`');
    expect(page).toContain('Drivers waiting for your response');
    expect(page).not.toContain('Response rate {snapshot.responseRate}% across');
    expect(page).toContain('label="Response Rate"');
  });
  it('Home order: pipeline, recent job rows, then collapsed detail', () => {
    const iPipe = page.indexOf('recruiter-pipeline-first');
    const iRecent = page.indexOf('4-recent-posts');
    const iTools = page.indexOf('<ToolsGrid');
    expect(iPipe).toBeGreaterThan(-1);
    expect(iPipe).toBeLessThan(iRecent);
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
  });
});
