import { useDriverAssistantAudit, formatAuditAction } from '@/hooks/useAssistantAudit';
import { Button } from '@/components/ui/button';
import { CheckCircle2, Clock3 } from 'lucide-react';

/** Driver-visible activity for direct assistants. */
export function DriverAssistantActivityLog() {
  const query = useDriverAssistantAudit(100);
  const { data, isLoading } = query;

  if (isLoading) {
    return <div className="space-y-3" role="status" aria-label="Loading direct assistant activity">
      <div className="h-20 animate-pulse rounded-2xl bg-muted/60" />
      <div className="h-20 animate-pulse rounded-2xl bg-muted/40" />
    </div>;
  }
  if (query.error) {
    return <div role="alert" className="space-y-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4">
      <p className="font-bold">Direct assistant activity could not be verified.</p>
      <p className="text-sm text-muted-foreground">Nothing was changed. Try loading it again.</p>
      <Button variant="outline" className="min-h-12" onClick={() => void query.refetch()}>Try again</Button>
    </div>;
  }
  if (!data || data.length === 0) {
    return <div className="rounded-2xl border border-dashed border-border bg-muted/10 px-5 py-7 text-center">
      <CheckCircle2 className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
      <p className="mt-3 font-bold">No direct assistant activity yet</p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
        When an invited assistant accepts and starts working, their actions will appear here.
      </p>
    </div>;
  }

  return (
    <div className="divide-y rounded-2xl border border-border/60">
      {data.slice(0, 12).map((row) => (
        <div key={row.id} className="flex items-start gap-3 p-3.5 text-sm">
          <Clock3 className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="leading-relaxed">
              <span className="break-all font-bold">{row.assistant_email ?? 'Assistant'}</span>{' '}
              <span className="text-muted-foreground">{formatAuditAction(row.action, row.entity_type)}</span>
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{new Date(row.created_at).toLocaleString()}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
