import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  driverMoneySummary, driverNextStatus, groupSafeLoadText, loadRpm,
  nextDriverLoad, splitDriverLoads, weekRange,
} from '@/lib/driverMiniApp';
import { applyStaffRolePreset, emptyStaffPermissions, SAFETY_NEVER_GRANTS } from '@/lib/staffRolePresets';
import { DRIVER_MINI_APP_VIEWS, isDriverMiniAppView, miniAppView } from '@/lib/telegramMiniApp';
import { composeDropLoadData, parseDropLoadData, DROP_LOAD_UNDO_WINDOW_MINUTES } from '../../supabase/functions/_shared/telegram-drop-load.ts';
import { composeLoadAlertText, runTelegramLoadAlertDrain } from '../../supabase/functions/_shared/telegram-load-alerts.ts';

const load = (over: Record<string, unknown> = {}) => ({
  id: 'l1', status: 'pending', load_date: '2026-12-18',
  pickup_location: 'Dallas, TX', dropoff_location: 'Houston, TX',
  load_reference: 'REF-1', estimated_pay: 1200, loaded_miles: 240,
  deadhead_miles: 10, total_miles: 250, payment_status: 'unpaid',
  dropoff_date: null, created_at: '2026-12-18T00:00:00Z', ...over,
});

describe('driver Mini App views', () => {
  it('exposes Today/Loads/Money/More plus Batch D inbox and routes them', () => {
    expect(DRIVER_MINI_APP_VIEWS).toEqual(['today', 'loads', 'money', 'more', 'inbox']);
    for (const v of DRIVER_MINI_APP_VIEWS) {
      expect(miniAppView(`view=${v}`)).toBe(v);
      expect(isDriverMiniAppView(v)).toBe(true);
    }
    expect(isDriverMiniAppView('dispatch')).toBe(false);
  });
  it('status buttons only move forward one step', () => {
    expect(driverNextStatus('pending')).toBe('en_route');
    expect(driverNextStatus('en_route')).toBe('completed');
    expect(driverNextStatus('completed')).toBeNull();
    expect(driverNextStatus('cancelled')).toBeNull();
  });
  it('next load is earliest active; split buckets are exact', () => {
    const loads = [load({ id: 'b', load_date: '2026-12-20' }), load({ id: 'a', load_date: '2026-12-19' }),
      load({ id: 'c', status: 'completed' }), load({ id: 'd', status: 'en_route', load_date: '2026-12-21' })];
    expect(nextDriverLoad(loads)?.id).toBe('a');
    const split = splitDriverLoads(loads);
    expect(split.assigned).toHaveLength(2);
    expect(split.active).toHaveLength(1);
    expect(split.history).toHaveLength(1);
  });
  it('money summary: week gross, expenses, net, settlement pending', () => {
    // 2026-12-18 is a Friday; week Mon 2026-12-14 to Sun 2026-12-20.
    expect(weekRange('2026-12-18')).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    const loads = [
      load({ status: 'completed', dropoff_date: '2026-12-16', estimated_pay: 1000 }),
      load({ id: 'l2', status: 'completed', dropoff_date: '2026-12-10', estimated_pay: 500, payment_status: 'paid' }),
      load({ id: 'l3', status: 'completed', dropoff_date: '2026-12-17', estimated_pay: 300, payment_status: 'paid' }),
    ];
    const expenses = [
      { expense_date: '2026-12-16', amount: 200 },
      { expense_date: '2026-12-01', amount: 999 },
    ];
    expect(driverMoneySummary(loads, expenses, '2026-12-18')).toEqual({
      weekGross: 1300, weekExpenses: 200, weekNet: 1100,
      settlementPending: 1000, settlementPendingCount: 1,
    });
    expect(loadRpm(load())).toBe(4.8);
  });
  it('group-safe text never carries pay, expenses or net', () => {
    for (const event of ['assigned', 'status'] as const) {
      const text = groupSafeLoadText(load(), event);
      expect(text).not.toMatch(/1200|\$|pay|expense|net/i);
      expect(text).toContain('Dallas, TX to Houston, TX');
    }
  });
});

describe('safety preset', () => {
  it('grants view+status only and strips dispatch/pay even if previously on', () => {
    const current = { ...emptyStaffPermissions(), loads_dispatch: true, settlements_finalize: true, conversations_view: true };
    const next = applyStaffRolePreset('safety', current);
    expect(next.loads_view).toBe(true);
    expect(next.loads_update_status).toBe(true);
    for (const key of SAFETY_NEVER_GRANTS) expect(next[key]).toBe(false);
    expect(next.conversations_view).toBe(true); // unrelated slice untouched
  });
  it('dispatcher preset adds dispatch; view-only strips status', () => {
    expect(applyStaffRolePreset('dispatcher', emptyStaffPermissions()).loads_dispatch).toBe(true);
    const viewOnly = applyStaffRolePreset('view_only', { ...emptyStaffPermissions(), loads_update_status: true });
    expect(viewOnly.loads_view).toBe(true);
    expect(viewOnly.loads_update_status).toBe(false);
  });
});

describe('bot behavior: undo + alerts (mocks only)', () => {
  const proposalId = '123e4567-e89b-42d3-a456-426614174000';
  it('undo callback round-trips inside 64 bytes; window is 10 minutes', () => {
    const data = composeDropLoadData('undo', proposalId);
    expect(data).toBe(`l1:u:${proposalId}`);
    expect(parseDropLoadData(data)).toEqual({ action: 'undo', proposalId });
    expect(DROP_LOAD_UNDO_WINDOW_MINUTES).toBe(10);
  });
  it('load alert text is assignment/status only, no money', () => {
    const text = composeLoadAlertText({
      alertId: 'a', telegramChatId: -1, chatKind: 'group', eventType: 'assigned',
      loadReference: 'REF-1', pickupLocation: 'Dallas, TX', dropoffLocation: 'Houston, TX',
      pickupDate: '2026-12-18', status: 'pending',
    });
    expect(text).toContain('assigned');
    expect(text).not.toMatch(/\$/);
  });
  it('drain marks sent only after gateway confirms; failure retries', async () => {
    const marks: string[] = [];
    const claim = {
      alertId: 'a1', telegramChatId: 42, chatKind: 'driver_private' as const, eventType: 'assigned' as const,
      loadReference: 'REF-1', pickupLocation: 'Dallas, TX', dropoffLocation: 'Houston, TX',
      pickupDate: '2026-12-18', status: 'pending',
    };
    const ok = await runTelegramLoadAlertDrain({
      outbox: {
        claimLoadAlerts: async () => [claim],
        markLoadAlertSent: async () => { marks.push('sent'); },
        markLoadAlertFailed: async () => { marks.push('failed'); },
      },
      gateway: { sendMessage: async () => ({ ok: true, result: { message_id: 7 } }) },
      driverTodayUrl: 'https://haultrackerpro.com/telegram?view=today',
    });
    expect(ok).toEqual({ claimed: 1, sent: 1, failed: 0 });
    const bad = await runTelegramLoadAlertDrain({
      outbox: {
        claimLoadAlerts: async () => [claim],
        markLoadAlertSent: async () => { marks.push('sent'); },
        markLoadAlertFailed: async () => { marks.push('failed'); },
      },
      gateway: { sendMessage: async () => ({ ok: false, errorCode: 'blocked' }) },
      driverTodayUrl: 'https://haultrackerpro.com/telegram?view=today',
    });
    expect(bad).toEqual({ claimed: 1, sent: 0, failed: 1 });
    expect(marks).toEqual(['sent', 'failed']);
  });
});

describe('migration contract', () => {
  const sql = readFileSync('supabase/migrations/20261218020000_locked_batch_a.sql', 'utf8');
  it('outbox has no pay/expense/net columns and is service-role only', () => {
    const table = sql.slice(sql.indexOf('CREATE TABLE IF NOT EXISTS public.telegram_load_alerts'),
      sql.indexOf('CREATE INDEX IF NOT EXISTS telegram_load_alerts_pending_idx'));
    expect(table).not.toMatch(/pay|expense|net|amount/i);
    expect(sql).toContain('GRANT ALL ON public.telegram_load_alerts TO service_role');
    expect(sql).toContain('ENABLE ROW LEVEL SECURITY');
  });
  it('producer writes driver notification, group alert, safety alert and audit', () => {
    expect(sql).toContain("INSERT INTO public.notifications");
    expect(sql).toContain("'load_assigned'");
    expect(sql).toContain("'safety_private'");
    expect(sql).toContain('INSERT INTO public.load_events');
    expect(sql).toContain("interval '10 minutes'");
    expect(sql).toContain("'drop_load_undone'");
  });
  it('bot copy is quiet, plain help, buttons over typing, no group money', () => {
    const poll = readFileSync('supabase/functions/telegram-poll/index.ts', 'utf8');
    expect(poll).toContain('HELP_DRIVER_TEXT');
    expect(poll).toContain('HELP_RECRUITER_TEXT');
    expect(poll).toContain('view=today');
    expect(poll).toContain('stays quiet except confirm cards, alerts and errors');
    expect(poll).toContain('Private money never posts to a group');
  });
});
