import SEOHead from '@/components/SEOHead';
import { Fuel } from 'lucide-react';
import { FuelCostCalculatorCard } from '@/components/calculators/SharedCalculators';

export default function FuelCostPerMileCalculator() {
  return (
    <div className="min-h-screen bg-background">
      <SEOHead
        title="Fuel Cost Per Mile Calculator for Truckers | HaulTrackerPro"
        description="Calculate your fuel cost per mile and per load. Free trucking fuel cost calculator for owner operators."
        path="/tools/fuel-cost-per-mile"
      />
      <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center rounded-2xl bg-warning/10 p-4 mb-2">
            <Fuel className="h-8 w-8 text-warning" />
          </div>
          <h1 className="text-3xl font-black font-heading">Fuel Cost Per Mile Calculator</h1>
          <p className="text-muted-foreground max-w-lg mx-auto">
            Calculate fuel cost per mile and per trip from diesel price and your truck MPG.
          </p>
        </div>
        <FuelCostCalculatorCard source="tools-fuel-cost-per-mile" />
      </div>
    </div>
  );
}
