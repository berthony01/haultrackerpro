/** Shared proof-profile PDF builder (dispatcher proof now, recruiter
 * proof later). Uses the existing jspdf dependency; no paid service.
 * The PDF is a snapshot: it always prints the generated date and states
 * that the live profile is the current source of truth. Callers pass
 * only privacy-enabled sections. */
import jsPDF from 'jspdf';

export interface ProofPdfSection {
  title: string;
  lines: string[];
}

export interface ProofPdfInput {
  /** e.g. "Dispatcher Proof Profile" */
  title: string;
  companyName: string;
  headline?: string | null;
  generatedAt: Date;
  /** Live profile URL the QR encodes, or null when no live link exists. */
  liveUrl: string | null;
  /** Client-generated QR PNG data URL, or null to print the URL only. */
  qrPngDataUrl?: string | null;
  sections: ProofPdfSection[];
}

export const PROOF_PDF_LIVE_NOTE =
  'This PDF is a snapshot. The live profile is the current source of truth. ' +
  'Scan the QR code or open the live link for current numbers. ' +
  'If the private share link is regenerated or revoked, a QR encoding that old link stops opening the live profile. A published public page stays live until unpublished. This PDF stays readable as a dated snapshot.';

export function buildProofPdf(input: ProofPdfInput): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' });
  const pageW = 612;
  const pageH = 792;
  const margin = 48;
  const width = pageW - margin * 2;
  let y = margin;

  const ensure = (needed: number) => {
    if (y + needed > pageH - margin) {
      doc.addPage();
      y = margin;
    }
  };
  const text = (value: string, size: number, bold = false, gap = 6) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(size);
    for (const line of doc.splitTextToSize(value, width) as string[]) {
      ensure(size + 4);
      doc.text(line, margin, y);
      y += size + 4;
    }
    y += gap;
  };

  text(input.title, 11, true, 2);
  text(input.companyName, 22, true, 2);
  if (input.headline) text(input.headline, 12, false, 4);
  text(`Generated ${input.generatedAt.toLocaleDateString(undefined, {
    month: 'long', day: 'numeric', year: 'numeric',
  })}`, 10, false, 10);

  if (input.liveUrl) {
    if (input.qrPngDataUrl) {
      ensure(150);
      doc.addImage(input.qrPngDataUrl, 'PNG', margin, y, 132, 132);
      y += 140;
    }
    text(`Live profile: ${input.liveUrl}`, 10, true, 2);
    text('Scan the QR code for the live profile.', 10, false, 10);
  } else {
    text('No live link was active when this PDF was generated. Ask the company for a current share link.', 10, false, 10);
  }

  for (const section of input.sections) {
    ensure(40);
    text(section.title, 14, true, 4);
    for (const line of section.lines) text(line, 11, false, 3);
    y += 8;
  }

  ensure(60);
  text(PROOF_PDF_LIVE_NOTE, 10, false, 4);
  text('Built from real HaulTrackerPro records. Driver names, pay and private money are never shown. Small samples are labelled, not dressed up.', 10, false, 0);
  return doc;
}

export function saveProofPdf(input: ProofPdfInput, fileName: string): void {
  buildProofPdf(input).save(fileName);
}
