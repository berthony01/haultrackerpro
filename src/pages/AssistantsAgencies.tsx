import { ArrowLeft, ArrowRight, Truck, Users, Building2, Shield, CheckCircle2, Briefcase } from 'lucide-react';
import { MARKETING } from '@/lib/marketingTokens';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import SEOHead from '@/components/SEOHead';
import { buildBreadcrumbSchema } from '@/lib/breadcrumbSchema';
import { useAuth } from '@/hooks/useAuth';
import MarketingHeader from '@/components/marketing/MarketingHeader';
import MarketingFooter from '@/components/marketing/MarketingFooter';
import { MobileCollapse } from '@/components/marketing/PublicCollapse';


const AMBER = MARKETING.amber;
const AMBER_BRIGHT = MARKETING.amberBright;
const NAVY_BG = MARKETING.bg;
const NAVY_SURFACE = MARKETING.surface;
const NAVY_BORDER = MARKETING.border;
const TEXT_MUTED = MARKETING.textMuted;
const TEXT_DIM = MARKETING.textDim;
const GREEN = 'hsl(152, 60%, 45%)';

const faqs = [
  {
    q: 'Can I use HaulTrackerPro to help other drivers manage paperwork?',
    a: 'Yes. A direct Driver Assistant can help up to 3 drivers free with load entry, expenses, fuel logs, reports, and basic account organization, after each driver explicitly approves access and chooses the permissions. The assistant pays no HaulTrackerPro fee for direct help; each inviting driver needs Driver Pro or an active Pro trial. A 4th driver client needs the paid Agency Workspace (Agency Starter is $29/month for up to 10 clients), where the agency pays the agency plan and each driver approves separately. A driver managed by a paid agency can stay on Driver Free and still see and edit their own dashboard, loads, and expenses.',
  },
  {
    q: 'Who pays for direct Driver Assistant access?',
    a: 'The invited assistant pays no HaulTrackerPro assistant fee for up to 3 drivers. Direct assistant access requires each inviting driver to have Driver Pro or an active Pro trial and approve the specific permissions. A 4th driver client needs a paid Agency Workspace, and paid agency delegation follows separate agency billing and driver-approved permissions.',
  },
  {
    q: 'Can an agency subscription dispatch loads for another carrier automatically?',
    a: 'No. An Agency Workspace subscription does not automatically grant access to another carrier\'s Dispatch workspace. Company dispatching requires separate authorized company access, appropriate staff permissions, and accepted carrier-driver connections. The Agency Console focuses on driver-approved back-office services.',
  },
  {
    q: 'Can I start a back-office agency with HaulTrackerPro?',
    a: 'Yes. Create an Agency Workspace, publish service packages, share your private agency request link with drivers, and manage approved driver clients from a shared work queue. Agency Starter ($29/month) covers up to 10 driver clients, Team ($79/month) up to 25, Growth ($149/month) up to 100, and Scale ($249/month) up to 250; more than 250 needs a custom plan. Paid agency clients can stay on Driver Free. This is an opportunity to build a back-office side hustle — it is not a guarantee of clients or income.',
  },
  {
    q: 'Do assistants get access automatically?',
    a: 'No. Submitting an agency request never grants any account access. A driver must explicitly approve a specific assistant or agency delegation, and they choose exactly which permissions are granted (loads, expenses, fuel, reports, limited settings).',
  },
  {
    q: 'Does HaulTrackerPro handle payments between drivers and assistants?',
    a: 'Agency software subscriptions are already live and billed through Stripe. What remains outside HaulTrackerPro is service payments between a driver and an assistant or agency for back-office work — those are arranged directly between them.',
  },
  {
    q: 'Can a direct assistant work on settlement statements?',
    a: 'Only with the matching driver-approved permission. Settlement view permission is required to view a statement, settlement-management permission is required to manage or prepare one, and settlement-finalize permission is required to finalize one. Advanced reconciliation and imported outside settlements follow the recipient driver\'s own Pro entitlement, never the assistant\'s plan, and assistant finalization also requires the recipient driver to be on Pro.',
  },
  {
    q: 'What can a paid agency do with settlements?',
    a: 'A paid agency plan can prepare settlement statements for delegated driver clients when settlement-management permission has been granted. Finalizing additionally requires settlement-finalize permission. The recipient driver being Free or Pro does not gate paid agency preparation.',
  },
  {
    q: 'Can drivers revoke assistant or agency access?',
    a: 'Yes. Drivers can revoke any assistant or agency access at any time from the Driver Control Center, and access ends immediately. Every action an assistant or agency takes is recorded in an audit log the driver can review.',
  },
  {
    q: 'What can assistants and agencies NOT do?',
    a: 'They cannot bypass driver approval, they cannot grant themselves new permissions, and they cannot access drivers who have not approved them. HaulTrackerPro does not process service payments, does not guarantee income, and does not operate as a public marketplace.',
  },
];

const faqJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => ({
    '@type': 'Question',
    name: f.q,
    acceptedAnswer: { '@type': 'Answer', text: f.a },
  })),
};

export default function AssistantsAgencies() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const handleAgencyCTA = () => {
    if (user) navigate('/agency');
    else navigate('/auth?next=%2Fagency');
  };
  const handleAssistantCTA = () => {
    if (user) navigate('/assistant');
    else navigate('/auth?next=%2Fassistant');
  };
  // Display text only — does not affect access, handlers, or routing.
  const assistantCtaLabel = user ? 'Open Assistant Access Center' : 'Sign in for Assistant Access';

  return (
    <div className="min-h-dvh" style={{ background: NAVY_BG }}>
      <SEOHead
        title="Assistants & Agencies — Trucking Back-Office Side Hustle | HaulTrackerPro"
        description="Use HaulTrackerPro to help truckers manage loads, expenses, fuel logs, and reports. Build a back-office side hustle or run a multi-driver trucking agency, with driver-approved access and full audit logs."
        path="/assistants-agencies"
        jsonLd={[
          buildBreadcrumbSchema([
            { name: 'Home', path: '/' },
            { name: 'Assistants & Agencies', path: '/assistants-agencies' },
          ]),
          faqJsonLd,
        ]}
      />

      <MarketingHeader
        primaryCta={{ label: 'Create Agency Workspace', mobileLabel: 'Agency', onClick: handleAgencyCTA }}
      />


      <main>
        <section className="relative overflow-hidden">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 lg:pt-20 pb-6 lg:pb-10 text-center">
            <button onClick={() => navigate(-1)} className="mx-auto mb-2 flex min-h-[44px] items-center gap-1.5 text-xs font-medium lg:mb-6" style={{ color: TEXT_DIM }}>
              <ArrowLeft className="h-3.5 w-3.5" /> Back
            </button>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold mb-3 lg:mb-6" style={{ background: 'hsl(25, 95%, 53%, 0.12)', color: AMBER_BRIGHT }}>
              <Briefcase className="h-3.5 w-3.5" /> Side Hustle &amp; Agency Workflow
            </div>
            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.05] text-white max-w-3xl mx-auto">
              Turn trucking paperwork into a <span style={{ color: AMBER }}>service business</span>.
            </h1>
            <p className="mt-3 lg:mt-6 text-sm lg:text-lg leading-relaxed max-w-2xl mx-auto" style={{ color: TEXT_MUTED }}>
              Offer bookkeeping-style support to truckers: a Driver Assistant helping up to 3 drivers free, or an Agency managing more approved clients. Drivers stay in full control of access.
            </p>
            <div className="mt-5 lg:mt-8 flex flex-col sm:flex-row gap-2 lg:gap-3 justify-center">
              <Button onClick={handleAgencyCTA} size="lg" className="text-base font-bold rounded-xl min-h-12 w-full px-7 sm:w-auto gap-2" style={{ background: AMBER, color: 'hsl(220, 20%, 10%)' }}>
                <Building2 className="h-5 w-5" /> Create Agency Workspace
              </Button>
              <Button onClick={handleAssistantCTA} size="lg" variant="outline" className="text-base font-bold rounded-xl min-h-12 w-full px-7 sm:w-auto gap-2 hover:bg-transparent" style={{ borderColor: AMBER, color: AMBER_BRIGHT, background: 'transparent', borderWidth: 2 }}>
                <Users className="h-5 w-5" /> {assistantCtaLabel}
              </Button>
            </div>
            <p className="mt-5 text-xs" style={{ color: TEXT_DIM }}>
              This is an opportunity to build a back-office side hustle — HaulTrackerPro does not guarantee clients, customers, or income.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 pb-4 sm:px-6" aria-label="Who pays">
          <div className="grid grid-cols-3 items-stretch gap-2 lg:gap-3">
            {[
              ['Direct assistant','Assistant pays $0','Up to 3 drivers free. Each inviting driver needs Driver Pro or an active Pro trial.'],
              ['Agency workspace','Agency pays from $29/mo','For a 4th driver and beyond: Starter up to 10 clients, Team 25, Growth 100, Scale 250. Managed drivers can stay on Driver Free.'],
              ['Your service fee','Paid outside HaulTrackerPro','You set your price and collect it directly from your client.'],
            ].map(([t,price,d])=>(
              <div key={t} className="flex h-full flex-col rounded-2xl border p-2.5 lg:p-5" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
                <div className="text-xs font-black uppercase tracking-wider" style={{ color: AMBER_BRIGHT }}>{t}</div>
                <div className="mt-2 text-[13px] font-black leading-tight tracking-tight text-white sm:text-xl">{price}</div>
                <MobileCollapse label="more" testid={`assistants-who-pays-${t.toLowerCase().replace(/[^a-z]+/g, '-')}`} className="mt-2 flex-1"><p className="pt-2 text-xs leading-relaxed lg:pt-0 lg:text-sm" style={{ color: TEXT_MUTED }}>{d}</p></MobileCollapse>
              </div>))}
          </div>
          <div className="mt-4 text-center"><Button onClick={() => navigate('/pricing?audience=agency')} variant="ghost" className="min-h-11 font-black" style={{ color: AMBER_BRIGHT }}>See assistant and agency pricing <ArrowRight className="ml-2 h-4 w-4" /></Button></div>
        </section>
        {/* Three cards */}
        <section className="border-t" style={{ borderColor: NAVY_BORDER }}>
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 lg:py-20">
            <div className="grid items-stretch gap-2 lg:gap-4 md:grid-cols-3">
              {[
                {
                  icon: Users,
                  tag: 'Driver Assistant',
                  title: 'Help up to 3 drivers free',
                  bullets: [
                    'Help up to 3 drivers free with load entry, expenses, fuel logs, and reports',
                    'Each driver needs Driver Pro or an active Pro trial; a 4th driver needs Agency Starter',
                    'Each driver approves you and chooses your permissions',
                    'Every action is audit-logged on the driver\'s account',
                    'Settlements only with the matching permission: settlement view to view, settlement-management to manage, settlement-finalize to finalize',
                  ],
                  cta: assistantCtaLabel,
                  onClick: handleAssistantCTA,
                },
                {
                  icon: Building2,
                  tag: 'Back-Office Agency',
                  title: 'Manage multiple approved drivers',
                  bullets: [
                    'Starter up to 10 clients, Team 25, Growth 100, Scale 250; custom beyond 250',
                    'Publish service packages and share a private request link',
                    'Driver-approved delegation, never silent access',
                    'Shared work queue with waiting-on-driver responses',
                    'Paid agency plans can prepare settlement statements for approved driver clients (recordkeeping only) with settlement-management permission; finalizing also requires settlement-finalize permission',
                  ],
                  cta: 'Create Agency Workspace',
                  onClick: handleAgencyCTA,
                },
                {
                  icon: Shield,
                  tag: 'Driver Control',
                  title: 'Drivers stay in full control',
                  bullets: [
                    'Drivers see exactly who has access and what they can do',
                    'Driver-approved delegation required for every assignment',
                    'Drivers can revoke any access instantly — full audit trail',
                  ],
                  cta: 'See Driver Control Center',
                  onClick: () => navigate(user ? '/driver/assistant-control' : '/auth'),
                },
              ].map((card) => (
                <div key={card.tag} className="flex h-full flex-col rounded-2xl lg:rounded-3xl border p-4 lg:p-6" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
                  <div className="flex items-center gap-2 mb-2 lg:mb-4">
                    <div className="p-2 rounded-lg" style={{ background: 'hsl(25, 95%, 53%, 0.12)' }}>
                      <card.icon className="h-5 w-5" style={{ color: AMBER }} />
                    </div>
                    <span className="text-xs font-bold uppercase tracking-wider" style={{ color: AMBER_BRIGHT }}>{card.tag}</span>
                  </div>
                  <h3 className="lg:min-h-14 text-base lg:text-lg font-black leading-tight text-white">{card.title}</h3>
                  <MobileCollapse label="what is included" testid={`assistants-card-${card.tag.toLowerCase().replace(/[^a-z]+/g, '-')}`} className="mt-4 flex-1"><div className="space-y-2 pt-3 lg:pt-0">
                    {card.bullets.map((b) => (
                      <p key={b} className="text-sm flex items-start gap-2 text-white/90">
                        <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" style={{ color: GREEN }} />
                        <span>{b}</span>
                      </p>
                    ))}
                  </div></MobileCollapse>
                  <Button onClick={card.onClick} variant="outline" className="mt-5 rounded-xl font-bold gap-2 hover:bg-transparent" style={{ borderColor: AMBER, color: AMBER_BRIGHT, borderWidth: 2, background: 'transparent' }}>
                    {card.cta} <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* What you can manage / What HTP does not do yet */}
        <section className="border-t" style={{ borderColor: NAVY_BORDER }}>
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 lg:py-20 grid md:grid-cols-2 gap-3 lg:gap-6">
            <div className="h-full rounded-2xl border p-4 lg:rounded-3xl lg:p-6" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
              <h3 className="text-lg font-black text-white mb-3">What you can help manage</h3>
              <MobileCollapse label="what you can help manage" testid="assistants-manage-toggle">
              <ul className="space-y-2 pt-3 text-sm lg:pt-0" style={{ color: TEXT_MUTED }}>
                {[
                  'Load entry and edits (with permission)',
                  'Expenses, including the Fuel category',
                  'Fuel logs for gallons, MPG, and IFTA-style reporting',
                  'Reports, exports, and weekly closeouts',
                  'Limited settings (with permission)',
                  'Responding to waiting-on-driver work items',
                ].map((t) => (
                  <li key={t} className="flex items-start gap-2"><CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" style={{ color: GREEN }} /> {t}</li>
                ))}
              </ul>
              </MobileCollapse>
            </div>
            <div className="h-full rounded-2xl lg:rounded-3xl border p-4 lg:p-6" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
              <h3 className="text-lg font-black text-white mb-3">What HaulTrackerPro does NOT do</h3>
              <ul className="space-y-2 text-sm" style={{ color: TEXT_MUTED }}>
                {[
                  'Process service payments between drivers and assistants or agencies',
                  'Guarantee clients, customers, or income',
                  'Run a public marketplace where anyone can hire anyone',
                  'Grant assistant or agency access without explicit driver approval',
                  'Allow assistants to manage drivers who have not approved them',
                  'Pay, hold, transfer, verify, or guarantee any settlement amount — settlement statements are recordkeeping only',
                ].map((t) => (
                  <li key={t} className="flex items-start gap-2"><span className="mt-1 h-1.5 w-1.5 rounded-full shrink-0" style={{ background: AMBER }} /> {t}</li>
                ))}
              </ul>
              <p className="mt-4 text-xs" style={{ color: TEXT_DIM }}>
                Agency software subscriptions are already live and billed through Stripe. Only service payments between drivers and assistants or agencies remain outside HaulTrackerPro.
              </p>
            </div>

          </div>
        </section>

        {/* FAQ */}
        <section className="border-t" style={{ borderColor: NAVY_BORDER }}>
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 lg:py-20">
            <h2 className="text-2xl sm:text-3xl font-black text-white text-center mb-4 lg:mb-8">Common questions</h2>
            <div className="space-y-3">
              {faqs.map((f) => (
                <details key={f.q} className="rounded-2xl border px-4 py-2 lg:p-5" style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER }}>
                  <summary className="flex min-h-11 cursor-pointer items-center text-sm font-bold text-white sm:text-base">{f.q}</summary>
                  <p className="mt-3 text-sm leading-relaxed" style={{ color: TEXT_MUTED }}>{f.a}</p>
                </details>
              ))}
            </div>

            <div className="mt-6 lg:mt-12 text-center">
              <h3 className="text-xl font-black text-white">Ready to start?</h3>
              <p className="mt-2 text-sm" style={{ color: TEXT_MUTED }}>
                Build a back-office service business around real trucking paperwork.
              </p>
              <div className="mt-6 flex flex-col sm:flex-row gap-3 justify-center">
                <Button onClick={handleAgencyCTA} className="rounded-xl font-bold gap-2" style={{ background: AMBER, color: 'hsl(220, 20%, 10%)' }}>
                  <Building2 className="h-4 w-4" /> Create Agency Workspace
                </Button>
                <Button onClick={handleAssistantCTA} variant="outline" className="rounded-xl font-bold gap-2 hover:bg-transparent" style={{ borderColor: AMBER, color: AMBER_BRIGHT, borderWidth: 2, background: 'transparent' }}>
                  <Users className="h-4 w-4" /> {assistantCtaLabel}
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <MarketingFooter />
    </div>
  );
}
