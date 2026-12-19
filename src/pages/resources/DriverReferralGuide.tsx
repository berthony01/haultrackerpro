import ResourceArticle from '@/components/resources/ResourceArticle';

export default function DriverReferralGuide() {
  return (
    <ResourceArticle
      path="/resources/driver-referral-tracking"
      seoTitle="Driver Referral Tracking for Trucking Opportunities | HaulTrackerPro"
      seoDescription="Learn how drivers and creators can refer drivers to recruiter opportunities with tracked links, QR codes, disclosure, consent, and external bonus terms."
      pageTitle="Driver Referral Tracking Guide"
      intro="HaulTrackerPro lets Pro drivers refer other drivers and lets creators share bonus-enabled jobs with tracked links or QR codes. Recruiters update statuses based on their own stated terms. Free drivers can still view existing referral history."
      sections={[
        {
          heading: 'How driver referrals work',
          bullets: [
            'Submitting a new driver referral is a Pro driver feature',
            'Pro drivers can share opportunities with other drivers and track progress in one place',
            'Free drivers can still view existing referrals they previously created',
            'Recruiters update statuses such as contacted, hired, eligible based on recruiter terms, or marked paid externally',
            'Recruiter-stated external referral terms are shown on the opportunity',
          ],
        },
        {
          heading: 'What the statuses mean',
          body: 'Statuses reflect updates the recruiter chooses to log. They are progress tracking only — they do not represent a payment guarantee or an enforceable promise from HaulTrackerPro.',
        },
        {
          heading: 'Creator referrals, step by step',
          bullets: [
            'Share the bonus-enabled job with your tracked link or QR and the required paid-referral disclosure',
            'Credit requires the driver to apply through your link and consent to credit you',
            'Self-referrals and duplicates do not count',
            'Never promise income, a hire, or a bonus',
            'Bonus terms are company-set and locked when the credited referral is created',
            'When the company marks a bonus paid externally, you confirm receipt or flag it not paid; the referred driver does not confirm payout',
          ],
        },
        {
          heading: 'External referral terms',
          body: 'Any referral bonus terms come from the recruiter, not from HaulTrackerPro. Drivers should read those terms carefully on the opportunity before referring others.',
        },
        {
          heading: 'How HaulTrackerPro helps',
          body: 'You get a single place to see referrals, statuses, and recruiter-stated terms. This makes it easier to follow up and stay organized.',
        },
      ]}
      disclaimer="Referral bonuses, if offered, are paid externally by recruiters. HaulTrackerPro tracks referral progress only and does not process, verify, guarantee, collect, hold, enforce, or pay referral bonuses."
      ctaTitle="Track referrals without guessing"
      ctaDescription="Referral bonuses, if offered, are paid externally by recruiters. HaulTrackerPro tracks progress only."
      ctas={[
        { label: 'Explore Opportunities', to: '/auth' },
        { label: 'Apply for Recruiter Access', to: '/recruiters', variant: 'outline' },
      ]}
      related={[
        { to: '/resources/trucking-recruiter-tools', title: 'Trucking Recruiter Tools' },
        { to: '/recruiter/faq', title: 'Recruiter FAQ' },
        { to: '/recruiter/features', title: 'Recruiter Features' },
      ]}
    />
  );
}
