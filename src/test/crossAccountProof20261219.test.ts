// @vitest-environment node
// Item 10 cross-account proof (Dec 19, 2026): synthetic accounts only.
// Loads the real proof migrations (403-406, 1100) plus the real
// confirm_referral_receipt function into in-process PGlite over a minimal
// stub of the pre-existing schema, then drives the RPCs as different
// signed-in actors (creator / applicant-driver / company owner / admin /
// anon). No live data, no outreach, no payment, no Stripe.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { creatorShareUrl } from '@/lib/opportunities/creatorReferral';
import { parseLoadText } from '@/lib/parseLoadText';
import { buildProofPdf } from '@/lib/proofPdf';

const read = (p: string) => readFileSync(p, 'utf8');
const mig = (p: string) => read(`supabase/migrations/${p}`);

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CREATOR = U(11), DRIVER = U(12), OWNER = U(13), ADMIN = U(14), OTHER = U(15);
const REC = U(101), OPP = U(102), APP = U(103), REL = U(104), LOAD = U(105);

let db: any;
async function q(sql: string, args: unknown[] = []) {
  const r = args.length ? await db.query(sql, args) : (await db.exec(sql)).at(-1);
  return r?.rows ?? [];
}
// Run one statement as a signed-in actor (or anon when actor=null).
async function as(actor: string | null, sql: string, args: unknown[] = []) {
  await db.exec('SAVEPOINT probe');
  try {
    await db.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [actor ?? '']);
    await db.exec(`SET LOCAL ROLE ${actor ? 'authenticated' : 'anon'}`);
    const rows = await q(sql, args);
    await db.exec('RESET ROLE');
    await db.exec('RELEASE SAVEPOINT probe');
    return rows;
  } catch (e) {
    await db.exec('ROLLBACK TO SAVEPOINT probe');
    await db.exec('RELEASE SAVEPOINT probe');
    throw e;
  }
}
const one = async (actor: string | null, sql: string, args: unknown[] = []) =>
  (await as(actor, sql, args))[0]?.result;

const STUB = `
-- pgcrypto is not bundled in PGlite; digest('sha256') via core sha256().
CREATE FUNCTION public.digest(_data text, _algo text) RETURNS bytea
  LANGUAGE sql IMMUTABLE AS $$ SELECT sha256(convert_to(_data, 'UTF8')) $$;
CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;
CREATE SCHEMA auth;
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE TABLE public.admin_users (user_id uuid PRIMARY KEY);
CREATE FUNCTION public.is_admin(_uid uuid) RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = _uid) $$;
CREATE FUNCTION public.is_qa_fixture_root(_kind text, _id uuid) RETURNS boolean
  LANGUAGE sql IMMUTABLE AS $$ SELECT false $$;
CREATE TABLE public.profiles (user_id uuid PRIMARY KEY, display_name text, full_name text, email text);
CREATE TABLE public.recruiter_profiles (
  id uuid PRIMARY KEY, user_id uuid, recruiter_name text, company_name text,
  status text DEFAULT 'active', company_type text DEFAULT 'carrier',
  city text, state text, company_city text, company_state text, dot_number text, mc_number text, dot_mc_verification_status text,
  verification_status text DEFAULT 'verified', logo_url text, website text,
  description text, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.recruiter_members (
  recruiter_id uuid, member_user_id uuid, status text DEFAULT 'active', permissions jsonb DEFAULT '{}');
CREATE FUNCTION public.is_recruiter_workspace_owner(_recruiter_id uuid) RETURNS boolean
  LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM public.recruiter_profiles
    WHERE id = _recruiter_id AND user_id = auth.uid()) $$;
CREATE TYPE public.recruiter_workspace_permission AS ENUM
  ('applications_manage_status','applications_view','loads_dispatch','loads_view',
   'loads_update_status','referrals_manage','referrals_view','settings_manage');
CREATE FUNCTION public.current_user_has_recruiter_permission(
    _recruiter_id uuid, _perm public.recruiter_workspace_permission)
  RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT public.is_recruiter_workspace_owner(_recruiter_id)
    OR EXISTS (SELECT 1 FROM public.recruiter_members WHERE recruiter_id = _recruiter_id
      AND member_user_id = auth.uid() AND status = 'active'
      AND COALESCE((permissions ->> _perm::text)::boolean, false)) $$;
CREATE TABLE public.opportunity_application_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), application_id uuid,
  from_status text, to_status text, status text, changed_by uuid, changed_at timestamptz DEFAULT now());
CREATE FUNCTION public.recruiter_profile_can_manage_opportunities(_recruiter_id uuid)
  RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS (SELECT 1 FROM public.recruiter_profiles
    WHERE id = _recruiter_id AND status = 'active') $$;
CREATE TABLE public.opportunities (
  id uuid PRIMARY KEY, recruiter_id uuid, title text, company_name text, status text DEFAULT 'active',
  admin_review_status text DEFAULT 'approved', hiring_city text, hiring_state text,
  referral_bonus_amount numeric, referral_waiting_period_days int,
  created_at timestamptz DEFAULT now(), expires_at timestamptz);
CREATE TABLE public.opportunity_applications (
  id uuid PRIMARY KEY, opportunity_id uuid, recruiter_id uuid, driver_user_id uuid,
  status text DEFAULT 'submitted', share_ref_user_id uuid, referral_consent boolean DEFAULT false,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.driver_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), opportunity_id uuid, recruiter_id uuid,
  referring_driver_id uuid, referred_driver_user_id uuid, referred_driver_name text,
  consent_confirmed boolean DEFAULT false, status text DEFAULT 'pending',
  bonus_amount_snapshot numeric, bonus_terms_snapshot jsonb, bonus_due_at timestamptz,
  referrer_receipt_status text DEFAULT 'pending', referrer_receipt_at timestamptz, paid_marked_at timestamptz,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.recruiter_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), application_id uuid, recruiter_id uuid,
  driver_user_id uuid, rating int, body text, status text DEFAULT 'published',
  moderation_status text DEFAULT 'published', report_count int DEFAULT 0,
  recruiter_rating int, company_rating int, original_rating int, original_body text,
  dispatcher_response text, responded_at timestamptz, driver_updated_at timestamptz,
  resolved_at timestamptz, created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.carrier_driver_relationships (
  id uuid PRIMARY KEY, recruiter_id uuid, driver_user_id uuid, status text DEFAULT 'active',
  created_by_user_id uuid, created_at timestamptz DEFAULT now(), ended_at timestamptz);
CREATE TABLE public.loads (
  id uuid PRIMARY KEY, user_id uuid, carrier_driver_relationship_id uuid,
  status text DEFAULT 'completed', lifecycle_stage text, load_reference text,
  driver_response_status text DEFAULT 'accepted', driver_responded_at timestamptz,
  pod_submitted_date date, load_date date DEFAULT CURRENT_DATE,
  pickup_location text, dropoff_location text, estimated_pay numeric,
  created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now());
CREATE TABLE public.load_accessorials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), load_id uuid, amount numeric,
  status text DEFAULT 'approved');
CREATE TABLE public.driver_opportunity_profiles (user_id uuid PRIMARY KEY, full_name text);
CREATE TABLE public.recruiter_referral_settings (
  recruiter_id uuid PRIMARY KEY, referral_bonus_amount numeric, waiting_period_days int,
  referral_bonus_enabled boolean DEFAULT true, bonus_amount numeric,
  bonus_terms text, payment_trigger text);
CREATE FUNCTION public.gen_random_bytes(_n int) RETURNS bytea LANGUAGE sql VOLATILE AS $$
  SELECT decode(md5(random()::text || clock_timestamp()::text), 'hex') $$;
GRANT SELECT, INSERT, UPDATE ON public.driver_referrals TO authenticated;
CREATE TABLE public.application_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), application_id uuid,
  event_type text, from_status text, to_status text, actor_user_id uuid,
  created_at timestamptz DEFAULT now());
CREATE TABLE public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, type text,
  title text, body text, data jsonb, created_at timestamptz DEFAULT now());
CREATE FUNCTION public.b2_notify(uuid,text,text,text,jsonb,text) RETURNS void
  LANGUAGE sql AS $$ SELECT NULL::void $$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
`;

beforeAll(async () => {
  db = new PGlite();
  await db.exec(STUB);
  for (const f of [
    '20261219040300_creator_referral_verified_reviews.sql',
    '20261219040400_dispatcher_proof_profile.sql',
    '20261219040500_driver_report_card.sql',
    '20261219040600_driver_review_withdraw.sql',
    '20261219110000_admin_driver_report_disputes.sql',
  ]) await db.exec(mig(f));
  // Real payout-confirm RPC from the referral bonus fixes migration.
  const bonus = mig('20261218060000_referral_bonus_fixes.sql');
  const start = bonus.indexOf('CREATE OR REPLACE FUNCTION public.confirm_referral_receipt');
  const end = bonus.indexOf('END $$;', start);
  expect(start).toBeGreaterThan(-1);
  await db.exec(bonus.slice(start, end + 7));
  await db.exec(`
    INSERT INTO auth.users VALUES ('${CREATOR}'),('${DRIVER}'),('${OWNER}'),('${ADMIN}'),('${OTHER}');
    INSERT INTO public.admin_users VALUES ('${ADMIN}');
    INSERT INTO public.profiles VALUES
      ('${CREATOR}','Test Creator QA',NULL,NULL),('${DRIVER}','Test Driver QA',NULL,NULL),
      ('${OWNER}','Test Owner QA',NULL,NULL),('${OTHER}','Other QA',NULL,NULL);
    INSERT INTO public.recruiter_profiles (id,user_id,recruiter_name,company_name,city,state)
      VALUES ('${REC}','${OWNER}','Test Owner QA','TEST Carrier QA','Houston','TX');
    INSERT INTO public.opportunities (id,recruiter_id,title,company_name,referral_bonus_amount,referral_waiting_period_days)
      VALUES ('${OPP}','${REC}','TEST - DO NOT APPLY Regional Driver','TEST Carrier QA',1000,90);
    INSERT INTO public.recruiter_referral_settings (recruiter_id,referral_bonus_amount,waiting_period_days,bonus_amount) VALUES ('${REC}',1000,90,1000);
  `);
  await db.exec('BEGIN');
}, 120_000);
afterAll(async () => { await db.exec('ROLLBACK'); await db.close(); });

describe('creator QR link, apply attribution, hire, payout confirm', () => {
  it('creator profile + tracked QR link + marketplace listing', async () => {
    const profile = await one(CREATOR,
      `SELECT upsert_my_creator_referral_profile('Test Creator QA','test_creator_qa','TEST only','active',true) result`);
    expect(profile.handle).toBe('test_creator_qa');
    const link = creatorShareUrl(OPP, CREATOR);
    expect(link).toContain(`ref=${CREATOR}`);
    expect(link).toContain('utm_source=creator');
    const opps = await one(CREATOR, `SELECT list_creator_referral_opportunities(20) result`);
    expect(JSON.stringify(opps)).toContain('TEST - DO NOT APPLY');
    const creators = await one(OWNER, `SELECT list_creator_referral_creators(30) result`);
    expect(JSON.stringify(creators)).toContain('test_creator_qa');
  });

  it('consented application credits creator; self/duplicate/no-consent/owner blocked', async () => {
    // Applicant applies through creator link with consent (application row),
    // referral bridge row is credited and tagged creator by the real trigger.
    await q(`INSERT INTO public.opportunity_applications
      (id,opportunity_id,recruiter_id,driver_user_id,status,share_ref_user_id,referral_consent)
      VALUES ($1,$2,$3,$4,'submitted',$5,true)`, [APP, OPP, REC, DRIVER, CREATOR]);
    const rows = await as(DRIVER, `INSERT INTO public.driver_referrals
      (opportunity_id,recruiter_id,referring_driver_id,referred_driver_user_id,consent_confirmed,status,bonus_amount_snapshot)
      VALUES ($1,$2,$3,$4,true,'pending',1000) RETURNING id, source_kind, creator_handle_snapshot`,
      [OPP, REC, CREATOR, DRIVER]);
    expect(rows[0].source_kind).toBe('creator');
    expect(rows[0].creator_handle_snapshot).toBe('test_creator_qa');
    // Duplicate credited referral for same driver+job via another referrer: not credited.
    const dup = await as(DRIVER, `INSERT INTO public.driver_referrals
      (opportunity_id,recruiter_id,referring_driver_id,referred_driver_user_id,consent_confirmed,status)
      VALUES ($1,$2,$3,$4,true,'pending') RETURNING id`, [OPP, REC, OTHER, DRIVER]);
    expect(dup).toEqual([]);
    // Self-referral: not credited.
    const self = await as(CREATOR, `INSERT INTO public.driver_referrals
      (opportunity_id,recruiter_id,referring_driver_id,referred_driver_user_id,consent_confirmed,status)
      VALUES ($1,$2,$3,$3,true,'pending') RETURNING id`, [OPP, REC, CREATOR]);
    expect(self).toEqual([]);
    // No consent: refused out loud.
    await expect(as(DRIVER, `INSERT INTO public.driver_referrals
      (opportunity_id,recruiter_id,referring_driver_id,referred_driver_user_id,consent_confirmed,status)
      VALUES ($1,$2,$3,$4,false,'pending') RETURNING id`, [OPP, REC, OTHER, OTHER]))
      .rejects.toThrow(/consent/i);
    const dash = await one(CREATOR, `SELECT my_creator_referral_dashboard() result`);
    expect(dash.stats.creator_referrals).toBe(1);
    expect(dash.stats.attributed_applications).toBe(1);
  });

  it('hire then marked-paid-externally then creator confirms receipt; wrong account cannot', async () => {
    await q(`UPDATE public.opportunity_applications SET status='hired', updated_at=now() - interval '100 days' WHERE id=$1`, [APP]);
    await q(`UPDATE public.driver_referrals SET status='marked_paid_externally',
      referrer_receipt_status='pending', paid_marked_at=now() WHERE referring_driver_id=$1`, [CREATOR]);
    const ref = (await q(`SELECT id FROM public.driver_referrals WHERE referring_driver_id=$1`, [CREATOR]))[0];
    await expect(as(OTHER, `SELECT confirm_referral_receipt($1,true) result`, [ref.id]))
      .rejects.toThrow();
    await as(CREATOR, `SELECT confirm_referral_receipt($1,true) result`, [ref.id]);
    const after = (await q(`SELECT referrer_receipt_status FROM public.driver_referrals WHERE id=$1`, [ref.id]))[0];
    expect(after.referrer_receipt_status).toBe('confirmed');
    const dash = await one(CREATOR, `SELECT my_creator_referral_dashboard() result`);
    expect(dash.stats.hires).toBe(1);
    expect(dash.stats.receipt_confirmed).toBe(1);
  });
});

describe('verified review duplicate / respond / withdraw', () => {
  let reviewId: string;
  it('exit review after hire, duplicate milestone updates same row only', async () => {
    const status = await one(DRIVER, `SELECT my_verified_hire_review_status($1) result`, [APP]);
    expect(JSON.stringify(status)).toMatch(/exit|eligible|milestone/i);
    const review = await one(DRIVER,
      `SELECT submit_verified_hire_review($1,'exit',5,'TEST review only',true,true,5,4) result`, [APP]);
    reviewId = review.id ?? review.review_id;
    expect(reviewId).toBeTruthy();
    const dupReview = await one(DRIVER,
      `SELECT submit_verified_hire_review($1,'exit',5,'TEST review only',true,true,5,4) result`, [APP]);
    expect(dupReview.id).toBe(reviewId);
    expect((await q(`SELECT count(*)::int n FROM public.recruiter_reviews WHERE application_id=$1`, [APP]))[0].n).toBe(1);
    // Non-hired / other driver cannot review this application.
    await expect(as(OTHER,
      `SELECT submit_verified_hire_review($1,'30_day',5,'TEST fake',true,false,5,5) result`, [APP]))
      .rejects.toThrow();
  });

  it('company responds, driver withdraws, withdrawn excluded and final', async () => {
    await expect(as(OTHER, `SELECT respond_to_recruiter_review($1,'TEST response',false) result`, [reviewId]))
      .rejects.toThrow();
    await as(OWNER, `SELECT respond_to_recruiter_review($1,'TEST company response',false) result`, [reviewId]);
    let list = await one(DRIVER, `SELECT list_recruiter_reviews($1) result`, [REC]);
    expect(JSON.stringify(list)).toContain('TEST review only');
    await expect(as(OTHER, `SELECT withdraw_my_recruiter_review($1) result`, [reviewId])).rejects.toThrow();
    const w = await one(DRIVER, `SELECT withdraw_my_recruiter_review($1) result`, [reviewId]);
    expect(w.withdrawn).toBe(true);
    list = await one(DRIVER, `SELECT list_recruiter_reviews($1) result`, [REC]);
    expect(JSON.stringify(list)).not.toContain('TEST review only');
    await expect(as(DRIVER,
      `SELECT submit_verified_hire_review($1,'exit',5,'TEST resubmit',true,true,5,5) result`, [APP]))
      .rejects.toThrow(/withdrawn|duplicate|already/i);
  });

  it('dispatcher review submit/respond/withdraw with duplicate guard', async () => {
    await q(`INSERT INTO public.carrier_driver_relationships (id,recruiter_id,driver_user_id,status,created_by_user_id)
      VALUES ($1,$2,$3,'active',$4)`, [REL, REC, DRIVER, OWNER]);
    await q(`INSERT INTO public.loads (id,user_id,carrier_driver_relationship_id,status,lifecycle_stage)
      VALUES ($1,$2,$3,'completed','completed')`, [LOAD, DRIVER, REL]);
    const review = await one(DRIVER, `SELECT submit_dispatcher_review($1,5,'TEST dispatcher review',true) result`, [REL]);
    const id = review.id ?? review.review_id;
    expect(id).toBeTruthy();
    const dupDisp = await one(DRIVER, `SELECT submit_dispatcher_review($1,5,'TEST dispatcher review',true) result`, [REL]);
    expect(dupDisp.id).toBe(id);
    expect((await q(`SELECT count(*)::int n FROM public.dispatcher_reviews WHERE relationship_id=$1`, [REL]))[0].n).toBe(1);
    await as(OWNER, `SELECT respond_to_dispatcher_review($1,'TEST dispatcher response') result`, [id]);
    const w = await one(DRIVER, `SELECT withdraw_my_dispatcher_review($1) result`, [id]);
    expect(w.withdrawn).toBe(true);
  });
});

describe('proof PDF QR rotate/revoke + public page (recruiter + dispatcher)', () => {
  it('recruiter proof: publish, anon public, rotate kills old token, revoke kills link, unpublish kills slug', async () => {
    const saved = await one(OWNER,
      `SELECT update_recruiter_proof_settings($1,true,'test-carrier-qa','TEST headline','{}'::jsonb,false,false) result`, [REC]);
    expect(JSON.stringify(saved)).toContain('test-carrier-qa');
    const pub = await one(null, `SELECT get_recruiter_proof_public('test-carrier-qa',NULL) result`);
    expect(pub).toBeTruthy();
    expect(JSON.stringify(pub)).toContain('TEST Carrier QA');
    const rotated = await one(OWNER, `SELECT rotate_recruiter_proof_share_link($1) result`, [REC]);
    const token = rotated.share_token ?? rotated.token;
    expect(token).toBeTruthy();
    const viaToken = await one(null, `SELECT get_recruiter_proof_public(NULL,$1) result`, [token]);
    expect(viaToken).toBeTruthy();
    const rotated2 = await one(OWNER, `SELECT rotate_recruiter_proof_share_link($1) result`, [REC]);
    const token2 = rotated2.share_token ?? rotated2.token;
    expect(token2).not.toBe(token);
    expect(await one(null, `SELECT get_recruiter_proof_public(NULL,$1) result`, [token])).toBeFalsy();
    await one(OWNER, `SELECT revoke_recruiter_proof_share_link($1) result`, [REC]);
    expect(await one(null, `SELECT get_recruiter_proof_public(NULL,$1) result`, [token2])).toBeFalsy();
    // Published public page stays until unpublished (truthful copy lock).
    expect(await one(null, `SELECT get_recruiter_proof_public('test-carrier-qa',NULL) result`)).toBeTruthy();
    await one(OWNER,
      `SELECT update_recruiter_proof_settings($1,false,'test-carrier-qa','TEST headline','{}'::jsonb,false,false) result`, [REC]);
    expect(await one(null, `SELECT get_recruiter_proof_public('test-carrier-qa',NULL) result`)).toBeFalsy();
    // Other account cannot rotate someone else's link.
    await expect(as(OTHER, `SELECT rotate_recruiter_proof_share_link($1) result`, [REC])).rejects.toThrow();
  });

  it('dispatcher proof: publish, anon public, rotate/revoke token lifecycle', async () => {
    await one(OWNER,
      `SELECT update_dispatcher_proof_settings($1,true,'test-dispatch-qa','TEST dispatch','{}'::jsonb,false,false) result`, [REC]);
    expect(await one(null, `SELECT get_dispatcher_proof_public('test-dispatch-qa',NULL) result`)).toBeTruthy();
    const r1 = await one(OWNER, `SELECT rotate_dispatcher_proof_share_link($1) result`, [REC]);
    const t1 = r1.share_token ?? r1.token;
    expect(await one(null, `SELECT get_dispatcher_proof_public(NULL,$1) result`, [t1])).toBeTruthy();
    await one(OWNER, `SELECT revoke_dispatcher_proof_share_link($1) result`, [REC]);
    expect(await one(null, `SELECT get_dispatcher_proof_public(NULL,$1) result`, [t1])).toBeFalsy();
  });

  it('proof PDF embeds live URL + QR image + snapshot truth note', () => {
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
    const doc = buildProofPdf({
      title: 'Recruiter Proof Profile', companyName: 'TEST Carrier QA',
      generatedAt: new Date('2026-12-19T12:00:00Z'),
      liveUrl: 'https://haultrackerpro.com/proof/test-carrier-qa',
      qrPngDataUrl: png,
      sections: [{ title: 'Verified reviews', lines: ['TEST only'] }],
    });
    const out = doc.output();
    expect(out.startsWith('%PDF')).toBe(true);
    expect(out).toContain('test-carrier-qa');
  });
});

describe('driver report card rating / dispute / admin / bonus', () => {
  let ratingId: string;
  it('driver publishes report card; company rates; duplicate blocked', async () => {
    await one(DRIVER,
      `SELECT update_my_driver_report_card_settings(true,'test-driver-qa','TEST driver','{}'::jsonb,true) result`);
    expect(await one(null, `SELECT get_driver_report_card_public('test-driver-qa',NULL) result`)).toBeTruthy();
    const ratings = JSON.stringify({ reliability: 5, communication: 5, paperwork: 4, professionalism: 5, safety: 5 });
    const created = await one(OWNER,
      `SELECT submit_driver_report_card_rating($1,$2,$3::jsonb,'TEST completed load',$4,$5) result`,
      [REC, DRIVER, ratings, LOAD, null]);
    expect(created.ratings_saved).toBe(5);
    ratingId = (await q(`SELECT id FROM public.driver_report_ratings
      WHERE driver_user_id=$1 ORDER BY category LIMIT 1`, [DRIVER]))[0].id;
    expect(ratingId).toBeTruthy();
    await expect(as(OWNER,
      `SELECT submit_driver_report_card_rating($1,$2,$3::jsonb,'TEST duplicate',$4,$5) result`,
      [REC, DRIVER, ratings, LOAD, null])).rejects.toThrow();
    // Unrelated company account cannot rate.
    await expect(as(OTHER,
      `SELECT submit_driver_report_card_rating($1,$2,$3::jsonb,'TEST fake',NULL,NULL) result`,
      [REC, DRIVER, ratings])).rejects.toThrow();
  });

  it('driver disputes, company responds, admin queue + decision', async () => {
    await expect(as(OTHER, `SELECT dispute_driver_report_rating($1,'TEST not mine') result`, [ratingId]))
      .rejects.toThrow();
    await one(DRIVER, `SELECT dispute_driver_report_rating($1,'TEST dispute note') result`, [ratingId]);
    await one(OWNER, `SELECT respond_to_driver_report_dispute($1,'TEST company reply') result`, [ratingId]);
    await expect(as(OWNER, `SELECT admin_list_driver_report_disputes() result`)).rejects.toThrow();
    const queue = await one(ADMIN, `SELECT admin_list_driver_report_disputes() result`);
    expect(JSON.stringify(queue)).toContain(ratingId);
    await expect(as(OWNER, `SELECT admin_moderate_driver_report_dispute($1,'dispute_upheld','TEST') result`, [ratingId]))
      .rejects.toThrow();
    const decided = await one(ADMIN,
      `SELECT admin_moderate_driver_report_dispute($1,'dispute_upheld','TEST admin decision') result`, [ratingId]);
    expect(decided).toBeTruthy();
  });

  it('bonus criteria created locked; terms cannot be edited after', async () => {
    const bonus = await one(OWNER,
      `SELECT create_driver_bonus_criteria($1,$2,'reliability',4.5,250,'2027-01-01','2027-03-31','TEST bonus terms') result`,
      [REC, DRIVER]);
    expect(bonus).toBeTruthy();
    const list = await one(OWNER, `SELECT list_my_company_driver_bonus_criteria($1) result`, [REC]);
    expect(JSON.stringify(list)).toContain('TEST bonus terms');
    await expect(as(ADMIN, `UPDATE public.driver_bonus_criteria SET amount=1 WHERE recruiter_id=$1 RETURNING id`, [REC]))
      .rejects.toThrow();
  });

  it('report card share link rotate/revoke', async () => {
    const r = await one(DRIVER, `SELECT rotate_my_driver_report_card_share_link() result`);
    const token = r.share_token ?? r.token;
    expect(await one(null, `SELECT get_driver_report_card_public(NULL,$1) result`, [token])).toBeTruthy();
    await one(DRIVER, `SELECT revoke_my_driver_report_card_share_link() result`);
    expect(await one(null, `SELECT get_driver_report_card_public(NULL,$1) result`, [token])).toBeFalsy();
  });
});

describe('screenshot OCR parse + cancel-without-save contract', () => {
  it('deterministic parse of synthetic OCR text, no AI', () => {
    const parsed = parseLoadText([
      'TEST RATE CONFIRMATION - DO NOT USE',
      'Load #: TEST-001',
      'Pickup: Houston, TX',
      'Delivery: Dallas, TX',
      'Loaded Miles: 239',
      'Rate: $850.00',
    ].join('\n'));
    expect(JSON.stringify(parsed)).toMatch(/239|850|Houston|Dallas/);
  });

  it('scan modal only saves via onParsed after review; cancel clears state', () => {
    const src = read('src/components/ScanLoadModal.tsx');
    // OCR runs only after explicit extract via the shared on-device helper;
    // parse is deterministic, no paid AI, close/cancel stops the worker.
    expect(src).toContain('createOcrScan');
    expect(src).toContain('scanRef.current.cancel()');
    expect(src).not.toContain('usedAI');
    // Closing clears preview/pending/parsed so nothing is saved on cancel.
    expect(src).toMatch(/setPendingFile\(null\)/);
    expect(src).toMatch(/setParsed\(null\)/);
  });
});

describe('anon guards', () => {
  it('anon cannot call authenticated proof/review RPCs or read sensitive tables', async () => {
    await expect(as(null, `SELECT my_creator_referral_dashboard() result`)).rejects.toThrow();
    await expect(as(null, `SELECT rotate_recruiter_proof_share_link($1) result`, [REC])).rejects.toThrow();
    await expect(as(null, `SELECT * FROM public.driver_referrals`)).rejects.toThrow();
    await expect(as(null, `SELECT * FROM public.creator_referral_profiles`)).rejects.toThrow();
    expect(await one(null, `SELECT get_recruiter_proof_public('no-such-slug-qa',NULL) result`)).toBeFalsy();
  });
});
