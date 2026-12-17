import { useState } from 'react';
import { FuelLogInsert, FuelLog } from '@/hooks/useFuelLogs';
import { Load } from '@/hooks/useLoads';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Fuel, DollarSign, Gauge, Calendar, MapPin, FileText, ArrowLeft, Loader2 } from 'lucide-react';
import { format, parseISO, isValid } from 'date-fns';

interface FuelLogFormProps {
  onSubmit: (data: FuelLogInsert) => void;
  onCancel: () => void;
  loading?: boolean;
  loads?: Load[];
  initialData?: FuelLog | null;
}

export function FuelLogForm({ onSubmit, onCancel, loading, loads = [], initialData }: FuelLogFormProps) {
  const [date, setDate] = useState(initialData?.date ?? format(new Date(), 'yyyy-MM-dd'));
  const [station, setStation] = useState(initialData?.station ?? '');
  const [gallons, setGallons] = useState(initialData?.gallons?.toString() ?? '');
  const [pricePerGallon, setPricePerGallon] = useState(initialData?.price_per_gallon?.toString() ?? '');
  const [odometer, setOdometer] = useState(initialData?.odometer?.toString() ?? '');
  const [linkedLoadId, setLinkedLoadId] = useState(initialData?.linked_load_id ?? '');
  const [notes, setNotes] = useState(initialData?.notes ?? '');
  const [jurisdictionState, setJurisdictionState] = useState((initialData as any)?.jurisdiction_state ?? '');
  const [jurisdictionCountry, setJurisdictionCountry] = useState((initialData as any)?.jurisdiction_country ?? 'US');

  // Auto-calculate total cost
  const totalCost = (parseFloat(gallons) || 0) * (parseFloat(pricePerGallon) || 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gallons || !pricePerGallon) return;
    
    onSubmit({
      date,
      station: station.trim() || null,
      gallons: parseFloat(gallons),
      price_per_gallon: parseFloat(pricePerGallon),
      total_cost: totalCost,
      odometer: odometer ? parseFloat(odometer) : null,
      linked_load_id: linkedLoadId || null,
      notes: notes.trim() || null,
      jurisdiction_state: jurisdictionState.trim().toUpperCase() || null,
      jurisdiction_country: jurisdictionState.trim() ? jurisdictionCountry : null,
    } as any);
  };

  // Recent loads for linking
  const recentLoads = loads.slice(0, 10);

  return (
    <form onSubmit={handleSubmit} className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3 mb-2">
        <Button type="button" variant="ghost" size="icon" className="rounded-xl h-10 w-10 shrink-0" onClick={onCancel} aria-label="Go back">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h2 className="text-2xl font-black tracking-tight">{initialData ? 'Edit Fuel Log' : 'Log Fuel Purchase'}</h2>
          <p className="text-sm text-muted-foreground">Tracks gallons, MPG, and fuel-stop analytics. When a fuel log exists, the matching Fuel expense category is excluded automatically so totals aren't double-counted.</p>
        </div>
      </div>

      <Card className="premium-card">
        <CardContent className="p-4 space-y-4">
          {/* Date */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground" /> Date
            </Label>
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-11 rounded-xl"
              required
            />
          </div>

          {/* Station */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-muted-foreground" /> Fuel Station
            </Label>
            <Input
              placeholder="e.g., Pilot Travel Center"
              value={station}
              onChange={(e) => setStation(e.target.value)}
              className="h-11 rounded-xl"
            />
          </div>

          {/* Gallons + Price */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <Fuel className="h-3.5 w-3.5 text-muted-foreground" /> Gallons
              </Label>
              <Input
                data-testid="fuel-gallons"
                type="number"
                step="0.001"
                min="0"
                placeholder="0.000"
                value={gallons}
                onChange={(e) => setGallons(e.target.value)}
                className="h-11 rounded-xl"
                required
              />

            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold flex items-center gap-1.5">
                <DollarSign className="h-3.5 w-3.5 text-muted-foreground" /> Price/Gallon
              </Label>
              <div className="relative">
                <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  data-testid="fuel-price-per-gallon"
                  type="number"
                  step="0.001"
                  min="0"
                  placeholder="0.000"
                  value={pricePerGallon}
                  onChange={(e) => setPricePerGallon(e.target.value)}
                  className="h-11 pl-9 rounded-xl"
                  required
                />

              </div>
            </div>
          </div>

          {/* Total Cost (calculated) */}
          <div className="p-3 rounded-xl bg-primary/10 ring-1 ring-primary/25">
            <div className="flex items-center justify-between">
              <span className="text-label">Total Cost</span>
              <span className="text-2xl font-mono font-black text-primary tracking-tight">
                ${totalCost.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">State / Province (IFTA)</Label>
              <Input data-testid="fuel-jurisdiction-state" placeholder="e.g., TX" maxLength={3} value={jurisdictionState} onChange={(e) => setJurisdictionState(e.target.value.toUpperCase())} className="h-11 rounded-xl uppercase" />
              <p className="text-[10px] text-muted-foreground">Where you bought this fuel. Used for your IFTA quarterly fuel summary estimate.</p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Country</Label>
              <Select value={jurisdictionCountry} onValueChange={setJurisdictionCountry}>
                <SelectTrigger className="h-11 rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="US">United States</SelectItem>
                  <SelectItem value="CA">Canada</SelectItem>
                  <SelectItem value="MX">Mexico</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Odometer */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <Gauge className="h-3.5 w-3.5 text-muted-foreground" /> Odometer (optional)
            </Label>
            <Input
              type="number"
              step="1"
              min="0"
              placeholder="Current mileage"
              value={odometer}
              onChange={(e) => setOdometer(e.target.value)}
              className="h-11 rounded-xl"
            />
          </div>

          {/* Link to Load */}
          {recentLoads.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Link to Load (optional)</Label>
              <Select value={linkedLoadId || 'none'} onValueChange={(v) => setLinkedLoadId(v === 'none' ? '' : v)}>
                <SelectTrigger className="h-11 rounded-xl">
                  <SelectValue placeholder="Select a load" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No link</SelectItem>
                  {recentLoads.map((load) => {
                    const raw = load.dropoff_date ?? load.load_date;
                    const parsed = raw ? parseISO(raw) : null;
                    const dateLabel = parsed && isValid(parsed) ? format(parsed, 'MMM d') : 'Unknown date';
                    return (
                      <SelectItem key={load.id} value={load.id}>
                        {dateLabel} — {load.pickup_location.split(',')[0]} → {load.dropoff_location.split(',')[0]}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-muted-foreground" /> Notes (optional)
            </Label>
            <Textarea
              data-testid="fuel-notes"
              placeholder="Any additional notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="min-h-[80px] rounded-xl resize-none"
            />

          </div>
        </CardContent>
      </Card>

      {/* Submit */}
      <div className="flex gap-3">
        <Button type="button" variant="outline" className="flex-1 h-12 rounded-xl font-bold" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" data-testid="fuel-form-submit" className="flex-1 h-12 rounded-xl font-bold gap-2" disabled={loading || !gallons || !pricePerGallon}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Fuel className="h-4 w-4" />}
          {initialData ? 'Update' : 'Save Fuel Log'}
        </Button>

      </div>
    </form>
  );
}
