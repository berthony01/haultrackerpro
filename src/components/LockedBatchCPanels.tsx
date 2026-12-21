import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { AssistantWorkQueue, easeButtonClass } from '@/components/LockedBatchB2Panels';
import {
  normalizeWorkQueueCounts, WORK_QUEUE_COUNT_BASIS, agencyActionAllowed,
} from '@/lib/lockedBatchC';
import { useToast } from '@/hooks/use-toast';

/** Work queue fed by live server counts (assistant_work_queue_counts RPC). */
export function LiveAssistantWorkQueue() {
  const { data, isError, isLoading, refetch } = useQuery({
    queryKey: ['assistant-work-queue-counts'],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('assistant_work_queue_counts');
      if (error) throw error;
      return normalizeWorkQueueCounts(data);
    },
    staleTime: 30_000,
  });
  if (isLoading) {
    return (
      <section aria-label="Work queue" className="premium-card animate-pulse space-y-3 p-5" role="status">
        <div className="h-6 w-64 max-w-full rounded bg-muted" />
        <p className="text-sm text-muted-foreground">Counting what needs doing…</p>
      </section>
    );
  }
  if (isError || !data) {
    return (
      <section aria-label="Work queue" className="premium-card space-y-3 p-5" role="alert">
        <h2 className="text-xl font-black">Work queue: what needs doing</h2>
        <p className="text-sm text-muted-foreground">
          Live counts could not load, so nothing is guessed here. This does not mean the queue is empty.
        </p>
        <button type="button" className={`${easeButtonClass} border`} onClick={() => void refetch()}>
          Try again
        </button>
      </section>
    );
  }
  return (
    <div className="space-y-2">
      <AssistantWorkQueue input={data} />
      <p className="text-xs text-muted-foreground">{WORK_QUEUE_COUNT_BASIS}</p>
    </div>
  );
}

/** Agency archive / transfer / leave, wired to agency_lifecycle_action. */
export function AgencyLifecycleActions({
  agencyId, agencyName='this agency', ownerUserId, isOwner, isMember, members,
}: {
  agencyId: string; agencyName?: string; ownerUserId?: string; isOwner: boolean; isMember: boolean;
  members: { member_user_id: string; invite_email?: string | null; status?: string }[];
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [newOwner, setNewOwner] = useState('');
  const [confirming, setConfirming] = useState<'archive' | 'transfer' | 'leave' | null>(null);
  const [typedName,setTypedName]=useState('');
  async function run(action: 'archive' | 'transfer' | 'leave') {
    setBusy(action);
    const { error } = await (supabase as any).rpc('agency_lifecycle_action', {
      _agency_id: agencyId, _action: action,
      _new_owner_user_id: action === 'transfer' ? newOwner || null : null,
    });
    setBusy(null);
    if (error) {
      toast({ title: 'That did not work', description: error.message, variant: 'destructive' });
      return;
    }
    setConfirming(null);
    toast({ title: 'Done', description: `Agency ${action} completed. Records are kept.` });
    await qc.invalidateQueries({ queryKey: ['my-agency'] });
  }
  const candidates = members.filter((m) => m.status === 'active' && m.member_user_id !== ownerUserId);
  const recipient = candidates.find(m=>m.member_user_id===newOwner);
  const typedOk = confirming==='leave' || typedName.trim().toLowerCase()===agencyName.trim().toLowerCase();
  return (
    <section aria-label="Agency actions" className="premium-card border-destructive/40 p-5 space-y-3">
      <h2 className="text-lg font-black text-destructive">Danger zone: agency actions</h2>
      <p className="text-sm text-muted-foreground">
        Owners can archive or transfer. Members can leave. Records are kept, never deleted here.
      </p>
      <div className="flex flex-wrap gap-2">
        {agencyActionAllowed('archive', isOwner, isMember) && (
          <button type="button" disabled={!!busy} onClick={() => setConfirming('archive')}
            className={`${easeButtonClass} border border-destructive/60 bg-destructive/10 text-foreground`}>Archive agency</button>
        )}
        {agencyActionAllowed('leave', isOwner, isMember) && (
          <button type="button" disabled={!!busy} onClick={() => setConfirming('leave')}
            className={`${easeButtonClass} border`}>Leave agency</button>
        )}
      </div>
      {agencyActionAllowed('transfer', isOwner, isMember) && candidates.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="text-sm font-bold" htmlFor="agency-new-owner">Transfer to</label>
          <select id="agency-new-owner" value={newOwner} onChange={(e) => setNewOwner(e.target.value)}
            className="min-h-[48px] rounded-xl border border-border bg-background px-3 text-base text-foreground">
            <option value="">Choose active member</option>
            {candidates.map((m) => (
              <option key={m.member_user_id} value={m.member_user_id}>
                {m.invite_email || m.member_user_id}
              </option>
            ))}
          </select>
          <button type="button" disabled={!!busy || !newOwner} onClick={() => setConfirming('transfer')}
            className={`${easeButtonClass} border border-destructive/60 bg-destructive/10 text-foreground`}>Transfer ownership</button>
        </div>
      )}
      {confirming && (
        <div role="group" aria-label="Confirm agency action" className="space-y-2 rounded-xl border border-primary/30 p-3">
          <p className="text-sm font-bold">
            {confirming === 'archive' && `Archive ${agencyName}? New work stops and records are kept. Billing is NOT cancelled, you stay owner, personal deletion stays blocked, and there is no unarchive button here. Contact support to reopen.`}
            {confirming === 'leave' && 'Leave this agency? You lose access to its clients and work queue. Records are kept.'}
            {confirming === 'transfer' && `Transfer ${agencyName} to ${recipient?.invite_email || recipient?.member_user_id || 'the selected member'}? They immediately become owner and control billing and the team. Stripe billing ownership does not move automatically; update billing with the new owner.`}
          </p>
          {confirming!=='leave' && <label className="block text-sm font-bold">Type the agency name to confirm<input aria-label="Type agency name to confirm" value={typedName} onChange={e=>setTypedName(e.target.value)} placeholder="Agency name" className="mt-1 min-h-12 w-full rounded-xl border border-border bg-background px-3 text-base text-foreground" /></label>}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={!!busy || !typedOk} onClick={() => void run(confirming)}
              className={`${easeButtonClass} border border-destructive/60 bg-destructive text-destructive-foreground`}>
              {busy ? 'Working...' : 'Yes, confirm'}
            </button>
            <button type="button" disabled={!!busy} onClick={() => {setConfirming(null);setTypedName('');}}
              className={`${easeButtonClass} border`}>Go back</button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Admin scope note: per-action enforcement lives in admin-api + admin_can. */
export function AdminScopeNote() {
  return (
    <section aria-label="Admin scopes" className="premium-card p-5 space-y-2">
      <h2 className="text-lg font-black">Admin scopes, enforced per action</h2>
      <p className="text-sm text-muted-foreground">
        Support views. Moderator moderates and can reveal a masked email only with a
        written reason, and every reveal is audited. Super manages admins and plan
        overrides. Emails stay masked by default. No impersonation.
        Finance identifiers (Stripe customer and subscription IDs) are masked
        below super scope. There is no separate finance scope yet; masking
        plus super-only reveal is the control, stated plainly instead of
        pretending a finance role exists.
      </p>
    </section>
  );
}

import {
  AGENCY_OUTSIDE_PAYMENT_COPY, AGENCY_REVIEW_RULE, agencyAgreementTemplate,
  agencyCapacity, agencyOnboardingChecklist,
} from '@/lib/lockedBatchC';

/** Public agency bookkeeping profile extras: capacity, real reviews, agreement. */
export function AgencyBookkeepingPanel({ agencyId, agencyName }: { agencyId: string; agencyName: string }) {
  const { data: capacity } = useQuery({
    queryKey: ['agency-capacity', agencyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('agency_capacity', { _agency_id: agencyId });
      if (error) throw error;
      return agencyCapacity(Number(data?.active_clients ?? 0), Number(data?.client_limit ?? 0));
    },
  });
  const { data: reviews } = useQuery({
    queryKey: ['agency-reviews', agencyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('list_agency_reviews_public', { _agency_id: agencyId });
      if (error) throw error;
      return (data ?? []) as { rating: number; body: string; created_at: string }[];
    },
  });
  return (
    <section aria-label="Agency bookkeeping" className="premium-card p-5 space-y-3">
      <h2 className="text-lg font-black">Bookkeeping with {agencyName}</h2>
      {capacity && <p className="text-sm font-bold">{capacity.label}</p>}
      <p className="text-sm text-muted-foreground">{AGENCY_OUTSIDE_PAYMENT_COPY}</p>
      <p className="text-sm text-muted-foreground">
        Sending a request grants no account access. You approve a specific assistant
        and exact permissions, and you can revoke access at any time.
      </p>
      <div>
        <h3 className="font-bold">Client reviews</h3>
        <p className="text-xs text-muted-foreground">{AGENCY_REVIEW_RULE}</p>
        {!reviews?.length
          ? <p className="text-sm text-muted-foreground">No client reviews yet.</p>
          : reviews.map((r, i) => (
            <p key={i} className="text-sm">{r.rating}/5, verified client: {r.body}</p>
          ))}
      </div>
      <details className="text-sm">
        <summary className="min-h-[48px] flex items-center font-bold cursor-pointer">
          Service agreement template
        </summary>
        <pre className="whitespace-pre-wrap text-xs text-muted-foreground">
          {agencyAgreementTemplate(agencyName)}
        </pre>
      </details>
    </section>
  );
}

/** Agency onboarding checklist from real records, plus churn paths. */
export function AgencyOnboardingPanel({ agencyId }: { agencyId: string }) {
  const { data } = useQuery({
    queryKey: ['agency-onboarding', agencyId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('agency_onboarding_state', { _agency_id: agencyId });
      if (error) throw error;
      return agencyOnboardingChecklist({
        hasSlug: !!data?.has_slug, hasPackage: !!data?.has_package,
        hasMember: !!data?.has_member, hasRequest: !!data?.has_request,
        hasApprovedDriver: !!data?.has_approved_driver, hasReview: !!data?.has_review,
      });
    },
  });
  if (!data) return null;
  return (
    <section aria-label="Agency onboarding checklist" className="premium-card p-5 space-y-2">
      <h2 className="text-lg font-black">Get your bookkeeping business ready</h2>
      {data.map((s) => (
        <p key={s.key} className="text-sm">{s.done ? 'Done: ' : 'Next: '}{s.label}</p>
      ))}
      <p className="text-xs text-muted-foreground">
        Drivers can revoke access or end service at any time. Members can leave,
        owners can archive or transfer below. Records stay with the driver.
      </p>
    </section>
  );
}

import { REFERRAL_STAGES, REFERRAL_PRIVACY_COPY, weeklyMoneySummary, type WeeklyMoneyInput } from '@/lib/lockedBatchC';

export function ReferralStagesNote() {
  return (
    <section aria-label="Referral stages and privacy" className="premium-card p-5 space-y-2">
      <h2 className="text-base font-black">How referrals work</h2>
      <ol className="flex flex-wrap gap-2 text-xs font-bold">
        {REFERRAL_STAGES.map((s, i) => <li key={s.key}>{i + 1}. {s.label}</li>)}
      </ol>
      <p className="text-xs text-muted-foreground">{REFERRAL_PRIVACY_COPY}</p>
    </section>
  );
}

export function WeeklyMoneySummary({ input }: { input: WeeklyMoneyInput }) {
  const s = weeklyMoneySummary(input);
  return (
    <section aria-label="Weekly money summary" className="premium-card p-5 space-y-1">
      <h2 className="text-base font-black">Weekly money summary</h2>
      <p className="text-sm">{s.line}</p>
      <p className="text-xs text-muted-foreground">
        Net per mile ${s.netPerMile.toFixed(2)} on {s.miles} miles. Same records as your reports, no second set of books.
      </p>
    </section>
  );
}

import { PLATFORM_REFERRAL_COPY, PLATFORM_REFERRAL_GATE } from '@/lib/lockedBatchC';

export function PlatformReferralPanel() {
  const [email, setEmail] = useState('');
  const [family, setFamily] = useState('driver');
  const [done, setDone] = useState(false);
  async function invite() {
    const { error } = await (supabase as any).rpc('create_platform_referral', {
      _email: email, _plan_family: family,
    });
    if (!error) { setDone(true); setEmail(''); }
  }
  return (
    <section aria-label="Invite and earn credit" className="premium-card p-5 space-y-3">
      <h2 className="text-base font-black">Invite and earn credit</h2>
      <p className="text-sm text-muted-foreground">{PLATFORM_REFERRAL_COPY}</p>
      <div className="flex flex-wrap gap-2">
        <input aria-label="Referred email" value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="Their email" className="min-h-[48px] flex-1 rounded-xl border border-border bg-background px-3 text-base text-foreground" />
        <select aria-label="Plan family" value={family} onChange={(e) => setFamily(e.target.value)}
          className="min-h-[48px] rounded-xl border border-border bg-background px-3 text-base text-foreground">
          <option value="driver">Driver</option>
          <option value="recruiter">Recruiter</option>
          <option value="agency">Agency</option>
        </select>
        <button type="button" disabled={!email.includes('@')} onClick={() => void invite()}
          className={`${easeButtonClass} border`}>Save invite</button>
      </div>
      {done && <p className="text-sm font-bold">Invite saved. Credit only after they pay.</p>}
      <p className="text-xs text-muted-foreground">{PLATFORM_REFERRAL_GATE}</p>
    </section>
  );
}
