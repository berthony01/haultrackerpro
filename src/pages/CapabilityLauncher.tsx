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
    blurb: 'Loads, expenses, fuel logs, reports, and real profit.',
    Icon: Truck,
    to: '/dashboard',
  },
  {
    id: 'recruiter',
    label: 'Recruiter home',
    blurb: 'Post structured driver opportunities and manage your hiring workflow.',
    Icon: Briefcase,
    to: '/recruiter',
  },
  {
    id: 'agency',
    label: 'Agency Console',
    blurb: 'Manage approved driver clients, service packages, and your team.',
    Icon: Building2,
    to: '/agency',
  },
  {
    id: 'assistant',
    label: 'Assistant Access Center',
    blurb: 'Manage records for drivers who invited and approved you.',
    Icon: Users,
    to: '/assistant',
  },
  {
    id: 'dispatch',
    label: 'Dispatch Board',
    blurb: 'Assign loads to connected drivers and manage status. A company owner invites you to this seat.',
    Icon: Radio,
    to: '/dispatch',
  },
  {
    id: 'safety',
    label: 'Safety Workspace',
    blurb: 'Watch active loads, follow up alerts, and update status. No dispatch, no pay editing. A company owner invites you to this seat.',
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
    if (ownerSeat && t.id === 'dispatch') return 'Assign loads to connected drivers and manage status for your company.';
    if (ownerSeat && t.id === 'safety') return 'Watch active loads, follow up alerts, and update status for your company.';
    return t.blurb;
  };

  const tileShell = (t: Tile, chip: string, blurb: string, cta?: string) => (
    <>
      <div className="flex items-center justify-between">
        <div className="inline-flex items-center justify-center rounded-xl p-2.5" style={{ background: 'rgba(249,115,22,0.12)' }}>
          <t.Icon className="h-5 w-5" style={{ color: AMBER }} />
        </div>
        {cta && <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" style={{ color: TEXT_DIM }} />}
      </div>
      <div className="mt-4 font-bold text-base text-white">{t.label}</div>
      <p className="mt-1 text-xs font-bold" style={{ color: AMBER }}>{chip}</p>
      <p className="mt-1 text-xs leading-snug" style={{ color: TEXT_MUTED }}>{blurb}</p>
      {cta && (
        <span className="mt-auto inline-flex min-h-11 items-center pt-3 text-xs font-bold" style={{ color: AMBER }}>
          {cta}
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
          className="flex h-full flex-col text-left rounded-2xl border p-5"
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
            <div className="mt-auto pt-3">
              <button
                type="button"
                onClick={enableDriver}
                disabled={caps.activateDriverWorkspacePending}
                className="min-h-11 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-60"
                style={{ background: AMBER, color: NAVY_BG }}
              >
                {caps.activateDriverWorkspacePending ? 'Turning on…' : 'Enable Driver tools'}
              </button>
            </div>
          )}
          {driverMsg && (
            <p role="status" className="mt-2 text-xs" style={{ color: TEXT_MUTED }}>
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
          className="flex h-full flex-col text-left rounded-2xl border p-5 opacity-70"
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
        onClick={() => {
          if (t.id === 'driver' || t.id === 'recruiter') exitActingAs();
          recordWorkspaceIntent(t.id);
          navigate(t.to);
        }}
        className="group flex h-full flex-col text-left rounded-2xl border p-5 transition-all hover:border-white/20"
        style={{ background: NAVY_CARD, borderColor: NAVY_BORDER }}
      >
        {tileShell(t, chipFor(t), blurbFor(t), cta)}
      </button>
    );
  };

  const skeleton = (
    <div data-testid="start-loading" aria-busy="true">
      <h2 className="mt-8 text-lg font-black text-white">Your workspaces</h2>
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4" aria-hidden="true">
        {[0, 1, 2].map((n) => (
          <div key={n} className="h-44 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
        ))}
      </div>
      <h2 className="mt-10 text-lg font-black text-white">Add a workspace</h2>
      <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4" aria-hidden="true">
        {[0, 1, 2].map((n) => (
          <div key={n} className="h-44 animate-pulse rounded-2xl border border-white/10 bg-white/5" />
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
    <div className="app-shell min-h-dvh px-4 py-10 pt-[calc(2.5rem+env(safe-area-inset-top))] app-bottom-clearance" style={{ background: NAVY_BG }}>
      <SEOHead
        title="Choose your workspace | HaulTrackerPro"
        description="Pick how you want to use HaulTrackerPro."
        path="/start"
        noindex
      />
      <div className="max-w-6xl mx-auto">
        <button
          onClick={() => navigate('/dashboard')}
          className="flex min-h-11 items-center gap-1.5 text-xs font-medium mb-6"
          style={{ color: TEXT_DIM }}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>

        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
          Choose a workspace
        </h1>
        <p className="mt-2 text-sm" style={{ color: TEXT_MUTED }}>
          A single HaulTrackerPro account can hold multiple workspaces. Open the one you
          need right now — you can switch at any time.
        </p>
        <div className="mt-6">
          <PendingInvitations onAccepted={() => window.location.reload()} />
        </div>

        {!settled ? (
          skeleton
        ) : (
          <>
            <h2 className="mt-8 text-lg font-black text-white">Your workspaces</h2>
            {yourTiles.length ? (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">{yourTiles.map(renderTile)}</div>
            ) : (
              <p className="mt-2 text-sm" style={{ color: TEXT_MUTED }}>No workspace is active yet. Add one below.</p>
            )}
            <h2 className="mt-10 text-lg font-black text-white">Add a workspace</h2>
            <p className="mt-1 text-sm" style={{ color: TEXT_MUTED }}>Price is shown before any form. Paid plans start with a 7-day trial, no card upfront.</p>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">{addTiles.map(renderTile)}</div>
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
