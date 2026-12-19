/**
 * Deterministic Free guided-help menus for the floating Guided Help.
 * Static content only: no model calls, no data reads. Every `to` is an existing app route.
 */
import type { GuideAudience } from '@/components/assistant/HaulTrackerAssistantLauncher';

export type GuideLink = { label: string; to: string; hint: string };
export type GuideTopic = {
  id: string;
  label: string;
  body?: string;
  links?: GuideLink[];
  children?: GuideTopic[];
  /** Self-driver only: mounts the canonical DriverWorkConversation (review before save). */
  findWork?: true;
};

const DOCS: GuideLink = { label: 'Help docs', to: '/docs', hint: 'Guides and answers.' };
const ASSISTANT_ACCESS: GuideTopic = {
  id: 'ai-access', label: 'About optional AI',
  body: 'Guided Help is free and uses built-in rules, not AI. Optional AI is a capped paid extra and only runs when your plan and the server allow it. It is off by default.',
  links: [{ label: 'Pricing', to: '/pricing', hint: 'Plans and what they include.' }, { label: 'Privacy Policy', to: '/privacy', hint: 'How help data is handled.' }, { label: 'Contact support', to: '/contact', hint: 'Still stuck? A person can help.' }],
};

export const GUIDE_TOPICS: Record<GuideAudience, GuideTopic[]> = {
  self_driver: [
    { id: 'find-work', label: 'Find work', body: 'Describe the work you want, then review your answers before saving. Nothing is saved automatically.', findWork: true },
    { id: 'opportunities', label: 'Opportunities and saved jobs', body: 'Open Opportunities to compare openings by disclosed pay, operating terms, and listing transparency. The top line tells you how many openings, complete listings, and saved jobs you have. Four compact tiles sit under it: Find Work, your Opportunity Preferences, My Requests, and My Referrals. Use search and filters (employment, team setup, route, trailer, minimum weekly gross, paid deadhead, Saved only) and sort by recommended, newest, transparency, or weekly gross; Clear filters resets them. Saving a job only bookmarks it for you. Nothing is sent to a recruiter until you request info, and your preferences only affect match quality and what approved recruiters see when you request info.', links: [{ label: 'Opportunities', to: '/dashboard?page=opportunities', hint: 'Compare openings and saved jobs.' }, { label: 'Find Work', to: '/find-work', hint: 'Describe the work you want.' }] },
    {
      id: 'loads', label: 'Loads and expenses', body: 'What do you want to record?',
      children: [
        { id: 'add-load', label: 'Add a load', body: 'Enter pay, loaded miles and stops. Estimated pay uses loaded miles × rate plus fees.', links: [{ label: 'Add a load', to: '/dashboard?page=add', hint: 'Open the load form.' }] },
        { id: 'add-expense', label: 'Log an expense or fuel', body: 'Use the quick actions on your dashboard to add an expense or a fuel stop.', links: [{ label: 'Dashboard', to: '/dashboard', hint: 'Quick actions for expenses and fuel.' }] },
      ],
    },
    { id: 'reports', label: 'Reports and profit', body: 'See weekly and monthly profit, and export reports.', links: [{ label: 'Reports', to: '/dashboard?page=reports', hint: 'Weekly and monthly profit.' }] },
    { id: 'company-loads', label: 'Company connections and assigned loads', body: 'Open Company connections to see Requests to review first, then Connected companies, each with a count. Every request shows what you are approving before you tap Accept connection or Decline, and a company can assign loads to your Driver account only after you accept. Disconnecting keeps your records. Pending or cancelled loads do not count as completed earnings. You do not need access to the company Dispatch bot.', links: [{ label: 'Company connections', to: '/driver/company-connections', hint: 'Review and manage company connection requests.' }, { label: 'My loads', to: '/dashboard?page=loads', hint: 'View your assigned and personal loads.' }] },
    { id: 'telegram-group-loads', label: 'Telegram group loads', body: 'If your company binds a Telegram group to you, the dispatcher drops the load in the group (no command needed, /load is optional) and taps Confirm after review. The bot pins the Active Load card. You tap Accept or Reject, then En Route, Arrived Pickup, Loaded, Arrived Delivery, Delivered, and Upload POD. BOL and POD photos can go in the group. Send /status to refresh the same pinned card; the bot replies "Status updated. The pinned Active Load card is refreshed." If there is no load, it replies that there is no active load in the group. Type "arrived" to update the card in place without a repeat card. A called-off load uses Cancel Load; there is no Undo button. Your private money never posts to the group, and safety sees status, not pay. Inside the Mini App you can create an account, sign in, or accept an invite; you only see doors granted to your role.', links: [{ label: 'How-to guide', to: '/how-to-use-haultrackerpro', hint: 'Group loads step by step.' }, { label: 'FAQ', to: '/faq', hint: 'Telegram group load answers.' }] },
    { id: 'facility-memory', label: 'Facility Memory', body: 'After a load is Delivered, you can optionally rate the facility, add tags and a note, or mark do not send me again. There is no time cutoff, and it stays private to your company.', links: [{ label: 'My loads', to: '/dashboard?page=loads', hint: 'Open a delivered load.' }] },
    { id: 'driver-reviews-scores', label: 'Reviews and scores', body: 'Reviews and scores are free for every verified driver; no paid plan is needed. If you were hired through HaulTrackerPro you can review at 30, 60, and 90 days and after leaving, and a completed dispatched load lets you review the dispatcher. Reviews are anonymous by default. Recruiter Score and Company Score are separate and show only after at least 3 verified reviews. Nobody can erase your review: the company can respond and appeal, and only you can update it or mark it resolved.', links: [{ label: 'FAQ', to: '/faq', hint: 'Verified reviews and scores.' }, { label: 'Find Work and applications', to: '/find-work', hint: 'Review after a verified hire.' }] },
    { id: 'driver-report-card', label: 'My Driver Report Card', body: 'Your report card belongs to you and is free. Companies that actually worked with you rate communication, safety, reliability, paperwork, and professionalism. You see every rating, who gave it, and the factual basis; there is no secret blacklist and no ranking. Scores show only after at least 3 eligible verified ratings, you can dispute a factually wrong rating, ratings expire from scores after 12 months, and bonus criteria are shown before the period starts and locked. Private by default: the status pill at the top of your report card shows Private not shared, Private share link active, or Public page published, and no recruiter can see it unless you share it. Sharing controls walk you through 1 Choose what shows, 2 Name your page, 3 Publish or keep private; you choose what your share link and PDF with live QR show, and you can regenerate or revoke the link any time.', links: [{ label: 'FAQ', to: '/faq', hint: 'Driver Report Card answers.' }, { label: 'Company connections', to: '/driver/company-connections', hint: 'Your report card and companies.' }] },
    { id: 'money-health', label: 'Money Health', body: 'Money Health breaks down rate per mile, deadhead, expense control, and profit trend from your own records, with a plain next action for each. No rank, tiers, medals, or points. Driver Free includes one settlement-short flag preview on your first short statement; Pro flags every short statement.', links: [{ label: 'FAQ', to: '/faq', hint: 'What Money Health measures.' }] },
    { id: 'trials', label: 'Preview and 7-day trial', body: 'Paid doors offer a preview plus a 7-day trial with no card required. One trial per plan family, and the 7 days start when you activate it.', links: [{ label: 'Pricing', to: '/pricing', hint: 'Plans, previews and trials.' }] },
    {
      id: 'helpers', label: 'Assistants and work items', body: 'Choose what you want to manage.',
      children: [
        { id: 'assistant-control', label: 'Who can help me', body: 'Open Assistant control to see who has access, who is waiting, and recent activity. To invite: enter the exact email for the assistant, pick Paperwork, Bookkeeper, or Full Office, fine-tune permissions, choose when access ends, then create the invite. They have no access until they sign in with that email and accept. Inviting one direct assistant needs Driver Pro or an active Pro trial; the assistant pays no HaulTrackerPro fee and can help up to 3 Pro or trial drivers free. A 4th driver needs an Agency Workspace (Starter $29/month after a 7-day trial, up to 10 clients). A paid agency can manage you while you stay on Driver Free. Cancel pending invites or revoke active access anytime; pay edits still need your OK.', links: [{ label: 'Assistant access', to: '/driver/assistant-control', hint: 'Permissions you granted.' }, { label: 'Agency approvals', to: '/driver/agency-approvals', hint: 'Agency access requests.' }] },
        { id: 'work-items', label: 'Shared work items', body: 'Tasks shared between you and your helpers.', links: [{ label: 'Work items', to: '/driver/work-items', hint: 'Open your task list.' }] },
      ],
    },
    { ...ASSISTANT_ACCESS, links: [...(ASSISTANT_ACCESS.links ?? []), { label: 'How-to guide', to: '/how-to-use-haultrackerpro', hint: 'Step-by-step help.' }] },
  ],
  recruiter: [
    { id: 'opportunities', label: 'Opportunities', body: 'Create and manage the jobs you post to drivers.', links: [{ label: 'Manage opportunities', to: '/recruiter/manage', hint: 'Post and edit opportunities.' }, { label: 'Recruiter guide', to: '/recruiter/guide', hint: 'How posting works.' }] },
    { id: 'quick-post', label: 'Quick Post a job', body: 'Tap Post Opportunity, then paste or forward your job post. An example and checklist show what complete looks like. Fix any missing essentials (pay, home time, equipment, hiring area, route, title); post strength shows readiness and publishing stays blocked until essentials are complete. A screenshot with job text in its caption works in the bot; a bare screenshot starts a draft and points you to Scan screenshot in the Mini App, where scanning runs on your device for your review. Missing essentials are asked one at a time in the bot. One published post appears in Find Work, the Jobs Mini App, and its public page.', links: [{ label: 'Quick Post guide', to: '/recruiter/guide#quick-post', hint: 'Post a job in minutes.' }, { label: 'Manage opportunities', to: '/recruiter/manage', hint: 'Post and edit opportunities.' }] },
    { id: 'dispatch', label: 'Company Dispatch and Telegram', body: 'Dispatch assigns real loads to drivers who accepted your company connection. It is separate from job postings. Driver and dispatcher each need a HaulTrackerPro account and role first; dispatcher and safety roles are invite-only. Bind the group to the driver and make the bot a group admin with Pin Messages permission. The dispatcher drops the load in the group (no command needed, /load optional), reviews, and taps Confirm. The bot pins the Active Load card; the driver taps Accept or Reject, then En Route, Arrived Pickup, Loaded, Arrived Delivery, Delivered, and Upload POD. BOL/POD photos can go in the group. /status refreshes the same pinned card and replies "Status updated. The pinned Active Load card is refreshed." If there is no load, it replies that there is no active load in the group. "arrived" updates the card in place without a repeat card. Appointment reminders and a dispatcher ETA follow-up keep it moving. Cancel Load calls a load off; there is no Undo button. Private driver money never posts to the group; safety sees status, not pay. Your own lane history, deadhead, appointment risk, and 7-day scorecard are in Dispatch.', links: [{ label: 'Open Dispatch', to: '/dispatch', hint: 'Authorized company load board.' }, { label: 'Dispatch setup guide', to: '/recruiter/guide#dispatch', hint: 'Connect drivers, link Telegram, and use the Mini App.' }] },
    { id: 'ask-the-bot', label: 'Ask the bot or call a driver', body: 'In a private chat with the bot, ask things like "where is Tony" or "did Tony sign", or say "message Tony: ..." to message the driver. A Call button appears only when the driver released their phone number and consented to calls.', links: [{ label: 'Recruiter guide', to: '/recruiter/guide#dispatch', hint: 'Ask the bot privately.' }] },
    { id: 'proof-scores', label: 'Proof profiles and driver scores', body: 'Reviews and scores are free for every verified driver. Recruiter Score (you: honesty, communication, promises kept) and Company Score (the company after hire) are separate, anonymous, verified, and show only after at least 3 reviews with count and date range. Dispatcher and recruiter proof profiles stay private until shared, export to a premium PDF with a live QR code, and Regenerating or revoking stops the old private share link, and any QR code that encodes that private link, from opening the live profile. It does not unpublish a public page; turn off Publish public page and save to close that. A PDF already downloaded stays readable; only its live QR/link stops working. You can respond and appeal a review, never edit or delete it; only the driver can update it or mark it resolved. Creator referrals use a tracked link or QR with disclosure wording and locked bonus terms.', links: [{ label: 'Proof and scores guide', to: '/recruiter/guide#proof-scores', hint: 'Scores, PDF, live QR, creator referrals.' }, { label: 'Open Dispatch', to: '/dispatch', hint: 'Dispatcher proof profile.' }] },
    { id: 'trials', label: 'Preview and 7-day trial', body: 'Paid doors offer a preview plus a 7-day trial with no card required. One trial per plan family, and the 7 days start when you activate it.', links: [{ label: 'Pricing', to: '/pricing', hint: 'Plans, previews and trials.' }] },
    { id: 'applications', label: 'Applications', body: 'Review drivers who applied to your opportunities.', links: [{ label: 'Applications', to: '/recruiter/applications', hint: 'Review driver applications.' }] },
    { id: 'conversations', label: 'Conversations', body: 'Messages with real drivers live in Conversations, separate from this assistant.', links: [{ label: 'Conversations', to: '/conversations', hint: 'Your driver messages.' }] },
    {
      id: 'setup', label: 'Setup and reports', body: 'What do you want to set up?',
      children: [
        { id: 'onboarding', label: 'Finish my recruiter setup', body: 'Complete your company and contact details.', links: [{ label: 'Recruiter setup', to: '/recruiter/onboarding', hint: 'Profile and company.' }] },
        { id: 'recruiter-reports', label: 'Recruiting reports', body: 'See how your opportunities perform.', links: [{ label: 'Reports', to: '/recruiter/reports', hint: 'Recruiting results.' }] },
      ],
    },
    { ...ASSISTANT_ACCESS, links: [...(ASSISTANT_ACCESS.links ?? []), { label: 'Recruiter FAQ', to: '/recruiter/faq', hint: 'Common questions.' }] },
  ],
  agency: [
    { id: 'clients', label: 'Clients', body: 'See the drivers your agency works with. A direct assistant helps up to 3 Pro or trial drivers free; a 4th needs an Agency Workspace. Agency Starter ($29/month) covers up to 10 driver clients, Team ($79/month) 25, Growth ($149/month) 100, and Scale 250 ($249/month); more than 250 needs a custom plan. Paid agency clients can stay on Driver Free.', links: [{ label: 'Agency dashboard', to: '/agency', hint: 'Clients, packages and requests.' }] },
    { id: 'delegation', label: 'Delegation and access', body: 'Drivers approve agency access and can revoke it at any time. Your team only sees what each driver approved.', links: [{ label: 'Assistants & agencies', to: '/assistants-agencies', hint: 'How agency access works.' }, DOCS] },
    { id: 'packages', label: 'Packages and work items', body: 'Packages and work items are managed from the agency dashboard.', links: [{ label: 'Agency dashboard', to: '/agency', hint: 'Packages and work items.' }] },
    ASSISTANT_ACCESS,
  ],
  acting_assistant: [
    { id: 'tasks', label: 'Tasks I can do', body: 'You can only do what the driver you help has approved. Direct help is free for you for up to 3 drivers (each driver needs Driver Pro or an active Pro trial). A 4th driver client needs Agency Starter ($29/month, up to 10 clients) in a paid Agency Workspace, and paid agency clients can stay on Driver Free. Your assistant dashboard shows those tasks.', links: [{ label: 'Assistant dashboard', to: '/assistant', hint: 'Drivers you help and your access.' }] },
    { id: 'permissions', label: 'My permissions', body: 'The driver controls your access. Ask them to change it if you need more.', links: [{ label: 'Assistant settings', to: '/assistant/settings', hint: 'Your assistant account.' }, DOCS] },
    ASSISTANT_ACCESS,
  ],
  general: [
    { id: 'help', label: 'Help and guides', body: 'Browse guides and common questions.', links: [DOCS, { label: 'FAQ', to: '/faq', hint: 'Common questions.' }] },
    ASSISTANT_ACCESS,
  ],
};

/** Resolves a stored id path to topics; stops at the first unknown id (fail closed to the menu). */
export function findTopicPath(roots: GuideTopic[], ids: string[]): GuideTopic[] {
  const out: GuideTopic[] = [];
  let level = roots;
  for (const id of ids) {
    const t = level.find((x) => x.id === id);
    if (!t) break;
    out.push(t);
    level = t.children ?? [];
  }
  return out;
}
