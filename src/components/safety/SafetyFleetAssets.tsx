import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Plus, Trash2, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { supabase } from '@/integrations/supabase/client';

type Asset = {
  id: string; asset_type: 'truck' | 'trailer'; unit_number: string; status: string;
  assigned_driver_name: string | null; registration_expiry: string | null;
  inspection_expiry: string | null; insurance_expiry: string | null; notes: string | null;
};
const empty = { asset_type: 'truck', unit_number: '', status: 'active', assigned_driver_name: '', registration_expiry: '', inspection_expiry: '', insurance_expiry: '', notes: '' };

function expiryLabel(a: Asset) {
  const dates = [['Registration', a.registration_expiry], ['Inspection', a.inspection_expiry], ['Insurance', a.insurance_expiry]]
    .filter(([, d]) => d) as [string, string][];
  if (!dates.length) return 'No document expiry dates recorded';
  const soon = dates.filter(([, d]) => (new Date(d).getTime() - Date.now()) / 86400000 <= 30);
  return soon.length ? `Expiring soon or expired: ${soon.map(([n, d]) => `${n} ${d}`).join(' · ')}`
    : dates.map(([n, d]) => `${n} ${d}`).join(' · ');
}

export function SafetyFleetAssets({ recruiterId, canWrite }: { recruiterId: string; canWrite: boolean }) {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [form, setForm] = useState(empty);
  const [editing, setEditing] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(10);

  const load = useCallback(async () => {
    const { data, error } = await (supabase as any).rpc('list_fleet_assets', { _recruiter_id: recruiterId });
    if (error) setError('Fleet records could not be loaded.'); else { setAssets(data ?? []); setError(null); }
  }, [recruiterId]);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!form.unit_number.trim()) { setError('Enter a unit number.'); return; }
    setBusy(true);
    const { error } = await (supabase as any).rpc('upsert_fleet_asset', {
      _recruiter_id: recruiterId, _id: editing, _asset_type: form.asset_type,
      _unit_number: form.unit_number, _status: form.status,
      _assigned_driver_name: form.assigned_driver_name || null,
      _registration_expiry: form.registration_expiry || null,
      _inspection_expiry: form.inspection_expiry || null,
      _insurance_expiry: form.insurance_expiry || null, _notes: form.notes || null,
    });
    setBusy(false);
    if (error) { setError(error.message || 'Fleet record was not saved.'); return; }
    setError(null); setFeedback(editing ? 'Unit saved.' : 'Unit added.');
    setForm(empty); setEditing(null); setShowForm(false); void load();
  }

  async function deleteAsset(a: Asset) {
    setBusy(true); setError(null); setFeedback(null);
    const { data, error } = await (supabase as any).rpc('delete_fleet_asset', { _recruiter_id: recruiterId, _id: a.id });
    setBusy(false); setConfirmDeleteId(null);
    if (error || data !== true) {
      setError('That unit was not deleted. Refresh and try again. No success is assumed.');
      return;
    }
    setFeedback(`Unit ${a.unit_number} deleted.`);
    void load();
  }

  const expiring = assets.filter((a) => expiryLabel(a).startsWith('Expiring'));
  return (
    <section aria-label="Trucks, trailers and document expiry" className="premium-card space-y-4 p-5" data-testid="safety-fleet-assets">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold"><Truck className="h-5 w-5 text-primary" /> Trucks, trailers and documents ({assets.length})</h2>
          <p className="text-sm text-muted-foreground">Fleet units, assigned driver, status, and registration, inspection, and insurance expiry. No pay here.</p>
          {expiring.length > 0 && <p className="mt-1 flex items-center gap-1 text-sm font-semibold text-primary"><AlertTriangle className="h-4 w-4" /> {expiring.length} unit{expiring.length === 1 ? '' : 's'} with documents expiring within 30 days or expired.</p>}
        </div>
        {canWrite && <Button className="min-h-11" onClick={() => { setShowForm(!showForm); setEditing(null); setForm(empty); }}><Plus className="h-4 w-4" /> Add unit</Button>}
      </div>
      {error && <p role="alert" className="text-sm font-semibold text-destructive">{error}</p>}
      {feedback && <p role="status" className="text-sm font-semibold">{feedback}</p>}
      {showForm && canWrite && (
        <div className="grid gap-3 rounded-xl border border-border/60 p-4 sm:grid-cols-2">
          <div className="space-y-1"><Label htmlFor="fleet-type">Type</Label>
            <select id="fleet-type" className="min-h-11 w-full rounded-xl border border-border bg-background px-3" value={form.asset_type} onChange={(e) => setForm({ ...form, asset_type: e.target.value })}>
              <option value="truck">Truck</option><option value="trailer">Trailer</option></select></div>
          <div className="space-y-1"><Label htmlFor="fleet-unit">Unit number</Label>
            <Input id="fleet-unit" className="min-h-11" value={form.unit_number} onChange={(e) => setForm({ ...form, unit_number: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="fleet-status">Status</Label>
            <select id="fleet-status" className="min-h-11 w-full rounded-xl border border-border bg-background px-3" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="active">Active</option><option value="maintenance">Maintenance</option><option value="out_of_service">Out of service</option><option value="retired">Retired</option></select></div>
          <div className="space-y-1"><Label htmlFor="fleet-driver">Assigned driver</Label>
            <Input id="fleet-driver" className="min-h-11" value={form.assigned_driver_name} onChange={(e) => setForm({ ...form, assigned_driver_name: e.target.value })} /></div>
          {([['registration_expiry', 'Registration expiry'], ['inspection_expiry', 'Inspection expiry'], ['insurance_expiry', 'Insurance expiry']] as const).map(([key, label]) => (
            <div key={key} className="space-y-1"><Label htmlFor={`fleet-${key}`}>{label}</Label>
              <Input id={`fleet-${key}`} type="date" className="min-h-11" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></div>
          ))}
          <div className="space-y-1"><Label htmlFor="fleet-notes">Notes</Label>
            <Input id="fleet-notes" className="min-h-11" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="flex gap-2 sm:col-span-2">
            <Button className="min-h-11" disabled={busy} onClick={() => void save()}>{editing ? 'Save unit' : 'Add unit'}</Button>
            <Button variant="outline" className="min-h-11" onClick={() => setShowForm(false)}>Cancel</Button>
          </div>
        </div>
      )}
      {assets.length === 0 ? <p className="text-sm text-muted-foreground">No trucks or trailers recorded yet.{canWrite ? ' Add the first unit to track document expiry.' : ''}</p> :
        <div className="grid gap-3 sm:grid-cols-2">{assets.slice(0, visible).map((a) => (
          <article key={a.id} className="rounded-xl border border-border/60 p-4">
            <div className="flex items-start justify-between gap-2">
              <div><p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{a.asset_type}</p>
                <h3 className="text-lg font-bold">Unit {a.unit_number}</h3>
                <p className="text-sm capitalize">{a.status.replace(/_/g, ' ')}{a.assigned_driver_name ? ` · ${a.assigned_driver_name}` : ''}</p></div>
              {canWrite && <div className="flex gap-1">
                <Button variant="outline" size="sm" className="min-h-11" onClick={() => { setEditing(a.id); setForm({ asset_type: a.asset_type, unit_number: a.unit_number, status: a.status, assigned_driver_name: a.assigned_driver_name ?? '', registration_expiry: a.registration_expiry ?? '', inspection_expiry: a.inspection_expiry ?? '', insurance_expiry: a.insurance_expiry ?? '', notes: a.notes ?? '' }); setShowForm(true); }}>Edit</Button>
                <Button variant="ghost" size="sm" className="min-h-11" aria-label={`Delete unit ${a.unit_number}`} disabled={busy} onClick={() => setConfirmDeleteId(a.id)}><Trash2 className="h-4 w-4" /></Button>
              </div>}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{expiryLabel(a)}</p>
            {a.notes && <p className="mt-1 text-sm">{a.notes}</p>}
            {confirmDeleteId === a.id && (
              <div role="group" aria-label={`Confirm delete unit ${a.unit_number}`} className="mt-3 space-y-2 rounded-xl border border-primary/30 p-3">
                <p className="text-sm font-semibold">Delete {a.asset_type} unit {a.unit_number}? Its expiry record is removed.</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="min-h-11" disabled={busy} onClick={() => void deleteAsset(a)}>Yes, delete</Button>
                  <Button size="sm" variant="outline" className="min-h-11" disabled={busy} onClick={() => setConfirmDeleteId(null)}>Go back</Button>
                </div>
              </div>
            )}
          </article>))}
        </div>}
      {assets.length > visible && (
        <Button variant="outline" className="min-h-11 w-full" onClick={() => setVisible((v) => v + 10)}>
          Show more units ({visible} of {assets.length})
        </Button>
      )}
    </section>
  );
}
