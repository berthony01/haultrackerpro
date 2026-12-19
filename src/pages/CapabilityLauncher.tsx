import { useNavigate } from 'react-router-dom';
import { MARKETING } from '@/lib/marketingTokens';
import { Truck, Briefcase, Users, Building2, ArrowRight, ArrowLeft, Radio, ShieldCheck } from 'lucide-react';
import SEOHead from '@/components/SEOHead';
import { useActingContext } from '@/hooks/useActingContext';
import { useUserCapabilities } from '@/hooks/useUserCapabilities';
import { useState } from 'react';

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
    id: 'dispatch',
    label: 'Dispatch Board',
    blurb: 'Assign loads to connected drivers and manage status. Invite-only company seat.',
    Icon: Radio,
    to: '/dispatch',
  },
  {
    id: 'safety',
    label: 'Safety Workspace',
    blurb: 'Watch active loads, follow up alerts, and update status. No dispatch, no pay editing.',
    Icon: ShieldCheck,
    to: '/safety',
  },
  {
    id: 'assistant',
    label: 'Assistant Access Center',
    blurb: 'Manage records for drivers who invited and approved you.',
    Icon: Users,
    to: '/assistant',
  },
  {
    id: 'agency',
    label: 'Agency Console',
    blurb: 'Manage approved driver clients, service packages, and your team.',
    Icon: Building2,
    to: '/agency',
  },
];

/**
 * Phase 1S-A8 — record the transient workspace choice before navigating.
 * Preference hint ONLY: `useViewMode` validates it against server-derived
 * capability rows and is the sole authorization boundary.
 */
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
  const { exitActingAs } = useActingContext();
  const caps = useUserCapabilities();
  const [driverMsg, setDriverMsg] = useState<string | null>(null);
  // Fail-closed: only an explicit server 'active' row opens the driver tile.
  const driverStatus = caps.isLoading || caps.error ? 'unknown' : (caps.driverCapabilityStatus ?? 'none');
  const driverNeedsOptIn = driverStatus === 'none' || driverStatus === 'setup';
  const driverBlocked = driverStatus === 'suspended' || driverStatus === 'revoked';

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
  return (
    <div className="min-h-dvh px-4 py-10" style={{ background: NAVY_BG }}>

      <SEOHead
        title="Choose your workspace | HaulTrackerPro"
        description="Pick how you want to use HaulTrackerPro."
        path="/start"
        noindex
      />
      <div className="max-w-4xl mx-auto">
        <button
          onClick={() => navigate('/dashboard')}
          className="flex min-h-11 items-center gap-1.5 text-xs font-medium mb-6"
          style={{ color: TEXT_DIM }}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Dashboard
        </button>

        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
          Choose a workspace
        </h1>
        <p className="mt-2 text-sm" style={{ color: TEXT_MUTED }}>
          A single HaulTrackerPro account can hold multiple workspaces. Open the one you
          need right now — you can switch at any time.
        </p>

        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {TILES.map((t) => t.id === 'driver' && driverStatus !== 'active' ? (
            <div
              key={t.id}
              data-capability="driver"
              data-driver-status={driverStatus}
              className="text-left rounded-2xl border p-5"
              style={{ background: NAVY_CARD, borderColor: NAVY_BORDER }}
            >
              <div className="inline-flex items-center justify-center rounded-xl p-2.5" style={{ background: 'rgba(249,115,22,0.12)' }}>
                <t.Icon className="h-5 w-5" style={{ color: AMBER }} />
              </div>
              <div className="mt-4 font-bold text-base text-white">{t.label}</div>
              <p className="mt-1 text-xs leading-snug" style={{ color: TEXT_MUTED }}>
                {driverBlocked
                  ? 'Driver tools are paused on this account.'
                  : driverStatus === 'unknown'
                    ? 'Checking your access…'
                    : 'Track your own loads, expenses and fuel. Turn this on only if you drive.'}
              </p>
              {driverNeedsOptIn && (
                <button
                  type="button"
                  onClick={enableDriver}
                  disabled={caps.activateDriverWorkspacePending}
                  className="mt-3 rounded-lg px-3 py-2 text-xs font-bold disabled:opacity-60"
                  style={{ background: AMBER, color: NAVY_BG }}
                >
                  {caps.activateDriverWorkspacePending ? 'Turning on…' : 'Enable Driver tools'}
                </button>
              )}
              {driverMsg && <p role="status" className="mt-2 text-xs" style={{ color: TEXT_MUTED }}>{driverMsg}</p>}
            </div>
          ) : (
            <button
              key={t.id}
              data-capability={t.id}
              onClick={() => {
                if (t.id === 'driver' || t.id === 'recruiter') exitActingAs();
                recordWorkspaceIntent(t.id);
                navigate(t.to);
              }}

              className="group text-left rounded-2xl border p-5 transition-all hover:border-white/20"
              style={{ background: NAVY_CARD, borderColor: NAVY_BORDER }}
            >
              <div className="flex items-center justify-between">
                <div className="inline-flex items-center justify-center rounded-xl p-2.5" style={{ background: 'rgba(249,115,22,0.12)' }}>
                  <t.Icon className="h-5 w-5" style={{ color: AMBER }} />
                </div>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" style={{ color: TEXT_DIM }} />
              </div>
              <div className="mt-4 font-bold text-base text-white">{t.label}</div>
              <p className="mt-1 text-xs leading-snug" style={{ color: TEXT_MUTED }}>{t.blurb}</p>
            </button>
          ))}
        </div>

        <p className="mt-8 text-xs" style={{ color: TEXT_DIM }}>
          Assistant access begins through a driver invite. Agency workspaces never gain access to a driver's
          account without explicit driver-approved delegation. HaulTrackerPro does not process payments
          between drivers and assistants or agencies.
        </p>
      </div>
    </div>
  );
}
