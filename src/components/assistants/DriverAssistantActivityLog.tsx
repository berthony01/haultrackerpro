import { useState } from 'react';
import { useDriverAssistantAuditPage } from '@/hooks/useAssistantAudit';
import { ActivityPagedList } from './ActivityPagedList';
import { Button } from '@/components/ui/button';
import { CheckCircle2, Clock3 } from 'lucide-react';

/** Driver-visible activity for direct assistants. */
export function DriverAssistantActivityLog() {
  const [page,setPage]=useState(1); const [entity,setEntity]=useState(''); const [days,setDays]=useState(0); const [person,setPerson]=useState('');
  const query = useDriverAssistantAuditPage(page,entity,days,person);
  const data=query.data?.rows; const total=query.data?.total??0; const { isLoading } = query;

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
  if ((!data || data.length === 0) && !entity && !days && !person) {
    return <div className="rounded-2xl border border-dashed border-border bg-muted/10 px-5 py-7 text-center">
      <CheckCircle2 className="mx-auto h-8 w-8 text-primary" aria-hidden="true" />
      <p className="mt-3 font-bold">No direct assistant activity yet</p>
      <p className="mx-auto mt-1 max-w-md text-sm leading-relaxed text-muted-foreground">
        When an invited assistant accepts and starts working, their actions will appear here.
      </p>
    </div>;
  }

  return <ActivityPagedList rows={data??[]} total={total} page={page} setPage={setPage} entity={entity} setEntity={setEntity} days={days} setDays={setDays} who="assistant" person={person} setPerson={setPerson} />;
}
