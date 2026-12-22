/**
 * Opportunity message bot routing/privacy (Dec 21, 2026).
 * Synthetic data only; no network, no real Telegram, no message content.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import {
  DRIVER_CONVERSATION_ALERT_TEXT, driverInboxUrl,
} from '../../supabase/functions/_shared/telegram-driver-conversation-alerts';
import {
  composeConversationAlertText,
} from '../../supabase/functions/_shared/telegram-poll-ingest';

const read = (p: string) => readFileSync(p, 'utf8');
const migration = read('supabase/migrations/20261221060000_opportunity_message_routing.sql');
const workspace = read('src/components/telegram/DriverMiniAppWorkspace.tsx');
const guide = read('src/pages/recruiter/RecruiterGuide.tsx');

const h = vi.hoisted(() => ({
  loads: { loads: [] as unknown[], isLoading: true, error: null as unknown, updateLoad: { mutateAsync: vi.fn(), isPending: false } },
  expenses: { expenses: [] as unknown[], isLoading: true },
}));
vi.mock('@/hooks/useLoads', () => ({ useLoads: () => h.loads }));
vi.mock('@/hooks/useExpenses', () => ({ useExpenses: () => h.expenses, EXPENSE_CATEGORIES: [] }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ user: { id: 'driver-1', email: 'driver@example.test' } }) }));
vi.mock('@/hooks/conversations/useConversations', () => ({ useConversationUnreadTotal: () => 2 }));
vi.mock('@/components/conversations/DriverConversationInbox', () => ({
  DriverConversationInbox: () => <div data-testid="driver-inbox">TEST-INBOX-THREADS</div>,
}));
vi.mock('@/components/FeedbackButton', () => ({ FeedbackButton: () => null }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc: vi.fn(async () => ({ data: null, error: null })) } }));

import { DriverMiniAppWorkspace } from '@/components/telegram/DriverMiniAppWorkspace';

describe('alert copy carries no message body or contact details', () => {
  it('driver bot alert is generic and opens the thread inbox', () => {
    expect(DRIVER_CONVERSATION_ALERT_TEXT).toContain('New message in your HaulTrackerPro inbox');
    expect(DRIVER_CONVERSATION_ALERT_TEXT).toContain('contact details stay private');
    expect(DRIVER_CONVERSATION_ALERT_TEXT).not.toMatch(/@|phone|555|test message/i);
    expect(driverInboxUrl('https://example.test/', '123e4567-e89b-12d3-a456-426614174000'))
      .toBe('https://example.test/telegram?view=inbox&thread=123e4567-e89b-12d3-a456-426614174000');
  });
  it('recruiter bot alert names only the opportunity title', () => {
    const text = composeConversationAlertText('TEST Opportunity');
    expect(text).toContain('Opportunity: TEST Opportunity');
    expect(text).not.toMatch(/@|phone|555|driver name/i);
  });
});

describe('migration routing gates', () => {
  it('in-app alert fans out to owner plus conversations_view staff, never sender/driver', () => {
    expect(migration).toContain('user_has_recruiter_permission');
    expect(migration).toContain("'conversations_view'::public.recruiter_workspace_permission");
    expect(migration).toContain('u.user_id <> NEW.sender_user_id');
    expect(migration).toContain('u.user_id <> v_driver');
    expect(migration).toContain("m.status = 'active'");
    // Recruiter-side message still alerts only the thread driver.
    expect(migration).toContain('ELSIF v_driver <> NEW.sender_user_id THEN');
  });
  it('per-user permission mirror keeps owner/staff/seat/capability rules', () => {
    expect(migration).toContain('recruiter_team_workspace_within_limit(_recruiter_id)');
    expect(migration).toContain("c.status IN ('suspended', 'revoked')");
    expect(migration).toContain("(m.permissions -> (_permission::text)) = to_jsonb(true)");
    expect(migration).toMatch(/REVOKE ALL ON FUNCTION public\.user_has_recruiter_permission[\s\S]*FROM PUBLIC, anon, authenticated/);
  });
  it('recruiter bot alert: gate rechecked, skipped revives, answered thread suppressed', () => {
    expect(migration).toContain('telegram_user_can_receive_conversation_alert(');
    expect(migration).toContain('d_telegram_conversation_allowed(_candidate.user_id)');
    expect(migration).toContain("WHERE public.telegram_conversation_alerts.status = 'skipped'");
    expect(migration).toContain("'preference_off', 'telegram_link_inactive', 'not_authorized_at_send'");
    expect(migration).toContain("rm.sender_actor_type = 'recruiter'");
    expect(migration).toContain("th.status = 'requested' OR th.created_at > now() - interval '90 days'");
    // Candidate pool is linked users minus the driver; gate decides the rest.
    expect(migration).toContain('l.user_id <> _thread.driver_user_id');
  });
  it('driver bot alert coalesces unsent alerts for the same thread', () => {
    expect(migration).toContain("d.status IN ('pending', 'claimed')");
    expect(migration).toContain('d.recipient_user_id = _driver');
    expect(migration).toContain("IF NEW.sender_actor_type <> 'recruiter' THEN RETURN NEW; END IF;");
  });
  it('migration touches no pricing, legal, domain, or publish gate', () => {
    const code = migration.replace(/^--.*$/gm, '');
    expect(code).not.toMatch(/stripe|admin_review_status|company_website|is_valid_company_phone|opportunities SET/i);
  });
});

describe('Mini App inbox reachable from bot alert', () => {
  it('inbox renders while loads are still loading', () => {
    h.loads = { loads: [], isLoading: true, error: null, updateLoad: { mutateAsync: vi.fn(), isPending: false } };
    h.expenses = { expenses: [], isLoading: true };
    render(<DriverMiniAppWorkspace view="inbox" navigate={vi.fn()} thread={null} onSelectThread={vi.fn()} />);
    expect(screen.getByTestId('driver-inbox')).toBeTruthy();
    expect(screen.queryByText('Loading your loads…')).toBeNull();
  });
  it('inbox renders when loads failed', () => {
    h.loads = { loads: [], isLoading: false, error: new Error('boom'), updateLoad: { mutateAsync: vi.fn(), isPending: false } };
    h.expenses = { expenses: [], isLoading: false };
    render(<DriverMiniAppWorkspace view="inbox" navigate={vi.fn()} thread={null} onSelectThread={vi.fn()} />);
    expect(screen.getByTestId('driver-inbox')).toBeTruthy();
    expect(screen.queryByText('Your loads could not be loaded')).toBeNull();
  });
  it('loads gate still guards load-dependent views in source order', () => {
    expect(workspace.indexOf("view === 'inbox'")).toBeLessThan(workspace.indexOf('Loading your loads'));
    expect(workspace).toContain("view !== 'more' && (isLoading || expensesLoading)");
  });
});

describe('guide explains alert routing plainly', () => {
  it('states only conversation parties get alerts and bot carries no message', () => {
    expect(guide).toContain('never to every bot user');
    expect(guide).toContain('A Telegram bot alert never carries the message itself');
    expect(guide).toContain('Bot alerts need a linked Telegram account');
  });
});
