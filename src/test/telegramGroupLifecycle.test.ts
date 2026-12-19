import { describe, expect, it } from 'vitest';
import {
  composeLifecycleData, dueReminders, guessDocumentKind, lifecycleButtons,
  lifecycleCardText, lifecycleTextIntent, mirrorStatus, nextStage,
  opportunityBaitRange, opportunityMissingEssentials, opportunityStrength, parseLifecycleData, roleDiscoveryText, roleDoors, UNLINKED_TEXT,
  type LifecycleCardLoad,
} from '../../supabase/functions/_shared/telegram-load-lifecycle';
import { classifyUpdate } from '../../supabase/functions/_shared/telegram-poll-ingest';
import { LIFECYCLE_NEXT, stageOf } from '@/lib/loadLifecycle';
import { dispatchInsights } from '@/lib/dispatchInsights';
import { invitePathFromInput, miniAppView, websitePathForMiniApp } from '@/lib/telegramMiniApp';

const load: LifecycleCardLoad = {
  id: '123e4567-e89b-12d3-a456-426614174000', reference: 'TEST-002',
  driverName: 'Test Driver 2', pickup: 'Houston, TX', dropoff: 'Dallas, TX',
  pickupDate: '2026-12-20', deliveryDate: '2026-12-21', stage: 'awaiting_accept',
};

describe('group-first lifecycle', () => {
  it('accept is not en route; full plain-label sequence', () => {
    expect(nextStage('awaiting_accept', 'accept')).toBe('accepted');
    expect(nextStage('awaiting_accept', 'en_route')).toBeNull();
    expect(nextStage('accepted', 'en_route')).toBe('en_route');
    expect(nextStage('en_route', 'arrived_pickup')).toBe('arrived_pickup');
    expect(nextStage('arrived_pickup', 'loaded')).toBe('loaded');
    expect(nextStage('loaded', 'arrived_delivery')).toBe('arrived_delivery');
    expect(nextStage('arrived_delivery', 'delivered')).toBe('delivered');
    expect(nextStage('delivered', 'upload_pod')).toBe('pod_uploaded');
    expect(nextStage('awaiting_accept', 'reject')).toBe('rejected');
    expect(nextStage('loaded', 'cancel')).toBe('cancelled');
    expect(nextStage('delivered', 'cancel')).toBeNull();
    expect(mirrorStatus('accepted')).toBe('pending');
    expect(mirrorStatus('pod_uploaded')).toBe('completed');
  });

  it('card has Accept/Reject plus dispatcher Cancel, never pay', () => {
    const text = lifecycleCardText(load);
    expect(text).toContain('Waiting for driver to accept');
    expect(text).not.toMatch(/\$\d|pay|net/i);
    const labels = lifecycleButtons(load, true).flat().map((b) => b.text);
    expect(labels).toEqual(['Accept load', 'Reject load', 'Cancel load']);
    expect(lifecycleButtons(load, false).flat().map((b) => b.text))
      .toEqual(['Accept load', 'Reject load']);
    const data = composeLifecycleData('accept', load.id)!;
    expect(parseLifecycleData(data)).toEqual({ action: 'accept', loadId: load.id });
  });

  it('plain words bring the card back', () => {
    expect(lifecycleTextIntent('arrived')).toBe('arrived_pickup');
    expect(lifecycleTextIntent('/status')).toBe('status');
    expect(lifecycleTextIntent('my load')).toBe('status');
    expect(lifecycleTextIntent('hello there')).toBeNull();
  });

  it('document kind guess, ambiguous asks', () => {
    expect(guessDocumentKind('POD attached', 'loaded')).toBe('pod');
    expect(guessDocumentKind(null, 'delivered')).toBe('pod');
    expect(guessDocumentKind(null, 'arrived_pickup')).toBe('bol');
    expect(guessDocumentKind(null, 'en_route')).toBeNull();
  });

  it('appointment reminders, no guessing', () => {
    const base = {
      createdAt: '2026-12-18T00:00:00Z', pickupDate: '2026-12-20',
      deliveryDate: '2026-12-21', deliveredAt: null,
    };
    expect(dueReminders({ ...base, stage: 'awaiting_accept', now: new Date('2026-12-18T00:16:00Z') }))
      .toContain('awaiting_accept');
    expect(dueReminders({ ...base, stage: 'en_route', now: new Date('2026-12-20T11:00:00Z') }))
      .toContain('pickup_approaching');
    expect(dueReminders({ ...base, stage: 'loaded', now: new Date('2026-12-22T13:00:00Z') }))
      .toContain('delivery_overdue');
    expect(dueReminders({ ...base, stage: 'delivered', deliveredAt: '2026-12-21T00:00:00Z', now: new Date('2026-12-21T05:00:00Z') }))
      .toContain('pod_missing');
    expect(dueReminders({ ...base, stage: 'pod_uploaded', now: new Date('2026-12-25T00:00:00Z') }))
      .toEqual([]);
  });

  it('classification: group photo, arrived, lifecycle callback', () => {
    const base = {
      updateId: 1, telegramUserId: 7, telegramChatId: -100,
      chatType: 'supergroup', text: null,
    } as never;
    expect(classifyUpdate({ ...(base as object), fileId: 'f1' } as never).kind)
      .toBe('lifecycle_action');
    expect(classifyUpdate({ ...(base as object), text: 'arrived' } as never).kind)
      .toBe('lifecycle_action');
    expect(classifyUpdate({
      ...(base as object), callbackQueryId: 'q',
      callbackData: composeLifecycleData('accept', load.id),
    } as never).kind).toBe('lifecycle_action');
  });

  it('Mini App stage sequence matches', () => {
    expect(stageOf({ status: 'pending', driver_response_status: 'accepted' })).toBe('accepted');
    expect(LIFECYCLE_NEXT.accepted?.label).toBe('En Route');
    expect(LIFECYCLE_NEXT.delivered?.label).toBe('Upload POD');
  });
});

describe('first-access role discovery', () => {
  const none = { driver: false, dispatcher: false, recruiter: false, safety: false, assistant: false, agency: false };
  it('granted doors only, multi-role switch', () => {
    expect(roleDoors(none)).toEqual([]);
    expect(roleDoors({ ...none, driver: true })).toEqual(['driver']);
    expect(roleDoors({ ...none, dispatcher: true, safety: true, agency: true }))
      .toEqual(['dispatcher', 'safety', 'agency']);
    expect(roleDiscoveryText(['driver', 'recruiter'])).toContain('switch any time');
    expect(roleDiscoveryText([])).toContain('no workspace door is granted');
  });
  it('unlinked path never asks to pick a role', () => {
    expect(UNLINKED_TEXT).toContain('never trusts a self-declared');
    expect(UNLINKED_TEXT).toContain('Connect this Telegram account');
    expect(UNLINKED_TEXT).toContain('/menu');
  });
});

describe('mini app signup + quick post intake', () => {
  it('invite links stay same-origin invite routes only', () => {
    expect(invitePathFromInput('https://haultrackerpro.com/recruiter/invite/abc123')).toBe('/recruiter/invite/abc123');
    expect(invitePathFromInput('https://evil.example/phish')).toBeNull();
    expect(invitePathFromInput('dispatcher please')).toBeNull();
  });
  it('driver Jobs view is a real Mini App door to Find Work records', () => {
    expect(miniAppView('view=jobs')).toBe('jobs');
    expect(websitePathForMiniApp('jobs')).toBe('/find-work');
  });
  it('screenshot with caption feeds Quick Post, bare screenshot gets scan guidance', () => {
    const base = { updateId: 2, telegramUserId: 7, telegramChatId: 7, chatType: 'private', text: null, fileId: 'f' } as never;
    expect(classifyUpdate({ ...(base as object), caption: 'CDL driver needed Dallas' } as never).kind).toBe('quick_post_source');
    expect(classifyUpdate({ ...(base as object), caption: null } as never).kind).toBe('quick_post_photo');
  });
});

describe('opportunity guidance', () => {
  it('missing essentials, bait range, strength', () => {
    expect(opportunityMissingEssentials({ title: 'X' })).toContain('exact pay');
    expect(opportunityBaitRange({ description: 'Earn up to $2,000/week' })).toBe(true);
    expect(opportunityStrength({ title:'X', cpm:0.65, home_time:'weekly', trailer_type:'dry_van', hiring_state:'TX', route_type:'regional', description:'d', requirements:'r', estimated_weekly_miles:2400 })).toBe('Strong');
  });
});

describe('dispatch data value', () => {
  it('own-workspace lanes, deadhead, risk, weekly', () => {
    const load = { id:'1', relationship_id:'r', display_name:'D', load_reference:'L1', pickup_location:'Dallas, TX', dropoff_location:'Houston, TX', load_date:'2026-12-18', dropoff_date:'2026-12-19', status:'pending', loaded_miles:240, deadhead_miles:60, total_miles:300, estimated_pay:750, actual_delivery_date:null } as never;
    const ins = dispatchInsights([load, load], new Date('2026-12-18T12:00:00Z'));
    expect(ins.topLanes[0].count).toBe(2);
    expect(ins.deadheadPct).toBeCloseTo(20);
    expect(ins.appointmentRisk).toBe(2);
    expect(ins.weekly.pay).toBe(1500);
  });
});
