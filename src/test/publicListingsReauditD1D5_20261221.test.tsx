// Public listings re-audit FAIL fix D1-D5 (Dec 21, 2026, Option A kept):
// D1 staff Manage never shows unverified Live to drivers (phoneless
// owner), D2 staff publish/form names the owner-profile valid-phone
// gate and permission notice on Essentials/Optional, D3 auto-appear
// copy conditional on remaining reasons, D4 published_at selector
// aligned to the server predicate (no predicate change), D5 Find Work
// empty eligible wording. No listing edited; fixtures only.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, render, screen, fireEvent, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const h = vi.hoisted(() => ({
  profile: null as Record<string, unknown> | null,
  opportunities: [] as Record<string, unknown>[],
  staffOpportunities: [] as Record<string, unknown>[],
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
  staffSetStatus: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), {
    success: h.toastSuccess,
    error: h.toastError,
    message: vi.fn(),
  }),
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
  useRecruiterStaffOpportunities: () => ({
    opportunities: h.staffOpportunities,
    isLoading: false,
    refetch: vi.fn(),
    createOpportunity: { mutate: vi.fn(), isPending: false },
    updateOpportunity: { mutate: vi.fn(), isPending: false },
    setStatus: { mutate: h.staffSetStatus, isPending: false },
    deleteOpportunity: { mutate: vi.fn(), isPending: false },
  }),
}));
vi.mock('@/hooks/opportunities/useRecruiterBilling', () => ({
  useRecruiterBilling: () => ({
    refresh: vi.fn(),
    effectiveActiveOpportunityLimit: 5,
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
vi.mock('@/components/opportunities/RecruiterReadinessDialog', () => ({
  RecruiterReadinessDialog: () => null,
}));
vi.mock('@/components/opportunities/PasteOpportunityDialog', () => ({
  extractOpportunityFromText: vi.fn(),
  PasteOpportunityDialog: () => null,
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: vi.fn(async () => ({ data: null, error: null })) },
}));

import {
  listingVisibility,
  autoAppearCopy,
} from '@/lib/opportunities/listingVisibility';
import { getOpportunityPublicationStatus } from '@/lib/opportunities/publicationStatus';
import {
  RecruiterOpportunityManager,
  RecruiterStaffOpportunityManager,
} from '@/components/opportunities/RecruiterOpportunityManager';
import { RecruiterOpportunityForm } from '@/components/opportunities/RecruiterOpportunityForm';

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
};
const phonelessProfile = { ...completeProfile, company_phone: null };

const listing = (over: Record<string, unknown> = {}) => ({
  id: 'opp-1',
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
  ...over,
});

const staffPermissions = {
  canViewOpportunities: true,
  canCreateOpportunities: true,
  canEditOpportunities: true,
  canChangeOpportunityStatus: true,
  canDeleteOpportunities: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  Element.prototype.scrollIntoView = vi.fn();
  h.profile = completeProfile;
  h.opportunities = [];
  h.staffOpportunities = [];
});
afterEach(() => cleanup());

describe('D1 staff Manage never unverified Live to drivers', () => {
  it('rendered staff row for a phoneless owner says Visibility not verified', () => {
    // The owner profile is phoneless, so server-side this active listing
    // is hidden. Staff cannot read that profile; the badge must not
    // claim Live to drivers.
    expect(
      listingVisibility(listing(), phonelessProfile as never, 'public')
        .isShowing,
    ).toBe(false);
    h.staffOpportunities = [listing()];
    render(
      <RecruiterStaffOpportunityManager
        recruiterId="r-1"
        companyName="Acme Trucking"
        permissions={staffPermissions}
        onBack={vi.fn()}
      />,
    );
    const row = within(screen.getByTestId('opportunity-row-opp-1'));
    expect(row.getByTestId('publication-status-opp-1')).toHaveTextContent(
      'Visibility not verified',
    );
    expect(row.queryByText('Live to drivers')).toBeNull();
    expect(
      row.getByTestId('publication-status-description-opp-1'),
    ).toHaveTextContent('valid company phone');
    expect(
      row.getByTestId('publication-status-description-opp-1'),
    ).toHaveTextContent('website is optional');
  });

  it('staff publish success names the owner profile valid phone gate', () => {
    h.staffOpportunities = [
      listing({
        id: 'opp-draft',
        status: 'draft',
        admin_review_status: 'pending',
        published_at: null,
        // Complete listing fields so the publish precheck passes.
        employment_model: 'company_driver',
        team_configuration: 'solo',
        hiring_states: ['TX'],
        home_time: 'Home weekly',
        pay_model: 'flat_weekly',
        flat_weekly_pay: 1500,
        estimated_weekly_gross: 1500,
        detention_pay: 'None',
        layover_pay: 'None',
        description: 'Regional dry van runs.',
        transparency_confirmed: true,
      }),
    ];
    render(
      <RecruiterStaffOpportunityManager
        recruiterId="r-1"
        companyName="Acme Trucking"
        permissions={staffPermissions}
        onBack={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Publish/ }));
    expect(h.staffSetStatus).toHaveBeenCalled();
    const handlers = h.staffSetStatus.mock.calls[0][1] as {
      onSuccess: () => void;
    };
    handlers.onSuccess();
    expect(h.toastSuccess).toHaveBeenCalledWith(
      expect.stringContaining('valid company phone'),
    );
    expect(h.toastSuccess).toHaveBeenCalledWith(
      expect.stringContaining('Visibility is not verified in team access'),
    );
  });
});

describe('D2 staff form owner-phone and permission notices', () => {
  it('Essentials and Optional Details carry both notices', () => {
    render(
      <RecruiterOpportunityForm
        initial={listing({ status: 'draft' }) as never}
        onBack={vi.fn()}
        onSaved={vi.fn()}
        staffController={{
          recruiterId: 'r-1',
          companyName: 'Acme Trucking',
          isPending: false,
          // Can edit and save draft, cannot publish: permission notice.
          permissions: { canCreate: false, canEdit: true, canChangeStatus: false },
          create: vi.fn(),
          update: vi.fn(),
        }}
      />,
    );
    // Essentials is the opening stage for an existing listing.
    expect(screen.getByTestId('stage-essentials')).toBeInTheDocument();
    expect(screen.getByTestId('staff-owner-profile-notice')).toHaveTextContent(
      'valid company phone',
    );
    expect(screen.getByTestId('staff-permission-message')).toHaveTextContent(
      'Publish is disabled for your team access',
    );
    fireEvent.click(screen.getByTestId('stage-tab-optional'));
    expect(screen.getByTestId('stage-optional')).toBeInTheDocument();
    expect(screen.getByTestId('staff-owner-profile-notice')).toHaveTextContent(
      'workspace owner profile is complete',
    );
    expect(screen.getByTestId('staff-permission-message')).toHaveTextContent(
      'Publish is disabled for your team access',
    );
  });
});

describe('D3 auto-appear copy conditional on remaining reasons', () => {
  it('combined phone + expiry: fixing phone alone still hidden, copy says so', () => {
    const expired = listing({ expires_at: '2020-01-01T00:00:00Z' });
    const before = listingVisibility(
      expired,
      phonelessProfile as never,
      'public',
    );
    expect(before.hiddenReasons.map((r) => r.code)).toEqual([
      'expired',
      'company_phone',
    ]);
    expect(autoAppearCopy(before.hiddenReasons)).toContain(
      'Saving the profile pieces alone will not show it yet',
    );
    // Phone fixed, expiry remains: still hidden.
    const phoneFixed = listingVisibility(
      expired,
      completeProfile as never,
      'public',
    );
    expect(phoneFixed.isShowing).toBe(false);
    expect(phoneFixed.hiddenReasons.map((r) => r.code)).toEqual(['expired']);
    // Every reason resolved: showing, no repost.
    const allFixed = listingVisibility(
      listing(),
      completeProfile as never,
      'public',
    );
    expect(allFixed).toEqual({ isShowing: true, hiddenReasons: [] });
    // Phone-only copy stays conditional on every reason above.
    const phoneOnly = listingVisibility(
      listing(),
      phonelessProfile as never,
      'public',
    );
    expect(autoAppearCopy(phoneOnly.hiddenReasons)).toContain(
      'Once every reason above is saved, it appears in Find Work',
    );
    expect(autoAppearCopy(before.hiddenReasons, 'admin')).toContain(
      'every reason above must be resolved first',
    );
  });

  it('rendered owner Manage combined reasons carry conditional copy', () => {
    h.profile = phonelessProfile;
    h.opportunities = [listing({ expires_at: '2020-01-01T00:00:00Z' })];
    render(<RecruiterOpportunityManager onBack={vi.fn()} />);
    const box = screen.getByTestId('hidden-reason-opp-1');
    expect(box).toHaveTextContent('add a valid company phone');
    expect(box).toHaveTextContent('the listing has expired');
    expect(box).toHaveTextContent(
      'Saving the profile pieces alone will not show it yet',
    );
  });

  it('guide and FAQ auto-appear copy is conditional on every named reason', () => {
    for (const f of [
      'src/pages/FAQ.tsx',
      'src/pages/recruiter/RecruiterFAQ.tsx',
      'src/pages/recruiter/RecruiterGuide.tsx',
    ]) {
      const src = read(f);
      expect(src).toContain('every named reason is fixed');
      expect(src).not.toContain('appears automatically once that is saved');
    }
  });
});

describe('D4 published_at selector aligned to server predicate', () => {
  it('null published_at with complete profile is showing and live', () => {
    const v = listingVisibility(
      listing({ published_at: null }),
      completeProfile as never,
      'public',
    );
    expect(v).toEqual({ isShowing: true, hiddenReasons: [] });
    const s = getOpportunityPublicationStatus(
      { status: 'active', admin_review_status: 'approved', published_at: null },
      'public',
    );
    expect(s.key).toBe('live');
    // Server predicate unchanged and never required published_at.
    const migration = read(
      'supabase/migrations/20261221080000_public_job_listings.sql',
    );
    expect(migration).toContain(
      'recruiter_profile_can_manage_opportunities(o.recruiter_id)',
    );
    expect(migration).not.toContain('published_at IS NOT NULL');
  });
});

describe('D5 Find Work empty eligible wording', () => {
  it('empty state never claims no active openings', () => {
    const src = read('src/components/opportunities/PublicFindWork.tsx');
    expect(src).toContain('No eligible openings showing right now');
    expect(src).not.toContain('No active openings right now');
  });
});
