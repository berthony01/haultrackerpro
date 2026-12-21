import { useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  ArrowRight,
  ArrowLeft,
  Building2,
  Briefcase,
  Users,
  Mail,
  BarChart3,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Ban,
  ShieldCheck,
  PlusCircle,
  HelpCircle,
  
  Truck,
  Eye,
  Edit,
  Sparkles,
  Info,
  Receipt,
  MessageSquare,
  FileText,
} from 'lucide-react';
import { useRecruiterProfile, type RecruiterProfile } from '@/hooks/opportunities/useRecruiterProfile';
import { useRecruiterBilling, RECRUITER_PLAN_LABELS } from '@/hooks/opportunities/useRecruiterBilling';
import { ASSISTANT_AGENCY_PLANS } from '@/lib/agencyPlans';
import type { PaidAgencyPlanKey } from '@/lib/billing/effectiveBusinessEntitlement';

import { useRecruiterOpportunities } from '@/hooks/opportunities/useRecruiterOpportunities';
import { useOpportunityApplications } from '@/hooks/opportunities/useOpportunityApplications';
import { useUserRole } from '@/hooks/useUserRole';
import { RecruiterBillingPanel } from '../RecruiterBillingPanel';
import { TrialOfferCard } from '@/components/billing/TrialOfferCard';
import {
  describeRecruiterEligibility,
  getRecruiterTrustView,
  type RecruiterTrustView,
} from '@/lib/opportunities/recruiterEligibility';
import { resolveRecruiterReadiness } from '@/lib/opportunities/resolveRecruiterReadiness';
import { RecruiterReadinessDialog } from '../RecruiterReadinessDialog';
import { CarrierSettlementsPanel } from '@/components/settlements/CarrierSettlementsPanel';
// Phase RC-1J-D — owner Team panel, mounted on demand only.
import { RecruiterTeamPanel } from '@/components/recruiter/RecruiterTeamPanel';
// Phase CF-1B — owner Conversation Inbox, mounted on demand only.
import { useNavigate } from 'react-router-dom';
import RecruiterJobSearchCards from '@/components/jobSearch/RecruiterJobSearchCards';
import { OnboardingChecklistCard } from '@/components/OnboardingChecklistCard';
import { WorkspaceTabBar, useWorkspaceTab } from '@/components/layout/WorkspaceTabs';


// Phase 1F-A.2.2: presentation state derived from the canonical eligibility
// helper — this file MUST NOT reimplement completeness. `active_billing`
// vs `active_no_billing` only alters PREMIUM presentation; posting access
// is decided entirely by canonical eligibility.
type RecruiterState =
  | 'none'
  | 'incomplete'
  | 'suspended'
  | 'active_no_billing'
  | 'active_billing';

function resolveState(
  profile: RecruiterProfile | null,
  hasPremiumAccess: boolean,
  intentRecruiter: boolean,
): { state: RecruiterState; canPost: boolean } {
  const e = describeRecruiterEligibility(profile, { intentRecruiter });
  if (e.state === 'missing_profile') return { state: 'none', canPost: false };
  if (e.state === 'suspended') return { state: 'suspended', canPost: false };
  if (e.state === 'incomplete_profile') return { state: 'incomplete', canPost: false };
  return { state: hasPremiumAccess ? 'active_billing' : 'active_no_billing', canPost: e.canPost };
}


interface Props {
  onBack?: () => void;
  onOpenOnboarding: () => void;
  onManage: () => void;
  onApplications: () => void;
}

export function RecruiterAccessPage({ onBack, onOpenOnboarding, onManage, onApplications }: Props) {
  const navigate = useNavigate();
  const { profile, isLoading: profileLoading } = useRecruiterProfile();
  const billing = useRecruiterBilling();
  const { isBillingActive, plan, status, isLoading: billingLoading } = billing;
  // Phase 1R-C: premium presentation follows the EFFECTIVE entitlement,
  // which may be an explicit recruiter subscription or agency-included
  // access. Read defensively so narrow legacy mocks keep working.
  const hasPremiumAccess =
    billing.hasEffectivePremiumRecruiterAccess ?? isBillingActive;
  const entitlementSource =
    billing.entitlementSource ??
    (isBillingActive ? 'recruiter_subscription' : 'free_standard');
  const isAgencyIncluded = entitlementSource === 'agency_included';
  const effectiveRecruiterPlan = billing.effectiveRecruiterPlan ?? plan;
  const effectiveAgencyPlan = billing.effectiveAgencyPlan ?? null;
  const canUsePriorityPlacement = billing.canUsePriorityPlacement ?? false;

  const { opportunities, isLoading: oppsLoading } = useRecruiterOpportunities();
  const { recruiterApplications, isLoadingRecruiter } = useOpportunityApplications({ recruiterId: profile?.id ?? undefined });
  const { intentRecruiter } = useUserRole();

  const billingRef = useRef<HTMLDivElement | null>(null);
  const howRef = useRef<HTMLDivElement | null>(null);
  const onboardingRef = useRef<HTMLDivElement | null>(null);
  const settlementsRef = useRef<HTMLDivElement | null>(null);
  const teamRef = useRef<HTMLDivElement | null>(null);
  const analyticsRef = useRef<HTMLDivElement | null>(null);
  const topRef = useRef<HTMLDivElement | null>(null);

  const { state, canPost } = resolveState(profile, hasPremiumAccess, !!intentRecruiter);
  const apps = recruiterApplications;

  const snapshot = useMemo(() => {
    const newReq = apps.filter((a) => a.status === 'new').length;
    const contacted = apps.filter((a) =>
      ['contact_requested', 'contacted', 'call_scheduled', 'waiting_documents', 'interviewing', 'offer_sent', 'hired'].includes(a.status),
    ).length;
    const interviews = apps.filter((a) => ['interviewing', 'call_scheduled'].includes(a.status)).length;
    const hired = apps.filter((a) => a.status === 'hired').length;
    const responded = apps.filter((a) => a.status !== 'new').length;
    const responseRate = apps.length > 0 ? Math.round((responded / apps.length) * 100) : 0;
    const activeOpps = opportunities.filter((o) => o.status === 'active').length;
    return {
      activeOpps,
      newReq,
      contacted,
      interviews,
      hired,
      responseRate,
      totalApps: apps.length,
    };
  }, [apps, opportunities]);

  const pipeline = useMemo(() => {
    const count = (s: string | string[]) =>
      apps.filter((a) => (Array.isArray(s) ? s.includes(a.status) : a.status === s)).length;
    return {
      new: count('new'),
      contact: count(['contact_requested', 'contacted']),
      interview: count('interviewing'),
      offer: count('offer_sent'),
      hired: count('hired'),
    };
  }, [apps]);

  const recentPosts = useMemo(() => opportunities.slice(0, 5), [opportunities]);

  // Phase 1F-A.2.2: `canPost` is the canonical eligibility signal derived
  // from describeRecruiterEligibility(). Billing NEVER gates standard posting.
  // Phase 1P-A1: the top-level Post button opens the readiness dialog
  // instead of relying on `postDisabled`; sub-components still consume
  // `canPost` to gate their inline actions.


  // Phase 1P-A1: readiness dialog gates every "Post an Opportunity" click
  // instead of silently disabling the button. The dialog surfaces the exact
  // missing tokens and routes recruiters into onboarding.
  const [readinessOpen, setReadinessOpen] = useState(false);
  // Phase 1T-E1: carrier settlements mount on demand only.
  const [settlementsOpen, setSettlementsOpen] = useState(false);
  // Phase RC-1J-D: owner Team panel mounts on demand only, same low-risk
  // pattern as settlements. Never gated by client plan/capability logic —
  // the server seat-status RPC is authoritative.
  const [teamOpen, setTeamOpen] = useState(false);
  const [analyticsOpen, setAnalyticsOpen] = useState(false);
  const [billingFocusNonce, setBillingFocusNonce] = useState(0);
  const [driverCardsOpen, setDriverCardsOpen] = useState(false);
  // Phase CF-1B: owner Conversation Inbox mounts on demand only — same
  // low-risk pattern as settlements/team. Server RPC authority remains final.
  const readiness = resolveRecruiterReadiness(profile);
  const recruiterTabs=[{value:'home',label:'Home'},{value:'jobs',label:'Jobs'},{value:'drivers',label:'Drivers',badge:snapshot.newReq},{value:'money',label:'Money'},{value:'team',label:'Team'},{value:'more',label:'More'}];
  const {active:tab,setActive:setTab}=useWorkspaceTab(recruiterTabs,'home');
  const isActiveState=state==='active_billing'||state==='active_no_billing';
  const show=(...v:string[])=>!isActiveState||v.includes(tab);

  const handlePost = () => {
    if (state === 'suspended') {
      setReadinessOpen(true);
      return;
    }
    if (!readiness.ready) {
      setReadinessOpen(true);
      return;
    }
    onManage();
  };


  const scrollTo = (ref: React.RefObject<HTMLDivElement>) =>
    ref.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  // Opening the settlements tool must bring the mounted panel into view and
  // move keyboard focus to it; closing it must not steal focus.
  useEffect(() => {
    if (!settlementsOpen) return;
    const node = settlementsRef.current;
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    node.focus({ preventScroll: true });
  }, [settlementsOpen]);

  useEffect(() => {
    if (!teamOpen) return;
    const node = teamRef.current;
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    node.focus({ preventScroll: true });
  }, [teamOpen]);

  useEffect(() => {
    if (!analyticsOpen) return;
    const node = analyticsRef.current;
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    node.focus({ preventScroll: true });
  }, [analyticsOpen]);

  useEffect(() => {
    if (!billingFocusNonce) return;
    const node = billingRef.current;
    if (!node) return;
    node.scrollIntoView({ behavior: 'smooth', block: 'start' });
    node.focus({ preventScroll: true });
  }, [billingFocusNonce]);

  const openBilling = () => { setTab('money'); setBillingFocusNonce((n) => n + 1); };




  if (profileLoading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-72 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div ref={topRef} tabIndex={-1} className="space-y-4 lg:space-y-6 animate-fade-in pb-12 scroll-mt-24 outline-none">

      <RecruiterReadinessDialog
        open={readinessOpen}
        onOpenChange={setReadinessOpen}
        profile={profile}
        onReady={onManage}
        actionLabel="Post an Opportunity"
      />



      {/* Page header */}
      <div data-mobile-recruiter-block="1-header">
        <p className="text-sm font-semibold text-primary">Who is ready to hire, and what job needs attention?</p>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mb-1">
          {snapshot.newReq > 0 ? 'Who is waiting on you?' : 'Ready to post your next opportunity?'}
        </h1>
        <p className="text-sm font-medium text-muted-foreground" data-testid="recruiter-opportunity-line">
          Pipeline numbers, your next hiring action, jobs, drivers, money, and team. First active opportunity free. No trucks or DOT/MC needed as an Independent Recruiter.
        </p>
      </div>

      {isActiveState && <WorkspaceTabBar tabs={recruiterTabs} active={tab} onChange={setTab} label="Recruiter sections" className="hidden lg:block" />}
      {(state === 'none' || state === 'incomplete') && (
        <div ref={onboardingRef} data-testid="recruiter-step1-profile">
          <Card className="p-5 border-primary/40 bg-gradient-to-br from-primary/10 via-card to-card">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">Step 1 of 3</p>
            <h2 className="mt-1 text-xl font-black text-foreground">{state === 'none' ? 'Start your recruiter profile' : 'Finish your recruiter profile'}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{readiness.messages[0] ?? 'Complete your profile to unlock standard posting.'} Standard posting is free once your profile is complete. No card required.</p>
            <div className="mt-4" aria-label={`Profile progress ${Math.max(0, 5 - readiness.missing.length)} of 5`}>
              <div className="flex justify-between text-xs font-semibold text-muted-foreground"><span>Profile progress</span><span>{Math.max(0, 5 - readiness.missing.length)} of 5 done</span></div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-primary transition-all" style={{ width: `${Math.max(0, Math.min(100, ((5 - readiness.missing.length) / 5) * 100))}%` }} /></div>
            </div>
            <Button className="mt-4 min-h-11" onClick={onOpenOnboarding} data-testid="finish-recruiter-setup-cta">{state === 'none' ? 'Start profile' : 'Finish profile'} <ArrowRight className="h-4 w-4" /></Button>
          </Card>
        </div>
      )}

      {/* Fix Batch 2: task-first recruiter home. Drivers waiting on a
          response and the hiring pipeline come before tools, billing, and
          any marketing copy. No hero stands between a recruiter and work. */}
      {show('home') && <section aria-label="Hiring pipeline and response" data-testid="recruiter-pipeline-first" data-mobile-recruiter-block="2-waiting" className="space-y-4">
        <Card className="premium-card p-4 lg:p-5 border-primary/30">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-black text-foreground">
                {snapshot.newReq > 0
                  ? 'Drivers waiting for your response'
                  : 'No drivers waiting for a response'}
              </h2>
              <p className="text-sm text-muted-foreground">
                {snapshot.totalApps === 0
                  ? 'Post an opportunity and driver requests will land here first.'
                  : 'Your next hiring action is below. Open the pipeline to move drivers toward contact, interview, offer, and hired.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <RecruiterTrustStatus profile={profile} intentRecruiter={!!intentRecruiter} />
              {/* Fix Batch 5: one primary follows the real job. Drivers
                  waiting means Review is primary; nobody waiting means
                  Post is primary (readiness dialog explains any blocker). */}
              {snapshot.newReq > 0 ? (
                <>
                  <Button variant="outline" className="min-h-11" onClick={handlePost} data-testid="post-opportunity-button">
                    <PlusCircle className="h-4 w-4" /> Post an Opportunity
                  </Button>
                  <Button className="min-h-11" onClick={onApplications} disabled={state === 'suspended'} data-testid="recruiter-primary-action">
                    Review driver requests <ArrowRight className="h-4 w-4" />
                  </Button>
                </>
              ) : (
                <>
                  <Button variant="outline" className="min-h-11" onClick={onApplications} disabled={state === 'suspended'}>
                    Review driver requests <ArrowRight className="h-4 w-4" />
                  </Button>
                  <Button className="min-h-11" onClick={handlePost} data-testid="post-opportunity-button">
                    <PlusCircle className="h-4 w-4" /> Post an Opportunity
                  </Button>
                </>
              )}
            </div>
          </div>
          {/* Step 5 fix loop (audit D2/D4): phone shows exactly four stats,
              Response Rate among them, exactly once. The waiting count is
              not repeated here on a phone: the Applicants badge in the one
              bottom bar is its keeper. On desktop the stat stays, beside
              the Drivers tab badge. Active Opportunities stays desktop-only
              as before. */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <SnapshotStat className="hidden lg:block" label="New Driver Requests" value={snapshot.newReq} loading={isLoadingRecruiter} />
            <SnapshotStat label="Drivers Contacted" value={snapshot.contacted} loading={isLoadingRecruiter} />
            <SnapshotStat label="Interviews Scheduled" value={snapshot.interviews} loading={isLoadingRecruiter} />
            <SnapshotStat label="Drivers Hired" value={snapshot.hired} loading={isLoadingRecruiter} />
            <SnapshotStat label="Response Rate" value={`${snapshot.responseRate}%`} loading={isLoadingRecruiter} />
            <SnapshotStat className="hidden lg:block" label="Active Opportunities" value={snapshot.activeOpps} loading={oppsLoading} />
          </div>
          <p className="mt-2 text-[10px] text-muted-foreground">
            Driver interest and hiring outcomes are not guaranteed.
          </p>
        </Card>
      </section>}



      {/* Step 5 (Dec 21 2026): Home is pipeline plus next action, then
          the first real job rows. Plan and next-steps detail sits behind
          one tap on Home (same chapter phone and desktop); Jobs/More keep
          the approved equal-column Tools layout (Bert Dec 18 2026). */}
      {(state === 'active_billing' || state === 'active_no_billing') && (
        <div className="space-y-4 lg:space-y-6" data-testid="recruiter-hub-layout">
          {show('home','jobs') && <div data-mobile-recruiter-block="3-recent-posts"><RecentPosts
            loading={oppsLoading}
            posts={recentPosts}
            onManage={onManage}
            onPost={handlePost}
            canPost={canPost}
          /></div>}
          <div className="grid items-stretch gap-6 lg:grid-cols-[1.5fr_1fr]">
            {show('jobs','more') && <div className="min-w-0">
          <ToolsGrid
            canPost={canPost}
            newRequests={snapshot.newReq}
            onPost={handlePost}
            onManage={onManage}
            onApplications={onApplications}
            settlementsOpen={settlementsOpen}
            onToggleSettlements={() => {setSettlementsOpen(true);setTab('money');}}
            teamOpen={teamOpen}
            onToggleTeam={() => {setTeamOpen(true);setTab('team');}}
            onOpenConversations={() => navigate('/conversations?workspace=recruiter')}
            onOpenDispatch={() => navigate('/dispatch')}
            analyticsOpen={analyticsOpen}
            onToggleAnalytics={() => {setAnalyticsOpen(true);setTab('team');}}
            onOpenContracts={() => navigate('/dashboard?page=contracts')}
          />
            </div>}
            {show('home','money') && <div className="flex min-w-0 flex-col gap-6">
              <HomeDetailWrap collapsed={tab === 'home'} label="Plan and next steps">
              <div className="flex-1 [&>*]:h-full">
          <BillingSummary
            loading={billingLoading}
            plan={plan}
            status={status}
            hasPremiumAccess={hasPremiumAccess}
            isAgencyIncluded={isAgencyIncluded}
            effectiveRecruiterPlan={effectiveRecruiterPlan}
            effectiveAgencyPlan={effectiveAgencyPlan}
            canUsePriorityPlacement={canUsePriorityPlacement}
            isManualPlan={
              billing.isManualPlan ??
              (status === 'active' &&
                plan !== 'none' &&
                !billing.billing?.stripe_customer_id &&
                !billing.billing?.stripe_subscription_id)
            }
            onManagePlan={openBilling}
          />
              </div>
              <div className="mt-4 flex-1 [&>*]:h-full lg:mt-0">
          <NextSteps
            state={state}
            hasPosts={opportunities.length > 0}
            hasApps={snapshot.totalApps > 0}
            responseRate={snapshot.responseRate}
            onOpenOnboarding={onOpenOnboarding}
            onChoosePlan={openBilling}
            onPost={handlePost}
            onApplications={onApplications}
          />
              </div>
              </HomeDetailWrap>
            </div>}
          </div>
          {tab==='drivers' && <Card className="premium-card space-y-3 p-5"><h2 className="text-lg font-black">Drivers</h2><p className="text-sm text-muted-foreground">{snapshot.newReq} driver request{snapshot.newReq===1?'':'s'} waiting.</p><div className="flex flex-wrap gap-2"><Button className="min-h-12" onClick={onApplications}>Review driver requests</Button><Button variant="outline" className="min-h-12" onClick={() => navigate('/conversations?workspace=recruiter')}>Conversations</Button></div></Card>}
          {tab==='money' && !settlementsOpen && <Button variant="outline" className="min-h-12" onClick={()=>setSettlementsOpen(true)}>Open Driver Settlements</Button>}
          {tab==='team' && <div className="flex flex-wrap gap-2">{!teamOpen&&<Button className="min-h-12" onClick={()=>setTeamOpen(true)}>Open Team</Button>}{!analyticsOpen&&<Button variant="outline" className="min-h-12" onClick={()=>setAnalyticsOpen(true)}>Open Analytics</Button>}</div>}
          {show('money') && settlementsOpen && (
            <div
              ref={settlementsRef}
              tabIndex={-1}
              data-testid="recruiter-settlements-anchor"
              className="scroll-mt-24 outline-none"
            >
              <CarrierSettlementsPanel onManagePlan={openBilling} />
            </div>
          )}
          {show('drivers') && profile?.status === 'active' && profile.verification_status === 'approved' && canPost && <div className="space-y-4">
            <Button variant="outline" className="min-h-11" onClick={() => setDriverCardsOpen(v => !v)}><Users className="mr-2 h-4 w-4" />{driverCardsOpen ? 'Close available drivers' : 'Find available drivers'}</Button>
            {driverCardsOpen && <RecruiterJobSearchCards recruiterId={profile.id} />}
          </div>}
          {show('team') && analyticsOpen && (
            <div ref={analyticsRef} tabIndex={-1} data-testid="recruiter-analytics-anchor" className="scroll-mt-24 outline-none">
              <RecruiterAnalyticsPanel apps={apps} opportunities={opportunities} onApplications={onApplications} onManage={onManage} />
            </div>
          )}
          {show('team') && teamOpen && profile?.id && (
            <div ref={teamRef} tabIndex={-1} data-testid="recruiter-team-anchor" className="scroll-mt-24 outline-none">
              <RecruiterTeamPanel
                recruiterId={profile.id}
                companyName={profile.company_name ?? 'Your workspace'}
                canViewTeam
                canManageTeam
                isOwnerActor
              />
            </div>
          )}
        </div>
      )}

      {/* Step 5 fix loop (audit D3): recent job rows sit directly after
          the pipeline card and next action. Pipeline stages, company
          workspace, and the plan strip/upsell sit below them, behind
          taps where they already were, same phone and desktop. */}
      <div className="hidden flex-wrap gap-2 lg:flex">
        {onBack && <Button variant="ghost" size="sm" onClick={onBack} className="min-h-11">
          <ArrowLeft className="h-4 w-4" /> Back to Driver Dashboard
        </Button>}
        <Button variant="ghost" size="sm" onClick={() => isActiveState ? setTab('more') : scrollTo(howRef)} className="min-h-11">
          <HelpCircle className="h-4 w-4" /> How It Works
        </Button>
      </div>

      {show('home') && (
        <details data-testid="recruiter-home-details" className="rounded-2xl border border-border/60 bg-card">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 text-sm font-bold text-foreground">Pipeline stages and setup checklist</summary>
          <div className="space-y-4 px-4 pb-4">
        <PipelineSummary pipeline={pipeline} onApplications={onApplications} />
        <OnboardingChecklistCard
          title="Recruiter setup checklist"
          testId="recruiter-onboarding-checklist"
          items={[
            { key: 'profile', label: 'Complete your recruiter profile', done: state === 'active_billing' || state === 'active_no_billing', actionLabel: 'Finish profile', onAction: onOpenOnboarding },
            { key: 'post', label: 'Post your first opportunity', done: opportunities.length > 0, actionLabel: 'Post an opportunity', onAction: handlePost },
            { key: 'respond', label: 'Respond to your first driver request', done: snapshot.totalApps > 0 && snapshot.newReq < snapshot.totalApps, actionLabel: 'Review requests', onAction: onApplications },
            { key: 'dispatch', label: 'Connect a driver for dispatch, only if you assign loads', done: false, optional: true, actionLabel: 'Open dispatch', onAction: () => navigate('/dispatch') },
          ]}
        />
          </div>
        </details>
      )}

      {show('home') && <><details data-testid="recruiter-company-details" className="rounded-2xl border border-border/60 bg-card"><summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 text-sm font-bold text-foreground">Company workspace</summary><Card className="border-0 p-4 pt-0 shadow-none" data-testid="recruiter-company-context">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Current company workspace</p>
        <h2 className="mt-1 text-lg font-black text-foreground">{profile?.company_name || 'Your recruiter company'}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Jobs, applicants, contracts, conversations, team permissions, and billing in this view belong to this company only.
          One login can own one recruiter company today. The same login can be invited as staff or admin to other companies and switch between those staff workspaces; each company keeps its own data and permissions.
        </p>
      </Card></details>

      {/* State-specific status bar: mobile block 3 (plan truth). */}
      <div data-mobile-recruiter-block="4-plan">
      {state === 'active_billing' && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/60 bg-card p-4 lg:hidden" data-testid="recruiter-plan-strip">
          <div className="min-w-0">
            <p className="text-sm font-black text-foreground">{RECRUITER_PLAN_LABELS[effectiveRecruiterPlan]} plan</p>
            <p className="text-xs text-muted-foreground">Premium tools {hasPremiumAccess ? 'active' : 'off'}. Your plan sets active limits; drafts are unlimited.</p>
          </div>
          <Button variant="outline" className="min-h-11 shrink-0" onClick={openBilling}>Plan</Button>
        </div>
      )}
      <StateCard
        state={state}
        profile={profile}
        onOpenOnboarding={() => { onboardingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); onOpenOnboarding(); }}
        onChoosePlan={openBilling}
      /></div></>}

      {/* Full billing panel (anchor) */}
      {(state === 'active_billing' || state === 'active_no_billing') && tab==='money' && (
        <div ref={billingRef} tabIndex={-1} data-testid="recruiter-billing-anchor" className="scroll-mt-24 space-y-3 outline-none">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xl font-black tracking-tight text-foreground">Plan and billing</h2>
              <p className="text-sm text-muted-foreground">This is the full plan area. Manage Plan brings you here on purpose.</p>
            </div>
            <Button variant="outline" className="min-h-11" onClick={() => { topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); topRef.current?.focus({ preventScroll: true }); }}>
              <ArrowLeft className="h-4 w-4" /> Back to recruiter home
            </Button>
          </div>
          <div className="space-y-4"><TrialOfferCard family="recruiter" /><RecruiterBillingPanel /></div>
        </div>
      )}

      {/* How it works */}
      {show('more') && <div ref={howRef} className="scroll-mt-6">
        <HowItWorks />
      </div>}
    </div>
  );
}

/* ---------------- subcomponents ---------------- */

function HomeDetailWrap({ collapsed, label, children }: { collapsed: boolean; label: string; children: React.ReactNode }) {
  if (!collapsed) return <>{children}</>;
  return (
    <details data-testid="recruiter-plan-details" className="rounded-2xl border border-border/60 bg-card">
      <summary className="flex min-h-11 cursor-pointer items-center px-4 py-2 text-sm font-bold text-foreground">{label}</summary>
      <div className="space-y-4 px-4 pb-4">{children}</div>
    </details>
  );
}

function SnapshotStat({ label, value, loading, className = '' }: { label: string; value: number | string; loading?: boolean; className?: string }) {
  return (
    <div className={`rounded-lg border border-border/60 bg-card/60 p-3 ${className}`}>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold leading-tight">{label}</p>
      {loading ? (
        <Skeleton className="h-6 w-10 mt-1" />
      ) : (
        <p className="font-mono text-xl font-black text-foreground mt-1 break-words">{value}</p>
      )}
    </div>
  );
}

function StateCard({
  state,
  profile,
  onOpenOnboarding,
  onChoosePlan,
}: {
  state: RecruiterState;
  profile: RecruiterProfile | null;
  onOpenOnboarding: () => void;
  onChoosePlan: () => void;
}) {
  if (state === 'active_billing' || state === 'incomplete' || state === 'none') return null;

  const cfg =
    state === 'suspended'
      ? { Icon: Ban, title: 'Recruiter Access Suspended', body: 'Please contact support regarding your recruiter account.', tone: 'bg-destructive/10 border-destructive/30 text-destructive', cta: null }
      : state === 'active_no_billing'
      ? { Icon: Sparkles, title: 'Standard posting enabled — 1 active standard opportunity with unlimited drafts', body: 'Standard posting includes 1 active opportunity and unlimited drafts. Upgrade for more active opportunities and premium tools like priority placement, featured visibility, and reports.', tone: 'bg-primary/10 border-primary/30 text-primary', cta: { label: 'See Premium Plans', onClick: onChoosePlan } }
      : null;

  if (!cfg) return null;
  const Icon = cfg.Icon;
  return (
    <Card className={`p-4 border ${cfg.tone}`}>
      <div className="flex items-start gap-3">
        <Icon className="h-5 w-5 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-foreground">{cfg.title}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{cfg.body}</p>

          {cfg.cta && (
            <Button size="sm" variant="outline" className="mt-3 min-h-11" onClick={cfg.cta.onClick}>
              {cfg.cta.label} <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}

function RecruiterAnalyticsPanel({ apps, opportunities, onApplications, onManage }: {
  apps: any[];
  opportunities: any[];
  onApplications: () => void;
  onManage: () => void;
}) {
  const now = Date.now();
  const last30 = apps.filter((a) => now - Date.parse(a.created_at ?? '') <= 30 * 24 * 60 * 60 * 1000).length;
  const open = apps.filter((a) => !['hired', 'rejected', 'withdrawn'].includes(a.status)).length;
  const closed = apps.length - open;
  const hired = apps.filter((a) => a.status === 'hired').length;
  const responded = apps.filter((a) => a.status !== 'new').length;
  const views = opportunities.reduce((sum, o) => sum + (Number(o.view_count) || 0), 0);
  const byOpportunity = opportunities.map((o) => ({
    id: o.id,
    title: o.title || 'Opportunity',
    status: o.status,
    requests: apps.filter((a) => a.opportunity_id === o.id).length,
    hired: apps.filter((a) => a.opportunity_id === o.id && a.status === 'hired').length,
    views: Number(o.view_count) || 0,
  })).sort((a, b) => b.requests - a.requests || b.views - a.views).slice(0, 5);
  const funnel = [
    ['New', apps.filter((a) => a.status === 'new').length],
    ['Contact requested', apps.filter((a) => ['contact_requested', 'contacted'].includes(a.status)).length],
    ['Interview / call', apps.filter((a) => ['call_scheduled', 'interviewing'].includes(a.status)).length],
    ['Offer / onboarding', apps.filter((a) => ['offer_sent', 'onboarding'].includes(a.status)).length],
    ['Hired', hired],
    ['Closed archive', closed],
  ] as const;
  return (
    <Card className="p-5 border-border/60" data-testid="recruiter-analytics-panel">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base font-bold text-foreground">Recruiting Analytics</h3>
          <p className="text-xs text-muted-foreground">Live basic analytics from records already in this workspace.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="min-h-11" onClick={onApplications}>Driver pipeline</Button>
          <Button size="sm" variant="outline" className="min-h-11" onClick={onManage}>Opportunities</Button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
        <SnapshotStat label="Driver requests (30d)" value={last30} />
        <SnapshotStat label="Open requests" value={open} />
        <SnapshotStat label="Hired" value={hired} />
        <SnapshotStat label="Hire rate" value={apps.length ? `${Math.round((hired / apps.length) * 100)}%` : '0%'} />
        <SnapshotStat label="Response rate" value={apps.length ? `${Math.round((responded / apps.length) * 100)}%` : '0%'} />
        <SnapshotStat label="Opportunity views" value={views} />
      </div>
      <h4 className="mt-5 mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Pipeline funnel</h4>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {funnel.map(([label, value]) => <SnapshotStat key={label} label={label} value={value} />)}
      </div>
      <h4 className="mt-5 mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">Top opportunities by driver requests</h4>
      {byOpportunity.length === 0 ? (
        <p className="text-sm text-muted-foreground">Post an opportunity and requests will be counted here.</p>
      ) : (
        <div className="space-y-2">
          {byOpportunity.map((o) => (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/50 bg-card/40 p-3 text-sm">
              <span className="min-w-0 font-semibold text-foreground">{o.title} <span className="font-normal capitalize text-muted-foreground">· {o.status}</span></span>
              <span className="text-xs text-muted-foreground">{o.requests} requests · {o.hired} hired · {o.views} views</span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function ToolsGrid({
  canPost,
  newRequests,
  onPost,
  onManage,
  onApplications,
  settlementsOpen,
  onToggleSettlements,
  teamOpen,
  onToggleTeam,
  onOpenConversations,
  onOpenDispatch,
  analyticsOpen,
  onToggleAnalytics,
  onOpenContracts,
}: {
  canPost: boolean;
  newRequests: number;
  onPost: () => void;
  onManage: () => void;
  onApplications: () => void;
  settlementsOpen: boolean;
  onToggleSettlements: () => void;
  teamOpen: boolean;
  onToggleTeam: () => void;
  onOpenConversations: () => void;
  onOpenDispatch: () => void;
  analyticsOpen: boolean;
  onToggleAnalytics: () => void;
  onOpenContracts: () => void;
}) {
  return (
    <Card className="flex h-full flex-col p-5 border-border/60">
      <h3 className="text-base font-bold text-foreground mb-4">Your Recruiting Tools</h3>
      <div className="grid flex-1 auto-rows-fr gap-3 sm:grid-cols-2">
        <ToolCard
          icon={PlusCircle}
          title="Post Opportunity"
          body="One tap to post a new opportunity. Manage existing posts below it."
          cta="Post Opportunity"
          onClick={onPost}
          disabled={!canPost}
          primary
          wide
        />
        <ToolCard
          icon={Truck}
          title="Dispatch"
          body="Connect drivers, assign loads, and confirm deliveries from your company workspace."
          cta="Open Dispatch"
          onClick={onOpenDispatch}
        />
        <ToolCard
          icon={FileText}
          title="Contracts"
          body="Send a contract to one specific applicant and track review and signing."
          cta="Open Contracts"
          onClick={onOpenContracts}
        />
        <ToolCard
          icon={Briefcase}
          title="Manage Opportunities"
          body="Post here in context, or edit, pause, archive, and review your opportunity postings."
          cta="Manage"
          onClick={onManage}
          disabled={!canPost}
        />
        <ToolCard
          icon={Users}
          title="Driver Requests"
          body="Review driver requests and request contact permission inside each driver record."
          cta="Open Driver Pipeline"
          onClick={onApplications}
          badge={newRequests > 0 ? `${newRequests} new` : undefined}
        />
        <ToolCard
          icon={Receipt}
          title="Driver Settlements"
          body="Connect drivers and issue settlement statements for your carrier operation."
          cta={settlementsOpen ? 'Hide Settlements' : 'Open Settlements'}
          onClick={onToggleSettlements}
        />
        <ToolCard
          icon={Users}
          title="Recruiter Team"
          body="Invite teammates and control exactly what each of them can do in this workspace."
          cta={teamOpen ? 'Hide Team' : 'Manage Team'}
          onClick={onToggleTeam}
        />
        <ToolCard
          icon={MessageSquare}
          title="Conversation Inbox"
          body="Talk directly with drivers who reached out about your opportunities."
          cta="Open Conversations"
          onClick={onOpenConversations}
        />


        <ToolCard
          icon={BarChart3}
          title="Recruiting Analytics"
          body="Real counts from your opportunities and driver requests. No invented numbers."
          cta={analyticsOpen ? 'Hide Analytics' : 'Open Analytics'}
          onClick={onToggleAnalytics}
        />
      </div>
    </Card>
  );
}

function ToolCard({
  icon: Icon,
  title,
  body,
  cta,
  onClick,
  disabled,
  primary,
  badge,
  wide,
}: {
  icon: typeof Briefcase;
  title: string;
  body: string;
  cta: string;
  onClick: () => void;
  disabled?: boolean;
  primary?: boolean;
  badge?: string;
  wide?: boolean;
}) {
  return (
    <div className={`rounded-xl border p-4 flex flex-col ${wide ? 'sm:col-span-2' : ''} ${primary ? 'border-primary/40 bg-primary/5' : 'border-border/60 bg-card'}`}>
      <div className="flex items-start gap-3 mb-2">
        <div className={`rounded-lg p-2 shrink-0 ${primary ? 'bg-primary text-primary-foreground' : 'bg-primary/15 text-primary'}`}>
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="text-sm font-bold text-foreground">{title}</p>
            {badge && <Badge variant="default" className="text-[10px]">{badge}</Badge>}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{body}</p>
        </div>
      </div>
      <Button
        size="sm"
        variant={primary ? 'default' : 'outline'}
        onClick={onClick}
        disabled={disabled}
        className="mt-auto min-h-11 w-full"
      >
        {cta} <ArrowRight className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}

function RecentPosts({
  loading,
  posts,
  onManage,
  onPost,
  canPost,
}: {
  loading: boolean;
  posts: ReturnType<typeof useRecruiterOpportunities>['opportunities'];
  onManage: () => void;
  onPost: () => void;
  canPost: boolean;
}) {
  return (
    <Card className="p-4 lg:p-5 border-border/60">
      <div className="flex items-center justify-between mb-3 lg:mb-4">
        <h3 className="text-base font-bold text-foreground">Recent Opportunity Posts</h3>
        {posts.length > 0 && (
          <Button size="sm" variant="ghost" className="min-h-11" onClick={onManage}>
            View All <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : posts.length === 0 ? (
        <div className="text-center py-4 lg:py-8">
          <div className="mx-auto mb-3 inline-flex rounded-2xl bg-muted/40 p-3">
            <Briefcase className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="text-sm font-bold text-foreground mb-1">No opportunities posted yet.</p>
          <p className="text-xs text-muted-foreground mb-4">Get in front of qualified drivers with your first post.</p>
          <Button className="min-h-11" onClick={onPost} disabled={!canPost}>
            <PlusCircle className="h-4 w-4" /> Create Your First Opportunity
          </Button>
        </div>
      ) : (
        <div className="grid gap-2 lg:grid-cols-2 [&>*:nth-child(n+4)]:hidden lg:[&>*:nth-child(n+4)]:flex">
          {posts.map((o) => (
            <div key={o.id} className="rounded-lg border border-border/60 bg-card/60 p-3 flex items-center gap-3 flex-wrap">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <p className="text-sm font-bold text-foreground truncate">{o.title}</p>
                  <Badge variant="outline" className="capitalize text-[10px]">{o.status}</Badge>
                </div>
                <p className="text-xs text-muted-foreground truncate">
                  {[o.hiring_city, o.hiring_state].filter(Boolean).join(', ') || 'Location TBD'}
                  {o.estimated_weekly_gross ? ` · ~$${Number(o.estimated_weekly_gross).toLocaleString()}/wk` : ''}
                  {o.published_at ? ` · ${new Date(o.published_at).toLocaleDateString()}` : ''}
                </p>
              </div>
              <div className="flex gap-1.5">
                <Button size="sm" variant="ghost" className="min-h-11 min-w-11" onClick={onManage} title="View this post" aria-label={`View ${o.title}`}>
                  <Eye className="h-3.5 w-3.5" />
                </Button>
                <Button size="sm" variant="ghost" className="min-h-11 min-w-11" onClick={onManage} title="Edit this post" aria-label={`Edit ${o.title}`}>
                  <Edit className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

function PipelineSummary({
  pipeline,
  onApplications,
}: {
  pipeline: { new: number; contact: number; interview: number; offer: number; hired: number };
  onApplications: () => void;
}) {
  const items = [
    { label: 'New', value: pipeline.new },
    { label: 'Contact Requested', value: pipeline.contact },
    { label: 'Interviewing', value: pipeline.interview },
    { label: 'Offer Sent', value: pipeline.offer },
    { label: 'Hired', value: pipeline.hired },
  ];
  return (
    <Card className="p-5 border-border/60">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-base font-bold text-foreground">Pipeline Summary</h3>
        <Button size="sm" variant="ghost" className="min-h-11" onClick={onApplications}>
          Open Pipeline <ArrowRight className="h-3.5 w-3.5" />
        </Button>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {items.map((i) => (
          <div key={i.label} className="rounded-lg border border-border/60 bg-card/60 p-3 text-center">
            <p className="font-mono text-xl font-black text-foreground">{i.value}</p>
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mt-1 leading-tight">
              {i.label}
            </p>
          </div>
        ))}
      </div>
    </Card>
  );
}

function NextSteps({
  state,
  hasPosts,
  hasApps,
  responseRate,
  onOpenOnboarding,
  onChoosePlan,
  onPost,
  onApplications,
}: {
  state: RecruiterState;
  hasPosts: boolean;
  hasApps: boolean;
  responseRate: number;
  onOpenOnboarding: () => void;
  onChoosePlan: () => void;
  onPost: () => void;
  onApplications: () => void;
}) {
  // Phase 1F-A: "Get approved" is no longer a posting prerequisite —
  // it's replaced by "Complete your recruiter profile", which is what
  // actually unlocks standard posting.
  const profileComplete = state === 'active_billing' || state === 'active_no_billing';

  const steps = [
    {
      label: 'Complete recruiter profile',
      done: profileComplete,
      onClick: profileComplete ? undefined : onOpenOnboarding,
    },
    {
      label: 'Post your first opportunity',
      done: hasPosts,
      onClick: hasPosts || !profileComplete ? undefined : onPost,
    },
    {
      label: 'Review driver requests',
      done: hasApps,
      onClick: hasApps && profileComplete ? onApplications : undefined,
    },
    {
      label: 'Improve response rate',
      done: responseRate >= 70 && hasApps,
      onClick: hasApps ? onApplications : undefined,
    },
    {
      label: 'Unlock premium recruiting tools (optional)',
      done: state === 'active_billing',
      onClick: state === 'active_billing' ? undefined : onChoosePlan,
    },
  ];

  return (
    <Card className="flex h-full flex-col p-5 border-border/60">
      <h3 className="text-base font-bold text-foreground mb-4">Next Steps</h3>
      <ul className="flex flex-1 flex-col justify-between gap-2">
        {steps.map((s) => (
          <li key={s.label}>
            <button
            type="button"
            disabled={!s.onClick}
            className={`flex min-h-11 w-full items-center gap-3 rounded-lg border border-border/40 bg-card/40 p-3 text-left ${s.onClick ? 'cursor-pointer hover:border-primary/40' : ''}`}
            onClick={s.onClick}
          >
            {s.done ? (
              <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
            ) : (
              <div className="h-4 w-4 rounded-full border-2 border-border shrink-0" />
            )}
            <span className={`text-sm flex-1 ${s.done ? 'text-muted-foreground line-through' : 'text-foreground'}`}>
              {s.label}
            </span>
            {s.onClick && <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />}
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function BillingSummary({
  loading,
  plan,
  status,
  hasPremiumAccess,
  isAgencyIncluded,
  effectiveRecruiterPlan,
  effectiveAgencyPlan,
  canUsePriorityPlacement,
  isManualPlan,
  onManagePlan,
}: {
  loading: boolean;
  plan: keyof typeof RECRUITER_PLAN_LABELS;
  status: string;
  hasPremiumAccess: boolean;
  isAgencyIncluded: boolean;
  effectiveRecruiterPlan: keyof typeof RECRUITER_PLAN_LABELS;
  effectiveAgencyPlan: PaidAgencyPlanKey | null;
  canUsePriorityPlacement: boolean;
  isManualPlan?: boolean;
  onManagePlan: () => void;
}) {
  if (loading) return <Skeleton className="h-40 w-full" />;
  if (!hasPremiumAccess) {
    return (
      <Card className="flex h-full flex-col p-5 border-primary/30 bg-primary/5">
        <div className="flex items-start gap-3">
          <Sparkles className="h-5 w-5 text-primary shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-foreground">Premium recruiting tools (optional)</p>
            <p className="text-xs text-muted-foreground mt-0.5 mb-3">
              Standard posting is already included with your recruiter account. Upgrade to unlock priority placement, featured visibility, reports, and other premium recruiting tools.
            </p>
            <Button size="sm" className="min-h-11" onClick={onManagePlan}>See Premium Plans</Button>
          </div>
        </div>
      </Card>
    );
  }
  const priorityPlacement = canUsePriorityPlacement ? 'Included' : 'Upgrade to Growth';

  // Phase 1R-C: agency-included premium recruiter access — no recruiter
  // upgrade or Manage Plan action is offered here.
  if (isAgencyIncluded) {
    const agencyLabel = effectiveAgencyPlan
      ? ASSISTANT_AGENCY_PLANS[effectiveAgencyPlan].label
      : 'Agency plan';
    return (
      <Card className="flex h-full flex-col p-5 border-border/60" data-testid="recruiter-billing-summary-agency-included">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-bold text-foreground">Billing</h3>
          <Badge variant="default">Included with agency</Badge>
        </div>
        <div className="space-y-2 text-sm">
          <Row label="Recruiter plan" value={RECRUITER_PLAN_LABELS[effectiveRecruiterPlan]} />
          <Row label="Agency plan" value={agencyLabel} />
          <Row label="Standard posting" value="1 active, unlimited drafts" />
          <Row
            label="Premium tools"
            value="Included through your agency entitlement"
          />
          <Row label="Priority placement" value={priorityPlacement} />
        </div>
      </Card>
    );
  }

  return (
    <Card className="flex h-full flex-col p-5 border-border/60">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-bold text-foreground">Billing</h3>
        <Badge variant="default" className="capitalize">
          {isManualPlan ? 'Included' : status}
        </Badge>
      </div>
      <div className="space-y-2 text-sm">
        <Row
          label="Plan"
          value={
            isManualPlan
              ? `${RECRUITER_PLAN_LABELS[plan]} included`
              : RECRUITER_PLAN_LABELS[plan]
          }
        />
        <Row
          label="Premium status"
          value={
            isManualPlan
              ? 'Included, no Stripe subscription'
              : status
          }
        />
        <Row label="Standard posting" value="1 active, unlimited drafts" />
        <Row label="Premium tools" value="Based on your current plan" />
        <Row label="Priority placement" value={priorityPlacement} />
      </div>
      <Button size="sm" variant="outline" className="mt-4 min-h-11 w-full lg:mt-auto lg:translate-y-0" onClick={onManagePlan}>
        {isManualPlan ? 'View Included Plan' : 'Manage Plan'}{' '}
        <ArrowRight className="h-3.5 w-3.5" />
      </Button>
    </Card>
  );
}


function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-sm font-semibold text-foreground">{value}</span>
    </div>
  );
}

function HowItWorks() {
  const steps = [
    { n: 1, title: 'Set up your recruiter profile', body: 'Add the recruiter workspace to your account and complete the required recruiter profile fields and posting terms. Standard posting does not require admin approval or a paid plan.' },
    { n: 2, title: 'Post structured opportunities', body: 'Post 1 active standard opportunity free, with unlimited drafts. Paid plans increase your active listing limit, and drivers see your pay and route details.' },
    { n: 3, title: 'Review driver requests', body: 'Approved drivers request info — you review their preferences and activity.' },
    { n: 4, title: 'Request contact permission', body: 'When a driver looks like a fit, request contact permission directly.' },
    { n: 5, title: 'Manage your hiring pipeline', body: 'Move drivers through the structured hiring pipeline with clarity.' },
    { n: 6, title: 'Unlock premium tools (optional)', body: 'Upgrade for priority placement, featured visibility, reports, and other premium recruiting tools.' },
  ];
  return (
    <Card className="p-6 border-border/60">
      <div className="flex items-start gap-3 mb-4">
        <div className="rounded-xl bg-primary/15 p-2">
          <HelpCircle className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h3 className="text-base font-bold text-foreground">How Recruiter Access Works</h3>
          <p className="text-xs text-muted-foreground mt-0.5">A trust-first hiring workflow built for professional drivers.</p>
        </div>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {steps.map((s) => (
          <div key={s.n} className="rounded-lg border border-border/50 bg-card/50 p-3">
            <div className="flex items-center gap-2 mb-1">
              <div className="rounded-md bg-primary/15 text-primary font-mono font-black text-xs h-6 w-6 flex items-center justify-center">
                {s.n}
              </div>
              <p className="text-sm font-bold text-foreground">{s.title}</p>
            </div>
            <p className="text-xs text-muted-foreground leading-snug">{s.body}</p>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground mt-4 flex items-start gap-1.5">
        <Info className="h-3 w-3 mt-0.5 shrink-0" />
        Driver interest and hiring outcomes are not guaranteed. Paid plans are optional and unlock premium recruiting tools. Admins may still remove posts that violate policy.
      </p>
    </Card>
  );
}

/* ---------------- Phase 1F-A.2.2-R1A exported presentation ---------------- */

/**
 * Visible trust badge shown in the Recruiter Access hero. Renders both the
 * posting-eligibility label and the verification/trust label. When the
 * recruiter is verified it also renders an explicit "Verified Recruiter"
 * affirmation. Pure — derives everything from `getRecruiterTrustView()`.
 */
export function RecruiterTrustStatus({
  profile,
  intentRecruiter,
}: {
  profile: RecruiterProfile | null;
  intentRecruiter?: boolean;
}) {
  const view = getRecruiterTrustView(profile, { intentRecruiter });
  return (
    <div
      className="flex items-center gap-1.5 flex-wrap"
      data-testid="recruiter-trust-status"
      data-state={view.state}
      data-can-post={view.canPost ? 'true' : 'false'}
      data-verified={view.isVerified ? 'true' : 'false'}
    >
      <Badge
        variant={view.canPost ? 'default' : 'outline'}
        className="text-[10px]"
        data-testid="recruiter-posting-label"
      >
        {view.postingLabel}
      </Badge>
      <Badge
        variant={view.verificationBadgeVariant}
        className="text-[10px]"
        data-testid="recruiter-verification-label"
      >
        {view.verificationLabel}
      </Badge>
      {/* Note: verificationLabel above already reads "Verified Recruiter"
        * when approved, so we intentionally do NOT render an additional
        * badge here — that would show the chip twice on the dashboard. */}
    </div>
  );
}

// Phase 1F-A.2.2-R1A.1: the previous test-only `RecruiterAccessControls`
// duplicate surface was removed. Rendered tests must exercise the real
// `RecruiterAccessPage` (with narrow hook mocks) and assert against the
// real Post button, real trust badges (via `RecruiterTrustStatus` above),
// and real ToolCard visibility/enabled state.


