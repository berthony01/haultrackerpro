import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowLeft,
  UserPlus,
  Inbox,
  Info,
  ChevronDown,
  ChevronUp,
  Clock,
  Crown,
} from 'lucide-react';
import {
  useDriverReferrals,
  useReferralEvents,
  type DriverReferral,
} from '@/hooks/opportunities/useDriverReferrals';
import {
  EXTERNAL_PAYMENT_DISCLAIMER,
  referralStatusLabel,
} from '@/lib/opportunities/referralStatus';
import { useRecruiterReferralSettings } from '@/hooks/opportunities/useRecruiterReferralSettings';
import { ReferralTermsDisplay } from './ReferralTermsDisplay';
import { ReferralStagesNote } from '@/components/LockedBatchCPanels';
import { CreatorReferralKit } from './CreatorReferralKit';

interface Props {
  onBack: () => void;
  isPro?: boolean;
  onUpgrade?: () => void;
}

export function DriverReferralsPanel({ onBack, isPro = true, onUpgrade }: Props) {
  const { referrals, isLoading, isError, refetch } = useDriverReferrals();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="space-y-6 animate-fade-in">
      <Card className="p-6 border-border/60 bg-gradient-to-br from-card via-card to-primary/5">
        <div className="flex items-start gap-4">
          <Button variant="ghost" size="icon" onClick={onBack} className="shrink-0" aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="rounded-2xl bg-primary p-3 shadow-primary shrink-0">
            <UserPlus className="h-6 w-6 text-primary-foreground" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mb-1">
              My Referrals
            </h1>
            <p className="text-sm text-muted-foreground">
              Track drivers you've referred to recruiter opportunities.
            </p>
          </div>
        </div>
      </Card>

      <div className="flex items-start gap-2 rounded-lg bg-primary/10 border border-primary/30 p-3 text-xs text-foreground">
        <Info className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
        <span>{EXTERNAL_PAYMENT_DISCLAIMER}</span>
      </div>
      <ReferralStagesNote />
      <CreatorReferralKit isPro={isPro} />

      {!isPro && (
        <Card className="p-4 border-primary/40 bg-primary/5">
          <div className="flex items-start gap-3">
            <Crown className="h-5 w-5 text-primary mt-0.5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-foreground mb-1">Pro feature</p>
              <p className="text-xs text-muted-foreground">
                New driver referrals are a Pro feature. Existing referrals remain visible here.
                Referral bonuses, if offered, are paid externally by recruiters. HaulTrackerPro
                tracks referral progress only.
              </p>
              {onUpgrade && (
                <Button size="sm" className="mt-3" onClick={onUpgrade}>
                  <Crown className="h-4 w-4" /> Upgrade to Pro
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      ) : isError ? (
        <EmptyState
          title="Unable to load referrals"
          body="Something went wrong while loading your referrals."
          action={<Button variant="outline" onClick={() => refetch()}>Retry</Button>}
        />
      ) : referrals.length === 0 ? (
        <EmptyState
          title="You have not referred any drivers yet"
          body="Open an approved opportunity and tap 'Refer a Driver' to get started."
        />
      ) : (
        <div className="space-y-3">
          {referrals.map((r) => (
            <ReferralRow
              key={r.id}
              referral={r}
              expanded={expandedId === r.id}
              onToggle={() => setExpandedId(expandedId === r.id ? null : r.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ReferralRow({
  referral,
  expanded,
  onToggle,
}: {
  referral: DriverReferral;
  expanded: boolean;
  onToggle: () => void;
}) {
  const contactSummary =
    referral.referred_driver_name ||
    referral.referred_driver_email ||
    referral.referred_driver_phone ||
    'Driver';
  const subContacts = [
    referral.referred_driver_name ? referral.referred_driver_email : null,
    referral.referred_driver_phone,
  ]
    .filter(Boolean)
    .join(' • ');

  return (
    <Card className="p-5 border-border/60">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <h3 className="text-base font-bold text-foreground truncate">{contactSummary}</h3>
            <Badge variant="outline" className="border-primary/40 text-primary">
              {referralStatusLabel(referral.status)}
            </Badge>
          </div>
          {subContacts && (
            <p className="text-xs text-muted-foreground mb-2 truncate">{subContacts}</p>
          )}
          <p className="text-sm text-foreground">
            {referral.opportunities?.title ?? 'Opportunity'}
            {referral.opportunities?.company_name && (
              <span className="text-muted-foreground"> · {referral.opportunities.company_name}</span>
            )}
          </p>
          <p className="text-[11px] text-muted-foreground mt-1.5 flex items-center gap-1">
            <Clock className="h-3 w-3" />
            Updated {new Date(referral.last_status_at).toLocaleDateString()}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={onToggle}>
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          Timeline
        </Button>
      </div>

      {expanded && (
        <div className="mt-4 space-y-4">
          <LockedBonusTerms referralId={referral.id} status={referral.status} />
          <ReferralTermsForRecruiter recruiterId={referral.recruiter_id} />
          <ReferralTimeline referralId={referral.id} />
        </div>
      )}
    </Card>
  );
}

function ReferralTermsForRecruiter({ recruiterId }: { recruiterId: string }) {
  const { settings, isLoading } = useRecruiterReferralSettings(recruiterId);
  return (
    <ReferralTermsDisplay
      settings={settings}
      isLoading={isLoading}
      showDisclaimer={false}
    />
  );
}

function ReferralTimeline({ referralId }: { referralId: string }) {
  const { data, isLoading } = useReferralEvents(referralId);

  if (isLoading) return <Skeleton className="h-20 w-full mt-4" />;
  if (!data || data.length === 0) {
    return (
      <p className="text-xs text-muted-foreground mt-4">No status updates yet.</p>
    );
  }

  return (
    <ol className="mt-4 space-y-2 border-l border-border/60 pl-4">
      {data.map((ev) => (
        <li key={ev.id} className="relative">
          <span className="absolute -left-[1.05rem] top-1.5 h-2 w-2 rounded-full bg-primary" />
          <p className="text-sm font-semibold text-foreground">
            {referralStatusLabel(ev.new_status)}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {new Date(ev.created_at).toLocaleString()}
            {ev.actor_role ? ` · ${ev.actor_role}` : ''}
          </p>
          {ev.note && <p className="text-xs text-muted-foreground mt-0.5">{ev.note}</p>}
          {ev.note && <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5" role="note">Note from the recruiter or system, not a payment promise. Bonus terms above are the locked record; HaulTrackerPro does not pay referral bonuses.</p>}
        </li>
      ))}
    </ol>
  );
}

function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="p-10 border-dashed border-border/60 text-center">
      <div className="mx-auto mb-3 inline-flex rounded-2xl bg-muted/40 p-3">
        <Inbox className="h-6 w-6 text-muted-foreground" />
      </div>
      <h3 className="text-base font-bold text-foreground mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground mb-4 max-w-md mx-auto">{body}</p>
      {action}
    </Card>
  );
}


function LockedBonusTerms({ referralId, status }: { referralId: string; status: string }) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['my-referral-bonus-terms', referralId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('my_referral_bonus_terms', { _referral_id: referralId });
      if (error) throw error;
      return data as any;
    },
  });
  async function confirm(received: boolean) {
    await (supabase as any).rpc('confirm_referral_receipt', { _referral_id: referralId, _received: received });
    await qc.invalidateQueries({ queryKey: ['my-referral-bonus-terms', referralId] });
  }
  if (!data) return null;
  return (
    <div className="rounded-lg border p-3 space-y-2 text-sm">
      <p className="font-bold">Locked bonus terms for this referral</p>
      <p className="text-muted-foreground">
        {data.bonus_amount_snapshot != null ? `$${data.bonus_amount_snapshot}` : 'Amount not stated'}
        {data.waiting_period_days_snapshot != null ? `, waiting period ${data.waiting_period_days_snapshot} days` : ''}
        {data.bonus_due_at ? `, bonus due ${new Date(data.bonus_due_at).toLocaleDateString()}` : ''}
      </p>
      {data.bonus_terms_snapshot && <p className="text-xs text-muted-foreground">{data.bonus_terms_snapshot}</p>}
      {status === 'marked_paid_externally' && data.referrer_receipt_status === 'pending' && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" className="min-h-[48px]" onClick={() => void confirm(true)}>I received the bonus</Button>
          <Button size="sm" variant="outline" className="min-h-[48px]" onClick={() => void confirm(false)}>Not paid yet</Button>
        </div>
      )}
      {data.referrer_receipt_status === 'confirmed' && <p className="text-xs font-bold">You confirmed receipt.</p>}
      {data.referrer_receipt_status === 'not_paid' && <p className="text-xs font-bold">Flagged not paid. Admin was notified.</p>}
    </div>
  );
}
