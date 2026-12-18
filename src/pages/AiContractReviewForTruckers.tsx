import ContractSeoPage from '@/components/contracts/ContractSeoPage';

export default function AiContractReviewForTruckers() {
  return (
    <ContractSeoPage
      path="/ai-contract-review-for-truckers"
      title="Contract Review for Truckers"
      description="Use rule-based contract checks to understand trucking agreements, identify risk flags, and make clearer decisions before approving or signing."
      h1="Contract Review for Truckers"
      headerLabel="Contract Review"
      breadcrumbName="Contract Review for Truckers"
      intro="Trucking contracts are long, dense, and full of terms that affect pay, deductions, and what happens if you leave. rule-based contract checks reads the document and surfaces the parts that deserve attention so drivers can make a clearer decision before approving or signing."
      reviewItems={[
        'Plain-English summary of the agreement',
        'Risk flags for deductions and escrow',
        'Lease-purchase and walk-away terms',
        'Maintenance and insurance responsibility',
        'Chargebacks and damage liability',
        'Termination clauses',
        'Non-compete or restriction language',
        'Equipment return terms',
        'Recruiter promises vs written contract language',
        'Driver approval required before hire; optional signature recorded in-app',
      ]}
      extraSections={[
        {
          heading: 'How contract checks helps truckers',
          body: 'Checks do not replace reading the contract. They help drivers focus. Instead of skimming 30 pages of legal text, you see a summary, the risk flags, and the clauses worth a second look. That makes it easier to ask informed questions, request changes, or take the contract to a qualified attorney before signing.',
        },
      ]}
      faqs={[
        {
          q: 'How does contract checks work for truckers?',
          a: 'The contract is read by built-in rule-based checks, which produce a plain-English summary and surfaces clauses that commonly cause issues — escrow, deductions, lease-purchase terms, termination, non-compete, and chargebacks. The driver still reads and decides.',
        },
        {
          q: 'Is contract checks legal advice?',
          a: 'No. contract checks is informational only. HaulTrackerPro is not a law firm and does not provide legal advice. Always read the full contract and consider speaking with a qualified attorney before signing important agreements.',
        },
        {
          q: 'Can the checks miss something important?',
          a: 'Yes. Risk flags help drivers focus, but no automated tool catches everything. Read the full contract yourself and ask a qualified attorney about anything you are unsure of.',
        },
        {
          q: 'Is contract checks free?',
          a: 'HaulTrackerPro may let drivers start with basic contract viewing, risk flags, and approval decisions. Advanced tools like deeper clause review, contract history, downloadable records, and follow-up help may be part of Pro. The goal is to make basic protection accessible while keeping advanced workflow tools sustainable.',
        },
        {
          q: 'Does HaulTrackerPro sign the contract for me?',
          a: 'No. The driver decides. HaulTrackerPro can record an in-app approval or signature as a platform record of consent — it is not a DocuSign-equivalent or qualified electronic signature.',
        },
      ]}
    />
  );
}
