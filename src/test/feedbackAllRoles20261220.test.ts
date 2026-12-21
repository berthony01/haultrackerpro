// @vitest-environment node
/* eslint-disable @typescript-eslint/no-explicit-any -- PGlite rows are untyped */
/**
 * Feedback for all roles (Dec 20, 2026): unit helpers, workspace coverage,
 * admin/email wiring, and a PGlite proof of the real migration + RPC.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import {
  deviceClass, inferFeedbackSource, sanitizeFeedbackPage, submitFeedback,
  type FeedbackClient,
} from '@/lib/feedback';
import { adminActionAllowed } from '@/lib/lockedBatchC';

const read = (p: string) => fs.readFileSync(p, 'utf8');
const MIGRATION = read('supabase/migrations/20261220220000_feedback_all_roles.sql');

describe('feedback helpers', () => {
  it('device class is coarse, never a raw user agent', () => {
    expect(deviceClass('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toBe('phone-ios');
    expect(deviceClass('Mozilla/5.0 (Linux; Android 14; Pixel) Mobile')).toBe('phone-android');
    expect(deviceClass('Mozilla/5.0 (Windows NT 10.0)')).toBe('desktop');
    expect(deviceClass('TelegramBot')).toBe('telegram-webview');
  });
  it('page sanitizer keeps sub-page params and strips tokens/emails', () => {
    expect(sanitizeFeedbackPage('/dashboard', '?page=settings&token=secret123')).toBe('/dashboard?page=settings');
    expect(sanitizeFeedbackPage('/dispatch', '?connectEmail=a@b.com&tab=loads')).toBe('/dispatch?tab=loads');
    expect(sanitizeFeedbackPage('/telegram', '?view=more#x')).toBe('/telegram?view=more');
  });
  it('infers workspace from route, telegram as channel', () => {
    expect(inferFeedbackSource('/dispatch')).toEqual({ role: 'dispatcher' });
    expect(inferFeedbackSource('/safety')).toEqual({ role: 'safety' });
    expect(inferFeedbackSource('/telegram')).toEqual({ role: 'driver', channel: 'telegram' });
  });
  it('submit uses RPC, falls back to legacy insert only when RPC is missing', async () => {
    const calls: string[] = [];
    const okClient: FeedbackClient = {
      rpc: async () => { calls.push('rpc'); return { data: [{ id: 'x', duplicate: false }], error: null }; },
      from: () => ({ insert: async () => { calls.push('insert'); return { error: null }; } }),
    };
    const args = {
      category: 'bug', message: 'broken', source: { role: 'driver' as const },
      page: '/dashboard', appVersion: 'abc', device: 'desktop', idempotencyKey: 'k1',
    };
    await expect(submitFeedback(okClient, 'u1', args)).resolves.toMatchObject({ id: 'x', legacy: false });
    expect(calls).toEqual(['rpc']);

    const missingClient: FeedbackClient = {
      rpc: async () => { calls.push('rpc'); return { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } }; },
      from: () => ({ insert: async () => { calls.push('legacy'); return { error: null }; } }),
    };
    await expect(submitFeedback(missingClient, 'u1', args)).resolves.toMatchObject({ legacy: true });
    expect(calls).toEqual(['rpc', 'rpc', 'rpc', 'legacy']);

    const failingClient: FeedbackClient = {
      rpc: async () => ({ data: null, error: { message: 'Too many feedback messages' } }),
      from: () => ({ insert: async () => ({ error: null }) }),
    };
    await expect(submitFeedback(failingClient, 'u1', args)).rejects.toThrow('Too many');
  });
});

describe('workspace coverage + admin/email wiring', () => {
  it('every workspace mounts the feedback door with its role', () => {
    const expectations: [string, string][] = [
      ['src/pages/Index.tsx', "isActingAsAssistant ? 'assistant' : isRecruiterView ? 'recruiter' : 'driver'"],
      ['src/pages/Index.tsx', 'selectedStaffWorkspace?.recruiterId'], 
      ['src/pages/DispatchDashboard.tsx', "role: 'dispatcher'"],
      ['src/pages/SafetyDashboard.tsx', "role: 'safety'"],
      ['src/pages/AssistantDashboard.tsx', "role: 'assistant'"],
      ['src/pages/AgencyDashboard.tsx', "role: 'agency'"],
      ['src/components/telegram/DriverMiniAppWorkspace.tsx', "role: 'driver', channel: 'telegram'"],
      ['src/components/telegram/AssistantMiniAppWorkspace.tsx', "role: 'assistant', channel: 'telegram'"],
      ['src/components/telegram/MiniAppWorkspace.tsx', "channel: 'telegram'"],
      ['src/components/SettingsView.tsx', "source={{ role: 'driver' }}"],
      ['src/components/opportunities/recruiter/RecruiterSettingsView.tsx', "role: 'recruiter'"],
    ];
    for (const [file, needle] of expectations) {
      expect(read(file), file).toContain(needle);
      expect(read(file), file).toMatch(/FeedbackButton|SendFeedbackModal/);
    }
  });
  it('modal shows source before send and defers screenshots honestly', () => {
    const modal = read('src/components/SendFeedbackModal.tsx');
    for (const text of ['Sent from', 'Reply email', 'App version', 'Device',
      'Screenshot attachments are not available yet', 'No pay, load, or private record data']) {
      expect(modal).toContain(text);
    }
    for (const cat of ['bug', 'suggestion', 'question', 'billing', 'other']) {
      expect(read('src/lib/feedback.ts')).toContain(`'${cat}'`);
    }
  });
  it('admin scopes: read/status/notes support, reply moderator, reveal super', () => {
    expect(adminActionAllowed('support', 'list-feedback')).toBe(true);
    expect(adminActionAllowed('support', 'update-feedback')).toBe(true);
    expect(adminActionAllowed('support', 'reply-feedback')).toBe(false);
    expect(adminActionAllowed('moderator', 'reply-feedback')).toBe(true);
    expect(adminActionAllowed('moderator', 'reveal-feedback-contact')).toBe(false);
    expect(adminActionAllowed('super', 'reveal-feedback-contact')).toBe(true);
    const api = read('supabase/functions/admin-api/index.ts');
    expect(api).toContain('"reply-feedback": "moderator"');
    expect(api).toContain('"reveal-feedback-contact": "super"');
    expect(api).toContain('next_cursor');
    expect(api).toContain('unread_count');
  });
  it('alert is minimal, internal-only templates, digest cron present', () => {
    const tpl = read('supabase/functions/_shared/transactional-email-templates/feedback.tsx');
    expect(tpl).toContain("to: SUPPORT_EMAIL");
    expect(tpl).not.toContain('replyText: row');
    const send = read('supabase/functions/send-transactional-email/index.ts');
    expect(send).toContain('INTERNAL_ONLY_TEMPLATES');
    const notify = read('supabase/functions/feedback-notify/index.ts');
    expect(notify).toContain('ALERT_CAP_PER_HOUR');
    expect(notify).toContain('claim_feedback_alert');
    // Message body is never emailed: only legacy-category detection reads it.
    expect(notify).not.toContain('response: row');
    expect(notify).not.toContain('r.response ??');
    expect(MIGRATION).toContain('feedback_daily_digest');
    expect(MIGRATION).toContain('feedback_admin_state');
    expect(MIGRATION.split('CREATE TABLE IF NOT EXISTS public.feedback_admin_state')[0]).not.toMatch(/admin_notes|admin_reply/);
  });
  it('screenshot deferral is explicit everywhere and no upload exists', () => {
    const modal = read('src/components/SendFeedbackModal.tsx');
    expect(modal).toContain('Screenshot attachments are not available yet');
    expect(modal).not.toMatch(/type="file"|accept="image/);
    expect(read('src/pages/Privacy.tsx')).toContain('screenshot attachments are not available');
    expect(read('src/pages/HowToUseHaulTrackerPro.tsx'))
      .toContain('Screenshots are not available yet');
  });
  it('guide and docs no longer send other roles to email only', () => {
    const docs = read('src/lib/docs/docsArticles.ts');
    expect(docs).not.toContain('safety-only users should use /contact');
    expect(docs).toContain('Screenshot attachments are not available yet');
    const guide = read('src/pages/HowToUseHaulTrackerPro.tsx');
    expect(guide).toContain('id="feedback"');
    expect(guide).toContain('Screenshots are not available yet');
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

describe('migration + submit_feedback RPC (PGlite)', () => {
  let db: PGlite;
  const driver = '11111111-1111-1111-1111-111111111111';
  const dispatcher = '22222222-2222-2222-2222-222222222222';
  const outsider = '33333333-3333-3333-3333-333333333333';
  const company = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

  beforeAll(async () => {
    db = new PGlite();
    await db.exec(BOOTSTRAP);
    await db.exec(`
      INSERT INTO auth.users VALUES
        ('${driver}', 'Driver@Example.com'),
        ('${dispatcher}', 'dispatch@example.com'),
        ('${outsider}', 'out@example.com');
      INSERT INTO public.user_capabilities VALUES ('${driver}', 'driver', 'active');
      INSERT INTO public.recruiter_profiles VALUES
        ('${company}', '${outsider}', 'Example Carrier');
      INSERT INTO public.recruiter_members (recruiter_id, member_user_id, status, permissions)
        VALUES ('${company}', '${dispatcher}', 'active', '{"loads_dispatch": true}'::jsonb);
      INSERT INTO public.feedback_responses (user_id, response, category, created_at)
        VALUES ('${driver}', 'found_bug', NULL, '2026-12-19T12:00:00Z'),
               ('${driver}', 'old note', 'suggestion', '2026-12-19T12:00:00Z');
    `);
    await db.exec(MIGRATION);
  }, 60000);

  const asUser = async (uid: string) => {
    await db.exec(`SELECT set_config('test.uid', '${uid}', false)`);
  };
  const submit = (args: string) =>
    db.query(`SELECT * FROM public.submit_feedback(${args})`);

  it('legacy rows are read (no unread flood), found_bug unified, never alerted', async () => {
    const { rows } = await db.query(
      `SELECT f.category, s.status, s.alert_sent_at IS NOT NULL AS alerted,
              s.digest_sent_at IS NOT NULL AS digested
         FROM public.feedback_responses f
         JOIN public.feedback_admin_state s ON s.feedback_id = f.id
        ORDER BY f.response`,
    ) as { rows: any[] };
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.status === 'read' && r.alerted && r.digested)).toBe(true);
    expect(rows.map((r) => r.category).sort()).toEqual(['bug', 'suggestion']);
  });

  it('driver submit is server-verified with reply email and new admin state', async () => {
    await asUser(driver);
    const { rows } = await submit(
      `'bug', 'TEST driver bug', 'driver', 'web', NULL, '/dashboard?page=settings&token=x', 'abc123', 'phone-ios', 'key-driver-1', 0`,
    ) as { rows: any[] };
    expect(rows[0].duplicate).toBe(false);
    const { rows: stored } = await db.query(
      `SELECT f.source_role, f.source_channel, f.source_page, f.reply_email,
              f.source_verified, s.status
         FROM public.feedback_responses f
         JOIN public.feedback_admin_state s ON s.feedback_id = f.id
        WHERE f.id = '${rows[0].id}'`,
    ) as { rows: any[] };
    expect(stored[0]).toMatchObject({
      source_role: 'driver', source_channel: 'web',
      source_page: '/dashboard?page=settings',
      reply_email: 'driver@example.com', source_verified: true, status: 'new',
    });
  });

  it('idempotency and exact-duplicate dedupe return the original row', async () => {
    await asUser(driver);
    const again = await submit(
      `'bug', 'TEST driver bug', 'driver', 'web', NULL, '/dashboard', 'abc', 'desktop', 'key-driver-1', 0`,
    ) as { rows: any[] };
    expect(again.rows[0].duplicate).toBe(true);
    const dupe = await submit(
      `'bug', 'TEST driver bug', 'driver', 'web', NULL, '/dashboard', 'abc', 'desktop', 'other-key', 0`,
    ) as { rows: any[] };
    expect(dupe.rows[0].duplicate).toBe(true);
    expect(dupe.rows[0].id).toBe(again.rows[0].id);
  });

  it('dispatcher role and company are derived from membership, not typed', async () => {
    await asUser(dispatcher);
    const { rows } = await submit(
      `'question', 'TEST dispatch q', 'dispatcher', 'telegram', '${company}', '/telegram?view=dispatch', 'v1', 'telegram-webview', 'key-disp-1', 0`,
    ) as { rows: any[] };
    const { rows: stored } = await db.query(
      `SELECT source_role, source_channel, source_company_name, source_verified
         FROM public.feedback_responses WHERE id = '${rows[0].id}'`,
    ) as { rows: any[] };
    expect(stored[0]).toMatchObject({
      source_role: 'dispatcher', source_channel: 'telegram',
      source_company_name: 'Example Carrier', source_verified: true,
    });
  });

  it('spoofed workspace hint is stored unknown and unverified', async () => {
    await asUser(outsider);
    const { rows } = await submit(
      `'suggestion', 'TEST spoof', 'agency', 'web', '${company}', '/agency', 'v1', 'desktop', 'key-out-1', 0`,
    ) as { rows: any[] };
    const { rows: stored } = await db.query(
      `SELECT source_role, source_company_name, source_verified
         FROM public.feedback_responses WHERE id = '${rows[0].id}'`,
    ) as { rows: any[] };
    expect(stored[0]).toMatchObject({
      source_role: 'unknown', source_company_name: null, source_verified: false,
    });
  });

  it('category and length are enforced', async () => {
    await asUser(driver);
    await expect(submit(`'nope', 'x', 'driver'`)).rejects.toThrow();
    await expect(submit(`'bug', '${'x'.repeat(1001)}', 'driver'`)).rejects.toThrow();
    await expect(submit(`'bug', '   ', 'driver'`)).rejects.toThrow();
  });

  it('direct insert is revoked and admin state is not user-readable', async () => {
    await asUser(driver);
    await db.exec(`SET ROLE authenticated`);
    try {
      await expect(db.query(
        `INSERT INTO public.feedback_responses (user_id, response) VALUES ('${driver}', 'direct')`,
      )).rejects.toThrow();
      await expect(db.query(`SELECT * FROM public.feedback_admin_state`)).rejects.toThrow();
      const own = await db.query(
        `SELECT count(*)::int AS n FROM public.feedback_responses`,
      ) as { rows: any[] };
      expect(own.rows[0].n).toBeGreaterThan(0);
    } finally {
      await db.exec(`RESET ROLE`);
    }
  });

  it('rate limit blocks the 11th submission in an hour', async () => {
    const spammer = '44444444-4444-4444-4444-444444444444';
    await db.exec(`
      INSERT INTO auth.users VALUES ('${spammer}', 'spam@example.com');
      INSERT INTO public.user_capabilities VALUES ('${spammer}', 'driver', 'active');
      INSERT INTO public.feedback_responses (user_id, response, category)
      SELECT '${spammer}', 'row ' || g, 'other' FROM generate_series(1, 10) g;
    `);
    await asUser(spammer);
    await expect(submit(`'other', 'one more', 'driver'`)).rejects.toThrow(/Too many/);
  });
});
