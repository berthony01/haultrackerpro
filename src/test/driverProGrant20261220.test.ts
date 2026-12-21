// @vitest-environment node
/**
 * Existing-driver free Driver Pro month (Dec 20, 2026).
 * Pure client-state rules + PGlite runtime proof of the real migration:
 * cohort snapshot boundaries, test/owner/paid/trial exclusion, claim,
 * idempotency, expiry to Free, subscribe-during-grant guard, and
 * no-stacking with the 7-day driver trial in both directions.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import {
  grantBlocksDriverTrial,
  grantDisplayState,
  grantIsActive,
  grantIsClaimable,
  plainGrantError,
  subscriptionBlocksGrantClaim,
  type DriverProGrant,
} from '@/lib/driverProGrant';

const MIGRATION_SQL = fs.readFileSync(
  fileURLToPath(
    new URL(
      '../../supabase/migrations/20261220230000_existing_driver_pro_month.sql',
      import.meta.url,
    ),
  ),
  'utf8',
);

const FIX_MIGRATION_SQL = fs.readFileSync(
  fileURLToPath(
    new URL(
      '../../supabase/migrations/20261221030000_driver_pro_grant_audit_fixes.sql',
      import.meta.url,
    ),
  ),
  'utf8',
);

const base: DriverProGrant = {
  user_id: 'u1',
  campaign: 'existing_driver_20261220',
  status: 'available',
  claim_deadline: '2027-03-20T21:09:00Z',
  claimed_at: null,
  starts_at: null,
  ends_at: null,
};
const NOW = Date.parse('2026-12-21T00:00:00Z');

describe('driverProGrant client rules', () => {
  it('claimable only while available and inside the claim window', () => {
    expect(grantIsClaimable(base, NOW)).toBe(true);
    expect(grantIsClaimable(base, Date.parse('2027-03-20T21:09:01Z'))).toBe(false);
    expect(grantIsClaimable({ ...base, status: 'lapsed' }, NOW)).toBe(false);
    expect(grantIsClaimable(null, NOW)).toBe(false);
  });
  it('active only before ends_at', () => {
    const active = { ...base, status: 'active' as const, ends_at: '2027-01-20T00:00:00Z' };
    expect(grantIsActive(active, NOW)).toBe(true);
    expect(grantIsActive(active, Date.parse('2027-01-20T00:00:01Z'))).toBe(false);
  });
  it('blocks the 7-day trial except when lapsed unclaimed or absent', () => {
    expect(grantBlocksDriverTrial(base, NOW)).toBe(true);
    expect(grantBlocksDriverTrial({ ...base, status: 'active' }, NOW)).toBe(true);
    expect(grantBlocksDriverTrial({ ...base, status: 'expired' }, NOW)).toBe(true);
    expect(grantBlocksDriverTrial({ ...base, status: 'converted' }, NOW)).toBe(true);
    expect(grantBlocksDriverTrial({ ...base, status: 'lapsed' }, NOW)).toBe(false);
    expect(grantBlocksDriverTrial(null, NOW)).toBe(false);
  });
  it('D-1: display state hides the claim offer from already-Pro holders', () => {
    const free = { planKey: 'free', status: 'free', currentPeriodEnd: null, isLoading: false };
    expect(grantDisplayState(base, free, NOW)).toBe('claim');
    expect(grantDisplayState(base, { ...free, planKey: 'pro_monthly', status: 'active' }, NOW)).toBeNull();
    expect(grantDisplayState(base, { ...free, planKey: 'pro_yearly', status: 'past_due' }, NOW)).toBeNull();
    expect(grantDisplayState(base, { ...free, isLoading: true }, NOW)).toBeNull();
    expect(subscriptionBlocksGrantClaim({ planKey: 'pro_monthly', status: 'active' })).toBe(true);
    expect(subscriptionBlocksGrantClaim(free)).toBe(false);
  });
  it('D-2: display state never calls the month active without the grant row behind it', () => {
    const active = { ...base, status: 'active' as const, ends_at: '2027-01-20T00:00:00Z' };
    const grantRow = { planKey: 'pro_monthly', status: 'trialing', currentPeriodEnd: '2027-01-20T00:00:00Z', isLoading: false };
    expect(grantDisplayState(active, grantRow, NOW)).toBe('active');
    // Subscribe then cancel inside the window.
    expect(grantDisplayState(active, { planKey: 'free', status: 'canceled', currentPeriodEnd: null, isLoading: false }, NOW)).toBeNull();
    // Paid wins.
    expect(grantDisplayState(active, { ...grantRow, status: 'active' }, NOW)).toBeNull();
    // A different preview end is not the grant row.
    expect(grantDisplayState(active, { ...grantRow, currentPeriodEnd: '2026-12-28T00:00:00Z' }, NOW)).toBeNull();
  });
  it('D-5: public copy carries the active-account and trial-ever qualifiers', () => {
    const read = (rel: string) =>
      fs.readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
    for (const rel of ['../pages/FAQ.tsx', '../pages/Pricing.tsx', '../pages/HowToUseHaulTrackerPro.tsx', '../lib/docs/docsArticles.ts']) {
      const text = read(rel).replace(/\s+/g, ' ');
      expect(text, rel).toContain('active before');
      expect(text, rel).toMatch(/not already on Pro/);
      expect(text, rel).toMatch(/7-day Driver Pro trial/);
    }
  });
  it('plain errors never leak server codes', () => {
    expect(plainGrantError(new Error('grant_claim_window_closed'))).toContain('claim window');
    expect(plainGrantError(new Error('weird'))).not.toContain('weird');
  });
});

// ---------------------------------------------------------------------
interface AnyPGlite {
  exec(sql: string): Promise<unknown>;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<{ rows: T[] }>;
}

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
// 1 eligible, 2 at cutoff, 3 after cutoff, 4 test email, 5 admin,
// 6 paid pro, 7 trial used, 8 no driver capability, 9 qa fixture,
// 10 profiles pro override, 11 eligible (subscribe-during-grant),
// 12 eligible (lapse then trial), 13 test display name, 14 past_due
const BOOTSTRAP = `
CREATE SCHEMA IF NOT EXISTS auth;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $$;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, created_at timestamptz NOT NULL);
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE TABLE public.profiles (user_id uuid PRIMARY KEY, display_name text, subscription_status text DEFAULT 'free');
CREATE TABLE public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL UNIQUE,
  stripe_customer_id text, stripe_subscription_id text, stripe_price_id text,
  plan_key text NOT NULL DEFAULT 'free', status text NOT NULL DEFAULT 'free',
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  current_period_start timestamptz, current_period_end timestamptz,
  trial_start timestamptz, trial_end timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.user_capabilities (user_id uuid, capability text, status text, PRIMARY KEY(user_id, capability));
CREATE TABLE public.admin_users (user_id uuid PRIMARY KEY, role text);
CREATE TABLE public.qa_fixture_roots (root_kind text, root_id uuid, active boolean);
CREATE TABLE public.plan_trials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, family text NOT NULL,
  plan_key text NOT NULL, status text NOT NULL DEFAULT 'active',
  started_at timestamptz NOT NULL DEFAULT now(), ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id, family));
CREATE TABLE public.recruiter_profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, status text);
CREATE TABLE public.recruiter_billing_profiles (
  recruiter_id uuid PRIMARY KEY, user_id uuid, plan text, status text,
  active_opportunity_limit int, current_period_end timestamptz, stripe_subscription_id text);
CREATE TABLE public.agency_profiles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_user_id uuid, status text);
CREATE TABLE public.agency_entitlements (
  agency_id uuid PRIMARY KEY, plan_key text, status text, source text,
  active_client_limit int, member_limit int, service_package_limit int,
  current_period_end timestamptz, stripe_subscription_id text);
CREATE OR REPLACE FUNCTION public.expire_my_plan_trials() RETURNS void
LANGUAGE plpgsql AS $$ BEGIN END $$;
-- Production driver_has_active_pro shape (admin OR active OR trialing future).
CREATE OR REPLACE FUNCTION public.driver_has_active_pro(_driver uuid) RETURNS boolean
LANGUAGE sql STABLE AS $$
  SELECT _driver IS NOT NULL AND (
    EXISTS (SELECT 1 FROM public.admin_users a WHERE a.user_id=_driver)
    OR EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id=_driver
      AND s.plan_key IN ('pro_monthly','pro_yearly')
      AND (s.status='active' OR (s.status='trialing' AND s.trial_end>now()))))
$$;
`;

function seedSql(): string {
  const before = "'2026-12-20T21:08:59Z'"; // 1s before cutoff
  const rows: string[] = [];
  const user = (n: number, email: string, created: string, name = 'Real Driver') => {
    rows.push(`INSERT INTO auth.users VALUES ('${U(n)}','${email}',${created});`);
    rows.push(`INSERT INTO public.profiles VALUES ('${U(n)}','${name}','free');`);
    rows.push(`INSERT INTO public.subscriptions(user_id) VALUES ('${U(n)}');`);
    rows.push(`INSERT INTO public.user_capabilities VALUES ('${U(n)}','driver','active');`);
  };
  user(1, 'driver1@example.com', before);
  user(2, 'driver2@example.com', "'2026-12-20T21:09:00Z'"); // exactly at cutoff
  user(3, 'driver3@example.com', "'2026-12-20T21:09:01Z'"); // 1s after
  user(4, 'berthonyxyz+htp-driver@example.com', before);
  user(5, 'owner@example.com', before);
  rows.push(`INSERT INTO public.admin_users VALUES ('${U(5)}','super_admin');`);
  user(6, 'paid@example.com', before);
  rows.push(`UPDATE public.subscriptions SET plan_key='pro_monthly',status='active',stripe_customer_id='cus_6',stripe_subscription_id='sub_6' WHERE user_id='${U(6)}';`);
  user(7, 'trialed@example.com', before);
  rows.push(`INSERT INTO public.plan_trials(user_id,family,plan_key,status,ends_at) VALUES ('${U(7)}','driver','pro_monthly','expired',now()-interval '1 day');`);
  user(8, 'recruiter@example.com', before);
  rows.push(`UPDATE public.user_capabilities SET status='setup' WHERE user_id='${U(8)}';`);
  user(9, 'fixture@example.com', before);
  rows.push(`INSERT INTO public.qa_fixture_roots VALUES ('user','${U(9)}',true);`);
  user(10, 'override@example.com', before);
  rows.push(`UPDATE public.profiles SET subscription_status='pro' WHERE user_id='${U(10)}';`);
  user(11, 'subscriber@example.com', before);
  user(12, 'lapser@example.com', before);
  user(13, 'someone@example.com', before, 'TEST Driver');
  user(14, 'pastdue@example.com', before);
  rows.push(`UPDATE public.subscriptions SET plan_key='pro_yearly',status='past_due',stripe_subscription_id='sub_14' WHERE user_id='${U(14)}';`);
  return rows.join('\n');
}

describe('existing driver pro month migration (PGlite)', () => {
  let db: AnyPGlite;
  const asUser = async (n: number) =>
    db.exec(`SELECT set_config('request.jwt.claim.sub','${U(n)}',false);`);
  const one = async <T = Record<string, unknown>>(sql: string) =>
    (await db.query<T>(sql)).rows[0];

  beforeAll(async () => {
    db = new PGlite() as unknown as AnyPGlite;
    await db.exec(BOOTSTRAP);
    await db.exec(seedSql());
    await db.exec(MIGRATION_SQL);
  }, 240000);

  it('snapshot: only pre-cutoff eligible drivers get a grant row', async () => {
    const rows = (await db.query<{ user_id: string }>(
      'SELECT user_id FROM public.driver_pro_grants ORDER BY user_id',
    )).rows.map((r) => r.user_id);
    expect(rows).toEqual([U(1), U(11), U(12)]);
  });

  it('snapshot is idempotent on re-run', async () => {
    await db.exec(MIGRATION_SQL);
    const c = await one<{ n: number }>('SELECT count(*)::int n FROM public.driver_pro_grants');
    expect(c.n).toBe(3);
  });

  it('claim starts 30 days of Pro, no card shape, profiles mirror untouched', async () => {
    await asUser(1);
    const g = await one<{ status: string; days: number }>(
      `SELECT status, extract(epoch FROM (ends_at-starts_at))/86400 AS days FROM public.claim_my_driver_pro_grant()`,
    );
    expect(g.status).toBe('active');
    expect(Number(g.days)).toBe(30);
    const s = await one<{ plan_key: string; status: string; stripe_subscription_id: string | null }>(
      `SELECT plan_key,status,stripe_subscription_id FROM public.subscriptions WHERE user_id='${U(1)}'`,
    );
    expect(s).toMatchObject({ plan_key: 'pro_monthly', status: 'trialing', stripe_subscription_id: null });
    const p = await one<{ subscription_status: string }>(
      `SELECT subscription_status FROM public.profiles WHERE user_id='${U(1)}'`,
    );
    expect(p.subscription_status).toBe('free');
    const pro = await one<{ v: boolean }>(`SELECT public.driver_has_active_pro('${U(1)}') v`);
    expect(pro.v).toBe(true);
  });

  it('double claim is rejected and end date does not move', async () => {
    await asUser(1);
    const before = await one<{ ends_at: string }>(
      `SELECT ends_at FROM public.driver_pro_grants WHERE user_id='${U(1)}'`,
    );
    await expect(db.query('SELECT * FROM public.claim_my_driver_pro_grant()')).rejects.toThrow(
      /grant_already_claimed/,
    );
    const after = await one<{ ends_at: string }>(
      `SELECT ends_at FROM public.driver_pro_grants WHERE user_id='${U(1)}'`,
    );
    expect(String(after.ends_at)).toBe(String(before.ends_at));
  });

  it('grant holder cannot start the 7-day driver trial (no stacking)', async () => {
    await asUser(1);
    await expect(db.query(`SELECT * FROM public.start_my_plan_trial('driver')`)).rejects.toThrow(
      /driver_pro_grant_blocks_trial/,
    );
    // Recruiter trial path is not blocked by the driver grant.
    await expect(db.query(`SELECT * FROM public.start_my_plan_trial('recruiter')`)).rejects.toThrow(
      /complete_recruiter_profile_first/,
    );
  });

  it('expiry returns the driver to Free and trial stays blocked after use', async () => {
    await db.exec(
      `UPDATE public.driver_pro_grants SET ends_at=now()-interval '1 hour' WHERE user_id='${U(1)}';
       UPDATE public.subscriptions SET trial_end=now()-interval '1 hour', current_period_end=now()-interval '1 hour' WHERE user_id='${U(1)}';`,
    );
    await asUser(1);
    const rows = (await db.query<{ status: string }>('SELECT status FROM public.get_my_driver_pro_grant()')).rows;
    expect(rows[0].status).toBe('expired');
    const s = await one<{ plan_key: string; status: string; trial_end: string | null }>(
      `SELECT plan_key,status,trial_end FROM public.subscriptions WHERE user_id='${U(1)}'`,
    );
    expect(s).toMatchObject({ plan_key: 'free', status: 'free', trial_end: null });
    const pro = await one<{ v: boolean }>(`SELECT public.driver_has_active_pro('${U(1)}') v`);
    expect(pro.v).toBe(false);
    await expect(db.query(`SELECT * FROM public.start_my_plan_trial('driver')`)).rejects.toThrow(
      /driver_pro_grant_blocks_trial/,
    );
    await expect(db.query('SELECT * FROM public.claim_my_driver_pro_grant()')).rejects.toThrow(
      /grant_already_used/,
    );
  });

  it('subscribing during grant: paid wins, expiry never downgrades', async () => {
    await asUser(11);
    await db.query('SELECT * FROM public.claim_my_driver_pro_grant()');
    // Stripe webhook shape on subscribe.
    await db.exec(
      `UPDATE public.subscriptions SET status='active', stripe_customer_id='cus_11',
       stripe_subscription_id='sub_11', current_period_end=now()+interval '30 days'
       WHERE user_id='${U(11)}';
       UPDATE public.driver_pro_grants SET ends_at=now()-interval '1 hour' WHERE user_id='${U(11)}';`,
    );
    const rows = (await db.query<{ status: string }>('SELECT status FROM public.get_my_driver_pro_grant()')).rows;
    expect(rows[0].status).toBe('converted');
    const s = await one<{ status: string; stripe_subscription_id: string }>(
      `SELECT status,stripe_subscription_id FROM public.subscriptions WHERE user_id='${U(11)}'`,
    );
    expect(s).toMatchObject({ status: 'active', stripe_subscription_id: 'sub_11' });
    const pro = await one<{ v: boolean }>(`SELECT public.driver_has_active_pro('${U(11)}') v`);
    expect(pro.v).toBe(true);
  });

  it('unclaimed grant lapses at deadline and frees the 7-day trial', async () => {
    await db.exec(
      `UPDATE public.driver_pro_grants SET claim_deadline=now()-interval '1 hour' WHERE user_id='${U(12)}';`,
    );
    await asUser(12);
    await expect(db.query('SELECT * FROM public.claim_my_driver_pro_grant()')).rejects.toThrow(
      /grant_claim_window_closed/,
    );
    await db.query('SELECT status FROM public.get_my_driver_pro_grant()');
    const g = await one<{ status: string }>(
      `SELECT status FROM public.driver_pro_grants WHERE user_id='${U(12)}'`,
    );
    expect(g.status).toBe('lapsed');
    const t = await one<{ family: string; status: string }>(
      `SELECT family,status FROM public.start_my_plan_trial('driver')`,
    );
    expect(t).toMatchObject({ family: 'driver', status: 'active' });
  });

  it('ineligible and paid accounts have no claim path and paid rows untouched', async () => {
    for (const n of [2, 3, 4, 5, 6, 7, 9, 10, 13, 14]) {
      await asUser(n);
      await expect(db.query('SELECT * FROM public.claim_my_driver_pro_grant()')).rejects.toThrow(
        /grant_not_available/,
      );
    }
    const s = await one<{ status: string; stripe_subscription_id: string }>(
      `SELECT status,stripe_subscription_id FROM public.subscriptions WHERE user_id='${U(6)}'`,
    );
    expect(s).toMatchObject({ status: 'active', stripe_subscription_id: 'sub_6' });
  });
});

describe('driver pro grant audit fix migration D-2/D-3/D-4 (PGlite)', () => {
  let db: AnyPGlite;
  const asUser = async (n: number) =>
    db.exec(`SELECT set_config('request.jwt.claim.sub','${U(n)}',false);`);
  const one = async <T = Record<string, unknown>>(sql: string) =>
    (await db.query<T>(sql)).rows[0];

  beforeAll(async () => {
    db = new PGlite() as unknown as AnyPGlite;
    await db.exec(BOOTSTRAP);
    await db.exec(seedSql());
    // Extra eligible holders for the fix scenarios.
    for (const n of [15, 16]) {
      await db.exec(
        `INSERT INTO auth.users VALUES ('${U(n)}','driver${n}@example.com','2026-12-20T21:08:59Z');
         INSERT INTO public.profiles VALUES ('${U(n)}','Real Driver','free');
         INSERT INTO public.subscriptions(user_id) VALUES ('${U(n)}');
         INSERT INTO public.user_capabilities VALUES ('${U(n)}','driver','active');`,
      );
    }
    await db.exec(MIGRATION_SQL);
    // Simulate the live Supabase default privileges the audit found (D-4).
    await db.exec('GRANT ALL ON public.driver_pro_grants TO authenticated;');
    await db.exec(FIX_MIGRATION_SQL);
  }, 240000);

  it('fix migration contains no snapshot insert', () => {
    expect(FIX_MIGRATION_SQL).not.toContain('INSERT INTO public.driver_pro_grants');
    expect(FIX_MIGRATION_SQL).not.toContain('auth.users');
  });

  it('D-4: authenticated keeps SELECT only on driver_pro_grants', async () => {
    const row = await one<Record<string, boolean>>(
      `SELECT has_table_privilege('authenticated','public.driver_pro_grants','SELECT') AS sel,
              has_table_privilege('authenticated','public.driver_pro_grants','INSERT') AS ins,
              has_table_privilege('authenticated','public.driver_pro_grants','UPDATE') AS upd,
              has_table_privilege('authenticated','public.driver_pro_grants','DELETE') AS del,
              has_table_privilege('authenticated','public.driver_pro_grants','TRUNCATE') AS tru,
              has_table_privilege('authenticated','public.driver_pro_grants','REFERENCES') AS ref,
              has_table_privilege('authenticated','public.driver_pro_grants','TRIGGER') AS trg,
              has_table_privilege('anon','public.driver_pro_grants','SELECT') AS anon_sel`,
    );
    expect(row).toEqual({
      sel: true, ins: false, upd: false, del: false,
      tru: false, ref: false, trg: false, anon_sel: false,
    });
  });

  it('D-2 persona 12: subscribe then cancel inside the window settles converted', async () => {
    await asUser(1);
    await db.query('SELECT * FROM public.claim_my_driver_pro_grant()');
    // Subscribe and cancel both land via webhook; no app load in between,
    // grant ends_at still weeks in the future.
    await db.exec(
      `UPDATE public.subscriptions SET plan_key='free', status='canceled',
       stripe_customer_id='cus_1', stripe_subscription_id='sub_1',
       trial_start=NULL, trial_end=NULL, current_period_end=NULL
       WHERE user_id='${U(1)}';`,
    );
    const rows = (await db.query<{ status: string }>(
      'SELECT status FROM public.get_my_driver_pro_grant()',
    )).rows;
    expect(rows[0].status).toBe('converted');
    const pro = await one<{ v: boolean }>(`SELECT public.driver_has_active_pro('${U(1)}') v`);
    expect(pro.v).toBe(false);
    // Subscription row untouched by the settle; trial stays blocked
    // (converted grant, no stacking), it does not silently resume.
    const s = await one<{ status: string; stripe_subscription_id: string }>(
      `SELECT status,stripe_subscription_id FROM public.subscriptions WHERE user_id='${U(1)}'`,
    );
    expect(s).toMatchObject({ status: 'canceled', stripe_subscription_id: 'sub_1' });
    await expect(db.query(`SELECT * FROM public.start_my_plan_trial('driver')`)).rejects.toThrow(
      /driver_pro_grant_blocks_trial/,
    );
  });

  it('D-2: subscribe inside the window (still paid, ends future) settles converted', async () => {
    await asUser(11);
    await db.query('SELECT * FROM public.claim_my_driver_pro_grant()');
    await db.exec(
      `UPDATE public.subscriptions SET status='active', stripe_customer_id='cus_11',
       stripe_subscription_id='sub_11', current_period_end=now()+interval '30 days'
       WHERE user_id='${U(11)}';`,
    );
    const rows = (await db.query<{ status: string }>(
      'SELECT status FROM public.get_my_driver_pro_grant()',
    )).rows;
    expect(rows[0].status).toBe('converted');
    const s = await one<{ status: string }>(
      `SELECT status FROM public.subscriptions WHERE user_id='${U(11)}'`,
    );
    expect(s.status).toBe('active');
  });

  it('D-2 regression: untouched grant row stays active, then expires to Free', async () => {
    await asUser(12);
    await db.query('SELECT * FROM public.claim_my_driver_pro_grant()');
    let rows = (await db.query<{ status: string }>(
      'SELECT status FROM public.get_my_driver_pro_grant()',
    )).rows;
    expect(rows[0].status).toBe('active');
    await db.exec(
      `UPDATE public.driver_pro_grants SET ends_at=now()-interval '1 hour' WHERE user_id='${U(12)}';
       UPDATE public.subscriptions SET trial_end=now()-interval '1 hour',
       current_period_end=now()-interval '1 hour' WHERE user_id='${U(12)}';`,
    );
    rows = (await db.query<{ status: string }>(
      'SELECT status FROM public.get_my_driver_pro_grant()',
    )).rows;
    expect(rows[0].status).toBe('expired');
    const s = await one<{ plan_key: string; status: string }>(
      `SELECT plan_key,status FROM public.subscriptions WHERE user_id='${U(12)}'`,
    );
    expect(s).toMatchObject({ plan_key: 'free', status: 'free' });
  });

  it('D-3: a stray 7-day trial expiry cannot cut the grant month short', async () => {
    await asUser(15);
    await db.query('SELECT * FROM public.claim_my_driver_pro_grant()');
    // Race residue the audit described: a driver plan_trials row beside
    // the active grant, its 7 days already over.
    await db.exec(
      `INSERT INTO public.plan_trials(user_id,family,plan_key,status,ends_at)
       VALUES ('${U(15)}','driver','pro_monthly','active',now()-interval '1 hour');`,
    );
    await db.query('SELECT public.expire_my_plan_trials()');
    const s = await one<{ plan_key: string; status: string; future: boolean }>(
      `SELECT plan_key,status,(trial_end>now()) AS future FROM public.subscriptions WHERE user_id='${U(15)}'`,
    );
    expect(s).toMatchObject({ plan_key: 'pro_monthly', status: 'trialing', future: true });
    const g = await one<{ status: string }>(
      `SELECT status FROM public.driver_pro_grants WHERE user_id='${U(15)}'`,
    );
    expect(g.status).toBe('active');
  });

  it('D-3: driver trial start and claim serialize on the same advisory lock', async () => {
    const defs = await one<{ trial_def: string; claim_def: string }>(
      `SELECT pg_get_functiondef('public.start_my_plan_trial(text)'::regprocedure) AS trial_def,
              pg_get_functiondef('public.claim_my_driver_pro_grant()'::regprocedure) AS claim_def`,
    );
    expect(defs.trial_def).toContain("|plan_trial");
    expect(defs.trial_def).toContain("|driver_pro_grant");
    expect(defs.claim_def).toContain("|driver_pro_grant");
    // Sequential direction under the unified lock: claim first, the
    // driver trial is rejected; no plan_trials row is created.
    await asUser(16);
    await db.query('SELECT * FROM public.claim_my_driver_pro_grant()');
    await expect(db.query(`SELECT * FROM public.start_my_plan_trial('driver')`)).rejects.toThrow(
      /driver_pro_grant_blocks_trial/,
    );
    const c = await one<{ n: number }>(
      `SELECT count(*)::int n FROM public.plan_trials WHERE user_id='${U(16)}'`,
    );
    expect(c.n).toBe(0);
  });

  it('D-3 regression: a normal 7-day trial still expires to Free', async () => {
    // User 2 joined at the cutoff: no grant, regular trial path.
    await asUser(2);
    await db.query(`SELECT * FROM public.start_my_plan_trial('driver')`);
    await db.exec(
      `UPDATE public.plan_trials SET ends_at=now()-interval '1 hour'
       WHERE user_id='${U(2)}' AND family='driver';
       UPDATE public.subscriptions SET trial_end=now()-interval '1 hour',
       current_period_end=now()-interval '1 hour' WHERE user_id='${U(2)}';`,
    );
    await db.query('SELECT public.expire_my_plan_trials()');
    const s = await one<{ plan_key: string; status: string }>(
      `SELECT plan_key,status FROM public.subscriptions WHERE user_id='${U(2)}'`,
    );
    expect(s).toMatchObject({ plan_key: 'free', status: 'free' });
  });
});
