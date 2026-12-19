import ResourceArticle from '@/components/resources/ResourceArticle';

export default function RecruiterToolsGuide() {
  return (
    <ResourceArticle
      path="/resources/trucking-recruiter-tools"
      seoTitle="Trucking Recruiter Tools & Driver Referral Tracking | HaulTrackerPro"
      seoDescription="Recruiter profile eligibility, Quick Post, structured opportunities, applicant tracking, referral analytics, premium visibility, Telegram dispatch, and contract workflow tools."
      pageTitle="Trucking Recruiter Tools Guide"
      intro="HaulTrackerPro gives eligible recruiter workspaces tools to post opportunities, manage applicants, and track driver-to-driver referrals."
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
          body: 'Tap Post Opportunity and paste or forward the job post you already have. An example and checklist show what complete looks like, missing essentials (pay, home time, equipment, hiring area, route, title) are named, and post strength shows readiness. Publishing stays blocked until the essentials are complete. A screenshot with job text in its caption works in the bot; a bare screenshot starts a draft and points you to Scan screenshot in the Mini App, where scanning runs on your device for your review. Missing essentials are asked one at a time in the bot. One published post appears in Find Work, in the Jobs Mini App, and on its public page.',
        },
        {
          heading: 'Dispatch in Telegram',
          body: 'Posting a job is separate from dispatching a load. With a company workspace, a bound Telegram group, and the bot as group admin with Pin Messages permission, the dispatcher drops the load in the group, reviews, and taps Confirm. The bot pins the Active Load card; the driver taps Accept or Reject and the status buttons through Delivered and Upload POD. Cancel Load calls a load off; there is no Undo button. Private driver money never posts to the group, and safety sees status, not pay. Recruiters can also ask the bot privately about a driver, and a Call button appears only when the driver released their phone number and consented to calls.',
        },
        {
          heading: 'Premium visibility and analytics',
          body: 'Paid plans add premium visibility, referral analytics, and reports on top of standard posting. Growth adds recruiter reports, contract-management, and rule-based contract checks. Fleet adds top-placement eligibility and priority support; team seats, bulk tools, custom recruiter profile, and a company-level hiring dashboard are coming soon.',
        },
        {
          heading: 'Contract workflow tools',
          body: 'Universal driver contract review, decision, and hired-state workflow protection are available to all drivers. Growth and Fleet add the recruiter contract-management dashboard, contract upload/management interface, and rule-based risk checks. Not legal advice.',
        },
        {
          heading: 'How HaulTrackerPro helps',
          body: 'Recruiters get an eligible workspace, a clean applicant view, referral tracking, and analytics — without buying multiple tools.',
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
