/** Public/share Driver Report Card page.
 * Opens only when the driver published the slug page or the visitor holds
 * a live share-link token. Shows only the sections the driver turned on.
 * The driver owns this proof; there is no secret blacklist behind it. */
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppShell } from '@/components/layout/AppShell';
import { BrandedLoading } from '@/components/layout/BrandedLoading';
import SEOHead from '@/components/SEOHead';
import { supabase } from '@/integrations/supabase/client';
import {
  ReportCategoryCards, ReportRatingList,
} from '@/components/proof/DriverReportCardPanel';
import {
  ANTI_BLACKLIST_COPY, reportCardVerdict, type PublicReportCard,
} from '@/lib/driverReportCard';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args: Record<string, unknown>) =>
  PromiseLike<{ data: unknown; error: { message?: string } | null }>;

export default function DriverReportCardPublic() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const token = params.get('t');
  const [card, setCard] = useState<PublicReportCard | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const result = await rpc('get_driver_report_card_public', {
      _slug: slug ?? null, _token: token,
    });
    setCard((result.data as PublicReportCard | null) ?? null);
    setLoading(false);
  }, [slug, token]);

  useEffect(() => { void load(); }, [load]);

  if (loading) return <AppShell><main className="px-4 py-10"><BrandedLoading label="Loading report card" /></main></AppShell>;

  if (!card) return (
    <AppShell><main className="mx-auto w-full max-w-3xl px-4 py-12">
      <SEOHead title="Report card not available | HaulTrackerPro"
        description="This driver report card is private or the link no longer works."
        path={`/proof/driver/${slug ?? ''}`} noindex />
      <h1 className="text-2xl font-black">This report card is not available</h1>
      <p className="mt-2 text-muted-foreground">
        It may be private, or the share link may have been revoked or replaced.
        Ask the driver for a fresh link. Report cards belong to the driver, who
        decides who sees them.
      </p>
      <Button asChild className="mt-5 min-h-12"><Link to="/find-work">See driving jobs</Link></Button>
    </main></AppShell>
  );

  const verdict = reportCardVerdict(card);
  const showDetails = card.sections?.rating_details === true;

  return (
    <AppShell><main className="mx-auto w-full max-w-5xl space-y-5 px-4 py-8" data-testid="driver-report-card-public">
      <SEOHead title={`${card.driver_name} driver report card | HaulTrackerPro`}
        description="Driver-owned verified report card, shared by the driver."
        path={`/proof/driver/${slug ?? ''}`} noindex />
      <header>
        <p className="flex items-center gap-2 text-sm font-semibold text-primary">
          <ShieldCheck className="h-4 w-4" aria-hidden /> Driver Report Card
        </p>
        <h1 className="mt-2 break-words text-3xl font-black">{card.driver_name}</h1>
        {card.headline && <p className="mt-1 break-words text-lg text-muted-foreground">{card.headline}</p>}
        <p className="mt-3 break-words text-base font-semibold">{verdict.headline}</p>
        <p className="mt-1 text-sm text-muted-foreground">{ANTI_BLACKLIST_COPY}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Ratings come only from verified relationships: a completed dispatched
          load or a verified hire. Category scores show at 3 eligible verified
          ratings, always with count and date range. Ratings expire from scores
          after 12 months, and disputed ratings are excluded while under review.
          This page shows only what the driver chose to share.
        </p>
      </header>

      <ReportCategoryCards categories={card.categories} />

      {showDetails && (
        <section className="space-y-3" aria-label="Verified rating details">
          <h2 className="text-lg font-bold">Verified rating details</h2>
          <ReportRatingList ratings={card.ratings} />
        </section>
      )}
    </main></AppShell>
  );
}
