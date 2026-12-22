import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, ArrowRight, Building2, CreditCard, ClipboardList, Users,
  FileSignature, BarChart3, ShieldCheck, Truck, CheckCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import SEOHead from '@/components/SEOHead';
import { buildBreadcrumbSchema } from '@/lib/breadcrumbSchema';

const steps = [
  { num: '01', icon: Building2, title: 'Add the recruiter workspace and complete your profile', desc: 'Add the recruiter workspace to your account and provide the canonical standard-posting fields: recruiter name, company name, a valid recruiter email, a valid company phone, and company type. A valid company phone is required for a listing to show to drivers and the public. A company website is optional: leave it blank if your company has no website, it does not block posting. A DOT or MC number is required only when your company type is Carrier / Motor Carrier — third-party recruiters, staffing agencies, and independent recruiters do not need DOT or MC for standard posting.' },
  { num: '02', icon: ShieldCheck, title: 'Accept posting terms and unlock standard posting', desc: 'Once those profile fields are complete, the current posting terms are accepted, and your account is not suspended, standard posting is unlocked. No admin approval, no verification gate, and no paid plan are required.' },
  { num: '03', icon: ShieldCheck, title: 'Optionally request Verified Recruiter badge review', desc: 'The Verified Recruiter badge is a separate trust-display process and does not gate standard posting. Pending or rejected badge review does not by itself disable your standard posting.' },
  { num: '04', icon: ClipboardList, title: 'Post a structured opportunity (or use Quick Post)', desc: 'Recruiter Standard keeps 1 active opportunity at a time with unlimited drafts; Starter allows 5 active, Growth 15, and Fleet 25 for existing or included Fleet access. Capture pay model, CPM/percentage/flat, deductions, deadhead, escrow, home time, equipment, sign-on. To save typing, tap Post Opportunity and use Quick Post: paste or forward an existing job post, recruiter pitch, or rate sheet and the built-in extractor fills the structured fields. You review and edit every extracted field, and nothing publishes until the essentials are complete (see Quick Post below). Clear structure means drivers can compare you on real numbers. Unsaved form work is kept as a recovery copy on your device, tied to your recruiter workspace, and expires after 7 days; saving a live listing as a draft asks you to confirm first because it unpublishes the listing. Publishing goes live right away; there is no approval wait.' },
  { num: '05', icon: Users, title: 'Manage your applicant pipeline', desc: 'Each driver application lands in your dashboard with the profile details the driver submitted. Private phone and email are revealed only after the driver approves your contact request. Move applicants through the recruiter-controlled stages available in the dashboard.' },
  { num: '06', icon: CreditCard, title: 'Upgrade for premium tools when needed', desc: 'Standard posting is always available to complete, active recruiter workspaces. Starter ($19) adds 5 active listings, applicant status history, basic referral tracking, carrier settlement issuance, and 2 team seats including owner. Growth ($49) and Fleet add premium visibility eligibility, reports, contract tools, full referral tracking, and analytics; do not expect those Growth/Fleet tools on Starter. Recruiter reports (PDF + CSV), contract-management, and rule-based risk checks are Growth/Fleet tools. Fleet ($149) remains preview-only for new standalone subscriptions. Team seats including the owner are Standard 1, Starter 2, Growth 5, and Fleet 15. Agency-included recruiting access does not add recruiter team seats. Invite-only dispatcher, safety, and view-only staff permissions are separate company Dispatch access. Billing is handled by Stripe — the Stripe portal is the source of truth for your account-specific billing status and effective dates.' },
  { num: '07', icon: BarChart3, title: 'Use Growth/Fleet reports and rule-based contract-management tools', desc: "Growth and Fleet add the recruiter contract-management dashboard, contract upload/management interface, and rule-based risk checks. Universal driver protections — contract review, approve/reject/request changes, optional in-app signature, and the hired-status protection that requires driver approval before hiring — apply regardless of the recruiter's plan. Not legal advice." },
  { num: '08', icon: ClipboardList, title: 'Issue settlement statements on a standalone paid plan', desc: 'Carrier-issued settlements require an active standalone paid recruiter/carrier entitlement plus an active carrier↔driver relationship the driver has accepted. An agency-included recruiter entitlement is a recruiting entitlement only and does not grant carrier-issued settlement authority. Once a relationship is accepted you can prepare, finalize, void, or correct statements the driver can view and reconcile. Recordkeeping only — HaulTrackerPro does not process payroll, pay drivers, or guarantee any settlement amount.' },


];

const businessStarterSteps = [
  { title: 'Prepare your business', detail: 'Choose Independent Recruiter, Third-Party Recruiting Company, or Staffing Agency when appropriate. Check applicable state or local business and recruiting requirements. An account on HaulTrackerPro is not a business license.' },
  { title: 'Obtain carrier authorization', detail: 'Find a legitimate carrier needing drivers. Arrange an authorized hiring request and written agreement on recruiting fees and payment outside HaulTrackerPro. Existing recruiter contract tools apply to driver-facing contracts, not carrier-client service agreements.' },
  { title: 'Post a real opportunity', detail: 'Complete your recruiter profile and accept the current posting terms. The free tier has 1 active listing at a time and unlimited drafts; paid tiers increase active limits.' },
  { title: 'Manage driver applications', detail: 'Review applicants inside your pipeline. Request contact information through the consent-based workflow. Do not disclose private driver contact details without permission.' },
  { title: 'Coordinate placements and external payment', detail: 'The carrier makes its hiring decision. Carrier-client invoicing, commissions, and actual payment take place outside the platform; dedicated carrier-client CRM and commission management are not yet available.' },
];

const tips = [
  'Be specific about pay — drivers convert better on transparent CPM, deductions, and home-time than on vague "up to $X" claims.',
  'Respond fast. Response time is one of the biggest drivers of conversion across the pipeline.',
  'Use Growth/Fleet contract-management and rule-based risk checks for any lease, escrow, or non-standard agreement. They make terms easier to review and reduce back-and-forth. (Not legal advice.)',
  'Pause or close listings that are full instead of leaving them stale — only active listings count toward your plan limit, and drafts are always unlimited.',
];

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: 'Recruiter User Guide | HaulTrackerPro',
  description: 'How recruiters add the recruiter workspace, complete their profile to unlock standard posting, optionally request Verified Recruiter badge review, manage applicants, and use Growth/Fleet contract-management with rule-based risk checks on HaulTrackerPro.',
  publisher: { '@type': 'Organization', name: 'HaulTrackerPro', url: 'https://haultrackerpro.com' },
  mainEntityOfPage: 'https://haultrackerpro.com/recruiter/guide/',
};

export default function RecruiterGuide() {
  const navigate = useNavigate();
  const location = useLocation();
  // Guide anchors (Dec 21, 2026, Bert): the front-page Dispatch and Safety
  // seat cards open /recruiter/guide#dispatch and #safety. This page is
  // lazy-loaded, so scroll to the named section once it has rendered
  // instead of leaving the reader at the top.
  useEffect(() => {
    if (!location.hash) return;
    const id = location.hash.slice(1);
    const raf = requestAnimationFrame(() => {
      document.getElementById(id)?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(raf);
  }, [location.hash]);
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SEOHead
        title="Recruiter User Guide | HaulTrackerPro"
        description="Step-by-step guide for trucking recruiters: add the recruiter workspace, complete your profile to unlock standard posting, request Verified Recruiter badge review separately, manage applicants, and use Growth/Fleet contract-management with rule-based risk checks."
        path="/recruiter/guide"
        jsonLd={[jsonLd, buildBreadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'For Recruiters', path: '/recruiters' }, { name: 'Recruiter Guide', path: '/recruiter/guide' }])]}
      />

      <nav className="sticky top-0 z-40 bg-background/95 backdrop-blur border-b border-border">
        <div className="max-w-4xl mx-auto flex items-center justify-between px-4 py-3">
          <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" />
            <span className="text-sm font-bold">HaulTrackerPro</span>
          </div>
        </div>
      </nav>

      <section className="border-b border-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20 text-center">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary/15 text-primary mb-4">
            <ShieldCheck className="h-3 w-3" /> For Recruiters
          </div>
          <h1 className="text-3xl sm:text-5xl font-black font-heading tracking-tight mb-3">
            Recruiter <span className="text-primary">User Guide</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto">
            From workspace setup to hired driver, with separate company Dispatch and Telegram Mini App guidance.
          </p>
          <p className="mx-auto mt-4 max-w-2xl text-sm text-muted-foreground">
            Signed in, recruiter home answers who is ready to hire and what job needs attention: pipeline numbers and your next hiring action first, then recent job posts, with pipeline stages, setup checklist, company workspace, and plan detail behind one tap, the same on phone and computer. On a phone, one bottom bar, Home, Dispatch, Postings, Applicants with a red badge for new driver requests, and More, does all the moving around. The badge is there even when you open Postings, Applicants, or Reports first, and it updates as requests arrive and as you handle them.
          </p>
        </div>
      </section>

      <section id="business-starter" className="border-b border-border bg-muted/30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <h2 className="text-2xl sm:text-3xl font-black font-heading mb-3">Start an independent trucking recruiting business</h2>
          <p className="text-sm sm:text-base text-muted-foreground mb-7">
            You do not need to own trucks to use an Independent Recruiter workspace. Follow these steps, and note which business operations still happen outside HaulTrackerPro.
          </p>
          <ol className="space-y-3">
            {businessStarterSteps.map((step, index) => (
              <li key={step.title} className="rounded-xl border border-border bg-card p-4 sm:p-5 flex gap-4">
                <span className="text-primary font-bold shrink-0">{index + 1}.</span>
                <div>
                  <h3 className="font-bold mb-1">{step.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-sm text-muted-foreground mt-5">
            A recruiter workspace does not guarantee carrier clients, placements, income, or compliance with local requirements.
          </p>
        </div>
      </section>

      <section className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-10">The 8-step flow</h2>
        <div className="space-y-4">
          {steps.map((s) => (
            <Card key={s.num} className="shadow-card border-border">
              <CardContent className="p-5 flex gap-4">
                <div className="shrink-0 h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <s.icon className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <span className="text-xs font-bold text-primary tracking-wider">STEP {s.num}</span>
                  <h3 className="text-base font-bold font-heading mt-0.5 mb-1">{s.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      <section id="dispatch" className="scroll-mt-20 border-t border-border bg-muted/20" aria-labelledby="dispatch-guide-heading">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="flex items-center gap-2 mb-3">
            <Truck className="h-6 w-6 text-primary" aria-hidden="true" />
            <h2 id="dispatch-guide-heading" className="text-2xl sm:text-3xl font-black font-heading">Company Dispatch and Telegram Mini App</h2>
          </div>
          <p className="text-sm sm:text-base text-muted-foreground mb-6">
            Recruiting opportunities and Dispatch loads are different workflows. Posting a job does not assign a load. Dispatch is for an authorized company workspace with drivers who accept a company connection.
          </p>
          <h3 className="text-lg font-bold font-heading mb-3">Set up first</h3>
          <ol className="list-decimal pl-5 space-y-4 text-sm sm:text-base text-foreground/90">
            <li><strong>Everyone needs a HaulTrackerPro account and role first.</strong> The driver needs a Driver account and the dispatcher needs a dispatcher role in your company workspace before any group load will work. Dispatcher and safety staff roles are invite-only: a company owner or admin invites them, and each person only sees the doors granted to them. The active company owner needs no invite: Dispatch and Safety are included in the owner account.</li>
            <li><strong>Open your company Dispatch workspace.</strong> The owner opens Dispatch from Switch Workspace, the recruiter workspace, or the website Dispatch page; the owner Safety Workspace door is on Switch Workspace too, and both are labelled Included for the active company owner. Staff require company-granted load viewing, creation or status-update permissions for their assigned actions. Connecting a driver for Dispatch requires an active or trialing standalone paid Recruiter plan, Starter, Growth, or Fleet, when the connection request is sent and when the driver accepts. Recruiter Standard and agency-included recruiting access do not by themselves allow a new Dispatch driver connection, and there is no free one-driver Dispatch proof. Dispatchers are never charged personally.</li>{/* trial-allowlist: subscription status name, not trial copy */}
            <li><strong>Connect the driver first.</strong> The company owner uses Connect drivers to invite an existing or new HaulTrackerPro driver by account email. The verified driver reviews and accepts the request under Driver Company Connections. This is separate from a recruiter job application.</li>
            <li><strong>Link your personal Telegram first, exact buttons.</strong> Sign in at haultrackerpro.com and open your Recruiter workspace (if you land in the Driver workspace, use Switch Workspace and pick the recruiter side first). On a phone, tap <strong>More</strong> at the bottom, then tap <strong>Settings</strong>; on a computer, click <strong>Settings</strong> in the left menu. On the Recruiter Settings page, scroll to the card titled <strong>Telegram</strong> (it shows <strong>Not connected</strong>) and tap <strong>Connect Telegram</strong>. Telegram opens to the @HaulTrackerBot private chat with a one-time secure link already filled in; tap <strong>Start</strong> at the bottom of that bot chat, type nothing else, and do not use a group chat for this step. Go back to Recruiter Settings: the Telegram card should show <strong>Connected</strong> with the connected date; if it still says <strong>Waiting for Telegram confirmation</strong>, tap <strong>Refresh status</strong>. If Telegram did not open, tap <strong>Try Telegram Again</strong> and repeat; each tap makes a fresh one-time link, so always use the newest one. This links your personal Telegram to your HaulTrackerPro login for recruiter message alerts (the first alert never carries the driver message or contact details; open the inbox to read and reply). Drivers link the same way from Driver Settings; one bot, @HaulTrackerBot, serves both, and the workspace you are in decides what you see. Personal linking is separate from Dispatch group binding below: adding the bot to a group alone links nothing and grants nothing.</li>
            <li><strong>Bind the Telegram group to the driver.</strong> Use the Dispatch Telegram group setup in your recruiter workspace: add @HaulTrackerBot to the chosen group, make the bot a group admin with the Pin Messages permission (pinning the Active Load card needs it), generate a one-time connection command, and send it from your linked Telegram account within 15 minutes. The group must be bound to that driver. Simply adding the bot never grants group members permission to dispatch loads, so group members Dispatch permissions do not come from group membership alone.</li>
            <li><strong>Open Dispatch inside Telegram.</strong> Link your personal Telegram identity with HaulTrackerPro. In a private chat with @HaulTrackerBot, use <code>/start dispatch</code> to open the signed Mini App. Mini App self-signup is driver or recruiter only; email signup confirms email first, then sign in with email and password. Google sign-in is available in the Mini App: it opens in your phone browser because Google blocks sign-in inside Telegram; finish there, return to the Mini App, and confirm your email to sign in and link your Telegram account automatically. For invite access, use the exact email on your invitation. Dispatcher, safety, assistant, and agency access is invite-only; paste the full invite link or sign in with the exact invited email. Joining a Telegram group grants nothing, and some recruiter surfaces open the website. The website and Mini App share load records, but do not share a browser sign-in session automatically. If tapping Open Inbox shows Connection needs attention and says this Telegram account is connected to a different HaulTracker account, read the email on that screen: it is the account signed in inside Telegram, never the connected account email. Tap Sign out and use the connected account, then sign in with the HaulTracker account that linked Telegram and received the alert; you land back on the same inbox and thread. Do not create a new account and do not disconnect or relink Telegram to fix this: website and Mini App sessions are separate, and relinking would move alerts to the wrong account. If the email shown is already the connected account and it still says not connected, stop, screenshot that exact screen, and send it through Send Feedback or support; do not relink.</li>
          </ol>

          <h3 className="text-lg font-bold font-heading mt-8 mb-3">How a group load runs, start to finish</h3>
          <ol className="list-decimal pl-5 space-y-4 text-sm sm:text-base text-foreground/90">
            <li><strong>Dispatcher and safety staff: connect your own Telegram.</strong> There is no separate Dispatch or Safety Settings Telegram card. The company owner or recruiter links from Recruiter Settings above. Invited dispatcher and safety staff first accept the invite with the exact invited email (or the full invite link), then open the private @HaulTrackerBot chat, send <code>/start dispatch</code>, and sign in inside the Mini App with that same invited account; signing in inside Telegram links your Telegram account automatically, and <strong>Try linking again</strong> appears only if linking needs another tap. Your seat and permissions come from the company grant, never from Telegram or group membership. Conversation bot alerts reach staff only with granted conversation access and name only the job, never the driver; load work and group alerts stay in the bound driver group. If tapping Open Inbox shows Connection needs attention and says this Telegram account is connected to a different HaulTracker account, read the email on that screen: it is the account signed in inside Telegram, never the connected account email. Tap Sign out and use the connected account, then sign in with the HaulTracker account that linked Telegram and received the alert; you land back on the same inbox and thread. Do not create a new account and do not disconnect or relink Telegram to fix this: website and Mini App sessions are separate, and relinking would move alerts to the wrong account. If the email shown is already the connected account and it still says not connected, stop, screenshot that exact screen, and send it through Send Feedback or support; do not relink.</li>
            <li><strong>Drop the load in the group.</strong> Link personal Telegram identities first. The dispatcher posts a strongly signalled load in the bound group; <code>/load</code> is optional. Telegram privacy mode can hide ordinary group messages from the bot unless a group admin turns privacy mode off, so use <code>/load</code> or the clear load format if a dropped load is ignored.</li>
            <li><strong>Review, then Confirm.</strong> The bot shows a review card first. Nothing reaches the driver until an authorized dispatcher taps Confirm. The same load record then shows on the website, in the Mini App, and on the driver board.</li>
            <li><strong>The Active Load card is pinned.</strong> After Confirm, the bot posts the Active Load card and pins it in the group, so the current load is always at the top. Send <code>/status</code> in the bound driver group to refresh the existing pinned Active Load card. The bot edits that same card in place and updates its Checked time; it does not post a duplicate card while that pinned card can be edited, and it replies visibly: "Status updated. The pinned Active Load card is refreshed." If the card for the current load is not pinned yet, the bot edits that same card in place and pins it. A replacement Active Load card posts only when there is no pinned or current-load card it can edit, or the edit fails; then it pins the replacement and replies visibly: "Status updated. A new Active Load card is posted and pinned." If it cannot pin that replacement, the reply says it is posted but not pinned instead. If there is no active load, it replies, "Status checked. No active load in this group right now." If it cannot pin or refresh the card, the reply says so. Typing &quot;arrived&quot; is not a refresh: it records Arrived Pickup. Typing &quot;arrived delivery&quot; records Arrived Delivery.</li>
            <li><strong>The driver taps Accept or Reject.</strong> The driver answers on the card. If the plan changes, the dispatcher uses Cancel Load. There is no Undo button; Cancel Load is how a load is called off, and the driver sees the cancellation in their own account.</li>
            <li><strong>Status buttons carry the load.</strong> The driver taps En Route, Arrived Pickup, Loaded, Arrived Delivery, then Delivered. BOL and POD photos can be posted right in the group, and Upload POD is on the card for proof of delivery.</li>
            <li><strong>Reminders keep everyone honest.</strong> Reminders cover a load waiting for Accept, pickup approaching, delivery overdue, and missing POD. Nothing is auto-completed or cancelled.</li>
            <li><strong>Private money stays private.</strong> The driver&apos;s pay and personal money never post to the group. Safety staff can view loads, update status, confirm delivery, cancel a load, get alerts, and write fleet records, but the Safety preset does not grant dispatching or settlement access and agreed pay is not shown. Reports and team access are separate permissions not added by the Safety preset; if the owner separately grants them, that separate grant controls. View-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset.</li>
          </ol>
          <p className="mt-5 text-sm text-muted-foreground">A completed older group update may have no confirmed actual delivery date. The driver interface labels this clearly, and reports use the scheduled delivery or pickup date until a confirmed date exists. Drivers do not need company staff or Telegram bot access to view assigned loads. Unfinished and cancelled loads are excluded from completed earnings.</p>

          <h3 className="text-lg font-bold font-heading mt-8 mb-3">Your dispatch numbers</h3>
          <p className="text-sm sm:text-base text-foreground/90">Dispatchers can see their own company data: lane history, deadhead, appointment risk, and a 7-day scorecard. These views come from your own loads only, not from other companies.</p>

          <h3 className="text-lg font-bold font-heading mt-8 mb-3">Ask the bot privately</h3>
          <p className="text-sm sm:text-base text-foreground/90">In a private chat with the bot, a recruiter can ask things like &quot;where is Tony in process&quot; (application status, not live location) or &quot;did Tony sign&quot;, say &quot;message Tony: ...&quot;, or say &quot;call Tony&quot;. Message shows a confirmation card first; Cancel sends nothing. A Call button appears only when the driver has released their phone number, consented to calls, and has not opted out. The phone number is not printed in chat, the attempt is logged, and private questions stay in the private chat, not in the group. In a private chat, /status checks workspace access; in the bound driver group, /status refreshes the pinned Active Load card.</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="min-h-11"><Link to="/dispatch">Open authorized Dispatch <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild variant="outline" className="min-h-11"><Link to="/recruiter/faq">Dispatch and Telegram FAQ</Link></Button>
          </div>
        </div>
      </section>


      <section id="safety" className="scroll-mt-20 border-t border-border" aria-labelledby="safety-guide-heading">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="h-6 w-6 text-primary" aria-hidden="true" />
            <h2 id="safety-guide-heading" className="text-2xl sm:text-3xl font-black font-heading">Company Safety workspace</h2>
          </div>
          <p className="text-sm sm:text-base text-muted-foreground mb-6">
            Safety is the watch-and-follow-up seat for an authorized company workspace. It is invite-only for staff: a company owner or admin invites safety staff, and the active company owner opens Safety from Switch Workspace with no invite. There is no standalone Safety signup.
          </p>
          <ol className="list-decimal pl-5 space-y-4 text-sm sm:text-base text-foreground/90">
            <li><strong>Alerts first.</strong> Safety opens on alerts with driver expiry dates right below, so expirations are followed up before they cost money. Expiry dates and status only are shown.</li>
            <li><strong>Watch active loads.</strong> Safety staff can view loads, update load status, confirm delivery, and cancel a load, and write fleet records.</li>
            <li><strong>Pay stays out of Safety.</strong> The Safety preset does not grant dispatching or settlement access, and agreed pay is not shown or edited there. Reports and team access are separate permissions not added by the Safety preset; if the owner separately grants them, that separate grant controls.</li>
            <li><strong>Sign in with the invited account.</strong> Use the exact email on your invitation, or the full invite link. Joining a Telegram group grants nothing.</li>
            <li><strong>Connect Telegram as safety staff.</strong> There is no Safety Settings Telegram card. After accepting your invite, open the private @HaulTrackerBot chat, send <code>/start dispatch</code>, and sign in inside the Mini App with the exact invited account; signing in inside Telegram links your Telegram automatically (tap <strong>Try linking again</strong> only if shown). The active company owner instead links from Recruiter Settings: More, then Settings on a phone, Telegram card, <strong>Connect Telegram</strong>, then <strong>Start</strong> in the @HaulTrackerBot private chat. If tapping Open Inbox shows Connection needs attention and says this Telegram account is connected to a different HaulTracker account, read the email on that screen: it is the account signed in inside Telegram, never the connected account email. Tap Sign out and use the connected account, then sign in with the HaulTracker account that linked Telegram and received the alert; you land back on the same inbox and thread. Do not create a new account and do not disconnect or relink Telegram to fix this: website and Mini App sessions are separate, and relinking would move alerts to the wrong account. If the email shown is already the connected account and it still says not connected, stop, screenshot that exact screen, and send it through Send Feedback or support; do not relink.</li>
          </ol>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button asChild className="min-h-11"><Link to="/auth?mode=login&next=%2Fsafety">Safety sign in <ArrowRight className="ml-2 h-4 w-4" /></Link></Button>
            <Button asChild variant="outline" className="min-h-11"><Link to="/recruiter/guide#dispatch">How Dispatch works</Link></Button>
          </div>
        </div>
      </section>

      <section id="company-connections" className="scroll-mt-20 border-t border-border" aria-labelledby="company-connections-heading">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <h2 id="company-connections-heading" className="text-2xl sm:text-3xl font-black font-heading mb-3">Company Connections, staff roles, and disconnects</h2>
          <ol className="list-decimal pl-5 space-y-4 text-sm sm:text-base text-foreground/90">
            <li><strong>Invite by account email.</strong> The company owner invites the driver. The driver reviews the request in Company Connections and accepts or declines. No acceptance means no assigned loads.</li>
            <li><strong>Use the right staff seat.</strong> Dispatcher staff assign and confirm loads only with granted permissions. Safety staff can view loads, update status, confirm delivery, cancel a load, get alerts, and write fleet records, but the Safety preset does not grant dispatching or settlement access and agreed pay is not shown. Reports and team access are separate permissions not added by the Safety preset; if the owner separately grants them, that separate grant controls. View-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset. Staff roles are invite-only. The active company owner is not staff and needs no invite: Dispatch and Safety open for the owner from Switch Workspace.</li>
            <li><strong>Respect the privacy line.</strong> Authorized dispatchers see company loads, routes, mileage, and agreed pay. The driver personal loads, expenses, tax records, account, and private money stay private.</li>
            <li><strong>Disconnect cleanly.</strong> Either side ending the connection stops new company access. Existing load and settlement records remain available to the people who already had a right to them; disconnecting is not record deletion.</li>
            <li><strong>Rate only real work.</strong> A company that actually worked with the driver may rate the Driver Report Card categories with a factual basis. The driver sees the rating, can dispute factual errors, and controls sharing. There is no secret blacklist or ranking.</li>
          </ol>
        </div>
      </section>

      <section id="quick-post" className="scroll-mt-20 border-t border-border" aria-labelledby="quick-post-heading">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <h2 id="quick-post-heading" className="text-2xl sm:text-3xl font-black font-heading mb-3">Quick Post: post a job in minutes</h2>
          <p className="text-sm sm:text-base text-muted-foreground mb-6">
            Tap <strong>Post Opportunity</strong>, then paste or forward the job post you already have. The built-in extractor fills the structured fields and you review every field before anything goes live. If you send a screenshot with job text in its caption, the bot reads the caption. A bare screenshot starts a draft and points you to Scan screenshot in the Mini App, where scanning runs on your device and you review the text before extraction. Missing essentials are asked one at a time in the bot. Pay must be exact, not a range. Tap Skip to move to the next question; Skip does not waive an essential. Confirm before publish. Send cancel before publish to cancel the draft; nothing is created or published from a cancelled draft. Pause after publish hides the live post. Screenshot scanning needs readable text, you review extracted text, extraction can fall back or hit caps, and completeness does not verify truth. You can also ask the bot privately, “where is Tony in process”, “did Tony sign”, “message Tony: call me”, or “call Tony”. Message shows a confirmation card before sending, and Cancel sends nothing. Call appears only when the driver released their number, consented to calls, and has not opted out; the phone number is not printed in chat and the attempt is logged.
          </p>
          <ol className="list-decimal pl-5 space-y-4 text-sm sm:text-base text-foreground/90">
            <li><strong>Start from the example and checklist.</strong> Quick Post shows an example post and a checklist of what a complete post needs, so you can copy the shape of a good one.</li>
            <li><strong>Fill the missing essentials.</strong> If anything essential is missing, Quick Post names it: pay, home time, equipment, hiring area, route, and title. Add what is missing right there.</li>
            <li><strong>Watch the post strength.</strong> As you complete fields, the post strength shows how ready the post is. Publishing stays blocked until the essentials are complete, so drivers never see a half-empty listing.</li>
            <li><strong>One post, everywhere it should be.</strong> Once published from a complete workspace, that single post appears on the dashboard, Find Work, Jobs Mini App, public page, and optional channel. You do not post it three times. A valid company phone is required for a listing to show to drivers and the public (a company website is optional). If an active listing is not showing, Manage Opportunities shows a badge naming every exact reason, for example a missing valid company phone, with a button to fix it; once every named reason is fixed, the listing then appears in Find Work, on its public page, and in the signed-in driver list automatically, with no repost needed. Saving one piece while another reason remains will not show it yet. Find Work and each eligible active job page are public, so drivers can browse and share the listing without an account; public sharing is generic and carries no referrer or contact details. Applying, messaging you, and tracked referrals take a free driver account, so every applicant and conversation still lands in your pipeline and inbox, and your phone and email are never shown on the public page.</li>
            <li><strong>Agency and assistant limits.</strong> Agency Starter includes Recruiter Starter recruiting access, Team includes Growth, and Growth/Scale include Fleet recruiting access, without carrier settlement authority or recruiter team seats. Agency member, active-client, and package limits are Starter 2/10/3, Team 5/25/25, Growth 15/100/100, and Scale 25/250/250. Agencies use service packages, a private request link, work queue, and audit log. Assistant permission scopes are separate, revocable, and shown in Driver Control Center.</li>
            <li><strong>Facility Memory warnings.</strong> After Delivered, a driver can rate a facility, add tags and a note, or mark do not send me again. It stays company-private, authorized dispatchers see the warning, and do-not-send-again is a warning, not an automatic block.</li>
          </ol>
          <h3 className="text-lg font-bold font-heading mt-8 mb-3">Preview and trial</h3>
          <p className="text-sm sm:text-base text-foreground/90">Driver Pro, Recruiter Starter, and Agency Starter each offer a preview plus one 7-day no-card trial. Prerequisites: Driver tools on, recruiter profile complete, or agency created first. Recruiter and Agency business trials cannot run at the same time, and the 7 days start at activation, not when you first look at the preview.</p>
        </div>
      </section>

      <section id="conversations" className="scroll-mt-20 border-t border-border" aria-labelledby="conversations-heading">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 id="conversations-heading" className="text-2xl sm:text-3xl font-black font-heading mb-3">Conversations with drivers</h2>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">Open Conversations and use the Recruiter inbox; the Driver inbox is separate if you also drive, and each side shows its own unread count. The summary strip shows unread, open, requested, and total threads. Requested means waiting for acceptance, Active means you can read and reply, and closed or declined threads stay in the closed archive. Search and the status filter find a thread, and Clear filters resets them if nothing matches.</p>
          <p className="text-sm text-muted-foreground leading-relaxed mb-4">Drivers appear under a neutral Driver label until they choose to share more. A conversation never reveals a driver phone number or email by itself; contact details are released only after the driver approves a separate contact request. Report and Block are inside every thread, and the other side is never told who reported them. View-only staff can read granted threads but cannot reply, accept, decline, or close them. Message alerts go only to the people in the conversation: the workspace owner and staff with conversation access on the recruiter side, and the driver on the driver side, never to every bot user. The first recruiter bot alert and the driver bot alert never carry the message itself or any contact details. The driver bot alert names the actual sender, company, and job, for example New message from Tyler at APEX VISION GROUP INC about Otr Dry Van, with an Open Inbox button to that thread; the recruiter bot alert names only the job and never the driver. If tapping Open Inbox shows Connection needs attention and says this Telegram account is connected to a different HaulTracker account, read the email on that screen: it is the account signed in inside Telegram, never the connected account email. Tap Sign out and use the connected account, then sign in with the HaulTracker account that linked Telegram and received the alert; you land back on the same inbox and thread. Do not create a new account and do not disconnect or relink Telegram to fix this: website and Mini App sessions are separate, and relinking would move alerts to the wrong account. If the email shown is already the connected account and it still says not connected, stop, screenshot that exact screen, and send it through Send Feedback or support; do not relink. You open the inbox to read and reply. After a conversation is accepted, driver messages may be delivered in Telegram with their message text to the authorized recruiter who received that first alert, so anything a driver chooses to type into such a message, including contact details they choose to share, can appear there. HaulTrackerPro itself still releases contact details only through the separate driver-approved contact request. Bot alerts need a linked Telegram account, so link Telegram if you want them; the in-app alert and inbox work either way.</p>
          <p className="text-sm text-muted-foreground leading-relaxed">Contract questions work the same way: when a driver uses the Ask about this contract box under the summary, or Ask about this clause under a flagged clause, the question is tagged to that exact contract version or clause and lands in this same inbox. Quick approve, decline, request-change, and sign actions post to the same conversation. HaulTrackerPro does not answer contract questions, and this is not legal advice. Guided Help is separate built-in help, not a conversation with a real driver.</p>
        </div>
      </section>

      <section id="proof-scores" className="scroll-mt-20 border-t border-border" aria-labelledby="proof-scores-heading">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 sm:py-16">
          <h2 id="proof-scores-heading" className="text-2xl sm:text-3xl font-black font-heading mb-3">Proof profiles, driver scores, and creator referrals</h2>
          <p className="text-sm sm:text-base text-muted-foreground mb-6">
            Reviews and scores are free for every verified driver. No paid plan is needed to write, update, or read them. Only a driver with a real verified relationship can review, and reviews are anonymous by default.
          </p>
          <ol className="list-decimal pl-5 space-y-4 text-sm sm:text-base text-foreground/90">
            <li><strong>Recruiter Score and Company Score are separate.</strong> Recruiter Score covers the individual recruiter: honesty of the pitch, communication, and whether pay and home-time promises matched. Company Score covers the company after hire: pay, home time, equipment, dispatch, and respect at 30, 60, and 90 days and after leaving. They are never blended into one number.</li>
            <li><strong>Scores need a real sample.</strong> A score shows only after at least 3 verified driver reviews, always with the review count and date range. Below that, the profile honestly says not enough verified driver reviews yet. No score is invented.</li>
            <li><strong>Recruiter Proof owner flow.</strong> Recruiter proof is separate from dispatcher proof. Set the publish page name, choose sections, save, and copy the private share link when it is shown once. Keep it private until you choose to share or publish.</li>
            <li><strong>Dispatcher Proof Profile.</strong> Dispatchers get a shareable proof profile built only from real dispatch records and verified driver reviews, with sample sizes and date ranges on every metric. It stays private until the owner shares it, and the owner chooses which sections show. Driver names, pay, and private money never show.</li>
            <li><strong>Dated PDF snapshot and live QR.</strong> Proof profiles export to a clean dated PDF snapshot. It carries a live QR only when a private share link or published public page exists; that QR opens the live profile, which is always the current source of truth. Regenerating or revoking stops the old private share link, and any QR code that encodes that private link, from opening the live profile. It does not unpublish a public page; turn off Publish public page and save to close that. A PDF already downloaded stays readable; only its live QR/link stops working. QR codes are made on your device; your link is never sent to an outside QR service.</li>
            <li><strong>A company cannot erase a driver review.</strong> The recruiter, company, or dispatcher can respond and appeal to moderation, but can never edit, delete, or change a rating. After a response or a claimed resolution, only the driver who wrote the review can update it or mark it resolved. The original stays visible with an updated-by-driver note and date. Only the driver can withdraw their own review; it then leaves every score, its words stop showing, and the company sees only a withdrawn-by-driver marker.</li>
            <li><strong>Driver Report Card belongs to the driver.</strong> Companies that actually worked with a driver can rate five categories: communication, safety, reliability, paperwork, and professionalism. The driver sees every rating, the company that gave it, the date, and the factual basis. There is no secret blacklist and no ranking. A category score shows only after at least 3 eligible verified ratings. The driver can dispute a factually wrong rating; disputed ratings leave the score while under review. Ratings expire from scores after 12 months. Bonus criteria tied to the report card are shown to the driver in plain words before the period starts and locked, with progress tracked and any bonus paid externally. The driver chooses what their share link shows. A dated PDF snapshot carries a live QR only when a private share link or published public page exists. Free for every verified driver.</li>
            <li><strong>Creator referrals.</strong> Creators with an active creator profile and accepted disclosure share bonus-enabled jobs only, using a tracked link or QR code, content kit, and clear disclosure wording. Handle rules apply. Credit requires the driver to apply through the link and consent to credit the creator. Self-referrals, duplicates, and own-company referrals never credit, and one referrer is credited per job. The creator must use the paid-referral disclosure and must never promise income, a hire, or a bonus. Bonus terms are company-set and locked in a snapshot when the credited referral is created. When the company marks a bonus paid externally, the creator/referrer who shared the link confirms receipt or flags it not paid; the referred driver does not confirm payout. HaulTrackerPro tracks the referral; the bonus itself is paid outside the platform by the company that offered it and is never guaranteed.</li>
          </ol>
        </div>
      </section>

      <section className="border-t border-border bg-muted/30">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-8">Tips that move the needle</h2>
          <div className="space-y-3">
            {tips.map((t, i) => (
              <div key={i} className="flex items-start gap-3 p-4 rounded-xl border border-border bg-card shadow-card">
                <CheckCircle className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                <span className="text-sm">{t}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-border">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20 text-center">
          <h2 className="text-2xl sm:text-4xl font-black font-heading mb-3">Ready to start posting?</h2>
          <p className="text-muted-foreground mb-8 max-w-lg mx-auto">
            Add the recruiter workspace to your account. Standard posting unlocks once your profile is complete, posting terms are accepted, and your account is active.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 flex-wrap">
            <Button asChild size="lg" className="rounded-xl font-bold text-base px-10">
              <Link to="/auth?intent=recruiter">Add Recruiter Workspace <ArrowRight className="ml-1 h-4 w-4" /></Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="rounded-xl font-bold text-base px-10">
              <Link to="/recruiter/faq">Recruiter FAQ</Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="rounded-xl font-bold text-base px-10">
              <Link to="/recruiter/features">Recruiter Features</Link>
            </Button>
          </div>
          <p className="text-sm text-muted-foreground mt-6">
            New to HaulTrackerPro?{' '}
            <Link to="/about" className="font-semibold text-primary hover:underline">Learn why we built it</Link>
            {' '}or{' '}
            <Link to="/resources" className="font-semibold text-primary hover:underline">explore the resource hub</Link>.
          </p>
        </div>
      </section>
    </div>
  );
}
