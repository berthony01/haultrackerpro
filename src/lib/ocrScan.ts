/**
 * Shared on-device OCR (tesseract.js) for every screenshot scan surface:
 * rate-con load scan, receipt scan, job screenshot scan, dispatch load
 * screenshot, and dispatch rate-con extract.
 *
 * Truth locks (Dec 19, 2026 OCR task):
 * - The image is read on the device and is never uploaded by this helper.
 * - No paid AI is used here. Parsing after OCR is deterministic, except the
 *   recruiter job flow where the reviewed text (never the image) is sent to
 *   the extraction function only when the user taps Extract Fields.
 * - First scan downloads the OCR engine/language files (tesseract.js CDN
 *   defaults); the image itself is not sent anywhere.
 * - Cancel/close mid-scan terminates the worker and the pending run rejects
 *   with OcrCancelledError so callers save nothing and show no stale toast.
 * - The worker is always terminated, including on error and timeout.
 */

export const OCR_MAX_FILE_BYTES = 15 * 1024 * 1024;
export const OCR_TIMEOUT_MS = 90_000;

export class OcrCancelledError extends Error {
  constructor() {
    super('OCR scan cancelled');
    this.name = 'OcrCancelledError';
  }
}

export class OcrUserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'OcrUserError';
  }
}

export function isOcrCancelled(err: unknown): boolean {
  return err instanceof OcrCancelledError;
}

/** Plain-language file checks before any OCR work starts. */
export function validateOcrFile(file: File): void {
  const name = (file.name ?? '').toLowerCase();
  const type = (file.type ?? '').toLowerCase();
  if (type === 'image/heic' || type === 'image/heif' || name.endsWith('.heic') || name.endsWith('.heif')) {
    throw new OcrUserError('This photo format (HEIC) cannot be read here. Take a screenshot of it, or choose a JPG or PNG image.');
  }
  const looksImage = type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|tiff?)$/.test(name);
  if (!looksImage) {
    throw new OcrUserError('That file is not an image. Choose a screenshot or photo (JPG or PNG).');
  }
  if (file.size === 0) {
    throw new OcrUserError('That image file is empty. Choose a different screenshot or photo.');
  }
  if (file.size > OCR_MAX_FILE_BYTES) {
    throw new OcrUserError('That image is too large to scan (over 15 MB). Take a screenshot of it and scan the screenshot instead.');
  }
}

interface OcrWorkerLike {
  recognize: (image: File) => Promise<{ data: { text?: string } }>;
  terminate: () => Promise<unknown>;
}

export interface OcrScanHandle {
  /** Run OCR. Rejects with OcrCancelledError after cancel(), OcrUserError for plain-language failures. */
  run: (file: File) => Promise<string>;
  /** Stop a running scan. Safe to call when idle or already finished. */
  cancel: () => void;
}

export function createOcrScan(options?: { timeoutMs?: number }): OcrScanHandle {
  const timeoutMs = options?.timeoutMs ?? OCR_TIMEOUT_MS;
  let generation = 0;
  let activeWorker: OcrWorkerLike | null = null;
  let rejectActive: ((err: Error) => void) | null = null;

  const cancel = () => {
    generation += 1;
    const worker = activeWorker;
    activeWorker = null;
    const reject = rejectActive;
    rejectActive = null;
    if (worker) void worker.terminate().catch(() => undefined);
    if (reject) reject(new OcrCancelledError());
  };

  const run = async (file: File): Promise<string> => {
    validateOcrFile(file);
    cancel(); // a new scan supersedes any scan still running
    const gen = generation;
    let worker: OcrWorkerLike | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const raced = new Promise<never>((_resolve, reject) => {
        rejectActive = reject;
        timer = setTimeout(() => {
          if (worker) void worker.terminate().catch(() => undefined);
          reject(new OcrUserError('Scanning took too long and was stopped. Try a clearer, smaller screenshot, or paste the text instead.'));
        }, timeoutMs);
      });
      const work = (async (): Promise<string> => {
        let createWorker: (lang: string) => Promise<OcrWorkerLike>;
        try {
          ({ createWorker } = await import('tesseract.js') as unknown as {
            createWorker: (lang: string) => Promise<OcrWorkerLike>;
          });
          worker = await createWorker('eng');
        } catch {
          throw new OcrUserError('The on-device scanner could not start. Check your connection (the first scan downloads the scanner), then try again, or paste the text instead.');
        }
        if (gen !== generation) {
          await worker.terminate().catch(() => undefined);
          throw new OcrCancelledError();
        }
        activeWorker = worker;
        const { data } = await worker.recognize(file);
        if (gen !== generation) throw new OcrCancelledError();
        return data.text ?? '';
      })();
      return await Promise.race([work, raced]);
    } catch (err) {
      if (err instanceof OcrCancelledError || err instanceof OcrUserError) throw err;
      throw new OcrUserError('Failed to scan image. Please try a clearer photo, or paste the text instead.');
    } finally {
      if (timer) clearTimeout(timer);
      if (gen === generation) rejectActive = null;
      if (activeWorker === worker) activeWorker = null;
      if (worker) await worker.terminate().catch(() => undefined);
    }
  };

  return { run, cancel };
}
