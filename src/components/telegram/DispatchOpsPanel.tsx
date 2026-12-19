/** Locked Batch B1: dispatcher my-way operations panel.
 * Status board, exceptions queue, detention/accessorial decisions,
 * rate confirmation attach with deterministic extract review, shift
 * handoff, and settlement-ready packet. Confirm-before-post everywhere;
 * capture never auto-approves pay and extract never guesses. */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LoadTimeline } from '@/components/LoadTimeline';
import { dispatchInsights } from '@/lib/dispatchInsights';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { dispatchRpc } from '@/hooks/useDispatchWorkspace';
import type { DispatchDriver, DispatchLoad } from '@/lib/dispatchWorkspace';
import { ACCESSORIAL_KINDS, BOARD_COLUMNS, detentionAmount, rateconExtractReview } from '@/lib/dispatchOps';
import { isPdfFile, rateconAttachBlocker, validateAccessorialCapture } from '@/lib/dashboardControls';
import { createOcrScan, isOcrCancelled, isOcrImageFile, OcrUserError } from '@/lib/ocrScan';

interface BoardRow { relationship_id: string; display_name: string; board_status: string; active_loads: number }
interface ExceptionRow { load_id: string; load_reference: string | null; display_name: string; kind: string; label: string }
interface AccessorialRow { id: string; load_id: string; kind: string; minutes: number | null; amount: number; note: string | null }
interface HandoffRow { id: string; note: string; open_items: string | null; created_at: string }
interface OpsData { board: BoardRow[]; exceptions: ExceptionRow[]; pending_accessorials: AccessorialRow[]; ratecons: unknown[]; handoffs: HandoffRow[] }

const money = (n: number) => `$${Number(n).toFixed(2)}`;

export function DispatchOpsPanel({ recruiterId, drivers, loads, canDispatch, onChanged }: {
  recruiterId: string; drivers: DispatchDriver[]; loads: DispatchLoad[];
  canDispatch: boolean; onChanged: () => void;
}) {
  const [data, setData] = useState<OpsData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadId, setLoadId] = useState('');
  const [kind, setKind] = useState<string>('detention');
  const [minutes, setMinutes] = useState('');
  const [freeMinutes, setFreeMinutes] = useState('120');
  const [hourly, setHourly] = useState('25');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [handoff, setHandoff] = useState('');
  const [openItems, setOpenItems] = useState('');
  const [packetDriver, setPacketDriver] = useState('');
  const [packetFrom, setPacketFrom] = useState('');
  const [packetTo, setPacketTo] = useState('');
  const [packet, setPacket] = useState<Record<string, unknown> | null>(null);
  const [rateconText, setRateconText] = useState('');
  const [rateconFile, setRateconFile] = useState<File | null>(null);
  const [review, setReview] = useState<ReturnType<typeof rateconExtractReview> | null>(null);
  const [facilityWarnings, setFacilityWarnings] = useState<{facility:string;rating:number|null;tags:string[];dont_send_again:boolean}[]>([]);
  const scanRef = useRef(createOcrScan());
  const [scanning, setScanning] = useState(false);
  // Run guard: a cancelled scan that settles after a restart must not
  // clear busy/feedback/review belonging to the new scan.
  const scanRunRef = useRef(0);
  const cancelScan = () => { scanRunRef.current += 1; scanRef.current.cancel(); };
  useEffect(() => () => cancelScan(), []);

  const load = useCallback(async () => {
    const result = await Promise.resolve(
      dispatchRpc('dispatch_ops_board', { _recruiter_id: recruiterId })).catch(() => null);
    if (!result || result.error || !result.data) { setError('Dispatch operations could not be loaded. Retry after checking workspace access.'); return; }
    setError(null); setData(result.data as OpsData);
  }, [recruiterId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { if (!canDispatch) return; let live = true;
    void Promise.resolve(dispatchRpc('dispatcher_facility_warnings', { _recruiter_id: recruiterId }))
      .then(r => { if (live && !r.error) setFacilityWarnings(((r.data as {warnings?: typeof facilityWarnings})?.warnings) ?? []); })
      .catch(() => {});
    return () => { live = false; }; }, [canDispatch, recruiterId]);

  // No hidden default: the dispatcher picks the load on purpose, so a
  // charge or rate confirmation never lands on the first load by accident.
  const selectedLoad = useMemo(() => loads.find(l => l.id === loadId) ?? null, [loads, loadId]);
  const computedDetention = detentionAmount(Number(minutes) || 0, Number(freeMinutes) || 0, Number(hourly) || 0);

  async function act(fn: () => PromiseLike<{ error: unknown }>, done: string) {
    setBusy(true); setFeedback(null);
    try {
      const result = await fn();
      if (result.error) throw new Error('That change was not confirmed. Refresh and try again.');
      setFeedback(done); await load(); onChanged();
    } catch (e) { setFeedback(e instanceof Error ? e.message : 'That change was not confirmed.'); }
    finally { setBusy(false); }
  }

  async function extractRatecon() {
    let text = rateconText;
    if (!text.trim() && rateconFile && isPdfFile(rateconFile)) {
      // PDFs are not read on this device. Attaching one with an empty
      // extract would mark unread fields as reviewed.
      setReview(null);
      setFeedback('PDF text is not read here. Paste the rate confirmation text, extract, and review the fields before attaching the PDF.');
      return;
    }
    if (!text.trim() && !rateconFile) {
      setReview(null);
      setFeedback('Choose a rate confirmation file or paste its text first.');
      return;
    }
    if (!text.trim() && rateconFile && isOcrImageFile(rateconFile)) {
      const runId = ++scanRunRef.current;
      setBusy(true); setScanning(true);
      setFeedback('Reading the image on this device. No paid AI is used and the image is not uploaded for scanning. You can cancel the scan; nothing is saved or attached until you confirm.');
      try {
        text = await scanRef.current.run(rateconFile);
        if (runId !== scanRunRef.current) return; // cancelled/superseded
        if (!text.trim()) {
          setReview(null);
          setFeedback('No readable text in that image. Paste the rate confirmation text instead.');
          return;
        }
        setRateconText(text);
      } catch (err) {
        if (runId !== scanRunRef.current) return; // cancelled/superseded
        // Cancelled or failed scan must not fall through to an empty review
        // that looks like extracted fields were checked.
        setReview(null);
        setFeedback(isOcrCancelled(err)
          ? 'Scan cancelled. Nothing was extracted, saved, or attached.'
          : err instanceof OcrUserError ? err.message : 'The image could not be read here. Paste the rate confirmation text instead.');
        return;
      }
      finally {
        if (runId === scanRunRef.current) { setBusy(false); setScanning(false); }
      }
    } else if (!text.trim() && rateconFile && (rateconFile.type.startsWith('text/') || rateconFile.name.toLowerCase().endsWith('.txt'))) {
      try {
        text = await rateconFile.text();
      } catch {
        setReview(null);
        setFeedback('That text file could not be read here. Paste the rate confirmation text instead.');
        return;
      }
      if (!text.trim()) {
        setReview(null);
        setFeedback('No readable text in that file. Paste the rate confirmation text instead.');
        return;
      }
      setRateconText(text);
    } else if (!text.trim() && rateconFile) {
      // Unsupported file type: never fall through to an empty review that
      // looks like extracted fields were checked.
      setReview(null);
      setFeedback('That file type cannot be read here. Choose a JPG or PNG image, a PDF, or a text file, or paste the rate confirmation text instead.');
      return;
    }
    setReview(rateconExtractReview(text));
  }

  async function attachRatecon() {
    const blocker = rateconAttachBlocker({
      file: rateconFile,
      hasSelectedLoad: !!selectedLoad,
      reviewFieldCount: review ? review.fields.length : null,
    });
    if (blocker || !selectedLoad || !rateconFile || !review) {
      setFeedback(blocker ?? 'Pick a load and a rate confirmation file, extract, and review the fields before attaching.');
      return;
    }
    setBusy(true); setFeedback(null);
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user?.id) throw new Error('Sign in again before attaching a rate confirmation.');
      const safeName = rateconFile.name.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
      const path = `${auth.user.id}/${selectedLoad.id}/${Date.now()}-${safeName}`;
      const upload = await supabase.storage.from('load-ratecons').upload(path, rateconFile, { upsert: false });
      if (upload.error) throw new Error('The file upload was not confirmed. Nothing was attached.');
      const result = await dispatchRpc('attach_load_ratecon', {
        _recruiter_id: recruiterId, _load_id: selectedLoad.id, _storage_path: path,
        _file_name: rateconFile.name, _mime_type: rateconFile.type || null,
        _size_bytes: rateconFile.size, _extracted: review.extracted, _confirmed: true,
      });
      if (result.error) throw new Error('The file uploaded but the attach record was not confirmed. Refresh before retrying.');
      setFeedback('Rate confirmation attached and marked reviewed. Extracted fields were deterministic, not AI guessed.');
      setReview(null); setRateconFile(null); setRateconText('');
      await load(); onChanged();
    } catch (e) { setFeedback(e instanceof Error ? e.message : 'Rate confirmation was not attached.'); }
    finally { setBusy(false); }
  }

  async function buildPacket() {
    if (!packetDriver || !packetFrom || !packetTo) { setFeedback('Pick a driver and a date range for the settlement packet.'); return; }
    if (packetFrom > packetTo) { setPacket(null); setFeedback('Packet start date must be on or before the end date.'); return; }
    setBusy(true);
    const result = await dispatchRpc('dispatch_settlement_packet', {
      _recruiter_id: recruiterId, _relationship_id: packetDriver, _from: packetFrom, _to: packetTo,
    });
    setBusy(false);
    if (result.error || !result.data) { setFeedback('The settlement packet could not be built. Check the dates and access.'); return; }
    setPacket(result.data as Record<string, unknown>);
    setFeedback('Settlement packet built from canonical loads, approved accessorials and confirmed rate confirmations.');
  }

  const downloadPacket = () => {
    if (!packet) return;
    const blob = new Blob([JSON.stringify(packet, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'settlement-packet.json'; a.click();
    URL.revokeObjectURL(url);
  };

  return <div className="space-y-4" aria-label="Dispatch operations">
    {feedback && <p role="status" className="dispatch-feedback">{feedback}</p>}
    {error && <div role="alert" className="dispatch-error"><p>{error}</p>
      <Button className="dispatch-secondary mt-3" variant="outline" onClick={() => void load()}>Retry</Button></div>}

    <section className="dispatch-surface space-y-3" aria-label="Driver status board">
      <h2 className="text-lg font-bold">Driver status board</h2>
      <p className="dispatch-caption">From real load records. Available means no active load, not a guessed duty status.</p>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        {BOARD_COLUMNS.map(col => {
          const rows = (data?.board ?? []).filter(r => r.board_status === col.key);
          return <div key={col.key} className="dispatch-stat">
            <p className="dispatch-caption">{col.label} ({rows.length})</p>
            {rows.length === 0 ? <p className="dispatch-stat-detail">No drivers</p>
              : rows.map(r => <p key={r.relationship_id} className="dispatch-stat-detail">
                  {r.display_name}{Number(r.active_loads) > 0 ? ` · ${r.active_loads} active` : ''}</p>)}
          </div>;
        })}
      </div>
    </section>

    {canDispatch && (() => { const ins = dispatchInsights(loads); return <section className="dispatch-surface space-y-3" aria-label="Your dispatch data">
      <h2 className="text-lg font-bold">Your dispatch data</h2>
      <p className="dispatch-caption">Your workspace only. No other company data, nothing shared.</p>
      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <div className="dispatch-stat"><p className="dispatch-caption">Deadhead share</p><p className="dispatch-stat-detail">{ins.deadheadPct === null ? 'No miles yet' : `${ins.deadheadPct.toFixed(1)}% of all miles`}</p></div>
        <div className="dispatch-stat"><p className="dispatch-caption">Appointment risk</p><p className="dispatch-stat-detail">{ins.appointmentRisk} load{ins.appointmentRisk === 1 ? '' : 's'} due or overdue</p></div>
        <div className="dispatch-stat"><p className="dispatch-caption">Last 7 days</p><p className="dispatch-stat-detail">{ins.weekly.loads} loads · {ins.weekly.completed} completed · {money(ins.weekly.pay)} agreed</p></div>
      </div>
      {ins.topLanes.length > 0 && <div className="space-y-1"><p className="dispatch-caption">Lane history, repeat lanes first</p>
        {ins.topLanes.map(l => <p key={l.lane} className="text-sm">{l.lane} · {l.count}×{l.rpm !== null ? ` · $${l.rpm.toFixed(2)}/mi all miles` : ''}</p>)}</div>}
    </section>; })()}

    {canDispatch && facilityWarnings.length > 0 && <section className="dispatch-surface space-y-2" aria-label="Facility warnings">
      <h2 className="text-lg font-bold">Facility warnings</h2>
      <p className="dispatch-caption">Company-private verified driver visits. Check before booking a driver back there.</p>
      {facilityWarnings.slice(0,10).map((w,i) => <p key={i} className="text-sm"><span className="font-semibold">{w.facility}</span>
        {w.rating ? ` · ${w.rating}★` : ''}{w.tags?.length ? ` · ${w.tags.join(', ').replace(/_/g,' ')}` : ''}
        {w.dont_send_again ? ' · Driver said: don’t send me again' : ''}</p>)}
    </section>}

    <section className="dispatch-surface space-y-3" aria-label="Exceptions queue">
      <h2 className="text-lg font-bold">Exceptions queue ({data?.exceptions.length ?? 0})</h2>
      {(data?.exceptions ?? []).length === 0
        ? <p className="dispatch-caption">No open exceptions. Late, declined, missing POD{canDispatch ? ', pay mismatch' : ''} and unaccepted loads land here.</p>
        : data!.exceptions.map((e, i) => <div key={`${e.load_id}-${e.kind}-${i}`} className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm"><span className="font-semibold">{e.label}</span> · {e.load_reference || 'Load'} · {e.display_name}</p>
            {canDispatch && <Button size="sm" variant="outline" className="dispatch-secondary" disabled={busy}
              onClick={() => void act(() => dispatchRpc('dispatch_resolve_exception', {
                _recruiter_id: recruiterId, _load_id: e.load_id, _kind: e.kind, _note: null,
              }), 'Exception marked resolved. The load record itself was not changed.')}>Resolve</Button>}
          </div>)}
      {canDispatch && (data?.pending_accessorials ?? []).map(a => <div key={a.id} className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm"><span className="font-semibold capitalize">{a.kind}</span> captured · {money(Number(a.amount))}
          {a.minutes != null ? ` · ${a.minutes} min` : ''}{a.note ? ` · ${a.note}` : ''}</p>
        {canDispatch && <span className="flex gap-2">
          <Button size="sm" className="dispatch-confirm" disabled={busy}
            onClick={() => void act(() => dispatchRpc('decide_load_accessorial', {
              _recruiter_id: recruiterId, _accessorial_id: a.id, _approve: true,
            }), 'Accessorial approved for settlement.')}>Approve</Button>
          <Button size="sm" variant="outline" className="dispatch-danger" disabled={busy}
            onClick={() => void act(() => dispatchRpc('decide_load_accessorial', {
              _recruiter_id: recruiterId, _accessorial_id: a.id, _approve: false,
            }), 'Accessorial denied. The capture stays in the audit record.')}>Deny</Button>
        </span>}
      </div>)}
    </section>

    {canDispatch && <details className="dispatch-surface" data-testid="ops-collapsed-detention"><summary className="flex min-h-11 cursor-pointer items-center font-bold">Capture detention or accessorial</summary><section className="space-y-3 pt-3" aria-label="Capture detention or accessorial">
      <h2 className="text-lg font-bold">Capture detention / accessorial</h2>
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-load">Load</Label>
          <select id="ops-load" className="dispatch-field min-h-11 w-full rounded-md border px-3"
            value={selectedLoad?.id ?? ''} onChange={e => setLoadId(e.target.value)}>
            <option value="">{loads.length === 0 ? 'No loads in this view' : 'Pick a load'}</option>
            {loads.map(l => <option key={l.id} value={l.id}>{l.load_reference || l.id} · {l.display_name}</option>)}
          </select></div>
        <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-kind">Type</Label>
          <select id="ops-kind" className="dispatch-field min-h-11 w-full rounded-md border px-3 capitalize"
            value={kind} onChange={e => setKind(e.target.value)}>
            {ACCESSORIAL_KINDS.map(k => <option key={k} value={k}>{k}</option>)}
          </select></div>
        <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-minutes">Minutes waited</Label>
          <Input id="ops-minutes" className="dispatch-field" inputMode="numeric" value={minutes} onChange={e => setMinutes(e.target.value)} /></div>
        <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-amount">Amount ($) {kind === 'detention' ? `· computed ${money(computedDetention)}` : ''}</Label>
          <Input id="ops-amount" className="dispatch-field" inputMode="decimal" value={amount}
            placeholder={kind === 'detention' ? computedDetention.toFixed(2) : '0.00'} onChange={e => setAmount(e.target.value)} /></div>
        {kind === 'detention' && <>
          <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-free">Free minutes</Label>
            <Input id="ops-free" className="dispatch-field" inputMode="numeric" value={freeMinutes} onChange={e => setFreeMinutes(e.target.value)} /></div>
          <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-hourly">Hourly rate ($)</Label>
            <Input id="ops-hourly" className="dispatch-field" inputMode="decimal" value={hourly} onChange={e => setHourly(e.target.value)} /></div>
        </>}
        <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-note">Note</Label>
          <Input id="ops-note" className="dispatch-field" value={note} onChange={e => setNote(e.target.value)} placeholder="Arrived 09:00, released 13:30" /></div>
      </div>
      <Button className="dispatch-primary w-full" disabled={busy}
        onClick={() => {
          const check = validateAccessorialCapture({
            kind, minutes, amount, computedDetention, hasSelectedLoad: !!selectedLoad,
          });
          if ('error' in check) { setFeedback(check.error); return; }
          void act(() => dispatchRpc('capture_load_accessorial', {
            _recruiter_id: recruiterId, _load_id: selectedLoad!.id, _kind: kind,
            _minutes: check.minutes,
            _amount: check.amount, _note: note.trim() || null,
          }), 'Captured for review. Pay is not approved until a dispatcher approves it.');
        }}>
        Capture for review</Button>
    </section></details>}

    {canDispatch && <details className="dispatch-surface" data-testid="ops-collapsed-ratecon"><summary className="flex min-h-11 cursor-pointer items-center font-bold">Documents: attach rate confirmation</summary><section className="space-y-3 pt-3" aria-label="Attach rate confirmation">
      <p className="dispatch-caption">Private storage. Deterministic extract only, no paid AI. Review every field, then confirm the attach.</p>
      <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-ratecon-load">Load for this rate confirmation</Label>
        <select id="ops-ratecon-load" className="dispatch-field min-h-11 w-full rounded-md border px-3"
          value={selectedLoad?.id ?? ''} onChange={e => setLoadId(e.target.value)}>
          <option value="">{loads.length === 0 ? 'No loads in this view' : 'Pick a load'}</option>
          {loads.map(l => <option key={l.id} value={l.id}>{l.load_reference || l.id} · {l.display_name}</option>)}
        </select>
        {selectedLoad && <LoadTimeline loadId={selectedLoad.id} reference={selectedLoad.load_reference} />}
        {selectedLoad && <p className="dispatch-caption">Attaching to {selectedLoad.load_reference || selectedLoad.id} for {selectedLoad.display_name}.</p>}
      </div>
      <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-ratecon-file">Rate confirmation file</Label>
        <Input id="ops-ratecon-file" className="dispatch-field" type="file" accept="image/*,.pdf,.txt"
          onChange={e => { if (scanning) { cancelScan(); setScanning(false); setBusy(false);
              setFeedback('Scan cancelled because the file changed. Nothing was extracted, saved, or attached.'); }
            setRateconFile(e.target.files?.[0] ?? null); setReview(null); }} /></div>
      <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-ratecon-text">Or paste rate confirmation text</Label>
        <textarea id="ops-ratecon-text" className="dispatch-field min-h-24 w-full rounded-md border px-3 py-2"
          value={rateconText} onChange={e => { if (scanning) { cancelScan(); setScanning(false); setBusy(false);
              setFeedback('Scan cancelled because the text changed. Nothing was extracted, saved, or attached.'); }
            setRateconText(e.target.value); setReview(null); }} /></div>
      <Button variant="outline" className="dispatch-secondary w-full min-h-11" disabled={busy} onClick={() => void extractRatecon()}>
        {scanning ? 'Reading image on this device…' : 'Extract fields for review'}</Button>
      {scanning && <Button variant="ghost" className="dispatch-secondary w-full min-h-11"
        onClick={() => { cancelScan(); setScanning(false); setBusy(false); setReview(null);
          setFeedback('Scan cancelled. Nothing was extracted, saved, or attached.'); }}>
        Cancel scan</Button>}
      {review && <div className="space-y-2" aria-label="Rate confirmation extract review">
        {review.fields.length === 0 ? <p className="text-sm">No fields read. Nothing was guessed.</p>
          : review.fields.map(f => <p key={f.label} className="text-sm"><span className="dispatch-caption">{f.label}: </span>{f.value}</p>)}
        {review.warnings.map(w => <p key={w} className="text-sm text-[hsl(var(--warning))]">{w}</p>)}
        <Button className="dispatch-primary w-full" disabled={busy || !!rateconAttachBlocker({ file: rateconFile, hasSelectedLoad: !!selectedLoad, reviewFieldCount: review.fields.length })}
          onClick={() => void attachRatecon()}>Confirm reviewed fields and attach file</Button>
        {rateconAttachBlocker({ file: rateconFile, hasSelectedLoad: !!selectedLoad, reviewFieldCount: review.fields.length }) && (
          <p className="dispatch-caption">{rateconAttachBlocker({ file: rateconFile, hasSelectedLoad: !!selectedLoad, reviewFieldCount: review.fields.length })}</p>
        )}
      </div>}
    </section></details>}

    {canDispatch && <details className="dispatch-surface" data-testid="ops-collapsed-handoff"><summary className="flex min-h-11 cursor-pointer items-center font-bold">Shift handoff</summary><section className="space-y-3 pt-3" aria-label="Shift handoff">
      {(data?.handoffs ?? []).map(h => <div key={h.id} className="text-sm">
        <p className="dispatch-caption">{new Date(h.created_at).toLocaleString()}</p>
        <p className="whitespace-pre-wrap">{h.note}</p>
        {h.open_items && <p className="whitespace-pre-wrap text-muted-foreground">Open: {h.open_items}</p>}
      </div>)}
      <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-handoff">Handoff note for the next dispatcher</Label>
        <textarea id="ops-handoff" className="dispatch-field min-h-20 w-full rounded-md border px-3 py-2"
          value={handoff} onChange={e => setHandoff(e.target.value)} /></div>
      <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-open">Open items</Label>
        <Input id="ops-open" className="dispatch-field" value={openItems} onChange={e => setOpenItems(e.target.value)} /></div>
      <Button className="dispatch-primary w-full" disabled={busy || !handoff.trim()}
        onClick={() => void act(async () => {
          const r = await dispatchRpc('dispatch_add_handoff', {
            _recruiter_id: recruiterId, _note: handoff, _open_items: openItems || null });
          if (!r.error) { setHandoff(''); setOpenItems(''); }
          return r;
        }, 'Shift handoff saved for the next dispatcher.')}>Save handoff</Button>
    </section></details>}

    {canDispatch && <details className="dispatch-surface" data-testid="ops-collapsed-packet"><summary className="flex min-h-11 cursor-pointer items-center font-bold">Settlement-ready packet</summary><section className="space-y-3 pt-3" aria-label="Settlement packet">
      <div className="grid min-w-0 gap-3 sm:grid-cols-3">
        <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-packet-driver">Driver</Label>
          <select id="ops-packet-driver" className="dispatch-field min-h-11 w-full rounded-md border px-3"
            value={packetDriver} onChange={e => { setPacketDriver(e.target.value); setPacket(null); }}>
            <option value="">Select driver</option>
            {drivers.map(d => <option key={d.relationship_id} value={d.relationship_id}>{d.display_name}</option>)}
          </select></div>
        <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-packet-from">From</Label>
          <Input id="ops-packet-from" className="dispatch-field" type="date" value={packetFrom} onChange={e => { setPacketFrom(e.target.value); setPacket(null); }} /></div>
        <div className="space-y-2"><Label className="dispatch-label" htmlFor="ops-packet-to">To</Label>
          <Input id="ops-packet-to" className="dispatch-field" type="date" value={packetTo} onChange={e => { setPacketTo(e.target.value); setPacket(null); }} /></div>
      </div>
      <Button className="dispatch-primary w-full" disabled={busy} onClick={() => void buildPacket()}>Build packet</Button>
      {packet && <div className="space-y-2 text-sm" aria-label="Settlement packet summary">
        <p>{String(packet.driver)} · {(packet.loads as unknown[]).length} delivered loads</p>
        <p>Agreed {money(Number((packet.totals as Record<string, unknown>).agreedPay ?? 0))}
          {' + approved accessorials '}{money(Number((packet.totals as Record<string, unknown>).approvedAccessorials ?? 0))}
          {' · received '}{money(Number((packet.totals as Record<string, unknown>).actualPayReceived ?? 0))}</p>
        <p>Missing POD: {((packet.exceptions as Record<string, unknown>).missingPod as unknown[]).length}
          {' · Missing confirmed ratecon: '}{((packet.exceptions as Record<string, unknown>).missingConfirmedRatecon as unknown[]).length}</p>
        <Button variant="outline" className="dispatch-secondary w-full" onClick={downloadPacket}>Download packet (JSON)</Button>
      </div>}
    </section></details>}
  </div>;
}
