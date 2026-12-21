import { useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Calculator } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { estimateFinancialScenario, estimateFuelCost } from '@/lib/financialEstimates';
import { formatCurrency } from '@/lib/loadUtils';
import { CALCULATOR_SIGNUP_URL, storeCalculatorPrefill } from '@/lib/calculatorPrefill';
import { realRpm } from '@/lib/lockedBatchB2';

/**
 * Gate C item 15: one load-profit calculator and one fuel calculator,
 * shared by every calculator URL. Math lives in financialEstimates.
 * The save CTA carries the numbers through signup into the first load form.
 */
export function LoadProfitCalculatorCard({
  variant: initialVariant,
  source,
  allowVariantToggle = true,
  compact = false,
}: {
  variant: 'gross' | 'rate';
  source: string;
  allowVariantToggle?: boolean;
  /** Homepage parity: two-column fields and tighter padding on phone. */
  compact?: boolean;
}) {
  const navigate = useNavigate();
  const uid = useId().replace(/:/g, '');
  const [variant, setVariant] = useState<'gross' | 'rate'>(initialVariant);
  const [miles, setMiles] = useState('');
  const [pay, setPay] = useState('');
  const [nonFuelCpm, setNonFuelCpm] = useState('');
  const [fuelCost, setFuelCost] = useState('');
  const [otherExpenses, setOtherExpenses] = useState('');
  const [deadheadMiles, setDeadheadMiles] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const calculation = useMemo(
    () =>
      estimateFinancialScenario({
        miles,
        revenue:
          variant === 'gross'
            ? { kind: 'gross', grossPay: pay }
            : { kind: 'rate', ratePerMile: pay },
        deadheadMiles,
        nonFuelCostPerMile: nonFuelCpm,
        fuel: { kind: 'total', totalCost: fuelCost },
        otherExpenses,
      }),
    [miles, deadheadMiles, pay, nonFuelCpm, fuelCost, otherExpenses, variant],
  );
  const result = submitted && calculation.ok ? calculation.estimate : null;

  function saveAndSignup() {
    if (!result) return;
    storeCalculatorPrefill({
      rate: result.grossRevenue,
      loadedMiles: Number(miles) || 0,
      deadheadMiles: Number(deadheadMiles) || 0,
      fuelCost: result.fuelCost,
      otherCost: result.otherExpenses,
      source,
    });
    navigate(CALCULATOR_SIGNUP_URL);
  }

  const fields = [
    {
      label: variant === 'gross' ? 'Load Pay ($)' : 'Rate Per Mile ($)',
      value: pay,
      set: setPay,
      placeholder: variant === 'gross' ? 'e.g. 3200' : 'e.g. 2.50',
    },
    { label: 'Loaded Miles', value: miles, set: setMiles, placeholder: 'e.g. 1200' },
    { label: 'Nonfuel Cost Per Mile ($, optional)', value: nonFuelCpm, set: setNonFuelCpm, placeholder: 'e.g. 0.85' },
    { label: 'Fuel Cost ($, optional)', value: fuelCost, set: setFuelCost, placeholder: 'e.g. 400' },
    { label: 'Other Expenses ($, optional)', value: otherExpenses, set: setOtherExpenses, placeholder: 'e.g. 100' },
    { label: 'Deadhead Miles (empty miles, optional)', value: deadheadMiles, set: setDeadheadMiles, placeholder: 'e.g. 150' },
  ];

  return (
    <Card data-testid="shared-load-profit-calculator" className="overflow-hidden rounded-3xl border-border/70 shadow-sm">
      <CardHeader className={compact ? 'space-y-2 p-4 pb-2 sm:p-6' : undefined}>
        <CardTitle className="text-xl">Load Profit Calculator</CardTitle>
        {allowVariantToggle && (
          <div className="flex gap-2" role="group" aria-label="Pay entry type">
            <Button type="button" variant={variant === 'gross' ? 'default' : 'outline'} className="min-h-11 flex-1" onClick={() => { setVariant('gross'); setSubmitted(false); }}>Total load pay</Button>
            <Button type="button" variant={variant === 'rate' ? 'default' : 'outline'} className="min-h-11 flex-1" onClick={() => { setVariant('rate'); setSubmitted(false); }}>Rate per mile</Button>
          </div>
        )}
      </CardHeader>
      <CardContent className={compact ? 'space-y-3 px-4 pb-4 sm:px-7 sm:pb-6' : 'space-y-5 px-5 pb-6 sm:px-7'}>
        <div className={compact ? 'grid grid-cols-2 gap-3' : 'grid grid-cols-1 sm:grid-cols-2 gap-4'}>
          {fields.map((field) => { const id = `${uid}-${field.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; return (
            <div key={field.label} className={compact ? 'space-y-1' : 'space-y-2'}>
              <Label htmlFor={id} className={compact ? 'text-[13px] font-semibold leading-tight' : 'text-sm font-semibold'}>{field.label}</Label>
              <Input
                id={id}
                name={id}
                autoComplete="off"
                type="number"
                inputMode="decimal"
                placeholder={field.placeholder}
                value={field.value}
                onChange={(e) => {
                  field.set(e.target.value);
                  setSubmitted(false);
                }}
              />
            </div>
          ); })}
        </div>
        <p className={compact ? 'text-[13px] leading-relaxed text-muted-foreground' : 'text-sm leading-relaxed text-muted-foreground'}>
          Nonfuel cost per mile excludes fuel and is charged on loaded plus deadhead miles. Enter fuel only in Fuel Cost.
        </p>
        {submitted && calculation.ok === false && (
          <div role="alert" className="text-sm text-destructive">{calculation.errors.join(' ')}</div>
        )}
        <Button className="w-full gap-2" size="lg" onClick={() => setSubmitted(true)}>
          <Calculator className="h-4 w-4" /> Calculate profit
        </Button>
        {result && (
          <div aria-live="polite" className="rounded-3xl border border-primary/25 bg-primary/5 p-6 space-y-5 text-center">
            <div>
              <p className="text-sm font-medium text-muted-foreground">Estimated Profit</p>
              <p className={`mt-1 text-4xl font-black tabular-nums tracking-tight ${result.operatingProfit >= 0 ? 'text-primary' : 'text-destructive'}`}>{formatCurrency(result.operatingProfit)}</p>
              <p className="mt-1 text-sm text-muted-foreground">Real rate ${realRpm(result.grossRevenue, Number(miles) || 0, Number(deadheadMiles) || 0).allMilesRpm.toFixed(2)} per mile on all miles</p>
            </div>
            <div className="grid grid-cols-2 gap-4 text-left">
              <div>
                <p className="text-sm text-muted-foreground">Rate Per Mile</p>
                <p className="text-xl font-bold tabular-nums">${result.ratePerMile.toFixed(2)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Real Rate Per Mile (all miles)</p>
                <p className="text-xl font-bold tabular-nums">${realRpm(result.grossRevenue, Number(miles) || 0, Number(deadheadMiles) || 0).allMilesRpm.toFixed(2)}</p>
                {realRpm(result.grossRevenue, Number(miles) || 0, Number(deadheadMiles) || 0).warning && (
                  <p className="text-xs text-muted-foreground">{realRpm(result.grossRevenue, Number(miles) || 0, Number(deadheadMiles) || 0).warning}</p>
                )}
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Estimated Total Cost</p>
                <p className="text-xl font-bold tabular-nums">{formatCurrency(result.totalExpenses)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Profit Per Mile (all miles)</p>
                <p className={`text-xl font-bold tabular-nums ${result.operatingProfitPerMile >= 0 ? 'text-primary' : 'text-destructive'}`}>
                  ${result.operatingProfitPerMile.toFixed(2)}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Estimate only, not a recorded financial report.
            </p>
            <Button className="w-full gap-2" size="lg" onClick={saveAndSignup}>
              Save this load free <ArrowRight className="h-4 w-4" />
            </Button>
            <p className="text-xs text-muted-foreground">
              Free account, no card. Your numbers carry into your first load form after signup.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function FuelCostCalculatorCard({ source: _source }: { source: string }) {
  const navigate = useNavigate();
  const uid = useId().replace(/:/g, '');
  const [miles, setMiles] = useState('');
  const [fuelPrice, setFuelPrice] = useState('');
  const [mpg, setMpg] = useState('');
  const result = estimateFuelCost({ miles, pricePerGallon: fuelPrice, mpg });
  const hasInput = fuelPrice !== '' && mpg !== '';

  return (
    <Card data-testid="shared-fuel-calculator" className="overflow-hidden rounded-3xl border-border/70 shadow-sm">
      <CardHeader>
        <CardTitle className="text-xl">Fuel Cost Calculator</CardTitle>
      </CardHeader>
      <CardContent className="space-y-5 px-5 pb-6 sm:px-7">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: 'Trip Miles', value: miles, set: setMiles, placeholder: 'e.g. 1200' },
            { label: 'Diesel Price Per Gallon ($)', value: fuelPrice, set: setFuelPrice, placeholder: 'e.g. 3.90' },
            { label: 'Truck MPG', value: mpg, set: setMpg, placeholder: 'e.g. 6.5' },
          ].map((field) => { const id = `${uid}-${field.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`; return (
            <div key={field.label} className="space-y-2">
              <Label htmlFor={id} className="text-sm font-semibold">{field.label}</Label>
              <Input
                id={id}
                name={id}
                autoComplete="off"
                type="number"
                inputMode="decimal"
                placeholder={field.placeholder}
                value={field.value}
                onChange={(e) => field.set(e.target.value)}
              />
            </div>
          ); })}
        </div>
        {hasInput && !result && (
          <p role="alert" className="text-sm text-destructive">
            Enter a positive diesel price and MPG.
          </p>
        )}
        {result && (
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-5 space-y-3 text-center">
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">Gallons Needed</p>
                <p className="text-xl font-bold tabular-nums">{result.gallons.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Trip Fuel Cost</p>
                <p className="text-xl font-bold tabular-nums">{formatCurrency(result.totalCost)}</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Fuel Cost Per Mile</p>
                <p className="text-xl font-bold tabular-nums">${result.costPerMile.toFixed(3)}</p>
              </div>
            </div>
            <Button
              className="w-full gap-2"
              size="lg"
              onClick={() => navigate('/auth?mode=signup&intent=driver')}
            >
              Track fuel free <ArrowRight className="h-4 w-4" />
            </Button>
            <p className="text-xs text-muted-foreground">Free account, no card.</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
