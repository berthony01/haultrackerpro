/**
 * HP-3C — homepage job/campaign deep-link contract.
 *
 * Company redesign Dec 21, 2026 (Bert, audited plan): the full Find Work
 * chapter was removed from the frontpage, so a shared job link landing on
 * the homepage now goes straight to the Find Work page for that job
 * (/find-work?job=<uuid>, the same route public job pages already link
 * to). The homepage itself makes no targeted-job RPC, renders no job
 * card, and stores nothing. Pure parsing contracts are unchanged.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'fs';
import { join } from 'path';

const rpcMock = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpcMock(...args) },
}));
vi.mock('@/components/SEOHead', () => ({ default: () => null }));

const navigateSpy = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateSpy };
});

import Landing from '@/pages/Landing';
import {
  readHomeDeepLink,
  isValidJobId,
  buildTargetedOpeningNote,
  CAMPAIGN_VALUE_MAX_LENGTH,
} from '@/lib/home/homeDeepLink';
import { HOME_INTAKE_SNAPSHOT_KEY } from '@/lib/home/conversationIntake';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const DEEP_LINK_SRC = read('src/lib/home/homeDeepLink.ts');
const CONTEXT_SRC = read('src/components/home/HomeTargetedJobContext.tsx');
const LANDING_SRC = read('src/pages/Landing.tsx');

const JOB_ID = '3f0c5b72-2a41-4f0e-9c51-8b2f61d0a7e1';

function setSearch(search: string) {
  window.history.replaceState({}, '', `/${search}`);
}

function renderLanding() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Landing />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  rpcMock.mockReset();
  rpcMock.mockResolvedValue({ data: [], error: null });
  navigateSpy.mockReset();
  sessionStorage.clear();
  setSearch('');
});

describe('HP-3C — pure deep-link parsing', () => {
  it('accepts only canonical UUIDs for job and flags an invalid job param', () => {
    expect(isValidJobId(JOB_ID)).toBe(true);
    expect(isValidJobId('not-a-uuid')).toBe(false);
    expect(isValidJobId('')).toBe(false);
    expect(isValidJobId(null)).toBe(false);

    expect(readHomeDeepLink(`?job=${JOB_ID}`)).toMatchObject({ jobRequested: true, jobId: JOB_ID });
    expect(readHomeDeepLink('?job=not-a-uuid')).toMatchObject({ jobRequested: true, jobId: null });
    expect(readHomeDeepLink('?job=')).toMatchObject({ jobRequested: true, jobId: null });
    expect(readHomeDeepLink('')).toMatchObject({ jobRequested: false, jobId: null });
  });


  it('sanitizes and clamps campaign values, dropping anything invalid', () => {
    const long = 'a'.repeat(CAMPAIGN_VALUE_MAX_LENGTH + 1);
    const parsed = readHomeDeepLink(
      `?campaign=tiktok_houston_otr&utm_source=tik-tok&utm_medium=<script>&utm_campaign=${long}&unknown_key=keepout`,
    );
    expect(parsed.campaign).toEqual({
      campaign: 'tiktok_houston_otr',
      utm_source: 'tik-tok',
    });
    expect(Object.keys(parsed.campaign)).not.toContain('unknown_key');
  });

  it('is pure — no network, storage, router or analytics', () => {
    const code = DEEP_LINK_SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toMatch(
      /supabase|\.rpc\(|fetch\(|localStorage|sessionStorage|document\.cookie|analytics|react-router/i,
    );
    expect(code).not.toMatch(/^import /m);
  });


  it('builds public-safe opening context only from listing fields', () => {
    expect(buildTargetedOpeningNote('OTR Dry Van Driver', 'NEW WAY Freight INC')).toBe(
      'You opened OTR Dry Van Driver at NEW WAY Freight INC.',
    );
    expect(buildTargetedOpeningNote(null, 'Anyone')).toBeUndefined();
  });
});

describe('HP-3C — targeted job lookup (redirect contract, Dec 21 2026)', () => {
  it('with no job param: no RPC, no card, no redirect', async () => {
    renderLanding();
    await waitFor(() => expect(screen.getByTestId('hero-load-calculator')).toBeInTheDocument());
    expect(rpcMock).not.toHaveBeenCalled();
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId('home-targeted-job-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('home-targeted-job-unavailable')).not.toBeInTheDocument();
  });

  it.each([
    ['malformed', '?job=not-a-uuid'],
    ['blank', '?job='],
  ])('a %s job value stays on the homepage with zero RPC calls and no redirect', async (_l, search) => {
    setSearch(search);
    renderLanding();
    await waitFor(() => expect(screen.getByTestId('hero-load-calculator')).toBeInTheDocument());
    expect(rpcMock).not.toHaveBeenCalled();
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(screen.queryByTestId('home-targeted-job-card')).not.toBeInTheDocument();
  });

  it('a valid UUID job link goes straight to Find Work for that job, no homepage RPC', async () => {
    setSearch(`?job=${JOB_ID}`);
    renderLanding();
    await waitFor(() =>
      expect(navigateSpy).toHaveBeenCalledWith(`/find-work?job=${JOB_ID}`, { replace: true }),
    );
    expect(rpcMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('home-targeted-job-card')).not.toBeInTheDocument();
  });
});

describe('HP-3C — campaign context and untouched handoff', () => {
  it('campaign-only links cause no RPC, no storage, and no visible campaign claim', async () => {
    setSearch('?campaign=tiktok_houston_otr&utm_source=tiktok');
    const { container } = renderLanding();
    await waitFor(() => expect(screen.getByTestId('hero-load-calculator')).toBeInTheDocument());
    expect(rpcMock).not.toHaveBeenCalled();
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
    expect(container.textContent ?? '').not.toMatch(/tiktok/i);
  });

  it('job plus campaign redirects with only the job id, no campaign data carried', async () => {
    setSearch(`?job=${JOB_ID}&campaign=tiktok_houston_otr&utm_source=tiktok`);
    renderLanding();
    await waitFor(() => expect(navigateSpy).toHaveBeenCalledTimes(1));
    const dest = navigateSpy.mock.calls[0][0] as string;
    expect(dest).toBe(`/find-work?job=${JOB_ID}`);
    expect(dest).not.toMatch(/campaign|utm_|tiktok/i);
    expect(sessionStorage.getItem(HOME_INTAKE_SNAPSHOT_KEY)).toBeNull();
    expect(rpcMock).not.toHaveBeenCalled();
  });

  it('the deep-link surfaces write nothing and add no persistence', () => {
    expect(CONTEXT_SRC).not.toMatch(/localStorage|sessionStorage|document\.cookie|insert\(|update\(|upsert\(/);
    expect(CONTEXT_SRC).not.toMatch(/calculateOpportunityMatch|opportunityProfit|net pay|take-home/i);
    // Only one RPC call site exists in the targeted-job surface, and the
    // homepage no longer mounts it (Dec 21, 2026 company redesign).
    expect(CONTEXT_SRC.match(/supabase\.rpc\(/g) ?? []).toHaveLength(1);
    expect(LANDING_SRC).not.toContain('HomeTargetedJobContext');
    expect(LANDING_SRC).toContain('/find-work?job=');
  });
});
