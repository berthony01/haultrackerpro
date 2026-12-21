import {
  Building2, Briefcase, Users, ShieldCheck, BarChart3, FileSignature,
  CreditCard, FileText, Sparkles, AlertCircle, Mail, ClipboardList, ClipboardPaste, Eye, Share2,
} from 'lucide-react';


export interface RecruiterFeature {
  icon: typeof Building2;
  title: string;
  description: string;
}

export interface RecruiterFeatureCategory {
  category: string;
  features: RecruiterFeature[];
}

export const recruiterFeatureList: RecruiterFeatureCategory[] = [
  {
    category: 'Recruiter Profile & Trust',
    features: [
      { icon: Building2, title: 'Recruiter Profile', description: 'Provide recruiter name, company name, valid recruiter email, a valid company phone, and company type. A company website is optional. A DOT or MC number is required only for Carrier / Motor Carrier company type. A complete, active recruiter profile with current posting terms accepted unlocks standard posting — no admin approval or paid plan required.' },
      { icon: ShieldCheck, title: 'Verified Recruiter Badge Review', description: 'A separate trust-display process. HaulTrackerPro reviews eligible recruiter profiles for the Verified Recruiter badge on driver listings. Pending or rejected badge review does not by itself disable standard posting.' },
      { icon: AlertCircle, title: 'Status Visibility', description: 'See your profile eligibility state and badge review status at a glance — plus any reviewer notes.' },
    ],
  },
  {
    category: 'Post Structured Opportunities',
    features: [
      { icon: Briefcase, title: 'Structured Opportunity Form', description: 'Capture pay model, CPM/percentage/flat, deductions, deadhead, escrow, home time, equipment, and bonuses in a clear schema drivers actually understand.' },
      { icon: ClipboardPaste, title: 'Paste Opportunity to Auto-Fill', description: 'Paste an existing job post, recruiter pitch, or rate sheet and smart tools extract the structured opportunity fields into the form for you. You review and edit every extracted field before submitting. The extractor itself does not save anything — nothing is saved as an opportunity until you save a draft or publish from the form.' },

      { icon: ClipboardList, title: 'Opportunity Manager', description: 'Edit, pause, close, or resubmit your opportunities. See active vs draft vs closed status at a glance.' },
      { icon: Eye, title: 'View Counts', description: 'See how many drivers have viewed each opportunity so you know what is resonating.' },
      { icon: ShieldCheck, title: 'Active Opportunity Limits by Plan', description: 'Recruiter Standard includes 1 active opportunity with unlimited drafts. Starter includes 5 active opportunities, Growth includes 15, and Fleet includes 25 active opportunities for existing or included Fleet access — new standalone Fleet checkout is unavailable. Drafts are always unlimited; only active listings count toward your plan limit.' },
    ],
  },
  {
    category: 'Applicant Pipeline',
    features: [
      { icon: Users, title: 'Driver Requests Dashboard', description: 'Every driver application appears in your pipeline with the driver’s submitted profile details and message. Phone and email are revealed only after the driver approves a separate contact request.' },
      { icon: Users, title: 'Conversations With Drivers', description: 'Recruiter inbox separate from the Driver inbox, each with its own unread count and unread, open, requested, and total summaries. Neutral Driver label, contact details only after driver-approved contact release, Report and Block in every thread, and view-only staff who can read but cannot reply. Contract Ask box questions arrive tagged to the exact contract version or clause in the same thread.' },
      { icon: ClipboardList, title: 'Status Workflow', description: 'Move applicants through the recruiter-controlled stages available in the dashboard. Hired status remains protected by the contract-approval workflow and cannot be set directly before the required driver decision.' },
      { icon: Mail, title: 'Driver Contact Snapshot', description: 'Review the driver’s available profile details in the application pipeline. Private phone and email details appear only after the driver approves your contact request.' },
      { icon: BarChart3, title: 'Response & Conversion Stats', description: 'View Total Applicants, Open Applicants, Hired Drivers, and Hire Rate on the Recruiter Dashboard.' },
    ],
  },
  {
    category: 'Contract Protection',
    features: [
      { icon: FileText, title: 'Recruiter Contract Management (Growth & Fleet)', description: 'The recruiter contract-management dashboard and contract upload/management interface let Growth and Fleet recruiters attach the text-based PDF contract you want a driver to sign directly to an application. Image/scanned contracts cannot be risk-reviewed yet.' },
      { icon: Sparkles, title: 'Contract Risk Checks (Growth & Fleet)', description: 'HaulTrackerPro extracts key contract details and surfaces plain-English risk flags for the driver on Growth and Fleet recruiter plans. Informational only, not legal advice.' },
      { icon: FileSignature, title: 'Driver Review, Decision & In-App Signature (Universal)', description: 'Every driver can view the contract sent by a recruiter, approve, request changes to, reject, or record an optional in-app signature. Available on every driver plan.' },
      { icon: ShieldCheck, title: 'Hired-Status Workflow Protection (Universal)', description: "Recruiters can't mark a driver hired until the driver approves the current contract. If the driver also signs, HaulTrackerPro stores an in-app signature record. This driver protection is universal and does not depend on the recruiter's paid plan." },
    ],
  },
  {
    category: 'Driver-to-Driver Referrals',
    features: [
      { icon: Share2, title: 'Referral Progress Tracking', description: 'Drivers can refer other drivers to your opportunities. You see each referral in your pipeline and can move it through new, contacted, interviewed, hired, closed, or marked paid externally.' },
      { icon: ClipboardList, title: 'External Referral Terms', description: 'Set your own referral terms — bonus amount, when a bonus may be paid externally, and conditions — directly on your recruiter profile so referring drivers see what you offer up front.' },
      { icon: BarChart3, title: 'Referral Analytics', description: 'See referral volume, hire rate, and top referring drivers across your opportunities so you can lean into what works.' },
      { icon: AlertCircle, title: 'Paid Externally by Recruiter', description: 'HaulTrackerPro tracks referral progress only. Referral bonuses, if offered, are paid externally by you according to your terms — HaulTrackerPro does not process, hold, or guarantee referral payments.' },
    ],
  },
  {
    category: 'Proof, Reviews & Creator Referrals',
    features: [
      { icon: ShieldCheck, title: 'Verified Reviews & Separate Scores', description: 'Free for every verified driver. Recruiter Score and Company Score are separate and show only after at least 3 verified reviews with count and date range. Respond and appeal, never edit, delete, or withdraw a driver review.' },
      { icon: FileText, title: 'Dispatcher & Recruiter Proof', description: 'Proof stays private until shared. A dated PDF snapshot carries a live QR only when a private share link or published public page exists. Revoking a private link does not unpublish a public page, and a downloaded PDF stays readable.' },
      { icon: Users, title: 'Driver Report Card', description: 'Rate only drivers you actually worked with, across five categories with a factual basis. The driver sees the rating, can dispute factual errors, and controls sharing. No secret blacklist or ranking.' },
      { icon: Share2, title: 'Creator Referral Marketplace', description: 'Creators share bonus-enabled jobs with tracked links or QR codes, content kits, and disclosure. Credit requires application through the link plus driver consent. Bonus terms lock at credited-referral creation, payment is external, and the creator/referrer confirms receipt.' },
    ],
  },
  {
    category: 'Billing & Account',
    features: [
      { icon: CreditCard, title: 'Stripe-Powered Subscriptions', description: 'Starter and Growth standalone recruiter subscriptions are available through Stripe, billed monthly. Fleet remains preview-only for new standalone subscriptions. No card data ever touches HaulTrackerPro.' },
      { icon: CreditCard, title: 'In-App Billing Portal', description: 'Open Stripe’s secure customer portal from Recruiter Settings to manage the billing details and subscription actions currently enabled for your account. Available options and timing are controlled by the Stripe portal configuration.' },
      { icon: ShieldCheck, title: 'Secure Account Controls', description: 'Email-verified authentication, password reset, and account deletion controls live in Recruiter Settings.' },
    ],
  },
  {
    category: 'Company Dispatch & Telegram Mini App',
    features: [
      { icon: Users, title: 'Connect Drivers with Consent', description: 'The company owner invites a driver by verified HaulTrackerPro account email. A driver must accept the company connection before assigned loads can be created. Recruiting applications are separate.' },
      { icon: Briefcase, title: 'Shared Company Dispatch Board', description: 'Authorized company owners and staff can view connected-driver loads in website Dispatch or the signed Telegram Mini App. Posting opportunities and assigning Dispatch loads are different workflows. Load creation and status changes require their own staff permissions.' },
      { icon: ShieldCheck, title: 'Telegram Group Loads', description: 'Driver and dispatcher each need an account and role first; dispatcher and safety are invite-only. Bind the group to the driver, make the bot a group admin with Pin Messages permission, drop the load in the group (no command needed, /load optional), review, and tap Confirm. The bot pins the Active Load card; the driver taps Accept or Reject and the status buttons through Delivered and Upload POD. Send /status in the bound driver group to refresh the existing pinned Active Load card. The bot edits that same card in place and updates its Checked time; it does not post a duplicate card while that pinned card can be edited, and it replies visibly: "Status updated. The pinned Active Load card is refreshed." If the card for the current load is not pinned yet, the bot edits that same card in place and pins it. A replacement Active Load card posts only when there is no pinned or current-load card it can edit, or the edit fails; then it pins the replacement and replies visibly: "Status updated. A new Active Load card is posted and pinned." If it cannot pin that replacement, the reply says it is posted but not pinned instead. If there is no active load, it replies, "Status checked. No active load in this group right now." If it cannot pin or refresh the card, the reply says so. Typing "arrived" is not a refresh: it records Arrived Pickup. Typing "arrived delivery" records Arrived Delivery. Cancel Load calls a load off; there is no Undo button. Private driver money never posts to the group; safety can view loads, update status, and get alerts, but cannot dispatch or see/edit pay or settlements; view-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset. Lane history, deadhead, appointment risk, and a 7-day scorecard cover your own data. Ask the bot privately about a driver; Call appears only with driver phone release and consent.' },
    ],
  },
  {
    category: 'Trust & Moderation',
    features: [
      { icon: ShieldCheck, title: 'Admin Oversight', description: 'HaulTrackerPro admins can review, flag, or suspend listings that mislead drivers — keeping the platform credible for both sides.' },
      { icon: AlertCircle, title: 'Transparency Requirements', description: 'Pay claims, deductions, and required fees are surfaced clearly so drivers can compare opportunities on real numbers.' },
      { icon: FileText, title: 'Audit Trail', description: 'Every contract upload, status change, check run, decision, and signature is logged for moderation and dispute support.' },
    ],
  },
  {
    category: 'Settlement Statements (Paid Plans)',
    features: [
      { icon: Users, title: 'Carrier↔Driver Relationships', description: 'Invite a driver into a carrier-to-driver relationship. Once the driver accepts, you can prepare settlement statements for that driver.' },
      { icon: FileText, title: 'Prepare, Finalize, Void & Correct', description: 'Build a settlement draft with line items — load pay, other earnings, reimbursements, deductions, withholdings — then finalize it for the driver, void it, or supersede it with a correction. Issuing carrier settlements requires an active standalone paid recruiter/carrier entitlement plus an active carrier↔driver relationship. An agency-included recruiter entitlement is a recruiting entitlement only and does not grant carrier-issued settlement authority. Agency settlement preparation requires an active paid agency plan plus delegated settlement-management permission, and finalizing additionally requires settlement-finalize permission.' },
      { icon: BarChart3, title: 'Line Total vs Reported Net', description: 'HaulTrackerPro shows the net implied by the visible line items next to the reported net on the statement header, so a difference is visible to both sides. This is a neutral comparison, not an audit.' },
      { icon: ShieldCheck, title: 'Recordkeeping Only — No Money Movement', description: 'HaulTrackerPro does not pay, hold, transfer, escrow, verify, or guarantee any settlement amount. It does not process payroll, send ACH or direct deposit, calculate or remit employer payroll taxes, issue or file employer tax forms, determine worker classification, or determine whether a deduction is lawful. Settlement statements are records; actual payment happens outside the platform between you and the driver.' },
    ],
  },
];



export function generateRecruiterFeatureMarkdown(): string {
  const now = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  let md = `# HaulTrackerPro — Recruiter Feature Overview\n`;
  md += `Generated: ${now}\n\n---\n\n`;
  for (const cat of recruiterFeatureList) {
    md += `## ${cat.category}\n\n`;
    for (const f of cat.features) {
      md += `### ${f.title}\n${f.description}\n\n`;
    }
  }
  md += `---\n© ${new Date().getFullYear()} HaulTrackerPro. All rights reserved.\n`;
  return md;
}

export function downloadRecruiterFeatureSheet() {
  const md = generateRecruiterFeatureMarkdown();
  const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'HaulTrackerPro-Recruiter-Features.md';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking synchronously can cancel the download before the browser
  // starts it; give the click time to take effect first.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
