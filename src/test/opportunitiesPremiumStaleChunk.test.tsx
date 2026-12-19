// Opportunities premium layout + stale-chunk recovery (Dec 19 2026).
// Bert: first click on Opportunities showed "Something went wrong",
// reload worked. Root cause: dashboard tabs lazy-loaded without the
// one-shot chunk retry top-level routes had, so a tab open across a
// deploy requested a chunk filename that no longer exists.
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { loadWithChunkRetry, isChunkLoadError } from '@/lib/lazyWithRetry';
import { GUIDE_TOPICS } from '@/components/assistant/guidedTopics';

const state = vi.hoisted(() => ({
  opportunities: [] as any[],
  saved: [] as any[],
  isLoading: false,
  isError: false,
  error: null as Error | null,
  profile: null as any,
  profileLoading: false,
}));

vi.mock('@/hooks/opportunities/useOpportunities', () => ({
  useOpportunities: () => ({
    opportunities: state.opportunities,
    isLoading: state.isLoading,
    isError: state.isError,
    error: state.error,
    refetch: vi.fn(),
  }),
}));
vi.mock('@/hooks/opportunities/useSavedOpportunities', () => ({
  useSavedOpportunities: () => ({
    saved: state.saved,
    save: { mutate: vi.fn(), isPending: false },
    unsave: { mutate: vi.fn(), isPending: false },
  }),
}));
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => ({ isPro: false, isLoading: false, error: null }),
}));
vi.mock('@/hooks/opportunities/useDriverOpportunityProfile', () => ({
  useDriverOpportunityProfile: () => ({
    profile: state.profile,
    isLoading: state.profileLoading,
    isError: false,
    error: null,
    refetch: vi.fn(),
    upsertProfile: { mutate: vi.fn(), isPending: false },
    deleteProfile: { mutate: vi.fn(), isPending: false },
  }),
}));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), message: vi.fn() }),
}));
vi.mock('@/components/opportunities/OpportunityCard', () => ({
  OpportunityCard: ({ opportunity, onView }: any) => (
    <button data-testid={`card-${opportunity.id}`} onClick={onView}>
      Open {opportunity.title}
    </button>
  ),
}));
vi.mock('@/components/opportunities/OpportunityDetail', () => ({
  OpportunityDetail: ({ onBack }: any) => <button onClick={onBack}>Detail Back</button>,
}));
vi.mock('@/components/opportunities/DriverOpportunityProfile', () => ({
  DriverOpportunityProfile: ({ onBack }: any) => <button onClick={onBack}>Prefs Back</button>,
}));
vi.mock('@/components/opportunities/DriverApplicationsPanel', () => ({
  DriverApplicationsPanel: ({ onBack }: any) => <button onClick={onBack}>Apps Back</button>,
}));
vi.mock('@/components/opportunities/DriverReferralsPanel', () => ({
  DriverReferralsPanel: ({ onBack }: any) => <button onClick={onBack}>Referrals Back</button>,
}));

import { OpportunitiesPage } from '@/components/opportunities/OpportunitiesPage';

function row(id: string, title: string) {
  return {
    id,
    title,
    published_at: '2026-12-19T00:00:00Z',
    created_at: '2026-12-19T00:00:00Z',
  } as any;
}

function fakeDeps(overrides: Partial<any> = {}) {
  const store = new Map<string, string>();
  return {
    store,
    deps: {
      reload: vi.fn(),
      storage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
      delay: vi.fn(async () => {}),
      now: () => 1_000_000,
      ...overrides,
    },
  };
}

const chunkErr = () =>
  new TypeError('Failed to fetch dynamically imported module: https://haultrackerpro.com/assets/OpportunitiesPage-old.js');

describe('stale-chunk recovery', () => {
  it('recognizes chunk-load errors only', () => {
    expect(isChunkLoadError(chunkErr())).toBe(true);
    expect(isChunkLoadError(new Error('Loading chunk 42 failed'))).toBe(true);
    expect(isChunkLoadError(new Error('Network request failed'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it('retries once and succeeds without reloading (transient failure)', async () => {
    const { deps } = fakeDeps();
    const factory = vi
      .fn()
      .mockRejectedValueOnce(chunkErr())
      .mockResolvedValueOnce({ default: () => null });
    await expect(loadWithChunkRetry(factory as any, 'OpportunitiesPage', deps)).resolves.toBeTruthy();
    expect(factory).toHaveBeenCalledTimes(2);
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it('reloads exactly once when the chunk is stale, keeping fallback pending', async () => {
    const { deps, store } = fakeDeps();
    const factory = vi.fn().mockRejectedValue(chunkErr());
    const pending = loadWithChunkRetry(factory as any, 'OpportunitiesPage', deps);
    let settled = false;
    void pending.then(() => { settled = true; }, () => { settled = true; });
    await vi.waitFor(() => expect(deps.reload).toHaveBeenCalledTimes(1));
    expect(store.get('lwr:OpportunitiesPage')).toBe('1000000');
    expect(settled).toBe(false);
  });

  it('never reload-loops: a fresh guard throws to the error boundary instead', async () => {
    const { deps, store } = fakeDeps();
    store.set('lwr:OpportunitiesPage', '999000'); // 1s ago, inside guard window
    const factory = vi.fn().mockRejectedValue(chunkErr());
    await expect(loadWithChunkRetry(factory as any, 'OpportunitiesPage', deps)).rejects.toThrow(
      /dynamically imported/,
    );
    expect(deps.reload).not.toHaveBeenCalled();
  });

  it('successful load clears the guard so a later deploy can recover again', async () => {
    const { deps, store } = fakeDeps();
    store.set('lwr:OpportunitiesPage', '1');
    const factory = vi.fn().mockResolvedValue({ default: () => null });
    await loadWithChunkRetry(factory as any, 'OpportunitiesPage', deps);
    expect(store.has('lwr:OpportunitiesPage')).toBe(false);
  });

  it('non-chunk errors throw immediately with no retry or reload', async () => {
    const { deps } = fakeDeps();
    const factory = vi.fn().mockRejectedValue(new Error('boom'));
    await expect(loadWithChunkRetry(factory as any, 'OpportunitiesPage', deps)).rejects.toThrow('boom');
    expect(factory).toHaveBeenCalledTimes(1);
    expect(deps.reload).not.toHaveBeenCalled();
  });
});

describe('Opportunities premium layout', () => {
  beforeEach(() => {
    state.opportunities = [];
    state.saved = [];
    state.isLoading = false;
    state.isError = false;
    state.error = null;
    state.profile = null;
    state.profileLoading = false;
  });

  it('empty state: verdict first, compact tiles, saved KPI, honest empty copy', () => {
    render(<OpportunitiesPage onUpgrade={vi.fn()} onFindWork={vi.fn()} />);
    expect(screen.getByText(/No openings posted yet/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Find Work/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Set Preferences/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View My Requests/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /View My Referrals/ })).toBeInTheDocument();
    expect(screen.getByText('Saved')).toBeInTheDocument();
    expect(screen.getByText('No opportunities yet')).toBeInTheDocument();
    expect(screen.getByText(/Showing 0 of 0/)).toBeInTheDocument();
  });

  it('populated: verdict counts, results count, Saved only filter narrows list', async () => {
    state.opportunities = [row('a', 'Alpha Reefer'), row('b', 'Beta Flatbed')];
    state.saved = [{ opportunity_id: 'b' }];
    render(<OpportunitiesPage onUpgrade={vi.fn()} onFindWork={vi.fn()} />);
    expect(screen.getByText(/2 openings to compare/)).toBeInTheDocument();
    expect(screen.getByText(/1 saved by you/)).toBeInTheDocument();
    expect(screen.getByText(/Showing 2 of 2/)).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Saved only'));
    expect(screen.getByText(/Showing 1 of 2/)).toBeInTheDocument();
    expect(screen.queryByTestId('card-a')).toBeNull();
    expect(screen.getByTestId('card-b')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Reset filters \(1\)/ }));
    expect(screen.getByText(/Showing 2 of 2/)).toBeInTheDocument();
  });

  it('loading: labelled skeletons, no empty-state flash', () => {
    state.isLoading = true;
    state.profileLoading = true;
    render(<OpportunitiesPage onUpgrade={vi.fn()} onFindWork={vi.fn()} />);
    expect(screen.getByText(/Loading openings for you/)).toBeInTheDocument();
    expect(screen.getByLabelText('Loading opportunities')).toBeInTheDocument();
    expect(screen.getByLabelText('Loading your preferences')).toBeInTheDocument();
    expect(screen.queryByText('No opportunities yet')).toBeNull();
    expect(screen.queryByText('Complete Your Opportunity Preferences')).toBeNull();
  });

  it('error: alert role with retry, no list', () => {
    state.isError = true;
    state.error = new Error('rpc unavailable');
    render(<OpportunitiesPage onUpgrade={vi.fn()} onFindWork={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Unable to load opportunities');
    expect(screen.getByRole('button', { name: /Retry/ })).toBeInTheDocument();
  });

  it('guided help explains the new layout for drivers', () => {
    const topic = GUIDE_TOPICS.self_driver.find((t) => t.id === 'opportunities');
    expect(topic).toBeTruthy();
    expect(topic!.body).toMatch(/Saved only/);
    expect(topic!.body).toMatch(/My Requests/);
    expect(topic!.links?.some((l) => l.to === '/dashboard?page=opportunities')).toBe(true);
  });
});
