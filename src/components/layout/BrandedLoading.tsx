import { Truck } from 'lucide-react';

/** Dark branded loading fallback. Replaces the light plain Loading flash. */
export function BrandedLoading({ label = 'Loading HaulTrackerPro' }: { label?: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      data-testid="branded-loading"
      className="flex min-h-screen flex-col items-center justify-center gap-4 px-4"
      style={{ background: 'hsl(220, 20%, 8%)', color: 'hsl(0, 0%, 100%)' }}
    >
      <span
        className="inline-flex items-center justify-center rounded-2xl p-3"
        style={{ background: 'hsl(25, 95%, 53%)', color: 'hsl(220, 20%, 10%)' }}
      >
        <Truck className="h-7 w-7" aria-hidden="true" />
      </span>
      <span className="text-lg font-black tracking-tight">HaulTrackerPro</span>
      <span
        aria-hidden="true"
        className="h-1.5 w-40 overflow-hidden rounded-full"
        style={{ background: 'hsl(220, 16%, 18%)' }}
      >
        <span className="block h-full w-1/2 animate-pulse rounded-full" style={{ background: 'hsl(25, 95%, 53%)' }} />
      </span>
      <span className="text-sm" style={{ color: 'hsl(220, 10%, 65%)' }}>{label}…</span>
    </div>
  );
}

export default BrandedLoading;
