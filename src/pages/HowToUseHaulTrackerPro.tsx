import { Link } from 'react-router-dom';
import { Truck, DollarSign, Fuel, BarChart3, ClipboardList, Bell, Award, FileText, Calculator, CheckCircle, ArrowRight, BookOpen, ParkingCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import SEOHead from '@/components/SEOHead';
import RelatedGuidesSection from '@/components/RelatedGuidesSection';

const driverTypes = [
  {
    title: 'Owner-Operators',
    icon: Truck,
    description: 'You own your truck and book your own freight. HaulTrackerPro helps you track every load, expense, and fuel stop so you can see your true take-home profit — not just gross revenue.',
  },
  {
    title: 'Lease Operators',
    icon: DollarSign,
    description: 'Leasing adds fixed costs that eat into margins. HaulTrackerPro lets you layer truck payments, insurance, and maintenance into your expense tracking so you always know where you stand.',
  },
  {
    title: '1099 Company Drivers',
    icon: ClipboardList,
    description: 'Running under someone else\'s authority doesn\'t mean you can skip bookkeeping. Track your pay, per diem, fuel, and deductible expenses to stay tax-ready year-round.',
  },
];

const steps = [
  {
    num: '01',
    title: 'Log Your Loads',
    description: 'Enter pickup, drop-off, loaded miles, deadhead miles, rate per mile, detention fees, and actual pay received. Multi-stop loads are fully supported.',
    icon: ClipboardList,
  },
  {
    num: '02',
    title: 'Track Expenses',
    description: 'Add expenses like food, tolls, maintenance, parking, and more. Link expenses to specific loads for per-load profitability analysis.',
    icon: DollarSign,
  },
  {
    num: '03',
    title: 'Track Fuel',
    description: 'Log every fuel stop with gallons, price per gallon, station name, and odometer reading. See fuel costs reflected in your overall business view.',
    icon: Fuel,
  },
  {
    num: '04',
    title: 'See Real Profit',
    description: 'Net Profit = Revenue − Expenses. The Tax Planner then estimates your SE, federal, and state tax using the IRS method — so you see what you actually keep after expenses and taxes.',
    icon: BarChart3,
  },
];

const features = [
  { title: 'Load Logging', icon: ClipboardList, description: 'Log every load with full details — locations, miles, rate, fees, and pay. Support for multi-stop loads and paste parsing.' },
  { title: 'Expense Tracking', icon: DollarSign, description: 'Categorize expenses (fuel, tolls, food, maintenance, etc.), link them to loads, and see totals by category and date range.' },
  { title: 'Fuel Tracking', icon: Fuel, description: 'Dedicated fuel log with gallons, price, station, and odometer tracking. See fuel analytics on your dashboard.' },
  { title: 'Money Alerts', icon: Bell, description: 'Automatic money warnings from your numbers. No AI. Basic Money Alerts are free. Driver Pro adds dollar-impact alerts for high deadhead, missing pay, expense spikes, profit drops, and RPM dips so you see exactly how much each issue costs you.' },
  { title: 'Weekly Closeout (Driver Pro)', icon: CheckCircle, description: 'Finalize each week with a snapshot of earnings, miles, and deadhead percentage. Includes a Week in Review that flags your best/worst loads, deadhead issues, and missing payments.' },
  { title: 'Money Health (Driver Pro)', icon: Award, description: 'See 4 money metric breakdowns (RPM, deadhead, expenses, profit trend) with a plain next action for each area. No ranking and no points.' },
  { title: 'Reports & Exports', icon: FileText, description: 'CSV exports and a full JSON export of your own data are free on every plan. Driver Pro adds PDF summaries and full profit reports for your accountant or records.' },
  { title: 'Tax Set-Aside Planner', icon: Calculator, description: 'Configure federal, state, and self-employment tax rates. Uses the IRS method for SE tax (92.35% adjustment) and deducts half of SE tax before income tax — more accurate than a flat percentage estimate.' },
  { title: 'Private Parking Spots', icon: ParkingCircle, description: 'Save parking spots you trust and only you see them. No live public availability promise.' },
  { title: 'Telegram Group Loads', icon: Bell, description: 'If your company dispatches through a Telegram group, your load card is pinned in the group. Tap Accept or Reject, then En Route, Arrived Pickup, Loaded, Arrived Delivery, Delivered, and Upload POD. Your private money never posts to the group.' },
  { title: 'Facility Memory', icon: ClipboardList, description: 'After a load is Delivered, you can optionally rate the facility, add tags and a note, or mark do not send me again. There is no time cutoff, and it stays private to your company, authorized dispatchers see the warning, and do-not-send-again is a warning, not an automatic block.' },
  { title: 'Settlement Statements', icon: FileText, description: 'Open a settlement and read the verdict first: expected gross, paid gross, accessorials, reimbursements, deductions, expected net, reported net, any short amount, and the next action. View finalized settlement statements issued to you by a carrier or agency you have an accepted relationship with, and reconcile the lines against your own loads. Basic reconciliation is on every driver plan; Driver Pro adds advanced reconciliation and manual records for settlements you received outside HaulTrackerPro. Recordkeeping only — HaulTrackerPro does not process payroll, send ACH or direct deposit, issue employer tax forms, or pay, hold, verify, or guarantee any settlement amount.' },
  { title: 'Company Connections', icon: CheckCircle, description: 'Review company requests, accept or decline, see connected companies, assigned loads, and settlements, or disconnect while keeping your records. A company can assign loads only after you accept. Your personal loads, expenses, tax records, and private money stay yours.' },
  { title: 'Driver Report Card', icon: Award, description: 'Free and owned by you. Companies that actually worked with you can rate five categories. You see every rating and factual basis, can dispute a factually wrong rating, and choose sharing controls, dated PDF snapshot, and live QR when a share link or public page exists. No secret blacklist and no ranking.' },
  { title: 'Paste, Screenshot, and Voice', icon: ClipboardList, description: 'Driver Free includes Paste Load Parser 5 times per week. Driver Pro adds unlimited paste parsing, voice expense logging, receipt scanning, and rate-con screenshot scanning. Screenshot scanning reads the image on your device and never uploads it; the first scan downloads the scanner files. Cancelling or closing a scan saves nothing. Smart tools fill fields for your review; check every field before saving.' },
  { title: 'Creator Referrals', icon: Bell, description: 'Share a bonus-enabled job with a tracked link or QR and the required paid-referral disclosure. Credit requires the driver to apply through your link and consent. Self-referrals do not count. Bonuses are company-set, locked when the credited referral is created, and paid externally; HaulTrackerPro does not guarantee income, a hire, or a bonus.' },
];

const freePlan = [
  'Load logging and editing',
  'Expense tracking and editing',
  'CSV exports and full JSON export of your own data',
  'Basic reports',
  'Fuel logging',
  'Basic dashboard',
  'Basic profit visibility',
  'Basic monthly summary',
  'View finalized settlement statements issued to you',
  'Basic settlement reconciliation (confirm or clear a load match)',
  'One settlement-short flag preview on your first short statement',
  'Private parking spots only you can see (free on every plan)',
  'Parking expense export as CSV or PDF (free on every plan)',
  'Paste Load Parser (5 per week)',
  'Company Connections, assigned loads, verified reviews, and Driver Report Card',
];

const proPlan = [
  'Ongoing settlement-short protection: every short statement flagged',
  'Invite 1 trusted Driver Assistant (the assistant pays no HaulTrackerPro fee and can help up to 3 Pro or trial drivers free)',
  'Plain-English Clause Rewrite for recruiter contracts',
  'Voice expense logging',
  'Receipt & screenshot scanning (OCR text extraction)',
  'Scan Rate Con Screenshots (OCR)',
  'Money Health with plain next actions',
  'Weekly Closeout with Week in Review',
  'Money Alerts with dollar impact',
  'Fuel analytics (cost/mile, % of revenue)',
  'Full tax breakdown (SE, federal, state)',
  'PDF & profit report exports',
  'Unlimited Paste Load Parser',
  '"Pro Saved You Time" dashboard card',
  'Advanced settlement reconciliation and manual outside-settlement records',
];

const checklist = [
  'Create your account',
  'Log your first load',
  'Add your first expense',
  'Add fuel entries',
  'Review your dashboard',
  'Review your week (Weekly Closeout finalize is Driver Pro)',
  'Optional: review Company Connections and accept only companies you choose',
  'Optional: check your Driver Report Card, sharing controls, and bonus criteria',
];

const faqs = [
  { q: 'Is HaulTrackerPro free to start?', a: 'Yes. You can create an account and start logging loads, expenses, and fuel at no cost. Free includes editing your loads and expenses, basic reports, CSV exports, and a full JSON export of your own data. Driver Pro, Recruiter Starter, and Agency Starter each offer a preview plus one 7-day no-card trial. Prerequisites: Driver tools on, recruiter profile complete, or agency created first. Recruiter and Agency business trials cannot run at the same time, and the 7 days start at activation. Driver accounts that were active before the Dec 20, 2026 domain move, not already on Pro and without a prior 7-day Driver Pro trial, instead claim one free month (30 days) of Driver Pro, no card, from the dashboard or Settings by Mar 20, 2027; it starts at claim and returns to Free automatically.' },
  { q: 'How do Telegram group loads work for drivers?', a: 'Your company binds a Telegram group to you, and you and your dispatcher each need a HaulTrackerPro account and role first. The dispatcher drops the load in the group and confirms it after review. The bot pins the Active Load card; you tap Accept or Reject, then En Route, Arrived Pickup, Loaded, Arrived Delivery, Delivered, and Upload POD. BOL and POD photos can go right in the group. Send /status in the bound driver group to refresh the existing pinned Active Load card. The bot edits that same card in place and updates its Checked time; it does not post a duplicate card while that pinned card can be edited, and it replies visibly: "Status updated. The pinned Active Load card is refreshed." If the card for the current load is not pinned yet, the bot edits that same card in place and pins it. A replacement Active Load card posts only when there is no pinned or current-load card it can edit, or the edit fails; then it pins the replacement and replies visibly: "Status updated. A new Active Load card is posted and pinned." If it cannot pin that replacement, the reply says it is posted but not pinned instead. If there is no active load, it replies, "Status checked. No active load in this group right now." If it cannot pin or refresh the card, the reply says so. Typing "arrived" is not a refresh: it records Arrived Pickup. Typing "arrived delivery" records Arrived Delivery. If the load is called off, the dispatcher uses Cancel Load; there is no Undo button. Your pay and private money never post to the group.' },
  { q: 'How do I connect Telegram, exact buttons?', a: 'Sign in at haultrackerpro.com in your Driver workspace (use Switch Workspace first if you land somewhere else). On a phone tap More at the bottom, then Settings; on a computer click Settings in the left menu. Open the Telegram & assistants group, find the Telegram card showing Not connected, and tap Connect Telegram (Reconnect Telegram if you connected before). Telegram opens the @HaulTrackerBot private chat with a one-time secure link already filled in: tap Start at the bottom of that bot chat, type nothing else, and never use a group chat for this step. Go back to Driver Settings: the card should show Connected with the connected date. If it says Waiting for Telegram confirmation, tap Refresh status. If Telegram did not open, tap Try Telegram Again and use the newest one-time link. You can also open the @HaulTrackerBot Mini App and sign in with the same account there; signing in inside Telegram links that Telegram account automatically, and Try linking again appears only if linking needs another tap. One Telegram account links to one HaulTracker account. Disconnect on that same card stops Telegram recognizing the account, deletes no HaulTracker data, and you can reconnect anytime. A driver bot alert names the actual sender, company, and job, for example: New message from Tyler at APEX VISION GROUP INC about Otr Dry Van. Open your inbox to read and reply. It never carries the message itself or any contact details, and the Open Inbox button under it opens that thread. A recruiter-side alert names only the job and never the driver. If tapping Open Inbox shows Connection needs attention and says this Telegram account is connected to a different HaulTracker account, read the email on that screen: it is the account signed in inside Telegram, never the connected account email. Tap Sign out and use the connected account, then sign in with the HaulTracker account that linked Telegram and received the alert; you land back on the same inbox and thread. Do not create a new account and do not disconnect or relink Telegram to fix this: website and Mini App sessions are separate, and relinking would move alerts to the wrong account. If the email shown is already the connected account and it still says not connected, stop, screenshot that exact screen, and send it through Send Feedback or support; do not relink.' },
  { q: 'Can I sign up inside Telegram?', a: 'Yes. Inside the Telegram Mini App you can create a new account, sign in to an existing one, or accept an invite. You only see the doors granted to your role. Dispatcher and safety staff roles are invite-only; the active company owner opens Dispatch and Safety from Switch Workspace with no invite.' },
  { q: 'What is Facility Memory?', a: 'After a load is Delivered, you can optionally rate the facility, add tags and a note, or mark do not send me again. There is no time cutoff, and your notes stay private to your company, authorized dispatchers see the warning, and do-not-send-again is a warning, not an automatic block.' },
  { q: 'Are driver reviews and scores free?', a: 'Yes. Reviews and scores are free for every verified driver, with no paid plan needed to write, update, or read them. If you were hired through HaulTrackerPro you can review at 30, 60, and 90 days and after leaving; if you completed a dispatched load you can review the dispatcher. Reviews are anonymous by default. Recruiter Score and Company Score are separate, a score shows only after at least 3 verified reviews with the count and date range, and the company cannot edit, delete, or withdraw your review: it can respond and appeal, and only you can update your review, mark it resolved, or withdraw it. Withdrawal is free and final, and moderation can hide a review that breaks the rules.' },
  { q: 'What is a proof profile with a PDF and live QR code?', a: 'Dispatcher and recruiter proof profiles show verified metrics and driver scores with sample sizes and date ranges. They stay private until the owner shares them. The dated PDF snapshot carries a live QR only when a private share link or published public page exists; that QR opens the current live profile. Regenerating or revoking stops the old private share link, and any QR code that encodes that private link, from opening the live profile. It does not unpublish a public page; turn off Publish public page and save to close that. A PDF already downloaded stays readable; only its live QR/link stops working. Your name, pay, and private money never show on a proof profile.' },
  { q: 'What is my Driver Report Card?', a: 'Your report card belongs to you and is free. Companies that actually worked with you can rate communication, safety, reliability, paperwork, and professionalism. You see every rating, who gave it, and the factual basis; there is no secret blacklist. Scores show only after at least 3 eligible verified ratings, you can dispute a factually wrong rating, and ratings expire from scores after 12 months. Bonus criteria are shown before the period starts and locked. Your card is private by default; you choose what your share link shows. A dated PDF snapshot carries a live QR only when a private share link or published public page exists.' },
  { q: 'Can I track fuel and expenses?', a: 'Absolutely. HaulTrackerPro has dedicated fuel logging and categorized expense tracking built in. Both are available on the free plan.' },
  { q: 'Can I use it if I\'m a lease driver?', a: 'Yes. Lease operators can track truck payments, insurance, and all other expenses alongside load revenue to understand true profitability.' },
  { q: 'How is profit calculated?', a: 'Net Profit = Gross Revenue − Total Expenses. Gross revenue uses actual pay received when available. For unpaid loads, estimated pay follows the pay model you chose: loaded miles, total miles, loaded plus deadhead at separate rates, flat rate, percentage, hourly, or manual, plus applicable fees. Expenses include everything you\'ve logged: fuel, tolls, maintenance, insurance, repairs, permits, and other costs. Net $/Mile divides your net profit by total miles (loaded + deadhead) to show your true earning rate.' },
  { q: 'How is the tax estimate calculated?', a: 'The Tax Set-Aside Planner uses the IRS method for self-employment tax: your tax base (gross or net income, depending on your setting) is first multiplied by 92.35%, then the SE tax rate (typically 15.3%) is applied. Half of the SE tax is then deducted from your income before calculating federal and state income tax. This is more accurate than applying a flat combined percentage. You can add a buffer percentage for safety. Pro users see a full breakdown of SE, federal, state, and buffer amounts. This is an estimate only — always verify with a tax professional.' },
  { q: 'How do Company Connections work, step by step?', a: '1. Open Company Connections. 2. Review the company request and what acceptance allows. 3. Accept only if you choose that company, or decline. 4. After acceptance, the company can assign loads and share settlements; authorized dispatchers see company loads, routes, mileage, and agreed pay. 5. Your personal loads, expenses, tax records, account, and private money stay private. 6. Disconnect any time; disconnecting stops new company access and keeps your records. Your Driver Report Card, ratings, disputes, bonus criteria, sharing controls, dated PDF snapshot, and live QR are also managed from your driver-owned area.' },
  { q: 'How do creator referrals work?', a: 'Share a bonus-enabled job with your tracked link or QR. Put the paid-referral disclosure in every post and never promise income, a hire, or a bonus. You are credited only when the driver applies through your link and consents to credit you. Self-referrals do not count. Bonus terms are set by the company, locked when the credited referral is created, and paid externally. When the company marks it paid, you as creator/referrer confirm receipt or flag it not paid; the referred driver does not confirm payout.' },
  { q: 'What can each role do?', a: 'Driver: owns loads, money, reviews, and report card. Dispatcher: invite-only company staff who assigns and confirms loads for connected drivers. Safety: invite-only staff who can view loads, update status, confirm delivery, cancel a load, get alerts, and write fleet records, but the Safety preset does not grant dispatching or settlement access and agreed pay is not shown. Reports and team access are separate permissions not added by the Safety preset; if the owner separately grants them, that separate grant controls. View-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset. Recruiter: posts jobs and manages applicants, and the active company owner also opens the included Dispatch Board and Safety Workspace from Switch Workspace without an invite. Assistant: only permissions a driver granted. Agency: manages many approved driver clients within plan limits. Creator: shares tracked job links or QR codes with disclosure. Admin: platform moderation and dispute review; admin access is not a customer plan.' },
  { q: 'How do Opportunities and saved jobs work?', a: 'Open Opportunities and read the top line: openings, complete listings, and saved jobs. Filter by employment, team setup, route, trailer, minimum weekly gross, paid deadhead, or Saved only; the header says Showing X of Y and Reset filters clears the filters. Saving only bookmarks a job for you and tells no recruiter. Requesting info is what contacts the recruiter. Listing pay is a recruiter-provided estimate, not a guarantee.' },
  { q: 'How do Conversations with recruiters work?', a: 'Open Conversations and use the Driver inbox, or switch to the Recruiter inbox if you also recruit; each shows its own unread count. Requested means waiting for acceptance, Active means you can reply, and closed threads stay in the archive. Conversations show the recruiter name and company, and a Telegram bot alert names the actual sender, company, and job, so you know who wrote before you open it. Your phone and email stay private until you approve a separate contact request, recruiters see a neutral Driver label, and Report and Block are inside every thread. If tapping Open Inbox shows Connection needs attention and says this Telegram account is connected to a different HaulTracker account, read the email on that screen: it is the account signed in inside Telegram, never the connected account email. Tap Sign out and use the connected account, then sign in with the HaulTracker account that linked Telegram and received the alert; you land back on the same inbox and thread. Do not create a new account and do not disconnect or relink Telegram to fix this: website and Mini App sessions are separate, and relinking would move alerts to the wrong account. If the email shown is already the connected account and it still says not connected, stop, screenshot that exact screen, and send it through Send Feedback or support; do not relink. Guided Help (free) is separate built-in help, not a conversation and not paid AI.' },
  { q: 'How do agency packages and the share link work?', a: 'Agency owner: create a service package in Agency, Packages (name, what is included, price drivers see, how often, suggested access), keep it Active, then copy your link from Setup & Billing under Share with drivers who may hire you. Post it on TikTok or Facebook, send it on WhatsApp, or turn it into a QR code for a flyer. The driver opens it, signs in, picks a package, and sends a request; a request alone grants no access. You assign a team member in Requests, then the driver approves the exact access and can revoke it anytime. Package price is display text only; HaulTrackerPro does not charge the driver or process your service payment. Guided Help (free) on the Agency page opens built-in help, not Optional AI.' },
  { q: 'Do I need accounting experience?', a: 'Not at all. HaulTrackerPro is designed for drivers, not accountants. Just log your loads and expenses — the app handles the math.' },
];

const jsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Article',
  headline: 'How to Use HaulTrackerPro | Load, Expense, and Profit Tracking Guide',
  description: 'Learn how to use HaulTrackerPro to log loads, track expenses, monitor fuel costs, calculate profit, and manage your trucking business like a pro.',
  author: { '@type': 'Organization', name: 'HaulTrackerPro' },
  publisher: { '@type': 'Organization', name: 'HaulTrackerPro', url: 'https://haultrackerpro.com' },
  mainEntityOfPage: 'https://haultrackerpro.com/how-to-use-haultrackerpro/',
};

export default function HowToUseHaulTrackerPro() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <SEOHead
        title="How to Use HaulTrackerPro | Load, Expense, and Profit Tracking Guide"
        description="Learn how to use HaulTrackerPro to log loads, track expenses, monitor fuel costs, calculate profit, and manage your trucking business like a pro."
        path="/how-to-use-haultrackerpro"
        jsonLd={jsonLd}
      />

      {/* HERO */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/10 via-transparent to-transparent pointer-events-none" />
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center relative z-10">
          <h1 className="text-3xl sm:text-5xl font-black font-heading mb-4 leading-tight">
            How to Use <span className="text-primary">HaulTrackerPro</span>
          </h1>
          <p className="text-lg sm:text-xl text-muted-foreground mb-4 max-w-2xl mx-auto">
            A step-by-step guide to logging loads, tracking expenses, and seeing the real profit on every haul — so you can spot bad loads before they cost you.
          </p>
          <p className="text-sm text-muted-foreground mb-8 max-w-xl mx-auto">
            HaulTrackerPro helps owner-operators, lease drivers, and 1099 company drivers run their truck like a business — not a guessing game. Log loads, see your true take-home profit, and get warned when a lane, broker, or week starts losing you money.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Button asChild size="lg" className="rounded-xl font-bold text-base px-8">
              <Link to="/pricing">Start Tracking Free <ArrowRight className="ml-1 h-4 w-4" /></Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="rounded-xl font-bold text-base px-8">
              <Link to="/features">View Features</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* WHO IT'S FOR */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-10">Who Is HaulTrackerPro For?</h2>
        <div className="grid gap-5 sm:grid-cols-3">
          {driverTypes.map((d) => (
            <Card key={d.title} className="shadow-card border-border">
              <CardContent className="p-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center">
                  <d.icon className="h-5 w-5 text-primary" />
                </div>
                <h3 className="text-lg font-bold font-heading">{d.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{d.description}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-y border-border bg-muted/30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-12">How It Works</h2>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s) => (
              <div key={s.num} className="text-center space-y-3">
                <div className="mx-auto h-14 w-14 rounded-2xl bg-primary/10 flex items-center justify-center">
                  <s.icon className="h-7 w-7 text-primary" />
                </div>
                <span className="text-xs font-bold text-primary tracking-wider">STEP {s.num}</span>
                <h3 className="text-base font-bold font-heading">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* TWO-MINUTE JOURNEYS */}
      <section id="two-minute-journeys" className="max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-3">Core jobs in under two minutes</h2>
        <p className="text-sm text-muted-foreground text-center mb-10 max-w-2xl mx-auto">
          Each core job is built to finish in under two minutes when the details are in front of you.
          Paste or scan first, review what filled in, then confirm. Paste and scan only fill the form; nothing posts until you publish or confirm, and saving a draft is its own tap.
        </p>
        <div className="grid gap-5 md:grid-cols-3">
          {[
            { title: 'Driver: add a load, check your money', steps: ['Tap Add load on your home screen.', 'Paste the load text or scan the rate con, or type pickup, drop-off, miles and rate.', 'Check the estimated pay, then tap Log Load. If it asks whether this completed load happened today, tap Save as Today to confirm and save, or Change Date if it happened another day.', 'Back home, your week net, pending pay and paid-short cards update. Tap Check settlement to reconcile a statement.'] },
            { title: 'Recruiter: post, review, ask', steps: ['Tap Post Opportunity and paste the job. Extract details fills the form.', 'In Essentials, confirm title, company, arrangement, driving configuration, route, trailer, hiring area, home time, exact pay, detention, layover and description. For CPM pay, total weekly miles and whether deadhead is paid are required there too.', 'Optional Details can be skipped unless the extractor filled costs, escrow, loaded miles or a weekly gross there that is incomplete; those entries open themselves and must be completed or cleared before publishing. Continue to Review & Publish, tick the accuracy confirmation there, then publish.', 'Applicants land in Applicants with next-step actions at the top of each card. Contract questions go in the Ask box on the contract and land in the same private conversation.'] },
            { title: 'Dispatcher: assign, status, documents', steps: ['Tap Add Load and paste the dispatch text or scan the screenshot or rate con.', 'Pick the connected driver, check reference, route, miles and agreed pay, then Review load and Confirm.', 'On the load card, Mark Delivered, tap Delivered today or pick the real delivery date, then Confirm Delivered.', 'For paperwork, open Documents: attach rate confirmation, extract, review the fields, then confirm the attach.'] },
          ].map((j) => (
            <Card key={j.title} className="shadow-card border-border">
              <CardContent className="p-5 space-y-3">
                <h3 className="text-sm font-bold font-heading">{j.title}</h3>
                <ol className="space-y-2 text-xs text-muted-foreground leading-relaxed list-decimal list-inside">
                  {j.steps.map((step) => <li key={step}>{step}</li>)}
                </ol>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>

      {/* CORE FEATURES */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-10">Core Features Guide</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          {features.map((f) => (
            <Card key={f.title} className="shadow-card border-border">
              <CardContent className="p-5 flex gap-4">
                <div className="h-10 w-10 rounded-xl bg-primary/10 flex items-center justify-center shrink-0">
                  <f.icon className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <h3 className="text-sm font-bold font-heading mb-1">{f.title}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">{f.description}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
        <div className="mt-10 rounded-2xl border border-border bg-muted/30 p-5 sm:p-6">
          <h3 className="text-base font-bold font-heading mb-3">Working a settlement statement</h3>
          <ul className="space-y-2 text-sm text-muted-foreground leading-relaxed list-disc list-inside">
            <li>Compare the statement lines against your own load records, and confirm or clear each load match as you go.</li>
            <li>The difference between the net implied by the visible lines and the reported net on the header is informational.</li>
            <li>A mismatch alone is not proof of underpayment or overpayment, and it does not block finalization.</li>
            <li>CSV export and your browser's print function are available for any statement you can view.</li>
            <li>HaulTrackerPro does not process payroll and does not pay drivers — settlements here are recordkeeping only.</li>
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">Not every driver receives a settlement statement. This applies only if a carrier or agency you have an accepted relationship with issues one to you, or you record one you received elsewhere.</p>
        </div>
        <div className="flex justify-center gap-3 mt-8">
          <Button asChild variant="outline" size="sm" className="rounded-xl font-bold">
            <Link to="/trucking-load-profit-calculator">Load Profit Calculator</Link>
          </Button>
          <Button asChild variant="outline" size="sm" className="rounded-xl font-bold">
            <Link to="/trucker-fuel-cost-calculator">Fuel Cost Per Mile Tool</Link>
          </Button>
        </div>
      </section>

      {/* TELEGRAM GROUP LOADS */}
      <section className="border-y border-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-3">Loads in Your Telegram Group</h2>
          <p className="text-sm text-muted-foreground text-center mb-10 max-w-2xl mx-auto">
            If your company dispatches in Telegram, the whole load runs from one pinned card. You and your dispatcher each need a HaulTrackerPro account and role first, and the group must be bound to you.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            {[
              { num: '01', title: 'Dispatcher drops the load', desc: 'Link your personal Telegram identity first. The dispatcher posts a strongly signalled load in the bound group; /load is optional. Telegram privacy mode can hide ordinary group messages from the bot unless a group admin turns privacy mode off, so use /load or the clear load format if a dropped load is ignored. They review the card and tap Confirm before it reaches you.' },
              { num: '02', title: 'Active Load card is pinned', desc: 'The bot pins the Active Load card at the top of the group. Send /status in the bound driver group to refresh the existing pinned Active Load card. The bot edits that same card in place and updates its Checked time; it does not post a duplicate card while that pinned card can be edited, and it replies visibly: "Status updated. The pinned Active Load card is refreshed." If the card for the current load is not pinned yet, the bot edits that same card in place and pins it. A replacement Active Load card posts only when there is no pinned or current-load card it can edit, or the edit fails; then it pins the replacement and replies visibly: "Status updated. A new Active Load card is posted and pinned." If it cannot pin that replacement, the reply says it is posted but not pinned instead. If there is no active load, it replies, "Status checked. No active load in this group right now." If it cannot pin or refresh the card, the reply says so. Typing "arrived" is not a refresh: it records Arrived Pickup. Typing "arrived delivery" records Arrived Delivery.' },
              { num: '03', title: 'Accept or Reject', desc: 'Tap Accept to take the load or Reject to pass. If the plan changes, the dispatcher uses Cancel Load. There is no Undo button.' },
              { num: '04', title: 'Tap your status as you roll', desc: 'En Route, Arrived Pickup, Loaded, Arrived Delivery, then Delivered. Post BOL and POD photos in the group, or use Upload POD on the card.' },
              { num: '05', title: 'Reminders, not nagging', desc: 'Reminders cover a load waiting for Accept, pickup approaching, delivery overdue, and missing POD. Nothing is auto-completed or cancelled.' },
              { num: '06', title: 'Your money stays private', desc: 'Your pay and personal money never post to the group. Safety can view loads, update load status, confirm delivery, cancel a load, get safety alerts, and write fleet records, but the Safety preset does not grant dispatching or settlement access and agreed pay is not shown. Reports and team access are separate permissions not added by the Safety preset; if the owner separately grants them, that separate grant controls. View-only staff can see loads and change nothing.' },
            ].map((s) => (
              <div key={s.num} className="p-5 rounded-2xl border border-border bg-card shadow-card">
                <span className="text-xs font-bold text-primary tracking-wider">STEP {s.num}</span>
                <h3 className="text-base font-bold font-heading mt-1 mb-1.5">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2">
            <div className="rounded-2xl border border-border bg-muted/30 p-5 sm:p-6">
              <h3 className="text-base font-bold font-heading mb-2">Connect Telegram first, exact buttons</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">Sign in at haultrackerpro.com in your Driver workspace (use Switch Workspace first if you land somewhere else). On a phone tap More at the bottom, then Settings; on a computer click Settings in the left menu. Open the Telegram & assistants group, find the Telegram card showing Not connected, and tap Connect Telegram (Reconnect Telegram if you connected before). Telegram opens the @HaulTrackerBot private chat with a one-time secure link already filled in: tap Start at the bottom of that bot chat, type nothing else, and never use a group chat for this step. Go back to Driver Settings: the card should show Connected with the connected date. If it says Waiting for Telegram confirmation, tap Refresh status. If Telegram did not open, tap Try Telegram Again and use the newest one-time link. You can also open the @HaulTrackerBot Mini App and sign in with the same account there; signing in inside Telegram links that Telegram account automatically, and Try linking again appears only if linking needs another tap. One Telegram account links to one HaulTracker account. Disconnect on that same card stops Telegram recognizing the account, deletes no HaulTracker data, and you can reconnect anytime. A driver bot alert names the actual sender, company, and job, for example: New message from Tyler at APEX VISION GROUP INC about Otr Dry Van. Open your inbox to read and reply. It never carries the message itself or any contact details, and the Open Inbox button under it opens that thread. A recruiter-side alert names only the job and never the driver. If tapping Open Inbox shows Connection needs attention and says this Telegram account is connected to a different HaulTracker account, read the email on that screen: it is the account signed in inside Telegram, never the connected account email. Tap Sign out and use the connected account, then sign in with the HaulTracker account that linked Telegram and received the alert; you land back on the same inbox and thread. Do not create a new account and do not disconnect or relink Telegram to fix this: website and Mini App sessions are separate, and relinking would move alerts to the wrong account. If the email shown is already the connected account and it still says not connected, stop, screenshot that exact screen, and send it through Send Feedback or support; do not relink.</p>
            </div>
            <div className="rounded-2xl border border-border bg-muted/30 p-5 sm:p-6">
              <h3 className="text-base font-bold font-heading mb-2">Sign up inside Telegram</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">Mini App self-signup is driver or recruiter only. Email signup confirms your email first, then sign in with email and password. Google sign-in is available in the Mini App: it opens in your phone browser because Google blocks sign-in inside Telegram; finish there, return to the Mini App, and confirm your email to sign in and link your Telegram account automatically. For invite access, use the exact email on your invitation. Dispatcher, safety, assistant, and agency access is invite-only by full invite link or exact invited email. Roles are granted, never self-picked: Driver, Recruiter, Dispatch staff, Assistant, Agency, and Creator doors, with Admin platform-only. Joining a Telegram group grants nothing.</p>
            </div>
            <div className="rounded-2xl border border-border bg-muted/30 p-5 sm:p-6">
              <h3 className="text-base font-bold font-heading mb-2">Facility Memory</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">After Delivered, you can optionally rate the facility, add tags and a note, or mark do not send me again. There is no time cutoff, and it stays private to your company, authorized dispatchers see the warning, and do-not-send-again is a warning, not an automatic block.</p>
            </div>
          </div>
        </div>
      </section>

      {/* COMPANY CONNECTIONS AND REPORT CARD */}
      <section id="company-connections" className="border-y border-border bg-muted/20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-3">Company Connections and Your Report Card</h2>
          <p className="text-sm text-muted-foreground text-center mb-10 max-w-2xl mx-auto">You stay in control. A company cannot assign you loads until you accept its connection.</p>
          <div className="grid gap-5 sm:grid-cols-2">
            {[
              { num: '01', title: 'Review the request', desc: 'Open Company Connections and read which company is asking and what acceptance allows before you decide.' },
              { num: '02', title: 'Accept or decline', desc: 'Accept only a company you choose. Declining does not create a connection and does not give the company access.' },
              { num: '03', title: 'See assigned work', desc: 'After acceptance, see connected companies, assigned loads, and settlements issued to you in your own account.' },
              { num: '04', title: 'Know the privacy line', desc: 'Authorized dispatchers see company loads, routes, mileage, and agreed pay. Personal loads, expenses, tax records, account details, and private money stay private.' },
              { num: '05', title: 'Disconnect when you choose', desc: 'Disconnect stops new company access. Your records stay in your account; disconnecting does not erase load or settlement history.' },
              { num: '06', title: 'Own your report card', desc: 'See ratings, who gave them, factual basis, disputes, bonus criteria, and sharing controls. Download a dated PDF snapshot; it carries a live QR only when a private share link or published public page exists.' },
            ].map((s) => (
              <div key={s.num} className="p-5 rounded-2xl border border-border bg-card shadow-card">
                <span className="text-xs font-bold text-primary tracking-wider">STEP {s.num}</span>
                <h3 className="text-base font-bold font-heading mt-1 mb-1.5">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 rounded-2xl border border-border bg-card p-5 sm:p-6">
            <h3 className="text-base font-bold font-heading mb-2">Creator referrals</h3>
            <p className="text-sm text-muted-foreground leading-relaxed">Creator credit is only for bonus-enabled jobs with an active creator profile, accepted disclosure, and handle rules followed. Share your tracked link or QR with the required paid-referral disclosure. Credit requires the driver to apply through your link and consent. Self-referrals and own-company referrals never credit, one referrer is credited per job, and you must never promise income, a hire, or a bonus. Bonus terms are company-set, locked when the credited referral is created, and paid externally. When the company marks it paid, you confirm receipt or flag it not paid.</p>
          </div>
        </div>
      </section>


      {/* OPPORTUNITIES AND CONVERSATIONS */}
      <section id="opportunities-conversations" className="border-y border-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-3">Opportunities and Conversations, step by step</h2>
          <p className="text-sm text-muted-foreground text-center mb-10 max-w-2xl mx-auto">Find work, save what fits, and talk to recruiters in one private inbox. Nothing is sent to a recruiter until you choose to send it.</p>
          <div className="grid gap-5 sm:grid-cols-2">
            {[
              { num: '01', title: 'Browse Find Work, with or without an account', desc: 'Find Work and each eligible active job page are public: browse openings and share a job link without an account, with pay, home time, and equipment up front and no contact details shown. A listing shows only when the recruiter workspace is complete, including a valid company phone (a company website is optional). Public sharing is generic and tracks nothing. Applying, messaging the recruiter, and tracked referrals take a free account, and you come straight back to the same job to finish. Signed in, Opportunities shows the top line first: openings, complete listings, and saved jobs, with Find Work, Opportunity Preferences, My Requests, and My Referrals tiles under it.' },
              { num: '02', title: 'Filter, then check Showing X of Y', desc: 'Use search and filters for employment, team setup, route, trailer, minimum weekly gross, paid deadhead, and Saved only. The list header says Showing X of Y so you know how much the filters hid. Reset filters clears them in one tap.' },
              { num: '03', title: 'Save is private, request info sends', desc: 'Saving a job only bookmarks it for you; no recruiter is told. Requesting info is the step that contacts the recruiter, and your preferences only affect match quality and what approved recruiters see when you request info. Pay and miles on a listing are recruiter-provided estimates, never guaranteed; verify them with the recruiter.' },
              { num: '04', title: 'Open Conversations and pick your inbox', desc: 'Conversations has a Driver inbox and, if you also recruit, a Recruiter inbox. Switch at the top; each side shows its own unread count. The summary strip shows unread, open, requested, and total threads.' },
              { num: '05', title: 'Know requested, active, and closed', desc: 'Requested means waiting for the other side to accept. Active means you can read and reply. Closed and declined threads stay in the closed archive, out of your way but still readable. Search and the status filter find a thread; Clear filters resets them if nothing matches.' },
              { num: '06', title: 'Stay private and stay safe', desc: 'Conversations are private, not public chat. Recruiters see a neutral Driver label, and your phone and email stay private until you approve a separate contact request. Report and Block are inside every thread, and the other side is never told who reported them. View-only staff can read threads they are granted but cannot reply. Contract questions from the Ask box land in this same inbox with a contract tag.' },
            ].map((s) => (
              <div key={s.num} className="p-5 rounded-2xl border border-border bg-card shadow-card">
                <span className="text-xs font-bold text-primary tracking-wider">STEP {s.num}</span>
                <h3 className="text-base font-bold font-heading mt-1 mb-1.5">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FREE VS PRO */}
      <section className="border-y border-border bg-muted/30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-10">Free vs Pro</h2>
          <div className="grid gap-6 sm:grid-cols-2">
            <Card className="shadow-card border-border">
              <CardContent className="p-6 space-y-4">
                <h3 className="text-lg font-bold font-heading">Free</h3>
                <ul className="space-y-2">
                  {freePlan.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <CheckCircle className="h-4 w-4 text-primary shrink-0 mt-0.5" /> {f}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
            <Card className="shadow-card border-primary/40 ring-1 ring-primary/20">
              <CardContent className="p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <h3 className="text-lg font-bold font-heading">Pro — $19.99/month or $179.88/year</h3>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-primary/10 px-2 py-0.5 rounded-full">Optional upgrade</span>
                </div>
                <ul className="space-y-2">
                  {proPlan.map((p) => (
                    <li key={p} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <CheckCircle className="h-4 w-4 text-primary shrink-0 mt-0.5" /> {p}
                    </li>
                  ))}
                </ul>
                <Button asChild size="sm" className="w-full rounded-xl font-bold mt-2">
                  <Link to="/pricing">See Pricing</Link>
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* DRIVER SETTINGS */}
      <section id="driver-settings" className="border-y border-border bg-muted/20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-3">Driver Settings: smart defaults are already on</h2>
          <p className="text-sm text-muted-foreground text-center mb-8">You do not need to fill in every setting. Driver Settings opens with one question, what do you need to change, then compact groups in the same order on phone and computer. Open only that group; every group starts closed, and a section link opens its group for you.</p>
          <div className="space-y-3">
            {[
              { title: 'Profile', desc: 'Your sign-in email. Your plan lives in Plan & billing, not here.' },
              { title: 'Pay defaults', desc: 'Optional rate, fees, deadhead pay, pay model, week start, currency, company and pay type. They only pre-fill new loads and you can override per load. One Save pay defaults button saves pay and company together.' },
              { title: 'Reports & taxes', desc: 'Optional tax set-aside estimate and quarterly reminders. Estimates only, not tax advice.' },
              { title: 'Help, privacy & legal', desc: 'One help door for support, feedback, bug reports and guides, plus Terms, Privacy and the Legal Center. Send Feedback is also in every workspace header and the Telegram Mini App. Your money stays private unless you grant access.' },
              { title: 'Telegram & assistants', desc: 'Only people and tools you approve. Revoke access anytime.' },
              { title: 'Notifications', desc: 'Choose what reaches you: bell alerts in the app, private Telegram alerts for messages and load updates, and lifecycle helper emails in your first days. Group load alerts and reminders post in the bound driver group. Bell alerts are not copied to email. Account-critical mail like password resets and receipts is always sent.' },
              { title: 'Plan & billing', desc: 'Free or Pro, invoices and referral. Pro and admin drivers see no upgrade card. Free drivers get one upgrade button here. If you have the existing-driver free Driver Pro month, claim it here or on your dashboard; once claimed, this group shows the end date, no card is on file, nothing renews, and there is no Manage Subscription button for that free month.' },
              { title: 'Your data', desc: 'Import, export or delete. Export All My Data is free on every plan: Settings, Your data, Export All My Data. Delete is Settings, Your data, Delete Account.' },
            ].map((s) => (
              <div key={s.title} className="p-4 rounded-xl border border-border bg-card shadow-card">
                <h3 className="text-sm font-bold font-heading mb-1">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>


      {/* FEEDBACK IN EVERY WORKSPACE */}
      <section id="phone-navigation" className="border-y border-border">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-3">On your phone: one bottom bar in every workspace</h2>
          <p className="text-sm text-muted-foreground text-center mb-8">Signed in on a phone, every workspace keeps the same bottom bar, so moving between workspaces never changes how you get around. On a computer, the side menu and the tab row at the top do the same job.</p>
          <div className="space-y-3">
            {[
              { title: 'Your workspace tabs are at the bottom', desc: 'Driver: Dashboard, Loads, Add, Find Work, More. Recruiter: Home, Dispatch, Postings, Applicants, More. Dispatch: Loads, Drivers, Proof, Rate, More, showing only the sections your company owner granted you. Safety: Today, Loads, Drivers, More, with Fleet & Docs and Incidents inside More. Agency: Requests, Clients, Money, More, with Packages, Setup & Billing, Activity, and Team inside More when your agency permissions allow them. Assistant: Drivers, Activity, More. A red number on a tab means something is waiting there.' },
              { title: 'More holds the rest, once', desc: 'Tap More for everything that does not fit on the bar: Switch Workspace, Guided Help (free), settings, reports, and Sign Out, plus the extra sections for your workspace. Nothing is listed twice.' },
              { title: 'Guided Help on a phone', desc: 'On a phone, Guided Help (free) lives in More in the bottom bar, so it never covers your loads or buttons. On a computer, the round Guided Help button stays at the bottom right. Either way it is the same free built-in help, not paid AI.' },
              { title: 'Pop-ups open as bottom sheets on your phone', desc: 'On a phone, every form and confirmation slides up from the bottom as a full-width sheet you can scroll, with room for the keyboard and the home indicator, instead of a small box in the middle of the screen. The close button is a full-size tap target. On a computer, the same pop-up stays centered. Nothing about what the form does changes.' },
              { title: 'Driver home on your phone: five blocks', desc: 'Your driver home answers one question first, on phone and computer: am I making money on this load, and where is my pay? On a phone, your driver home is five blocks: your money this week (net, pending payment, paid short), your next load, Money Alerts, your recent loads, and four even doors to Reports, Settlements, Expenses, and More tools, then a clear end line so you know the page is finished. Your money comes first: inside the Money Alerts block, below the alerts, one Notices & next steps strip holds a company connection request and a free Driver Pro month claim when you have one, plus reminders, contract actions, milestones, tax reminders, and what is new; tap Open to see them, nothing is hidden away. If a load paid short or pay is pending, the big button says Check short pay or Review pending pay first, with Add load under it; otherwise Add load is the big button. Each money number shows once, on phone and computer; the big button does not repeat the amount, and on a computer the Selected period row does not repeat this week gross and net when This Week is picked (pick another period to see its gross and net there). Charts, insights, and period totals are not stacked on the phone home; open Reports for them. On a computer, the bottom More numbers for this period section explains the top money cards in six even tiles, pending pay stays at the top only, and the dashboard ends with the same end line as the phone. On a computer, the same money-first order and the same big next-action button come first, notices (what is new, contract actions, milestones, reminders, company requests, and a free Driver Pro month claim) sit below the money cards, and the full dashboard detail stays below that.' },
              { title: 'Public pages: same story on phone and computer', desc: 'Pricing, recruiters, assistants & agencies, features, help/docs, FAQ, sign-in, and the load profit calculator tell the same story in the same order on a phone and on a computer, straight to the point: price, benefit, and the next action first. On a phone, longer detail sits behind a Show tap (plan story, why go Pro, who pays, what is included, the calculator example and why it matters, related guides, and who each sign-in choice is for) and the footer shows every link column in full on both screens, but no chapter, description, or key link is removed. Features open as collapsed categories with each category intro and its tools inside, the six role doors (Driver, Recruiter, Dispatcher, Safety Team, Assistant, and Agencies) each carry one named button to that seat, and every plan label on a tool (Free, Driver Pro, or See plan) is a real button that opens the exact plan it names, FAQ shows the first answers with Show all for the rest, and search and shared links still open the exact answer or section. The recruiters page shows the free first active opportunity and Starter $19/month on the first screen. Prices, permissions, payment, and deep links do not change.' },
              { title: 'Homepage: same setup on phone and computer', desc: 'The homepage is set up the same on a phone and on a computer, in the same order and shown in full on both, straight to the point: the driver money headline with a line for every seat (drivers, recruiters, dispatch, safety, assistants, and agencies, connected by driver approval), a live Load Profit Calculator beside the headline on a computer and right under it on a phone that needs no account and starts with labeled sample numbers you can change, Check a load free, Find Work, and Read the Guide buttons, the three money doors (start a recruiting business as an Independent Recruiter, a driver-assistant or bookkeeping business, and referring drivers, with the limits stated up front and no income guaranteed), pick your seat with evenly lined-up cards, each seat problem, benefit, entry price, and buttons in its card (the driver card carries the Find Work button, which opens the Find Work page; the full Find Work conversation lives on that page, not on the homepage; the Dispatch and Safety cards carry How Dispatch works and How Safety works buttons under their sign-in buttons, opening the Dispatch and Safety sections of the company guide, and both seats stay invite-only), how the work connects, trust and driver approval with Help Center and Guide buttons, the free Starter Kit, more tools, the separate Blunt N Uncut door, and the closing start door. Nothing on the homepage sits behind a Show tap on a phone; the phone menu is grouped Start here, Build a business, and Explore with Sign In separate, and the footer shows every link column in full on both screens, with the same links and legal row. Prices, permissions, and deep links do not change; a shared job link that lands on the homepage goes straight to Find Work for that job.' },
              { title: 'Every workspace home on your phone', desc: 'Each role home opens with the work, not the explanation. Recruiter home answers who is ready to hire and what job needs attention: pipeline numbers with your next hiring action first, then your recent job posts, with pipeline stages, the setup checklist, company workspace, and plan and next steps behind one tap each, the same on phone and computer. On a phone there is one bottom bar only, Home, Dispatch, Postings, Applicants with a red badge when new driver requests are waiting, and More, where Money, Team, Jobs and tools, and How recruiting works live. The badge stays on Applicants wherever you are in the recruiter workspace, even if you open Postings or Applicants first, and it updates as requests arrive and as you handle them. Dispatch opens on today\'s loads with one Add Load action, then the status board, exceptions, driver filter, and summaries below the load cards, and says plainly when access is view-only. Safety opens on alerts with driver expiry dates right below, and says pay is not shown or edited there; on Safety Loads, search stays on top and sort, status, and driver sit behind one Filter button, with active filters shown as chips you can tap to remove. Pending invitations sit below the work in Dispatch, Safety, and Assistant, never before it. Assistants open on today\'s work queue, then their drivers in clean rows with what each driver allows behind a tap, then invitations and the free-3 plan line below. Agencies open on today\'s work queue with status, driver, and member behind one Filter button and removable chips, then requests, clients in clean rows, and money where the plan allows, with the setup checklist and how clients come in below. Admin opens on platform health. Recruiter detail collapses behind one tap the same on phone and computer; longer explanations for other workspaces sit in each workspace\'s More sheet or guide. Permissions, prices, and deep links do not change.' },
              { title: 'Choose a workspace: one row per workspace', desc: 'Tap Switch Workspace in More, or open Choose a workspace, and each workspace is one compact row in the same order on phone and computer: the name, one plain line for the problem it solves, whether it is included in your account or what it costs, and Open workspace. Your workspaces come first, then Add a workspace with the price shown before any form. Dispatch and Safety rows say Included for a company owner or an invited seat; without a seat they stay invite-only and are not buttons. Nothing is hidden on a phone, and the bottom bar stays.' },
              { title: 'Install on your home screen', desc: 'Open Install to add HaulTrackerPro to your home screen for quick access. It opens like an app and needs an internet connection, so your loads and money stay up to date; it does not work offline. When you are signed in, the home-screen icon opens your dashboard. Signed out, it opens the home page so you can sign in.' },
              { title: 'Links still open the right section', desc: 'A link that names a section, like Agency Money or Safety Drivers, opens that section directly, and the bottom bar shows where you are. Permissions do not change: a section your owner or driver did not grant you stays hidden and closed.' },
            ].map((item) => (
              <div key={item.title} className="p-4 rounded-xl border border-border bg-card shadow-card">
                <h3 className="text-sm font-bold font-heading mb-1">{item.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="feedback" className="border-y border-border">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-3">Send Feedback from any workspace</h2>
          <p className="text-sm text-muted-foreground text-center mb-8">Driver, recruiter, dispatcher, safety, assistant, and agency workspaces each have a Send Feedback button in the workspace header, and the Telegram Mini App has it under More (driver), in the workspace header (recruiter and dispatch), and on the assistant screen. Driver Settings and Recruiter Settings keep their Send Feedback and Report a Bug entries too.</p>
          <div className="space-y-3">
            {[
              { title: 'Where the button is, by workspace', desc: 'Driver: workspace header, Driver Settings (Send Feedback and Report a Bug), and More in the Telegram Mini App. Recruiter: workspace header, Recruiter Settings, and the Telegram workspace header. Dispatcher: Dispatch header and the Telegram dispatch workspace. Safety: Safety header. Assistant: assistant workspace and the Telegram assistant screen. Agency: agency workspace header.' },
              { title: 'Pick a category', desc: 'Bug, Suggestion, Question, Billing, or Other. Report a Bug opens with Bug already chosen.' },
              { title: 'See exactly what is sent', desc: 'Before you submit, the form shows the workspace it is sent from, the company where that applies, the page, the app version, your device type, and the reply email on your account. The workspace and company are checked on the server against your actual access: dispatcher means the dispatch permission, safety means the safety preset (view and update status, no dispatch or pay), and a pending invitation does not verify any workspace, so that feedback is stored as unknown until the invitation is accepted. Page, app version, device type, and web or Telegram channel are reported by your device and labeled unverified.' },
              { title: 'What is never attached', desc: 'No pay, load, settlement, or private record data is attached automatically. Only your message and the source details above are sent. Never include CDL numbers, passwords, or payment details in the message.' },
              { title: 'Screenshots are not available yet', desc: 'There is no screenshot attachment in the feedback form yet. Describe what you tapped, what you expected, and what happened instead. That description is what support works from.' },
              { title: 'Replies and the public door', desc: 'If support replies, the reply arrives by email at the address on your account and is recorded on your feedback. No response-time promise is made. Signed-out visitors use the Contact page or support@haultrackerpro.com, which is a separate public door from in-app feedback.' },
            ].map((item) => (
              <div key={item.title} className="p-4 rounded-xl border border-border bg-card shadow-card">
                <h3 className="text-sm font-bold font-heading mb-1">{item.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ASSISTANT CONTROL AND GUIDED HELP */}
      <section id="assistant-guided-help" className="border-y border-border">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-3">Assistant control, My drivers, and Guided Help (free)</h2>
          <p className="text-sm text-muted-foreground text-center mb-8">Help is free and built in. Guided Help uses built-in rules, not paid AI, and Optional AI is off and not available yet, even on paid plans.</p>
          <div className="space-y-3">
            {[
              { title: 'Driver: who can help you', desc: 'Open Assistant control to see pending invites, active assistants, and past assistants. The verdict at the top says Checking while it loads; it never claims nobody has access before the check finishes. Invite by exact email, pick a preset or exact permissions, and set an expiry. Cancel stops a pending invite; revoke ends active access right away.' },
              { title: 'Assistant: My drivers home', desc: 'Assistants land on My drivers home: today\'s work queue first, then the drivers they already help in clean rows (tap What this driver lets you do for permissions and quick actions, Start managing opens that driver), then pending invitations and the free-3 plan line below, and Switch driver while helping. Back to my drivers returns home. On an invite, Not now accepts nothing; the invitation stays waiting until it expires or the driver cancels it. There is no assistant leave button yet; ask the driver to remove you.' },
              { title: 'Free-3, then Agency', desc: 'A direct assistant pays no HaulTrackerPro fee and can help up to 3 Pro or trial drivers free. A 4th driver client needs Agency Starter at $29/month after a 7-day trial, covering up to 10 clients, and paid agency clients can stay on Driver Free.' },
              { title: 'Telegram for assistants, agencies, and admin', desc: 'Assistant: accept the driver invite with your exact invited email first, then open the @HaulTrackerBot Mini App and sign in with that same account; signing in inside Telegram links your Telegram automatically (Try linking again only if shown), and you see only drivers who approved you, never billing or account settings. Agency: there is no Agency bot or Mini App door and agency membership grants no Telegram or Dispatch access; an agency person links a personal Telegram only through Driver Settings or Recruiter Settings if they also hold one of those workspaces, and that link grants no agency access by itself. Admin is platform-only oversight with no Admin Telegram connect or alert door: an admin alone gets no conversation bot alerts, and an admin who also drives or recruits links from that Driver or Recruiter Settings card, with alerts following that role and thread only. For every role, joining a Telegram group grants nothing.' },
              { title: 'Guided Help (free) vs Optional AI', desc: 'On a phone, tap More in the bottom bar, then Guided Help (free); on a computer, use the round Guided Help button. It gives step-by-step topics and links that match your role. It does not read your account numbers in the question box. Optional AI is a separate, off-by-default door and is not the guide. Full steps live in the roles and access guide.' },
            ].map((s) => (
              <div key={s.title} className="p-4 rounded-xl border border-border bg-card shadow-card">
                <h3 className="text-sm font-bold font-heading mb-1">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="text-center mt-6">
            <Button asChild variant="link" className="text-sm font-bold">
              <Link to="/docs/roles-access-relationships">Read the assistant guide <ArrowRight className="ml-1 h-3 w-3" /></Link>
            </Button>
          </div>
        </div>
      </section>

      {/* AGENCY PACKAGES */}
      <section id="agency-packages" className="border-b border-border">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-3">Agency packages, share link, and driver approval</h2>
          <p className="text-sm text-muted-foreground text-center mb-8">For back-office agencies selling paperwork help to drivers. Nothing starts until the driver approves the exact access.</p>
          <div className="space-y-3">
            {[
              { title: '1. Create a package drivers can pick', desc: 'Open Agency, then Packages, then New package. Name the help (for example Monthly Bookkeeping Support), say what is included, write the price drivers see and how often, and suggest the access you need: Paperwork sees loads and reports and adds expenses and fuel; Bookkeeper adds settlements view and report export; Full Office runs the office day to day. Suggested access is a suggestion only. Keep the package Active so drivers can pick it; Inactive stays hidden. Plan limits: Starter 3 active packages, Team 25, Growth 100, Scale 250.' },
              { title: '2. Share with drivers who may hire you', desc: 'Open Agency, Setup & Billing, and copy your link under Share with drivers who may hire you. Post it in your TikTok bio or a TikTok video, on Facebook or in a Facebook group, send it on WhatsApp to a driver you know, or turn it into a QR code for a flyer or business card. You can also set a short name so the link ends in /a/your-name.' },
              { title: '3. Driver picks a package and requests help', desc: 'The driver opens your link, signs in, picks a package (or sends a request without one), and sends the request. Sending a request gives your agency no access to their account. Package price is display text only: HaulTrackerPro does not charge the driver or process your service payment. You agree and collect payment outside the platform.' },
              { title: '4. You assign, the driver approves access', desc: 'The request lands in Agency, Requests. Assign a team member there. The driver then approves the exact access that person gets, and only then can you act on their account. Drivers can revoke access anytime. Billing, account deletion, and inviting other assistants are never included. Work then lands in your work queue, and you only see what the driver approved.' },
              { title: 'Plans, trial, and help', desc: 'Agency Starter is $29/month after a 7-day trial with no card upfront, covering 2 members, 10 active driver clients, and 3 active packages. Team is $79/month (5/25/25), Growth $149/month (15/100/100), Scale $249/month (25/250/250); more than 250 active clients needs a custom plan. Paid agency clients can stay on Driver Free. On the Agency page, Guided Help (free) opens built-in step-by-step help, not paid AI; Optional AI is off and not available yet, even on paid plans. Back to Workspaces at the top returns to the workspace picker.' },
            ].map((s) => (
              <div key={s.title} className="p-4 rounded-xl border border-border bg-card shadow-card">
                <h3 className="text-sm font-bold font-heading mb-1">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* GETTING STARTED */}
      <section className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
        <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-8">Getting Started Checklist</h2>
        <div className="space-y-3">
          {checklist.map((item, i) => (
            <div key={i} className="flex items-center gap-4 p-4 rounded-xl border border-border bg-card shadow-card">
              <span className="h-8 w-8 rounded-full bg-primary/10 text-primary font-bold text-sm flex items-center justify-center shrink-0">{i + 1}</span>
              <span className="text-sm font-semibold">{item}</span>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-border bg-muted/30">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-8">Frequently Asked Questions</h2>
          <Accordion type="single" collapsible className="space-y-2">
            {faqs.map((faq, i) => (
              <AccordionItem key={i} value={`faq-${i}`} className="border rounded-xl px-4 bg-card shadow-card">
                <AccordionTrigger className="text-sm font-semibold text-left hover:no-underline">{faq.q}</AccordionTrigger>
                <AccordionContent className="text-sm text-muted-foreground leading-relaxed">{faq.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
          <div className="text-center mt-6">
            <Button asChild variant="link" className="text-sm font-bold">
              <Link to="/faq">View Full FAQ <ArrowRight className="ml-1 h-3 w-3" /></Link>
            </Button>
          </div>
        </div>
      </section>

      {/* CONTRACT PROTECTION */}
      <section className="border-t border-border">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-14 sm:py-20">
          <h2 className="text-2xl sm:text-3xl font-black font-heading text-center mb-3">How Contract Protection Works</h2>
          <p className="text-sm text-muted-foreground text-center mb-10 max-w-2xl mx-auto">
            HaulTrackerPro helps drivers review recruiter-sent contracts before approving, signing, or being marked hired.
          </p>
          <div className="grid gap-5 sm:grid-cols-2">
            {[
              { num: '01', title: 'Recruiter uploads the contract', desc: 'The recruiter uploads a text-based PDF contract (25 MB max; image/scanned contracts cannot be risk-reviewed yet) so the driver can review it.' },
              { num: '02', title: 'Built-in checks read the document', desc: 'HaulTrackerPro extracts text and key details with rule-based checks to make the contract easier to review at a glance.' },
              { num: '03', title: 'Plain-English risk flags', desc: 'Drivers see possible red flags and key points in plain language. This is informational only — not legal advice.' },
              { num: '03b', title: 'Optional: Plain-English Clause Rewrite (Driver Pro)', desc: 'Driver Pro users can paste a confusing clause into the Plain-English Clause Rewrite tool to get a clearer explanation, concern points, and questions to ask the recruiter. Informational only — not legal advice.' },
              { num: '04', title: 'Ask about the contract', desc: 'Under the summary or any flagged clause, the driver can ask the recruiter a question. It is tagged to that exact contract version or clause and lands in the same private conversation, with an inbox and bot alert if alerts are on. HaulTrackerPro does not answer contract questions, and this is not legal advice.' },
              { num: '05', title: 'Driver reviews and decides', desc: 'The driver can approve the contract, reject it, or request changes before moving forward. Quick approve, decline, request-change, and sign actions sit in the Ask box and are posted to the same conversation.' },
              { num: '06', title: 'Driver records approval / signature', desc: 'When the driver approves, HaulTrackerPro stores a platform record of consent tied to that contract version. It is not a DocuSign-equivalent or qualified electronic signature.' },
              { num: '07', title: 'Hired status is protected', desc: 'Recruiters cannot mark a driver hired until the driver approves the current contract. If the driver also signs, HaulTrackerPro stores an in-app signature record.' },
            ].map((s) => (
              <div key={s.num} className="p-5 rounded-2xl border border-border bg-card shadow-card">
                <span className="text-xs font-bold text-primary tracking-wider">STEP {s.num}</span>
                <h3 className="text-base font-bold font-heading mt-1 mb-1.5">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground text-center mt-8 max-w-2xl mx-auto">
            Contract checks are rule-based and informational only. Always read the full contract before approving or signing.
          </p>
        </div>
      </section>

      {/* FINAL CTA */}
      <section className="border-t border-border">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 sm:py-24 text-center">
          <h2 className="text-2xl sm:text-4xl font-black font-heading mb-3">Stop Guessing. Start Tracking.</h2>
          <p className="text-muted-foreground mb-8 max-w-lg mx-auto">
            Use HaulTrackerPro to track loads, expenses, fuel, and real profit in one place.
          </p>
          <Button asChild size="lg" className="rounded-xl font-bold text-base px-10">
            <Link to="/pricing">Start Tracking Free <ArrowRight className="ml-1 h-4 w-4" /></Link>
          </Button>
        </div>
      </section>

      {/* Related Guides */}
      <section className="max-w-5xl mx-auto px-4 sm:px-6 pb-16">
        <RelatedGuidesSection currentPath="/how-to-use-haultrackerpro" />
      </section>
    </div>
  );
}
