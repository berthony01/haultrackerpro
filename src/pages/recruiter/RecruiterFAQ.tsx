import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Truck, ArrowRight, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import SEOHead from '@/components/SEOHead';
import { buildBreadcrumbSchema } from '@/lib/breadcrumbSchema';

const faqs = [
  {
    q: 'How do I unlock standard recruiter posting?',
    a: 'Add the recruiter workspace to your account and complete the canonical readiness fields — recruiter name, company name, a valid recruiter email, a valid company phone, and company type — then accept the current posting terms. A company website is optional: leave it blank if your company has no website, it does not block posting. A DOT or MC number is required only when your company type is Carrier / Motor Carrier; third-party recruiters, staffing agencies, and independent recruiters do not need DOT or MC for standard posting. Once those fields are complete and your account is not suspended, Recruiter Standard lets you keep 1 active opportunity at a time with unlimited drafts. No admin approval, no verification gate, and no paid plan are required to post a standard opportunity.',
  },
  {
    q: 'Can I paste an existing job post instead of typing the form?',
    a: 'Yes. Tap Post Opportunity and use Quick Post: paste or forward an existing job post, recruiter pitch, or rate sheet and the built-in extractor fills the structured fields. You review and edit every extracted field before publishing. If you send a screenshot with job text in its caption, the bot reads the caption. A bare screenshot starts a draft and points you to Scan screenshot in the Mini App, where scanning runs on your device and you review the text before extraction. Missing essentials are asked one at a time in the bot. Pay must be exact, not a range. Tap Skip to move to the next question; Skip does not waive an essential. Confirm before publish. Send cancel before publish to cancel the draft; nothing is created or published from a cancelled draft. Pause after publish hides the live post. Screenshot scanning needs readable text, you review extracted text, extraction can fall back or hit caps, and completeness does not verify truth. You can also ask the bot privately, “where is Tony in process”, “did Tony sign”, “message Tony: call me”, or “call Tony”. Message shows a confirmation card before sending, and Cancel sends nothing. Call appears only when the driver released their number, consented to calls, and has not opted out; the phone number is not printed in chat and the attempt is logged.',
  },
  {
    q: 'How does Quick Post work?',
    a: 'Web or Mini App: Post Opportunity, paste or Scan screenshot, review scanned text, Extract Fields, fix essentials, review the form, then Submit; nothing saves or publishes before Submit. Bot: paste or forward in private chat, screenshot needs caption text, bare screenshot starts a draft for Mini App scanning, and bot Quick Post needs exactly one eligible recruiter workspace with a complete active profile. Pay must be exact, not a range. Missing essentials are asked one at a time; Skip advances but does not waive an essential. Confirm before publish, cancel before publish, pause after publish. Screenshot needs readable text and extracted-text review. Completeness does not verify truth. Once published from a complete workspace, that one post appears on the dashboard, Find Work, Jobs Mini App, public page, and optional channel. A valid company phone is required for a listing to show to drivers and the public (a company website is optional); if an active listing is not showing, Manage Opportunities names every exact reason, and it appears automatically once every named reason is fixed, with no repost needed. Find Work and each eligible active job page are public, so drivers can browse and share the listing without an account; public sharing is generic with no referrer or contact details, and applying, messaging, and tracked referrals take a free driver account.',
  },
  {
    q: 'Is there a preview or trial for paid plans?',
    a: 'Yes. Driver Pro, Recruiter Starter, and Agency Starter each offer a preview plus one 7-day no-card trial. Prerequisites: Driver tools on, recruiter profile complete, or agency created first. Recruiter and Agency business trials cannot run at the same time, and the 7 days start at activation, not when you first look at the preview.',
  },
  {
    q: 'How does Verified Recruiter badge review work?',
    a: 'The Verified Recruiter badge is a separate trust-display process and does not gate standard posting. HaulTrackerPro reviews eligible recruiter profiles for the badge shown on driver listings. Pending or rejected badge review affects the badge and trust display only — it does not by itself remove your ability to post standard opportunities once your profile is complete and active. You will see your badge review status and any reviewer notes in Recruiter Settings.',
  },

  {
    q: 'What can I post after setup is complete?',
    a: 'Structured opportunities — pay model (CPM, percentage, flat), deductions, deadhead pay, escrow, home time, equipment, sign-on bonuses, and benefits. Pay claims must be truthful and supportable. Opportunity moderation and review remain available to the platform; misleading or vague "up to $X" copy without supporting structure may be flagged or removed.',
  },
  {
    q: 'How are pay numbers shown to drivers?',
    a: 'Drivers see your raw figures plus a HaulTrackerPro Profit Intelligence estimate (gross / deductions / RPM). All values are labeled as estimates based on recruiter-provided data — no guaranteed earnings are claimed on your behalf.',
  },
  {
    q: 'What plans are available and what do they include?',
    a: 'Recruiter Standard is free for complete, active recruiter workspaces and includes 1 active opportunity at a time with unlimited drafts. Starter ($19/mo) allows up to 5 active opportunities and adds applicant status history, a basic referral tracking view, and carrier settlement issuance. Growth ($49/mo) allows up to 15 active opportunities and adds priority-placement eligibility, featured-listing eligibility, recruiter reports (PDF + CSV), the recruiter contract-management dashboard, rule-based contract risk checks, full referral progress tracking, pipeline analytics, and opportunity performance insights. Fleet ($149/mo) allows up to 25 active opportunities for existing or included Fleet access and adds top-placement eligibility and priority support — new standalone Fleet checkout is unavailable, and team seats including the owner are Standard 1, Starter 2, Growth 5, and Fleet 15, while bulk opportunity tools, custom recruiter profile, and a company-level hiring dashboard are coming soon. Drafts are unlimited on every plan. You can change or cancel plans from Recruiter Settings → Billing; the Stripe portal is the source of truth for your account-specific billing status and the effective date of any change you make there.',
  },
  {
    q: 'How are payments processed and is my card data safe?',
    a: 'Billing runs through Stripe. HaulTrackerPro never stores card numbers — only Stripe customer and subscription identifiers. Manage your card and billing history through the in-app billing portal.',
  },
  {
    q: 'What is the difference between a recruiting opportunity and a Dispatch load?',
    a: 'An opportunity is a job listing that drivers can review or apply to. Dispatch creates an actual load assigned to a driver with an accepted company connection. Opening a recruiting workspace does not automatically assign loads, and an agency subscription does not automatically grant another carrier’s Dispatch access. Company owners and authorized staff access Dispatch through their own workspace.',
  },
  {
    q: 'How do I connect drivers and use website Dispatch?',
    a: 'Open Dispatch in your authorized company workspace. The company owner selects Connect drivers and sends a request to the driver’s HaulTracker account email. That driver signs in, reviews the company and accepts in Driver Company Connections. After acceptance, authorized company users can create pending loads for that driver, confirm delivery with an actual date, or cancel a load. The driver views the same loads in their own account. Pending and cancelled loads do not contribute to completed earnings.',
  },
  {
    q: 'How do the Telegram bot, group and Mini App work with Dispatch?',
    a: 'First, the driver and dispatcher each need a HaulTrackerPro account and role; dispatcher and safety roles are invite-only, and each person only sees the doors granted to them. Link your personal Telegram account to HaulTrackerPro with the exact buttons: in your Recruiter workspace tap More then Settings on a phone (Settings in the left menu on a computer), scroll to the Telegram card, tap Connect Telegram, then tap Start in the @HaulTrackerBot private chat. Back in Recruiter Settings the card shows Connected; if it says Waiting for Telegram confirmation, tap Refresh status, and if Telegram did not open, tap Try Telegram Again and use the newest one-time link. The private @HaulTrackerBot command /start dispatch opens the signed Mini App, where self-signup is driver or recruiter only and email signup confirms email before sign-in. Google sign-in is available in the Mini App: it opens in your phone browser because Google blocks sign-in inside Telegram; finish there, return to the Mini App, and confirm your email to sign in and link your Telegram account automatically. For invite access, use the exact email on your invitation. Dispatcher, safety, assistant, and agency access is invite-only by full invite link or exact invited email. Authorized staff use the same Dispatch records as the website, and some recruiter surfaces open the website. Connecting a Telegram group is a separate step: add the bot, make it a group admin with the Pin Messages permission, bind the group to the driver, generate a one-time group connection command in your recruiter workspace, and send it from the linked Telegram identity before the 15-minute expiry. Adding the bot alone does not give group members Dispatch permissions. Drivers do not need the bot to receive assigned loads in their Driver account. A driver bot alert names the actual sender, company, and job, for example: New message from Tyler at APEX VISION GROUP INC about Otr Dry Van. Open your inbox to read and reply. It never carries the message itself or any contact details, and the Open Inbox button under it opens that thread. A recruiter-side alert names only the job and never the driver. If tapping Open Inbox shows Connection needs attention and says this Telegram account is connected to a different HaulTracker account, read the email on that screen: it is the account signed in inside Telegram, never the connected account email. Tap Sign out and use the connected account, then sign in with the HaulTracker account that linked Telegram and received the alert; you land back on the same inbox and thread. Do not create a new account and do not disconnect or relink Telegram to fix this: website and Mini App sessions are separate, and relinking would move alerts to the wrong account. If the email shown is already the connected account and it still says not connected, stop, screenshot that exact screen, and send it through Send Feedback or support; do not relink.',
  },
  {
    q: 'How does a load run in the Telegram group?',
    a: 'The dispatcher drops the load details in the bound group; no command is needed and /load is optional. The bot shows a review card, and nothing reaches the driver until an authorized dispatcher taps Confirm. The bot then posts and pins the Active Load card. The driver taps Accept or Reject, then uses the status buttons: En Route, Arrived Pickup, Loaded, Arrived Delivery, Delivered, and Upload POD. BOL and POD photos can be posted in the group. Send /status in the bound driver group to refresh the existing pinned Active Load card. The bot edits that same card in place and updates its Checked time; it does not post a duplicate card while that pinned card can be edited, and it replies visibly: "Status updated. The pinned Active Load card is refreshed." If the card for the current load is not pinned yet, the bot edits that same card in place and pins it. A replacement Active Load card posts only when there is no pinned or current-load card it can edit, or the edit fails; then it pins the replacement and replies visibly: "Status updated. A new Active Load card is posted and pinned." If it cannot pin that replacement, the reply says it is posted but not pinned instead. If there is no active load, it replies, "Status checked. No active load in this group right now." If it cannot pin or refresh the card, the reply says so. Typing "arrived" is not a refresh: it records Arrived Pickup. Typing "arrived delivery" records Arrived Delivery. Reminders cover a load waiting for Accept, pickup approaching, delivery overdue, and missing POD. Nothing is auto-completed or cancelled. To call a load off, the dispatcher uses Cancel Load; there is no Undo button. The driver\'s private money never posts to the group, and safety can view loads, update status, and get alerts, but cannot dispatch or see/edit pay or settlements; view-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset.',
  },
  {
    q: 'Can I ask the bot about a driver, or call them?',
    a: 'In a private chat with the bot, a recruiter can ask things like "where is Tony in process" (application status, not live location) or "did Tony sign", say "message Tony: ...", or say "call Tony". Message shows a confirmation card first; Cancel sends nothing. A Call button appears only when the driver has released their phone number, consented to calls, and has not opted out. The phone number is not printed in chat and the attempt is logged. In a private chat, /status checks workspace access; in the bound driver group, /status refreshes the pinned Active Load card.',
  },
  {
    q: 'What dispatch numbers can I see?',
    a: 'Dispatchers can see their own company data: lane history, deadhead, appointment risk, and a 7-day scorecard. These views come from your own loads only.',
  },
  {
    q: 'Can I issue settlement statements to drivers?',
    a: 'Yes, with an active STANDALONE paid recruiter subscription plus an active carrier↔driver relationship the driver has accepted. An agency-included recruiter entitlement is a recruiting entitlement only and does not grant carrier-issued settlements. Once a driver accepts your carrier-to-driver relationship invitation, you can prepare a settlement statement with line items, finalize it, void it, or supersede it with a correction, and the driver can view and reconcile the finalized statement. This is recordkeeping only — HaulTrackerPro does not process payroll, send ACH or direct deposit, or pay, hold, transfer, verify, or guarantee any settlement amount, and payment happens outside the platform.',
  },
  {
    q: 'When and how do I get a driver\'s contact info?',
    a: 'When a driver applies to your opportunity, you receive the profile details the driver submitted. The driver\'s private phone number and email are disclosed only after the driver approves a separate contact request. Contact only the drivers who applied to your specific listing — scraping or contacting other recruiters\' applicants is prohibited.',
  },
  {
    q: 'Can I message drivers in-app?',
    a: 'Yes. Open Conversations and use the Recruiter inbox; the Driver inbox is separate if you also drive, and each side shows its own unread count, plus unread, open, requested, and total counts. Requested means waiting for acceptance, Active means you can reply, and closed threads stay in the archive. Drivers appear under a neutral Driver label, contact details are released only after the driver approves a separate contact request, and Report and Block are inside every thread. View-only staff can read granted threads but cannot reply. The Telegram Mini App also provides a permitted recruiter inbox. Guided Help is separate built-in help, not a conversation with a real driver.',
  },
  {
    q: 'Can drivers refer other drivers to my opportunities?',
    a: 'Yes. Drivers can refer another driver to one of your opportunities, and you\'ll see each referral in your recruiter dashboard. You can move referrals through new, contacted, interviewed, hired, waiting-period started or completed, eligible for bonus, and closed not hired. Mark paid externally only from eligible after you fulfilled your referral terms outside the platform.',
  },
  {
    q: 'Does HaulTrackerPro handle referral payments?',
    a: 'No. HaulTrackerPro tracks referral progress only — it does not process, hold, or guarantee referral payments. Referral bonuses, if you offer them, are paid externally by you to the referring driver according to your own terms.',
  },
  {
    q: 'How do I set my referral terms?',
    a: 'In Recruiter Settings → Referral Terms, you can define your bonus amount, when a bonus may be paid externally (for example, after hire or after 30 days), and any conditions. Referring drivers see your terms before sending a referral, so expectations are clear up front.',
  },
  {
    q: 'How do contract workflow tools work?',
    a: "Universal driver contract workflow protections — viewing the contract sent by a recruiter, approving, requesting changes, rejecting, recording an optional in-app signature, and the hired-state protection that prevents recruiters from marking a driver hired until the driver approves the current contract — are available on every driver plan and do not depend on a paid recruiter plan. Growth and Fleet recruiter plans add the recruiter contract-management dashboard, contract upload/management interface, and rule-based contract risk checks that surfaces plain-English risk flags. When a driver asks a question in the Ask about this contract box under the summary, or Ask about this clause under a flagged clause, it is tagged to that exact contract version or clause and lands in the same private conversation in your Recruiter inbox, with quick approve, decline, request-change, and sign actions posted to that thread. HaulTrackerPro does not answer contract questions. These tools are designed to make the workflow clearer — they are not legal advice.",
  },
  {
    q: 'Is the in-app signature legally binding?',
    a: 'It is a platform-generated record of consent — typed name, timestamp, IP, user agent, contract version ID, and audit metadata. It is not represented as a qualified or advanced electronic signature, and is not DocuSign-equivalent. Enforceability depends on jurisdiction and contract type; consult an attorney for high-stakes agreements.',
  },
  {
    q: 'How do proof profiles, verified reviews, and scores work?',
    a: 'Reviews and scores are free for every verified driver. Recruiter Score and Company Score are separate and show only after at least 3 verified reviews, with count and date range. Dispatcher and recruiter proof profiles stay private until shared. A dated PDF snapshot carries a live QR only when a private share link or published public page exists. Regenerating or revoking stops the old private link and QR codes encoding it; it does not unpublish a public page, and a downloaded PDF stays readable. You can respond and appeal a review, but cannot edit, delete, or withdraw it. Only the driver can update, mark resolved, or withdraw it; withdrawal is final and moderation can hide rule-breaking reviews.',
  },
  {
    q: 'How do creator referrals work?',
    a: 'A creator shares a bonus-enabled job with a tracked link or QR, a content kit, and paid-referral disclosure. Credit requires the driver to apply through the link and consent. Self-referrals do not count. Bonus terms are company-set, locked when the credited referral is created, and paid externally. The creator must never promise income, a hire, or a bonus. When you mark a bonus paid, the creator/referrer confirms receipt or flags it not paid; the referred driver does not confirm payout.',
  },
  {
    q: 'What is the Driver Report Card?',
    a: 'It belongs to the driver and is free. A company that actually worked with the driver can rate communication, safety, reliability, paperwork, and professionalism with a factual basis. The driver sees every rating and who gave it, can dispute factual errors, and controls sharing, dated PDF snapshot, and live QR when a share link or public page exists. Scores need at least 3 eligible verified ratings, ratings expire from scores after 12 months, bonus criteria are shown before the period and locked, and there is no secret blacklist or ranking.',
  },
  {
    q: 'What can dispatcher, safety, and view-only staff do?',
    a: 'Staff roles are invite-only and permission-based. Dispatcher staff assign and confirm loads for connected drivers only with granted permissions. Safety staff can view loads, update status, confirm delivery, cancel a load, get alerts, and write fleet records, but the Safety preset does not grant dispatching or settlement access and agreed pay is not shown. Reports and team access are separate permissions not added by the Safety preset; if the owner separately grants them, that separate grant controls. View-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset. Team seats including the owner are Standard 1, Starter 2, Growth 5, and Fleet 15; agency-included recruiting access does not add seats. Dispatch staff permissions are separate.',
  },
  {
    q: 'What happens if I am suspended?',
    a: 'Active listings are paused and you cannot post new ones. You will see reviewer notes in Recruiter Settings. Contact support@haultrackerpro.com to appeal or correct the issue.',
  },
  {
    q: 'Can I get a refund?',
    a: 'HaulTrackerPro does not refund partial billing periods unless required by law. You can cancel at any time and keep access until the end of the period you paid for.',
  },
];

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
};

export default function RecruiterFAQ() {
  const navigate = useNavigate();
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SEOHead
        title="Recruiter FAQ | HaulTrackerPro"
        description="Answers for recruiters: unlocking standard posting after profile completion, separate Verified Recruiter badge review, billing, applicants, and contract workflow tools on HaulTrackerPro."
        path="/recruiter/faq"
        jsonLd={[jsonLd, buildBreadcrumbSchema([{ name: 'Home', path: '/' }, { name: 'For Recruiters', path: '/recruiters' }, { name: 'Recruiter FAQ', path: '/recruiter/faq' }])]}
      />
      <nav className="sticky top-0 z-40 bg-background/95 backdrop-blur border-b border-border">
        <div className="max-w-3xl mx-auto flex items-center justify-between px-4 py-3">
          <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-primary" />
            <span className="text-sm font-bold">HaulTrackerPro</span>
          </div>
        </div>
      </nav>

      <main className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <header>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-primary/15 text-primary mb-3">
            <ShieldCheck className="h-3 w-3" /> For Recruiters
          </div>
          <h1 className="text-3xl sm:text-4xl font-black font-heading tracking-tight">Recruiter FAQ</h1>
          <p className="mt-3 text-sm text-muted-foreground max-w-xl">
            Everything you need to know about verification, posting, billing, applicants, and contract workflow tools.
          </p>
        </header>

        <Accordion type="single" collapsible className="space-y-2">
          {faqs.map((f, i) => (
            <AccordionItem key={i} value={`r-faq-${i}`} className="border rounded-xl px-4 bg-card shadow-card">
              <AccordionTrigger className="text-sm font-semibold text-left hover:no-underline">{f.q}</AccordionTrigger>
              <AccordionContent className="text-sm text-muted-foreground leading-relaxed">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>

        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-6 text-center space-y-3">
          <h2 className="text-lg font-black font-heading">Still need help?</h2>
          <p className="text-sm text-muted-foreground">Reach the team at <a className="font-semibold text-primary" href="mailto:support@haultrackerpro.com">support@haultrackerpro.com</a>.</p>
          <div className="flex flex-wrap gap-2 justify-center pt-2">
            <Button size="sm" onClick={() => navigate('/recruiter/guide')} className="rounded-xl gap-1">Recruiter Guide <ArrowRight className="h-3.5 w-3.5" /></Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/recruiter/features')} className="rounded-xl gap-1">Features <ArrowRight className="h-3.5 w-3.5" /></Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/recruiter/updates')} className="rounded-xl">Updates</Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/recruiters')} className="rounded-xl">For Recruiters</Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/about')} className="rounded-xl">About</Button>
            <Button size="sm" variant="outline" onClick={() => navigate('/pricing')} className="rounded-xl">Pricing</Button>
          </div>
          <p className="text-sm text-muted-foreground pt-1">
            Want the full breakdown?{' '}
            <button onClick={() => navigate('/resources/trucking-recruiter-tools')} className="font-semibold text-primary hover:underline">
              Read the trucking recruiter tools guide →
            </button>
          </p>
        </div>
      </main>
    </div>
  );
}
