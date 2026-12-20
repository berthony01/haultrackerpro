// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import {
  createTelegramMiniAppHandler,
  verifyTelegramMiniAppIdentity,
  TELEGRAM_MINI_APP_BOT_ID,
  type GoogleHandoffRecord,
  type MiniAppAuthPorts,
  type MiniAppLink,
} from '../../supabase/functions/_shared/telegram-mini-app-auth';
import {
  googleHandoffErrorMessage,
  googleHandoffReturnUrl,
  isValidHandoffCode,
} from '@/lib/telegramGoogleHandoff';

const now = 1800000000;
let keys: CryptoKeyPair;
let publicKey: string;
beforeAll(async () => {
  keys = await webcrypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']) as unknown as CryptoKeyPair;
  publicKey = Buffer.from(await webcrypto.subtle.exportKey('raw', keys.publicKey)).toString('hex');
});

async function signed(telegramId = 1234567, authDate = now) {
  const values: Record<string, string> = {
    auth_date: String(authDate),
    user: JSON.stringify({ id: telegramId, first_name: 'Synthetic QA' }),
    query_id: 'qa-query',
  };
  const check = `${TELEGRAM_MINI_APP_BOT_ID}:WebAppData\n` +
    Object.keys(values).sort().map(key => `${key}=${values[key]}`).join('\n');
  const signature = await webcrypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(check));
  return new URLSearchParams({
    ...values,
    hash: '0'.repeat(64),
    signature: Buffer.from(signature).toString('base64url'),
  }).toString();
}

const userId = '10000000-0000-4000-8000-000000000001';
const otherId = '10000000-0000-4000-8000-000000000002';
const origin = 'https://haultrackerpro.com';
const code = 'a'.repeat(64);

function fixture(opts: { links?: { account: MiniAppLink | null; telegram: MiniAppLink | null }; rateLimited?: boolean } = {}) {
  let record: GoogleHandoffRecord | null = null;
  const mint = vi.fn(async () => 'hashed-token-value');
  const ports: MiniAppAuthPorts = {
    verifyIdentity: vi.fn(raw => verifyTelegramMiniAppIdentity(raw, { publicKey, nowSeconds: now })),
    authenticate: vi.fn(async (authorization: string) => authorization.includes('other')
      ? { id: otherId, email: 'other@example.com', emailConfirmed: true, anonymous: false }
      : { id: userId, email: 'owner@example.com', emailConfirmed: true, anonymous: false }),
    readLinks: vi.fn(async () => opts.links ?? { account: null, telegram: null }),
    issueToken: vi.fn(async () => 'b'.repeat(64)),
    consumeToken: vi.fn(async () => true),
    nowSeconds: () => now,
    googleHandoff: {
      newCode: () => code,
      hashCode: async (value: string) => `hash:${value}`,
      createHandoff: vi.fn(async (input) => {
        if (opts.rateLimited) return 'rate_limited' as const;
        record = {
          id: 'handoff-1', telegramUserId: input.telegramUserId, userId: null, email: null,
          view: input.view, purpose: input.purpose, intent: input.intent,
          status: 'pending', expiresAt: input.expiresAt,
        };
        return 'created' as const;
      }),
      findHandoff: vi.fn(async () => record),
      bindHandoff: vi.fn(async (id: string, boundUser: string, email: string) => {
        if (!record || record.id !== id || record.status !== 'pending') return false;
        record = { ...record, status: 'approved', userId: boundUser, email };
        return true;
      }),
      claimHandoff: vi.fn(async (id: string) => {
        if (!record || record.id !== id || record.status !== 'approved') return false;
        record = { ...record, status: 'redeeming' };
        return true;
      }),
      finishHandoff: vi.fn(async (_id: string, ok: boolean) => {
        if (record) record = { ...record, status: ok ? 'redeemed' : 'approved' };
      }),
      mintSessionToken: mint,
    },
  };
  const handler = createTelegramMiniAppHandler(ports);
  const request = async (body: Record<string, unknown>, authorization?: string) => handler(new Request(
    `${origin}/functions/v1/telegram-mini-app`,
    {
      method: 'POST',
      headers: {
        origin,
        'content-type': 'application/json',
        ...(authorization ? { authorization } : {}),
      },
      body: JSON.stringify(body),
    },
  ));
  return { ports, request, mint, getRecord: () => record, setRecord: (next: GoogleHandoffRecord | null) => { record = next; } };
}

describe('Telegram Mini App Google handoff', () => {
  it('starts only with fresh verified Telegram identity and allowlisted view/intent', async () => {
    const f = fixture();
    const ok = await f.request({ action: 'google_start', initData: await signed(), view: 'dispatch', purpose: 'sign-up', intent: 'recruiter' });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ status: 'pending', code });
    expect(f.getRecord()).toMatchObject({ view: 'dispatch', purpose: 'sign-up', intent: 'recruiter', telegramUserId: 1234567 });

    const stale = fixture();
    const staleRes = await stale.request({ action: 'google_start', initData: await signed(1234567, now - 301), view: 'home', purpose: 'sign-in', intent: 'driver' });
    expect(staleRes.status).toBe(401);

    const forged = fixture();
    const forgedRes = await forged.request({ action: 'google_start', initData: 'user={"id":1234567}', view: 'home', purpose: 'sign-in', intent: 'driver' });
    expect(forgedRes.status).toBe(401);
    expect(forged.getRecord()).toBeNull();

    const evil = fixture();
    await evil.request({ action: 'google_start', initData: await signed(), view: 'https://evil.com', purpose: 'admin', intent: 'admin' });
    expect(evil.getRecord()).toMatchObject({ view: 'home', purpose: 'sign-in', intent: 'driver' });
  });

  it('rejects client-supplied identity fields and rate-limits starts', async () => {
    const f = fixture();
    const res = await f.request({ action: 'google_start', initData: await signed(), view: 'home', purpose: 'sign-in', intent: 'driver', telegramUserId: 999 });
    expect(res.status).toBe(400);

    const limited = fixture({ rateLimited: true });
    const limitedRes = await limited.request({ action: 'google_start', initData: await signed(), view: 'home', purpose: 'sign-in', intent: 'driver' });
    expect(limitedRes.status).toBe(429);
    expect((await limitedRes.json()).code).toBe('handoff_rate_limited');
  });

  it('binds only the authenticated browser user, then polls and redeems once for the same Telegram identity', async () => {
    const f = fixture();
    await f.request({ action: 'google_start', initData: await signed(), view: 'home', purpose: 'sign-in', intent: 'driver' });

    const pending = await f.request({ action: 'google_poll', initData: await signed(), code });
    expect(await pending.json()).toEqual({ status: 'pending' });

    const complete = await f.request({ action: 'google_complete', code }, 'Bearer user-token');
    expect(complete.status).toBe(200);
    expect(await complete.json()).toMatchObject({ status: 'approved', email: 'owner@example.com' });

    // Idempotent for the same user, conflict for a different user.
    expect((await f.request({ action: 'google_complete', code }, 'Bearer user-token')).status).toBe(200);
    expect((await f.request({ action: 'google_complete', code }, 'Bearer other-token')).status).toBe(409);

    const approved = await f.request({ action: 'google_poll', initData: await signed(), code });
    expect(await approved.json()).toMatchObject({ status: 'approved', email: 'owner@example.com' });

    const redeem = await f.request({ action: 'google_redeem', initData: await signed(), code });
    expect(redeem.status).toBe(200);
    expect(await redeem.json()).toMatchObject({ status: 'redeemed', tokenHash: 'hashed-token-value', email: 'owner@example.com' });
    expect(f.mint).toHaveBeenCalledTimes(1);
    expect(f.mint).toHaveBeenCalledWith('owner@example.com');

    // Replay cannot mint a second session.
    const replay = await f.request({ action: 'google_redeem', initData: await signed(), code });
    expect(replay.status).toBe(404);
    expect(f.mint).toHaveBeenCalledTimes(1);
  });

  it('hides the handoff from a different Telegram identity', async () => {
    const f = fixture();
    await f.request({ action: 'google_start', initData: await signed(), view: 'home', purpose: 'sign-in', intent: 'driver' });
    await f.request({ action: 'google_complete', code }, 'Bearer user-token');
    const wrongPoll = await f.request({ action: 'google_poll', initData: await signed(7654321), code });
    expect(wrongPoll.status).toBe(404);
    const wrongRedeem = await f.request({ action: 'google_redeem', initData: await signed(7654321), code });
    expect(wrongRedeem.status).toBe(404);
    expect(f.mint).not.toHaveBeenCalled();
  });

  it('fails closed on expiry and on either-direction link conflict', async () => {
    const expired = fixture();
    await expired.request({ action: 'google_start', initData: await signed(), view: 'home', purpose: 'sign-in', intent: 'driver' });
    expired.setRecord({ ...expired.getRecord()!, expiresAt: now - 1 });
    expect((await expired.request({ action: 'google_complete', code }, 'Bearer user-token')).status).toBe(410);

    const conflict = fixture({ links: { account: null, telegram: { userId: otherId, telegramUserId: 1234567 } } });
    await conflict.request({ action: 'google_start', initData: await signed(), view: 'home', purpose: 'sign-in', intent: 'driver' });
    const res = await conflict.request({ action: 'google_complete', code }, 'Bearer user-token');
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('telegram_connection_conflict');
    expect(conflict.getRecord()?.status).toBe('pending');
  });

  it('requires sign-in to complete and a valid code shape', async () => {
    const f = fixture();
    await f.request({ action: 'google_start', initData: await signed(), view: 'home', purpose: 'sign-in', intent: 'driver' });
    expect((await f.request({ action: 'google_complete', code })).status).toBe(401);
    expect((await f.request({ action: 'google_complete', code: 'not-a-code' }, 'Bearer user-token')).status).toBe(404);
    expect((await f.request({ action: 'google_poll', initData: await signed(), code: '//evil.com' })).status).toBe(404);
  });
});

describe('Google handoff client helpers', () => {
  it('builds return URLs only on known HaulTracker origins', () => {
    expect(googleHandoffReturnUrl('https://haultrackerpro.com', code)).toBe(`https://haultrackerpro.com/telegram-google?handoff=${code}`);
    expect(googleHandoffReturnUrl('https://haultrackerpro.pages.dev', code)).toBe(`https://haultrackerpro.pages.dev/telegram-google?handoff=${code}`);
    expect(googleHandoffReturnUrl('https://evil.com', code)).toBe(`https://haultrackerpro.com/telegram-google?handoff=${code}`);
    expect(googleHandoffReturnUrl('https://id-preview--x.lovable.app', code)).toBe(`https://haultrackerpro.com/telegram-google?handoff=${code}`);
  });

  it('validates code shape and maps plain error messages', () => {
    expect(isValidHandoffCode(code)).toBe(true);
    expect(isValidHandoffCode('xyz')).toBe(false);
    expect(isValidHandoffCode(null)).toBe(false);
    expect(googleHandoffErrorMessage('handoff_expired')).toContain('expired');
    expect(googleHandoffErrorMessage('telegram_connection_conflict')).toContain('not connected');
    expect(googleHandoffErrorMessage(undefined)).toContain('email and password');
  });
});
