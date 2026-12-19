import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { GUIDE_TOPICS } from '@/components/assistant/guidedTopics';
import { isAssistantRoute, resolveAudience } from '@/components/assistant/HaulTrackerAssistantLauncher';
import { guidedAnswer, searchGuidedTopics } from '@/lib/guidedAssistant';
import { searchDocs } from '@/lib/docs/docsRegistry';
import { featureList } from '@/lib/featureList';
import { recruiterFeatureList } from '@/lib/recruiterFeatureList';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

const guideFiles = [
  'src/pages/HowToUseHaulTrackerPro.tsx',
  'src/pages/FAQ.tsx',
  'src/pages/recruiter/RecruiterGuide.tsx',
  'src/pages/recruiter/RecruiterFAQ.tsx',
  'src/pages/resources/RecruiterToolsGuide.tsx',
  'src/pages/resources/DriverReferralGuide.tsx',
  'src/lib/docs/docsArticles.ts',
  'src/lib/docs/docsRegistry.ts',
  'src/components/assistant/guidedTopics.ts',
  'src/lib/featureList.ts',
  'src/lib/recruiterFeatureList.ts',
];

describe('Dec 19 guide strict audit', () => {
  it('explains visible /status behavior and arrived transitions everywhere', () => {
    const combined = guideFiles.map(read).join('\n');
    expect(combined).toContain('Checked time');
    expect(combined).toContain('does not post a duplicate');
    expect(combined).toContain('Status updated. The pinned Active Load card is refreshed.');
    expect(combined).toContain('Status updated. A new Active Load card is posted and pinned.');
    // Same-load unpinned card edits in place and pins; a replacement
    // posts only with no editable pinned/current-load card or edit fail.
    expect(combined).toContain('not pinned yet, the bot edits that same card in place and pins it');
    expect(combined).toContain('not pinned yet, it edits that same card in place and pins it');
    expect(combined).toContain('only when there is no pinned or current-load card it can edit, or the edit fails');
    expect(combined).not.toContain('no pinned card or it cannot be edited');
    expect(combined).toContain('Status checked. No active load in this group right now.');
    expect(combined).not.toContain('may not send a new reply');
    expect(combined).toContain('Typing "arrived" is not a refresh');
    expect(combined).not.toMatch(/arrived.{0,40}bring back/i);
    expect(combined).not.toMatch(/bring back.{0,40}arrived/i);
  });

  it('covers Company Connections, report card, proof, reviews, creator, Quick Post, and screenshots', () => {
    const howTo = read('src/pages/HowToUseHaulTrackerPro.tsx');
    const recruiterGuide = read('src/pages/recruiter/RecruiterGuide.tsx');
    for (const phrase of [
      'Company Connections and Your Report Card',
      'Accept or decline',
      'Disconnect when you choose',
      'bonus criteria',
      'Creator referrals',
      'Paste Load Parser 5 times per week',
    ]) expect(howTo).toContain(phrase);
    for (const phrase of [
      'Company Connections, staff roles, and disconnects',
      'Tap Skip',
      'Send cancel before publish to cancel the draft',
      'bare screenshot starts a draft',
      'creator/referrer who shared the link confirms receipt',
      'dated PDF snapshot carries a live QR only when',
    ]) expect(recruiterGuide).toContain(phrase);
  });

  it('removes false trial, deletion, DOT/MC, parking, and team-seat claims', () => {
    const combined = [...guideFiles, 'src/pages/Pricing.tsx'].map(read).join('\n');
    expect(combined).not.toContain('Paid doors offer a preview');
    expect(combined).toContain('Driver Pro, Recruiter Starter, and Agency Starter');
    expect(combined).not.toContain('all associated data across 18 tables');
    expect(combined).not.toContain('No hoops, no retention');
    expect(combined).not.toContain('Provide your company name, DOT and/or MC number');
    expect(combined).toContain('DOT or MC number is required only');
    expect(read('src/pages/Pricing.tsx')).toContain("free: '✓ Included free', pro: '✓ Included free'");
    expect(read('src/pages/Pricing.tsx')).toContain('Team seats: 2 total including owner');
    expect(read('src/pages/Pricing.tsx')).toContain('Team seats: 5 total including owner');
    expect(read('src/pages/Pricing.tsx')).toContain('Team seats: 15 total including owner');
  });

  it('keeps plan limits and role boundaries explicit', () => {
    const combined = guideFiles.map(read).join('\n');
    for (const phrase of [
      '$19.99/month or $179.88/year',
      'Standard includes 1 active opportunity',
      'Starter includes 5 active, Growth 15, and Fleet 25',
      '2 members, 10 active driver clients, and 3 active packages',
      'confirm delivery, cancel a load, get alerts, and write fleet records',
      'View-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset',
      'no secret blacklist',
    ]) expect(combined).toContain(phrase);
  });

  it('searches docs and Guided Help across roles with synonyms and short terms', () => {
    expect(searchDocs('company connections report card').some((doc) => doc.id === 'company-connections-report-card')).toBe(true);
    expect(searchDocs('photo').some((doc) => doc.id === 'quick-post-screenshot-status')).toBe(true);
    expect(searchGuidedTopics('general', 'Company Connections').length).toBeGreaterThan(0);
    expect(searchGuidedTopics('agency', 'settlement').length).toBeGreaterThan(0);
    expect(searchGuidedTopics('general', 'QR').length).toBeGreaterThan(0);
    expect(searchGuidedTopics('general', 'AI').length).toBeGreaterThan(0);
    expect(guidedAnswer('quantum bananas', 'general').text).toContain('open Reports');
    expect(guidedAnswer('quantum bananas', 'general').text).not.toContain('answer from your numbers');
  });

  it('mounts Guided Help for dispatch and safety with staff audiences', () => {
    expect(isAssistantRoute('/dispatch')).toBe(true);
    expect(isAssistantRoute('/safety')).toBe(true);
    const base = {
      isActing: false,
      onAssistantRoute: false,
      managesDrivers: false,
      isAgency: false,
      role: 'recruiter',
      driverAllowed: false,
      error: null,
    };
    expect(resolveAudience({ ...base, pathname: '/dispatch' })).toBe('dispatcher');
    expect(resolveAudience({ ...base, pathname: '/safety' })).toBe('safety');
    expect(GUIDE_TOPICS.dispatcher.length).toBeGreaterThan(2);
    expect(GUIDE_TOPICS.safety.length).toBeGreaterThan(2);
    expect(GUIDE_TOPICS.view_only.length).toBeGreaterThan(2);
  });

  it('incorporates child-audit truth for reminders, CSV, agency, AI, and Quick Post', () => {
    const combined = [
      ...guideFiles,
      'src/pages/Docs.tsx',
      'src/pages/resources/ResourcesHub.tsx',
      'src/components/assistant/HaulTrackerAssistantLauncher.tsx',
      'src/pages/AiAssistant.tsx',
    ].map(read).join('\n');
    for (const phrase of [
      'Reminders cover a load waiting for Accept, pickup approaching, delivery overdue, and missing POD',
      'All Loads / Filtered / Monthly / Per-Week (22 columns)',
      'Profit Report (16 columns)',
      'Leave, transfer, or archive an agency',
      'Archive does not cancel billing, change owner, or unblock personal deletion',
      'Optional AI is off and not available yet, even on paid plans',
      'Contract Protection',
      'Pay must be exact, not a range',
      'Skip does not waive an essential',
      'Telegram privacy mode can hide ordinary group messages',
      'Roles are granted, never self-picked',
      'Agency Starter includes Recruiter Starter recruiting access',
      'waiting-period started or completed',
      'eligible for bonus',
      'closed not hired',
      'Search guide titles and topics',
      'private saved parking spots',
      'Proof Profiles, PDF & Live QR',
      'Facility Memory',
      'Reports and team access are separate permissions not added by the Safety preset',
      'In Telegram, Safety can advance status and attach documents but cannot accept, reject, or cancel',
      'database-managed, not stored in the code repository',
    ]) expect(combined).toContain(phrase);
    const pricingStory = read('src/lib/lockedBatchB2.ts');
    expect(pricingStory).toContain('There is no free one-driver Dispatch proof');
    expect(pricingStory).not.toContain('connect 1 driver free');
    expect(combined).not.toContain('reports, or team permissions');
    for (const falseClaim of [
      'ETA follow-up if the load goes quiet',
      'Recruiter team seats are coming soon',
      'Contract Analyzer',
      'Optional AI is a capped paid extra',
      'Apply for Recruiter Access',
      'parking reports and tax estimates',
    ]) expect(combined).not.toContain(falseClaim);
  });

  it('feature lists carry the trust surfaces without absolute review claims', () => {
    const features = JSON.stringify({ featureList, recruiterFeatureList });
    for (const phrase of [
      'Verified Reviews & Separate Scores',
      'Proof Profiles, PDF & Live QR',
      'Driver Report Card',
      'Creator Referrals',
      'active Driver Pro plan',
    ]) expect(features).toContain(phrase);
    expect(features.toLowerCase()).not.toContain('nobody can erase');
  });
});
