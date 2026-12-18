import { useEffect, useRef, useState } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DriverWorkConversation from '@/components/home/DriverWorkConversation';
import DriverJobSearchCard from '@/components/jobSearch/DriverJobSearchCard';
import { OpportunitiesPage } from '@/components/opportunities/OpportunitiesPage';
import { AppShell } from '@/components/layout/AppShell';

export {
  FIND_WORK_CONTINUE_LABEL,
  FIND_WORK_PROFILE_ERROR_LINE,
  FIND_WORK_NOT_AVAILABLE,
} from '@/components/home/DriverWorkConversation';

/**
 * Final audit fix (Dec 18, 2026): Find Work opens on opportunity truth
 * cards first (pay, home time, equipment, verified, response time).
 * The guided conversation is secondary, below the real openings.
 */
function TruthCards({ onUpgrade, onFindWork }: { onUpgrade: () => void; onFindWork: () => void }) {
  let hasClient = true;
  try { useQueryClient(); } catch { hasClient = false; }
  const [client] = useState(() => new QueryClient());
  const page = <OpportunitiesPage onUpgrade={onUpgrade} onFindWork={onFindWork} />;
  return hasClient ? page : <QueryClientProvider client={client}>{page}</QueryClientProvider>;
}

export default function FindWork() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const conversationRef = useRef<HTMLDivElement | null>(null);
  const managingCard = params.get('task') === 'job-search-card';
  // Job-share attribution: remember source + sharer for this job so the
  // application/referral chain can credit the right person. No private data.
  useEffect(() => {
    const job = params.get('job');
    if (!job) return;
    try {
      localStorage.setItem(`htp-job-share:${job}`, JSON.stringify({
        source: params.get('utm_source') ?? 'direct',
        ref: params.get('ref'),
        at: new Date().toISOString(),
      }));
    } catch { /* storage unavailable */ }
  }, [params]);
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
