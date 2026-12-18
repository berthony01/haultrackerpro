import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Calculator, Sparkles, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import SEOHead from '@/components/SEOHead';
import RelatedGuidesSection from '@/components/RelatedGuidesSection';
import { LoadProfitCalculatorCard } from '@/components/calculators/SharedCalculators';

export default function TruckingLoadProfitCalculator() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title="Trucking Load Profit Calculator | Is This Load Worth It?"
        description="Calculate your real profit before accepting a trucking load. Enter load pay, miles, and expenses to see rate per mile, total cost, and estimated profit."
        path="/trucking-load-profit-calculator"
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: 'Is This Trucking Load Profitable?',
          description: 'Interactive calculator to help owner operators determine if a load is profitable before accepting it.',
          author: { '@type': 'Organization', name: 'HaulTrackerPro' },
        }}
      />

      <div className="max-w-3xl mx-auto px-4 py-10 space-y-10">
        <button onClick={() => navigate(-1)} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        <header className="space-y-2">
          <div className="flex items-center gap-2">
            <Calculator className="h-7 w-7 text-primary" />
            <h1 className="text-3xl font-black font-heading">Is This Trucking Load Profitable?</h1>
          </div>
          <p className="text-muted-foreground leading-relaxed">
            Estimate operating profit before accepting a load.
          </p>
        </header>

        <LoadProfitCalculatorCard variant="gross" source="trucking-load-profit-calculator" allowVariantToggle />

        {/* Example */}
        <section className="space-y-3">
          <h2 className="text-2xl font-black font-heading">Example Calculation</h2>
          <Card>
            <CardContent className="p-5 space-y-3">
              <p className="text-sm text-muted-foreground leading-relaxed">
                A driver is offered a load paying <strong className="text-foreground">$3,200</strong> for <strong className="text-foreground">1,200 miles</strong>. Their estimated nonfuel cost per mile (excluding fuel) is <strong className="text-foreground">$1.50</strong>, with <strong className="text-foreground">$400</strong> in fuel and <strong className="text-foreground">$100</strong> in tolls.
              </p>
              <div className="rounded-lg bg-muted/50 p-4 space-y-1 text-sm">
                <p className="font-semibold text-foreground">Rate Per Mile: $3,200 ÷ 1,200 = $2.67/mile</p>
                <p className="font-semibold text-foreground">Total Cost: ($1.50 × 1,200) + $400 + $100 = $2,300</p>
                <p className="font-semibold text-foreground">Estimated Profit: $3,200 − $2,300 = <span className="text-primary">$900</span></p>
                <p className="font-semibold text-foreground">Profit Per Mile: $900 ÷ 1,200 = <span className="text-primary">$0.75/mile</span></p>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                This load is profitable. Without knowing total costs, the driver might only look at the $2.67 rate per mile — but real profit depends on expenses.
              </p>
            </CardContent>
          </Card>
        </section>

        {/* Explanation */}
        <section className="space-y-3">
          <h2 className="text-2xl font-black font-heading">Why This Matters</h2>
          <p className="text-muted-foreground leading-relaxed">
            Most drivers evaluate loads based on rate per mile alone, but that number means nothing without knowing your real cost per mile. A $3.00/mile load can lose money if your operating costs are $3.10/mile. Knowing your true expenses — fuel, insurance, maintenance, truck payments, and incidentals — is the only way to determine whether a load puts money in your pocket or takes it out.
          </p>
          <p className="text-muted-foreground leading-relaxed">
            Calculating profit before accepting a load helps you set minimum rate thresholds, avoid unprofitable freight, and make smarter decisions about which loads to run.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              'Avoid accepting loads that lose money',
              'Set a minimum profitable rate per mile',
              'Factor in deadhead miles and extra costs',
              'Make data-driven dispatching decisions',
            ].map((item) => (
              <div key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                <CheckCircle2 className="h-4 w-4 text-primary mt-0.5 shrink-0" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className="rounded-xl border border-primary/20 bg-primary/5 p-6 text-center space-y-3">
          <h2 className="text-xl font-black font-heading">Track Every Load Automatically</h2>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">
            Stop guessing your trucking profit. HaulTrackerPro automatically tracks loads, expenses, and real profit per mile — so you always know which loads are worth running.
          </p>
          <Button size="lg" className="rounded-xl gap-2" onClick={() => navigate('/auth?mode=signup&intent=driver')}>
            Start Free <Sparkles className="h-4 w-4" />
          </Button>
        </section>

        <RelatedGuidesSection currentPath="/trucking-load-profit-calculator" />
      </div>
    </div>
  );
}
