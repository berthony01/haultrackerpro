import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { useActingContext } from '@/hooks/useActingContext';
import { useViewMode } from '@/hooks/useViewMode';
import { useAgencyClients } from '@/hooks/useAgencyWorkflow';
import { useToast } from '@/hooks/use-toast';
import { firstAllowedAssistantPage } from '@/lib/assistantPermissions';
import { enableDriverTools } from '@/lib/assistantAccept';

/**
 * Re-audit fix: in-place client switcher on the agency home. Before this,
 * "Switch client" only jumped to the Clients tab. This lists the clients
 * assigned to the signed-in member and opens that driver's records with
 * the same acting-context path the Clients tab uses. The banner in the
 * driver workspace always names whose data is open. Clients assigned to
 * someone else are not switchable here; the server delegation remains
 * the enforcement point.
 */
export function AgencyClientSwitcher({ agencyId }: { agencyId: string }) {
  const { user } = useAuth();
  const { data: clients, isLoading } = useAgencyClients(agencyId);
  const { managedDrivers, beginActingAs } = useActingContext();
  const { driverWorkspaceAllowed, setViewMode } = useViewMode();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [selectedId, setSelectedId] = useState('');
  const [opening, setOpening] = useState(false);

  const mine = useMemo(
    () => (clients ?? []).filter((c) => c.member_user_id === user?.id),
    [clients, user?.id],
  );
  const selected = mine.find((c) => c.delegation_id === selectedId) ?? mine[0];

  async function openSelected() {
    if (!selected) return;
    const managed = managedDrivers.find((d) => d.driver_user_id === selected.driver_user_id);
    if (!managed) {
      toast({
        title: 'Records not available yet',
        description:
          'This delegation is not active for your account. Ask the driver to approve the delegation, then try again.',
        variant: 'destructive',
      });
      return;
    }
    setOpening(true);
    try {
      if (!driverWorkspaceAllowed) await enableDriverTools();
      setViewMode('driver');
      beginActingAs(selected.driver_user_id);
      navigate(`/dashboard?page=${firstAllowedAssistantPage(managed.permissions)}`);
    } finally {
      setOpening(false);
    }
  }

  if (isLoading) {
    return <p className="text-xs text-muted-foreground">Loading your clients…</p>;
  }
  if (mine.length === 0) {
    return (
      <p className="text-sm leading-relaxed text-muted-foreground" data-testid="agency-client-switcher-empty">
        No clients assigned to you yet. When a driver approves a delegation for you, you can
        switch into their records from here.
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-end gap-2" data-testid="agency-client-switcher">
      <div className="min-w-52 flex-1 space-y-1">
        <Label htmlFor="agency-client-switcher-select" className="text-xs">
          Switch client
        </Label>
        <select
          id="agency-client-switcher-select"
          className="min-h-11 w-full rounded-md border bg-background px-3 text-sm"
          value={selected?.delegation_id ?? ''}
          onChange={(e) => setSelectedId(e.target.value)}
        >
          {mine.map((c) => (
            <option key={c.delegation_id} value={c.delegation_id}>
              {c.driver_name || c.driver_email || c.driver_user_id.slice(0, 8)}
              {c.package_name ? ` · ${c.package_name}` : ''}
            </option>
          ))}
        </select>
      </div>
      <Button size="sm" className="min-h-11" disabled={opening || !selected} onClick={() => void openSelected()}>
        {opening ? 'Opening…' : 'Open driver records'}
      </Button>
    </div>
  );
}
