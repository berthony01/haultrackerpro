import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const settings = readFileSync('src/components/SettingsView.tsx', 'utf8');
const faq = readFileSync('src/pages/FAQ.tsx', 'utf8');

describe('driver Settings grouped smart defaults', () => {
  it('opens calm with every group closed and defaults explained', () => {
    expect(settings).toContain('useState<string[]>([])');
    expect(settings).toContain('settings-smart-defaults');
    expect(settings).toContain('You do not need to fill in every setting');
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
  it('guide matches the grouped page', () => {
    expect(faq).toContain('Do I need to fill in every driver setting?');
    expect(faq).toContain('Settings → Your data → Delete Account');
  });
});
