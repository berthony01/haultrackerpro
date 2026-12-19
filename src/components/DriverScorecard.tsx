import { ScorecardResult } from '@/hooks/useDriverScorecard';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ArrowLeft, TrendingUp, Route, DollarSign, Target, Lock, Lightbulb } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface DriverScorecardProps {
  scorecard: ScorecardResult;
  onBack: () => void;
  isPro?: boolean;
}

const metricIcons = [TrendingUp, Route, DollarSign, Target];

export function DriverScorecard({ scorecard, onBack, isPro = false }: DriverScorecardProps) {
  const navigate = useNavigate();

  if (!isPro) {
    return (
      <div className="space-y-5 animate-fade-in">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="rounded-xl h-10 w-10 shrink-0" onClick={onBack} aria-label="Go back">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-black font-heading">Money Health</h1>
            <p className="text-sm text-muted-foreground">RPM, deadhead, expenses, and profit trend from your own records</p>
          </div>
        </div>

        <Card className="shadow-card">
          <CardContent className="py-12 text-center">
            <Lock className="h-12 w-12 text-muted-foreground/20 mx-auto mb-4" />
            <p className="text-lg font-bold">Unlock Money Health</p>
            <p className="text-sm text-muted-foreground mt-1 max-w-xs mx-auto">
              See what is helping or hurting profit across RPM, deadhead, expenses, and profit trend. No ranking, no points.
            </p>
            <div className="flex flex-wrap justify-center gap-2 mt-4">
              {['RPM', 'Deadhead', 'Expenses', 'Profit'].map(m => (
                <Badge key={m} variant="outline" className="text-[10px] text-muted-foreground">
                  {m}
                </Badge>
              ))}
            </div>
            <Button size="sm" className="mt-5 rounded-xl" onClick={() => navigate('/pricing')}>
              Upgrade to Pro
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-in">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="rounded-xl h-10 w-10 shrink-0" onClick={onBack} aria-label="Go back">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div>
          <h1 className="text-2xl font-black font-heading">Money Health</h1>
          <p className="text-sm text-muted-foreground">RPM, deadhead, expenses, and profit trend from your own records</p>
        </div>
      </div>

      {/* Overall Score */}
      <Card className="shadow-card overflow-hidden">
        <CardContent className="p-6 text-center">
          <div className="inline-flex items-center justify-center rounded-2xl bg-primary/10 px-5 py-3 mb-4">
            <span className="text-5xl font-black font-mono">{scorecard.totalScore}</span>
            <span className="text-lg text-muted-foreground font-bold ml-1">/100</span>
          </div>
          <p className="text-xs text-muted-foreground mt-2">Money health index from your last 30 days. It is not a safety, hiring, or community ranking.</p>
        </CardContent>
      </Card>

      {/* Metric Cards */}
      <div className="space-y-3">
        {scorecard.metrics.map((metric, i) => {
          const Icon = metricIcons[i];
          const pct = (metric.score / metric.maxScore) * 100;
          const barColor = pct >= 75 ? 'bg-success' : pct >= 40 ? 'bg-warning' : 'bg-destructive';

          return (
            <Card key={metric.label} className="shadow-card">
              <CardContent className="p-4">
                <div className="flex items-center gap-3 mb-2">
                  <div className="rounded-lg bg-muted p-2">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="flex-1">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-bold">{metric.label}</p>
                      <p className="text-xs font-mono font-bold">
                        {metric.score}<span className="text-muted-foreground">/{metric.maxScore}</span>
                      </p>
                    </div>
                  </div>
                </div>
                <div className="h-2 rounded-full bg-muted overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1.5">{metric.detail}</p>
                {metric.recommendation && (
                  <div className="flex items-start gap-1.5 mt-2 p-2 rounded-lg bg-primary/5 border border-primary/10">
                    <Lightbulb className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                    <p className="text-[11px] text-foreground/80 leading-relaxed">{metric.recommendation}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

    </div>
  );
}
