import { useId, useState, type ReactNode } from 'react';

/**
 * Public-pages parity (Dec 21, 2026): one story, same order on phone and
 * desktop. On phone the detail collapses behind a 48px tap; on desktop it
 * shows in full. Nothing is deleted by screen width.
 */
export function MobileCollapse({
  label,
  testid,
  children,
  className = '',
  tone = 'dark',
}: {
  label: string;
  testid: string;
  children: ReactNode;
  className?: string;
  tone?: 'dark' | 'light';
}) {
  const [open, setOpen] = useState(false);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const dark = tone === 'dark';
  return (
    <div className={className}>
      <button
        type="button"
        data-testid={testid}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-2xl border px-3 text-left text-[13px] font-black leading-tight sm:px-4 sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary lg:hidden"
        style={
          dark
            ? { borderColor: 'hsl(220, 16%, 20%)', background: 'hsl(220, 20%, 10%)', color: 'hsl(0, 0%, 100%)' }
            : { borderColor: 'hsl(220, 16%, 28%)', background: 'transparent' }
        }
      >
        <span>{open ? `Hide ${label}` : `Show ${label}`}</span>
        <span aria-hidden="true" style={dark ? { color: 'hsl(25, 95%, 60%)' } : undefined}>
          {open ? '−' : '+'}
        </span>
      </button>
      <div id={id} className={`${open ? 'block' : 'hidden'} lg:block`}>
        {children}
      </div>
    </div>
  );
}

export default MobileCollapse;
