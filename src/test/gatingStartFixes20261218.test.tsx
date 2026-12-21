import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HelmetProvider } from 'react-helmet-async';
import { readFileSync } from 'fs';
import {
  eligibleTrialFamilies,
  plainTrialError,
  driverProState,
  TRIAL_OFFERS,
  type TrialEligibilityInput,
} from '@/lib/planTrials';

const state: any = {};
vi.mock('@/hooks/useUserCapabilities', () => ({
  useUserCapabilities: () => state.caps,
}));
vi.mock('@/hooks/useAgency', () => ({
  useMyAgency: () => state.myAgency,
}));
vi.mock('@/hooks/useAgencyEntitlement', () => ({
  useAgencyEntitlement: () => state.agencyEnt,
}));
vi.mock('@/hooks/useActingContext', () => ({
  useActingContext: () => state.acting,
}));
vi.mock('@/hooks/usePlanTrials', () => ({
  usePlanTrials: () => ({ trials: [], startTrial: vi.fn(), starting: false, isLoading: false }),
}));
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => ({ isLoading: false, planKey: 'free', status: 'free', currentPeriodEnd: null, isPro: false }),
}));
vi.mock('@/hooks/recruiter/useRecruiterStaffWorkspace', () => ({
  useRecruiterStaffWorkspace: () => ({ workspaces: [], selectedWorkspace: null, requiresSelection: false, isLoading: false, error: null, selectWorkspace: vi.fn(), clearSelection: vi.fn() }),
}));
vi.mock('@/hooks/recruiter/useRecruiterStaffPermissions', () => ({
  useRecruiterStaffPermissions: () => ({ canViewLoads: false, canDispatchLoads: false, canUpdateLoadStatus: false, isLoading: false }),
}));
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: async () => ({ data: null, error: null }), from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) }) },
}));
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CapabilityLauncher from '@/pages/CapabilityLauncher';

const baseCaps = {
  isLoading: false,
  error: null,
  driverCapabilityStatus: 'active',
  recruiterCapabilityStatus: 'setup',
  activateDriverWorkspace: vi.fn(),
  activateDriverWorkspacePending: false,
};
function fixture(over: any = {}) {
  state.caps = { ...baseCaps, ...(over.caps ?? {}) };
  state.myAgency = over.myAgency ?? {
    isLoading: false,
    data: { id: 'a1', status: 'active', my_role: 'agency_owner', name: 'Agency' },
  };
  state.agencyEnt = over.agencyEnt ?? {
    isLoading: false,
    entitlement: { planKey: 'agency_starter', status: 'trialing', stripeSubscriptionId: null },
  };
  state.acting = over.acting ?? { exitActingAs: vi.fn(), managedDrivers: [], isLoadingManagedDrivers: false };
}
function renderLauncher() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <HelmetProvider>
        <MemoryRouter>
          <CapabilityLauncher />
        </MemoryRouter>
      </HelmetProvider>
    </QueryClientProvider>,
  );
}

describe('gating/start launcher fixture', () => {
  beforeEach(() => fixture());

  it('status-aware chips, muted invite-only seats last, conditional trials', () => {
    const { container } = renderLauncher();
    expect(screen.getByText('Finish setup · Step 1')).toBeInTheDocument();
    expect(screen.getByText('Continue setup')).toBeInTheDocument();
    expect(screen.getByText('Agency Starter · Trial')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Plan trials' })).toBeInTheDocument();
    // Driver free + agency trialing show; recruiter still in setup hides.
    expect(screen.getByTestId('trial-offer-driver')).toBeInTheDocument();
    expect(screen.getByTestId('trial-offer-agency')).toBeInTheDocument();
    expect(screen.queryByTestId('trial-offer-recruiter')).toBeNull();
    const tiles = Array.from(container.querySelectorAll('[data-capability]'));
    const ids = tiles.map((t) => t.getAttribute('data-capability'));
    // Assistant before dispatch/safety; invite-only seats last.
    expect(ids.indexOf('assistant')).toBeLessThan(ids.indexOf('dispatch'));
    expect(ids.slice(-2)).toEqual(['dispatch', 'safety']);
    for (const id of ['dispatch', 'safety']) {
      const el = container.querySelector(`[data-capability="${id}"]`) as HTMLElement;
      expect(el.tagName).not.toBe('BUTTON');
      expect(el.getAttribute('data-tile-state')).toBe('muted');
      expect(el.textContent).not.toContain('Included');
    }
    // App-shell theme + Step 6 compact rows (same list phone and computer).
    expect(container.querySelector('.app-shell')).not.toBeNull();
    expect(container.querySelector('.max-w-3xl')).not.toBeNull();
    expect(container.querySelector('[data-testid="your-workspace-rows"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="your-workspace-rows"] .md\\:grid-cols-3')).toBeNull();
    expect(container.querySelector('[data-testid="add-workspace-rows"]')).not.toBeNull();
  });

  it('suspended recruiter and disabled agency are never Included and not buttons', () => {
    fixture({
      caps: { recruiterCapabilityStatus: 'suspended' },
      myAgency: { isLoading: false, data: { id: 'a1', status: 'disabled', my_role: 'agency_owner' } },
    });
    const { container } = renderLauncher();
    expect(screen.getByText('Recruiter access suspended')).toBeInTheDocument();
    expect(screen.getByText('Agency disabled')).toBeInTheDocument();
    for (const id of ['recruiter', 'agency']) {
      const el = container.querySelector(`[data-capability="${id}"]`) as HTMLElement;
      expect(el.tagName).not.toBe('BUTTON');
      expect(el.textContent).not.toContain('Included');
    }
    expect(screen.queryByTestId('trial-offer-agency')).toBeNull();
    expect(screen.queryByTestId('trial-offer-recruiter')).toBeNull();
  });

  it('loading skeleton until capabilities settle, no tile jump', () => {
    fixture({ caps: { isLoading: true } });
    const { container } = renderLauncher();
    expect(screen.getByTestId('start-loading')).toBeInTheDocument();
    expect(container.querySelectorAll('[data-capability]')).toHaveLength(0);
  });
});

const elig = (over: Partial<TrialEligibilityInput> = {}): TrialEligibilityInput => ({
  driverStatus: 'active',
  driverPaidPro: false,
  driverTrialActive: false,
  recruiterStatus: 'active',
  recruiterPaidActive: false,
  agencyExists: true,
  agencyEntitlementStatus: 'cancelled',
  agencyTrialActive: false,
  ...over,
});

describe('trial eligibility', () => {
  it('all prerequisites met shows all three', () => {
    expect(eligibleTrialFamilies(elig())).toEqual(['driver', 'recruiter', 'agency']);
  });
  it('driver needs active workspace and not paid Pro', () => {
    expect(eligibleTrialFamilies(elig({ driverStatus: 'none' }))).not.toContain('driver');
    expect(eligibleTrialFamilies(elig({ driverPaidPro: true }))).not.toContain('driver');
    expect(eligibleTrialFamilies(elig({ driverPaidPro: false, driverTrialActive: true }))).toContain('driver');
  });
  it('recruiter needs setup complete and not paid', () => {
    expect(eligibleTrialFamilies(elig({ recruiterStatus: 'setup' }))).not.toContain('recruiter');
    expect(eligibleTrialFamilies(elig({ recruiterPaidActive: true }))).not.toContain('recruiter');
  });
  it('agency needs an agency and no paid/manual_beta entitlement', () => {
    expect(eligibleTrialFamilies(elig({ agencyExists: false }))).not.toContain('agency');
    expect(eligibleTrialFamilies(elig({ agencyEntitlementStatus: 'active' }))).not.toContain('agency');
    expect(eligibleTrialFamilies(elig({ agencyEntitlementStatus: 'manual_beta' }))).not.toContain('agency');
    expect(eligibleTrialFamilies(elig({ agencyEntitlementStatus: 'trialing', agencyTrialActive: true }))).toContain('agency');
  });
  it('recruiter Starter copy promises no contracts (Growth/Fleet only)', () => {
    expect(TRIAL_OFFERS.recruiter.preview.toLowerCase()).not.toContain('contract');
  });
});

describe('plain trial errors never leak raw codes', () => {
  const codes = [
    'create_agency_first',
    'paid_plan_already_active',
    'business_plan_already_active',
    'trial_already_used',
    'business_trial_already_active',
    'driver_workspace_required',
    'complete_recruiter_profile_first',
  ];
  for (const code of codes) {
    it(code, () => {
      const msg = plainTrialError(new Error(code));
      expect(msg).not.toContain(code);
      expect(msg.length).toBeGreaterThan(20);
    });
  }
  it('unknown errors get a plain fallback', () => {
    expect(plainTrialError(new Error('pg connection exploded'))).not.toContain('exploded');
  });
});

describe('driverProState expiry-exact', () => {
  const future = new Date(Date.now() + 86400000).toISOString();
  const past = new Date(Date.now() - 86400000).toISOString();
  it('active pro is paid, unexpired trial counts, expired does not', () => {
    expect(driverProState('pro_monthly', 'active', null)).toEqual({ paidPro: true, trialActive: false });
    expect(driverProState('pro_monthly', 'trialing', future)).toEqual({ paidPro: false, trialActive: true });
    expect(driverProState('pro_monthly', 'trialing', past)).toEqual({ paidPro: false, trialActive: false });
    expect(driverProState('free', 'active', future)).toEqual({ paidPro: false, trialActive: false });
  });
});

describe('server + edge gating strings', () => {
  const read = (p: string) => readFileSync(p, 'utf8');
  it('migration restores permission checks and locks', () => {
    const s = read('supabase/migrations/20261218160000_gating_start_fixes.sql');
    expect(s).toContain('driver_has_active_pro(da.driver_user_id)');
    expect(s).toContain('_agency_delegation_operationally_active');
    expect(s).toContain('da.expires_at > now()');
    expect(s).toContain("ae.status = 'trialing' AND ae.current_period_end > now()");
    expect(s).toContain('business_plan_already_active');
    expect(s).toContain('stripe_subscription_id=NULL');
    expect(s).toContain('|plan_trial');
    expect(s).toContain('|assistant_one_driver');
    expect(s).toContain("'accept_my_pending_assistant_invite'");
  });
  it('edge Pro gates check plan key and trial expiry', () => {
    for (const f of ['ai-insight', 'rewrite-contract-clause', 'generate-recurring-expenses']) {
      const s = read(`supabase/functions/${f}/index.ts`);
      expect(s).toContain('plan_key');
      expect(s).toContain('trial_end');
      expect(s).toContain('pro_monthly');
    }
  });
  it('agency default plan is Starter and trial card hides pre-create', () => {
    expect(read('src/components/agency/AgencyPlanLimitsCard.tsx')).toContain(": 'agency_starter');");
    const dash = read('src/pages/AgencyDashboard.tsx');
    expect(dash).not.toContain('<><TrialOfferCard family="agency" /><CreateAgencyCard />');
    expect(dash).toContain('7-day free trial of Agency Starter');
  });
  it('recruiter same-plan trial conversion is not disabled', () => {
    const s = read('src/components/opportunities/RecruiterBillingPanel.tsx');
    expect(s).toContain('isTrialConversion');
    expect(s).toContain('after trial');
  });
});
