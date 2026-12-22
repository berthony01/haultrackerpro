import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(p, 'utf8');
const driver = read('src/pages/HowToUseHaulTrackerPro.tsx');
const recruiter = read('src/pages/recruiter/RecruiterGuide.tsx');
const guided = read('src/components/assistant/guidedTopics.ts');
const docs = read('src/lib/docs/docsArticles.ts');
const faq = read('src/pages/FAQ.tsx');
const recruiterFaq = read('src/pages/recruiter/RecruiterFAQ.tsx');
const all = [driver, recruiter, guided, docs, faq, recruiterFaq].join('\n');

describe('guide Telegram connect instructions, all roles (Dec 21, 2026)', () => {
  it('driver: exact Settings buttons, Start, Connected/Waiting/Refresh/Try again', () => {
    for (const s of ['Telegram & assistants', 'Connect Telegram', '@HaulTrackerBot private chat',
      'Waiting for Telegram confirmation', 'Refresh status', 'Try Telegram Again',
      'Reconnect Telegram', 'Try linking again']) expect(driver).toContain(s);
  });
  it('recruiter/owner: exact Recruiter Settings path stays in guide', () => {
    expect(recruiter).toContain('Recruiter Settings');
    expect(recruiter).toContain('Connect Telegram');
    expect(recruiter).toContain('Try Telegram Again');
  });
  it('dispatcher and safety staff: no fake Settings card, Mini App sign-in links', () => {
    expect(recruiter).toContain('no separate Dispatch or Safety Settings Telegram card');
    expect(recruiter).toContain('no Safety Settings Telegram card');
    expect(guided).toContain('no Dispatch Settings Telegram card for staff');
    expect(guided).toContain('no Safety Settings Telegram card');
    expect(all).toContain('/start dispatch');
  });
  it('assistant, agency, admin applicability is stated, not invented doors', () => {
    expect(all).toContain('no Agency bot or Mini App door');
    expect(all).toContain('no Admin Telegram connect or alert door');
    expect(driver).toContain('only drivers who approved you');
  });
  it('Open Inbox conflict recovery: exact button, no relink, branch-B stop', () => {
    for (const surface of [driver, recruiter, guided, docs, faq]) {
      expect(surface).toContain('Sign out and use the connected account');
    }
    expect(all).toContain('do not disconnect or relink');
    expect(all).toContain('never the connected account email');
    expect(driver).toContain('screenshot that exact screen');
  });
  it('alert identity: driver alert names sender/company/job, recruiter alert job only', () => {
    for (const surface of [driver, recruiter, guided, docs, faq]) {
      expect(surface).toContain('New message from Tyler at APEX VISION GROUP INC about Otr Dry Van');
    }
    expect(all).toContain('names only the job and never the driver');
    expect(all).not.toContain('sign out there and sign in with the account that linked Telegram and received the alert. Website and Mini App sessions are separate.');
  });
});
