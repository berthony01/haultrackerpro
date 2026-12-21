/**
 * Dec 21, 2026 (Bert): a recruiter was blocked posting because the company
 * website appeared required; some trucking companies have no website.
 * Website is optional everywhere; company phone is mandatory instead.
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import '@testing-library/jest-dom/vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import type { RecruiterProfile } from '@/hooks/opportunities/useRecruiterProfile';

vi.mock('@/hooks/opportunities/useRecruiterProfile', async () => {
  const actual = await vi.importActual<
    typeof import('@/hooks/opportunities/useRecruiterProfile')
  >('@/hooks/opportunities/useRecruiterProfile');
  return { ...actual, useRecruiterProfile: vi.fn() };
});
vi.mock('@/hooks/opportunities/useRecruiterReferralSettings', async () => {
  const actual = await vi.importActual<
    typeof import('@/hooks/opportunities/useRecruiterReferralSettings')
  >('@/hooks/opportunities/useRecruiterReferralSettings');
  return { ...actual, useRecruiterReferralSettings: vi.fn() };
});
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: vi.fn(async () => ({ data: null, error: null })), from: vi.fn() },
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { useRecruiterProfile } from '@/hooks/opportunities/useRecruiterProfile';
import { useRecruiterReferralSettings } from '@/hooks/opportunities/useRecruiterReferralSettings';
import { RecruiterOnboarding } from '@/components/opportunities/RecruiterOnboarding';
import { resolveRecruiterReadiness } from '@/lib/opportunities/resolveRecruiterReadiness';
import { toast } from 'sonner';

function makeProfile(overrides: Partial<RecruiterProfile> = {}): RecruiterProfile {
  return {
    id: 'rp-1', user_id: 'u-1', recruiter_name: 'Alice',
    company_name: 'Acme Freight', recruiter_email: 'alice@acme.example',
    recruiter_phone: null, company_website: null,
    company_phone: '(713) 555-0142', company_address: null,
    company_city: null, company_state: null, company_type: 'carrier',
    dot_number: '1234567', mc_number: null, hiring_states: [],
    equipment_types: [], driver_types_hired: [], status: 'active',
    verification_status: 'pending',
    posting_terms_accepted_at: '2026-07-17T00:00:00Z',
    posting_terms_version: '2026-07-17.v1',
    legacy_terms_grandfathered_at: null, admin_notes: null,
    verified_by: null, verified_at: null,
    created_at: '2026-07-17T00:00:00Z', updated_at: '2026-07-17T00:00:00Z',
    ...overrides,
  } as unknown as RecruiterProfile;
}

function renderForm(profile: RecruiterProfile) {
  const saveMock = vi.fn();
  vi.mocked(useRecruiterProfile).mockReturnValue({
    profile, isLoading: false, isApproved: false, isSuspended: false,
    canPost: true, isVerified: false, isProfileComplete: true,
    upsertProfile: { mutate: vi.fn() },
    saveRecruiterProfile: { mutate: saveMock, isPending: false },
    approveRecruiter: { mutate: vi.fn() },
    rejectRecruiter: { mutate: vi.fn() },
    suspendRecruiter: { mutate: vi.fn() },
    refetchProfile: vi.fn(async () => profile),
  } as unknown as ReturnType<typeof useRecruiterProfile>);
  vi.mocked(useRecruiterReferralSettings).mockReturnValue({
    settings: null, isLoading: false, isError: false, error: null,
    refetch: vi.fn(), upsert: { mutate: vi.fn(), isPending: false },
    saveDecision: { mutate: vi.fn(), mutateAsync: vi.fn(async () => ({ decision: 'later' })), isPending: false },
  } as unknown as ReturnType<typeof useRecruiterReferralSettings>);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <RecruiterOnboarding onBack={vi.fn()} />
    </QueryClientProvider>,
  );
  return { saveMock };
}

const websiteInput = () =>
  screen.getByPlaceholderText(/leave blank if you have no website/i) as HTMLInputElement;
const phoneInput = () =>
  screen.getByPlaceholderText(/713/i) as HTMLInputElement;
const submit = async () =>
  fireEvent.click(await screen.findByTestId('recruiter-onboarding-submit'));

beforeEach(() => vi.clearAllMocks());

describe('recruiter website optional, company phone mandatory (Dec 21, 2026)', () => {
  it('labels website optional and company phone required, with plain helper text', async () => {
    renderForm(makeProfile());
    expect(await screen.findByText(/company website \(optional\)/i)).toBeInTheDocument();
    expect(screen.getByText(/no website\? leave this blank\. it does not block posting\./i)).toBeInTheDocument();
    expect(screen.getByText(/company phone \*/i)).toBeInTheDocument();
    expect(websiteInput().value).toBe('');
    expect(phoneInput().value).toBe('(713) 555-0142');
  });

  it('(a/d) edit/company form saves with empty website when phone is present; website persists as null', async () => {
    const { saveMock } = renderForm(makeProfile({ company_website: null }));
    await screen.findByText(/company website \(optional\)/i);
    await submit();
    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    const payload = saveMock.mock.calls[0][0] as Record<string, unknown>;
    expect(payload.company_website).toBeNull();
    expect(payload.company_phone).toBe('(713) 555-0142');
  });

  it('(b) blocked without company phone, with a clear error naming the optional website', async () => {
    const { saveMock } = renderForm(makeProfile());
    await screen.findByText(/company website \(optional\)/i);
    fireEvent.change(phoneInput(), { target: { value: '' } });
    await submit();
    expect(saveMock).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringMatching(/company phone is required.*website is optional/i),
    );
  });

  it('(b2) blocked with a garbage company phone', async () => {
    const { saveMock } = renderForm(makeProfile());
    await screen.findByText(/company website \(optional\)/i);
    fireEvent.change(phoneInput(), { target: { value: 'call me' } });
    await submit();
    expect(saveMock).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringMatching(/valid company phone number/i),
    );
  });

  it('(c) invalid website, when provided, is still rejected; blank is the escape hatch', async () => {
    const { saveMock } = renderForm(makeProfile());
    await screen.findByText(/company website \(optional\)/i);
    fireEvent.change(websiteInput(), { target: { value: '://not a url' } });
    await submit();
    expect(saveMock).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith(
      expect.stringMatching(/valid company website, or leave it blank/i),
    );
  });

  it('(a2) posting readiness is ready with no website at all', () => {
    const r = resolveRecruiterReadiness(makeProfile({ company_website: null }));
    expect(r.ready).toBe(true);
    expect(r.missing).toEqual([]);
  });

  it('(e) no empty website link renders: admin link is conditional, public cards carry no website field', () => {
    const admin = readFileSync(
      join(process.cwd(), 'src/components/admin/opportunities/AdminRecruitersPanel.tsx'),
      'utf8',
    );
    expect(admin).toMatch(/\{r\.company_website && \(/);
    expect(admin).toMatch(/\{detail\.company_website && \(/);
    for (const f of [
      'src/components/opportunities/OpportunityCard.tsx',
      'src/components/opportunities/OpportunityDetail.tsx',
      'src/components/opportunities/RecruiterOpportunityForm.tsx',
    ]) {
      expect(readFileSync(join(process.cwd(), f), 'utf8')).not.toMatch(/company_website/);
    }
  });
});
