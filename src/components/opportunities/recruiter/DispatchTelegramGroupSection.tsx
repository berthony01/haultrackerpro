/**
 * Recruiter "Dispatch Telegram group" connection UX, with group-to-driver
 * mapping (Bert approved Dec 17, 2026): each connected driver gets their own
 * Telegram group. The picker issues a one-time bind code carrying that
 * driver; pasting /bind in the group stores the mapping server-side.
 *
 * The server RPCs remain authoritative. Permission checks here are UX only.
 *
 * SECURITY: the raw bind token is rendered from hook memory and copied to the
 * clipboard on explicit user action. It is never persisted, never logged, and
 * never placed in a Telegram URL.
 */
import { useEffect, useState } from 'react';
import { Users, RefreshCw, Loader2, Copy, Check, ShieldAlert, Truck, Unlink } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useTelegramLink } from '@/hooks/useTelegramLink';
import {
  useTelegramDispatchBind,
  formatRemaining,
  TELEGRAM_DISPATCH_BOT_USERNAME,
} from '@/hooks/useTelegramDispatchBind';
import { useTelegramDispatchGroups } from '@/hooks/useTelegramDispatchGroups';
import { useRecruiterStaffPermissions } from '@/hooks/recruiter/useRecruiterStaffPermissions';

/**
 * Local test seam (allowlisted file only). Clipboard access is performed
 * through this indirection so focused tests can observe the copy without
 * mocking jsdom's read-only clipboard. The command is passed straight through
 * and never stored or logged.
 */
export const dispatchBindClipboard = {
  write: async (text: string): Promise<boolean> => {
    try {
      if (!navigator?.clipboard?.writeText) return false;
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  },
};

interface Props {
  recruiterId: string | null | undefined;
}

export function DispatchTelegramGroupSection({ recruiterId }: Props) {
  const { connected: personalTelegramConnected, isLoading: linkLoading } = useTelegramLink();
  const { canDispatchLoads, isLoading: permissionsLoading } =
    useRecruiterStaffPermissions(recruiterId ?? null);
  const { command, secondsRemaining, isExpired, isGenerating, generate } =
    useTelegramDispatchBind(recruiterId ?? null);
  const groups = useTelegramDispatchGroups(recruiterId ?? null, canDispatchLoads);
  const [copied, setCopied] = useState(false);
  const [selectedDriver, setSelectedDriver] = useState('');
  const [confirmUnbind, setConfirmUnbind] = useState<string | null>(null);
  const [unbinding, setUnbinding] = useState<string | null>(null);

  const isLoading = linkLoading || permissionsLoading;
  const canGenerate = !!recruiterId && personalTelegramConnected && canDispatchLoads;
  const drivers = groups.state?.drivers ?? [];
  const connectedGroups = groups.state?.groups ?? [];
  const selectedDriverRow = drivers.find(driver => driver.relationship_id === selectedDriver);

  // A driver who just got a group connected (or disconnected) must not stay
  // selected with stale state.
  useEffect(() => {
    if (selectedDriver && selectedDriverRow?.has_group) setSelectedDriver('');
  }, [selectedDriver, selectedDriverRow?.has_group]);

  const handleGenerate = async () => {
    setCopied(false);
    const result = await generate(selectedDriver || null);
    if (result.ok === false) toast.error(result.message);
  };

  const handleCopy = async () => {
    if (!command) return;
    const ok = await dispatchBindClipboard.write(command);
    if (ok) {
      setCopied(true);
      toast.success('Command copied');
    } else {
      toast.error('Could not copy. Select the command and copy it manually.');
    }
  };

  const handleUnbind = async (bindingId: string) => {
    setUnbinding(bindingId);
    const result = await groups.unbind(bindingId);
    setUnbinding(null);
    setConfirmUnbind(null);
    if (result.ok === true) toast.success('Telegram group disconnected');
    else toast.error(result.message);
  };

  return (
    <div className="premium-card p-4 space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-label flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" aria-hidden="true" /> Dispatch Telegram group
        </p>
        {isLoading ? (
          <Skeleton className="h-5 w-24 rounded-full" />
        ) : canGenerate ? (
          <Badge variant="secondary">Ready to connect</Badge>
        ) : (
          <Badge variant="outline">Setup required</Badge>
        )}
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        Give each connected driver their own Telegram group with you and safety. Pick the driver,
        generate their connection command, and paste it in that driver's group. Loads you assign
        from Dispatch then preselect that driver. Personal linking and group linking are separate.
        Adding the bot alone does not connect the group.
      </p>

      {isLoading ? (
        <Skeleton className="h-11 w-full rounded-xl" />
      ) : (
        <>
          {!personalTelegramConnected && (
            <p className="text-xs text-destructive flex items-start gap-2" role="alert">
              <ShieldAlert className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
              Connect your personal Telegram account above first. The group command must be sent
              from that same Telegram identity.
            </p>
          )}
          {personalTelegramConnected && !canDispatchLoads && (
            <p className="text-xs text-destructive flex items-start gap-2" role="alert">
              <ShieldAlert className="h-3.5 w-3.5 mt-0.5 shrink-0" aria-hidden="true" />
              You do not have dispatch permission in this HaulTrackerPro workspace.
            </p>
          )}

          {canDispatchLoads && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">Connected groups</p>
              {groups.isLoading && !groups.state ? (
                <Skeleton className="h-11 w-full rounded-xl" />
              ) : groups.error && !groups.state ? (
                <div className="space-y-2">
                  <p className="text-xs text-destructive" role="alert">{groups.error}</p>
                  <Button variant="outline" size="sm" className="rounded-lg" onClick={() => void groups.refresh()}>
                    Retry
                  </Button>
                </div>
              ) : connectedGroups.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No Telegram group is connected yet. Connect one group per driver below.
                </p>
              ) : (
                <ul className="space-y-2">
                  {connectedGroups.map(group => (
                    <li
                      key={group.binding_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/60 bg-card/40 p-3"
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
                          <Truck className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                          {group.driver_name
                            ? `${group.driver_name}'s group`
                            : 'Group with no driver mapped'}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {group.chat_type === 'supergroup' ? 'Supergroup' : 'Group'} connected
                          {group.bound_at ? ` ${group.bound_at.slice(0, 10)}` : ''}
                          {group.driver_name && !group.driver_connected
                            ? ' · driver connection is no longer active'
                            : ''}
                        </p>
                      </div>
                      {confirmUnbind === group.binding_id ? (
                        <div className="flex items-center gap-2">
                          <Button
                            variant="destructive"
                            size="sm"
                            className="rounded-lg"
                            disabled={unbinding === group.binding_id}
                            onClick={() => void handleUnbind(group.binding_id)}
                          >
                            {unbinding === group.binding_id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : null}
                            Yes, disconnect
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="rounded-lg"
                            disabled={unbinding === group.binding_id}
                            onClick={() => setConfirmUnbind(null)}
                          >
                            Keep connected
                          </Button>
                        </div>
                      ) : (
                        <Button
                          variant="outline"
                          size="sm"
                          className="gap-2 rounded-lg"
                          aria-label={`Disconnect ${group.driver_name ? `${group.driver_name}'s` : 'unmapped'} Telegram group`}
                          onClick={() => setConfirmUnbind(group.binding_id)}
                        >
                          <Unlink className="h-3.5 w-3.5" /> Disconnect
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <ol className="text-xs text-muted-foreground leading-relaxed space-y-1 list-decimal pl-4">
            <li>Make sure your personal Telegram account is connected above.</li>
            <li>
              Add <span className="font-semibold text-foreground">@{TELEGRAM_DISPATCH_BOT_USERNAME}</span>{' '}
              to the Telegram group for that driver.
            </li>
            <li>Pick the driver below and generate their one-time connection command.</li>
            <li>
              Paste that command into that driver's group from your connected Telegram account.
              The code works once and expires in 15 minutes.
            </li>
            <li>
              Then drop loads in that group with{' '}
              <span className="font-mono font-semibold text-foreground">/load</span> plus pickup,
              delivery, date, load ref and agreed pay. The bot posts a review card; nothing
              reaches the driver's board until an authorized dispatcher taps Confirm.
            </li>
          </ol>

          {canDispatchLoads && (
            <div className="space-y-2">
              <Label htmlFor="dispatch-group-driver" className="text-xs font-semibold">
                Connect group for driver
              </Label>
              <select
                id="dispatch-group-driver"
                className="h-11 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground"
                value={selectedDriver}
                onChange={event => setSelectedDriver(event.target.value)}
              >
                <option value="">Select connected driver</option>
                {drivers.map(driver => (
                  <option
                    key={driver.relationship_id}
                    value={driver.relationship_id}
                    disabled={driver.has_group}
                  >
                    {driver.driver_name}
                    {driver.has_group ? ' (group connected)' : ''}
                  </option>
                ))}
              </select>
              {drivers.length === 0 && !groups.isLoading && (
                <p className="text-[11px] text-muted-foreground">
                  No connected drivers yet. Connect a driver first, then connect their group here.
                </p>
              )}
            </div>
          )}

          {command && !isExpired && (
            <div className="space-y-2 rounded-xl border border-border/60 bg-card/40 p-3">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                Command generated — complete the connection in Telegram
              </p>
              <p
                className="font-mono text-[11px] text-foreground break-all leading-relaxed"
                data-testid="dispatch-bind-command"
              >
                {command}
              </p>
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-2 rounded-lg"
                  aria-label="Copy connection command"
                  onClick={handleCopy}
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy command'}
                </Button>
                <span className="text-[11px] text-muted-foreground">
                  Expires in {formatRemaining(secondsRemaining)}
                </span>
              </div>
            </div>
          )}

          {command && isExpired && (
            <p className="text-xs text-destructive" role="alert">
              That connection command expired. Generate a new one.
            </p>
          )}

          <Button
            className="w-full h-11 rounded-xl font-bold gap-2"
            aria-label={
              selectedDriverRow
                ? `Generate connection command for ${selectedDriverRow.driver_name}`
                : command
                  ? 'Generate new connection command'
                  : 'Generate connection command'
            }
            disabled={!canGenerate || isGenerating || !selectedDriver}
            onClick={handleGenerate}
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            {selectedDriverRow
              ? `Connect group for ${selectedDriverRow.driver_name}`
              : 'Select a driver to connect their group'}
          </Button>

          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Generating a new command immediately cancels any earlier one. One group per driver;
            disconnect a group above before connecting a different one for the same driver.
          </p>
        </>
      )}
    </div>
  );
}
