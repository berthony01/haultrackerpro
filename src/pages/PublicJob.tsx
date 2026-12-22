import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Home,
  MapPin,
  MessageSquare,
  Send,
  Truck,
  UserPlus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppShell } from '@/components/layout/AppShell';
import { BrandedLoading } from '@/components/layout/BrandedLoading';
import { MarketingFooter } from '@/components/marketing/MarketingFooter';
import { MarketingHeader } from '@/components/marketing/MarketingHeader';
import SEOHead from '@/components/SEOHead';
import { FreeAccountPrompt } from '@/components/opportunities/FreeAccountPrompt';
import { JobSharePanel } from '@/components/opportunities/JobSharePanel';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import {
  isJobId,
  publicJobPayLabel,
  publicJobPlace,
  publicJobResumePath,
  rememberJobShareAttribution,
  type PublicJob as PublicJobData,
  type PublicJobIntent,
} from '@/lib/opportunities/publicJobs';

/**
 * Direct public page for one active opportunity (Dec 21, 2026, Bert).
 * Anyone can open and share it signed-out; the share is generic (no
 * referrer, no contact details). Apply, message, and tracked referral
 * prompt a free account signed-out and resume on this exact job after
 * sign-in. An incoming tracked ref is preserved, never shown publicly.
 */
export default function PublicJob() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const [job, setJob] = useState<PublicJobData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [promptIntent, setPromptIntent] = useState<PublicJobIntent | null>(null);
  const shareRef = params.get('ref');

  useEffect(() => {
    if (!id || !isJobId(id)) {
      setLoading(false);
      return;
    }
    rememberJobShareAttribution(id, params.get('utm_source'), shareRef);
    let live = true;
    setLoading(true);
    setFailed(false);
    void (supabase as any)
      .rpc('get_public_job', { _opportunity_id: id })
      .then(({ data, error }: any) => {
        if (!live) return;
        if (error) setFailed(true);
        else setJob((data as PublicJobData | null) ?? null);
        setLoading(false);
      });
    return () => {
      live = false;
    };
  }, [id, params, shareRef]);

  const act = (intent: PublicJobIntent) => {
    if (!job) return;
    if (user) {
      navigate(publicJobResumePath(job.id, intent, shareRef));
    } else {
      setPromptIntent(intent);
    }
  };

  const shell = (children: React.ReactNode) =>
    user ? (
      <AppShell>
        {children}
        <MarketingFooter />
      </AppShell>
    ) : (
      <div className="app-shell min-h-dvh bg-background text-foreground">
        <MarketingHeader />
        {children}
        <MarketingFooter />
      </div>
    );

  if (loading || authLoading)
    return shell(
      <main className="px-4 py-10">
        <BrandedLoading label="Loading job" />
      </main>,
    );

  if (failed)
    return shell(
      <main className="mx-auto max-w-3xl px-4 py-12" data-testid="public-job-error">
        <SEOHead
          title="Job could not load | HaulTrackerPro"
          description="This driving job could not load. See current openings on Find Work."
          path={`/jobs/${id ?? ''}`}
          noindex
        />
        <h1 className="text-2xl font-black">This job could not load</h1>
        <p className="mt-2 text-muted-foreground">
          Check your connection and try again, or see current openings with
          pay and home time up front.
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button className="min-h-11" onClick={() => window.location.reload()}>
            Try again
          </Button>
          <Button asChild variant="outline" className="min-h-11">
            <Link to="/find-work">See current openings</Link>
          </Button>
        </div>
      </main>,
    );

  if (!job)
    return shell(
      <main className="mx-auto max-w-3xl px-4 py-12">
        <SEOHead
          title="Job not available | HaulTrackerPro"
          description="This driving job is no longer available. See current openings on Find Work."
          path={`/jobs/${id ?? ''}`}
          noindex
        />
        <h1 className="text-2xl font-black">This job is not available</h1>
        <p className="mt-2 text-muted-foreground">
          It may have closed or expired. See current openings with pay and
          home time up front.
        </p>
        <Button asChild className="mt-5 min-h-11">
          <Link to="/find-work">See current openings</Link>
        </Button>
      </main>,
    );

  const place = publicJobPlace(job);
  const pay = publicJobPayLabel(job);
  const description = `${job.title} at ${job.company_name}. ${pay}. ${job.home_time ? `Home time: ${job.home_time}. ` : ''}See pay, home time, and equipment before you apply.`;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: job.description || description,
    datePosted: job.published_at || undefined,
    validThrough: job.expires_at || undefined,
    employmentType: 'FULL_TIME',
    url: `https://haultrackerpro.com/jobs/${job.id}`,
    hiringOrganization: { '@type': 'Organization', name: job.company_name },
    jobLocation: place
      ? {
          '@type': 'Place',
          address: {
            '@type': 'PostalAddress',
            addressLocality: job.hiring_city || undefined,
            addressRegion: job.hiring_state || undefined,
            addressCountry: 'US',
          },
        }
      : undefined,
  };
  const facts: Array<[string, string | null | undefined]> = [
    ['Pay', pay],
    [
      'Sign-on bonus',
      job.sign_on_bonus
        ? `$${Number(job.sign_on_bonus).toLocaleString()}`
        : null,
    ],
    ['Home time', job.home_time],
    ['Route', job.route_type],
    ['Driver type', job.driver_type],
    ['Employment', job.employment_model],
    ['Team setup', job.team_configuration],
    ['Trailer', job.trailer_type],
    ['Equipment year', job.equipment_year],
    ['CDL class', job.required_cdl_class],
    [
      'Experience',
      job.min_years_experience != null
        ? `${job.min_years_experience}+ years`
        : null,
    ],
    ['Detention pay', job.detention_pay],
    ['Layover pay', job.layover_pay],
    [
      'Deadhead paid',
      job.deadhead_paid == null ? null : job.deadhead_paid ? 'Yes' : 'No',
    ],
    [
      'Pets / riders',
      [
        job.pets_allowed ? 'Pets allowed' : null,
        job.riders_allowed ? 'Riders allowed' : null,
      ]
        .filter(Boolean)
        .join(' · ') || null,
    ],
  ];
  const shownFacts = facts.filter(([, v]) => v);

  return shell(
    <main
      className="mx-auto w-full max-w-4xl px-4 py-8"
      data-testid="public-job-page"
    >
      <SEOHead
        title={`${job.title} at ${job.company_name} | HaulTrackerPro`}
        description={description}
        path={`/jobs/${job.id}`}
        jsonLd={jsonLd}
      />
      <Button asChild variant="ghost" className="mb-4 min-h-11 gap-2 px-2">
        <Link to="/find-work">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All active jobs
        </Link>
      </Button>
      <p className="flex items-center gap-2 text-sm font-semibold text-primary">
        <Briefcase className="h-4 w-4" aria-hidden="true" /> Driving job
      </p>
      <h1 className="mt-2 break-words text-3xl font-black">{job.title}</h1>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-lg font-semibold">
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
        <p className="mt-2 flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin className="h-4 w-4" aria-hidden="true" /> Hiring area: {place}
        </p>
      )}
      <section className="premium-card mt-6 p-5">
        <p className="text-sm font-semibold text-muted-foreground">Pay</p>
        <p className="text-3xl font-black text-primary">{pay}</p>
        {job.home_time && (
          <p className="mt-2 flex items-center gap-2 text-sm">
            <Home className="h-4 w-4" aria-hidden="true" /> {job.home_time}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-2">
          <Button className="min-h-11 flex-1 sm:flex-none" onClick={() => act('apply')}>
            <Send className="h-4 w-4" aria-hidden="true" />
            {user ? 'Apply now' : 'Apply with a free account'}
          </Button>
          <Button
            variant="secondary"
            className="min-h-11 flex-1 sm:flex-none"
            onClick={() => act('message')}
          >
            <MessageSquare className="h-4 w-4" aria-hidden="true" /> Message recruiter
          </Button>
          <Button
            variant="outline"
            className="min-h-11 flex-1 sm:flex-none"
            onClick={() => act('refer')}
          >
            <UserPlus className="h-4 w-4" aria-hidden="true" /> Refer and track
          </Button>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
          Browsing and sharing are public. Applying, messaging, and tracked
          referrals take a free account. Your contact stays private until
          you apply and choose to share it, and no contact details are shown
          on this page.
        </p>
      </section>
      <section
        className="premium-card mt-4 grid gap-4 p-5 sm:grid-cols-2"
        aria-label="Job facts"
      >
        {shownFacts.map(([label, value]) => (
          <div key={label}>
            <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              {label}
            </p>
            <p className="font-semibold">{value}</p>
          </div>
        ))}
      </section>
      {job.description && (
        <section className="premium-card mt-4 p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Truck className="h-5 w-5" aria-hidden="true" /> About this job
          </h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
            {job.description}
          </p>
        </section>
      )}
      {job.requirements && (
        <section className="premium-card mt-4 p-5">
          <h2 className="text-lg font-bold">Requirements</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
            {job.requirements}
          </p>
        </section>
      )}
      {job.benefits && (
        <section className="premium-card mt-4 p-5">
          <h2 className="text-lg font-bold">Benefits</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
            {job.benefits}
          </p>
        </section>
      )}
      <div className="mt-4">
        <JobSharePanel
          jobId={job.id}
          title={job.title}
          companyName={job.company_name}
          mode="generic"
        />
      </div>
      {promptIntent && (
        <FreeAccountPrompt
          open
          onOpenChange={(open) => {
            if (!open) setPromptIntent(null);
          }}
          jobId={job.id}
          jobTitle={job.title}
          intent={promptIntent}
          shareRef={shareRef}
        />
      )}
    </main>,
  );
}
