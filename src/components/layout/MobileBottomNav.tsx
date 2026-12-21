import { useState, type ComponentType } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  BriefcaseBusiness,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  MessageSquare,
  MoreHorizontal,
  ParkingCircle,
  Sparkles,
  UserRound,
} from 'lucide-react';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { useAuth } from '@/hooks/useAuth';
import { openHaulTrackerAssistant } from '@/components/assistant/HaulTrackerAssistantLauncher';

/**
 * One mobile bottom navigation for every signed-in page (mobile app
 * shell step 2, Dec 20 2026). Driver/recruiter keep their existing
 * BottomNav inside the dashboard; every other signed-in workspace
 * (Dispatch, Safety, Agency, Assistant, /start, and the generic
 * AppShell pages) renders this same bar so the app chrome never
 * disappears when moving between workspaces.
 *
 * Bar spec matches BottomNav: 72px + safe-area bottom, 48px minimum
 * targets, 11px labels, badge on the icon, More opens a bottom sheet.
 * Mobile only: desktop keeps the sidebar / workspace tab row.
 */

export type MobileNavIcon = ComponentType<{ className?: string }>;

export interface MobileNavItem {
  id: string;
  label: string;
  icon: MobileNavIcon;
  badge?: number;
  active?: boolean;
  onClick: () => void;
}

export interface MobileMoreItem {
  label: string;
  icon: MobileNavIcon;
  description?: string;
  active?: boolean;
  onClick: () => void;
}

export function MobileBottomNav({
  label,
  items,
  moreItems,
  moreActive = false,
}: {
  label: string;
  items: MobileNavItem[];
  moreItems?: MobileMoreItem[];
  moreActive?: boolean;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const hasMore = !!moreItems && moreItems.length > 0;

  return (
    <nav
      aria-label={label}
      data-testid="mobile-bottom-nav"
      className="fixed bottom-0 left-0 right-0 z-50 border-t border-border/60 bg-card/90 backdrop-blur-xl safe-area-bottom lg:hidden"
    >
      <div className="mx-auto flex h-[72px] max-w-lg items-center justify-around px-2">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            aria-label={item.badge ? `${item.label}, ${item.badge} waiting` : item.label}
            aria-current={item.active ? 'page' : undefined}
            className={`relative flex min-h-[48px] min-w-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 transition-all duration-200 active:scale-90 sm:min-w-[64px] sm:px-3 ${
              item.active ? 'nav-active-label' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <item.icon className={`h-5 w-5 transition-transform duration-200 ${item.active ? 'scale-110' : ''}`} />
            <span className="text-[11px] font-semibold">{item.label}</span>
            {item.badge ? (
              <span
                aria-hidden="true"
                className="absolute right-1 top-0.5 min-w-5 rounded-full bg-destructive px-1 py-0.5 text-center text-[10px] font-bold leading-none text-destructive-foreground"
              >
                {item.badge > 99 ? '99+' : item.badge}
              </span>
            ) : null}
            {item.active && (
              <div className="h-0.5 w-5 rounded-full bg-[hsl(var(--primary-glow))] -mt-0.5 animate-scale-in" />
            )}
          </button>
        ))}
        {hasMore && (
          <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="More"
                aria-current={moreActive ? 'page' : undefined}
                className={`flex min-h-[48px] min-w-[48px] flex-col items-center justify-center gap-1 rounded-xl px-1 py-2 transition-all duration-200 active:scale-90 sm:min-w-[64px] sm:px-3 ${
                  moreOpen || moreActive ? 'nav-active-label' : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                <MoreHorizontal className={`h-5 w-5 transition-transform duration-200 ${moreOpen || moreActive ? 'scale-110' : ''}`} />
                <span className="text-[11px] font-semibold">More</span>
                {moreActive && (
                  <div className="h-0.5 w-5 rounded-full bg-[hsl(var(--primary-glow))] -mt-0.5 animate-scale-in" />
                )}
              </button>
            </SheetTrigger>
            <SheetContent
              side="bottom"
              data-testid="mobile-more-sheet"
              className="flex max-h-[calc(100dvh-1rem)] flex-col rounded-t-2xl pb-[calc(1rem+env(safe-area-inset-bottom))]"
            >
              <SheetHeader className="mb-4 shrink-0 pr-12 text-left">
                <SheetTitle>More</SheetTitle>
              </SheetHeader>
              <div className="grid min-h-0 flex-1 grid-cols-1 gap-2 overflow-y-auto overflow-x-hidden overscroll-contain">
                {moreItems.map((mi) => (
                  <button
                    key={mi.label}
                    type="button"
                    aria-current={mi.active ? 'page' : undefined}
                    onClick={() => {
                      setMoreOpen(false);
                      mi.onClick();
                    }}
                    className="flex w-full items-start gap-3 rounded-xl border border-border/60 p-3 text-left transition-all hover:bg-muted/40 active:scale-[0.99]"
                  >
                    <mi.icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{mi.label}</p>
                      {mi.description && (
                        <p className="text-xs leading-snug text-muted-foreground">{mi.description}</p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </SheetContent>
          </Sheet>
        )}
      </div>
    </nav>
  );
}

/**
 * Signed-in AppShell routes that get the generic bottom nav when the
 * page does not supply its own workspace nav. Public proof/job pages,
 * invite accepts, the agency public request page, and the OAuth
 * consent flow are deliberately excluded: they are not app screens,
 * even when a signed-in user opens them. Dispatch and Safety supply
 * their own permission-filtered nav (or explicitly opt out while
 * access is still being checked).
 */
const SIGNED_IN_SHELL_PREFIXES = [
  '/conversations',
  '/parking',
  '/find-work',
  '/updates',
  '/professional-profile',
  '/ai-assistant',
  '/driver/',
  '/assistant',
  '/agency',
  '/start',
];

export function isSignedInShellRoute(pathname: string): boolean {
  if (pathname.includes('/invite/')) return false;
  if (pathname.startsWith('/agency/request/')) return false;
  return SIGNED_IN_SHELL_PREFIXES.some((p) =>
    p.endsWith('/') ? pathname.startsWith(p) : pathname === p || pathname.startsWith(`${p}/`),
  );
}

/** Guided Help lives in More on phone; the floating bubble is desktop-only. */
export function openGuidedHelpOrGuide(navigate: (to: string) => void) {
  if (!openHaulTrackerAssistant()) navigate('/how-to-use-haultrackerpro');
}

/**
 * Generic signed-in nav for AppShell pages without their own workspace
 * tabs (Conversations, Parking, Find Work, driver control pages,
 * Professional Profile, Updates fallback states, /start).
 */
export function SignedInMobileNav() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const go = (to: string) => () => navigate(to);

  return (
    <MobileBottomNav
      label="HaulTrackerPro"
      items={[
        {
          id: 'workspaces',
          label: 'Workspaces',
          icon: LayoutGrid,
          active: pathname === '/start',
          onClick: go('/start'),
        },
        {
          id: 'dashboard',
          label: 'Dashboard',
          icon: LayoutDashboard,
          active: pathname === '/dashboard',
          onClick: go('/dashboard'),
        },
        {
          id: 'conversations',
          label: 'Messages',
          icon: MessageSquare,
          active: pathname.startsWith('/conversations'),
          onClick: go('/conversations'),
        },
      ]}
      moreActive={['/updates', '/parking', '/find-work', '/professional-profile'].some((p) =>
        pathname.startsWith(p),
      )}
      moreItems={[
        {
          label: 'Guided Help',
          icon: Sparkles,
          description: 'Step-by-step help. Free.',
          onClick: () => openGuidedHelpOrGuide(navigate),
        },
        { label: "What's New", icon: Sparkles, onClick: go('/updates') },
        {
          label: 'Find Work',
          icon: BriefcaseBusiness,
          description: 'Free guide to finding your next job or load.',
          onClick: go('/find-work'),
        },
        {
          label: 'My parking spots',
          icon: ParkingCircle,
          description: 'Spots you saved. Only you see them.',
          onClick: go('/parking'),
        },
        { label: 'Professional Profile', icon: UserRound, onClick: go('/professional-profile') },
        {
          label: 'Switch Workspace',
          icon: ArrowLeftRight,
          description: 'Choose a different workspace on this account.',
          onClick: go('/start'),
        },
        { label: 'Sign Out', icon: LogOut, onClick: () => void signOut() },
      ]}
    />
  );
}
