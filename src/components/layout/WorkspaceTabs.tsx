import { useSearchParams } from 'react-router-dom';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { ReactNode } from 'react';

export type WorkspaceTab = { value: string; label: string; badge?: number };
export function useWorkspaceTab(tabs: WorkspaceTab[], fallback?: string) {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const active = tabs.some(t => t.value === requested) ? requested! : (fallback ?? tabs[0]?.value ?? '');
  const setActive = (value: string) => {
    const next = new URLSearchParams(params);
    next.set('tab', value);
    setParams(next);
  };
  return { active, setActive };
}
export function WorkspaceTabBar({ tabs, active, onChange, label, className }: { tabs: WorkspaceTab[]; active: string; onChange: (v: string) => void; label: string; className?: string }) {
  if (tabs.length < 2) return null;
  return (
    <Tabs value={active} onValueChange={onChange} className={`sticky-workspace-tabs ${className ?? ''}`}>
      <TabsList aria-label={label} className="flex h-auto w-full flex-nowrap justify-start gap-1 overflow-x-auto rounded-2xl border border-border/60 bg-background/95 p-1 shadow-lg backdrop-blur">
        {tabs.map(t => (
          <TabsTrigger key={t.value} value={t.value} className="min-h-12 shrink-0 rounded-xl px-4 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            {t.label}{t.badge ? <span className="ml-2 rounded-full bg-destructive px-2 py-0.5 text-xs font-bold text-destructive-foreground">{t.badge}</span> : null}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
export function TabPanel({ active, value, children }: { active: string; value: string; children: ReactNode }) {
  return active === value ? <div role="tabpanel">{children}</div> : null;
}
