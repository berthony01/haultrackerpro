import { useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DriverWorkConversation from '@/components/home/DriverWorkConversation';
import DriverJobSearchCard from '@/components/jobSearch/DriverJobSearchCard';
import { OpportunitiesPage } from '@/components/opportunities/OpportunitiesPage';
import { PublicFindWork } from '@/components/opportunities/PublicFindWork';
import { AppShell } from '@/components/layout/AppShell';
import { BrandedLoading } from '@/components/layout/BrandedLoading';
import { useAuth } from '@/hooks/useAuth';
import {
  isJobId,
  parsePublicJobIntent,
  rememberJobShareAttribution,
  type PublicJobIntent,
} from '@/lib/opportunities/publicJobs';

export {
  FIND_WORK_CONTINUE_LABEL,
  FIND_WORK_PROFILE_ERROR_LINE,
  FIND_WORK_NOT_AVAILABLE,
} from '@/components/home/DriverWorkConversation';

/**
 * Find Work is public signed-out (Dec 21, 2026, Bert): anyone can browse
 * active openings and open a job page. Apply, message, and tracked
 * referral prompt a free account, then resume the exact intent here
 * signed-in. Signed-in Find Work opens on opportunity truth cards first
 * (pay, home time, equipment, verified, response time); the guided
 * conversation is secondary, below the real openings.
 */
function TruthCards({
  onUpgrade,
  onFindWork,
  initialJobId,
  initialIntent,
}: {
  onUpgrade: () => void;
  onFindWork: () => void;
  initialJobId?: string | null;
  initialIntent?: PublicJobIntent | null;
}) {
  let hasClient = true;
  try { useQueryClient(); } catch { hasClient = false; }
  const [client] = useState(() => new QueryClient());
  const page = (
    <OpportunitiesPage
      onUpgrade={onUpgrade}
      onFindWork={onFindWork}
      initialJobId={initialJobId}
      initialIntent={initialIntent}
    />
  );
  return hasClient ? page : <QueryClientProvider client={client}>{page}</QueryClientProvider>;
}

export default function FindWork() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { user, loading } = useAuth();
  const conversationRef = useRef<HTMLDivElement | null>(null);
  const managingCard = params.get('task') === 'job-search-card';
  const jobParam = params.get('job');
  const jobId = isJobId(jobParam) ? jobParam : null;
  const intent = parsePublicJobIntent(params.get('intent'));
  const shareRef = params.get('ref');

  // Capture the arriving job + intent once. The intent is stripped from
  // the URL after capture so a refresh or Back never reopens a dialog the
  // driver already closed; the job stays so the detail remains open.
  const [arrival] = useState<{ jobId: string | null; intent: PublicJobIntent | null }>(
    () => ({ jobId, intent }),
  );

  // Job-share attribution: remember source + sharer for this job so the
  // application/referral chain can credit the right person. A generic
  // visit never erases a tracked ref. No private data.
  useEffect(() => {
    if (!jobId) return;
    rememberJobShareAttribution(jobId, params.get('utm_source'), shareRef);
  }, [jobId, params, shareRef]);

  useEffect(() => {
    if (!user || !params.get('intent')) return;
    const next = new URLSearchParams(params);
    next.delete('intent');
    setParams(next, { replace: true });
  }, [user, params, setParams]);

  if (loading) {
    return (
      <AppShell>
        <main className="px-4 py-10">
          <BrandedLoading label="Loading Find Work" />
        </main>
      </AppShell>
    );
  }

  if (!user) {
    // The job-search card is account data: free account first, then back
    // to the exact task.
    if (managingCard) {
      const next = '/find-work?task=job-search-card';
      return (
        <Navigate
          to={`/auth?mode=signup&intent=driver&next=${encodeURIComponent(next)}`}
          replace
        />
      );
    }
    // A shared job link with no action intent lands on the job's public
    // page, keeping the share source and any tracked ref.
    if (jobId && !intent) {
      const query = new URLSearchParams();
      const source = params.get('utm_source');
      if (source) query.set('utm_source', source);
      if (shareRef) query.set('ref', shareRef);
      const suffix = query.toString() ? `?${query.toString()}` : '';
      return <Navigate to={`/jobs/${jobId}${suffix}`} replace />;
    }
    return (
      <PublicFindWork
        initialPrompt={
          jobId && intent ? { jobId, intent, shareRef } : null
        }
      />
    );
  }

  return (
    <AppShell><main className="px-4 py-10">
      <div className="mx-auto w-full max-w-5xl">
        <Button data-testid="find-work-dashboard" variant="ghost" onClick={() => navigate('/dashboard')} className="mb-6 gap-2">
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Button>
        {managingCard ? <><Button variant="ghost" onClick={() => navigate('/find-work')} className="mb-4">Back to Find Work</Button><DriverJobSearchCard /></> : <>
        <h1 className="mb-2 text-2xl font-bold">Find Work: real openings first</h1>
        <p className="mb-4 text-sm text-muted-foreground">
          Pay, home time, equipment and response time are on every card. Save an opening to get expiry alerts. Your contact stays private until you apply.
        </p>
        <Button variant="outline" onClick={() => navigate('/find-work?task=job-search-card')} className="mb-6 min-h-11">Manage my job-search card</Button>
        <section aria-label="Opportunity truth cards" data-testid="find-work-truth-cards-first">
          <TruthCards
            onUpgrade={() => navigate('/pricing')}
            onFindWork={() => conversationRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            initialJobId={arrival.jobId}
            initialIntent={arrival.intent}
          />
        </section>
        <section aria-label="Guided Find Work conversation" className="mt-10" ref={conversationRef}>
          <h2 className="mb-2 text-xl font-bold">Not seeing the right fit? Talk to HaulTrackerPro</h2>
          <p className="mb-4 text-sm text-muted-foreground">
            Tell HaulTrackerPro what you are looking for. Review your work profile before saving any changes.
          </p>
          <DriverWorkConversation />
        </section>
        </>}
      </div>
    </main></AppShell>
  );
}
