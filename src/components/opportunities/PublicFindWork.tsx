import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Briefcase,
  Home,
  MapPin,
  MessageSquare,
  Search,
  Send,
  Share2,
  Truck,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { BrandedLoading } from '@/components/layout/BrandedLoading';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import { MarketingHeader } from '@/components/marketing/MarketingHeader';
import SEOHead from '@/components/SEOHead';
import { supabase } from '@/integrations/supabase/client';
import { FreeAccountPrompt } from './FreeAccountPrompt';
import { JobSharePanel } from './JobSharePanel';
import {
  PUBLIC_FIND_WORK_DESCRIPTION,
  PUBLIC_FIND_WORK_TITLE,
  publicJobPayLabel,
  publicJobPlace,
  type PublicJob,
  type PublicJobIntent,
} from '@/lib/opportunities/publicJobs';

/**
 * Public Find Work (Dec 21, 2026, Bert): active opportunities only,
 * browsable signed-out. Apply, message, and tracked referral prompt a
 * free account and resume on the exact job. Public share is generic.
 * No contact details are shown or selected.
 */
export function PublicFindWork({
  initialPrompt,
}: {
  initialPrompt?: {
    jobId: string;
    intent: PublicJobIntent;
    shareRef?: string | null;
  } | null;
} = {}) {
  const [jobs, setJobs] = useState<PublicJob[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [shareJobId, setShareJobId] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<{
    jobId: string;
    jobTitle: string | null;
    intent: PublicJobIntent;
    shareRef?: string | null;
  } | null>(null);

  const load = () => {
    setFailed(false);
    setJobs(null);
    void (supabase as any).rpc('list_public_jobs').then(({ data, error }: any) => {
      if (error) {
        setFailed(true);
        return;
      }
      setJobs(Array.isArray(data) ? (data as PublicJob[]) : []);
    });
  };

  useEffect(load, []);

  useEffect(() => {
    if (!initialPrompt || !jobs) return;
    const job = jobs.find((j) => j.id === initialPrompt.jobId);
    setPrompt({
      jobId: initialPrompt.jobId,
      jobTitle: job?.title ?? null,
      intent: initialPrompt.intent,
      shareRef: initialPrompt.shareRef ?? null,
    });
    // Open once for the arriving intent; later list reloads must not
    // reopen a prompt the driver closed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt?.jobId, initialPrompt?.intent, jobs === null]);

  const visible = useMemo(() => {
    if (!jobs) return [];
    const q = search.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter((job) =>
      [
        job.title,
        job.company_name,
        publicJobPlace(job),
        job.route_type,
        job.driver_type,
        job.trailer_type,
        job.home_time,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [jobs, search]);

  return (
    <div className="app-shell min-h-dvh bg-background text-foreground">
      <SEOHead
        title={PUBLIC_FIND_WORK_TITLE}
        description={PUBLIC_FIND_WORK_DESCRIPTION}
        path="/find-work"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: 'Active truck driving jobs on HaulTrackerPro',
          itemListElement: (jobs ?? []).map((job, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            url: `https://haultrackerpro.com/jobs/${job.id}`,
            name: `${job.title} at ${job.company_name}`,
          })),
        }}
      />
      <MarketingHeader />
      <main className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 lg:py-12">
        <p className="flex items-center gap-2 text-sm font-semibold text-primary">
          <Briefcase className="h-4 w-4" aria-hidden="true" /> Find Work
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">
          Real openings. Pay and home time up front.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
          Browse active driving jobs without an account. Every listing shows
          pay, home time, and equipment before you apply. Applying or
          messaging the recruiter takes a free account, and no contact
          details are shown publicly.
        </p>

        <div className="relative mt-6 max-w-xl">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, company, city, state, route, or trailer"
            aria-label="Search active jobs"
            className="min-h-11 rounded-xl pl-9"
          />
        </div>

        {jobs === null && !failed && (
          <div className="py-10">
            <BrandedLoading label="Loading active jobs" />
          </div>
        )}

        {failed && (
          <section
            role="alert"
            className="premium-card mt-6 p-5"
            data-testid="public-jobs-error"
          >
            <h2 className="text-lg font-bold">Jobs could not load</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Check your connection and try again. No account is needed to
              browse.
            </p>
            <Button className="mt-4 min-h-11" onClick={load}>
              Try again
            </Button>
          </section>
        )}

        {jobs !== null && !failed && (
          <>
            <p className="mt-6 text-sm font-semibold" aria-live="polite">
              {visible.length} active {visible.length === 1 ? 'opening' : 'openings'}
              {search.trim() ? ` matching "${search.trim()}"` : ''}
            </p>
            {visible.length === 0 ? (
              <section
                className="premium-card mt-4 p-5"
                data-testid="public-jobs-empty"
              >
                <h2 className="text-lg font-bold">
                  {jobs.length === 0
                    ? 'No eligible openings showing right now'
                    : 'No openings match that search'}
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  {jobs.length === 0
                    ? 'Eligible jobs appear here once a recruiter publishes from a complete workspace, including a valid company phone. Create a free account to track loads and get ready to apply.'
                    : 'Try a city, state, company, or trailer type instead.'}
                </p>
                {jobs.length === 0 && (
                  <Button asChild className="mt-4 min-h-11">
                    <Link to="/auth?mode=signup&intent=driver">
                      Create a free account
                    </Link>
                  </Button>
                )}
              </section>
            ) : (
              <div className="mt-4 grid gap-4" data-testid="public-jobs-list">
                {visible.map((job) => {
                  const place = publicJobPlace(job);
                  return (
                    <article
                      key={job.id}
                      className="premium-card p-5"
                      data-testid="public-job-card"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="break-words text-xl font-black">
                            <Link
                              to={`/jobs/${job.id}`}
                              className="hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                            >
                              {job.title}
                            </Link>
                          </h2>
                          <p className="mt-1 flex flex-wrap items-center gap-2 font-semibold">
                            {job.company_name}
                            {job.verified_carrier && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs">
                                <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" /> Verified carrier
                              </span>
                            )}
                            {job.dot_mc_verified && (
                              <span className="rounded-full border border-border px-2 py-0.5 text-xs">
                                DOT/MC checked
                              </span>
                            )}
                            {job.featured && (
                              <span className="rounded-full border border-border px-2 py-0.5 text-xs">
                                Featured
                              </span>
                            )}
                          </p>
                          {place && (
                            <p className="mt-1 flex items-center gap-1 text-sm text-muted-foreground">
                              <MapPin className="h-4 w-4" aria-hidden="true" /> Hiring area: {place}
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-semibold text-muted-foreground">Pay</p>
                          <p className="text-2xl font-black text-primary">
                            {publicJobPayLabel(job)}
                          </p>
                          {job.sign_on_bonus ? (
                            <p className="text-xs font-semibold">
                              ${Number(job.sign_on_bonus).toLocaleString()} sign-on bonus
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                        {job.home_time && (
                          <span className="flex items-center gap-1">
                            <Home className="h-4 w-4" aria-hidden="true" /> {job.home_time}
                          </span>
                        )}
                        {job.route_type && <span>{job.route_type}</span>}
                        {job.driver_type && <span>{job.driver_type}</span>}
                        {job.trailer_type && (
                          <span className="flex items-center gap-1">
                            <Truck className="h-4 w-4" aria-hidden="true" /> {job.trailer_type}
                          </span>
                        )}
                        {job.required_cdl_class && (
                          <span>CDL class {job.required_cdl_class}</span>
                        )}
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        <Button
                          className="min-h-11 flex-1 sm:flex-none"
                          onClick={() =>
                            setPrompt({ jobId: job.id, jobTitle: job.title, intent: 'apply' })
                          }
                        >
                          <Send className="h-4 w-4" aria-hidden="true" /> Apply free
                        </Button>
                        <Button
                          variant="secondary"
                          className="min-h-11 flex-1 sm:flex-none"
                          onClick={() =>
                            setPrompt({ jobId: job.id, jobTitle: job.title, intent: 'message' })
                          }
                        >
                          <MessageSquare className="h-4 w-4" aria-hidden="true" /> Message recruiter
                        </Button>
                        <Button asChild variant="outline" className="min-h-11 flex-1 sm:flex-none">
                          <Link to={`/jobs/${job.id}`}>View job</Link>
                        </Button>
                        <Button
                          variant="outline"
                          className="min-h-11 flex-1 sm:flex-none"
                          aria-expanded={shareJobId === job.id}
                          onClick={() =>
                            setShareJobId(shareJobId === job.id ? null : job.id)
                          }
                        >
                          <Share2 className="h-4 w-4" aria-hidden="true" /> Share
                        </Button>
                        <Button
                          variant="ghost"
                          className="min-h-11 flex-1 sm:flex-none"
                          onClick={() =>
                            setPrompt({ jobId: job.id, jobTitle: job.title, intent: 'refer' })
                          }
                        >
                          <UserPlus className="h-4 w-4" aria-hidden="true" /> Refer and track
                        </Button>
                      </div>
                      {shareJobId === job.id && (
                        <div className="mt-4">
                          <JobSharePanel
                            jobId={job.id}
                            title={job.title}
                            companyName={job.company_name}
                            mode="generic"
                          />
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </main>
      <MarketingFooter />
      {prompt && (
        <FreeAccountPrompt
          open
          onOpenChange={(open) => {
            if (!open) setPrompt(null);
          }}
          jobId={prompt.jobId}
          jobTitle={prompt.jobTitle}
          intent={prompt.intent}
          shareRef={prompt.shareRef ?? null}
        />
      )}
    </div>
  );
}
