import { Truck, Receipt, Calculator, Route, ClipboardPaste, ClipboardList, DollarSign, BarChart3, Sparkles, Target, TrendingUp, CalendarDays, Bell, Download, FileText, Filter, Settings, Calendar, Globe, Building2, UserCheck, Shield, DatabaseBackup, Trash2, AlertCircle, Trophy, Mic, Camera, ParkingCircle, Users, FileCheck, FileSignature, ShieldCheck } from 'lucide-react';

export interface Feature {
  icon: typeof Truck;
  title: string;
  description: string;
  pro?: boolean;
}

export interface FeatureCategory {
  category: string;
  features: Feature[];
}

export const featureList: FeatureCategory[] = [
  {
    category: 'Core Tracking (Free)',
    features: [
      { icon: Truck, title: 'Load Tracking', description: 'Log every load with pickup/dropoff locations, miles, rate per mile, fees, and detailed notes.' },
      { icon: Receipt, title: 'Expense Tracking', description: 'Track fuel, maintenance, tolls, insurance, and every cost category that impacts your bottom line.' },
      { icon: Route, title: 'Multi-Stop Loads', description: 'Add multiple pickup and dropoff stops per load with detention time tracking at each stop.' },
      { icon: ClipboardPaste, title: 'Paste Load Parser (5 per week)', description: 'Paste load details from any source and auto-populate your load form — no manual entry needed. Free users get 5 parses per week.' },
      { icon: DollarSign, title: 'Estimated vs Actual Pay', description: 'Compare what you expected to earn against what you actually received to catch pay discrepancies.' },
      { icon: Calculator, title: 'Net Profit Calculation', description: 'See real net profit per load after all expenses — not just gross revenue.' },
      { icon: Route, title: 'Deadhead Awareness', description: 'Track deadhead miles and percentage to understand how empty miles impact your earnings.' },
      { icon: Sparkles, title: 'Smart Multi-Stop Paste Detection', description: 'When you paste load details with numbered stops (1#:, 2#:), the system auto-detects them, toggles multi-stop mode, and pre-fills each stop location for you.' },
      { icon: DollarSign, title: 'Driver Pay Model Support', description: 'Built for every 1099 setup: owner-operators (loaded miles only), 1099 contractors (paid for total miles including empty), lease-purchase drivers (loaded + deadhead at separate rates), flat-rate loads, and manual overrides. Pick a per-load pay model or set a default in Settings — profit and effective RPM stay accurate either way.' },
    ],
  },
  {
    category: 'Contract Protection',
    features: [
      { icon: FileText, title: 'Contract Ask Box', description: 'Drivers ask about the contract under the summary, or about one flagged clause under that clause. The question is tagged to that exact contract version or clause and lands in the same private conversation, with quick approve, decline, request-change, and sign actions. HaulTrackerPro does not answer contract questions; not legal advice.' },
      { icon: FileText, title: 'Recruiter Contract Upload', description: 'Recruiters can upload contract documents directly into the opportunity workflow.' },
      { icon: Sparkles, title: 'Contract Reading (smart tools)', description: 'HaulTrackerPro extracts key contract details so drivers can review the information in a clearer format.' },
      { icon: AlertCircle, title: 'Contract Risk Flags (smart tools)', description: 'Drivers see plain-English risk flags and summaries for terms that may deserve closer attention. Informational only — not legal advice.' },
      { icon: FileCheck, title: 'Driver Review & Decision', description: 'Drivers can approve, reject, or request changes before moving forward.' },
      { icon: FileSignature, title: 'In-App Signature Record', description: 'Drivers can record approval with a platform signature record tied to the contract version. Not a DocuSign-equivalent or qualified electronic signature.' },
      { icon: Shield, title: 'Hired-Status Protection', description: "Recruiters can't mark a driver hired until the driver approves the current contract. If the driver also signs, HaulTrackerPro stores an in-app signature record." },
      { icon: Sparkles, title: 'Plain-English Clause Rewrite (Pro)', description: 'Driver Pro users can paste a confusing clause and get a plain-English explanation, concern points, and questions to ask the recruiter before approving. Informational only — not legal advice.', pro: true },
      { icon: ShieldCheck, title: 'Admin Moderation', description: 'HaulTrackerPro can review contract-related disputes, abuse reports, and moderation issues when needed.' },
    ],
  },
  {
    category: 'Profit Intelligence — Built To Protect Your Money (Pro)',
    features: [
      { icon: Target, title: 'Score A Load Before You Take It', description: 'Paste a load and get a quick read on whether the rate, miles, deadhead, and broker actually pencil out — scored against your own lane and operating history, not a generic average. Available right inside the load form before you commit.', pro: true },
      { icon: BarChart3, title: 'See Your Best & Worst Lanes', description: 'Dashboard cards show which lanes pay you the most, which ones quietly lose money, which brokers pay reliably, and where your margin is leaking — automatically computed from your own load history. No setup.', pro: true },
      { icon: AlertCircle, title: 'Get Warned Before Money Slips', description: 'Plain-language alerts when a lane goes weak, a broker pays slow, your margin or deadhead drifts the wrong way, or an invoice is aging unpaid — plus a weekly closeout summary of lanes to repeat, lanes to avoid, and brokers to watch.', pro: true },
      { icon: CalendarDays, title: 'A Clear Read On Your Week', description: 'Every Monday and Tuesday, a single dashboard card recaps last week: the top lane to repeat, the lane to avoid, and the broker to watch — so this week starts with a plan instead of a guess. Dismissable per ISO week.', pro: true },
    ],
  },
  {
    category: 'Smart tools and document reading (Pro)',
    features: [
      { icon: Mic, title: 'Voice Expense Logging (smart tools)', description: 'Dictate expenses hands-free and smart tools read the amount, category, and notes automatically.', pro: true },
      { icon: Camera, title: 'Receipt & Screenshot OCR Scanning', description: 'Snap a photo of a receipt or screenshot; it is read on your device (never uploaded) and expense details are extracted for your review.', pro: true },
      { icon: Camera, title: 'Rate Con Scanning (smart tools)', description: 'Scan a screenshot of your rate con on your device (never uploaded) and smart tools extract pickup, dropoff, miles, rate, and multi-stop details for your review.', pro: true },
      { icon: ClipboardPaste, title: 'Paste Load Parser (Unlimited)', description: 'Unlimited paste-to-form load parsing with no weekly cap.', pro: true },
      { icon: Sparkles, title: 'Smart Weekly Business Report', description: 'Smart-tool narrative summary of your week — highlights best/worst loads, deadhead issues, and actionable recommendations.', pro: true },
      { icon: Target, title: 'Smart Lane Advice', description: 'smart tools check your load history and recommends your most profitable lanes with optimization tips.', pro: true },
      { icon: Calculator, title: 'Smart Tax Tips', description: 'Smart-tool quarterly tax tips based on your expense patterns to help maximize deductions.', pro: true },
      { icon: Route, title: 'Deadhead Mile Parsing', description: 'Paste loads with deadhead miles and the parser separates them from line-haul miles automatically. Choose how deadhead is paid in the load form before saving.', pro: true },
    ],
  },
  {
    category: 'Your Private Tools',
    features: [
      { icon: ParkingCircle, title: 'Private Parking Spots', description: 'Save parking spots you trust and only you see them. Free on every plan. HaulTrackerPro does not promise live public parking availability.', pro: false },
      { icon: Download, title: 'Parking Expense Export (CSV + PDF)', description: 'Export your own logged parking expenses weekly or monthly to submit with load paperwork. Free on every plan: your data is yours.', pro: false },
    ],
  },
  {
    category: 'Advanced Insights (Pro)',
    features: [
      { icon: TrendingUp, title: 'RPM Trend Analysis', description: 'Track your rate per mile over time to spot pricing trends and negotiate better rates.', pro: true },
      { icon: BarChart3, title: 'Deadhead % Tracking', description: 'Visualize your deadhead percentage trend to minimize empty miles and maximize efficiency.', pro: true },
      { icon: Receipt, title: 'Expense Breakdown by Category', description: 'See where your money goes with a detailed category-by-category expense breakdown chart.', pro: true },
      { icon: Trophy, title: 'Money Health', description: '4 money metric breakdowns (RPM, deadhead, expenses, profit trend) from your own records, each with a plain next action. No rank, tiers, medals, or points.', pro: true },
      { icon: CalendarDays, title: 'Weekly Closeout Snapshots', description: 'Close out each week with a snapshot of loads, miles, revenue, and profit — plus a Week in Review that flags your best/worst loads, deadhead issues, and missing payments.', pro: true },
      { icon: AlertCircle, title: 'Money Alerts', description: 'Automatic money warnings from your numbers. No AI. Advanced Money Alerts with dollar impact for profit drops, RPM dips, and expense ratio warnings — so you see exactly how much each issue is costing you.', pro: true },
    ],
  },
  {
    category: 'Tax Planning',
    features: [
      { icon: Calculator, title: 'Basic Tax Set-Aside Estimate', description: 'See a single estimated tax owed number based on your federal and state tax rates.' },
      { icon: Calculator, title: 'Full Tax Breakdown', description: 'Detailed federal, state, and self-employment tax calculation with buffer and calculation base options.', pro: true },
      { icon: Bell, title: 'Quarterly Tax Reminders', description: 'Get dashboard reminders before IRS quarterly estimated tax due dates so you never miss a payment.', pro: true },
      { icon: Download, title: 'Tax Calendar Export (.ics)', description: 'Download a .ics calendar file with all four quarterly due dates and built-in reminder alarms.' },
    ],
  },
  {
    category: 'Dashboard & Analytics (Free)',
    features: [
      { icon: BarChart3, title: 'Profit Overview', description: 'At-a-glance financial summary showing revenue, expenses, net profit, and key metrics.' },
      { icon: Sparkles, title: 'Smart Chips', description: 'Dynamic KPI badges highlighting your top stats like best rate per mile and weekly earnings.' },
      { icon: Target, title: 'Weekly Focus Card', description: 'Actionable weekly insights showing what to focus on to improve your profitability.' },
      { icon: TrendingUp, title: 'Performance Trends', description: 'Net Profit and Revenue vs Expenses charts showing your financial trends over time.' },
    ],
  },
  {
    category: 'Reports & Exports',
    features: [
      { icon: FileText, title: 'CSV Export', description: 'Export your load and expense data as CSV files for spreadsheets or bookkeepers.' },
      { icon: FileText, title: 'PDF Reports', description: 'Generate branded, professional PDF reports with summary totals and clean formatting — ready for tax prep, bookkeepers, or dispute resolution.', pro: true },
      { icon: DatabaseBackup, title: 'Full Data Export', description: 'Download all your core account and operational data as a single JSON file for backup or migration. Paginated with no silent row cap. Includes your loads, expenses, settlements, saved parking spots, saved opportunities, applications, referrals, document records and more. Derived analytics and other users private data are excluded; document files themselves are listed by record, not embedded.' },
      { icon: Filter, title: 'Date Range Filtering', description: 'Filter all reports and views by custom date ranges — weekly, monthly, quarterly, or custom.' },
    ],
  },
  {
    category: 'Settlement Statements & Reconciliation',
    features: [
      { icon: FileText, title: 'View Finalized Settlement Statements', description: 'Carriers and agencies you have an accepted relationship with can issue you a finalized settlement statement. You can open the statement, its line items, and its reported net on every driver plan — Free and Pro.' },
      { icon: FileCheck, title: 'Basic Reconciliation (Free)', description: 'Confirm or clear the load match on a settlement line so your own load records line up with what the company reported. Available on every driver plan. Driver Free also includes one settlement-short flag preview on your first short statement; Driver Pro flags every short statement.' },
      { icon: Sparkles, title: 'Advanced Reconciliation (Pro)', description: 'Driver Pro adds refreshing and rejecting suggested load matches so you can work through a long statement faster.', pro: true },
      { icon: ClipboardList, title: 'Manual Outside-Settlement Records (Pro)', description: 'Driver Pro can create a manual settlement record for a statement you received outside HaulTrackerPro, so your reconciliation history stays in one place.', pro: true },
      { icon: BarChart3, title: 'Settlement Verdict First', description: 'Open a statement and read the verdict first: expected gross, paid gross, accessorials, reimbursements, deductions, expected net, reported net, any short amount or No short amount found, and the next action. Then check the lines below. A short verdict is informational, not proof of underpayment. Basic reconciliation is free; Pro flags every short statement.' },
      { icon: BarChart3, title: 'Line Total vs Reported Net', description: 'HaulTrackerPro shows the net implied by the visible line items next to the reported net on the statement header, so a difference is visible instead of hidden. This is a neutral comparison, not an accusation or an audit.' },
      { icon: Building2, title: 'Carrier & Agency Issuance (Paid)', description: 'Issuing a carrier settlement requires an active standalone paid recruiter/carrier entitlement plus an active carrier↔driver relationship. An agency-included recruiter entitlement is a recruiting entitlement only and does not grant carrier-issued settlement authority. Preparing settlements inside an Agency Workspace requires an active paid agency plan plus delegated settlement-management permission; finalizing additionally requires settlement-finalize permission. The recipient driver being Free or Pro does not gate paid agency preparation.' },
      { icon: Shield, title: 'Recordkeeping Only — No Money Movement', description: 'HaulTrackerPro does not pay, hold, transfer, escrow, verify, or guarantee any settlement amount. It does not process payroll, send ACH or direct deposit, calculate or remit employer payroll taxes, issue or file employer tax forms, determine worker classification, or determine whether a deduction is lawful. Settlement statements are records; actual payment happens outside the platform between you and the company.' },

    ],
  },
  {
    category: 'Settings & Customization',
    features: [
      { icon: Shield, title: 'Driver Settings Grouped Defaults', description: 'Smart defaults are already on and Settings opens grouped with every group closed: Profile, Pay defaults, Reports & taxes, Help, privacy & legal, Telegram & assistants, Notifications, Plan & billing, and Your data. One Save pay defaults button, one free upgrade button, and export or delete from Your data.' },
      { icon: Shield, title: 'Guided Help (Free)', description: 'Step-by-step help topics and links matched to your role, using built-in rules, not paid AI. Optional AI is off and not available yet, even on paid plans, and Guided Help does not read your account numbers in the question box.' },
      { icon: DollarSign, title: 'Pay Type Configuration', description: 'Choose between CPM (cost per mile) or percentage-based pay structures to match your carrier agreement.' },
      { icon: Calendar, title: 'Custom Week Start', description: 'Set your preferred week start day to align with your carrier or personal scheduling.' },
      { icon: Globe, title: 'Multi-Currency Support', description: 'Select your preferred currency for all financial displays and exports.' },
      { icon: Building2, title: 'Company Profile', description: 'Store your company name and start date for use in reports and exports.' },
      { icon: UserCheck, title: 'Guided Onboarding', description: 'Step-by-step setup wizard to configure your account and start tracking in under 30 seconds.' },
    ],
  },
  {
    category: 'Account & Security',
    features: [
      { icon: Shield, title: 'Secure Authentication', description: 'Email-based authentication with mandatory verification and leaked-password protection — your financial data stays private and encrypted.' },
      { icon: Trash2, title: 'Complete Account Deletion', description: 'Export first, then permanently delete your personal login from Settings. Personal operational records are targeted for cleanup and owned subscriptions are cancelled in the deletion flow. Shared, audit, billing, application, signature, security, dispute, legal, backup, or third-party-held records may remain, be detached, or be anonymized where necessary. Agency owners must transfer or close the agency through support first. Successful deletion has no self-service undo.' },
    ],
  },
  {
    category: 'Company Dispatch & Telegram',
    features: [
      { icon: Users, title: 'Driver-Approved Company Connections', description: 'A company owner can invite a driver by HaulTrackerPro account email. The verified driver must accept the company connection before company Dispatch can assign that driver a load. This relationship is separate from a job application or assistant delegation.' },
      { icon: Truck, title: 'One Website and Telegram Dispatch Load Ledger', description: 'Authorized company owners and staff can manage connected-driver loads from website Dispatch and the signed Telegram Mini App. New assignments start Pending. Delivery and cancellation require confirmation, and delivery in the Dispatch board requires an actual delivery date. Drivers see assigned loads and status changes in their own account.' },
      { icon: ShieldCheck, title: 'Telegram Group Loads', description: 'Bind a group to the driver and make the bot a group admin with Pin Messages permission. The dispatcher drops the load in the group (no command needed, /load optional), reviews, and taps Confirm. The bot pins the Active Load card; the driver taps Accept or Reject, then En Route, Arrived Pickup, Loaded, Arrived Delivery, Delivered, and Upload POD. Cancel Load calls a load off; there is no Undo button. Private driver money never posts to the group, and safety can view loads, update status, and get alerts, but cannot dispatch or see/edit pay or settlements; view-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset.' },
      { icon: ClipboardList, title: 'Facility Memory', description: 'After Delivered, the driver can optionally rate the facility, add tags and a note, or mark do not send me again. No time cutoff, and it stays private to the company.' },
      { icon: ShieldCheck, title: 'Visible /status Refresh', description: 'Send /status in the bound driver group to refresh the existing pinned Active Load card. The bot edits that card in place and updates its Checked time; it does not post a duplicate card while that pinned card can be edited and replies visibly: "Status updated. The pinned Active Load card is refreshed." If the card for the current load is not pinned yet, the bot edits that same card in place and pins it. A replacement Active Load card posts only when there is no pinned or current-load card it can edit, or the edit fails; then it pins the replacement and replies visibly: "Status updated. A new Active Load card is posted and pinned." If it cannot pin that replacement, the reply says it is posted but not pinned instead. If there is no active load, it replies, "Status checked. No active load in this group right now." Typing arrived records Arrived Pickup, not a refresh.' },
    ],
  },
  {
    category: 'Trust, Proof & Referrals',
    features: [
      { icon: ShieldCheck, title: 'Verified Reviews & Separate Scores', description: 'Free for every verified driver. Review at 30, 60, and 90 days and after leaving, or review a dispatcher after a completed dispatched load. Reviews are anonymous by default. Recruiter Score and Company Score are separate and show only after at least 3 verified reviews. The company can respond and appeal but cannot edit, delete, or withdraw a review; only the driver can update, mark resolved, or withdraw it.' },
      { icon: FileText, title: 'Proof Profiles, PDF & Live QR', description: 'Dispatcher and recruiter proof stays private until shared and shows verified metrics with sample sizes and date ranges. A dated PDF snapshot carries a live QR only when a private share link or published public page exists. Revoking a private link does not unpublish a public page, and a downloaded PDF stays readable.' },
      { icon: Trophy, title: 'Driver Report Card', description: 'Free and owned by the driver. Companies that actually worked with the driver rate five categories with a factual basis. The driver sees every rating, can dispute factual errors, controls sharing, and sees bonus criteria before the period starts. No secret blacklist and no ranking.' },
      { icon: Users, title: 'Creator Referrals', description: 'Share bonus-enabled jobs with a tracked link or QR and paid-referral disclosure. Credit requires application through the link plus driver consent. Self-referrals do not count. Bonuses are company-set, locked at credited-referral creation, paid externally, and confirmed by the creator/referrer.' },
    ],
  },
  {
    category: 'Team & Agency Workflow',
    features: [
      { icon: Users, title: 'Driver Assistants', description: 'Direct driver invitations to a spouse or back-office helper require each inviting driver to have an active Driver Pro plan or an active Pro trial; the invited assistant pays no separate assistant subscription fee and can help up to 3 such drivers free. A 4th driver client needs a paid Agency Workspace. Access always remains driver-approved and permission-based (loads, expenses, fuel, reports, settings). Settlement access follows the same rule: an assistant can view settlements only with settlement view permission, and can manage or finalize only with the matching settlement-management or settlement-finalize permission. Advanced reconciliation and imported statements follow the recipient driver\'s Pro entitlement, never the assistant\'s own plan, and finalizing requires finalize permission plus recipient driver Pro. Every action is logged and you can revoke access any time.' },
      { icon: Users, title: 'Recruiter Home: Pipeline First', description: 'Recruiter home answers who is ready to hire and what job needs attention: pipeline numbers and the next hiring action first, then recent job posts, with pipeline stages, setup checklist, company workspace, and plan detail behind one tap, the same on phone and computer. On a phone, one bottom bar, Home, Dispatch, Postings, Applicants with a new-request badge that stays correct on every recruiter screen and updates as requests arrive and are handled, and More, does all the moving around.' },
      { icon: ClipboardPaste, title: 'Quick Post for Recruiters', description: 'Tap Post Opportunity and paste or forward an existing job post. Missing essentials (pay, home time, equipment, hiring area, route, title) are named, post strength shows readiness, and publishing stays blocked until essentials are complete. One published post from a complete workspace (valid company phone required to show to drivers and the public; website optional) appears in Find Work, the Jobs Mini App, and its public page.' },

      { icon: Shield, title: 'Driver Control Center', description: 'Assistant control at /driver/assistant-control: pending invites, active assistants, and past assistants, with a Checking verdict while it loads that never claims nobody has access early. Invite by exact email with presets or exact permissions and an expiry; cancel stops a pending invite and revoke ends active access right away. Assistants land on My drivers home with today\'s work queue first, driver rows next, pending invitations below, and Not now that accepts nothing.' },
      { icon: Users, title: 'Opportunities and Saved Jobs', description: 'Compare openings from the verdict line of openings, complete listings, and saved jobs. Filter with Saved only, check Showing X of Y, and Reset filters in one tap. Saving only bookmarks a job for you; requesting info is what contacts the recruiter. Listing pay is an estimate, not a guarantee.' },
      { icon: Users, title: 'Conversations Inbox', description: 'Driver and Recruiter inboxes with separate unread counts and unread, open, requested, and total summaries. Requested, active, and closed archive states, search, neutral Driver label, contact details private until approved, and Report and Block in every thread. View-only staff can read granted threads but cannot reply.' },
      { icon: Building2, title: 'Agency Workspace', description: 'Run a multi-driver back-office: Agency Starter ($29/month) covers 2 members, 10 active driver clients, and 3 active packages; Team ($79/month) 5/25/25; Growth ($149/month) 15/100/100; and Scale ($249/month) 25/250/250 (custom beyond 250 active clients), and paid agency clients can stay on Driver Free. Publish service packages, accept private client requests, manage a shared work queue, and track every action in an agency audit log.' },
      { icon: UserCheck, title: 'Driver-Approved Delegation', description: 'Agencies can only act on a driver\'s account after the driver explicitly approves the delegation request — and the driver can revoke it instantly. No silent access.' },
      { icon: Bell, title: 'Waiting-on-Driver Work Items', description: 'When an agency needs driver input on a task, the driver gets an in-app notification with a one-tap response screen at /driver/work-items. No email back-and-forth.' },
      { icon: Globe, title: 'Share With Drivers Who May Hire You', description: 'Each agency gets a share link (haultrackerpro.com/a/your-agency) to post on TikTok or Facebook, send on WhatsApp, or turn into a QR code. Drivers sign in, pick a package, and send a request; submitting a request does not grant any account access. The agency assigns a member and the driver approves the exact access. Package price is display text only.' },
      { icon: Bell, title: 'Assistant & Agency Notifications', description: 'In-app notifications for invites, approvals, work assignments, and waiting-on-driver events. Toggle assistant and agency channels independently in your notification preferences.' },
    ],
  },
];


export function generateFeatureMarkdown(): string {
  const now = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  let md = `# HaulTrackerPro — Feature Overview\n`;
  md += `Generated: ${now}\n\n`;
  md += `For drivers, recruiters, driver assistants, and back-office agencies. Driver Assistants and Agencies can use HaulTrackerPro as a side-hustle / agency workflow to manage approved driver clients. Access is always driver-approved and permission-based. HaulTrackerPro does not currently process payments between drivers and assistants or agencies, and does not guarantee income or clients.\n\n`;
  md += `Settlement statements in HaulTrackerPro are recordkeeping and reconciliation records only. HaulTrackerPro does not process payroll, pay drivers, send ACH or direct deposit, calculate or remit employer payroll taxes, issue or file employer tax forms, determine worker classification, or determine whether a deduction is lawful.\n\n`;

  md += `---\n\n`;

  for (const cat of featureList) {
    md += `## ${cat.category}\n\n`;
    for (const f of cat.features) {
      md += `### ${f.title}${f.pro ? ' (Pro)' : ''}\n${f.description}\n\n`;
    }
  }

  md += `---\n\n`;
  md += `© ${new Date().getFullYear()} HaulTrackerPro. All rights reserved.\n`;
  return md;
}

export function downloadFeatureSheet() {
  const md = generateFeatureMarkdown();
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'HaulTrackerPro-Features.md';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking synchronously can cancel the download before the browser
  // starts it; give the click time to take effect first.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
