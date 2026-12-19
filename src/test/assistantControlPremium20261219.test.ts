import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(path, 'utf8');

describe('Assistant Control premium strict audit', () => {
  it('leads with verdict, waiting state, activity, and revoke control', () => {
    const page = read('src/pages/DriverAssistantControl.tsx');
    expect(page).toContain('Nobody has assistant access right now.');
    expect(page).toContain('Active assistants');
    expect(page).toContain('Pending invites');
    expect(page).toContain('Agency approvals');
    expect(page).toContain('<DriverAssistantActivityLog />');
    expect(page).toContain('Agency activity');
    expect(page).toContain('Cancel invite');
    expect(page).toContain('Revoke access');
    expect(page).toContain('min-h-12');
    expect(page).toContain('This section could not be verified.');
  });

  it('states free 3 and Agency gate before invite or accept', () => {
    const page = read('src/pages/DriverAssistantControl.tsx');
    const accept = read('src/pages/AssistantInviteAccept.tsx');
    for (const source of [page, accept]) {
      expect(source).toMatch(/up to 3/);
      expect(source).toMatch(/4th driver/);
      expect(source).toContain('$29/month');
      expect(source).toMatch(/7-day trial/);
      expect(source).toMatch(/up to 10/);
    }
  });

  it('invite defaults match the selected preset and validates email and scopes', () => {
    const dialog = read('src/components/assistants/InviteAssistantDialog.tsx');
    expect(dialog).toContain("useState<AssistantPermissions>(() => presetPermissions('paperwork'))");
    expect(dialog).toContain('emailValid');
    expect(dialog).toContain('granted.length > 0');
    expect(dialog).toContain('presetWarning');
    expect(dialog).toContain('90 days (recommended)');
    expect(dialog).toContain('Until I revoke it');
    expect(dialog).not.toContain('PERMISSION_DEFAULTS');
  });

  it('accept page explains exact email, limits, and driver control', () => {
    const accept = read('src/pages/AssistantInviteAccept.tsx');
    expect(accept).toContain('Granted access only');
    expect(accept).toContain('Driver stays in control');
    expect(accept).toContain('This must match the email the driver invited');
    expect(accept).toContain('Invitation not accepted');
  });

  it('final audit: no false zero, plain status, real Guided Help door, Not now', () => {
    const page = read('src/pages/DriverAssistantControl.tsx');
    const home = read('src/pages/AssistantDashboard.tsx');
    const accept = read('src/pages/AssistantInviteAccept.tsx');
    expect(page).toContain('Checking who has access to your account.');
    expect(page).toContain('Assistant access could not be verified.');
    expect(page).toContain('waiting to be accepted');
    expect(page).toContain('Access ended');
    expect(page).not.toContain('>{a.status}</Badge>');
    expect(page).toContain('openHaulTrackerAssistant');
    expect(home).toContain('openHaulTrackerAssistant');
    expect(home).not.toContain("navigate('/ai-assistant')");
    expect(home).toContain('Guided Help (free)');
    expect(home).toContain('Read the assistant guide');
    expect(accept).toContain('Not now accepts nothing');
    expect(accept).toContain('Go to My drivers home');
    expect(accept).not.toContain('Go to assistant dashboard');
  });

  it('guide and Guided Help match the shipped flow', () => {
    const guide = read('src/lib/docs/docsArticles.ts');
    const help = read('src/components/assistant/guidedTopics.ts');
    expect(guide).toContain('Assistant control, step by step');
    expect(guide).toContain('Paperwork, Bookkeeper, or Full Office');
    expect(help).toContain('Open Assistant control');
    expect(help).toContain('Cancel pending invites or revoke active access anytime');
  });
});
