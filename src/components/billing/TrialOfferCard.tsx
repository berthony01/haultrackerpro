import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { usePlanTrials } from '@/hooks/usePlanTrials';
import { useDriverProGrant } from '@/hooks/useDriverProGrant';
import { DriverProGrantCard } from '@/components/billing/DriverProGrantCard';
import { grantBlocksDriverTrial, grantDisplayState, grantIsActive, grantIsClaimable } from '@/lib/driverProGrant';
import { useSubscription } from '@/hooks/useSubscription';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import {
  TRIAL_OFFERS,
  trialDaysLeft,
  plainTrialError,
  eligibleTrialFamilies,
  driverProState,
  type TrialFamily,
} from '@/lib/planTrials';

/**
 * 7-day no-card trial card. Rendered inside the app-shell theme on /start
 * and agency surfaces so it is dark like the rest of the signed-in app.
 * Equal-height: h-full flex column, action pinned with mt-auto.
 */
export function TrialOfferCard({ family, onStarted }: { family: TrialFamily; onStarted?: () => void }) {
  const offer = TRIAL_OFFERS[family];
  const { trials, startTrial, starting } = usePlanTrials();
  const { grant } = useDriverProGrant();
  const subscription = useSubscription();
  const trial = trials.find((t) => t.family === family);
  const [msg, setMsg] = useState<string | null>(null);
  // Existing-driver free month replaces the 7-day driver trial: never
  // offer the trial to a driver whose grant is claimable, running, or used.
  if (family === 'driver' && grantBlocksDriverTrial(grant)) {
    if (grantIsClaimable(grant) || grantIsActive(grant)) {
      // D-1/D-2: no claim offer to an already-Pro holder and no
      // active-month copy once paid took over or was cancelled.
      if (grantDisplayState(grant, subscription) === null) return null;
      return <DriverProGrantCard onClaimed={onStarted} />;
    }
    return (
      <Card className="flex h-full flex-col p-5" data-testid="driver-pro-grant-used">
        <h3 className="font-black">Driver Pro free month used</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Your data is preserved. Continue at {offer.price} when ready.
        </p>
      </Card>
    );
  }
  if (trial?.status === 'active') {
    return (
      <Card className="flex h-full flex-col p-5 border-primary/40" data-testid={`trial-active-${family}`}>
        <h3 className="font-black">{offer.label} trial active</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {trialDaysLeft(trial.ends_at)} days left. Trial ends {new Date(trial.ends_at).toLocaleDateString()}.
          Then {offer.price} if you choose to continue. No card was charged.
        </p>
      </Card>
    );
  }
  if (trial) {
    return (
      <Card className="flex h-full flex-col p-5" data-testid={`trial-used-${family}`}>
        <h3 className="font-black">{offer.label} trial used</h3>
        <p className="mt-1 text-sm text-muted-foreground">Your data is preserved. Continue at {offer.price} when ready.</p>
      </Card>
    );
  }
  return (
    <Card className="flex h-full flex-col p-5 border-primary/30" data-testid={`trial-offer-${family}`}>
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Preview before you pay</p>
      <h3 className="mt-1 text-lg font-black">Try {offer.label} free for 7 days</h3>
      <p className="mt-1 text-sm text-muted-foreground">{offer.preview}</p>
      <p className="mt-2 text-sm font-semibold">
        No card upfront. Trial starts when you tap Start, not at signup. After 7 days it ends unless you choose {offer.price}. Your data stays.
      </p>
      <div className="mt-auto pt-4">
        <Button
          className="min-h-11 w-full"
          disabled={starting}
          onClick={async () => {
            setMsg(null);
            try {
              await startTrial(family);
              setMsg('Trial started.');
              onStarted?.();
            } catch (e) {
              setMsg(plainTrialError(e));
            }
          }}
        >
          {starting ? 'Starting…' : 'Start 7-day trial'}
        </Button>
        {msg && (
          <p role="status" className="mt-2 text-sm text-muted-foreground">
            {msg}
          </p>
        )}
      </div>
    </Card>
  );
}

export interface PlanTrialsSectionProps {
  driverStatus: string | null;
  recruiterStatus: string | null;
  agencyExists: boolean;
  agencyEntitlementStatus: string | null;
  agencyEntitlementLoading: boolean;
}

/**
 * Conditional "Plan trials" section for /start. Shows only the trials whose
 * workspace prerequisite is met and whose plan is not already paid for.
 * Renders a same-shape skeleton while billing state settles so the section
 * does not jump.
 */
export function PlanTrialsSection(props: PlanTrialsSectionProps) {
  const { user } = useAuth();
  const sub = useSubscription();
  const { trials, isLoading: trialsLoading } = usePlanTrials();
  const { grant } = useDriverProGrant();
  const recruiterBilling = useQuery({
    queryKey: ['plan-trials-recruiter-billing', user?.id],
    enabled: !!user && props.recruiterStatus === 'active',
    staleTime: 30000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('recruiter_billing_profiles')
        .select('plan, status, current_period_end, stripe_subscription_id')
        .eq('user_id', user!.id)
        .maybeSingle();
      if (error) return null;
      return data;
    },
  });

  const loading =
    sub.isLoading ||
    trialsLoading ||
    props.agencyEntitlementLoading ||
    (props.recruiterStatus === 'active' && recruiterBilling.isLoading);

  if (loading) {
    return (
      <section aria-label="Plan trials" data-testid="plan-trials-loading" className="mt-10">
        <h2 className="text-lg font-black text-white">Plan trials</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-3" aria-hidden="true">
          {[0, 1, 2].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
          ))}
        </div>
        <p className="sr-only" role="status">Checking your plan trials…</p>
      </section>
    );
  }

  const driver = driverProState(sub.planKey, sub.status, sub.currentPeriodEnd);
  const rb = recruiterBilling.data as
    | { plan?: string; status?: string; current_period_end?: string | null; stripe_subscription_id?: string | null }
    | null
    | undefined;
  const recruiterPaidActive = !!(
    rb &&
    ['starter', 'growth', 'fleet'].includes(rb.plan ?? '') &&
    (rb.status === 'active' ||
      rb.status === 'past_due' ||
      (rb.status === 'trialing' && rb.stripe_subscription_id))
  );
  const agencyTrialActive = trials.some((t) => t.family === 'agency' && t.status === 'active');
  const families = eligibleTrialFamilies({
    driverStatus: props.driverStatus,
    driverPaidPro: driver.paidPro,
    driverTrialActive: driver.trialActive,
    recruiterStatus: props.recruiterStatus,
    recruiterPaidActive,
    agencyExists: props.agencyExists,
    agencyEntitlementStatus: props.agencyEntitlementStatus,
    agencyTrialActive,
  });

  const visibleFamilies = families.filter(
    (family) => family !== 'driver' || !grantBlocksDriverTrial(grant),
  );
  const showGrantCard = grantDisplayState(grant, sub) !== null;
  if (visibleFamilies.length === 0 && !showGrantCard) return null;
  return (
    <section aria-label="Plan trials" data-testid="plan-trials" className="mt-10">
      <h2 className="text-lg font-black text-white">
        {visibleFamilies.length > 0 ? 'Plan trials' : 'Your free Driver Pro month'}
      </h2>
      {visibleFamilies.length > 0 && (
        <p className="mt-1 text-sm text-muted-foreground">
          Try a paid plan free for 7 days. No card upfront, and your data stays if the trial ends.
        </p>
      )}
      <div className="mt-3 grid gap-4 md:grid-cols-3">
        {showGrantCard && <DriverProGrantCard />}
        {visibleFamilies.map((family) => (
          <TrialOfferCard key={family} family={family} />
        ))}
      </div>
    </section>
  );
}
