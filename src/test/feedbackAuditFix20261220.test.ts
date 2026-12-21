// @vitest-environment node
/* eslint-disable @typescript-eslint/no-explicit-any -- PGlite rows are untyped */
/**
 * Feedback audit FAIL fixes (Dec 20, 2026): behavioral tests for cursor
 * validation, suppressed-email body checks, workflow transitions, digest
 * selection, PGRST202 retry, and the real migration (source derivation,
 * deploy-window backfill, list RPC, atomic alert claim) under PGlite.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { submitFeedback, type FeedbackClient } from '@/lib/feedback';
import {
  emailSendAccepted, feedbackTransitionAllowed, parseFeedbackCursor,
  selectDigestItems,
} from '../../supabase/functions/_shared/feedback-helpers';

const MIGRATION = fs.readFileSync(
  'supabase/migrations/20261220220000_feedback_all_roles.sql', 'utf8',
);
const UUID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

describe('cursor validation (no injection reaches a query)', () => {
  it('accepts a real cursor and rejects injected/malformed ones', () => {
    expect(parseFeedbackCursor(`2026-12-20T22:00:00.123456+00:00|${UUID}`))
      .toEqual({ createdAt: '2026-12-20T22:00:00.123456+00:00', id: UUID });
    for (const bad of [
      `2026-12-20T22:00:00Z",or(id.gt.0)|${UUID}`,
      `2026-12-20|${UUID}`,
      `2026-13-40T99:99:99Z|${UUID}`,
      `2026-12-20T22:00:00Z|not-a-uuid`,
      `2026-12-20T22:00:00Z|${UUID}),or(response.ilike.%`,
      'garbage',
      `|${UUID}`,
    ]) {
      expect(parseFeedbackCursor(bad), bad).toBeNull();
    }
  });
});

describe('suppressed email body check', () => {
  it('only success+queued counts as sent', () => {
    expect(emailSendAccepted({ success: true, queued: true }, null).accepted).toBe(true);
    expect(emailSendAccepted({ success: false, reason: 'email_suppressed' }, null))
      .toEqual({ accepted: false, reason: 'email_suppressed' });
    expect(emailSendAccepted({ success: true, queued: false, reason: 'rate_limited' }, null).accepted)
      .toBe(false);
    expect(emailSendAccepted(null, { message: 'boom' }).accepted).toBe(false);
    expect(emailSendAccepted(null, null).accepted).toBe(false);
  });
});

describe('workflow transitions', () => {
  it('replied is never set by hand and replied cannot go back to new', () => {
    expect(feedbackTransitionAllowed('new', 'read')).toBe(true);
    expect(feedbackTransitionAllowed('new', 'resolved')).toBe(true);
    expect(feedbackTransitionAllowed('new', 'replied')).toBe(false);
    expect(feedbackTransitionAllowed('read', 'replied')).toBe(false);
    expect(feedbackTransitionAllowed('replied', 'new')).toBe(false);
    expect(feedbackTransitionAllowed('replied', 'resolved')).toBe(true);
    expect(feedbackTransitionAllowed('resolved', 'read')).toBe(true);
    expect(feedbackTransitionAllowed(null, 'read')).toBe(true);
    expect(feedbackTransitionAllowed('new', 'bogus')).toBe(false);
  });
});

describe('digest selection ordering/marking', () => {
  it('oldest first, alerted bugs marked silently, cap respected', () => {
    const rows = [
      { id: 'c', category: 'bug', created_at: '2026-12-20T03:00:00Z', alert_sent_at: 'x' },
      { id: 'a', category: 'suggestion', created_at: '2026-12-20T01:00:00Z', alert_sent_at: null },
      { id: 'b', category: 'found_bug', created_at: '2026-12-20T02:00:00Z', alert_sent_at: null },
      { id: 'd', category: 'question', created_at: '2026-12-20T04:00:00Z', alert_sent_at: null },
    ];
    const { eligible, alreadyAlertedBugIds } = selectDigestItems(rows, 2);
    expect(eligible.map((r) => r.id)).toEqual(['a', 'b']);
    expect(alreadyAlertedBugIds).toEqual(['c']);
  });
});

describe('PGRST202 handling: retry RPC before legacy', () => {
  const args = {
    category: 'bug', message: 'broken', source: { role: 'driver' as const },
    page: '/dashboard', appVersion: 'abc', device: 'desktop', idempotencyKey: 'k1',
  };
  it('transient missing-function succeeds on retry, no legacy insert', async () => {
    const calls: string[] = [];
    let rpcCalls = 0;
    const client: FeedbackClient = {
      rpc: async () => {
        rpcCalls += 1; calls.push('rpc');
        return rpcCalls === 1
          ? { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }
          : { data: [{ id: 'x', duplicate: false }], error: null };
      },
      from: () => ({ insert: async () => { calls.push('legacy'); return { error: null }; } }),
    };
    await expect(submitFeedback(client, 'u1', args, 0))
      .resolves.toMatchObject({ id: 'x', legacy: false });
    expect(calls).toEqual(['rpc', 'rpc']);
  });
  it('still missing after retry falls back to legacy (deploy window)', async () => {
    const calls: string[] = [];
    const client: FeedbackClient = {
      rpc: async () => { calls.push('rpc'); return { data: null, error: { code: 'PGRST202', message: 'missing' } }; },
      from: () => ({ insert: async () => { calls.push('legacy'); return { error: null }; } }),
    };
    await expect(submitFeedback(client, 'u1', args, 0)).resolves.toMatchObject({ legacy: true });
    expect(calls).toEqual(['rpc', 'rpc', 'legacy']);
  });
  it('revoked legacy insert gives an honest retry message', async () => {
    const client: FeedbackClient = {
      rpc: async () => ({ data: null, error: { code: 'PGRST202', message: 'missing' } }),
      from: () => ({ insert: async () => ({ error: { code: '42501', message: 'permission denied' } }) }),
    };
    await expect(submitFeedback(client, 'u1', args, 0)).rejects.toThrow(/wait a minute/);
  });
});

const BOOTSTRAP = `
CREATE SCHEMA IF NOT EXISTS auth;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $fn$
  SELECT nullif(current_setting('test.uid', true), '')::uuid; $fn$;
CREATE TABLE public.feedback_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL,
  response text NOT NULL, loads_count int NOT NULL DEFAULT 0,
  category text, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.feedback_responses ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.feedback_responses TO authenticated;
CREATE POLICY "Users can view own feedback" ON public.feedback_responses
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own feedback" ON public.feedback_responses
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE TABLE public.user_capabilities (user_id uuid, capability text, status text);
CREATE TABLE public.profiles (user_id uuid, intended_role text);
CREATE TABLE public.loads (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid);
CREATE TABLE public.recruiter_profiles (id uuid PRIMARY KEY, user_id uuid, company_name text);
CREATE TABLE public.recruiter_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recruiter_id uuid,
  member_user_id uuid, status text, permissions jsonb DEFAULT '{}'::jsonb);
CREATE TABLE public.driver_assistants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), assistant_user_id uuid,
  status text, expires_at timestamptz, invite_email text);
CREATE TABLE public.agency_profiles (id uuid PRIMARY KEY, owner_user_id uuid, name text);
CREATE TABLE public.agency_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), agency_id uuid,
  member_user_id uuid, status text, invite_email text);
`;

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('migration audit fixes (PGlite)', () => {
  let db: PGlite;
  const driver = U(1); const intentOnly = U(2); const owner = U(3);
  const setupOwner = U(4); const dispatcher = U(5); const statusOnly = U(6);
  const safety = U(7); const safetyPay = U(8); const pendingAssistant = U(9);
  const activeAssistant = U(10); const pendingAgency = U(11);
  const multiAgency = U(12); const member = U(13);
  const compA = U(101); const compB = U(102);
  const agency1 = U(201); const agency2 = U(202);

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(BOOTSTRAP);
    const users = [driver, intentOnly, owner, setupOwner, dispatcher, statusOnly,
      safety, safetyPay, pendingAssistant, activeAssistant, pendingAgency,
      multiAgency, member];
    await db.exec(`INSERT INTO auth.users VALUES ${
      users.map((u, i) => `('${u}', 'u${i}@example.com')`).join(',')
    }`);
    await db.exec(`
      INSERT INTO public.user_capabilities VALUES
        ('${driver}', 'driver', 'active'),
        ('${owner}', 'recruiter', 'active'),
        ('${setupOwner}', 'recruiter', 'setup');
      INSERT INTO public.profiles VALUES ('${intentOnly}', 'driver');
      INSERT INTO public.loads (user_id) VALUES ('${intentOnly}');
      INSERT INTO public.recruiter_profiles VALUES
        ('${compA}', '${owner}', 'Carrier A'),
        ('${compB}', '${setupOwner}', 'Carrier B');
      INSERT INTO public.recruiter_members (recruiter_id, member_user_id, status, permissions) VALUES
        ('${compA}', '${dispatcher}', 'active', '{"loads_view":true,"loads_dispatch":true,"loads_update_status":true}'),
        ('${compA}', '${statusOnly}', 'active', '{"loads_view":true,"loads_update_status":true,"settlements_view":true}'),
        ('${compA}', '${safety}', 'active', '{"loads_view":true,"loads_update_status":true}'),
        ('${compA}', '${safetyPay}', 'active', '{"loads_view":true,"loads_update_status":true,"reports_export":true}'),
        ('${compA}', '${member}', 'active', '{"applications_view":true}');
      INSERT INTO public.driver_assistants (assistant_user_id, status, invite_email) VALUES
        (NULL, 'pending', 'u8@example.com'),
        ('${activeAssistant}', 'active', NULL);
      INSERT INTO public.agency_profiles VALUES
        ('${agency1}', '${multiAgency}', 'Agency One'),
        ('${agency2}', '${multiAgency}', 'Agency Two');
      INSERT INTO public.agency_members (agency_id, member_user_id, status, invite_email) VALUES
        ('${agency1}', NULL, 'pending', 'u10@example.com');
      -- Legacy history (before migration timestamp) + deploy-window row.
      INSERT INTO public.feedback_responses (user_id, response, category, created_at) VALUES
        ('${driver}', 'old history', 'suggestion', '2026-12-19T12:00:00Z'),
        ('${driver}', 'deploy window bug', 'bug', '2026-12-20T23:30:00Z');
    `);
    await db.exec(MIGRATION);
  }, 60000);

  const submitAs = async (uid: string, hint: string, workspace: string | null, msg: string) => {
    await db.exec(`SELECT set_config('test.uid', '${uid}', false)`);
    const { rows } = await db.query(
      `SELECT * FROM public.submit_feedback('question', '${msg}', '${hint}', 'web', ${
        workspace ? `'${workspace}'` : 'NULL'
      }, '/x', 'v1', 'desktop', 'key-${msg.replace(/\W/g, '')}', 0)`,
    ) as { rows: any[] };
    const { rows: stored } = await db.query(
      `SELECT source_role, source_company_name, source_workspace_id, source_verified
         FROM public.feedback_responses WHERE id = '${rows[0].id}'`,
    ) as { rows: any[] };
    return stored[0];
  };

  it('deploy-window row is new/unalerted, legacy history is read', async () => {
    const { rows } = await db.query(
      `SELECT f.response, s.status, s.alert_sent_at, s.digest_sent_at
         FROM public.feedback_responses f
         JOIN public.feedback_admin_state s ON s.feedback_id = f.id
        WHERE f.response IN ('old history', 'deploy window bug')
        ORDER BY f.response`,
    ) as { rows: any[] };
    const byMsg = Object.fromEntries(rows.map((r) => [r.response, r]));
    expect(byMsg['old history'].status).toBe('read');
    expect(byMsg['deploy window bug'].status).toBe('new');
    expect(byMsg['deploy window bug'].alert_sent_at).toBeNull();
    expect(byMsg['deploy window bug'].digest_sent_at).toBeNull();
  });

  it('driver: self-declared intent/loads alone do not verify', async () => {
    expect(await submitAs(intentOnly, 'driver', null, 'intent only'))
      .toMatchObject({ source_role: 'unknown', source_verified: false });
    expect(await submitAs(driver, 'driver', null, 'real driver'))
      .toMatchObject({ source_role: 'driver', source_verified: true });
  });

  it('dispatcher requires loads_dispatch; safety requires the distinct preset', async () => {
    expect(await submitAs(dispatcher, 'dispatcher', compA, 'disp ok'))
      .toMatchObject({ source_role: 'dispatcher', source_company_name: 'Carrier A', source_verified: true });
    // Status-only seat is not a dispatcher, and with pay access not safety.
    expect(await submitAs(statusOnly, 'dispatcher', compA, 'status not disp'))
      .toMatchObject({ source_role: 'unknown', source_verified: false });
    expect(await submitAs(statusOnly, 'safety', compA, 'status pay not safety'))
      .toMatchObject({ source_role: 'unknown', source_verified: false });
    expect(await submitAs(safety, 'safety', compA, 'safety ok'))
      .toMatchObject({ source_role: 'safety', source_company_name: 'Carrier A', source_verified: true });
    // Safety shape plus a never-grant is not the safety preset.
    expect(await submitAs(safetyPay, 'safety', compA, 'safety plus export'))
      .toMatchObject({ source_role: 'unknown', source_verified: false });
    // A dispatcher (dispatch grant) is not safety either.
    expect(await submitAs(dispatcher, 'safety', compA, 'disp not safety'))
      .toMatchObject({ source_role: 'unknown', source_verified: false });
  });

  it('recruiter: owner needs active capability; member must name workspace', async () => {
    expect(await submitAs(owner, 'recruiter', null, 'owner recruiter'))
      .toMatchObject({ source_role: 'recruiter', source_company_name: 'Carrier A', source_verified: true });
    expect(await submitAs(setupOwner, 'recruiter', compB, 'setup owner'))
      .toMatchObject({ source_role: 'unknown', source_verified: false });
    expect(await submitAs(member, 'recruiter', null, 'member unnamed'))
      .toMatchObject({ source_role: 'unknown', source_verified: false });
    expect(await submitAs(member, 'recruiter', compA, 'member named'))
      .toMatchObject({ source_role: 'recruiter', source_company_name: 'Carrier A', source_verified: true });
  });

  it('pending invites verify nothing (assistant and agency)', async () => {
    expect(await submitAs(pendingAssistant, 'assistant', null, 'pending assistant'))
      .toMatchObject({ source_role: 'unknown', source_verified: false });
    expect(await submitAs(activeAssistant, 'assistant', null, 'active assistant'))
      .toMatchObject({ source_role: 'assistant', source_verified: true });
    expect(await submitAs(pendingAgency, 'agency', agency1, 'pending agency'))
      .toMatchObject({ source_role: 'unknown', source_verified: false });
  });

  it('ambiguous company: role verified, no arbitrary company attached', async () => {
    const stored = await submitAs(multiAgency, 'agency', null, 'multi agency');
    expect(stored).toMatchObject({
      source_role: 'agency', source_verified: true,
      source_company_name: null, source_workspace_id: null,
    });
    expect(await submitAs(multiAgency, 'agency', agency2, 'named agency'))
      .toMatchObject({ source_role: 'agency', source_company_name: 'Agency Two' });
  });

  it('list RPC: legacy bug/null, escaped search, keyset pagination', async () => {
    await db.exec(`
      INSERT INTO public.feedback_responses
        (id, user_id, response, category, created_at, source_role, source_channel) VALUES
        ('${U(301)}', '${driver}', 'found_bug', NULL, '2026-12-18T10:00:00Z', NULL, NULL),
        ('${U(302)}', '${driver}', '100% broken_now', 'bug', '2026-12-18T11:00:00Z', 'driver', 'web'),
        ('${U(303)}', '${driver}', '1000 brokenXnow', 'suggestion', '2026-12-18T12:00:00Z', 'driver', 'telegram');
      DELETE FROM public.feedback_admin_state WHERE feedback_id = '${U(301)}';
    `);
    const list = async (args: string) => {
      const { rows } = await db.query(
        `SELECT id, category, source_role, status FROM public.list_feedback_admin(${args})`,
      ) as { rows: any[] };
      return rows;
    };
    // Legacy found_bug + NULL role/channel normalized; stateless = new.
    const bugs = await list(`'bug', NULL, 'unknown', 'unknown', 'found_bug', NULL, NULL, 50`);
    expect(bugs).toHaveLength(1);
    expect(bugs[0]).toMatchObject({ id: U(301), category: 'bug', source_role: 'unknown', status: 'new' });
    // Search wildcards are literal: % and _ do not match everything.
    const searched = await list(`NULL, NULL, NULL, NULL, '100% broken_now', NULL, NULL, 50`);
    expect(searched.map((r) => r.id)).toEqual([U(302)]);
    // Keyset pagination over the two 2026-12-18 driver rows.
    const page1 = await list(`NULL, NULL, 'driver', NULL, 'broken', NULL, NULL, 1`);
    expect(page1).toHaveLength(1);
    const { rows: cursorRows } = await db.query(
      `SELECT created_at FROM public.feedback_responses WHERE id = '${page1[0].id}'`,
    ) as { rows: any[] };
    const page2 = await list(
      `NULL, NULL, 'driver', NULL, 'broken', '${new Date(cursorRows[0].created_at).toISOString()}', '${page1[0].id}', 10`,
    );
    expect(page2.map((r) => r.id)).not.toContain(page1[0].id);
    expect(page2.length).toBeGreaterThan(0);
    // Unread includes the stateless legacy row.
    const { rows: unread } = await db.query(
      `SELECT public.feedback_unread_count() AS n`,
    ) as { rows: any[] };
    const { rows: stateNew } = await db.query(
      `SELECT count(*)::int AS n FROM public.feedback_admin_state WHERE status = 'new'`,
    ) as { rows: any[] };
    expect(unread[0].n).toBe(stateNew[0].n + 1);
  });

  it('alert claim enforces the hourly cap atomically', async () => {
    await db.exec(`
      INSERT INTO public.feedback_responses (id, user_id, response, category)
      SELECT ('00000000-0000-4000-8000-' || lpad((400 + g)::text, 12, '0'))::uuid,
             '${driver}', 'cap bug ' || g, 'bug' FROM generate_series(1, 7) g;
      UPDATE public.feedback_admin_state SET alert_sent_at = now()
       WHERE feedback_id IN (SELECT id FROM public.feedback_responses
                              WHERE response LIKE 'cap bug %' ORDER BY response LIMIT 5);
    `);
    const claim = async (id: string) => {
      const { rows } = await db.query(
        `SELECT public.claim_feedback_alert('${id}', 5) AS r`,
      ) as { rows: any[] };
      return rows[0].r;
    };
    expect(await claim(U(406))).toBe('cap');
    expect(await claim(U(401))).toBe('already_alerted');
    await db.exec(
      `UPDATE public.feedback_admin_state SET alert_sent_at = now() - interval '2 hours' WHERE alert_sent_at IS NOT NULL`,
    );
    expect(await claim(U(406))).toBe('claimed');
    expect(await claim(U(406))).toBe('already_alerted');
  });
});
