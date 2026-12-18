/** Locked Batch B1: hire to dispatch/group/onboarding checklist.
 * The connection invite reuses the existing company-driver flow, so the
 * driver still approves. Nothing here marks a step done without a record. */
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CheckCircle2, Circle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { onboardingSteps } from '@/lib/recruiterTrust';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args: Record<string, unknown>) =>
  PromiseLike<{ data: unknown; error: { message?: string } | null }>;

interface OnboardingState {
  application_status: string; relationship_status: string | null;
  invite_status: string | null; invite_error: string | null;
  telegram_group_bound: boolean; first_load_assigned: boolean;
}

export function HireOnboardingPanel({ applicationId }: { applicationId: string }) {
  const [state, setState] = useState<OnboardingState | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    setBusy(true); setFeedback(null);
    const result = await rpc('refresh_hire_onboarding', { _application_id: applicationId });
    setBusy(false);
    if (result.error || !result.data) {
      setFeedback('Onboarding status could not be confirmed. The hire record itself is unchanged.');
      return;
    }
    setState(result.data as OnboardingState);
  };

  const steps = state ? onboardingSteps({
    applicationStatus: state.application_status,
    relationshipStatus: state.relationship_status,
    telegramGroupBound: state.telegram_group_bound,
    firstLoadAssigned: state.first_load_assigned,
    inviteStatus: state.invite_status,
  }) : [];

  return <div className="mb-3 rounded-lg border border-border/60 bg-muted/20 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-semibold">Hire onboarding checklist</p>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void refresh()}>
        {busy ? 'Checking…' : state ? 'Refresh checklist' : 'Start onboarding'}
      </Button>
    </div>
    <p className="mt-1 text-xs text-muted-foreground">
      Dispatch connection, Telegram group and first load, each checked against real records.
    </p>
    {feedback && <p role="status" className="mt-2 text-sm">{feedback}</p>}
    {state?.invite_error && <p className="mt-2 text-sm text-amber-600">
      Connection invite could not be sent automatically ({state.invite_error}). Use Connect driver for dispatch instead.
    </p>}
    {steps.length > 0 && <ul className="mt-3 space-y-2">
      {steps.map(step => <li key={step.key} className="flex gap-2 text-sm">
        {step.done
          ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden />
          : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />}
        <span><span className="font-medium">{step.label}</span>
          <span className="block text-xs text-muted-foreground">{step.detail}</span></span>
      </li>)}
    </ul>}
  </div>;
}
