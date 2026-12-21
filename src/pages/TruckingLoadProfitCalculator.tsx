import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Calculator, Sparkles, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import SEOHead from '@/components/SEOHead';
import RelatedGuidesSection from '@/components/RelatedGuidesSection';
import { LoadProfitCalculatorCard } from '@/components/calculators/SharedCalculators';
import { MobileCollapse } from '@/components/marketing/PublicCollapse';

export default function TruckingLoadProfitCalculator() {
  const navigate = useNavigate();
  return (
    <div className="min-h-dvh bg-background">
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

      <div className="max-w-3xl mx-auto px-4 py-5 space-y-5 lg:py-10 lg:space-y-10">
        <button onClick={() => navigate(-1)} className="flex min-h-[44px] items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors">
          <ArrowLeft className="h-4 w-4" /> Back
        </button>

        <header className="space-y-2">
          <div className="flex items-center gap-2">
            <Calculator className="h-7 w-7 text-primary" />
            <h1 className="text-2xl font-black font-heading lg:text-3xl">Is This Trucking Load Profitable?</h1>
          </div>
          <p className="text-muted-foreground leading-relaxed">
            Estimate operating profit before accepting a load.
          </p>
        </header>

        <LoadProfitCalculatorCard variant="gross" source="trucking-load-profit-calculator" allowVariantToggle />

        {/* Example: same section both screens; phone collapses the detail. */}
        <MobileCollapse label="the example calculation" testid="calculator-example-toggle" tone="light">
        <section className="space-y-3 pt-3 lg:pt-0">
          <h2 className="text-2xl font-black font-heading">Example Calculation</h2>
          <Card>
            <CardContent className="p-5 space-y-3">
              <p className="text-sm text-muted-foreground leading-relaxed">
                A driver is offered a load paying <strong className="text-foreground">$3,200</strong> for <strong className="text-foreground">1,200 loaded miles</strong>, plus <strong className="text-foreground">150 deadhead miles</strong> to reach pickup (1,350 miles all in). Their estimated nonfuel cost per mile (excluding fuel) is <strong className="text-foreground">$1.50</strong>, with <strong className="text-foreground">$400</strong> in fuel and <strong className="text-foreground">$100</strong> in tolls.
              </p>
              <div className="rounded-lg bg-muted/50 p-4 space-y-1 text-sm">
                <p className="font-semibold text-foreground">Rate Per Loaded Mile: $3,200 ÷ 1,200 = $2.67/mile</p>
                <p className="font-semibold text-foreground">Real Rate Per Mile (all miles): $3,200 ÷ 1,350 = $2.37/mile</p>
                <p className="font-semibold text-foreground">Total Cost: ($1.50 × 1,350 all miles) + $400 + $100 = $2,525</p>
                <p className="font-semibold text-foreground">Estimated Profit: $3,200 − $2,525 = <span className="text-primary">$675</span></p>
                <p className="font-semibold text-foreground">Profit Per Mile (all miles): $675 ÷ 1,350 = <span className="text-primary">$0.50/mile</span></p>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed">
                This load is still profitable, but deadhead cut the profit from $900 to $675. Judging on the $2.67 loaded rate alone hides that; real profit depends on all miles and total costs.
              </p>
            </CardContent>
          </Card>
        </section>
        </MobileCollapse>

        {/* Explanation */}
        <MobileCollapse label="why this matters" testid="calculator-why-toggle" tone="light">
        <section className="space-y-3 pt-3 lg:pt-0">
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
        </MobileCollapse>

        {/* CTA */}
        <section className="rounded-xl border border-primary/20 bg-primary/5 p-6 text-center space-y-3">
          <h2 className="text-xl font-black font-heading">Keep Every Load in One Place</h2>
          <p className="text-sm text-muted-foreground max-w-lg mx-auto leading-relaxed">
            Stop guessing your trucking profit. You log each load and expense, and HaulTrackerPro calculates real profit per mile from your records, so you know which loads are worth running.
          </p>
          <Button size="lg" className="rounded-xl gap-2" onClick={() => navigate('/auth?mode=signup&intent=driver')}>
            Start Free <Sparkles className="h-4 w-4" />
          </Button>
        </section>

        <MobileCollapse label="related guides" testid="calculator-related-toggle" tone="light"><div className="pt-3 lg:pt-0"><RelatedGuidesSection currentPath="/trucking-load-profit-calculator" /></div></MobileCollapse>
      </div>
    </div>
  );
}
