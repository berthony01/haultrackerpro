/**
 * Shared on-device OCR (tesseract.js) for every screenshot scan surface:
 * rate-con load scan, receipt scan, job screenshot scan, dispatch load
 * screenshot, and dispatch rate-con extract.
 *
 * Truth locks (Dec 19, 2026 OCR task):
 * - The image is read on the device and is never uploaded by this helper.
 * - No paid AI is used here. Parsing after OCR is deterministic, except the
 *   recruiter job flow where the reviewed text (never the image) is sent to
 *   the extraction function only when the user taps Extract Fields. That
 *   extraction runs built-in deterministic rules by default; a third-party
 *   AI service is used only if optional AI is enabled for that feature.
 * - First scan downloads the OCR engine/language files (tesseract.js CDN
 *   defaults); the image itself is not sent anywhere.
 * - Cancel/close mid-scan terminates the worker and the pending run rejects
 *   with OcrCancelledError so callers save nothing and show no stale toast.
 * - Cancel-then-restart is race-safe: every run owns a token, a cancelled
 *   or superseded run can never resolve with text, clear the new run's
 *   state, or terminate the new run's worker, and cancelling settles the
 *   old run promptly even if worker termination is slow.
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

/** True when the file claims to be an image by type or extension (HEIC included, so validation can explain it). */
export function isOcrImageFile(file: { name?: string; type?: string }): boolean {
  const name = (file.name ?? '').toLowerCase();
  const type = (file.type ?? '').toLowerCase();
  return type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|tiff?|heic|heif)$/.test(name);
}

/** Plain-language file checks before any OCR work starts. */
export function validateOcrFile(file: File): void {
  const name = (file.name ?? '').toLowerCase();
  const type = (file.type ?? '').toLowerCase();
  if (type === 'image/heic' || type === 'image/heif' || name.endsWith('.heic') || name.endsWith('.heif')) {
    throw new OcrUserError('This photo format (HEIC) cannot be read here. Take a screenshot of it, or choose a JPG or PNG image.');
  }
  if (!isOcrImageFile(file)) {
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

interface RunToken {
  cancelled: boolean;
  worker: OcrWorkerLike | null;
  reject: ((err: Error) => void) | null;
  timer: ReturnType<typeof setTimeout> | undefined;
}

export function createOcrScan(options?: { timeoutMs?: number }): OcrScanHandle {
  const timeoutMs = options?.timeoutMs ?? OCR_TIMEOUT_MS;
  let current: RunToken | null = null;

  const terminateQuietly = (worker: OcrWorkerLike | null) => {
    if (worker) void worker.terminate().catch(() => undefined);
  };

  const cancelToken = (token: RunToken) => {
    if (token.cancelled) return;
    token.cancelled = true;
    if (token.timer) clearTimeout(token.timer);
    terminateQuietly(token.worker);
    token.reject?.(new OcrCancelledError());
  };

  const cancel = () => {
    const token = current;
    current = null;
    if (token) cancelToken(token);
  };

  const run = async (file: File): Promise<string> => {
    validateOcrFile(file);
    cancel(); // a new scan supersedes any scan still running
    const token: RunToken = { cancelled: false, worker: null, reject: null, timer: undefined };
    current = token;
    try {
      const raced = new Promise<never>((_resolve, reject) => {
        token.reject = reject;
        token.timer = setTimeout(() => {
          terminateQuietly(token.worker);
          reject(new OcrUserError('Scanning took too long and was stopped. Try a clearer, smaller screenshot, or paste the text instead.'));
        }, timeoutMs);
      });
      const work = (async (): Promise<string> => {
        let createWorker: (lang: string) => Promise<OcrWorkerLike>;
        let worker: OcrWorkerLike;
        try {
          ({ createWorker } = await import('tesseract.js') as unknown as {
            createWorker: (lang: string) => Promise<OcrWorkerLike>;
          });
          worker = await createWorker('eng');
        } catch {
          throw new OcrUserError('The on-device scanner could not start. Check your connection (the first scan downloads the scanner), then try again, or paste the text instead.');
        }
        token.worker = worker;
        if (token.cancelled) {
          terminateQuietly(worker);
          throw new OcrCancelledError();
        }
        const { data } = await worker.recognize(file);
        if (token.cancelled) throw new OcrCancelledError();
        return data.text ?? '';
      })();
      // A cancelled/timed-out race must not surface as an unhandled
      // rejection when the underlying work settles late.
      work.catch(() => undefined);
      const text = await Promise.race([work, raced]);
      // Cancel can land after recognize() resolves but before this caller
      // continues. A cancelled run never hands back text.
      if (token.cancelled) throw new OcrCancelledError();
      return text;
    } catch (err) {
      if (token.cancelled) throw new OcrCancelledError();
      if (err instanceof OcrCancelledError || err instanceof OcrUserError) throw err;
      throw new OcrUserError('Failed to scan image. Please try a clearer photo, or paste the text instead.');
    } finally {
      if (token.timer) clearTimeout(token.timer);
      // Only the current run may clear the shared slot. A stale run
      // finishing after a restart must not detach the new run, or a later
      // cancel would miss it.
      if (current === token) current = null;
      // Do not await termination: a slow worker shutdown must not delay
      // the cancelled/failed result or block an immediate restart.
      terminateQuietly(token.worker);
    }
  };

  return { run, cancel };
}
