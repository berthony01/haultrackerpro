import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  freeAccountUrl,
  genericJobShareText,
  genericJobShareUrl,
  publicJobResumePath,
  readJobShareAttribution,
  rememberJobShareAttribution,
  signInResumeUrl,
} from '@/lib/opportunities/publicJobs';
import { jobShareUrl, JobSharePanel } from '@/components/opportunities/JobSharePanel';
import { PublicFindWork } from '@/components/opportunities/PublicFindWork';
import PublicJob from '@/pages/PublicJob';
import { MarketingHeader } from '@/components/marketing/MarketingHeader';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import { workerSourceFor } from '../../vite/htpPagesHostingPlugin';
import {
  SEO_APP_FALLBACK_PREFIXES,
  findSeoRoute,
} from '../../vite/seoPrerenderPlugin';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

const JOB_ID = '123e4567-e89b-42d3-a456-426614174000';
const REF_ID = '123e4567-e89b-42d3-a456-426614174001';
const JOB = {
  id: JOB_ID,
  title: 'Regional CDL Driver',
  company_name: 'Example Carrier',
  description: 'Regional lanes, weekly home time.',
  hiring_city: 'Houston',
  hiring_state: 'TX',
  hiring_states: ['TX'],
  route_type: 'Regional',
  driver_type: 'Company driver',
  trailer_type: 'Dry van',
  home_time: 'Home weekly',
  flat_weekly_pay: 1500,
  verified_carrier: true,
  dot_mc_verified: true,
  featured: false,
  published_at: '2026-12-21T00:00:00Z',
  expires_at: null,
};

const rpc = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => rpc(...args) },
}));
const authState: { user: { id: string } | null; loading: boolean } = {
  user: null,
  loading: false,
};
vi.mock('@/hooks/useAuth', () => ({
  useAuth: () => authState,
}));
vi.mock('@/components/SEOHead', () => ({ default: () => null }));

beforeEach(() => {
  rpc.mockReset();
  authState.user = null;
  authState.loading = false;
  localStorage.clear();
  rpc.mockImplementation((name: string) =>
    Promise.resolve(
      name === 'list_public_jobs'
        ? { data: [JOB], error: null }
        : { data: JOB, error: null },
    ),
  );
});

describe('public job share + referral rules (Dec 21, 2026, Bert)', () => {
  it('generic public share carries job + source only, never a referrer or contact', () => {
    const url = genericJobShareUrl(JOB_ID, 'facebook');
    expect(url).toBe(
      `https://haultrackerpro.com/jobs/${JOB_ID}?utm_source=facebook&utm_medium=share`,
    );
    expect(url).not.toContain('ref=');
    expect(genericJobShareText(JOB)).toContain('Regional CDL Driver at Example Carrier');
    expect(genericJobShareText(JOB)).not.toMatch(/@|555|phone/i);
  });

  it('tracked share is the signed-in link and carries the sharer ref', () => {
    expect(jobShareUrl(JOB_ID, 'copy', REF_ID)).toContain(`ref=${REF_ID}`);
  });

  it('generic panel links never carry a ref; tracked panel links do', () => {
    const { rerender } = render(
      <JobSharePanel jobId={JOB_ID} title={JOB.title} companyName={JOB.company_name} mode="generic" />,
    );
    const panel = screen.getByTestId('job-share-panel');
    expect(panel).toHaveAttribute('data-share-mode', 'generic');
    expect(panel).toHaveTextContent('carries no referrer and no contact details');
    for (const a of panel.querySelectorAll('a')) {
      expect(decodeURIComponent(a.getAttribute('href') ?? '')).not.toContain('ref=');
    }
    rerender(
      <JobSharePanel jobId={JOB_ID} title={JOB.title} companyName={JOB.company_name} sharerRef={REF_ID} mode="tracked" />,
    );
    expect(screen.getByTestId('job-share-panel')).toHaveTextContent('your tracked link');
    const hrefs = [...screen.getByTestId('job-share-panel').querySelectorAll('a')].map((a) =>
      decodeURIComponent(a.getAttribute('href') ?? ''),
    );
    expect(hrefs.some((h) => h.includes(`ref=${REF_ID}`))).toBe(true);
  });

  it('free account and sign-in doors resume the exact job + intent, ref preserved', () => {
    expect(publicJobResumePath(JOB_ID, 'apply', REF_ID)).toBe(
      `/find-work?job=${JOB_ID}&intent=apply&ref=${REF_ID}`,
    );
    const signup = freeAccountUrl(JOB_ID, 'message', REF_ID);
    expect(signup).toContain('/auth?mode=signup&intent=driver&next=');
    expect(decodeURIComponent(signup)).toContain(`intent=message&ref=${REF_ID}`);
    const login = signInResumeUrl(JOB_ID, 'refer', REF_ID);
    expect(login).toContain('/auth?mode=login&next=');
    expect(decodeURIComponent(login)).toContain(`intent=refer&ref=${REF_ID}`);
  });

  it('a generic visit never erases a tracked ref; a newer tracked ref wins', () => {
    rememberJobShareAttribution(JOB_ID, 'facebook', REF_ID);
    rememberJobShareAttribution(JOB_ID, 'copy', null);
    expect(readJobShareAttribution(JOB_ID)?.ref).toBe(REF_ID);
    const newer = '123e4567-e89b-42d3-a456-426614174002';
    rememberJobShareAttribution(JOB_ID, 'x', newer);
    expect(readJobShareAttribution(JOB_ID)?.ref).toBe(newer);
    // Junk ids never stored.
    rememberJobShareAttribution('not-a-job', 'x', REF_ID);
    expect(localStorage.getItem('htp-job-share:not-a-job')).toBeNull();
  });
});

describe('public Find Work list signed-out', () => {
  it('lists active jobs with pay/home time, view/share generic, apply/message/refer prompt free account', async () => {
    render(
      <MemoryRouter initialEntries={['/find-work']}>
        <PublicFindWork />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('public-job-card');
    expect(card).toHaveTextContent('Regional CDL Driver');
    expect(card).toHaveTextContent('$1,500/week');
    expect(card).toHaveTextContent('Home weekly');
    expect(card).toHaveTextContent('Houston, TX');
    expect(within(card).getByRole('link', { name: 'View job' })).toHaveAttribute(
      'href',
      `/jobs/${JOB_ID}`,
    );
    expect(rpc).toHaveBeenCalledWith('list_public_jobs');

    fireEvent.click(within(card).getByRole('button', { name: /Apply free/ }));
    const prompt = await screen.findByTestId('free-account-prompt');
    expect(prompt).toHaveTextContent('Create a free account to apply');
    expect(
      within(prompt).getByRole('link', { name: /Create free account and apply/ }),
    ).toHaveAttribute(
      'href',
      expect.stringContaining(encodeURIComponent(`/find-work?job=${JOB_ID}&intent=apply`)),
    );
    fireEvent.click(within(prompt).getByRole('button', { name: /Keep browsing/ }));

    fireEvent.click(within(card).getByRole('button', { name: /Message recruiter/ }));
    expect(await screen.findByTestId('free-account-prompt')).toHaveTextContent(
      'Create a free account to message',
    );
    fireEvent.click(screen.getByRole('button', { name: /Keep browsing/ }));

    fireEvent.click(within(card).getByRole('button', { name: /Refer and track/ }));
    const referPrompt = await screen.findByTestId('free-account-prompt');
    expect(referPrompt).toHaveTextContent('Sign in for a tracked referral');
    expect(referPrompt).toHaveTextContent('tracks nothing');
    fireEvent.click(screen.getByRole('button', { name: /Keep browsing/ }));

    fireEvent.click(within(card).getByRole('button', { name: /Share/ }));
    const panel = await screen.findByTestId('job-share-panel');
    expect(panel).toHaveAttribute('data-share-mode', 'generic');
    for (const a of panel.querySelectorAll('a')) {
      expect(decodeURIComponent(a.getAttribute('href') ?? '')).not.toContain('ref=');
    }
  });

  it('empty and error states are truthful, no fake openings', async () => {
    rpc.mockImplementation(() => Promise.resolve({ data: [], error: null }));
    const { unmount } = render(
      <MemoryRouter>
        <PublicFindWork />
      </MemoryRouter>,
    );
    // D5: empty means no ELIGIBLE openings showing; a hidden active
    // listing (for example the phone gate) must not be denied.
    const empty = await screen.findByTestId('public-jobs-empty');
    expect(empty).toHaveTextContent('No eligible openings showing right now');
    expect(empty).not.toHaveTextContent('No active openings');
    unmount();
    rpc.mockImplementation(() =>
      Promise.resolve({ data: null, error: { message: 'boom' } }),
    );
    render(
      <MemoryRouter>
        <PublicFindWork />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('public-jobs-error')).toHaveTextContent(
      'Jobs could not load',
    );
  });
});

describe('public job detail signed-out and signed-in', () => {
  const renderJob = (entry: string) =>
    render(
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/jobs/:id" element={<PublicJob />} />
        </Routes>
      </MemoryRouter>,
    );

  it('signed-out: detail public, generic share, apply prompts free account with ref preserved', async () => {
    renderJob(`/jobs/${JOB_ID}?utm_source=facebook&ref=${REF_ID}`);
    expect(await screen.findByTestId('public-job-page')).toHaveTextContent(
      'Regional CDL Driver',
    );
    expect(screen.getByTestId('job-share-panel')).toHaveAttribute(
      'data-share-mode',
      'generic',
    );
    // Incoming tracked ref remembered for the application chain.
    expect(readJobShareAttribution(JOB_ID)?.ref).toBe(REF_ID);
    fireEvent.click(screen.getByRole('button', { name: /Apply with a free account/ }));
    const prompt = await screen.findByTestId('free-account-prompt');
    const href =
      within(prompt)
        .getByRole('link', { name: /Create free account and apply/ })
        .getAttribute('href') ?? '';
    expect(decodeURIComponent(href)).toContain(`intent=apply&ref=${REF_ID}`);
  });

  it('closed or unknown job shows not available with a way back to openings', async () => {
    rpc.mockImplementation(() => Promise.resolve({ data: null, error: null }));
    renderJob(`/jobs/${JOB_ID}`);
    expect(await screen.findByText('This job is not available')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'See current openings' })).toHaveAttribute(
      'href',
      '/find-work',
    );
  });
});

describe('header, driver card, footer doors', () => {
  it('marketing header carries Find Work on desktop and in the mobile menu', () => {
    render(
      <MemoryRouter>
        <MarketingHeader />
      </MemoryRouter>,
    );
    expect(screen.getAllByRole('button', { name: 'Find Work' }).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId('marketing-header-menu-button'));
    const menu = screen.getByTestId('marketing-header-mobile-menu');
    expect(within(menu).getByRole('button', { name: 'Find Work' })).toBeTruthy();
  });

  it('footer carries Find Work; landing desktop nav and driver card keep theirs', () => {
    render(
      <MemoryRouter>
        <MarketingFooter />
      </MemoryRouter>,
    );
    expect(screen.getByRole('link', { name: 'Find Work' })).toHaveAttribute(
      'href',
      '/find-work',
    );
    const landing = read('src/pages/Landing.tsx');
    expect(landing).toContain("{ label: 'Find Work', href: '/find-work' }");
    expect(landing).toContain("testid:'hero-path-find-work'");
    expect(landing).toContain("data-testid=\"hero-find-work\"");
  });

  it('/find-work route is public, /jobs/:id stays public', () => {
    const app = read('src/App.tsx');
    expect(app).toContain('<Route path="/find-work" element={<FindWork />} />');
    expect(app).not.toContain('<ProtectedRoute><FindWork /></ProtectedRoute>');
    expect(app).toContain('<Route path="/jobs/:id" element={<PublicJob />} />');
  });
});

describe('server + metadata contract', () => {
  const mig = read('supabase/migrations/20261221080000_public_job_listings.sql');

  it('list RPC is anon, active-only, same visibility predicate, no contact fields', () => {
    expect(mig).toContain('CREATE OR REPLACE FUNCTION public.list_public_jobs()');
    expect(mig).toContain(
      'GRANT EXECUTE ON FUNCTION public.list_public_jobs() TO anon, authenticated',
    );
    expect(mig).toContain("o.status='active' AND o.admin_review_status='approved'");
    expect(mig).toContain('recruiter_profile_can_manage_opportunities');
    expect(mig).toContain('is_qa_fixture_root');
    expect(mig).toContain('expires_at>now()');
    for (const banned of [
      'company_phone',
      'company_email',
      'company_website',
      'contact_phone',
      'contact_email',
      "'recruiter_id'",
      'rp.phone',
      'rp.email',
    ]) {
      expect(mig).not.toContain(banned);
    }
  });

  it('worker stamps generic per-job metadata with a query-free canonical', () => {
    const worker = workerSourceFor('https://example.supabase.co', 'publishable-key');
    expect(worker).toContain('/rest/v1/rpc/get_public_job');
    expect(worker).toContain('stampJobMetadata');
    expect(worker).toContain('https://haultrackerpro.com/jobs/');
    // Canonical/og:url built from the id only: no search params, no ref.
    expect(worker).not.toContain('url.search');
    expect(worker).not.toContain("get('ref')");
    expect(worker).not.toContain('__SUPABASE_URL__');
    // The generated worker must actually compile: template-literal escape
    // loss once shipped an invalid regex here (caught pre-deploy).
    const factory = new Function(
      worker.replace('export default', 'return'),
    ) as () => { fetch: unknown };
    expect(typeof factory().fetch).toBe('function');
    expect(worker).toContain(String.raw`/^\/jobs\/`);
  });

  it('/find-work is a public SEO route, not an app-shell fallback', () => {
    expect(findSeoRoute('/find-work')?.title).toContain('Find Work');
    expect(SEO_APP_FALLBACK_PREFIXES).not.toContain('/find-work');
    expect(read('public/sitemap.xml')).toContain(
      'https://haultrackerpro.com/find-work/',
    );
    expect(read('index.html')).not.toContain("'/find-work'");
  });

  it('guide and FAQ state the public rules truthfully', () => {
    for (const file of [
      'src/pages/FAQ.tsx',
      'src/pages/HowToUseHaulTrackerPro.tsx',
      'src/pages/recruiter/RecruiterGuide.tsx',
      'src/pages/recruiter/RecruiterFAQ.tsx',
    ]) {
      const src = read(file);
      expect(src).toContain('public');
      expect(src).toMatch(/generic/);
      expect(src).toMatch(/tracked referral/);
    }
    expect(read('src/pages/FAQ.tsx')).toContain('public-find-work');
  });

  it('resume wiring: FindWork captures intent, page opens exact job, detail opens action', () => {
    const findWork = read('src/pages/FindWork.tsx');
    expect(findWork).toContain('PublicFindWork');
    expect(findWork).toContain('initialIntent={arrival.intent}');
    const page = read('src/components/opportunities/OpportunitiesPage.tsx');
    expect(page).toContain('initialJobId');
    expect(page).toContain('setResumedIntent(initialIntent ?? null)');
    const detail = read('src/components/opportunities/OpportunityDetail.tsx');
    expect(detail).toContain("initialIntent === 'message'");
    expect(detail).toContain('setShowConversation(true)');
    expect(detail).toContain('setShowApply(true)');
  });
});
