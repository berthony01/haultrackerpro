import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Skeleton } from '@/components/ui/skeleton';
import { STATUS_LABEL } from '@/lib/opportunities/applicationStatus';

export interface ApplicantStatusHistoryRow {
  status: string;
  changed_at: string;
}

/**
 * Fix Batch 5: the paid applicant status history finally has a UI caller.
 * The server RPC is the authority (paid tier + workspace permission);
 * this component only renders what it returns. Mounted in the recruiter
 * pipeline card activity area behind canUseApplicantStatusHistory.
 */
export function ApplicantStatusHistory({ applicationId }: { applicationId: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['applicant-status-history', applicationId],
    queryFn: async (): Promise<ApplicantStatusHistoryRow[]> => {
      const { data, error } = await supabase.rpc('c_applicant_status_history', {
        _application_id: applicationId,
      });
      if (error) throw error;
      return (data ?? []) as ApplicantStatusHistoryRow[];
    },
  });

  return (
    <div data-testid="applicant-status-history" className="mt-3">
      <h4 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
        Applicant status history
      </h4>
      {isLoading ? (
        <Skeleton className="mt-2 h-12 w-full" />
      ) : isError ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Status history could not be loaded. It is included with paid recruiter plans.
        </p>
      ) : !data || data.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">No status changes recorded yet.</p>
      ) : (
        <ol className="mt-2 space-y-1.5">
          {data.map((row, i) => (
            <li key={`${row.changed_at}-${i}`} className="flex flex-wrap items-baseline gap-x-2 text-xs">
              <span className="font-semibold text-foreground">
                {STATUS_LABEL[row.status] ?? row.status.replace(/_/g, ' ')}
              </span>
              <span className="text-muted-foreground">
                {new Date(row.changed_at).toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                })}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
