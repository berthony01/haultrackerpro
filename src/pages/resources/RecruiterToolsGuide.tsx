import ResourceArticle from '@/components/resources/ResourceArticle';

export default function RecruiterToolsGuide() {
  return (
    <ResourceArticle
      path="/resources/trucking-recruiter-tools"
      seoTitle="Trucking Recruiter Tools & Driver Referral Tracking | HaulTrackerPro"
      seoDescription="Recruiter profile eligibility, Quick Post, structured opportunities, applicant tracking, Company Connections, proof profiles, verified reviews, creator referrals, Telegram dispatch, and contract workflow tools."
      pageTitle="Trucking Recruiter Tools Guide"
      intro="HaulTrackerPro gives eligible recruiter workspaces tools to post opportunities, manage applicants, connect drivers with consent, build proof, and track driver and creator referrals."
      sections={[
        {
          heading: 'Recruiter profile eligibility',
          body: 'A recruiter workspace can use standard posting once the recruiter profile is complete, a valid recruiter email is on file, current posting terms are accepted, and the account is active. A DOT or MC number is required only when the company type is Carrier / Motor Carrier. Verified Recruiter badge review is a separate trust-display process and is not required to post.',
        },
        {
          heading: 'Posting and applicant management',
          bullets: [
            '1 active standard opportunity at a time with unlimited drafts after profile completion and posting-term acceptance; paid plans raise the active limit',
            'Applicant and driver-interest management in one place',
            'Driver referral tracking with recruiter-controlled status updates',
            'External referral terms shown on each opportunity',
          ],
        },
        {
          heading: 'Quick Post',
          body: 'Tap Post Opportunity and paste or forward the job post you already have. An example and checklist show what complete looks like, missing essentials (pay, home time, equipment, hiring area, route, title) are named, and post strength shows readiness. Publishing stays blocked until the essentials are complete. A screenshot with job text in its caption works in the bot; a bare screenshot starts a draft and points you to Scan screenshot in the Mini App, where scanning runs on your device for your review. Missing essentials are asked one at a time in the bot. Pay must be exact, not a range. Tap Skip to move to the next question; Skip does not waive an essential. Confirm before publish. Send cancel before publish to cancel the draft; nothing is created or published from a cancelled draft. Pause after publish hides the live post. Screenshot scanning needs readable text, you review extracted text, extraction can fall back or hit caps, and completeness does not verify truth. One published post from a complete workspace (valid company phone required to show to drivers and the public; website optional) appears in Find Work, in the Jobs Mini App, and on its public page.',
        },
        {
          heading: 'Dispatch in Telegram',
          body: 'Posting a job is separate from dispatching a load. With a company workspace, a bound Telegram group, and the bot as group admin with Pin Messages permission, the dispatcher drops the load in the group, reviews, and taps Confirm. The bot pins the Active Load card; the driver taps Accept or Reject and the status buttons through Delivered and Upload POD. Cancel Load calls a load off; there is no Undo button. Private driver money never posts to the group, and safety can view loads, update status, confirm delivery, cancel a load, get alerts, and write fleet records, but the Safety preset does not grant dispatching or settlement access and agreed pay is not shown. Reports and team access are separate permissions not added by the Safety preset; if the owner separately grants them, that separate grant controls; view-only staff can view loads, status, and fleet records, cannot change loads or write fleet records, and do not see agreed pay; other recruiter permissions are separate grants not added by the view-only preset. Telegram privacy mode can hide ordinary group messages from the bot unless a group admin turns privacy mode off, so use /load or a strongly signalled load format if a dropped load is ignored. Send /status in the bound driver group to refresh the existing pinned Active Load card; the bot edits that card in place and updates its Checked time, does not post a duplicate card while that pinned card can be edited, and replies visibly: "Status updated. The pinned Active Load card is refreshed." If the card for the current load is not pinned yet, the bot edits that same card in place and pins it. A replacement Active Load card posts only when there is no pinned or current-load card it can edit, or the edit fails; then it pins the replacement and replies visibly: "Status updated. A new Active Load card is posted and pinned." If it cannot pin that replacement, the reply says it is posted but not pinned instead. If there is no active load, it replies, "Status checked. No active load in this group right now." If it cannot pin or refresh the card, the reply says so. Typing arrived records Arrived Pickup, not a refresh. Recruiters can ask the bot privately about a driver, message only after confirmation, or say call Tony; Call appears only when the driver released their phone number, consented to calls, and has not opted out, and the number is not printed in chat.',
        },
        {
          heading: 'Company Connections and staff roles',
          body: 'Invite a driver by HaulTrackerPro account email. The driver reviews the request in Company Connections and accepts or declines; no acceptance means no assigned loads. Authorized dispatchers see company loads, routes, mileage, and agreed pay, while personal loads, expenses, tax records, and private money stay private. Dispatcher, safety, and view-only staff are invite-only: safety can view loads, update status, confirm delivery, cancel a load, get alerts, and write fleet records, but the Safety preset does not grant dispatching or settlement access and agreed pay is not shown. Reports and team access are separate permissions not added by the Safety preset; if the owner separately grants them, that separate grant controls; view-only staff can view loads, status, and fleet records but cannot change loads, write fleet records, or see agreed pay. Facility Memory stays company-private, authorized dispatchers see warnings, and do-not-send-again is a warning, not an automatic block. Disconnecting stops new access and keeps existing records.',
        },
        {
          heading: 'Proof profiles, verified reviews, and Driver Report Card',
          body: 'Reviews and scores are free for every verified driver. Recruiter Score and Company Score are separate and show only after at least 3 verified reviews with count and date range. Recruiter proof owner flow is separate from dispatcher proof: set publish page name and sections, save, and copy the private share link when shown once. Dispatcher and recruiter proof stays private until shared; a dated PDF snapshot carries a live QR only when a private share link or published public page exists. A company can respond and appeal a review but cannot edit, delete, or withdraw it. The Driver Report Card belongs to the driver, shows every rating and factual basis, supports disputes and sharing controls, and has no secret blacklist or ranking.',
        },
        {
          heading: 'Creator referrals',
          body: 'Creators with an active profile and accepted disclosure share bonus-enabled jobs only, with a tracked link or QR, content kit, and paid-referral disclosure. Handle rules apply. Credit requires the driver to apply through the link and consent; self-referrals and own-company referrals never credit, and one referrer is credited per job. Bonus terms are company-set, locked when the credited referral is created, and paid externally. When the company marks a bonus paid, the creator/referrer confirms receipt or flags it not paid.',
        },
        {
          heading: 'Premium visibility and analytics',
          body: 'Standard includes 1 active opportunity, Starter 5, Growth 15, and Fleet 25 for existing or included Fleet access; drafts are unlimited and new standalone Fleet checkout is unavailable. Starter adds applicant status history, basic referral tracking, and carrier settlement issuance, not premium visibility, referral analytics, or reports. Growth/Fleet add premium visibility eligibility, recruiter reports (PDF + CSV), contract-management, rule-based contract checks, full referral tracking, and analytics. Fleet adds top-placement eligibility and priority support; team seats including the owner are Standard 1, Starter 2, Growth 5, and Fleet 15, while bulk tools, custom recruiter profile, and a company-level hiring dashboard are coming soon.',
        },
        {
          heading: 'Contract workflow tools',
          body: 'Universal driver contract review, decision, and hired-state workflow protection are available to all drivers. Growth and Fleet add the recruiter contract-management dashboard, contract upload/management interface, and rule-based risk checks. Not legal advice.',
        },
        {
          heading: 'How HaulTrackerPro helps',
          body: 'Recruiters get an eligible workspace, a clean applicant view, and referral tracking. Analytics and reports are Growth/Fleet tools.',
        },
      ]}
      disclaimer="HaulTrackerPro does not guarantee hires, driver quality, or specific recruiting outcomes. Referral payments, if offered, are paid externally by the recruiter under recruiter-stated terms."
      ctaTitle="Build a cleaner driver recruiting pipeline"
      ctaDescription="Add the recruiter workspace, complete the required profile and posting terms to unlock standard posting, and upgrade for premium recruiting tools."
      ctas={[
        { label: 'Add Recruiter Workspace', to: '/recruiters' },
        { label: 'Explore Recruiter Tools', to: '/recruiter/features', variant: 'outline' },
      ]}
      related={[
        { to: '/resources/driver-referral-tracking', title: 'Driver Referral Tracking' },
        { to: '/recruiter/faq', title: 'Recruiter FAQ' },
        { to: '/recruiter/guide', title: 'Recruiter Guide' },
      ]}
    />
  );
}
