import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { MARKETING } from '@/lib/marketingTokens';
import { Truck, Briefcase, Users, Building2, ArrowRight, ArrowLeft, Radio, ShieldCheck } from 'lucide-react';
import SEOHead from '@/components/SEOHead';
import { useActingContext } from '@/hooks/useActingContext';
import { useUserCapabilities } from '@/hooks/useUserCapabilities';
import { useState } from 'react';
import { useMyAgency } from '@/hooks/useAgency';
import { useAgencyEntitlement } from '@/hooks/useAgencyEntitlement';
import { ASSISTANT_AGENCY_PLANS } from '@/lib/agencyPlans';
import { PlanTrialsSection } from '@/components/billing/TrialOfferCard';
import { PendingInvitations } from '@/components/invites/PendingInvitations';
import { useRecruiterStaffWorkspace } from '@/hooks/recruiter/useRecruiterStaffWorkspace';
import { useRecruiterStaffPermissions } from '@/hooks/recruiter/useRecruiterStaffPermissions';
import { SignedInMobileNav } from '@/components/layout/MobileBottomNav';

const AMBER = MARKETING.amber;
const NAVY_BG = MARKETING.bg;
const NAVY_CARD = MARKETING.card;
const NAVY_BORDER = MARKETING.borderStrong;
const TEXT_MUTED = MARKETING.textMuted;
const TEXT_DIM = MARKETING.textDim;

type Tile = {
  id: 'driver' | 'recruiter' | 'assistant' | 'agency' | 'safety' | 'dispatch';
  label: string;
  blurb: string;
  Icon: typeof Truck;
  to: string;
};

// Order matters: assistant before the company seats. For anyone without
// a granted seat they sit last in "Add a workspace" as muted, non-button
// tiles; an active company owner and invited staff get real doors.
const TILES: Tile[] = [
  {
    id: 'driver',
    label: 'Driver Dashboard',
    blurb: 'See if a load really pays: net, pending, and short money.',
    Icon: Truck,
    to: '/dashboard',
  },
  {
    id: 'recruiter',
    label: 'Recruiter home',
    blurb: 'See who is ready to hire and what job needs attention.',
    Icon: Briefcase,
    to: '/recruiter',
  },
  {
    id: 'agency',
    label: 'Agency Console',
    blurb: 'See which driver clients need paperwork or follow-up.',
    Icon: Building2,
    to: '/agency',
  },
  {
    id: 'assistant',
    label: 'Assistant Access Center',
    blurb: 'See which driver needs paperwork or follow-up right now.',
    Icon: Users,
    to: '/assistant',
  },
  {
    id: 'dispatch',
    label: 'Dispatch Board',
    blurb: 'See what loads move today and who is on them. A company owner invites you to this seat.',
    Icon: Radio,
    to: '/dispatch',
  },
  {
    id: 'safety',
    label: 'Safety Workspace',
    blurb: 'See what expires or needs attention first. Expiry dates and status only, no pay editing. A company owner invites you to this seat.',
    Icon: ShieldCheck,
    to: '/safety',
  },
];

/**
 * Phase 1S-A8 — record the transient workspace choice before navigating.
 * Preference hint ONLY: `useViewMode` validates it against server-derived
 * capability rows and is the sole authorization boundary.
 */
const TILE_PRICE: Record<Tile['id'], string> = {
  driver: 'Free · Pro $19.99/month after 7-day trial',
  recruiter: 'Free standard posting · Starter $19/month after 7-day trial',
  dispatch: 'Invite-only company seat',
  safety: 'Invite-only company seat',
  assistant: 'Free for up to 3 drivers by invite',
  agency: 'From $29/month after 7-day trial · up to 10 clients',
};
function recordWorkspaceIntent(id: Tile['id']) {
  try {
    if (id === 'driver' || id === 'recruiter') {
      sessionStorage.setItem('htp_workspace_intent', id);
    } else {
      sessionStorage.removeItem('htp_workspace_intent');
    }
  } catch {}
}

export default function CapabilityLauncher() {
  const navigate = useNavigate();
  const acting = useActingContext();
  const { exitActingAs } = acting;
  const managedDrivers = acting.managedDrivers ?? [];
  const caps = useUserCapabilities();
  const staffAccess = useRecruiterStaffWorkspace();
  const myAgency = useMyAgency();
  const agency = myAgency.data ?? null;
  const agencyEnt = useAgencyEntitlement(agency?.id ?? null);
  const [driverMsg, setDriverMsg] = useState<string | null>(null);

  // App-shell theme: trial cards and other shared cards render dark here
  // instead of falling back to the light marketing tokens.
  useEffect(() => {
    document.body.classList.add('app-shell-active');
    return () => document.body.classList.remove('app-shell-active');
  }, []);

  // Fail-closed: only an explicit server 'active' row opens the driver tile.
  const driverStatus = caps.isLoading || caps.error ? 'unknown' : (caps.driverCapabilityStatus ?? 'none');
  const recruiterStatus = caps.isLoading || caps.error ? 'unknown' : (caps.recruiterCapabilityStatus ?? 'none');
  const driverNeedsOptIn = driverStatus === 'none' || driverStatus === 'setup';
  const driverBlocked = driverStatus === 'suspended' || driverStatus === 'revoked';
  const recruiterBlocked = recruiterStatus === 'suspended' || recruiterStatus === 'revoked';
  const agencyDisabled = agency?.status === 'disabled';
  // Company seats (Dispatch/Safety) are real workspace doors for two
  // granted kinds of account, matching the owner/staff paths on the
  // Dispatch and Safety pages themselves:
  //  - the active company owner (recruiter capability 'active', which is
  //    exactly when recruiter operations are allowed; setup, suspended,
  //    revoked, none, and unknown never open the owner door), and
  //  - accepted invited staff, under the existing staff rules below.
  // Owner precedence is first: an active owner opens their own company
  // seats even if a staff membership also exists elsewhere.
  const ownerSeat = recruiterStatus === 'active';
  const staffEligible = recruiterStatus === 'none' || recruiterStatus === 'setup';
  const staffSeat = staffEligible && staffAccess.workspaces.length > 0;
  const staffCompany = staffAccess.selectedWorkspace?.companyName;
  const staffPerms = useRecruiterStaffPermissions(staffSeat ? staffAccess.selectedWorkspace?.recruiterId : null);
  const dispatchSeat = ownerSeat || (staffSeat && (staffAccess.requiresSelection || staffPerms.canDispatchLoads));
  const safetySeat = ownerSeat || (staffSeat && !staffAccess.requiresSelection && staffPerms.canViewLoads && staffPerms.canUpdateLoadStatus && !staffPerms.canDispatchLoads);

  const assistantGranted = managedDrivers.length > 0;

  const settled = !caps.isLoading && !myAgency.isLoading && !acting.isLoadingManagedDrivers && !staffAccess.isLoading && !(staffAccess.selectedWorkspace && staffPerms.isLoading);

  const enableDriver = async () => {
    setDriverMsg(null);
    try {
      const r = await caps.activateDriverWorkspace();
      if (r === 'active') {
        exitActingAs();
        recordWorkspaceIntent('driver');
        navigate('/dashboard');
      } else if (r === 'unavailable') {
        setDriverMsg('Driver tools can’t be turned on yet. This option is pending activation.');
      } else {
        setDriverMsg('Driver tools are not available on this account. Contact support if this looks wrong.');
      }
    } catch {
      setDriverMsg('Couldn’t turn on Driver tools. Please try again.');
    }
  };

  const granted = (id: Tile['id']) =>
    id === 'driver'
      ? driverStatus === 'active'
      : id === 'recruiter'
        ? recruiterStatus === 'active' || recruiterStatus === 'setup'
        : id === 'agency'
          ? !!agency && !agencyDisabled
          : id === 'assistant'
            ? assistantGranted
            : id === 'dispatch'
              ? dispatchSeat
              : safetySeat;
  const yourTiles = TILES.filter((t) => granted(t.id));
  const addTiles = TILES.filter((t) => !granted(t.id));

  const agencyChip = (): string => {
    if (!agency) return TILE_PRICE.agency;
    if (agencyDisabled) return 'Agency disabled';
    if (agencyEnt.isLoading) return 'Agency workspace';
    const ent = agencyEnt.entitlement;
    const planLabel = ASSISTANT_AGENCY_PLANS[ent.planKey]?.label ?? 'Agency';
    const statusLabel =
      ent.status === 'active'
        ? 'Active'
        : ent.status === 'trialing'
          ? 'Trial'
          : ent.status === 'manual_beta'
            ? 'Beta'
            : ent.status === 'past_due'
              ? 'Past due'
              : 'Billing not active';
    return `${planLabel} · ${statusLabel}`;
  };

  const chipFor = (t: Tile): string => {
    if (t.id === 'recruiter') {
      if (recruiterStatus === 'setup') return 'Finish setup · Step 1';
      if (recruiterStatus === 'suspended') return 'Recruiter access suspended';
      if (recruiterStatus === 'revoked') return 'Recruiter access revoked';
      if (recruiterStatus === 'active') return 'Included in your account';
      return TILE_PRICE.recruiter;
    }
    if (t.id === 'agency') return agencyChip();
    if (t.id === 'assistant' && assistantGranted) {
      return managedDrivers.length <= 3
        ? `Included · helping ${managedDrivers.length} of 3 free drivers`
        : `Included · helping ${managedDrivers.length} drivers`;
    }
    if (t.id === 'driver' && driverStatus === 'active') return 'Included in your account';
    if ((t.id === 'dispatch' || t.id === 'safety') && ownerSeat) return 'Included · Company owner';
    if ((t.id === 'dispatch' || t.id === 'safety') && granted(t.id)) return staffCompany ? `Included · ${staffCompany}` : 'Included · choose company workspace';
    return TILE_PRICE[t.id];
  };

  const blurbFor = (t: Tile): string => {
    if (ownerSeat && t.id === 'dispatch') return 'See what loads move today and who is on them, for your company.';
    if (ownerSeat && t.id === 'safety') return 'See what expires or needs attention first for your company. Expiry dates and status only.';
    return t.blurb;
  };

  // Step 6: compact rows, same order, labels, and story on phone and
  // computer. One row per workspace: name, one plain line for the problem
  // it solves, the included or plan state, and the one next action.
  const tileShell = (t: Tile, chip: string, blurb: string, cta?: string) => (
    <>
      <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: 'rgba(249,115,22,0.12)' }}>
        <t.Icon className="h-5 w-5" style={{ color: AMBER }} />
      </span>
      <span className="min-w-0 flex-1 basis-[220px]">
        <span className="block font-bold text-base leading-snug text-white">{t.label}</span>
        <span className="mt-0.5 block text-sm leading-snug" style={{ color: TEXT_MUTED }}>{blurb}</span>
        <span className="mt-1 block text-xs font-bold leading-snug" style={{ color: AMBER }}>{chip}</span>
      </span>
      {cta && (
        <span aria-hidden="true" className="ml-auto inline-flex shrink-0 items-center gap-1 text-xs font-bold" style={{ color: AMBER }}>
          {cta}
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </span>
      )}
    </>
  );

  const renderTile = (t: Tile) => {
    // Driver opt-in / blocked states keep their dedicated card.
    if (t.id === 'driver' && driverStatus !== 'active') {
      return (
        <div
          key={t.id}
          data-capability="driver"
          data-driver-status={driverStatus}
          data-workspace-row="driver"
          className="flex w-full flex-wrap items-center gap-3 text-left rounded-2xl border px-4 py-3"
          style={{ background: NAVY_CARD, borderColor: NAVY_BORDER }}
        >
          {tileShell(
            t,
            driverBlocked ? 'Driver tools paused' : TILE_PRICE.driver,
            driverBlocked
              ? 'Driver tools are paused on this account.'
              : driverStatus === 'unknown'
                ? 'Checking your access…'
                : 'Track your own loads, expenses and fuel. Turn this on only if you drive.',
          )}
          {driverNeedsOptIn && (
            <div className="w-full sm:w-auto">
              <button
                type="button"
                onClick={enableDriver}
                disabled={caps.activateDriverWorkspacePending}
                className="min-h-11 w-full sm:w-auto rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-60"
                style={{ background: AMBER, color: NAVY_BG }}
              >
                {caps.activateDriverWorkspacePending ? 'Turning on…' : 'Enable Driver tools'}
              </button>
            </div>
          )}
          {driverMsg && (
            <p role="status" className="w-full text-xs" style={{ color: TEXT_MUTED }}>
              {driverMsg}
            </p>
          )}
        </div>
      );
    }
    // Invite-only company seats and blocked workspaces: muted, never a
    // button, never labelled "Included".
    const muted =
      ((t.id === 'dispatch' || t.id === 'safety') && !granted(t.id)) ||
      (t.id === 'recruiter' && recruiterBlocked) ||
      (t.id === 'agency' && agencyDisabled);
    if (muted) {
      return (
        <div
          key={t.id}
          data-capability={t.id}
          data-tile-state="muted"
          aria-disabled="true"
          data-workspace-row={t.id}
          className="flex w-full min-h-[72px] items-center gap-3 text-left rounded-2xl border px-4 py-3 opacity-70"
          style={{ background: NAVY_CARD, borderColor: NAVY_BORDER }}
        >
          {tileShell(
            t,
            chipFor(t),
            t.id === 'recruiter' && recruiterBlocked
              ? 'Recruiter tools are paused on this account. Contact support if this looks wrong.'
              : t.id === 'agency' && agencyDisabled
                ? 'This agency is disabled. Contact support if this looks wrong.'
                : t.blurb,
          )}
        </div>
      );
    }
    const cta =
      t.id === 'recruiter' && recruiterStatus === 'setup'
        ? 'Continue setup'
        : granted(t.id)
          ? 'Open workspace'
          : t.id === 'recruiter'
            ? 'Start recruiter setup'
            : t.id === 'agency'
              ? 'Create agency'
              : t.id === 'assistant'
                ? 'See how invites work'
                : 'Open workspace';
    return (
      <button
        key={t.id}
        data-capability={t.id}
        data-workspace-row={t.id}
        aria-label={`${cta}: ${t.label}`}
        onClick={() => {
          if (t.id === 'driver' || t.id === 'recruiter') exitActingAs();
          recordWorkspaceIntent(t.id);
          navigate(t.to);
        }}
        className="group flex w-full min-h-[72px] flex-wrap items-center gap-x-3 gap-y-1 text-left rounded-2xl border px-4 py-3 transition-all hover:border-white/20"
        style={{ background: NAVY_CARD, borderColor: NAVY_BORDER }}
      >
        {tileShell(t, chipFor(t), blurbFor(t), cta)}
      </button>
    );
  };

  const skeleton = (
    <div data-testid="start-loading" aria-busy="true">
      <h2 className="mt-6 text-lg font-black text-white">Your workspaces</h2>
      <div className="mt-3 space-y-2" aria-hidden="true">
        {[0, 1, 2].map((n) => (
          <div key={n} className="h-[72px] animate-pulse rounded-2xl border border-white/10 bg-white/5" />
        ))}
      </div>
      <h2 className="mt-8 text-lg font-black text-white">Add a workspace</h2>
      <div className="mt-3 space-y-2" aria-hidden="true">
        {[0, 1, 2].map((n) => (
          <div key={n} className="h-[72px] animate-pulse rounded-2xl border border-white/10 bg-white/5" />
        ))}
      </div>
      <p className="sr-only" role="status">Checking your workspaces…</p>
    </div>
  );

  // A Stripe-backed agency trial is a paid plan; a local no-card trial is not.
  const agencyTrialStatusForEligibility =
    agencyEnt.entitlement.status === 'trialing' && agencyEnt.entitlement.stripeSubscriptionId
      ? 'active'
      : agencyEnt.entitlement.status;

  return (
    <div className="app-shell min-h-dvh px-4 py-6 pt-[calc(1.5rem+env(safe-area-inset-top))] app-bottom-clearance" style={{ background: NAVY_BG }}>
      <SEOHead
        title="Choose your workspace | HaulTrackerPro"
        description="Pick how you want to use HaulTrackerPro."
        path="/start"
        noindex
      />
      <div className="max-w-3xl mx-auto">
        <button
          onClick={() => navigate('/dashboard')}
          className="flex min-h-11 items-center gap-1.5 text-xs font-medium mb-3"
          style={{ color: TEXT_DIM }}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>

        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
          Choose a workspace
        </h1>
        <p className="mt-2 text-sm" style={{ color: TEXT_MUTED }}>
          What do you need to do right now? Open that workspace. You can switch at any time.
        </p>
        <div className="mt-4">
          <PendingInvitations onAccepted={() => window.location.reload()} />
        </div>

        {!settled ? (
          skeleton
        ) : (
          <>
            <h2 className="mt-6 text-lg font-black text-white">Your workspaces</h2>
            {yourTiles.length ? (
              <div className="mt-3 space-y-2" data-testid="your-workspace-rows">{yourTiles.map(renderTile)}</div>
            ) : (
              <p className="mt-2 text-sm" style={{ color: TEXT_MUTED }}>No workspace is active yet. Add one below.</p>
            )}
            <h2 className="mt-8 text-lg font-black text-white">Add a workspace</h2>
            <p className="mt-1 text-sm" style={{ color: TEXT_MUTED }}>Price is shown before any form. Paid plans start with a 7-day trial, no card upfront.</p>
            <div className="mt-3 space-y-2" data-testid="add-workspace-rows">{addTiles.map(renderTile)}</div>
            <PlanTrialsSection
              driverStatus={driverStatus === 'unknown' ? null : driverStatus}
              recruiterStatus={recruiterStatus === 'unknown' ? null : recruiterStatus}
              agencyExists={!!agency && !agencyDisabled}
              agencyEntitlementStatus={agency ? agencyTrialStatusForEligibility : null}
              agencyEntitlementLoading={!!agency && agencyEnt.isLoading}
            />
          </>
        )}

        <p className="mt-8 text-xs" style={{ color: TEXT_DIM }}>
          Assistant access begins through a driver invite. Agency workspaces never gain access to a driver's
          account without explicit driver-approved delegation. HaulTrackerPro does not process payments
          between drivers and assistants or agencies.
        </p>
      </div>
      <SignedInMobileNav />
    </div>
  );
}
