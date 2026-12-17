import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import DriverWorkConversation from '@/components/home/DriverWorkConversation';
import DriverJobSearchCard from '@/components/jobSearch/DriverJobSearchCard';
import { AppShell } from '@/components/layout/AppShell';

export {
  FIND_WORK_CONTINUE_LABEL,
  FIND_WORK_PROFILE_ERROR_LINE,
  FIND_WORK_NOT_AVAILABLE,
} from '@/components/home/DriverWorkConversation';

export default function FindWork() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const managingCard = params.get('task') === 'job-search-card';
  return (
    <AppShell><main className="px-4 py-10">
      <div className="mx-auto w-full max-w-3xl">
        <Button data-testid="find-work-dashboard" variant="ghost" onClick={() => navigate('/dashboard')} className="mb-6 gap-2">
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Button>
        {managingCard ? <><Button variant="ghost" onClick={() => navigate('/find-work')} className="mb-4">Back to Find Work</Button><DriverJobSearchCard /></> : <>
        <Button variant="outline" onClick={() => navigate('/find-work?task=job-search-card')} className="mb-4">Manage my job-search card</Button>
        <h1 className="mb-2 text-2xl font-bold">Talk to HaulTrackerPro</h1>
        <p className="mb-4 text-sm text-muted-foreground">
          Find Work: tell HaulTrackerPro what you are looking for and see real openings. Review your work profile before saving any changes.
        </p>
        <DriverWorkConversation />
        </>}
      </div>
    </main></AppShell>
  );
}
