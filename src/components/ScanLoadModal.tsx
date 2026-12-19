import { useState, useRef, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Camera, Loader2, Check, Image as ImageIcon, AlertCircle, ShieldCheck, Wand2 } from 'lucide-react';
import { parseLoadText, ParsedLoadData } from '@/lib/parseLoadText';
import { isValidISODate, isWithinSanityWindow } from '@/lib/sourceDate';
import { toast } from 'sonner';
import { createOcrScan, isOcrCancelled, OcrUserError, validateOcrFile } from '@/lib/ocrScan';

/** Phase 29A: normalize AI-returned stop_type to the app's vocabulary. */
function normalizeStopType(raw: unknown): string {
  const v = String(raw ?? '').trim().toLowerCase();
  if (v === 'pickup' || v === 'pick-up' || v === 'pick up' || v === 'pu') return 'Pickup';
  if (v === 'drop' || v === 'dropoff' || v === 'drop-off' || v === 'drop off' || v === 'delivery' || v === 'del') return 'Drop';
  return 'Stop';
}

/** Phase 29A: only trust AI/OCR stop_date when valid + inside sanity window. */
function safeStopDate(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  return isValidISODate(raw) && isWithinSanityWindow(raw) ? raw : undefined;
}

interface ScanLoadModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onParsed: (data: ParsedLoadData) => void;
}

export function ScanLoadModal({ open, onOpenChange, onParsed }: ScanLoadModalProps) {
  const [scanning, setScanning] = useState(false);
  const [parsed, setParsed] = useState<ParsedLoadData | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [fieldCount, setFieldCount] = useState(0);
  const scanRef = useRef(createOcrScan());
  // Run guard: a cancelled scan that settles after a restart must not
  // touch scanning/parsed state belonging to the new scan.
  const scanRunRef = useRef(0);
  const cancelScan = () => { scanRunRef.current += 1; scanRef.current.cancel(); };
  const galleryRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  const previewRef = useRef<string | null>(null);
  previewRef.current = preview;
  useEffect(() => {
    if (!open) {
      // Close mid-scan cancels OCR: worker stops, nothing is filled or saved,
      // and no stale result or toast appears after the modal is gone.
      cancelScan();
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      setScanning(false);
      setParsed(null);
      setPreview(null);
      setPendingFile(null);
      setFieldCount(0);
    }
  }, [open]);
  useEffect(() => () => {
    cancelScan();
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
  }, []);

  /** Step 1: user picks file → just preview, no OCR yet */
  const handleSelectFile = (file: File) => {
    try {
      validateOcrFile(file);
    } catch (err) {
      toast.error(err instanceof OcrUserError ? err.message : 'That image cannot be scanned.');
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    const url = URL.createObjectURL(file);
    setPreview(url);
    setPendingFile(file);
    setParsed(null);
    setFieldCount(0);
  };

  /** Step 2: user confirms → run on-device OCR + deterministic parse. No paid AI. */
  const handleExtract = async () => {
    if (!pendingFile || scanning) return;
    const runId = ++scanRunRef.current;
    setScanning(true);
    setParsed(null);

    try {
      const text = await scanRef.current.run(pendingFile);
      if (runId !== scanRunRef.current) return; // cancelled/superseded

      if (!text || text.trim().length < 10) {
        toast.error('Could not read text from this image. Try a clearer photo.');
        return;
      }

      const result = parseLoadText(text);
      // Count only real load fields the review screen can show. Warnings and
      // review flags are not extracted fields and must not inflate the count.
      const count = ([
        'pickup_location', 'dropoff_location', 'loaded_miles', 'deadhead_miles',
        'total_miles', 'rate_per_mile', 'deadhead_rate_per_mile', 'flat_rate',
        'gross_revenue', 'load_date', 'dropoff_date', 'wait_fee', 'detention_fee',
        'load_reference',
      ] as const).filter(key => result[key]).length;

      if (count === 0) {
        toast.error('Could not extract load details. Try a clearer photo or use the paste parser instead.');
        return;
      }

      setParsed(result);
      setFieldCount(count);
      toast.success(`Extracted ${count} field${count > 1 ? 's' : ''} — review below`);
    } catch (err) {
      if (runId !== scanRunRef.current || isOcrCancelled(err)) return; // closed/cancelled: save nothing, stay silent
      toast.error(err instanceof OcrUserError ? err.message : 'Failed to scan image. Please try a clearer photo.');
    } finally {
      if (runId === scanRunRef.current) setScanning(false);
    }
  };

  const handleCancelScan = () => {
    cancelScan();
    setScanning(false);
  };

  const handleConfirm = () => {
    if (!parsed) return;
    onParsed(parsed);
    onOpenChange(false);
    const extra = parsed.multiStopDetected ? ` (${parsed.detectedStopsCount} stops detected)` : '';
    toast.success(`Filled ${fieldCount} field${fieldCount > 1 ? 's' : ''}${extra} — please review`);
  };

  const resetAll = () => {
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    setPendingFile(null);
    setParsed(null);
    setFieldCount(0);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-heading flex items-center gap-2">
            <Camera className="h-5 w-5 text-primary" />
            Scan Rate Confirmation
          </DialogTitle>
          <DialogDescription className="text-xs">
            Choose a screenshot or photo of your rate con. It is read on your device, never uploaded, and fills the load form for your review.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <input
            ref={galleryRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) handleSelectFile(f);
              e.target.value = '';
            }}
          />
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={e => {
              const f = e.target.files?.[0];
              if (f) handleSelectFile(f);
              e.target.value = '';
            }}
          />

          {/* STATE 1: nothing selected — pick source */}
          {!preview && !scanning && !parsed && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  className="h-24 flex-col gap-1.5 rounded-xl border-dashed border-2 border-primary/30 hover:border-primary"
                  onClick={() => galleryRef.current?.click()}
                >
                  <ImageIcon className="h-6 w-6 text-primary" />
                  <span className="text-xs font-bold">Choose from Gallery</span>
                  <span className="text-[10px] text-muted-foreground">Existing screenshot</span>
                </Button>
                <Button
                  variant="outline"
                  className="h-24 flex-col gap-1.5 rounded-xl border-dashed border-2 border-primary/30 hover:border-primary"
                  onClick={() => cameraRef.current?.click()}
                >
                  <Camera className="h-6 w-6 text-primary" />
                  <span className="text-xs font-bold">Take Photo</span>
                  <span className="text-[10px] text-muted-foreground">Use camera now</span>
                </Button>
              </div>
              <div className="flex items-start gap-2 rounded-lg bg-muted/50 p-2.5">
                <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Your image is read on your device and is never uploaded. The first scan downloads the scanner files. Nothing is saved until you review and confirm.
                </p>
              </div>
            </div>
          )}

          {/* STATE 2: file selected, awaiting extraction */}
          {preview && !scanning && !parsed && (
            <div className="space-y-3 animate-fade-in">
              <img src={preview} alt="Selected rate con" className="w-full max-h-56 object-contain rounded-xl border bg-muted" />
              <p className="text-[11px] text-muted-foreground text-center">
                Confirm this is the correct screenshot, then extract.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={() => galleryRef.current?.click()}>
                  <ImageIcon className="h-4 w-4 mr-1.5" /> Replace
                </Button>
                <Button variant="ghost" size="sm" onClick={resetAll}>
                  Cancel
                </Button>
              </div>
              <Button onClick={handleExtract} className="w-full font-bold">
                <Wand2 className="h-4 w-4 mr-2" />
                Extract Info
              </Button>
            </div>
          )}

          {/* STATE 3: scanning */}
          {scanning && (
            <div className="flex flex-col items-center gap-3 py-6">
              {preview && (
                <img src={preview} alt="Rate con preview" className="w-28 h-28 object-cover rounded-xl border" />
              )}
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
              <p className="text-sm font-bold text-foreground">Extracting load details…</p>
              <p className="text-[11px] text-muted-foreground">Reading text on this device. Closing or cancelling stops the scan and saves nothing.</p>
              <Button variant="ghost" size="sm" onClick={handleCancelScan} className="min-h-[44px]">
                Cancel scan
              </Button>
            </div>
          )}

          {/* STATE 4: parsed results */}
          {parsed && !scanning && (
            <div className="space-y-3 animate-fade-in">
              {preview && (
                <img src={preview} alt="Rate con" className="w-full max-h-32 object-contain rounded-xl border" />
              )}

              <div className="grid grid-cols-2 gap-2 text-sm">
                {parsed.pickup_location && (
                  <div className="rounded-lg bg-muted/50 p-2 col-span-2">
                    <span className="text-label">Pickup</span>
                    <p className="font-bold text-xs">{parsed.pickup_location}</p>
                  </div>
                )}
                {parsed.dropoff_location && (
                  <div className="rounded-lg bg-muted/50 p-2 col-span-2">
                    <span className="text-label">Drop-off</span>
                    <p className="font-bold text-xs">{parsed.dropoff_location}</p>
                  </div>
                )}
                {parsed.loaded_miles && (
                  <div className="rounded-lg bg-muted/50 p-2">
                    <span className="text-label">Loaded Miles</span>
                    <p className="font-bold">{parsed.loaded_miles}</p>
                  </div>
                )}
                {parsed.deadhead_miles && (
                  <div className="rounded-lg bg-muted/50 p-2">
                    <span className="text-label">Deadhead Miles</span>
                    <p className="font-bold">{parsed.deadhead_miles}</p>
                  </div>
                )}
                {parsed.total_miles && (
                  <div className="rounded-lg bg-muted/50 p-2">
                    <span className="text-label">Total Miles</span>
                    <p className="font-bold">{parsed.total_miles}</p>
                  </div>
                )}
                {parsed.rate_per_mile && (
                  <div className="rounded-lg bg-muted/50 p-2">
                    <span className="text-label">Rate/Mile</span>
                    <p className="font-bold">${parsed.rate_per_mile}</p>
                  </div>
                )}
                {parsed.deadhead_rate_per_mile && (
                  <div className="rounded-lg bg-muted/50 p-2">
                    <span className="text-label">DH Rate/Mile</span>
                    <p className="font-bold">${parsed.deadhead_rate_per_mile}</p>
                  </div>
                )}
                {parsed.flat_rate && (
                  <div className="rounded-lg bg-muted/50 p-2">
                    <span className="text-label">Flat Rate</span>
                    <p className="font-bold">${parsed.flat_rate}</p>
                  </div>
                )}
                {parsed.gross_revenue && (
                  <div className="rounded-lg bg-muted/50 p-2">
                    <span className="text-label">Gross Revenue</span>
                    <p className="font-bold">${parsed.gross_revenue}</p>
                  </div>
                )}
                {parsed.load_date && (
                  <div className="rounded-lg bg-muted/50 p-2">
                    <span className="text-label">Date</span>
                    <p className="font-bold">{parsed.load_date}</p>
                  </div>
                )}
              </div>

              {parsed.deadhead_miles && !parsed.loaded_miles && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <p className="text-[11px] text-foreground leading-relaxed">
                    Deadhead miles detected, but loaded (line-haul) miles were not. Please enter loaded miles before saving.
                  </p>
                </div>
              )}

              {parsed.needsMileageReview && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-500 shrink-0 mt-0.5" />
                  <p className="text-[11px] text-foreground leading-relaxed">
                    Mileage is ambiguous (only "total miles" found alongside deadhead). Please confirm loaded miles before saving.
                  </p>
                </div>
              )}

              {parsed.multiStopDetected && (
                <div className="flex items-start gap-2 rounded-lg bg-primary/5 p-2.5">
                  <AlertCircle className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                  <p className="text-[11px] text-muted-foreground">
                    {parsed.detectedStopsCount} stops detected — they'll be pre-filled in the multi-stop editor.
                  </p>
                </div>
              )}

              <p className="text-[11px] text-muted-foreground">
                {fieldCount} field{fieldCount > 1 ? 's' : ''} extracted. Only empty fields in the form will be filled. Always review before saving.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={() => galleryRef.current?.click()}>
                  <ImageIcon className="h-4 w-4 mr-1.5" />
                  Replace
                </Button>
                <Button variant="ghost" size="sm" onClick={resetAll}>
                  Cancel
                </Button>
              </div>
              <Button onClick={handleConfirm} className="w-full font-bold">
                <Check className="h-4 w-4 mr-2" />
                Fill Form with {fieldCount} Field{fieldCount > 1 ? 's' : ''}
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
