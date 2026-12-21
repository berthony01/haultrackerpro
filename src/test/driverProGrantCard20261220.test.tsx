import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { DriverProGrant } from '@/lib/driverProGrant';

let mockGrant: DriverProGrant | null = null;
let mockSub: { planKey: string; status: string; currentPeriodEnd: string | null; isLoading: boolean } = {
  planKey: 'free',
  status: 'free',
  currentPeriodEnd: null,
  isLoading: false,
};
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => mockSub,
}));
vi.mock('@/hooks/useDriverProGrant', () => ({
  useDriverProGrant: () => ({
    grant: mockGrant,
    claimGrant: vi.fn(),
    claiming: false,
    claimError: null,
    isLoading: false,
  }),
}));

import { DriverProGrantCard } from '@/components/billing/DriverProGrantCard';

const base: DriverProGrant = {
  user_id: 'u1',
  campaign: 'existing_driver_20261220',
  status: 'available',
  claim_deadline: '2027-03-20T21:09:00Z',
  claimed_at: null,
  starts_at: null,
  ends_at: null,
};

function renderCard() {
  return render(
    <MemoryRouter>
      <DriverProGrantCard />
    </MemoryRouter>,
  );
}

describe('DriverProGrantCard', () => {
  beforeEach(() => {
    mockGrant = null;
    mockSub = { planKey: 'free', status: 'free', currentPeriodEnd: null, isLoading: false };
  });

  it('renders nothing without a grant', () => {
    const { container } = renderCard();
    expect(container.textContent).toBe('');
  });

  it('claim state: no card, starts at claim, deadline, returns to Free', () => {
    mockGrant = base;
    renderCard();
    expect(screen.getByTestId('driver-pro-grant-claim')).toBeTruthy();
    expect(screen.getByText(/Claim your free month of Driver Pro/)).toBeTruthy();
    expect(screen.getByText(/No card required/)).toBeTruthy();
    expect(screen.getByText(/start\s+when you tap Claim/)).toBeTruthy();
    expect(screen.getByText(/return to the Free plan automatically/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Claim my free month/ })).toBeTruthy();
  });

  it('active state: end date, nothing renews or charges, no portal', () => {
    mockGrant = {
      ...base,
      status: 'active',
      claimed_at: new Date().toISOString(),
      starts_at: new Date().toISOString(),
      ends_at: new Date(Date.now() + 20 * 86400000).toISOString(),
    };
    mockSub = {
      planKey: 'pro_monthly',
      status: 'trialing',
      currentPeriodEnd: mockGrant.ends_at,
      isLoading: false,
    };
    renderCard();
    expect(screen.getByTestId('driver-pro-grant-active')).toBeTruthy();
    expect(screen.getByText(/nothing renews, and nothing will be\s+charged/)).toBeTruthy();
    expect(screen.queryByText(/Manage Subscription/)).toBeNull();
    expect(screen.queryByText(/Renews:/)).toBeNull();
  });

  it('expired and lapsed grants render nothing', () => {
    mockGrant = { ...base, status: 'expired' };
    expect(renderCard().container.textContent).toBe('');
    mockGrant = { ...base, status: 'lapsed' };
    expect(renderCard().container.textContent).toBe('');
  });
});

describe('DriverProGrantCard audit fixes D-1/D-2', () => {
  beforeEach(() => {
    mockGrant = null;
    mockSub = { planKey: 'free', status: 'free', currentPeriodEnd: null, isLoading: false };
  });
  const activeGrant = (): DriverProGrant => ({
    ...base,
    status: 'active',
    claimed_at: new Date().toISOString(),
    starts_at: new Date().toISOString(),
    ends_at: new Date(Date.now() + 20 * 86400000).toISOString(),
  });

  it('D-1: no claim offer to a holder who already subscribed (paid Pro)', () => {
    mockGrant = base;
    mockSub = { planKey: 'pro_monthly', status: 'active', currentPeriodEnd: new Date(Date.now() + 30 * 86400000).toISOString(), isLoading: false };
    expect(renderCard().container.textContent).toBe('');
  });

  it('D-1: no claim offer while past due or on a Stripe-backed preview', () => {
    mockGrant = base;
    mockSub = { planKey: 'pro_yearly', status: 'past_due', currentPeriodEnd: null, isLoading: false };
    expect(renderCard().container.textContent).toBe('');
    mockSub = { planKey: 'pro_monthly', status: 'trialing', currentPeriodEnd: new Date(Date.now() + 7 * 86400000).toISOString(), isLoading: false };
    expect(renderCard().container.textContent).toBe('');
  });

  it('D-1: claim offer still shows to a Free holder', () => {
    mockGrant = base;
    renderCard();
    expect(screen.getByTestId('driver-pro-grant-claim')).toBeTruthy();
  });

  it('D-2: subscribe then cancel inside the window shows no active-month copy', () => {
    mockGrant = activeGrant();
    mockSub = { planKey: 'free', status: 'canceled', currentPeriodEnd: null, isLoading: false };
    const { container } = renderCard();
    expect(container.textContent).toBe('');
    expect(screen.queryByText(/free Driver Pro month is active/)).toBeNull();
  });

  it('D-2: paid subscription wins over the active grant card', () => {
    mockGrant = activeGrant();
    mockSub = { planKey: 'pro_monthly', status: 'active', currentPeriodEnd: new Date(Date.now() + 30 * 86400000).toISOString(), isLoading: false };
    expect(renderCard().container.textContent).toBe('');
  });

  it('nothing flashes while subscription state is loading', () => {
    mockGrant = base;
    mockSub = { planKey: 'free', status: 'free', currentPeriodEnd: null, isLoading: true };
    expect(renderCard().container.textContent).toBe('');
  });
});
