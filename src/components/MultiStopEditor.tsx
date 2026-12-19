import { LoadStopInput } from '@/hooks/useLoadStops';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { DateInput } from '@/components/ui/date-input';
import { Plus, Trash2, MapPin } from 'lucide-react';
import { normalizeEditorStopsForUi } from '@/lib/stopNormalization';

interface MultiStopEditorProps {
  stops: LoadStopInput[];
  onChange: (stops: LoadStopInput[]) => void;
  errors?: Record<number, string>;
}

export function MultiStopEditor({ stops, onChange, errors = {} }: MultiStopEditorProps) {
  // Phase 29F: every mutation emits renumbered rows so stop_order is always
  // 1..N matching array position. UI consumers (inline note, warning gate)
  // and the save path then agree on ordering.
  const emit = (next: LoadStopInput[]) => onChange(normalizeEditorStopsForUi(next));

  const addStop = () => {
    // Phase 29E: if the current trailing row is typed 'Drop', demote it to
    // 'Stop' before appending so we never end up with an interior Drop row.
    const base = stops.length > 0 && (stops[stops.length - 1].stop_type ?? '').toLowerCase() === 'drop'
      ? stops.map((s, i) => i === stops.length - 1 ? { ...s, stop_type: 'Stop' } : s)
      : stops;
    emit([...base, { stop_order: base.length + 1, location: '', stop_type: 'Stop', detention_minutes: null, stop_date: null }]);
  };

  const removeStop = (index: number) => {
    emit(stops.filter((_, i) => i !== index));
  };

  const updateStop = (index: number, field: keyof LoadStopInput, value: any) => {
    const updated = stops.map((s, i) => i === index ? { ...s, [field]: value } : s);
    emit(updated);
  };


  return (
    <div className="space-y-3 rounded-xl border border-primary/20 p-3 bg-muted/30">
      <div className="flex items-center justify-between">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-primary" /> Stops
        </p>
        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs gap-1 text-primary" onClick={addStop}>
          <Plus className="h-3 w-3" /> Add Stop
        </Button>
      </div>

      <p className="text-[10px] text-muted-foreground leading-snug">
        Add intermediate stops between pickup and final delivery. A row typed{' '}
        <span className="font-semibold text-foreground">Drop</span> becomes the
        final delivery and syncs the top-level Drop-off fields on save.
        Pickup is already captured at the top — leave new rows as{' '}
        <span className="font-semibold text-foreground">Stop</span>.
      </p>

      {stops.length === 0 && (
        <p className="text-xs text-muted-foreground text-center py-2">No stops added yet. Tap "Add Stop" above.</p>
      )}

      {stops.map((stop, i) => {
        const isDrop = (stop.stop_type ?? '').toLowerCase() === 'drop';
        const isPickup = (stop.stop_type ?? '').toLowerCase() === 'pickup';
        const isLast = i === stops.length - 1;
        return (
          <div key={i} className="flex items-start gap-2">
            <div className="flex-1 space-y-2">
              <div className="flex gap-2">
                <div className="w-24 shrink-0">
                  <Select value={stop.stop_type} onValueChange={v => updateStop(i, 'stop_type', v)}>
                    <SelectTrigger className="min-h-[44px] text-xs rounded-lg">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {/* Phase 29D: 'Pickup' is only offered when the row is
                          already a legacy Pickup row, so new rows can't create
                          conflicting pickup endpoints. */}
                      {isPickup && <SelectItem value="Pickup">Pickup</SelectItem>}
                      <SelectItem value="Stop">Stop</SelectItem>
                      {/* Phase 29E: Only the trailing row may be 'Drop' so the
                          editor cannot create an interior Drop that would
                          mislead the save / warning / inline-note surfaces. */}
                      {(isLast || isDrop) && <SelectItem value="Drop">Drop</SelectItem>}
                    </SelectContent>
                  </Select>
                </div>

                <Input
                  id={`stop-${i}-location`}
                  aria-label={`Stop ${i + 1} location`}
                  aria-invalid={!!errors[i] && !stop.location.trim() || undefined}
                  placeholder="City, ST"
                  value={stop.location}
                  onChange={e => updateStop(i, 'location', e.target.value)}
                  className="h-9 text-sm rounded-lg flex-1"
                />
              </div>
              <div className={`rounded-lg ${isDrop ? 'ring-1 ring-primary/40 p-1.5' : ''}`}>
                <Label className="text-[10px] text-muted-foreground">
                  Stop Date {isDrop ? <span className="text-primary font-bold">(controls reporting)</span> : '(optional)'}
                </Label>
                <DateInput
                  value={stop.stop_date ?? ''}
                  onChange={val => updateStop(i, 'stop_date', val || null)}
                  placeholder="MM/DD/YYYY"
                  className="h-9 text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <Label className="text-[10px] text-muted-foreground whitespace-nowrap">Det. min</Label>
                <Input
                  id={`stop-${i}-detention`}
                  aria-label={`Stop ${i + 1} detention minutes`}
                  aria-invalid={!!errors[i] && stop.detention_minutes != null && stop.detention_minutes < 0 || undefined}
                  type="number"
                  min="0"
                  placeholder="0"
                  value={stop.detention_minutes ?? ''}
                  onChange={e => updateStop(i, 'detention_minutes', e.target.value ? parseInt(e.target.value) : null)}
                  className="h-7 text-xs rounded-lg w-20"
                />
              </div>
              {errors[i] && (
                <p className="text-xs text-destructive">{errors[i]}</p>
              )}
            </div>
            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0 text-destructive hover:text-destructive" onClick={() => removeStop(i)} aria-label="Delete">
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          </div>
        );
      })}
    </div>
  );
}
