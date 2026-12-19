import { useContext, useEffect, type ReactNode } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { Truck } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth } from '@/hooks/useAuth';
import { NotificationBell } from '@/components/notifications/NotificationBell';
import { appShellHomeForPath } from '@/lib/dashboardControls';

/**
 * Shared dark-navy app shell wrapper for standalone authenticated pages
 * that do not render inside the main dashboard `Index.tsx` shell.
 * Activates the same `.app-shell` / `body.app-shell-active` tokens so
 * Radix portals inherit the dark theme, and carries the notification
 * bell so Assistant, Agency, Dispatch, Conversations, Find Work, and
 * driver control pages show it without returning to the dashboard.
 */
export function AppShell({
  children,
  className,
  showHeader = true,
}: {
  children: ReactNode;
  className?: string;
  showHeader?: boolean;
}) {
  const { user } = useAuth();
  const location = useLocation();
  const home = appShellHomeForPath(location.pathname);
  const queryClient = useContext(QueryClientContext);
  useEffect(() => {
    document.body.classList.add('app-shell-active');
    return () => document.body.classList.remove('app-shell-active');
  }, []);

  return (
    <div className={cn('app-shell min-h-dvh bg-background text-foreground', className)}>
      {showHeader && user && queryClient && (
        <div
          data-testid="app-shell-header"
          className="sticky top-0 z-40 border-b border-border/60 bg-background/90 backdrop-blur"
        >
          <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
            <Link
              to={home.to}
              className="flex min-h-[44px] items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label={`HaulTrackerPro ${home.label}`}
            >
              <Truck className="h-5 w-5 nav-active-label" aria-hidden="true" />
              <span className="text-base font-black tracking-tight">HaulTrackerPro</span>
            </Link>
            <NotificationBell />
          </div>
        </div>
      )}
      {children}
    </div>
  );
}

export default AppShell;
