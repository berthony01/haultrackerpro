import SEOHead from '@/components/SEOHead';
import { Calculator } from 'lucide-react';
import { LoadProfitCalculatorCard } from '@/components/calculators/SharedCalculators';

export default function LoadProfitCalculator() {
  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title="Load Profit Calculator for Truckers | HaulTrackerPro"
        description="Calculate your true load profit after fuel and expenses. Free trucking load profit calculator."
        path="/tools/load-profit-calculator"
      />
      <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center rounded-2xl bg-primary/10 p-4 mb-2">
            <Calculator className="h-8 w-8 text-primary" />
          </div>
          <h1 className="text-3xl font-black font-heading">Load Profit Calculator</h1>
          <p className="text-muted-foreground max-w-lg mx-auto">
            Estimate load profit after fuel and other expenses, then save the load free.
            Your numbers carry into your first load form after signup.
          </p>
        </div>
        <LoadProfitCalculatorCard variant="rate" source="tools-load-profit-calculator" />
      </div>
    </div>
  );
}
