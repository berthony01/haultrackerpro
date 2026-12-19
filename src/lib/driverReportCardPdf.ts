/** Driver Report Card PDF content. Only sections the driver enabled are
 * included, every score carries its count and date range, disputed
 * ratings carry the driver note, and expired ratings never print.
 * Rendering reuses the shared proofPdf builder; the QR is generated
 * client-side by LiveProofQr and points at the live share link. */
import {
  ANTI_BLACKLIST_COPY, REPORT_CATEGORIES, categoryLabel, categoryScoreLabel,
  disputeLabel, ratingDateLabel,
  type MyReportCard, type ReportRating, type ReportSectionKey,
} from '@/lib/driverReportCard';
import type { ProofPdfSection } from '@/lib/proofPdf';

export function driverReportCardPdfSections(
  card: MyReportCard,
  enabled: Partial<Record<ReportSectionKey, boolean>>,
): ProofPdfSection[] {
  const on = (key: ReportSectionKey) => enabled[key] === true;
  const sections: ProofPdfSection[] = [];
  for (const { key, label } of REPORT_CATEGORIES) {
    if (!on(key)) continue;
    const score = categoryScoreLabel(card.categories[key]);
    sections.push({ title: label, lines: [score.value, score.detail] });
  }
  if (on('rating_details')) {
    const visible: ReportRating[] = card.ratings.filter(r =>
      r.moderation_status === 'visible' && !r.is_expired && on(r.category));
    sections.push({
      title: 'Verified rating details',
      lines: visible.length === 0
        ? ['No current verified ratings to show.']
        : visible.slice(0, 25).map(r => {
            const dispute = disputeLabel(r);
            return `${categoryLabel(r.category)} ${r.score}/5 from ${r.company_name}, ${ratingDateLabel(r.created_at)} (${r.basis_label}). Factual basis: ${r.factual_basis}`
              + (dispute ? ` ${dispute}` : '')
              + (r.dispute_note ? ` Driver note: ${r.dispute_note}` : '')
              + (r.company_response ? ` Company response: ${r.company_response}` : '')
              + ` Expires from scores ${ratingDateLabel(r.expires_at)}.`;
          }),
    });
  }
  if (sections.length > 0) {
    sections.push({
      title: 'How to read this report card',
      lines: [
        ANTI_BLACKLIST_COPY,
        'Category scores show only at 3 or more eligible verified ratings, always with the count and date range. Ratings expire from scores after 12 months. Disputed ratings are excluded from scores while under review.',
      ],
    });
  }
  return sections;
}
