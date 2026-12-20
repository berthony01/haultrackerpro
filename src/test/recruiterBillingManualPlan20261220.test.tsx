// Recruiter billing dead-end fix (Dec 20, 2026): a manual/comped active
// recruiter plan (no Stripe customer/subscription) must read as an
// included plan, never as Stripe billing, with no silent Manage billing
// button and no checkout conversion. Real Stripe-backed plans keep the
// portal path, with prepareTab, error toast, and popup-blocked fallback.

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';

const billingMocks = vi.hoisted(() => ({
  hook: null as Record<string, unknown> | null,
}));
const toastMocks = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));

vi.mock('sonner', () => ({
  toast: {
    success: (...a: unknown[]) => toastMocks.success(...a),
    error: (...a: unknown[]) => toastMocks.error(...a),
  },
}));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({
    user: { id: 'user-1', email: 'owner@example.com' },
    signOut: vi.fn(),
  }),
}));
vi.mock('@/hooks/opportunities/useRecruiterProfile', () => ({
  useRecruiterProfile: () => ({
    profile: {
      id: 'rec-1',
      company_name: 'Real Freight LLC',
      verification_status: 'approved',
      status: 'active',
      hiring_states: [],
      equipment_types: [],
    },
    isLoading: false,
  }),
}));
vi.mock('@/hooks/opportunities/useRecruiterBilling', async () => {
  const actual = await vi.importActual<
    typeof import('@/hooks/opportunities/useRecruiterBilling')
  >('@/hooks/opportunities/useRecruiterBilling');
  return {
    ...actual,
    useRecruiterBilling: () => billingMocks.hook,
  };
});
vi.mock('@/components/DeleteAccountModal', () => ({
  DeleteAccountModal: () => null,
}));
vi.mock('@/components/SendFeedbackModal', () => ({
  SendFeedbackModal: () => null,
}));
vi.mock('@/components/notifications/NotificationPreferencesPanel', () => ({
  NotificationPreferencesPanel: () => null,
}));
vi.mock('@/components/TelegramConnectionSection', () => ({
  TelegramConnectionSection: () => null,
}));
vi.mock(
  '@/components/opportunities/recruiter/DispatchTelegramGroupSection',
  () => ({ DispatchTelegramGroupSection: () => null }),
);

import { RecruiterBillingPanel } from '@/components/opportunities/RecruiterBillingPanel';
import { RecruiterSettingsView } from '@/components/opportunities/recruiter/RecruiterSettingsView';
import {
  canOpenRecruiterBillingPortal,
  canStartCheckout,
  deriveRecruiterBillingUiState,
  isManualRecruiterPlan,
  shouldShowManageBilling,
  stateHeadline,
  type DeriveStateInput,
} from '@/lib/opportunities/recruiterBillingState';

const baseInput: DeriveStateInput = {
  profileLoading: false,
  billingLoading: false,
  profileMissing: false,
  suspended: false,
  premiumEligible: true,
  subscriptionStatusRaw: 'active',
  hasSubscriptionRow: true,
  hasStripeCustomerId: false,
  hasStripeSubscriptionId: false,
  starting: null,
  portalOpening: false,
  popupBlockedCheckout: null,
  popupBlockedPortal: null,
  serverProgress: null,
  supportError: null,
  retryableError: null,
};

function makeHook(overrides: Record<string, unknown> = {}) {
  return {
    plan: 'growth',
    status: 'active',
    limit: 15,
    activeCount: 2,
    isBillingActive: true,
    isLoading: false,
    billing: {
      plan: 'growth',
      status: 'active',
      stripe_customer_id: null,
      stripe_subscription_id: null,
    },
    isManualPlan: true,
    hasStripeCustomer: false,
    hasStripeSubscription: false,
    canOpenBillingPortal: false,
    retryableError: null,
    uiState: { kind: 'manual_active' },
    canStartCheckout: false,
    showManageBilling: false,
    checkStatus: { visible: false, clickable: false },
    headline:
      'Your recruiter plan is included on this account. No Stripe subscription is attached, so there is no billing portal. Contact support to change this plan.',
    checkServerStatus: vi.fn(),
    prepareTab: vi.fn(),
    refresh: vi.fn(),
    entitlementSource: 'recruiter_subscription',
    businessEntitlementState: 'resolved',
    billingManagementContext: 'recruiter',
    effectiveRecruiterPlan: 'growth',
    startCheckout: { isPending: false, mutate: vi.fn() },
    openPortal: { isPending: false, mutate: vi.fn() },
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => cleanup());

describe('manual/comped recruiter plan state', () => {
  it('active with no Stripe IDs is manual_active, no checkout, no portal', () => {
    const state = deriveRecruiterBillingUiState(baseInput);
    expect(state.kind).toBe('manual_active');
    expect(canStartCheckout(state)).toBe(false);
    expect(shouldShowManageBilling(state, false)).toBe(false);
    expect(stateHeadline(state)).toMatch(/included on this account/i);
    expect(stateHeadline(state)).toMatch(/No Stripe subscription/i);
    expect(stateHeadline(state)).not.toMatch(/subscription is active/i);
  });

  it('real Stripe active stays sub_active and portal needs a customer', () => {
    const state = deriveRecruiterBillingUiState({
      ...baseInput,
      hasStripeCustomerId: true,
      hasStripeSubscriptionId: true,
    });
    expect(state.kind).toBe('sub_active');
    expect(canStartCheckout(state)).toBe(false);
    expect(shouldShowManageBilling(state, true)).toBe(true);
    expect(canOpenRecruiterBillingPortal({ stripeCustomerId: 'cus_1' })).toBe(true);
    // Subscription ID alone cannot open the portal.
    expect(canOpenRecruiterBillingPortal({ stripeCustomerId: null })).toBe(false);
  });

  it('no-card trial is not manual', () => {
    expect(
      isManualRecruiterPlan({
        plan: 'starter',
        status: 'trialing',
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      }),
    ).toBe(false);
    expect(
      isManualRecruiterPlan({
        plan: 'growth',
        status: 'active',
        stripeCustomerId: null,
        stripeSubscriptionId: null,
      }),
    ).toBe(true);
  });

  it('retryable error surfaces on sub_active and manual_active without enabling checkout', () => {
    const stripe = deriveRecruiterBillingUiState({
      ...baseInput,
      hasStripeCustomerId: true,
      hasStripeSubscriptionId: true,
      retryableError: 'Portal failed. Try again.',
    });
    expect(stripe.kind).toBe('sub_active');
    expect(
      (stripe as { retryableError?: string }).retryableError,
    ).toBe('Portal failed. Try again.');
    expect(canStartCheckout(stripe)).toBe(false);

    const manual = deriveRecruiterBillingUiState({
      ...baseInput,
      retryableError: 'Portal failed. Try again.',
    });
    expect(manual.kind).toBe('manual_active');
    expect(
      (manual as { retryableError?: string }).retryableError,
    ).toBe('Portal failed. Try again.');
    expect(canStartCheckout(manual)).toBe(false);
  });
});

describe('billing panel rendering', () => {
  it('manual Growth: included label, no Manage Billing, plan buttons explain support path', () => {
    billingMocks.hook = makeHook();
    render(<RecruiterBillingPanel />);
    expect(screen.getByTestId('recruiter-manual-plan-notice')).toHaveTextContent(
      /Growth included on this account/i,
    );
    expect(screen.getByTestId('recruiter-manual-plan-notice')).toHaveTextContent(
      /No Stripe subscription is attached/i,
    );
    expect(screen.queryByTestId('recruiter-manage-billing')).toBeNull();
    const growth = screen.getByTestId('recruiter-plan-button-growth');
    expect(growth).toBeDisabled();
    expect(growth).toHaveTextContent(/Included/i);
    const starter = screen.getByTestId('recruiter-plan-button-starter');
    expect(starter).toBeDisabled();
    expect(starter).toHaveTextContent(/Contact support to change/i);
    expect(screen.getByText(/No Stripe billing is attached/i)).toBeTruthy();
    expect(screen.queryByText(/Billing is processed securely by Stripe/i)).toBeNull();
  });

  it('manual panel renders retryable error banner over the included state', () => {
    billingMocks.hook = makeHook({
      retryableError: 'Something went wrong. Please try again.',
      uiState: {
        kind: 'manual_active',
        retryableError: 'Something went wrong. Please try again.',
      },
    });
    render(<RecruiterBillingPanel />);
    expect(screen.getByTestId('recruiter-billing-retryable-error')).toHaveTextContent(
      /Something went wrong/i,
    );
  });

  it('real Stripe Growth: Manage Billing shown, current plan Active', () => {
    billingMocks.hook = makeHook({
      isManualPlan: false,
      hasStripeCustomer: true,
      hasStripeSubscription: true,
      canOpenBillingPortal: true,
      billing: {
        plan: 'growth',
        status: 'active',
        stripe_customer_id: 'cus_1',
        stripe_subscription_id: 'sub_1',
      },
      uiState: { kind: 'sub_active' },
      showManageBilling: true,
      headline: 'Your recruiter subscription is active.',
    });
    render(<RecruiterBillingPanel />);
    expect(screen.getByTestId('recruiter-manage-billing')).toBeTruthy();
    expect(screen.queryByTestId('recruiter-manual-plan-notice')).toBeNull();
    expect(screen.getByTestId('recruiter-plan-button-growth')).toHaveTextContent(
      /Active/i,
    );
  });
});

describe('recruiter settings billing', () => {
  function renderSettings() {
    return render(
      <MemoryRouter>
        <RecruiterSettingsView onBack={vi.fn()} onOpenBilling={vi.fn()} />
      </MemoryRouter>,
    );
  }

  it('manual Growth: no silent Manage billing button, plain included message', () => {
    billingMocks.hook = makeHook();
    renderSettings();
    expect(screen.queryByTestId('recruiter-settings-manage-billing')).toBeNull();
    expect(screen.getByTestId('recruiter-settings-manual-plan')).toHaveTextContent(
      /No Stripe subscription is attached, so there is no billing portal/i,
    );
    expect(screen.getByText(/Growth included/i)).toBeTruthy();
    expect(screen.getAllByText(/No Stripe subscription/i).length).toBeGreaterThan(0);
    expect(screen.queryByText('Active', { exact: true })).toBeNull();
  });

  it('Stripe-backed: portal click prepares tab first, error toasts and shows fallback link', async () => {
    const prepareTab = vi.fn();
    const mutate = vi.fn(
      (
        _vars: unknown,
        opts: { onError: (e: Error & { fallbackUrl?: string }) => void },
      ) => {
        const err = new Error(
          'Your browser blocked the billing portal tab.',
        ) as Error & { fallbackUrl?: string };
        err.fallbackUrl = 'https://billing.stripe.com/session/test';
        opts.onError(err);
      },
    );
    billingMocks.hook = makeHook({
      isManualPlan: false,
      hasStripeCustomer: true,
      hasStripeSubscription: true,
      canOpenBillingPortal: true,
      billing: {
        plan: 'growth',
        status: 'active',
        stripe_customer_id: 'cus_1',
        stripe_subscription_id: 'sub_1',
      },
      uiState: { kind: 'sub_active' },
      prepareTab,
      openPortal: { isPending: false, mutate },
    });
    renderSettings();
    await userEvent.click(screen.getByTestId('recruiter-settings-manage-billing'));
    expect(prepareTab).toHaveBeenCalledTimes(1);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(prepareTab.mock.invocationCallOrder[0]).toBeLessThan(
      mutate.mock.invocationCallOrder[0],
    );
    await waitFor(() =>
      expect(toastMocks.error).toHaveBeenCalledWith(
        expect.stringMatching(/blocked the billing portal/i),
      ),
    );
    const fallback = screen.getByTestId('recruiter-settings-portal-fallback');
    expect(fallback.getAttribute('href')).toBe(
      'https://billing.stripe.com/session/test',
    );
  });

  it('settings renders retryable billing error instead of staying silent', () => {
    billingMocks.hook = makeHook({
      isManualPlan: false,
      canOpenBillingPortal: true,
      retryableError: 'We could not open billing. Please try again.',
      billing: {
        plan: 'growth',
        status: 'active',
        stripe_customer_id: 'cus_1',
        stripe_subscription_id: 'sub_1',
      },
    });
    renderSettings();
    expect(screen.getByTestId('recruiter-settings-billing-error')).toHaveTextContent(
      /could not open billing/i,
    );
  });
});
