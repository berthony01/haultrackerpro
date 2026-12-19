import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(p, 'utf8');
const recruiter = read('src/components/opportunities/RecruiterProofPanel.tsx');
const dispatcher = read('src/components/dispatch/DispatcherProofProfile.tsx');
const driver = read('src/components/proof/DriverReportCardPanel.tsx');
const creator = read('src/components/opportunities/CreatorReferralKit.tsx');
const jobShare = read('src/components/opportunities/JobSharePanel.tsx');
const liveQr = read('src/components/proof/LiveProofQr.tsx');
const qrDownload = read('src/lib/qrDownload.ts');
const proofPdf = read('src/lib/proofPdf.ts');
const scan = read('src/components/ScanLoadModal.tsx');
const dispatch = read('src/pages/DispatchDashboard.tsx');
const admin = read('src/pages/Admin.tsx');
const disputePanel = read('src/components/admin/AdminDriverReportDisputePanel.tsx');
const migration = read('supabase/migrations/20261219110000_admin_driver_report_disputes.sql');
const guides = [
  read('src/pages/FAQ.tsx'),
  read('src/pages/HowToUseHaulTrackerPro.tsx'),
  read('src/pages/recruiter/RecruiterGuide.tsx'),
  read('src/components/assistant/guidedTopics.ts'),
].join('\n');

describe('proof audit defects Dec 19 2026', () => {
  it('recruiter proof PDF embeds the live QR image', () => {
    expect(recruiter).toContain('liveProofQrPngDataUrl(qrRef.current)');
    expect(recruiter).toContain("doc.addImage(qrPng, 'PNG'");
    expect(recruiter).toContain('<LiveProofQr ref={qrRef}');
  });

  it('QR and PDF use saved slug only, never unsaved form state', () => {
    expect(recruiter).toContain('const savedSlug = settings?.share_slug ?? null;');
    expect(recruiter).not.toContain('slug || settings?.share_slug');
    expect(recruiter).not.toContain('isPublic && !!slug');
    expect(dispatcher).not.toContain('payload.share_slug ?? (slug.trim()');
    expect(driver).not.toContain('payload.share_slug ?? (slug.trim()');
  });

  it('rotate/revoke copy is truthful about the public page', () => {
    for (const src of [recruiter, dispatcher, driver, guides, proofPdf]) {
      expect(src).not.toContain('kills old');
      expect(src).toContain('public page');
    }
    expect(recruiter).toContain('still published');
    expect(dispatcher).toContain('still published');
    expect(driver).toContain('still published');
  });

  it('downloaded QRs carry a white quiet zone', () => {
    expect(qrDownload).toContain('qrSvgWithQuietZone');
    expect(qrDownload).toContain('padModules = 4');
    expect(creator).toContain('downloadQrSvgWithQuietZone');
    expect(recruiter).toContain('downloadQrSvgWithQuietZone');
    expect(jobShare).toContain('bg-white p-4');
    expect(liveQr).toContain('quiet zone');
  });

  it('admin dispute queue exists end to end', () => {
    expect(migration).toContain('admin_list_driver_report_disputes');
    expect(migration).toContain('is_admin(auth.uid())');
    expect(disputePanel).toContain('admin_list_driver_report_disputes');
    expect(disputePanel).toContain('admin_moderate_driver_report_dispute');
    expect(admin).toContain('<AdminDriverReportDisputePanel />');
  });

  it('view-only staff get a clean dispatch gate', () => {
    expect(dispatch).toContain('const viewOnly = !owner && !perms.canDispatchLoads');
    expect(dispatch).toContain('You have view-only access.');
    expect(dispatch).toContain('{(owner || perms.canDispatchLoads) && <CompanyRateDriverPanel');
  });

  it('scan worker and preview URL are always cleaned up', () => {
    expect(scan).toContain('await worker.terminate().catch');
    expect(scan).toContain('URL.revokeObjectURL(previewRef.current)');
  });
});
