import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { searchDocs } from '@/lib/docs/docsRegistry';
import { featureList } from '@/lib/featureList';
import { recruiterFeatureList } from '@/lib/recruiterFeatureList';

const read = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('Dec 19 guide full audit (queue item 9)', () => {
  it('how-to guide covers Opportunities, Conversations, Assistant control, and Guided Help', () => {
    const howTo = read('src/pages/HowToUseHaulTrackerPro.tsx');
    for (const phrase of [
      'id="opportunities-conversations"',
      'Opportunities and Conversations, step by step',
      'Showing X of Y',
      'Saved only',
      'Reset filters',
      'Saving a job only bookmarks it for you',
      'Requested means waiting for the other side to accept',
      'neutral Driver label',
      'Report and Block are inside every thread',
      'id="assistant-guided-help"',
      'Assistant control, My drivers, and Guided Help (free)',
      'Not now accepts nothing',
      'Guided Help uses built-in rules, not paid AI',
      'Optional AI is off and not available yet',
      '/docs/roles-access-relationships',
    ]) expect(howTo).toContain(phrase);
  });

  it('driver FAQ covers inbox, saved filters, contract ask box, assistant control, settlement verdict', () => {
    const faq = read('src/pages/FAQ.tsx');
    for (const phrase of [
      "id: 'conversations-inbox'",
      "id: 'opportunities-saved-filters'",
      "id: 'contract-ask-box'",
      "id: 'assistant-control-my-drivers'",
      'read the verdict first',
      'No short amount found',
      'Ask about this contract',
      'Not now on an invite accepts nothing',
    ]) expect(faq).toContain(phrase);
  });

  it('recruiter guide and FAQ cover conversations and the contract ask box', () => {
    const guide = read('src/pages/recruiter/RecruiterGuide.tsx');
    const faq = read('src/pages/recruiter/RecruiterFAQ.tsx');
    for (const phrase of [
      'id="conversations"',
      'Conversations with drivers',
      'neutral Driver label',
      'Ask about this clause',
      'View-only staff can read granted threads but cannot reply',
    ]) expect(guide).toContain(phrase);
    for (const phrase of [
      'Recruiter inbox; the Driver inbox is separate',
      'Ask about this contract box under the summary',
    ]) expect(faq).toContain(phrase);
  });

  it('docs index finds the new guide sections', () => {
    const conv = searchDocs('conversations inbox saved only reset filters');
    expect(conv.some((e) => e.route === '/how-to-use-haultrackerpro#opportunities-conversations')).toBe(true);
    const help = searchDocs('guided help free my drivers not now');
    expect(help.some((e) => e.route === '/how-to-use-haultrackerpro#assistant-guided-help')).toBe(true);
  });

  it('feature lists cover items 1-8 surfaces without false claims', () => {
    const driver = featureList.flatMap((c) => c.features.map((f) => `${f.title} ${f.description}`)).join('\n');
    for (const phrase of [
      'Contract Ask Box',
      'Settlement Verdict First',
      'Driver Settings Grouped Defaults',
      'Guided Help (Free)',
      'Opportunities and Saved Jobs',
      'Conversations Inbox',
      'Checking verdict while it loads',
      'Not now that accepts nothing',
    ]) expect(driver).toContain(phrase);
    const recruiter = recruiterFeatureList.flatMap((c) => c.features.map((f) => `${f.title} ${f.description}`)).join('\n');
    expect(recruiter).toContain('Conversations With Drivers');
    expect(recruiter).toContain('Contract Ask box questions arrive tagged');
    const pipeline = recruiterFeatureList.find((c) => c.category === 'Applicant Pipeline');
    expect(pipeline?.features.some((f) => f.title === 'Conversations With Drivers')).toBe(true);
  });

  it('guided help opportunities topic uses shipped filter labels', () => {
    const topics = read('src/components/assistant/guidedTopics.ts');
    expect(topics).toContain('Showing X of Y, and Reset filters clears the filters');
    expect(topics).not.toContain('weekly gross; Clear filters resets them');
  });

  it('does not claim agency guided help is fixed (item 11 defect)', () => {
    const howTo = read('src/pages/HowToUseHaulTrackerPro.tsx');
    expect(howTo).not.toContain('Agency Guided Help');
  });
});
