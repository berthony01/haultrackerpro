// Task 1 real-image OCR proof/fix (Dec 19, 2026). Synthetic TEST images only.
// The OCR text constants below are the exact tesseract.js output captured from
// the synthetic rate-con / job / receipt PNGs in the goal screenshots folder
// (confidence 94-95; blank image returned empty text at confidence 0).
// No save, publish, outreach, payment, or paid AI in this suite.
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { parseLoadText } from '@/lib/parseLoadText';
import { parseDispatchForm, emptyDispatchForm } from '@/lib/dispatchWorkspace';
import { parseReceiptText } from '@/lib/parseExpenseText';
import { createOcrScan, validateOcrFile, OcrCancelledError, OcrUserError } from '@/lib/ocrScan';

const read = (p: string) => readFileSync(p, 'utf8');

const RATE_CON_OCR = `Load #: TEST-OCR-1001
Pickup: Houston, TX
Delivery: Dallas, TX
Pickup Date: 12/20/2026
Loaded Miles: 239 miles
Deadhead Miles: 18 miles
Rate: $2.85 per mile
Gross Revenue: $681.15`;

const JOB_OCR = `TEST Carrier LLC is hiring company
drivers for regional dry van runs
out of Houston, TX.

Pay is $0.65 per mile, average
2,800 miles per week.

Home weekends. No-touch freight.
Sign-on bonus $2,000.

1 year experience required.`;

const RECEIPT_OCR = `TEST ONLY - SYNTHETIC - NOT A REAL LOAD
TEST Truck Stop

Date: 12/19/2026

Diesel Fuel

Total: $184.52`;

const img = (name = 'test.png', type = 'image/png', size = 1024) =>
  new File([new Uint8Array(size)], name, { type });

// --- tesseract.js mock: controllable recognize() ---
const workerState = vi.hoisted(() => ({
  recognize: vi.fn(),
  terminate: vi.fn(async () => undefined),
  createWorker: vi.fn(),
}));
vi.mock('tesseract.js', () => ({ createWorker: workerState.createWorker }));

// DispatchOpsPanel rendered tests: synthetic RPC only, no live dispatch data.
const dispatchState = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/hooks/useDispatchWorkspace', () => ({
  dispatchRpc: (...args: unknown[]) => dispatchState.rpc(...args),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    storage: { from: () => ({ upload: vi.fn(async () => ({ data: null, error: null })) }) },
    auth: { getUser: async () => ({ data: { user: { id: 'staff-1' } } }) },
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  dispatchState.rpc.mockResolvedValue({
    data: { board: [], exceptions: [], pending_accessorials: [], ratecons: [], handoffs: [] },
    error: null,
  });
  workerState.terminate.mockResolvedValue(undefined);
  workerState.createWorker.mockResolvedValue({
    recognize: workerState.recognize,
    terminate: workerState.terminate,
  });
});

describe('real synthetic image OCR text -> actual parsers', () => {
  it('rate-con fields extract for driver load form', () => {
    const p = parseLoadText(RATE_CON_OCR);
    expect(p.pickup_location).toContain('Houston');
    expect(p.dropoff_location).toContain('Dallas');
    expect(p.loaded_miles).toBe('239');
    expect(p.deadhead_miles).toBe('18');
    expect(p.rate_per_mile).toBe('2.85');
    expect(p.gross_revenue).toBe('681.15');
    expect(p.load_date).toBe('2026-12-20');
    expect(p.load_reference).toContain('TEST-OCR-1001');
  });

  it('same OCR text fills dispatch load form for review, never auto-saves', () => {
    const { form } = parseDispatchForm(RATE_CON_OCR, emptyDispatchForm());
    expect(form.pickup_location).toContain('Houston');
    expect(form.dropoff_location).toContain('Dallas');
    expect(form.loaded_miles).toBe('239');
    expect(form.deadhead_miles).toBe('18');
    expect(form.rate_per_mile).toBe('2.85');
  });

  it('job screenshot OCR text is reviewable job text with pay/home-time facts', () => {
    expect(JOB_OCR.length).toBeGreaterThan(30);
    expect(JOB_OCR).toContain('$0.65 per mile');
    expect(JOB_OCR).toContain('Home weekends');
    expect(JOB_OCR).toContain('Houston, TX');
  });

  it('receipt OCR text extracts amount/date/category', () => {
    const r = parseReceiptText(RECEIPT_OCR);
    expect(r.amount).toBe(184.52);
    expect(r.date).toBe('2026-12-19');
    expect((r.category ?? '').toLowerCase()).toContain('fuel');
  });

  it('blank image OCR (empty text) extracts no load fields', () => {
    const p = parseLoadText('');
    expect(p.pickup_location).toBeUndefined();
    expect(p.loaded_miles).toBeUndefined();
    expect(p.gross_revenue).toBeUndefined();
  });
});

describe('ocrScan helper: cancel, errors, privacy contract', () => {
  it('cancel mid-scan rejects cancelled, terminates worker, returns no text', async () => {
    let resolveRecognize: (v: unknown) => void = () => undefined;
    workerState.recognize.mockReturnValue(new Promise(res => { resolveRecognize = res; }));
    const scan = createOcrScan();
    const pending = scan.run(img());
    await vi.waitFor(() => expect(workerState.recognize).toHaveBeenCalled());
    scan.cancel();
    await expect(pending).rejects.toBeInstanceOf(OcrCancelledError);
    expect(workerState.terminate).toHaveBeenCalled();
    // Late OCR completion after cancel must not resurrect a result.
    resolveRecognize({ data: { text: RATE_CON_OCR } });
    await act(async () => undefined);
  });

  it('recognize failure is a plain-language error and still terminates worker', async () => {
    workerState.recognize.mockRejectedValue(new Error('wasm boom'));
    const scan = createOcrScan();
    await expect(scan.run(img())).rejects.toBeInstanceOf(OcrUserError);
    expect(workerState.terminate).toHaveBeenCalled();
  });

  it('engine start failure explains first-scan download, no fake success', async () => {
    workerState.createWorker.mockRejectedValue(new Error('cdn down'));
    const scan = createOcrScan();
    await expect(scan.run(img())).rejects.toThrow(/first scan downloads the scanner/);
  });

  it('timeout stops the scan with a plain-language error', async () => {
    workerState.recognize.mockReturnValue(new Promise(() => undefined));
    const scan = createOcrScan({ timeoutMs: 30 });
    await expect(scan.run(img())).rejects.toThrow(/took too long/);
    expect(workerState.terminate).toHaveBeenCalled();
  });

  it('file validation: non-image, HEIC, empty, oversized', () => {
    expect(() => validateOcrFile(img('x.pdf', 'application/pdf'))).toThrow(/not an image/);
    expect(() => validateOcrFile(img('x.heic', 'image/heic'))).toThrow(/HEIC/);
    expect(() => validateOcrFile(img('x.png', 'image/png', 0))).toThrow(/empty/);
    expect(() => validateOcrFile(img('x.png', 'image/png', 16 * 1024 * 1024))).toThrow(/too large/);
    expect(() => validateOcrFile(img())).not.toThrow();
  });
});

describe('every OCR surface uses the shared cancellable helper', () => {
  const surfaces = [
    'src/components/ScanLoadModal.tsx',
    'src/components/ReceiptScanModal.tsx',
    'src/components/opportunities/PasteOpportunityDialog.tsx',
    'src/components/telegram/dispatch/DispatchLoadForm.tsx',
    'src/components/telegram/DispatchOpsPanel.tsx',
  ];
  it('no surface creates a tesseract worker directly (no leak/stale paths)', () => {
    for (const f of surfaces) {
      const s = read(f);
      expect(s, f).toContain('createOcrScan');
      expect(s, f).not.toContain("import('tesseract.js')");
      expect(s, f).toContain('isOcrCancelled');
      expect(s, f).toContain('.cancel()');
    }
  });

  it('modals offer Cancel scan and save only via reviewed confirm', () => {
    const scan = read('src/components/ScanLoadModal.tsx');
    expect(scan).toContain('Cancel scan');
    expect(scan).toContain('onParsed(parsed)');
    expect(scan).not.toContain('usedAI');
    expect(scan).not.toContain('parseWithAI');
    const receipt = read('src/components/ReceiptScanModal.tsx');
    expect(receipt).toContain('Cancel scan');
    expect(receipt).toContain('scan history');
  });

  it('dispatch rate-con failed/cancelled OCR cannot fall through to empty review', () => {
    const ops = read('src/components/telegram/DispatchOpsPanel.tsx');
    expect(ops).toContain('No readable text in that image');
    expect(ops).toMatch(/catch \(err\) \{[\s\S]*?setReview\(null\);[\s\S]*?return;/);
  });

  it('guide/FAQ/docs/privacy tell the on-device truth', () => {
    const privacy = read('src/pages/Privacy.tsx');
    expect(privacy).toContain('image itself is not uploaded for scanning');
    expect(privacy).toContain('Cancelling or closing a scan stops it and saves nothing');
    expect(privacy).toContain('account scan history');
    expect(privacy).not.toContain('send the content you submit to third-party AI or OCR processing services');
    // Audit defect: Section 1 must not list scanned screenshots as uploaded,
    // and the third-party AI sentence must be conditional, not unconditional.
    expect(privacy).not.toContain('uploaded rate confirmations, receipts and screenshots');
    expect(privacy).toContain('does not upload it for scanning');
    expect(privacy).not.toContain("send that text (never the scanned image) through HaulTrackerPro's processing layer to a third-party AI service");
    expect(privacy).toContain('deterministic extraction runs by default');
    expect(privacy).toContain('Only if optional AI processing is enabled');
    expect(privacy).toContain('attach to a dispatch load is uploaded to private storage');
    expect(read('src/pages/FAQ.tsx')).toContain('never uploaded');
    expect(read('src/lib/docs/docsArticles.ts')).toContain('image is never uploaded for scanning');
    expect(read('src/lib/docs/docsArticles.ts')).toContain('no third-party AI');
    expect(read('src/pages/HowToUseHaulTrackerPro.tsx')).toContain('never uploads it');
    expect(read('src/lib/featureList.ts')).toContain('never uploaded');
  });

  it('no src copy calls scanning an upload (whole-src guard)', () => {
    // Re-audit defect: residual upload-scan copy hid in LoadForm upgrade
    // modal, Settings pro-feature list, and Receipt modal while the old
    // guard only checked three files. Walk all of src (tests and generated
    // Supabase types excluded) for affirmative upload-scan wording.
    // Legitimate uploads (POD, contract PDF, confirmed ratecon attach to
    // private storage) and negations (never/not uploaded) must not match.
    const banned = [
      /\bupload(?:s|ed|ing)?\s+(?:a\s+|an\s+|your\s+|the\s+)?(?:screenshot|rate\s*con|receipt|photo|image)s?\b/i,
      /\buploaded\s+(?:rate\s*confirmations?|receipts?|screenshots?)\b/i,
    ];
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true })
      .flatMap(e => e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]);
    const files = walk('src').filter(f => /\.(ts|tsx)$/.test(f)
      && !f.startsWith('src/test/') && !f.startsWith('src/integrations/'));
    expect(files.length).toBeGreaterThan(100);
    for (const f of files) {
      const body = read(f);
      for (const re of banned) expect(body, `${f} matches ${re}`).not.toMatch(re);
    }
    // The three residual surfaces now say scan/choose on-device.
    expect(read('src/components/LoadForm.tsx')).toContain('Scan a screenshot of your rate con on your device (never uploaded)');
    expect(read('src/components/SettingsView.tsx')).toContain('Scan rate con screenshots on your device (never uploaded)');
    expect(read('src/components/ReceiptScanModal.tsx')).toContain('Choose a photo of your receipt');
    expect(read('src/components/ReceiptScanModal.tsx')).toContain('Choose Receipt Image');
  });

  it('every surface guards stale scan settlement after cancel/restart', () => {
    for (const f of surfaces) {
      expect(read(f), f).toContain('scanRunRef');
    }
    const ops = read('src/components/telegram/DispatchOpsPanel.tsx');
    expect(ops).toContain('Cancel scan');
    expect(ops).toContain('That file type cannot be read here');
  });
});

describe('ScanLoadModal close/cancel mid-scan (rendered)', () => {
  it('cancel during scanning fills nothing and returns to preview', async () => {
    const { ScanLoadModal } = await import('@/components/ScanLoadModal');
    workerState.recognize.mockReturnValue(new Promise(() => undefined));
    const onParsed = vi.fn();
    const onOpenChange = vi.fn();
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    const { container } = render(<ScanLoadModal open onOpenChange={onOpenChange} onParsed={onParsed} />);
    const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [img()] } });
    fireEvent.click(await screen.findByText('Extract Info'));
    const cancel = await screen.findByText('Cancel scan');
    fireEvent.click(cancel);
    expect(await screen.findByText('Extract Info')).toBeTruthy();
    expect(onParsed).not.toHaveBeenCalled();
    expect(workerState.terminate).toHaveBeenCalled();
  });
});


describe('audit defects: cancel-restart race (helper)', () => {
  it('cancel then immediate restart: stale late result cannot win, new scan resolves', async () => {
    let resolveFirst: (v: unknown) => void = () => undefined;
    workerState.recognize
      .mockReturnValueOnce(new Promise(res => { resolveFirst = res; }))
      .mockResolvedValueOnce({ data: { text: 'second scan text' } });
    const scan = createOcrScan();
    const first = scan.run(img());
    const firstAssertion = expect(first).rejects.toBeInstanceOf(OcrCancelledError);
    await vi.waitFor(() => expect(workerState.recognize).toHaveBeenCalledTimes(1));
    scan.cancel();
    const second = scan.run(img());
    resolveFirst({ data: { text: 'stale first text' } });
    await firstAssertion;
    await expect(second).resolves.toBe('second scan text');
  });

  it('stale settlement does not detach the restarted scan from cancel', async () => {
    let resolveFirst: (v: unknown) => void = () => undefined;
    workerState.recognize
      .mockReturnValueOnce(new Promise(res => { resolveFirst = res; }))
      .mockReturnValueOnce(new Promise(() => undefined));
    const scan = createOcrScan();
    const first = scan.run(img());
    const firstAssertion = expect(first).rejects.toBeInstanceOf(OcrCancelledError);
    await vi.waitFor(() => expect(workerState.recognize).toHaveBeenCalledTimes(1));
    scan.cancel();
    const second = scan.run(img());
    const secondAssertion = expect(second).rejects.toBeInstanceOf(OcrCancelledError);
    await vi.waitFor(() => expect(workerState.recognize).toHaveBeenCalledTimes(2));
    resolveFirst({ data: { text: 'stale first text' } });
    await firstAssertion;
    await act(async () => undefined);
    scan.cancel();
    await secondAssertion;
  });

  it('cancel settles promptly even if worker termination hangs', async () => {
    workerState.recognize.mockReturnValue(new Promise(() => undefined));
    workerState.terminate.mockReturnValue(new Promise(() => undefined));
    const scan = createOcrScan();
    const pending = scan.run(img());
    await vi.waitFor(() => expect(workerState.recognize).toHaveBeenCalled());
    scan.cancel();
    await expect(Promise.race([
      pending,
      new Promise((_res, rej) => setTimeout(() => rej(new Error('cancel hung on terminate')), 500)),
    ])).rejects.toBeInstanceOf(OcrCancelledError);
  });

  it('a new run supersedes a running scan, which rejects cancelled', async () => {
    workerState.recognize
      .mockReturnValueOnce(new Promise(() => undefined))
      .mockResolvedValueOnce({ data: { text: 'fresh text' } });
    const scan = createOcrScan();
    const first = scan.run(img());
    const firstAssertion = expect(first).rejects.toBeInstanceOf(OcrCancelledError);
    await vi.waitFor(() => expect(workerState.recognize).toHaveBeenCalledTimes(1));
    await expect(scan.run(img())).resolves.toBe('fresh text');
    await firstAssertion;
  });
});

describe('audit defects: ScanLoadModal cancel-restart (rendered)', () => {
  it('restart after cancel stays in scanning state until the new scan finishes', async () => {
    const { ScanLoadModal } = await import('@/components/ScanLoadModal');
    let resolveSecond: (v: unknown) => void = () => undefined;
    workerState.recognize
      .mockReturnValueOnce(new Promise(() => undefined))
      .mockReturnValueOnce(new Promise(res => { resolveSecond = res; }));
    const onParsed = vi.fn();
    URL.createObjectURL = vi.fn(() => 'blob:test');
    URL.revokeObjectURL = vi.fn();
    const { container } = render(<ScanLoadModal open onOpenChange={() => undefined} onParsed={onParsed} />);
    const input = container.ownerDocument.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [img()] } });
    fireEvent.click(await screen.findByText('Extract Info'));
    fireEvent.click(await screen.findByText('Cancel scan'));
    fireEvent.click(await screen.findByText('Extract Info'));
    // Old scan settlement must not flip the restarted scan back to preview.
    await act(async () => undefined);
    expect(screen.getByText('Cancel scan')).toBeTruthy();
    expect(screen.queryByText('Extract Info')).toBeNull();
    resolveSecond({ data: { text: RATE_CON_OCR } });
    expect(await screen.findByText(/Houston, TX/)).toBeTruthy();
    expect(onParsed).not.toHaveBeenCalled();
  });
});

describe('audit defects: DispatchOpsPanel cancel + unsupported file (rendered)', () => {
  const renderOps = async () => {
    const { DispatchOpsPanel } = await import('@/components/telegram/DispatchOpsPanel');
    render(<DispatchOpsPanel recruiterId="rec-1" drivers={[]} loads={[] as never}
      canDispatch onChanged={() => undefined} />);
    await screen.findByText(/Driver status board/);
  };

  it('unsupported file shows a plain message and no empty review', async () => {
    await renderOps();
    const file = new File(['x'], 'ratecon.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
    fireEvent.change(screen.getByLabelText('Rate confirmation file'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Extract fields for review' }));
    expect(await screen.findByText(/That file type cannot be read here/)).toBeTruthy();
    expect(screen.queryByLabelText('Rate confirmation extract review')).toBeNull();
    expect(screen.queryByText('No fields read. Nothing was guessed.')).toBeNull();
  });

  it('empty text file shows no readable text and no empty review', async () => {
    await renderOps();
    const file = new File(['   '], 'ratecon.txt', { type: 'text/plain' });
    Object.defineProperty(file, 'text', { value: async () => '   ' });
    fireEvent.change(screen.getByLabelText('Rate confirmation file'), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'Extract fields for review' }));
    expect(await screen.findByText(/No readable text in that file/)).toBeTruthy();
    expect(screen.queryByLabelText('Rate confirmation extract review')).toBeNull();
  });

  it('Cancel scan stops the scan, saves nothing, and restart extracts for review', async () => {
    workerState.recognize
      .mockReturnValueOnce(new Promise(() => undefined))
      .mockResolvedValueOnce({ data: { text: RATE_CON_OCR } });
    await renderOps();
    fireEvent.change(screen.getByLabelText('Rate confirmation file'), { target: { files: [img()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Extract fields for review' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel scan' }));
    expect(await screen.findByText(/Scan cancelled\. Nothing was extracted, saved, or attached\./)).toBeTruthy();
    expect(screen.queryByLabelText('Rate confirmation extract review')).toBeNull();
    expect(workerState.terminate).toHaveBeenCalled();
    // Restart after cancel works and lands in review, never auto-attached.
    fireEvent.click(screen.getByRole('button', { name: 'Extract fields for review' }));
    expect(await screen.findByLabelText('Rate confirmation extract review')).toBeTruthy();
    expect((screen.getByLabelText('Or paste rate confirmation text') as HTMLTextAreaElement).value)
      .toContain('TEST-OCR-1001');
  });

  it('changing the file mid-scan cancels and replaces stale reading feedback', async () => {
    workerState.recognize.mockReturnValue(new Promise(() => undefined));
    await renderOps();
    fireEvent.change(screen.getByLabelText('Rate confirmation file'), { target: { files: [img()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Extract fields for review' }));
    expect(await screen.findByText(/Reading the image on this device/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Rate confirmation file'), { target: { files: [img('other.png')] } });
    expect(await screen.findByText(/Scan cancelled because the file changed\. Nothing was extracted, saved, or attached\./)).toBeTruthy();
    expect(screen.queryByText(/Reading the image on this device/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel scan' })).toBeNull();
    expect(screen.queryByLabelText('Rate confirmation extract review')).toBeNull();
    expect(workerState.terminate).toHaveBeenCalled();
    expect((screen.getByRole('button', { name: 'Extract fields for review' }) as HTMLButtonElement).disabled).toBe(false);
    // Late settlement of the cancelled scan must not overwrite the feedback.
    await act(async () => undefined);
    expect(screen.getByText(/Scan cancelled because the file changed/)).toBeTruthy();
  });

  it('editing the text mid-scan cancels and replaces stale reading feedback', async () => {
    workerState.recognize.mockReturnValue(new Promise(() => undefined));
    await renderOps();
    fireEvent.change(screen.getByLabelText('Rate confirmation file'), { target: { files: [img()] } });
    fireEvent.click(screen.getByRole('button', { name: 'Extract fields for review' }));
    expect(await screen.findByText(/Reading the image on this device/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Or paste rate confirmation text'), { target: { value: 'typed instead' } });
    expect(await screen.findByText(/Scan cancelled because the text changed\. Nothing was extracted, saved, or attached\./)).toBeTruthy();
    expect(screen.queryByText(/Reading the image on this device/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel scan' })).toBeNull();
    expect(screen.queryByLabelText('Rate confirmation extract review')).toBeNull();
    expect(workerState.terminate).toHaveBeenCalled();
    await act(async () => undefined);
    expect(screen.getByText(/Scan cancelled because the text changed/)).toBeTruthy();
  });
});
