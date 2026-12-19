import { useActingContext } from '@/hooks/useActingContext';
import { Button } from '@/components/ui/button';
import { UserCog, X, Settings2 } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { hasPerm } from '@/lib/assistantPermissions';
import { AssistantDriverSwitcher } from './AssistantDriverSwitcher';

/**
 * Persistent banner shown whenever the signed-in user is acting on behalf of
 * a driver. Renders nothing in self-mode.
 *
 * When the assistant manages more than one driver, the inline switcher lets
 * them change drivers without leaving the current workflow.
 */
export function ActingAsBanner() {
  const { actingDriver, exitActingAs, permissions, managedDrivers } = useActingContext();
  const navigate = useNavigate();
  if (!actingDriver) return null;
  const canLimitedSettings = hasPerm(permissions, 'manage_settings_limited');
  const multi = managedDrivers.length > 1;
  return (
    <div className="sticky top-0 z-50 w-full bg-amber-500/95 text-amber-950 border-b border-amber-700/40">
      <div className="container mx-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2 text-sm">
        <div className="flex min-w-0 basis-full items-center gap-2 sm:basis-auto">
          <UserCog className="h-4 w-4 shrink-0" />
          <span className="truncate">
            You are helping <strong>{actingDriver.driver_name ?? actingDriver.driver_email}</strong>.
            Changes save to their account, not yours.
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {multi && <AssistantDriverSwitcher compact />}
          {canLimitedSettings && (
            <Button
              asChild
              variant="ghost"
              size="sm"
              className="min-h-11 text-amber-950 hover:bg-amber-600/40"
            >
              <Link to="/assistant/settings">
                <Settings2 className="mr-1 h-3.5 w-3.5" />
                Settings you can change
              </Link>
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="min-h-11 text-amber-950 hover:bg-amber-600/40"
            onClick={() => { exitActingAs(); navigate('/assistant'); }}
          >
            <X className="mr-1 h-3.5 w-3.5" />
            Back to my drivers
          </Button>
        </div>
      </div>
    </div>
  );
}
