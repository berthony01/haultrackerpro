import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { useActingContext } from '@/hooks/useActingContext';
import { useViewMode } from '@/hooks/useViewMode';
import { firstAllowedAssistantPage } from '@/lib/assistantPermissions';
import { enableDriverTools } from '@/lib/assistantAccept';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Users, Loader2 } from 'lucide-react';
import { useAgencyClients, useRevokeAgencyDelegation } from '@/hooks/useAgencyWorkflow';
import { useToast } from '@/hooks/use-toast';

/**
 * Phase AM-1C-C / AM-1C-D — Agency client list.
 *
 * READ visibility for this section is decided by the parent Clients tab
 * (`clients_view` workspace permission) and, authoritatively, by the
 * SECURITY DEFINER `list_agency_clients` RPC. This component intentionally
 * does not run a second workspace-permission query.
 *
 * Revocation is a SEPARATE delegation authority path: `clients_view` is
 * read-only and never implies revoke. The End access control renders only when
 * the parent passes `canManageDelegations`, mirroring the AM-1C-D
 * `delegations_manage` authorization model. The RPC remains the enforcement
 * point — UI is cosmetic.
 */
export function ClientListSection({
  agencyId,
  canManageDelegations,
}: {
  agencyId: string;
  canManageDelegations: boolean;
}) {

  const { data: clients, isLoading } = useAgencyClients(agencyId);
  const { user } = useAuth();
  const { managedDrivers, beginActingAs } = useActingContext();
  const { driverWorkspaceAllowed, setViewMode } = useViewMode();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [openingId, setOpeningId] = useState<string | null>(null);

  // Gate C: open the assigned driver's records straight from Clients.
  async function openDriverRecords(driverUserId: string, delegationId: string) {
    const managed = managedDrivers.find((d) => d.driver_user_id === driverUserId);
    if (!managed) {
      toast({
        title: 'Records not available yet',
        description: 'This delegation is not active for your account. The assigned member opens the records, or ask the driver to approve the delegation.',
        variant: 'destructive',
      });
      return;
    }
    setOpeningId(delegationId);
    try {
      if (!driverWorkspaceAllowed) await enableDriverTools();
      setViewMode('driver');
      beginActingAs(driverUserId);
      navigate(`/dashboard?page=${firstAllowedAssistantPage(managed.permissions)}`);
    } finally {
      setOpeningId(null);
    }
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          Active clients
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />Loading…</p>
        ) : !clients || clients.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No active clients yet. Once a driver approves a delegation request, they'll appear
            here.
          </p>
        ) : (
          <div className="divide-y border rounded-md">
            {clients.map((c) => (
              <div
                key={c.delegation_id}
                className="flex flex-wrap items-center justify-between gap-3 p-3 text-sm" data-row="agency-client-row"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">
                    {c.driver_name || c.driver_email || c.driver_user_id.slice(0, 8)}
                  </p>
                  <p className="text-xs text-muted-foreground truncate">
                    Assistant: {c.member_email}
                    {c.package_name ? ` · ${c.package_name}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {c.member_user_id === user?.id ? (
                    <Button
                      size="sm"
                      className="min-h-11"
                      disabled={openingId === c.delegation_id}
                      onClick={() => void openDriverRecords(c.driver_user_id, c.delegation_id)}
                    >
                      {openingId === c.delegation_id ? 'Opening…' : 'Open driver records'}
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      Assigned to {c.member_email}
                    </span>
                  )}
                  {c.last_activity_at && (
                    <span className="text-xs text-muted-foreground">
                      Last activity {new Date(c.last_activity_at).toLocaleDateString()}
                    </span>
                  )}
                  {canManageDelegations && (
                    <RevokeClientButton
                      delegationId={c.delegation_id}
                      driverLabel={c.driver_name || c.driver_email || 'this driver'}
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function RevokeClientButton({
  delegationId,
  driverLabel,
}: {
  delegationId: string;
  driverLabel: string;
}) {
  const { toast } = useToast();
  const revoke = useRevokeAgencyDelegation();
  const [busy, setBusy] = useState(false);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" className="min-h-11 text-destructive" disabled={busy}>
          End access
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>End agency access for {driverLabel}?</AlertDialogTitle>
          <AlertDialogDescription>
            Your assigned assistant will immediately lose access to {driverLabel}'s account, and
            this driver will be removed from your active client list. Open work items remain
            visible to your team but do not imply ongoing access. The driver is notified through
            their activity log.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={async () => {
              setBusy(true);
              try {
                await revoke.mutateAsync(delegationId);
                toast({ title: 'Access ended' });
              } catch (e: any) {
                toast({
                  title: 'Could not end access',
                  description: e?.message,
                  variant: 'destructive',
                });
              } finally {
                setBusy(false);
              }
            }}
          >
            End access
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
