/**
 * Canonical docs registry — Phase 1N-F2-B (R1).
 *
 * Powers the /docs Help Center. Live entries must point at real, mounted
 * routes verified in src/App.tsx. Planned entries describe destinations that
 * do not exist yet and must set `route: null` so the UI cannot produce a
 * dead link. This module is intentionally static (no dates, no runtime
 * mutation) so that tests can assert its shape and honesty.
 *
 * R1 hardening: every exposed docs entry, its nested `audiences` and
 * `keywords` arrays, category-label map, grouped map/values, and every
 * array returned by a helper (including `searchDocs`, even for empty
 * queries) is deeply runtime-frozen. TypeScript `readonly` alone does not
 * protect JavaScript runtime callers.
 */

export type DocsCategory =
  | 'drivers'
  | 'recruiters'
  | 'driver_assistants'
  | 'agencies'
  | 'billing_subscriptions'
  | 'accounts_roles_data'
  | 'ai_ocr_calculations'
  | 'opportunities_contracts_safety';

export type DocsStatus = 'live' | 'planned';

export type DocsAudience =
  | 'driver'
  | 'recruiter'
  | 'driver_assistant'
  | 'agency'
  | 'all';

export interface DocsEntry {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly category: DocsCategory;
  readonly audiences: readonly DocsAudience[];
  /**
   * Real, mounted in-app route for live entries. Null for planned entries so
   * the UI cannot accidentally ship a dead link. Never a placeholder string.
   */
  readonly route: string | null;
  readonly status: DocsStatus;
  readonly keywords: readonly string[];
}

export const DOCS_CATEGORY_LABELS: Readonly<Record<DocsCategory, string>> = Object.freeze({
  drivers: 'Drivers',
  recruiters: 'Recruiters',
  driver_assistants: 'Driver Assistants',
  agencies: 'Agencies',
  billing_subscriptions: 'Billing & Subscriptions',
  accounts_roles_data: 'Accounts, Roles & Data',
  ai_ocr_calculations: 'Smart Tools, OCR & Calculations',
  opportunities_contracts_safety: 'Opportunities, Contracts & Safety',
});

/**
 * Deeply freezes a single docs entry: freezes nested `audiences` and
 * `keywords` arrays and then the entry object itself. Returns the same
 * object reference (frozen in place) so identity comparisons remain stable.
 */
function freezeDocsEntry(entry: DocsEntry): DocsEntry {
  Object.freeze(entry.audiences);
  Object.freeze(entry.keywords);
  return Object.freeze(entry);
}

const DOCS_ENTRIES: readonly DocsEntry[] = Object.freeze(
  (
    [
      // Drivers
      {
        id: 'driver-how-to-use',
        title: 'How to use HaulTrackerPro',
        description:
          'End-to-end driver walkthrough: loads, expenses, fuel, pay models, paste and screenshot limits, Company Connections, Driver Report Card, verified reviews, creator referrals, Telegram group loads and visible /status behavior, Facility Memory, Mini App signup, plans, previews and trials.',
        category: 'drivers',
        audiences: ['driver'],
        route: '/how-to-use-haultrackerpro',
        status: 'live',
        keywords: ['guide', 'walkthrough', 'getting started', 'driver', 'onboarding', 'telegram', 'group load', 'status', 'checked time', 'arrived pickup', 'company connections', 'accept decline disconnect', 'driver report card', 'verified reviews', 'withdraw review', 'proof profile', 'pdf qr', 'creator referral', 'quick post', 'screenshot ocr', 'paste parser', 'facility memory', 'mini app', 'trial', 'money health', 'plans limits'],
      },
      {
        id: 'driver-faq',
        title: 'Driver FAQ & CSV reference',
        description:
          'Answers for drivers: Company Connections, report card, proof and reviews, creator referrals, Telegram /status, screenshot and paste limits, Mini App signup, Facility Memory, Money Health, plans and trials, plus the CSV export column reference.',
        category: 'drivers',
        audiences: ['driver'],
        route: '/faq',
        status: 'live',
        keywords: ['faq', 'questions', 'csv', 'export', 'columns', 'help', 'telegram', 'status checked', 'company connections', 'report card', 'proof pdf qr', 'verified review withdraw', 'creator referral', 'screenshot ocr', 'paste parser', 'trial', 'facility', 'money health', 'guided help', 'dispatcher safety view only'],
      },
      {
        id: 'settlement-statements-reconciliation',
        title: 'Settlement statements & reconciliation',
        description:
          'How company-issued settlement statements, load matching, and driver reconciliation work today — and why they are recordkeeping only.',
        category: 'accounts_roles_data',
        audiences: ['driver', 'recruiter', 'driver_assistant', 'agency'],
        route: '/docs/settlement-statements-reconciliation',
        status: 'live',
        keywords: ['settlement', 'statement', 'pay statement', 'pay-statement', 'reconciliation', 'deduction', 'carrier', 'agency', 'pay'],
      },


      // Recruiters
      {
        id: 'recruiter-guide',
        title: 'Recruiter, Dispatch & Telegram Mini App guide',
        description:
          'Quick Post with Skip and cancel, screenshot intake, posting limits, Company Connections, dispatcher safety and view-only staff, Telegram lifecycle and visible /status behavior, ask-the-bot message and Call consent, proof profiles, verified reviews, Driver Report Card, creator referrals, reports, and the Mini App.',
        category: 'recruiters',
        audiences: ['recruiter', 'driver', 'agency'],
        route: '/recruiter/guide',
        status: 'live',
        keywords: ['recruiter', 'guide', 'opportunities', 'hiring', 'workflow', 'dispatch', 'dispatcher safety view only', 'telegram', 'bot', 'mini app', 'company connections', 'driver connection disconnect', 'group', 'quick post skip cancel', 'screenshot ocr', 'active load card', 'status checked time', 'arrived pickup', 'cancel load', 'ask bot message call consent', 'proof profile pdf qr', 'verified reviews withdraw', 'driver report card dispute bonus', 'creator referral disclosure payout', 'reports limits', 'trial'],
      },
      {
        id: 'recruiter-faq',
        title: 'Recruiter FAQ',
        description:
          'Answers for recruiters and carriers: Quick Post Skip and cancel, screenshots, Company Connections, staff roles, Telegram /status, ask-the-bot and Call, proof, reviews, report card, creator referrals, plans, limits, and trials.',
        category: 'recruiters',
        audiences: ['recruiter'],
        route: '/recruiter/faq',
        status: 'live',
        keywords: ['recruiter', 'faq', 'questions', 'hiring', 'quick post skip cancel', 'screenshot', 'company connections', 'dispatcher safety view only', 'telegram status checked', 'dispatch', 'ask bot call', 'proof pdf qr', 'verified review withdraw', 'driver report card', 'creator referral', 'plans limits reports', 'trial'],
      },
      {
        id: 'recruiter-features',
        title: 'Recruiter features overview',
        description:
          'Feature-by-feature recruiter summary: posting limits, Quick Post, Company Connections, Dispatch and Telegram, proof, reviews, report card, creator referrals, contracts, settlements, and billing.',
        category: 'recruiters',
        audiences: ['recruiter'],
        route: '/recruiter/features',
        status: 'live',
        keywords: ['recruiter', 'features', 'workspace', 'quick post', 'company connections', 'dispatch telegram status', 'proof reviews report card creator', 'plans limits'],
      },
      {
        id: 'recruiter-profile-closure',
        title: 'Closing or downgrading a recruiter profile',
        description:
          'Guide to safely closing, transferring or downgrading a recruiter profile. In preparation — the current product does not yet offer a self-service recruiter-profile closure control.',
        category: 'recruiters',
        audiences: ['recruiter'],
        route: null,
        status: 'planned',
        keywords: ['recruiter', 'close', 'downgrade', 'exit', 'profile'],
      },

      // Driver Assistants
      {
        id: 'assistants-agencies-overview',
        title: 'Driver assistants & agencies overview',
        description:
          'How assistants (free for up to 3 Pro or trial drivers) and agencies (Starter to Scale with member, active-client, and package limits; custom beyond 250 active clients) work with driver-approved permissions, packages, requests, work items, settlements, and reports.',
        category: 'driver_assistants',
        audiences: ['driver_assistant', 'agency', 'driver'],
        route: '/assistants-agencies',
        status: 'live',
        keywords: ['assistant', 'agency', 'delegation', 'permissions', 'members active clients packages limits', 'trial', 'settlements reports export', 'revoke'],
      },
      {
        id: 'assistant-self-leave',
        title: 'Leaving a driver as an assistant',
        description:
          'Guide to how an assistant can voluntarily leave a driver relationship. In preparation — the current product does not yet expose a self-service assistant leave control.',
        category: 'driver_assistants',
        audiences: ['driver_assistant'],
        route: null,
        status: 'planned',
        keywords: ['assistant', 'leave', 'unlink', 'exit'],
      },

      // Agencies
      {
        id: 'agency-transfer-closure',
        title: 'Leave, transfer, or archive an agency',
        description:
          'Non-owner members can leave, the owner can transfer ownership to an active member, and the owner can archive. Archive does not cancel billing, change owner, or unblock personal deletion.',
        category: 'agencies',
        audiences: ['agency'],
        route: '/agency',
        status: 'live',
        keywords: ['agency', 'leave', 'transfer', 'ownership', 'archive', 'billing', 'deletion'],
      },

      {
        id: 'company-connections-report-card',
        title: 'Company Connections & Driver Report Card',
        description:
          'Accept or decline a company, see assigned loads and settlements, disconnect while keeping records, and manage ratings, disputes, bonus criteria, sharing, dated PDF, and live QR.',
        category: 'drivers',
        audiences: ['driver', 'recruiter', 'agency'],
        route: '/how-to-use-haultrackerpro#company-connections',
        status: 'live',
        keywords: ['company connections', 'accept decline disconnect', 'assigned loads', 'driver report card', 'ratings dispute bonus criteria', 'sharing pdf live qr', 'no secret blacklist'],
      },
      {
        id: 'proof-reviews-creator-referrals',
        title: 'Proof profiles, verified reviews & creator referrals',
        description:
          'Separate Recruiter and Company Scores, dispatcher and recruiter proof, dated PDF and conditional live QR, review withdraw, and creator tracked link or QR with disclosure, consent, locked bonus terms, and external payout confirmation.',
        category: 'opportunities_contracts_safety',
        audiences: ['driver', 'recruiter', 'all'],
        route: '/recruiter/guide#proof-scores',
        status: 'live',
        keywords: ['proof profile', 'pdf qr rotate revoke public page', 'verified reviews', 'withdraw review', 'recruiter score company score', 'creator referral tracked link qr disclosure consent bonus payout'],
      },
      {
        id: 'quick-post-screenshot-status',
        title: 'Quick Post, screenshots & Telegram /status',
        description:
          'Paste, forward, caption screenshot, or bare screenshot intake; missing essentials one at a time with Skip and cancel; and the visible /status reply and pinned-card Checked-time behavior versus arrived status transitions.',
        category: 'recruiters',
        audiences: ['recruiter', 'driver', 'agency'],
        route: '/recruiter/guide#quick-post',
        status: 'live',
        keywords: ['quick post', 'skip cancel draft', 'screenshot ocr caption bare screenshot', 'telegram status checked time pinned card', 'arrived pickup arrived delivery', 'ask bot message call'],
      },

      {
        id: 'telegram-lifecycle-facility-memory',
        title: 'Telegram lifecycle & Facility Memory',
        description:
          'Bound group load lifecycle, pinned Active Load card, reminders, visible /status reply and Checked time, privacy-mode caveat, and company-private Facility Memory warnings.',
        category: 'recruiters',
        audiences: ['driver', 'recruiter', 'agency'],
        route: '/recruiter/guide#dispatch',
        status: 'live',
        keywords: ['telegram lifecycle', 'pinned active load', 'status checked', 'reminders accept pickup overdue pod', 'privacy mode', 'facility memory do not send again warning'],
      },
      {
        id: 'find-work-applications',
        title: 'Find Work & applications',
        description:
          'How drivers find opportunities, apply, consent to referral credit, and control separate phone and email contact release.',
        category: 'drivers',
        audiences: ['driver', 'recruiter'],
        route: '/find-work',
        status: 'live',
        keywords: ['find work', 'applications', 'apply', 'contact release phone email', 'referral consent'],
      },
      {
        id: 'opportunities-conversations-guide',
        title: 'Opportunities, saved jobs & Conversations',
        description:
          'Filter openings with Saved only and Reset filters, save privately or request info, then use the Driver and Recruiter inboxes with unread counts, requested/active/closed threads, neutral Driver label, and report/block.',
        category: 'drivers',
        audiences: ['driver', 'recruiter'],
        route: '/how-to-use-haultrackerpro#opportunities-conversations',
        status: 'live',
        keywords: ['opportunities saved only showing reset filters', 'conversations inbox unread requested active closed', 'neutral driver label report block view-only'],
      },
      {
        id: 'assistant-control-guided-help-guide',
        title: 'Assistant control, My drivers & Guided Help (free)',
        description:
          'Checking verdict, exact-email invites, cancel versus revoke, My drivers home with Not now, free-3 then Agency Starter, and Guided Help built-in rules versus Optional AI off.',
        category: 'driver_assistants',
        audiences: ['driver', 'assistant', 'agency'],
        route: '/how-to-use-haultrackerpro#assistant-guided-help',
        status: 'live',
        keywords: ['assistant control checking verdict', 'my drivers not now work queue', 'guided help free optional ai built-in rules'],
      },
      {
        id: 'agency-packages-share-link-guide',
        title: 'Agency packages & share link, step by step',
        description:
          'Create a package drivers can pick, share with drivers who may hire you on TikTok, Facebook, WhatsApp, or QR, then assign in Requests while the driver approves the exact access. Price is display text only.',
        category: 'agencies',
        audiences: ['agency', 'driver'],
        route: '/how-to-use-haultrackerpro#agency-packages',
        status: 'live',
        keywords: ['agency packages share link hire tiktok facebook whatsapp qr', 'driver picks package request approve access revoke', 'guided help free agency optional ai'],
      },
      {
        id: 'assistant-agency-permissions',
        title: 'Assistant & agency permission setup',
        description:
          'Granted permission scopes, Driver Control Center, revoke, service packages, private request link, work queue, and audit log.',
        category: 'driver_assistants',
        audiences: ['driver', 'driver_assistant', 'agency'],
        route: '/assistants-agencies',
        status: 'live',
        keywords: ['assistant permissions scopes revoke', 'driver control center', 'agency packages request link work queue audit log'],
      },
      {
        id: 'data-export-scope',
        title: 'Data export scope',
        description:
          'Driver CSV and full JSON export, Settings Data Export All My Data, document metadata limits, and saving original rate confirmations and contracts separately.',
        category: 'accounts_roles_data',
        audiences: ['driver', 'all'],
        route: '/faq',
        status: 'live',
        keywords: ['data export', 'export all my data', 'csv json columns', 'document metadata', 'rate confirmation contract files'],
      },
      {
        id: 'dispatcher-safety-data-views',
        title: 'Dispatcher, safety & view-only data views',
        description:
          'What dispatcher, safety, and view-only staff can see and change, including safety delivery confirmation, load cancellation, fleet records, alerts, and no-pay limits.',
        category: 'recruiters',
        audiences: ['recruiter', 'agency'],
        route: '/dispatch',
        status: 'live',
        keywords: ['dispatcher data view', 'safety confirm delivery cancel load fleet records alerts', 'view only cannot change', 'no pay settlements reports team'],
      },

      // Billing & Subscriptions
      {
        id: 'pricing-plans',
        title: 'Pricing & plans',
        description:
          'Exact prices and limits for Driver Free and Pro, Recruiter Standard through Fleet, Agency Starter through Scale, previews, and the three 7-day trial doors.',
        category: 'billing_subscriptions',
        audiences: ['all'],
        route: '/pricing',
        status: 'live',
        keywords: ['pricing', 'plans', 'limits', 'billing', 'subscription', 'upgrade', 'driver pro 19.99 179.88', 'recruiter standard starter growth fleet', 'agency starter team growth scale members packages', 'trial preview', 'paste parser 5 per week'],
      },
      {
        id: 'billing-cancellation-refunds',
        title: 'Billing, cancellation & permanent deletion',
        description:
          'How subscriptions, cancellation, and permanent account deletion actually work today across driver, recruiter, and agency contexts.',
        category: 'billing_subscriptions',
        audiences: ['all'],
        route: '/docs/billing-cancellation',
        status: 'live',
        keywords: ['cancel', 'refund', 'billing', 'subscription', 'stripe', 'portal'],
      },

      // Accounts, Roles & Data
      {
        id: 'terms-summary',
        title: 'Terms of Service',
        description:
          'The current published Terms of Service governing use of HaulTrackerPro.',
        category: 'accounts_roles_data',
        audiences: ['all'],
        route: '/terms',
        status: 'live',
        keywords: ['terms', 'legal', 'contract', 'agreement'],
      },
      {
        id: 'privacy-summary',
        title: 'Privacy Policy',
        description:
          'How HaulTrackerPro handles account and product data.',
        category: 'accounts_roles_data',
        audiences: ['all'],
        route: '/privacy',
        status: 'live',
        keywords: ['privacy', 'data', 'legal'],
      },
      {
        id: 'account-deletion-data-retention',
        title: 'Permanent account deletion & retained records',
        description:
          'The actual order of operations for permanent deletion, agency-owner blocking, and what may be retained, detached, or anonymized.',
        category: 'accounts_roles_data',
        audiences: ['all'],
        route: '/docs/account-deletion-data-retention',
        status: 'live',
        keywords: ['delete', 'deletion', 'retention', 'account', 'data', 'export'],
      },
      {
        id: 'roles-access-relationships',
        title: 'Account roles, delegated access & ending relationships',
        description:
          'How driver, dispatcher, safety, view-only, recruiter, creator, agency, assistant, and admin roles are scoped today, plus Company Connections, agency leave, transfer, and archive.',
        category: 'accounts_roles_data',
        audiences: ['all'],
        route: '/docs/roles-access-relationships',
        status: 'live',
        keywords: ['roles', 'driver', 'dispatcher', 'safety', 'view only', 'creator', 'admin', 'assistant', 'agency', 'recruiter', 'company connections', 'leave', 'transfer', 'access', 'permissions'],
      },
      {
        id: 'universal-consent-controls',
        title: 'Consent history & preferences',
        description:
          'Reviewing accepted policy versions and updating consent preferences. In preparation — the product does not yet expose a universal consent-history control.',
        category: 'accounts_roles_data',
        audiences: ['all'],
        route: null,
        status: 'planned',
        keywords: ['consent', 'history', 'policy', 'preferences'],
      },

      // Smart Tools, OCR & Calculations
      {
        id: 'ai-ocr-calculations-limits',
        title: 'Smart tools, OCR & calculation limitations',
        description:
          'How to interpret smart-tool, OCR, contract check, and calculation output — and where independent review is required before you rely on any of it.',
        category: 'ai_ocr_calculations',
        audiences: ['all'],
        route: '/docs/ai-ocr-calculation-limitations',
        status: 'live',
        keywords: ['ai', 'ocr', 'calculations', 'limits', 'accuracy', 'contract'],
      },

      // Opportunities, Contracts & Safety
      {
        id: 'opportunities-safety-guide',
        title: 'Opportunity & recruiting safety',
        description:
          'What drivers should independently verify before accepting an opportunity, and what recruiters and carriers are responsible for when posting.',
        category: 'opportunities_contracts_safety',
        audiences: ['driver', 'recruiter'],
        route: '/docs/opportunity-recruiting-safety',
        status: 'live',
        keywords: ['opportunities', 'safety', 'verification', 'report', 'recruiter', 'carrier'],
      },
    ] as DocsEntry[]
  ).map(freezeDocsEntry),
);

export function getAllDocs(): readonly DocsEntry[] {
  return DOCS_ENTRIES;
}

/**
 * Return a frozen map of category -> frozen array of frozen canonical
 * entries. The outer object and every category array are frozen; entries
 * inside are the same frozen canonical objects as `getAllDocs()`.
 */
export function getDocsByCategory(): Readonly<Record<DocsCategory, readonly DocsEntry[]>> {
  const buckets = Object.keys(DOCS_CATEGORY_LABELS).reduce((acc, cat) => {
    acc[cat as DocsCategory] = [];
    return acc;
  }, {} as Record<DocsCategory, DocsEntry[]>);
  for (const entry of DOCS_ENTRIES) {
    buckets[entry.category].push(entry);
  }
  const frozen = Object.keys(buckets).reduce((acc, cat) => {
    acc[cat as DocsCategory] = Object.freeze([...buckets[cat as DocsCategory]]);
    return acc;
  }, {} as Record<DocsCategory, readonly DocsEntry[]>);
  return Object.freeze(frozen);
}

export function isDocsEntryLinkable(entry: DocsEntry): boolean {
  return entry.status === 'live' && typeof entry.route === 'string' && entry.route.length > 0;
}

/**
 * Case-insensitive search across title, description, category label,
 * audience tags and keywords. ALWAYS returns a newly created frozen array
 * (never the canonical registry array itself), even for empty or
 * whitespace-only queries. Never mutates the underlying registry. Empty /
 * whitespace query returns the full list in canonical order.
 */
const DOCS_SEARCH_SYNONYMS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  photo: ['screenshot', 'ocr'],
  paycheck: ['settlement'],
  invite: ['company connections', 'accept'],
  qr: ['qr', 'proof'],
  ai: ['ai', 'guided help'],
});

export function searchDocs(query: string): readonly DocsEntry[] {
  const normalized = query.trim().toLowerCase();
  if (normalized.length === 0) return Object.freeze([...DOCS_ENTRIES]);
  const terms = normalized.split(/[^a-z0-9/]+/).filter(Boolean);
  const expanded = terms.flatMap((term) => [term, ...(DOCS_SEARCH_SYNONYMS[term] ?? [])]);
  const scored = DOCS_ENTRIES.map((entry, index) => {
    const haystack = [
      entry.title,
      entry.description,
      DOCS_CATEGORY_LABELS[entry.category],
      entry.category,
      ...entry.audiences,
      ...entry.keywords,
    ]
      .join(' ')
      .toLowerCase();
    const phraseScore = haystack.includes(normalized) ? 10 : 0;
    const termScore = expanded.reduce((score, term) => score + (haystack.includes(term) ? 1 : 0), 0);
    return { entry, index, score: phraseScore + termScore };
  }).filter(({ score }) => score > 0);
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  return Object.freeze(scored.map(({ entry }) => entry));
}
