import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const settings = readFileSync('src/components/SettingsView.tsx', 'utf8');
const faq = readFileSync('src/pages/FAQ.tsx', 'utf8');
const nav = readFileSync('src/lib/lockedBatchB2.ts', 'utf8');
const hashMap = readFileSync('src/lib/dashboardControls.ts', 'utf8');
const docs = readFileSync('src/lib/docs/docsArticles.ts', 'utf8');
const guided = readFileSync('src/components/assistant/guidedTopics.ts', 'utf8');
const guide = readFileSync('src/pages/HowToUseHaulTrackerPro.tsx', 'utf8');
const feedback = readFileSync('src/components/SendFeedbackModal.tsx', 'utf8');

describe('driver Settings grouped smart defaults', () => {
  it('opens calm with every group closed and defaults explained', () => {
    expect(settings).toContain('useState<string[]>([])');
    expect(settings).toContain('settings-smart-defaults');
    expect(settings).toContain('What do you need to change? Smart defaults are already on');
  });
  it('keeps one Plan & billing group and one pay save', () => {
    expect(settings).not.toContain('value="pro"');
    expect(settings).toContain('Plan & billing');
    expect(settings.match(/Save pay defaults/g)).toHaveLength(1);
    expect(settings).not.toContain('settings-save-pay-defaults');
  });
  it('preserves privacy, connections, notifications, export and delete', () => {
    for (const text of ['Your money stays private','TelegramConnectionSection','AssistantsPanel','NotificationPreferencesPanel','Export All My Data','Delete Account','PlatformReferralPanel']) {
      expect(settings).toContain(text);
    }
  });
  it('nav chips match group names and Reports & taxes deep-links', () => {
    for (const label of ['Pay defaults', 'Reports & taxes', 'Help, privacy & legal', 'Telegram & assistants', 'Plan & billing', 'Your data']) {
      expect(nav).toContain(`label: '${label}'`);
      expect(settings).toContain(label);
    }
    expect(settings).toContain('id="settings-taxes"');
    expect(hashMap).toContain("'settings-taxes': 'taxes'");
  });
  it('Pro and admin see no upgrade card, free gets one upgrade button', () => {
    expect(settings).toContain('!isPro && !isAdmin');
    expect(settings).not.toContain('View Pricing & Upgrade');
    expect(settings.match(/Upgrade to Pro/g)).toHaveLength(1);
  });
  it('one help door, bug report presets the category, no repeats', () => {
    expect(settings.match(/<SupportDoor \/>/g)).toHaveLength(1);
    expect(settings).toContain("setFeedbackCategory('bug')");
    expect(settings).toContain('initialCategory={feedbackCategory}');
    expect(feedback).toContain('initialCategory');
    expect(settings).not.toContain('support@haultrackerpro.com');
    expect(settings).not.toContain('View All Features');
  });
  it('docs, guided help and user guide match the grouped page', () => {
    expect(docs).toContain('Settings → Your data → Export All My Data');
    expect(docs).toContain('Settings → Your data → Delete Account');
    expect(docs).not.toContain('Settings, Data,');
    expect(guided).not.toContain('profile visibility');
    expect(guided).toContain('/dashboard?page=settings#settings-taxes');
    expect(guide).toContain('id="driver-settings"');
    expect(guide).toContain('Driver Settings: smart defaults are already on');
    expect(guide).toContain('Reports & taxes');
  });
  it('guide matches the grouped page', () => {
    expect(faq).toContain('Do I need to fill in every driver setting?');
    expect(faq).toContain('Settings → Your data → Delete Account');
  });
});
