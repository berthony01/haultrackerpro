import { ReactNode, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { AdminSidebar } from './AdminSidebar';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { NotificationBell } from '@/components/notifications/NotificationBell';

interface AdminShellProps {
  value: string;
  onChange: (v: string) => void;
  onSearchUsers?: (query: string) => void;
  role?: string;
  email?: string;
  children: ReactNode;
  /** Optional mobile fallback (e.g. TabsList) shown above content on small screens */
  mobileNav?: ReactNode;
  badges?: Record<string, number>;
}

export function AdminShell({ value, onChange, onSearchUsers, role, email, children, mobileNav, badges }: AdminShellProps) {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  useEffect(() => {
    document.body.classList.add('app-shell-active', 'admin-dark');
    return () => {
      document.body.classList.remove('app-shell-active', 'admin-dark');
    };
  }, []);
  return (
    <div
      className="app-shell admin-dark min-h-dvh w-full text-white"
      style={{
        background:
          'radial-gradient(1200px 600px at 0% -10%, hsl(22 100% 58% / 0.08), transparent 60%), radial-gradient(900px 500px at 100% 0%, hsl(220 46% 9% / 0.55), transparent 60%), #070B14',
      }}
    >
      <div className="flex">
        <AdminSidebar value={value} onChange={onChange} role={role} email={email} badges={badges} />

        <main className="min-w-0 flex-1">
          {/* Top bar */}
          <header className="sticky top-0 z-20 border-b border-white/5 bg-background/85 backdrop-blur-xl safe-area-top">
            <div className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate('/start')}
                className="min-h-11 min-w-11 text-white/70 hover:bg-white/5 hover:text-white"
               aria-label="Back to workspaces">
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div className="min-w-0 flex-1">
                <h1 className="truncate text-lg font-black tracking-tight text-white sm:text-xl">
                  What needs attention?
                </h1>
                <p className="hidden text-[11px] text-white/50 sm:block">
                  Real-time overview of your HaulTrackerPro platform.
                </p>
              </div>

              <form
                className="relative hidden md:block"
                onSubmit={(e) => { e.preventDefault(); onSearchUsers?.(search.trim()); }}
              >
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/40" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search users by email or name"
                  aria-label="Search users by email or name"
                  className="min-h-11 w-64 border-white/10 bg-white/[0.04] pl-8 text-sm text-white placeholder:text-white/40 focus-visible:ring-primary/40"
                />
              </form>

              <NotificationBell />

              <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-primary ring-1 ring-primary/30">
                {role || 'admin'}
              </span>
            </div>

          </header>

          <div className="p-4 sm:p-6">{children}</div>
          {mobileNav && (
            <div className="sticky bottom-0 z-40 border-t border-white/10 bg-card/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur-xl lg:hidden" data-testid="admin-mobile-nav-bottom">
              {mobileNav}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
