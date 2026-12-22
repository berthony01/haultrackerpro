// Public listings strict-audit FAIL fix (Option A, Bert Dec 21, 2026):
// eligible-active copy, hidden-reason badge Manage/Admin, auto-appears
// after a valid company phone, D2 Pro refer-resume race, D3 Telegram
// guide buttons, opportunity-form missing notices, CPM two decimals.
import { describe, it, expect, vi, beforeAll } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

beforeAll(() => {
  const proto = window.HTMLElement.prototype as never as Record<string, unknown>;
  proto.hasPointerCapture = () => false;
  proto.releasePointerCapture = () => {};
  proto.setPointerCapture = () => {};
  proto.scrollIntoView = vi.fn();
});

const h = vi.hoisted(() => ({
  profile: null as Record<string, unknown> | null,
  opportunities: [] as Record<string, unknown>[],
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: h.toastSuccess,
    error: h.toastError,
    message: vi.fn(),
  }),
}));
vi.mock('@/hooks/opportunities/useOpportunityApplications', () => ({
  useOpportunityApplications: () => ({
    driverApplications: [],
    submitApplication: { mutateAsync: vi.fn(), isPending: false },
    createApplication: { mutate: vi.fn(), isPending: false },
  }),
}));
vi.mock('@/hooks/opportunities/useSavedOpportunities', () => ({
  useSavedOpportunities: () => ({
    saved: [],
    save: { mutate: vi.fn() },
    unsave: { mutate: vi.fn() },
  }),
}));
vi.mock('@/components/opportunities/ReferDriverDialog', () => ({
  ReferDriverDialog: ({ open }: { open: boolean }) =>
    open ? <div data-testid="refer-dialog-open" /> : null,
}));
vi.mock('@/hooks/opportunities/useRecruiterQaPublicationContext', () => ({
  useRecruiterQaPublicationContext: () => ({
    context: 'public',
    isLoading: false,
    isError: false,
  }),
}));
vi.mock('@/hooks/opportunities/useTelegramOpportunityDraft', () => ({
  readTelegramDraftLocator: () => null,
  useTelegramOpportunityDraft: () => ({ draft: null }),
}));
vi.mock('@/hooks/opportunities/useRecruiterProfile', () => ({
  useRecruiterProfile: () => ({
    profile: h.profile,
    isLoading: false,
    refetchProfile: vi.fn(async () => h.profile),
    upsertProfile: { mutateAsync: vi.fn() },
    saveRecruiterProfile: { mutateAsync: vi.fn() },
  }),
  formatRecruiterProfileError: (e: unknown) => String(e),
}));
vi.mock('@/hooks/opportunities/useRecruiterOpportunities', () => ({
  useRecruiterOpportunities: () => ({
    opportunities: h.opportunities,
    isLoading: false,
    refetch: vi.fn(),
    createOpportunity: { mutate: vi.fn(), isPending: false },
    updateOpportunity: { mutate: vi.fn(), isPending: false },
    setStatus: { mutate: vi.fn(), isPending: false },
    deleteOpportunity: { mutate: vi.fn(), isPending: false },
  }),
  useRecruiterStaffOpportunities: () => ({}),
}));
vi.mock('@/hooks/opportunities/useRecruiterBilling', () => ({
  useRecruiterBilling: () => ({
    refresh: vi.fn(),
    effectiveActiveOpportunityLimit: 1,
    activeCount: 1,
    isAtActiveOpportunityLimit: false,
    activeOpportunityLimitMessage: null,
  }),
}));
vi.mock('@/hooks/useUserRole', () => ({
  useUserRole: () => ({ intentRecruiter: true }),
}));
vi.mock('@/components/opportunities/RecruiterReferralsPanel', () => ({
  RecruiterReferralsPanel: () => null,
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: vi.fn(async () => ({ data: null, error: null })) },
}));

import {
  listingVisibility,
  hiddenBadgeLabel,
} from '@/lib/opportunities/listingVisibility';
import { formatCpmRate } from '@/lib/opportunities/cpmDisplay';
import { publicJobPayLabel } from '@/lib/opportunities/publicJobs';
import { formatRecruiterPay } from '@/lib/home/publicTeaserPresentation';
import { OpportunityDetail } from '@/components/opportunities/OpportunityDetail';
import {
  RecruiterOpportunityManager,
  publishBlockersForListing,
} from '@/components/opportunities/RecruiterOpportunityManager';
import {
  essentialsFieldErrors,
  exactPayBasisLabel,
  optionalDetailsBlockers,
} from '@/components/opportunities/RecruiterOpportunityForm';
import { EMPTY_AUTHORING_STATE } from '@/lib/opportunities/opportunityCanonical';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

const completeProfile = {
  id: 'r-1',
  user_id: 'u-1',
  recruiter_name: 'Jane Recruiter',
  company_name: 'Acme Trucking',
  recruiter_email: 'jane@acme.example',
  company_phone: '(713) 555-0142',
  company_type: 'carrier',
  dot_number: '123456',
  mc_number: null,
  status: 'active',
  verification_status: 'approved',
  posting_terms_accepted_at: '2026-07-17T00:00:00Z',
  legacy_terms_grandfathered_at: null,
} as never;

const activeListing = {
  status: 'active',
  admin_review_status: 'approved',
  published_at: '2026-12-21T00:00:00Z',
  expires_at: null,
};

describe('hidden-reason visibility (Option A phone gate wins)', () => {
  it('active listing with no valid company phone is hidden, reason named', () => {
    const v = listingVisibility(
      activeListing,
      { ...(completeProfile as object), company_phone: null } as never,
      'public',
    );
    expect(v.isShowing).toBe(false);
    expect(v.hiddenReasons.map((r) => r.code)).toEqual(['company_phone']);
    expect(hiddenBadgeLabel(v.hiddenReasons)).toBe(
      'Active, not showing to drivers: add a valid company phone (a company website is optional)',
    );
  });

  it('auto-appears after a valid phone is saved, no predicate change', () => {
    const before = listingVisibility(
      activeListing,
      { ...(completeProfile as object), company_phone: '123' } as never,
      'public',
    );
    const after = listingVisibility(activeListing, completeProfile, 'public');
    expect(before.isShowing).toBe(false);
    expect(after).toEqual({ isShowing: true, hiddenReasons: [] });
    // Server predicate unchanged: manageable workspace still required.
    const migration = read(
      'supabase/migrations/20261221080000_public_job_listings.sql',
    );
    expect(migration).toContain(
      'recruiter_profile_can_manage_opportunities(o.recruiter_id)',
    );
  });

  it('names every reason: QA fixture, expiry, and profile gaps together', () => {
    const v = listingVisibility(
      { ...activeListing, expires_at: '2020-01-01T00:00:00Z' },
      {
        ...(completeProfile as object),
        company_phone: null,
        recruiter_email: 'bad',
      } as never,
      'qa_only',
    );
    expect(v.hiddenReasons.map((r) => r.code)).toEqual([
      'qa_fixture',
      'expired',
      'recruiter_email_invalid',
      'company_phone',
    ]);
  });

  it('Manage Opportunities shows the badge, reason, and Fix now button', () => {
    h.profile = {
      ...(completeProfile as object),
      company_phone: null,
    } as Record<string, unknown>;
    h.opportunities = [
      {
        id: 'opp-hidden',
        recruiter_id: 'r-1',
        title: 'Regional Dry Van',
        company_name: 'Acme Trucking',
        status: 'active',
        admin_review_status: 'approved',
        published_at: '2026-12-21T00:00:00Z',
        expires_at: '2099-01-01T00:00:00Z',
        driver_type: 'company',
        route_type: 'Regional',
        trailer_type: 'Dry Van',
        estimated_weekly_gross: 1800,
        created_at: '2026-12-01T00:00:00Z',
      },
    ];
    render(<RecruiterOpportunityManager onBack={vi.fn()} />);
    expect(screen.getByTestId('hidden-reason-badge-opp-hidden')).toHaveTextContent(
      'Active, not showing to drivers: add a valid company phone',
    );
    expect(screen.getByTestId('hidden-reason-opp-hidden')).toHaveTextContent(
      'appears in Find Work, on its public page, and in the signed-in driver list automatically',
    );
    fireEvent.click(screen.getByTestId('fix-visibility-opp-hidden'));
    expect(screen.getByTestId('recruiter-readiness-dialog')).toBeInTheDocument();
    expect(screen.getByTestId('rr-company-phone')).toBeInTheDocument();
  });

  it('Admin Active list carries the same hidden reason surface', () => {
    const panel = read(
      'src/components/admin/opportunities/AdminOpportunitiesPanel.tsx',
    );
    expect(panel).toContain('admin-hidden-reason-badge-');
    expect(panel).toContain('Active but not showing to drivers or the public');
    const hook = read('src/hooks/admin/useAdminOpportunities.ts');
    expect(hook).toContain('company_phone');
  });
});

describe('truthful eligible-active copy + Telegram guide buttons', () => {
  it('no surface claims each active job is public', () => {
    for (const f of [
      'src/pages/FAQ.tsx',
      'src/pages/HowToUseHaulTrackerPro.tsx',
      'src/pages/recruiter/RecruiterGuide.tsx',
      'src/pages/recruiter/RecruiterFAQ.tsx',
    ]) {
      const src = read(f);
      expect(src).not.toContain('each active job page are public');
      expect(src).toContain('eligible active');
      expect(src).toContain('valid company phone');
      expect(src).toContain('website is optional');
    }
  });

  it('recruiter guide names the exact Telegram buttons in order', () => {
    const guide = read('src/pages/recruiter/RecruiterGuide.tsx');
    for (const label of [
      'More',
      'Settings',
      'Telegram',
      'Not connected',
      'Connect Telegram',
      'Start',
      'Connected',
      'Waiting for Telegram confirmation',
      'Refresh status',
      'Try Telegram Again',
      'Switch Workspace',
    ]) {
      expect(guide).toContain(label);
    }
    expect(guide.indexOf('Connect Telegram')).toBeLessThan(
      guide.indexOf('Refresh status'),
    );
  });
});

describe('D2 Pro refer-resume race', () => {
  const opportunity = {
    id: 'opp-1',
    recruiter_id: 'rec-1',
    title: 'OTR Dry Van',
    company_name: 'Acme Freight',
    hiring_city: 'Dallas',
    hiring_state: 'TX',
    driver_type: 'Company',
    route_type: 'OTR',
    trailer_type: 'Dry Van',
    home_time: 'Weekly',
    pay_model: 'cpm',
    cpm: 0.8,
    featured: false,
    deadhead_paid: true,
  } as never;
  const renderDetail = (isPro: boolean, isProLoading: boolean) => (
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <OpportunityDetail
        opportunity={opportunity}
        onBack={vi.fn()}
        isPro={isPro}
        isProLoading={isProLoading}
        onUpgrade={vi.fn()}
        driverProfile={null}
        onOpenPreferencesForApply={vi.fn()}
        initialIntent="refer"
      />
    </QueryClientProvider>
  );

  it('delayed Pro resolution still opens the Refer a Driver dialog', () => {
    const { rerender } = render(renderDetail(false, true));
    expect(screen.queryByTestId('refer-dialog-open')).toBeNull();
    rerender(renderDetail(true, false));
    expect(screen.getByTestId('refer-dialog-open')).toBeInTheDocument();
  });

  it('resolved free driver lands on the tracked share panel, no dialog', () => {
    render(renderDetail(false, false));
    expect(screen.queryByTestId('refer-dialog-open')).toBeNull();
    expect(screen.getByTestId('job-share-panel')).toBeInTheDocument();
  });

  it('signed-in detail shows CPM with two decimals', () => {
    render(renderDetail(true, false));
    expect(document.body.textContent).toContain('$0.80/mi');
    expect(document.body.textContent).not.toContain('$0.8/mi');
  });
});

describe('CPM always two decimals, exact rates never rounded up', () => {
  it('formatter', () => {
    expect(formatCpmRate(0.8)).toBe('$0.80');
    expect(formatCpmRate(0.65)).toBe('$0.65');
    expect(formatCpmRate(0.655)).toBe('$0.655');
    expect(formatCpmRate(0.6555)).toBe('$0.6555');
    expect(formatCpmRate('0.8')).toBe('$0.80');
  });

  it('public list/detail/share pay label and homepage teaser', () => {
    expect(
      publicJobPayLabel({ id: 'x', title: 't', company_name: 'c', cpm: 0.8 }),
    ).toBe('$0.80/mile');
    expect(
      publicJobPayLabel({ id: 'x', title: 't', company_name: 'c', cpm: 0.655 }),
    ).toBe('$0.655/mile');
    expect(formatRecruiterPay({ cpm: 0.8 } as never)).toBe(
      '$0.80/mile CPM (recruiter listed)',
    );
  });

  it('recruiter preview exactness preserved', () => {
    const state = { ...EMPTY_AUTHORING_STATE, pay_model: 'cpm' as const, cpm: '0.8', estimated_weekly_miles: '2500', deadhead_paid: 'yes' as const };
    expect(exactPayBasisLabel(state as never)).toContain('$0.80/mi CPM');
    expect(
      exactPayBasisLabel({ ...state, cpm: '0.655' } as never),
    ).toContain('$0.655/mi CPM');
  });

  it('worker share metadata formats CPM the same way', () => {
    const worker = read('vite/htpPagesHostingPlugin.ts');
    expect(worker).toContain('minimumFractionDigits: 2');
    expect(worker).not.toContain('"$" + job.cpm + "/mile"');
  });
});

describe('opportunity form missing notices name exactly what is missing', () => {
  it('essentials: every required field named, mixed partials exact', () => {
    const errors = essentialsFieldErrors(
      {
        ...EMPTY_AUTHORING_STATE,
        pay_model: 'mixed',
        mixed_pay_components: [
          { label: '', amount: '500', frequency: null },
          { label: 'Base', amount: '-1', frequency: 'weekly' },
        ],
      } as never,
      null,
    );
    const all = Object.values(errors).join(' ');
    for (const named of [
      'Opportunity title is required',
      'Company name is required',
      'Select an employment arrangement',
      'Select a driving configuration',
      'Select a route type',
      'Select a trailer type',
      'Choose how drivers find this job',
      'Home time is required',
      'detention rate',
      'layover rate',
      'Description is required',
      'component 1 needs a label',
      'component 1 needs a frequency',
      'component 2 amount must be zero or greater',
    ]) {
      expect(all).toContain(named);
    }
  });

  it('optional invalid numerics name the exact field', () => {
    const blockers = optionalDetailsBlockers(
      {
        ...EMPTY_AUTHORING_STATE,
        sign_on_bonus: '-5',
        insurance_amount: 'abc',
        estimated_loaded_miles: '-1',
      } as never,
      ['Fix invalid numeric values (must be zero or greater).'],
    );
    const all = blockers.map((b) => b.message).join(' ');
    expect(all).toContain('Sign-On Bonus must be a number');
    expect(all).toContain('Insurance amount must be a number');
    expect(all).toContain('Loaded Miles must be a number');
    expect(all).not.toContain('Fix invalid numeric values');
  });

  it('Manage Publish/Activate precheck names every missing item', () => {
    const blockers = publishBlockersForListing({
      id: 'opp-draft',
      title: '',
      company_name: '',
      status: 'draft',
    } as never);
    const all = blockers.join(' ');
    expect(all).toContain('Opportunity title is required');
    expect(all).toContain('Company name is required');
    expect(all).toContain('Select a pay model');
    expect(all).toContain('Confirm the opportunity is accurate');
  });

  it('readiness dialog and onboarding validate all fields at once', () => {
    const dialog = read(
      'src/components/opportunities/RecruiterReadinessDialog.tsx',
    );
    expect(dialog).toContain('Still missing or incomplete:');
    expect(dialog).toContain('Add your recruiter name.');
    expect(dialog).toContain('Choose your company type.');
    const onboarding = read(
      'src/components/opportunities/RecruiterOnboarding.tsx',
    );
    expect(onboarding).toContain('Still missing or incomplete:');
    expect(onboarding).toContain('Object.fromEntries');
  });
});
