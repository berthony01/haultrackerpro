import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { DriverProGrant } from '@/lib/driverProGrant';

let mockGrant: DriverProGrant | null = null;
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
