import { CheckCircle2, Circle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export interface ChecklistItem {
  key: string;
  label: string;
  done: boolean;
  /** Optional steps never block the checklist from completing. */
  optional?: boolean;
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * Fix Batch 2: one mounted onboarding checklist for driver and role homes.
 * It teaches the first tasks, shows real done state from records the caller
 * already loaded, and disappears once every required step is done. It never
 * invents progress: callers pass done flags from their own data.
 */
export function OnboardingChecklistCard({
  title,
  items,
  testId,
}: {
  title: string;
  items: ChecklistItem[];
  testId: string;
}) {
  const required = items.filter((i) => !i.optional);
  if (required.length > 0 && required.every((i) => i.done)) return null;
  const doneCount = required.filter((i) => i.done).length;
  return (
    <Card className="p-5 border-primary/30" data-testid={testId}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-bold text-foreground">{title}</h3>
        <p className="text-xs font-semibold text-muted-foreground">
          {doneCount} of {required.length} done
        </p>
      </div>
      <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li key={item.key} className="flex flex-wrap items-center gap-2">
            {item.done ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" aria-hidden="true" />
            ) : (
              <Circle className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
            )}
            <span className={`min-w-0 flex-1 text-sm ${item.done ? 'text-muted-foreground line-through' : 'font-medium text-foreground'}`}>
              {item.label}
              {item.optional && <span className="ml-2 text-xs font-semibold text-muted-foreground">Optional</span>}
            </span>
            {!item.done && item.actionLabel && item.onAction && (
              <Button size="sm" variant="outline" className="min-h-11" onClick={item.onAction}>
                {item.actionLabel}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
