/**
 * Canonical docs articles — Phase 1N-F2-C1.
 *
 * Detailed, role-aware Help Center product documentation. These are NOT
 * legal policies or attorney advice. Current Terms of Service, Privacy
 * Policy, and any future canonical policies control where they apply.
 *
 * Runtime hardening:
 * - The outer article array, every article, every nested array
 *   (audiences, sections, section paragraphs, section bullets, callouts,
 *   relatedRoutes) and every nested object are deep-frozen at module load.
 * - Helpers always return frozen arrays / frozen canonical entries.
 * - No runtime date APIs (`new Date`, `Date.now`, `toLocale*`) and no
 *   raw-HTML strings anywhere in article content.
 * - `reviewedForProductAccuracy` is a fixed literal string, never derived
 *   from runtime clocks or the environment.
 */

import type { DocsAudience, DocsCategory } from '@/lib/docs/docsRegistry';

export type CalloutTone = 'info' | 'caution' | 'important';

export interface DocsArticleCallout {
  readonly tone: CalloutTone;
  readonly title: string;
  readonly body: string;
}

export interface DocsArticleSection {
  readonly heading: string;
  readonly paragraphs?: readonly string[];
  readonly bullets?: readonly string[];
  readonly callouts?: readonly DocsArticleCallout[];
}

export interface DocsArticleRelatedRoute {
  readonly label: string;
  readonly route: string;
}

export interface DocsArticle {
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly category: DocsCategory;
  readonly audiences: readonly DocsAudience[];
  /** Fixed literal string date. Never runtime-generated. */
  readonly reviewedForProductAccuracy: '2026-12-19';
  readonly sections: readonly DocsArticleSection[];
  readonly callouts?: readonly DocsArticleCallout[];
  readonly relatedRoutes?: readonly DocsArticleRelatedRoute[];
}

const REVIEWED = '2026-12-19' as const;

// ---------------------------------------------------------------------------
// Article 1 — Billing, renewals, cancellation, and permanent deletion
// ---------------------------------------------------------------------------
const ARTICLE_BILLING: DocsArticle = {
  slug: 'billing-cancellation',
  title: 'Billing, renewals, cancellation, and permanent deletion',
  summary:
    'How subscriptions, cancellation, and permanent account deletion actually work today across driver, recruiter, and agency contexts.',
  category: 'billing_subscriptions',
  audiences: ['all'],
  reviewedForProductAccuracy: REVIEWED,
  sections: [
    {
      heading: 'Separate billing contexts',
      paragraphs: [
        'Driver, recruiter, and agency subscriptions are separate billing contexts. Each is owned by the applicable account or workspace owner and is managed independently.',
        'One login may hold more than one context — for example a driver plan and a recruiter plan on the same account. Contexts are tracked separately and may map to distinct Stripe subscriptions, or, in legacy or normalized cases, to the same Stripe subscription ID. When you request permanent deletion the backend deduplicates repeated subscription IDs before it retrieves or cancels them so a shared ID is not cancelled twice.',
      ],
    },
    {
      heading: 'Plans and limits covered here',
      bullets: [
        'Driver Free is free. Driver Pro is $19.99/month or $179.88/year.',
        'Recruiter Standard is free with 1 active opportunity. Starter is $19/month with 5 active, Growth is $49/month with 15 active, and Fleet is $149/month with 25 active for existing or included Fleet access; new standalone Fleet checkout is preview-only. Team seats including the owner are Standard 1, Starter 2, Growth 5, and Fleet 15.',
        'Agency Starter is $29/month for 2 members, 10 active driver clients, and 3 active packages. Team is $79/month for 5/25/25, Growth is $149/month for 15/100/100, and Scale is $249/month for 25/250/250; more than 250 active clients needs a custom plan.',
        'Agency Starter includes Recruiter Starter recruiting access (5 active), Agency Team includes Recruiter Growth (15 active), and Agency Growth and Scale include Recruiter Fleet recruiting access (25 active). Agency-included recruiting does not grant carrier settlement authority or recruiter team seats.',
        'A workspace uses one paid business plan path at a time: paid Recruiter or paid Agency, not both as separate paid business subscriptions for the same business workspace.',
      ],
    },
    {
      heading: 'Previews and 7-day trials',
      paragraphs: [
        'Driver Pro, Recruiter Starter, and Agency Starter each offer a preview plus one 7-day trial with no card required. Prerequisites come first: turn on Driver tools, finish the recruiter profile, or create the agency. Recruiter and Agency business trials cannot run at the same time, and the 7 days start when you activate the trial, not when you first open the preview. No Growth, Fleet, Team, or Scale trial is offered. Driver accounts that were active before the Dec 20, 2026 domain move, not already on Pro and without a prior 7-day Driver Pro trial, instead get one free month (30 days) of Driver Pro with no card: claim it from the dashboard, workspace page, or Settings by Mar 20, 2027, the 30 days start at claim, and the account returns to Free automatically with data preserved. That free month replaces the 7-day Driver Pro trial on those accounts.',
        'A direct Driver Assistant pays no HaulTrackerPro fee and can help up to 3 Pro or trial drivers free. A 4th driver client needs a paid Agency Workspace. Drivers managed by a paid agency can stay on Driver Free.',
        'A no-card trial may have no Stripe billing account yet. If no Manage Billing or Manage Subscription portal opens during a no-card trial, there may be nothing to cancel in Stripe; let the trial end or contact support if the status is unclear. A recruiter on a no-card trial who wants to keep the plan uses the Keep plan after trial button on the recruiter plan page, which starts Stripe checkout; until then no Stripe billing is attached.',
      ],
    },
    {
      heading: 'Managing a subscription in the Stripe portal',
      bullets: [
        'Driver: Settings, Plan & billing, Manage Subscription.',
        'Recruiter with a Stripe subscription: Recruiter Settings, Manage billing. A recruiter plan marked included has no Stripe subscription attached, so there is no billing portal and nothing to cancel in Stripe; contact support to change an included plan.',
        'Agency owner: Agency, Overview, Manage Billing. Agency members and admins cannot change agency billing.',
      ],
      paragraphs: [
        'An included recruiter plan is active in HaulTrackerPro without a Stripe subscription. It is labeled included, not Stripe billing, and checkout is not offered for it; support or an admin changes that plan. For a Stripe subscription, billing management opens the Stripe-hosted customer portal. The portal is the source of truth for payment method, invoices, current status, and the effective / paid-through date of any change you make there.',
        'When you cancel a subscription in the portal, the portal displays whether cancellation is immediate or scheduled at period end, and shows the effective date. Read that status carefully before closing the tab.',
      ],
      callouts: [
        {
          tone: 'important',
          title: 'The portal is the source of truth',
          body:
            'Confirm the status and effective date shown in the Stripe portal after any change. Do not rely on assumptions about when access will end.',
        },
      ],
    },
    {
      heading: 'What a normal cancellation does',
      paragraphs: [
        'A normal subscription cancellation is intended to stop future renewal. Access may continue through a paid period when the portal schedules cancellation at period end — but this is not guaranteed for every plan or promotion.',
        'Cancellation on its own does not delete your HaulTrackerPro account, your data, or the accounts of anyone you work with.',
      ],
      callouts: [
        {
          tone: 'caution',
          title: 'Cancellation is not deletion',
          body:
            'If you also want your personal data removed, follow the permanent account deletion flow in addition to cancelling the subscription.',
        },
      ],
    },
    {
      heading: 'Refunds and proration',
      paragraphs: [
        'Refund and proration treatment depends on the applicable checkout terms, your payment status, and any published refund policy in effect for your plan or promotion.',
        'HaulTrackerPro does not promise refunds or prorated refunds for every cancellation. If a charge looks incorrect, contact HaulTrackerPro with your Stripe confirmation or receipt and we will review it. Every signed-in workspace (driver, recruiter, dispatcher, safety, assistant, agency, and the Telegram Mini App) has a Send Feedback button, and the form shows the workspace, page, app version, device type, and reply email that will be sent before you submit; the workspace and company are checked on the server against your actual access (a pending invitation does not verify them), while page, app version, device type, and web or Telegram channel are reported by your device and unverified. Screenshot attachments are not available yet, so describe what you tapped and what happened, and never include CDL numbers or passwords. You can also use /contact or support@haultrackerpro.com.',
      ],
    },
    {
      heading: 'Permanent personal-account deletion is different',
      paragraphs: [
        'Permanent deletion of the personal account is a separate destructive action. When you request it, the current backend attempts to cancel every driver and recruiter Stripe subscription owned by that login before transactional database cleanup proceeds.',
        'If one login owns both a driver subscription and a recruiter subscription, both are handled, and duplicate Stripe subscription IDs are deduplicated so the same subscription is not cancelled twice.',
      ],
    },
    {
      heading: 'Agency billing has its own rules',
      paragraphs: [
        'Agency limits are members / active driver clients / active packages: Starter 2/10/3, Team 5/25/25, Growth 15/100/100, and Scale 25/250/250. Agency-included recruiting access follows the tier above and does not add recruiter team seats or carrier settlement authority.',
        'Agency billing is controlled by the active agency owner. An agency member or admin who leaves the workspace, or who deletes their personal HaulTrackerPro login, must not cancel the agency workspace subscription.',
        'A non-owner member can leave an agency. The owner can transfer ownership to an active member or archive the agency from Agency. Archiving only sets the agency lifecycle to archived; it does not cancel billing, change the owner, or unblock personal deletion. An agency owner cannot permanently delete their personal account until ownership is transferred.',
      ],
      callouts: [
        {
          tone: 'important',
          title: 'Agency owners are blocked from personal deletion',
          body:
            'Attempting to delete the personal account while still owning an agency will be refused. Transfer ownership to an active member first; archiving alone is not enough.',
        },
      ],
    },
    {
      heading: 'If a payment fails or status is unclear',
      paragraphs: [
        'A failed payment may restrict access. The portal / payment provider status controls, not the in-app messaging.',
        'Save your Stripe confirmation or receipt and contact HaulTrackerPro if the status shown is unclear or does not match what you expect. Every signed-in workspace (driver, recruiter, dispatcher, safety, assistant, agency, and the Telegram Mini App) has a Send Feedback button, and the form shows the workspace, page, app version, device type, and reply email that will be sent before you submit; the workspace and company are checked on the server against your actual access (a pending invitation does not verify them), while page, app version, device type, and web or Telegram channel are reported by your device and unverified. Screenshot attachments are not available yet, so describe what you tapped and what happened, and never include CDL numbers or passwords. You can also use /contact or support@haultrackerpro.com.',
      ],
    },
  ],
  relatedRoutes: [
    { label: 'Pricing & plans', route: '/pricing' },
    { label: 'Account deletion & retained records', route: '/docs/account-deletion-data-retention' },
    { label: 'Terms of Service', route: '/terms' },
  ],
};

// ---------------------------------------------------------------------------
// Article 2 — Permanent account deletion and retained / shared records
// ---------------------------------------------------------------------------
const ARTICLE_DELETION: DocsArticle = {
  slug: 'account-deletion-data-retention',
  title: 'Permanent account deletion and retained or shared records',
  summary:
    'Cancellation, leaving a relationship, closing a role, and deleting the personal login are different actions. This explains the actual order of operations and what may be retained.',
  category: 'accounts_roles_data',
  audiences: ['all'],
  reviewedForProductAccuracy: REVIEWED,
  sections: [
    {
      heading: 'Four different actions',
      paragraphs: [
        'People often use "close my account" to mean four different things. They are not the same and they have different effects:',
      ],
      bullets: [
        'Cancelling a paid plan — stops future renewal in Stripe. Does not delete data.',
        'Leaving a relationship — for example an assistant unlinking from a driver, or a member leaving an agency workspace.',
        'Closing a specific role or profile — for example downgrading or closing a recruiter profile.',
        'Deleting the personal login — permanent, and covered by this article.',
      ],
    },
    {
      heading: 'Before you request permanent deletion',
      paragraphs: [
        'Driver export: Settings → Your data → Export All My Data. Save rate confirmations, contracts, and other original files separately; document records in an export may be metadata, not the actual files. After successful deletion, exported records you did not save are intended to be irrecoverable.',
      ],
      callouts: [
        {
          tone: 'caution',
          title: 'Export first — treat successful deletion as irreversible',
          body:
            'Treat a successful permanent deletion as irreversible. There is no self-service undo or restore flow in HaulTrackerPro. Export any records you still need before you confirm deletion. This callout does not promise that no backup ever exists or that no retained or third-party-held record can ever be recovered — see the retained records section below.',
        },
      ],
    },
    {
      heading: 'How the deletion flow actually runs',
      paragraphs: [
        'You must be signed in to request permanent deletion. The backend uses the authenticated session identity — you cannot target another account.',
        'The current, controlled order of operations is:',
      ],
      bullets: [
        'Driver: Settings → Your data → Delete Account. Recruiter: Recruiter Settings, Delete account. Type DELETE to confirm.',
        'Assistant, agency, dispatcher, and safety-only users do not have a delete button in those workspaces; use /contact or support@haultrackerpro.com.',
        'Deletion removes the whole personal login, not one role.',
        'Agency-owner block — if any agency still records you as owner, the request is refused until ownership is transferred. Archiving does not unblock deletion.',
        'Stripe cancellation of driver and recruiter subscriptions owned by the login happens immediately before cleanup, not at period end.',
        'Then a single transactional database cleanup runs.',
        'Finally, the authentication user record is deleted last.',
      ],
      callouts: [
        {
          tone: 'important',
          title: 'Atomic database cleanup',
          body:
            'The database cleanup runs as one transaction. If any cleanup statement fails, the earlier database cleanup changes in that transaction roll back.',
        },
      ],
    },
    {
      heading: 'What happens to relationships and shared work',
      paragraphs: [
        'Assistant relationships tied to the departing user are removed. Driver-owned assistant relationships owned by the departing driver are also removed.',
        'Shared agency assignments may be cleared, while shared work items, requests, or historical records that belong to the agency workspace may remain with the workspace.',
        'A departing non-owner agency membership is detached or revoked, without cancelling or deleting the agency workspace itself. Agency owners must transfer ownership before personal deletion; archiving is not enough.',
      ],
    },
    {
      heading: 'What may be retained, detached, or anonymized',
      paragraphs: [
        'HaulTrackerPro does not claim that "all data" is deleted. Some shared, audit, billing, payment, signature, application, security, fraud-prevention, dispute, legal, or compliance records may be retained, detached, anonymized, or preserved when operationally or lawfully necessary.',
        'Retention periods vary by record type and by applicable law. This article does not invent a single retention period, and does not guarantee that every retained record is anonymized.',
      ],
      callouts: [
        {
          tone: 'caution',
          title: 'Third parties keep their own records',
          body:
            'Permanent account deletion on HaulTrackerPro does not itself resolve user-to-user disputes and does not erase records independently held by Stripe, carriers, recruiters, agencies, exported-file recipients, or other third parties.',
        },
      ],
    },
    {
      heading: 'If the deletion flow fails',
      paragraphs: [
        'If the deletion flow reports an error, save the exact error message. Every signed-in workspace (driver, recruiter, dispatcher, safety, assistant, agency, and the Telegram Mini App) has a Send Feedback button, and the form shows the workspace, page, app version, device type, and reply email that will be sent before you submit; the workspace and company are checked on the server against your actual access (a pending invitation does not verify them), while page, app version, device type, and web or Telegram channel are reported by your device and unverified. Screenshot attachments are not available yet, so describe what you tapped and what happened, and never include CDL numbers or passwords. You can also use /contact or support@haultrackerpro.com.',
        'If the response is lost after you submitted deletion, retrying the same deletion request is idempotent. If billing status is still uncertain after that, stop and contact support with the error and time.',
      ],
    },
  ],
  relatedRoutes: [
    { label: 'Billing, cancellation & permanent deletion', route: '/docs/billing-cancellation' },
    { label: 'Account roles & ending relationships', route: '/docs/roles-access-relationships' },
    { label: 'Privacy Policy', route: '/privacy' },
  ],
};

// ---------------------------------------------------------------------------
// Article 3 — Account roles, delegated access, and ending relationships
// ---------------------------------------------------------------------------
const ARTICLE_ROLES: DocsArticle = {
  slug: 'roles-access-relationships',
  title: 'Account roles, delegated access, and ending relationships',
  summary:
    'How driver, dispatcher, safety, view-only, recruiter, creator, agency, assistant, and admin roles are scoped today, plus Company Connections and exit controls.',
  category: 'accounts_roles_data',
  audiences: ['all'],
  reviewedForProductAccuracy: REVIEWED,
  sections: [
    {
      heading: 'The current role model',
      bullets: [
        'Driver / account owner — controls their driver data and manages assistant invitations and revocation.',
        'Driver assistant — receives delegated access only for the drivers they are explicitly assigned to. Must not share credentials or exceed the granted scope.',
        'Agency owner — controls the agency workspace billing and any ownership-level decisions.',
        'Agency admin / member — acts only within the workspace permissions granted by the owner. Does not own agency billing.',
        'Recruiter — controls their recruiter profile and listings, and is responsible for authority to post and for truthful opportunity information.',
        'Dispatcher — invite-only company staff role. The active company owner needs no invite and opens Dispatch from Switch Workspace. Dispatches loads to connected drivers, including through a bound Telegram group. A dispatcher needs a HaulTrackerPro account and the dispatcher role before group loads will work.',
        'Safety — invite-only company staff role. The active company owner needs no invite and opens Safety from Switch Workspace. Can view loads, update load status, confirm delivery, cancel a load, get alerts, and write fleet records. The Safety preset does not grant dispatching or settlement access and agreed pay is not shown. Reports and team access are separate permissions not added by the preset; a separate owner grant controls. In Telegram, Safety can advance status and attach documents but cannot accept, reject, or cancel. Private driver money never posts to a Telegram group.',
        'View-only staff — invite-only company role. Can view loads and status, but cannot create, assign, cancel, or change loads, pay, settlements, connections, or permissions.',
        'Creator — shares bonus-enabled jobs with a tracked link or QR, required disclosure, and no promise of income, hire, or bonus. Credit requires application through the link plus driver consent.',
        'Admin — platform moderation and dispute review. Admin access is not a customer plan and does not grant company Dispatch access.',
      ],
      paragraphs: [
        'Roles are granted, never self-picked. The six granted doors are Driver, Recruiter, Dispatch staff, Assistant, Agency, and Creator, with Admin as platform-only oversight. In the Telegram Mini App, self-signup is driver or recruiter only; email signup confirms email first, then sign in with email and password. Google sign-in is available in the Mini App: it opens in your phone browser because Google blocks sign-in inside Telegram; finish there, return to the Mini App, and confirm your email to sign in and link your Telegram account automatically. For invite access, use the exact email on your invitation. Dispatcher, safety, assistant, and agency access is invite-only: paste the full invite link or sign in with the exact invited email. Joining a Telegram group grants nothing, and some recruiter surfaces open the website. Connect Telegram by role: drivers open Driver Settings, Telegram & assistants, tap Connect Telegram on the Telegram card, then tap Start in the @HaulTrackerBot private chat, and check the card shows Connected (Refresh status while Waiting for Telegram confirmation, Try Telegram Again with the newest link if Telegram did not open). Recruiters and company owners do the same from the Recruiter Settings Telegram card. Invited dispatcher, safety, and assistant staff have no separate Settings Telegram card: accept the invite with the exact invited email, open @HaulTrackerBot, and sign in inside the Mini App with that same account to link automatically. Agency has no bot or Mini App door and admin has no Admin Telegram connect or alert door; a personal link through a Driver or Recruiter workspace grants neither agency nor admin access. A driver bot alert names the actual sender, company, and job, for example: New message from Tyler at APEX VISION GROUP INC about Otr Dry Van. Open your inbox to read and reply. It never carries the message itself or any contact details, and the Open Inbox button under it opens that thread. A recruiter-side alert names only the job and never the driver. If tapping Open Inbox shows Connection needs attention and says this Telegram account is connected to a different HaulTracker account, read the email on that screen: it is the account signed in inside Telegram, never the connected account email. Tap Sign out and use the connected account, then sign in with the HaulTracker account that linked Telegram and received the alert; you land back on the same inbox and thread. Do not create a new account and do not disconnect or relink Telegram to fix this: website and Mini App sessions are separate, and relinking would move alerts to the wrong account. If the email shown is already the connected account and it still says not connected, stop, screenshot that exact screen, and send it through Send Feedback or support; do not relink.',
      ],
      callouts: [
        {
          tone: 'info',
          title: 'One login can hold multiple capabilities',
          body:
            'Removing a single relationship or role should not be described as deleting every capability on the login.',
        },
      ],
    },
    {
      heading: 'Assistant control, step by step',
      paragraphs: [
        'Open Driver workspace → Assistant control. The top verdict tells you who has access or what is waiting; while it checks, it says Checking instead of showing zero. Guided Help (free) and Read the assistant guide are at the top of the page. Guided Help uses built-in rules, not paid AI. Active assistants, pending invites, agency approvals, direct assistant activity, and agency activity are separate so a waiting invite is never confused with live access.',
        'To invite your own assistant, you need Driver Pro or an active Pro trial. Enter the exact email for the assistant, start with Paperwork, Bookkeeper, or Full Office, fine-tune the individual permissions, choose 30, 90, or 180 days or access until you revoke it, then create the invitation. The assistant has no access until they sign in with that exact email and accept. Billing, plan, and account settings stay private, and pay edits still wait for driver approval.',
        'A direct assistant pays no HaulTrackerPro fee and can help up to 3 Pro or trial drivers free. Helping a 4th driver needs an Agency Workspace: Agency Starter is $29/month after a 7-day trial and covers up to 10 driver clients. A driver managed by a paid agency can stay on Driver Free.',
        'Cancel a pending invite before acceptance, or revoke active direct or agency access at any time from the person card. Access ends immediately after a confirmed revoke. Review direct and agency activity on the same page before deciding whether access should continue.',
      ],
    },
    {
      heading: 'My drivers home, step by step (for assistants)',
      paragraphs: [
        'Open Assistant Access Center, your My drivers home. The top line tells you what needs you: invitations waiting, drivers you help, or no approved driver yet. Pending invitations come first. Each one lists in plain words what the driver would let you do, such as see loads, add and edit expenses, or see reports. Nothing is shared until you tap Accept invitation, and you must be signed in with the exact invited email. On the invite link page, Not now accepts nothing and leaves the invitation waiting on your My drivers home. Guided Help (free) on My drivers home opens the built-in help, not paid AI.',
        'Under My drivers, each card names one driver, shows everything that driver lets you do, and states what stays private: billing, plan, and account settings. Pay changes wait for the driver to approve. Tap Start managing to open that driver workspace, not your own account. Quick buttons such as Open dashboard, Add a load, Add expense, Add fuel, See reports, and See settlements appear only when that driver allowed that area. A yellow bar at the top always says who you are helping; Switch driver changes between approved drivers, and Back to my drivers returns to your home.',
        'The work queue counts pay changes waiting for driver approval, expenses with no receipt note, settlements not finished, and driver access ending within 14 days, across the drivers who approved you and only in allowed areas. Pick the driver first, then open the allowed area. My recent activity shows what you did for each driver, 10 per page with numbered pages, type and date filters, and tap any row for details. The driver can see it too. Dispatch uses Loads, Drivers, Proof, and Rate tabs. Recruiter uses Home, Jobs, Drivers, Money, Team, and More tabs. Safety uses Today, Loads, Drivers, Fleet & Docs, Incidents, and More tabs; driver safety records hold name and expiry dates only, never a CDL number or image. Agency archive and transfer sit in the Danger zone and require typing the agency name; archive does not cancel billing.',
        'Helping is free for up to 3 drivers, as long as each inviting driver has Driver Pro or an active Pro trial; you pay no HaulTrackerPro fee. A 4th driver needs an Agency Workspace: Agency Starter is $29/month after a 7-day trial and covers up to 10 driver clients, and paid agency clients can stay on Driver Free. The driver can remove you anytime and access ends right away. There is no assistant leave button yet, so to stop helping, ask the driver to remove you.',
      ],
    },
    {
      heading: 'Company team invites: Dispatch and Safety seats',
      paragraphs: [
        'A company owner invites Dispatch and Safety staff from the recruiter workspace Team panel, using the exact email and only the permissions that seat needs. Creating or refreshing an invitation emails the invite link to that exact address, and the owner also sees a private backup link. Refreshing replaces the old link, so only the newest link works.',
        'The invited person signs in with the exact invited email, then accepts in either of two places: the link in the email, or Pending invitations inside HaulTrackerPro on Choose a workspace, Dispatch, Safety, or the Assistant page. The pending card names the company, the seat, every permission granted, and the accept-by time. Nothing is granted until they tap Accept invitation, and team invitations expire 7 days after they are created or refreshed. After accepting, the company Dispatch or Safety workspace opens for that seat, loads included, even if the person also started, but never finished, their own recruiter setup. The seat only ever grants the permissions the owner gave it, never owner controls, and a suspended or revoked personal recruiter account still blocks the seat until it is restored.',
        'If the email does not arrive, the invitation is not lost: sign in with the exact invited email and open Pending invitations. If nothing shows, check that the signed-in email matches the invited email exactly, then ask the owner to refresh the invitation, which sends a new email and a new link.',
        'Pending invitations lists assistant invitations and company team (Dispatch, Safety, View only) invitations. Company connection requests and agency team invitations are accepted from the link in their email, not from Pending invitations. If part of the Pending invitations list could not load, the page says so and offers Try again; a partial list never means the missing invitations are gone.',
      ],
    },
    {
      heading: 'Ending a relationship — what works today',
      bullets: [
        'Drivers can revoke assistant relationships they have granted, from the driver-side controls. Assistant permission scopes are separate; revoking removes that assistant access, and Driver Control Center shows who can help.',
        'Drivers can accept or decline Company Connection requests and disconnect a connected company; disconnecting stops new access and keeps existing records.',
        'Agency: a non-owner member can leave. The owner can transfer ownership to an active member. The owner can archive the agency; archive only changes lifecycle status and does not cancel billing, change owner, or unblock personal deletion.',
        'Agency work tools include service packages, a private request link, a work queue, and an audit log, within member, active-client, and package limits.',
      ],
    },
    {
      heading: 'Ending a relationship — what is not yet available',
      paragraphs: [
        'The following self-service controls are being designed but are not exposed in the current product. Do not assume they exist; use the listed workaround instead.',
      ],
      bullets: [
        'A self-service assistant "leave driver" control is not yet available. Ask the driver or agency owner to revoke access, or use /contact or support@haultrackerpro.com.',
        'A self-service recruiter-profile-only closure is not yet available. A recruiter may manage billing and listings; permanent personal deletion affects the login and every other context it owns.',
      ],
      callouts: [
        {
          tone: 'important',
          title: 'Missing controls stay missing until announced',
          body:
            'Agency leave, ownership transfer, and archive are live in Agency. The missing controls above stay missing until announced; follow the workaround listed for each.',
        },
      ],
    },
    {
      heading: 'Access hygiene and safety',
      paragraphs: [
        'You are responsible for reviewing who has access to your workspace and for revoking access that is no longer authorized.',
      ],
      callouts: [
        {
          tone: 'caution',
          title: 'Never share credentials',
          body:
            'Never share passwords, authentication codes, tax IDs, banking credentials, or unrestricted account access — with anyone, including someone claiming to be support.',
        },
      ],
    },
  ],
  relatedRoutes: [
    { label: 'Permanent account deletion & retained records', route: '/docs/account-deletion-data-retention' },
    { label: 'Assistants & agencies overview', route: '/assistants-agencies' },
  ],
};

// ---------------------------------------------------------------------------
// Article 4 — Smart tools, OCR, contract checks, and calculation limitations
// ---------------------------------------------------------------------------
const ARTICLE_AI: DocsArticle = {
  slug: 'ai-ocr-calculation-limitations',
  title: 'Smart tools, OCR, contract checks, and calculation limitations',
  summary:
    'How to interpret automated output — including OCR imports, check summaries, contract review, and calculated reports — and where independent review is required before you rely on any of it.',
  category: 'ai_ocr_calculations',
  audiences: ['all'],
  reviewedForProductAccuracy: REVIEWED,
  sections: [
    {
      heading: 'OCR and import tools can misread',
      paragraphs: [
        'OCR and import tools may misread mileage, dates, locations, rates, fees, totals, or free-form document text. Handwriting, low-quality scans, unusual formatting, foreign characters, and multi-page documents make misreads more likely.',
        'Screenshot and photo scanning reads the image on your device. The image is never uploaded for scanning and no paid AI reads it; the first scan downloads the scanner engine and language files, so it needs a connection once. Cancelling or closing a scan stops it and saves nothing. Extracted fields are for your review and save only when you confirm and save the form. Confirming a receipt scan also saves the text read from the receipt to your account scan history; the receipt image is not uploaded or saved. In the recruiter job flow, Extract Fields sends only the text you reviewed, never the image, to HaulTrackerPro processing; built-in deterministic extraction runs by default with no third-party AI, and a third-party AI service is used only if optional AI is enabled for that feature. Attaching a rate confirmation file to a dispatch load is separate from scanning: confirming the attach uploads that file to private storage.',
      ],
      callouts: [
        {
          tone: 'important',
          title: 'Compare to the original before you rely on it',
          body:
            'Before relying on any imported value, compare it to the original receipt, rate confirmation, contract, or source record.',
        },
      ],
    },
    {
      heading: 'Guided Help uses built-in rules, not AI',
      paragraphs: [
        'Guided Help is free and deterministic: it searches built-in help topics using fixed rules, with no model calls, and its question box does not read your account numbers. Optional AI is off and not available yet, even on paid plans. Money Health, receipt scanning, and rate-con scanning are Driver Pro or active Pro trial tools. Money Health is plain math on your own records: no rank, tiers, medals, or points. Money Alerts are automatic money warnings from your numbers. No AI.',
      ],
    },
    {
      heading: 'Check summaries and insights',
      paragraphs: [
        'Check summaries, insights, contract analyses, and suggestions may be incomplete, outdated, or incorrect. They are informational assistance, not a substitute for reading the underlying document yourself.',
      ],
    },
    {
      heading: 'Contract Protection is not legal advice',
      paragraphs: [
        'Contract Protection and contract checks are informational assistance only. Recruiter contract upload and management require Growth or Fleet; a driver cannot be marked hired until the offer is accepted and the current contract is approved, and signature is optional. Drivers can ask the recruiter questions under the contract summary or a flagged clause; questions are tagged to that contract version in the private recruiter-driver conversation and recorded in the contract record. It is not legal advice, not attorney review, and not a guarantee that a clause is valid, enforceable, safe, or complete.',
      ],
      callouts: [
        {
          tone: 'caution',
          title: 'Have an attorney review anything you are about to sign',
          body:
            'Material business, legal, or tax decisions should be reviewed by an appropriate licensed professional before you act.',
        },
      ],
    },
    {
      heading: 'Tax, profit, RPM, and reserve calculations',
      paragraphs: [
        'Tax and report outputs are organizational estimates, not tax, accounting, payroll, legal, regulatory, insurance, or financial advice.',
        'Profit, RPM, tax reserve, and expense results depend on your inputs, your selected pay model, your expense settings, your exclusions, and the completeness of what you have entered.',
      ],
      bullets: [
        'HaulTrackerPro does not guarantee tax outcomes.',
        'HaulTrackerPro does not guarantee audit protection.',
        'HaulTrackerPro does not guarantee deductions, compliance, savings, earnings, or avoidance of penalties.',
      ],
    },
    {
      heading: 'What not to upload',
      paragraphs: [
        'Do not upload documents or personal information you do not have authority to process or share. Review any report before you export it or share it with a third party.',
      ],
    },
  ],
  relatedRoutes: [
    { label: 'Documentation home', route: '/docs' },
    { label: 'Terms of Service', route: '/terms' },
  ],
};

// ---------------------------------------------------------------------------
// Article 5 — Opportunity and recruiting safety
// ---------------------------------------------------------------------------
const ARTICLE_OPPORTUNITY: DocsArticle = {
  slug: 'opportunity-recruiting-safety',
  title: 'Opportunity and recruiting safety',
  summary:
    'What drivers should independently verify before accepting an opportunity, and what recruiters and carriers are responsible for when posting on HaulTrackerPro.',
  category: 'opportunities_contracts_safety',
  audiences: ['driver', 'recruiter'],
  reviewedForProductAccuracy: REVIEWED,
  sections: [
    {
      heading: 'For drivers — what HaulTrackerPro is and is not',
      paragraphs: [
        'Opportunities and listings are submitted by recruiters, carriers, or other users. HaulTrackerPro is a platform tool. It is not the employer, carrier, broker, staffing firm, recruiter of record, background-check provider, insurer, or a party to the employment or contract relationship — unless expressly stated otherwise in a specific written agreement.',
      ],
      callouts: [
        {
          tone: 'important',
          title: 'No blanket verification promise',
          body:
            'HaulTrackerPro does not claim that every recruiter, carrier, listing, compensation statement, route, equipment, authority, insurance status, or job posted on the platform is verified.',
        },
      ],
    },
    {
      heading: 'For drivers — independently verify before you commit',
      bullets: [
        'Identity of the recruiter or carrier you are speaking with.',
        'Carrier / operating authority (for example, active MC and DOT numbers).',
        'Compensation method, deductions, and how pay is actually calculated.',
        'Employment classification (W-2 vs 1099 vs lease) and what that means for you.',
        'Home-time expectations, dispatch behavior, and forced-dispatch rules.',
        'Equipment condition, insurance coverage, and any escrow or deposit demands.',
        'A written agreement — read it fully, and see the contract-review guidance below.',
      ],
      callouts: [
        {
          tone: 'caution',
          title: 'Do not send credentials or money through insecure channels',
          body:
            'Do not send Social Security numbers, bank credentials, authentication codes, or money through email, text, chat apps, gift cards, cryptocurrency, or any channel not verified with the carrier directly.',
        },
      ],
    },
    {
      heading: 'For drivers — common red flags',
      bullets: [
        'Upfront fees, deposits, gift cards, or cryptocurrency requests.',
        'Pressure to decide immediately or to skip the written agreement.',
        'Guaranteed earnings claims without a signed agreement backing them.',
        'Requests to bypass platform safety tools or to move the conversation off-platform to avoid oversight.',
      ],
    },
    {
      heading: 'For drivers — how to report a concern',
      paragraphs: [
        'Report misleading, discriminatory, fraudulent, abusive, expired, or unauthorized listings with the opportunity link and a short description. Every signed-in workspace (driver, recruiter, dispatcher, safety, assistant, agency, and the Telegram Mini App) has a Send Feedback button, and the form shows the workspace, page, app version, device type, and reply email that will be sent before you submit; the workspace and company are checked on the server against your actual access (a pending invitation does not verify them), while page, app version, device type, and web or Telegram channel are reported by your device and unverified. Screenshot attachments are not available yet, so describe what you tapped and what happened, and never include CDL numbers or passwords. You can also use /contact or support@haultrackerpro.com.',
      ],
    },
    {
      heading: 'For recruiters and carriers — your obligations',
      bullets: [
        'You must have authority to post, contact, and hire for the roles you list.',
        'You must provide truthful, current, non-discriminatory information about the role, pay, and requirements.',
        'You must comply with applicable employment, privacy, advertising, transportation, and communication laws.',
        'You must not impersonate another company, scrape, spam, collect information deceptively, charge unauthorized fees, or misuse driver data.',
        'You must remove or close inaccurate or expired listings promptly and safeguard information you receive from drivers.',
      ],
    },
    {
      heading: 'For recruiters — complete posts only (Quick Post)',
      paragraphs: [
        'Web or Mini App Quick Post: tap Post Opportunity, paste text or tap Scan screenshot, review the scanned text, tap Extract Fields, fix missing essentials, review the form, then Submit. Nothing saves or publishes before Submit. Bot Quick Post: paste or forward in a private chat; a screenshot needs job text in its caption, while a bare screenshot starts a draft and points you to Mini App scanning. Bot Quick Post needs exactly one eligible recruiter workspace and a complete active profile. Missing essentials are asked one at a time. Pay must be exact, not a range. Skip moves to the next question but does not waive an essential. Confirm before publish; cancel before publish stops the draft, and pause after publish hides the live post. Screenshot scanning needs readable text and you must review extracted text. Extraction can fall back or hit caps, so check every field. Completeness does not verify truth; the recruiter remains responsible for accuracy. One published post from a complete workspace (valid company phone required to show to drivers and the public; website optional) appears on the dashboard, Find Work, Jobs Mini App, public page, and optional channel.',
      ],
    },
    {
      heading: 'Platform boundaries',
      paragraphs: [
        'HaulTrackerPro may review, restrict, remove, preserve, or report content and accounts under applicable rules, but does not guarantee detection or prevention of every bad actor or dispute.',
        "Users remain responsible for their own decisions and agreements. Nothing in this article disclaims HaulTrackerPro's own legal obligations under the applicable Terms of Service, Privacy Policy, or applicable law.",
      ],
    },
  ],
  relatedRoutes: [
    { label: 'Smart tools, OCR & calculation limitations', route: '/docs/ai-ocr-calculation-limitations' },
    { label: 'Terms of Service', route: '/terms' },
  ],
};

// ---------------------------------------------------------------------------
// Article 6 — Settlement statements & reconciliation
// ---------------------------------------------------------------------------
const ARTICLE_SETTLEMENTS: DocsArticle = {
  slug: 'settlement-statements-reconciliation',
  title: 'Settlement statements & reconciliation',
  summary:
    'How company-issued settlement statements, load matching, and driver reconciliation work today in HaulTrackerPro — and why they are recordkeeping only.',
  category: 'accounts_roles_data',
  audiences: ['driver', 'recruiter', 'driver_assistant', 'agency'],
  reviewedForProductAccuracy: REVIEWED,
  sections: [
    {
      heading: 'What a settlement statement is here',
      paragraphs: [
        'A settlement statement in HaulTrackerPro is a record of what a carrier or agency reported paying a driver for a period. It has a header (period, source, status, and a reported net amount) and line items such as load pay, other earnings, reimbursements, deductions, and withholdings.',
        'A statement can only be issued to a driver the company has an accepted carrier-to-driver relationship with. The driver receives the finalized statement in their Settlements area.',
      ],
    },
    {
      heading: 'Who can issue or prepare one',
      bullets: [
        'A carrier or recruiter issuing settlements needs an active standalone paid recruiter/carrier entitlement plus an active carrier↔driver relationship. An agency-included recruiter entitlement is a recruiting entitlement only and does not grant carrier-issued settlement authority.',
        'An agency preparing settlements for an approved driver client needs an active paid agency plan plus delegated settlement-management permission; finalizing additionally requires settlement-finalize permission. The recipient driver being Free or Pro does not gate paid agency preparation.',
        'Assistant settlement view permission only allows looking. Confirming or clearing a load match requires settlement-management permission. Direct assistant finalize requires settlement-finalize permission plus the recipient driver on Driver Pro or an active Pro trial. Paid agency prepare and finalize are not gated by recipient Free or Pro. Advanced reconciliation and imported statements follow the recipient driver\'s Pro entitlement, never the assistant\'s own plan.',

        'Drafts can be edited, finalized, voided, or superseded by a correction; the driver sees finalized statements.',
      ],
    },
    {
      heading: 'What drivers can do on each plan',
      bullets: [
        'Every driver plan, Free and Pro: view finalized statements issued to you, open the line items, and use basic reconciliation to confirm or clear the load match on a line. Driver Free includes one settlement-short flag preview on the first short statement; Driver Pro flags every short statement (ongoing protection). A flag is informational, not proof of underpayment.',
        'Driver Pro: advanced reconciliation — refresh or reject suggested load matches — plus creating a manual record for a settlement you received outside HaulTrackerPro.',
      ],
      paragraphs: [
        'Plan gating in the interface is presentation only.',
      ],
    },
    {
      heading: 'Corrections, version history, export and printing',
      bullets: [
        'A finalized statement is not edited in place. The issuer voids it, or creates a correction draft that supersedes the earlier version, so the version history of a settlement stays visible.',
        'Finalize, void, correction and supersede events are recorded, so you can follow which version is current and what replaced what.',
        'Open a statement and read the verdict first: expected gross, paid gross, accessorials, reimbursements, deductions, expected net, reported net, any short amount, and the next action. Then check the statement lines and load matches below it.',
        'You can export settlement data to CSV, produce a paper or PDF copy using your browser print function, or use Email myself to start an email note for your records. The email link itself contains no financial data; attach the CSV or print copy if you want it in email.',
        'Open one statement to export or print it with Download CSV or Print. There is no bulk settlement export, and printing is per opened statement, not browser print from the list page.',
        'Always verify a statement independently against the original source statement you received from the company. HaulTrackerPro records what was entered or imported; it does not confirm it.',
      ],
    },
    {
      heading: 'Line totals vs the reported net',
      paragraphs: [
        'HaulTrackerPro shows the net implied by the visible line items next to the reported net on the statement header. Load pay, earnings, and reimbursements add; deductions and withholdings subtract.',
        'This is a neutral comparison so a difference is visible instead of hidden. It is not an accusation, an audit, or a finding that anyone did anything wrong. A difference can also come from lines you cannot see, rounding, or data entry.',
        'A difference is informational only. It does not by itself prove underpayment or overpayment, and it does not block finalization of the statement. Verify against the original source statement from the company before acting on it.',
      ],
      callouts: [
        {
          tone: 'info',
          title: 'The comparison can decline to compute',
          body: 'If a line has an unrecognized type or an invalid amount, the comparison is not shown rather than displaying a number that could be wrong.',
        },
      ],
    },
    {
      heading: 'Recordkeeping only — no money movement',
      paragraphs: [
        'HaulTrackerPro does not pay, hold, transfer, escrow, collect, verify, audit, or guarantee any settlement amount, and is not a paying agent, factoring company, payroll provider, or accountant. It does not process payroll, send ACH or direct deposit, calculate or remit employer payroll taxes, issue or file employer tax forms, or determine worker classification.',
        'A finalized statement, a matched load, or a reconciliation state is not proof that payment occurred or that an amount or deduction is correct or lawful. Payment and any dispute happen outside the platform between the driver and the company that issued the statement.',
      ],
      callouts: [
        {
          tone: 'important',
          title: 'Not financial, tax, or legal advice',
          body: 'Settlement records and comparisons are informational. Confirm amounts against the original statement from the company and consult a qualified professional for financial, tax, or legal questions.',
        },
      ],
    },
  ],
  relatedRoutes: [
    { label: 'Pricing', route: '/pricing' },
    { label: 'Terms of Service', route: '/terms' },
    { label: 'Privacy Policy', route: '/privacy' },
  ],
};


// ---------------------------------------------------------------------------
// Deep-freeze construction
// ---------------------------------------------------------------------------

function freezeCallout(c: DocsArticleCallout): DocsArticleCallout {
  return Object.freeze(c);
}

function freezeSection(s: DocsArticleSection): DocsArticleSection {
  if (s.paragraphs) Object.freeze(s.paragraphs);
  if (s.bullets) Object.freeze(s.bullets);
  if (s.callouts) {
    s.callouts.forEach(freezeCallout);
    Object.freeze(s.callouts);
  }
  return Object.freeze(s);
}

function freezeArticle(a: DocsArticle): DocsArticle {
  Object.freeze(a.audiences);
  a.sections.forEach(freezeSection);
  Object.freeze(a.sections);
  if (a.callouts) {
    a.callouts.forEach(freezeCallout);
    Object.freeze(a.callouts);
  }
  if (a.relatedRoutes) {
    a.relatedRoutes.forEach((r) => Object.freeze(r));
    Object.freeze(a.relatedRoutes);
  }
  return Object.freeze(a);
}

const ARTICLES: readonly DocsArticle[] = Object.freeze(
  [
    ARTICLE_BILLING,
    ARTICLE_DELETION,
    ARTICLE_ROLES,
    ARTICLE_AI,
    ARTICLE_OPPORTUNITY,
    ARTICLE_SETTLEMENTS,
  ].map(freezeArticle),
);

/** Canonical route prefix for every article page. */
export const DOCS_ARTICLE_ROUTE_PREFIX = '/docs/' as const;

/** Return the frozen canonical list of articles. */
export function getAllArticles(): readonly DocsArticle[] {
  return ARTICLES;
}

/** Return the frozen canonical article by slug, or `null` if unknown. */
export function getArticleBySlug(slug: string): DocsArticle | null {
  const found = ARTICLES.find((a) => a.slug === slug);
  return found ?? null;
}

/** Full public route for an article slug. */
export function articleRoute(slug: string): string {
  return `${DOCS_ARTICLE_ROUTE_PREFIX}${slug}`;
}

/** Frozen list of every article's full public route, in canonical order. */
export function getAllArticleRoutes(): readonly string[] {
  return Object.freeze(ARTICLES.map((a) => articleRoute(a.slug)));
}
