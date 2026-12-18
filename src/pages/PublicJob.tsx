import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { BadgeCheck, Briefcase, Home, MapPin, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppShell } from '@/components/layout/AppShell';
import { BrandedLoading } from '@/components/layout/BrandedLoading';
import SEOHead from '@/components/SEOHead';
import { supabase } from '@/integrations/supabase/client';

type PublicJob = Record<string, any>;

export default function PublicJob() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const [job, setJob] = useState<PublicJob | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    try {
      localStorage.setItem(`htp-job-share:${id}`, JSON.stringify({
        source: params.get('utm_source') ?? 'direct',
        ref: params.get('ref'),
        at: new Date().toISOString(),
      }));
    } catch { /* storage unavailable */ }
    let live = true;
    void (supabase as any).rpc('get_public_job', { _opportunity_id: id }).then(({ data }: any) => {
      if (live) { setJob(data ?? null); setLoading(false); }
    });
    return () => { live = false; };
  }, [id, params]);

  if (loading) return <AppShell><main className="px-4 py-10"><BrandedLoading label="Loading job" /></main></AppShell>;
  if (!job) return (
    <AppShell><main className="mx-auto max-w-3xl px-4 py-12">
      <SEOHead title="Job not available | HaulTrackerPro" description="This driving job is no longer available." path={`/jobs/${id ?? ''}`} noindex />
      <h1 className="text-2xl font-black">This job is not available</h1>
      <p className="mt-2 text-muted-foreground">It may have closed or expired. See current openings with pay and home time up front.</p>
      <Button asChild className="mt-5 min-h-11"><Link to="/find-work">See current openings</Link></Button>
    </main></AppShell>
  );

  const place = [job.hiring_city, job.hiring_state].filter(Boolean).join(', ') || (job.hiring_states ?? []).join(', ');
  const pay = job.flat_weekly_pay ? `$${Number(job.flat_weekly_pay).toLocaleString()}/week`
    : job.cpm ? `$${job.cpm}/mile`
    : job.percentage_pay ? `${job.percentage_pay}% pay`
    : job.estimated_weekly_gross ? `About $${Number(job.estimated_weekly_gross).toLocaleString()}/week estimated` : 'Pay details in the listing';
  const description = `${job.title} at ${job.company_name}. ${pay}. ${job.home_time ? `Home time: ${job.home_time}. ` : ''}See pay, home time, and equipment before you apply.`;
  const jsonLd = {
    '@context': 'https://schema.org', '@type': 'JobPosting',
    title: job.title, description: job.description || description,
    datePosted: job.published_at || undefined, validThrough: job.expires_at || undefined,
    employmentType: 'FULL_TIME',
    hiringOrganization: { '@type': 'Organization', name: job.company_name },
    jobLocation: place ? { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: job.hiring_city || undefined, addressRegion: job.hiring_state || undefined, addressCountry: 'US' } } : undefined,
  };
  const facts = [
    ['Pay', pay], ['Home time', job.home_time], ['Route', job.route_type], ['Driver type', job.driver_type],
    ['Trailer', job.trailer_type], ['Equipment year', job.equipment_year], ['CDL class', job.required_cdl_class],
    ['Experience', job.min_years_experience != null ? `${job.min_years_experience}+ years` : null],
    ['Detention pay', job.detention_pay], ['Layover pay', job.layover_pay],
    ['Deadhead paid', job.deadhead_paid == null ? null : job.deadhead_paid ? 'Yes' : 'No'],
    ['Pets / riders', [job.pets_allowed ? 'Pets allowed' : null, job.riders_allowed ? 'Riders allowed' : null].filter(Boolean).join(' · ') || null],
  ].filter(([, v]) => v);

  return (
    <AppShell><main className="mx-auto w-full max-w-4xl px-4 py-8" data-testid="public-job-page">
      <SEOHead title={`${job.title} at ${job.company_name} | HaulTrackerPro`} description={description} path={`/jobs/${job.id}`} jsonLd={jsonLd} />
      <p className="flex items-center gap-2 text-sm font-semibold text-primary"><Briefcase className="h-4 w-4" /> Driving job</p>
      <h1 className="mt-2 break-words text-3xl font-black">{job.title}</h1>
      <p className="mt-1 flex flex-wrap items-center gap-2 text-lg font-semibold">{job.company_name}
        {job.verified_carrier && <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs"><BadgeCheck className="h-3.5 w-3.5" /> Verified carrier</span>}
        {job.dot_mc_verified && <span className="rounded-full border border-border px-2 py-0.5 text-xs">DOT/MC checked</span>}
      </p>
      {place && <p className="mt-2 flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-4 w-4" /> Hiring area: {place}</p>}
      <section className="premium-card mt-6 p-5">
        <p className="text-sm font-semibold text-muted-foreground">Pay</p>
        <p className="text-3xl font-black text-primary">{pay}</p>
        {job.home_time && <p className="mt-2 flex items-center gap-2 text-sm"><Home className="h-4 w-4" /> {job.home_time}</p>}
        <Button asChild className="mt-5 min-h-11 w-full sm:w-auto">
          <Link to={`/find-work?job=${job.id}${params.get('utm_source') ? `&utm_source=${encodeURIComponent(params.get('utm_source')!)}` : ''}${params.get('ref') ? `&ref=${encodeURIComponent(params.get('ref')!)}` : ''}`}>Apply on HaulTrackerPro</Link>
        </Button>
        <p className="mt-2 text-xs text-muted-foreground">Your contact stays private until you apply and choose to share it.</p>
      </section>
      <section className="premium-card mt-4 grid gap-4 p-5 sm:grid-cols-2" aria-label="Job facts">
        {facts.map(([label, value]) => <div key={label as string}><p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{label}</p><p className="font-semibold">{value}</p></div>)}
      </section>
      {job.description && <section className="premium-card mt-4 p-5"><h2 className="flex items-center gap-2 text-lg font-bold"><Truck className="h-5 w-5" /> About this job</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{job.description}</p></section>}
      {job.requirements && <section className="premium-card mt-4 p-5"><h2 className="text-lg font-bold">Requirements</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{job.requirements}</p></section>}
      {job.benefits && <section className="premium-card mt-4 p-5"><h2 className="text-lg font-bold">Benefits</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6">{job.benefits}</p></section>}
    </main></AppShell>
  );
}
