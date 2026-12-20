import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { useMyPendingAssistantInvites } from '@/hooks/useAssistantAudit';
import { acceptPendingAssistantInvite, ASSISTANT_ACCEPT_CONSENT } from '@/lib/assistantAccept';
import { supabase } from '@/integrations/supabase/client';
import { pendingInviteDoorLabel, grantedStaffPermissionLabels } from '@/lib/pendingInvites';
import { Inbox } from 'lucide-react';

/**
 * Dec 20, 2026 invite fix: one in-app Pending invitations surface for every
 * invite kind, so a lost or never-sent email link never dead-ends the
 * invitee. Assistant invites accept through the existing
 * accept_my_pending_assistant_invite RPC; company workspace (Dispatch /
 * Safety) invites through accept_my_pending_recruiter_invite. Both RPCs
 * re-check the exact signed-in email server-side. Nothing is granted
 * until the invitee taps Accept.
 */

export interface PendingRecruiterInvite {
  id: string;
  recruiter_id: string;
  company_name: string | null;
  invite_email: string;
  role: string;
  permissions: Record<string, boolean> | null;
  invited_at: string;
  invite_expires_at: string | null;
}

export function useMyPendingRecruiterInvites() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['my-pending-recruiter-invites', user?.id],
    enabled: !!user,
    staleTime: 30_000,
    queryFn: async (): Promise<PendingRecruiterInvite[]> => {
      const { data, error } = await (supabase as any).rpc('list_my_pending_recruiter_invites');
      if (error) throw error;
      return (data ?? []) as PendingRecruiterInvite[];
    },
  });
}


const ASSISTANT_PERMISSION_PLAIN: Record<string, string> = {
  view_loads: 'See loads',
  manage_loads: 'Add and edit loads',
  manage_expenses: 'Add and edit expenses',
  manage_fuel: 'Add and edit fuel',
  view_reports: 'See reports',
  export_reports: 'Download reports',
  view_dashboard: 'See dashboard numbers',
  manage_settings_limited: 'Change a few settings',
  settlements_view: 'See settlements',
  settlements_manage: 'Work on settlements',
  settlements_finalize: 'Finish settlements',
};

export function PendingInvitations({
  showAssistant = true,
  showRecruiter = true,
  onAccepted,
}: {
  showAssistant?: boolean;
  showRecruiter?: boolean;
  onAccepted?: () => void;
}) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const assistantQuery = useMyPendingAssistantInvites();
  const recruiterQuery = useMyPendingRecruiterInvites();
  const [acceptingId, setAcceptingId] = useState<string | null>(null);

  const assistantInvites = showAssistant ? (assistantQuery.data ?? []) : [];
  const recruiterInvites = showRecruiter ? (recruiterQuery.data ?? []) : [];
  const total = assistantInvites.length + recruiterInvites.length;
  const loading =
    (showAssistant && assistantQuery.isLoading) || (showRecruiter && recruiterQuery.isLoading);
  const loadError =
    (showAssistant && assistantQuery.isError) || (showRecruiter && recruiterQuery.isError);

  const refetchShown = () => {
    if (showAssistant) void assistantQuery.refetch();
    if (showRecruiter) void recruiterQuery.refetch();
  };

  const invalidateAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: ['my-pending-assistant-invites'] }),
      qc.invalidateQueries({ queryKey: ['my-pending-recruiter-invites'] }),
      qc.invalidateQueries({ queryKey: ['managed-drivers'] }),
      qc.invalidateQueries({ queryKey: ['user-capabilities'] }),
    ]);
  };

  const acceptRecruiter = useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await (supabase as any).rpc('accept_my_pending_recruiter_invite', {
        _id: id,
      });
      if (error) throw error;
      return data;
    },
  });

  async function accept(kind: 'assistant' | 'recruiter', id: string) {
    setAcceptingId(id);
    try {
      if (kind === 'assistant') {
        await acceptPendingAssistantInvite(id);
        toast({
          title: 'Invitation accepted',
          description: 'That driver now shows under My drivers on the Assistant page.',
        });
      } else {
        await acceptRecruiter.mutateAsync(id);
        toast({
          title: 'Invitation accepted',
          description: 'Your company workspace is open. Reload this page if it does not show yet.',
        });
      }
      await invalidateAll();
      onAccepted?.();
    } catch (e: any) {
      toast({
        title: 'Could not accept here',
        description:
          e?.message ??
          'Make sure you are signed in with the exact email the invitation was sent to, then try again.',
        variant: 'destructive',
      });
    } finally {
      setAcceptingId(null);
    }
  }

  if (!loading && !loadError && total === 0) return null;

  return (
    <section aria-labelledby="pending-invitations-heading" className="space-y-3" data-testid="pending-invitations">
      <div>
        <h2 id="pending-invitations-heading" className="flex items-center gap-2 text-xl font-black">
          <Inbox className="h-5 w-5 text-primary" aria-hidden /> Pending invitations
        </h2>
        <p className="text-sm text-muted-foreground">
          Someone invited this exact email. Nothing is shared until you tap Accept.
        </p>
      </div>

      {loading ? (
        <div className="premium-card animate-pulse p-5" role="status" aria-label="Loading invitations">
          <div className="h-5 w-56 rounded bg-muted" />
          <div className="mt-3 h-4 w-80 max-w-full rounded bg-muted" />
        </div>
      ) : loadError && total === 0 ? (
        <div className="premium-card space-y-3 p-5" role="alert">
          <p className="font-bold">Invitations could not load.</p>
          <p className="text-sm text-muted-foreground">This does not mean you have none. Try again.</p>
          <Button
            className="min-h-12"
            variant="outline"
            onClick={refetchShown}
          >
            Try again
          </Button>
        </div>
      ) : (
        <>
        {loadError ? (
          <div className="premium-card flex flex-wrap items-center justify-between gap-3 p-5" role="alert">
            <div>
              <p className="font-bold">Some invitations could not load.</p>
              <p className="text-sm text-muted-foreground">
                The list below may be incomplete. This does not mean the missing invitations are gone.
              </p>
            </div>
            <Button className="min-h-12" variant="outline" onClick={refetchShown}>
              Try again
            </Button>
          </div>
        ) : null}
        <div className="grid gap-3">
          {recruiterInvites.map((inv) => {
            const labels = grantedStaffPermissionLabels(inv.permissions);
            return (
              <article key={inv.id} className="premium-card space-y-3 p-5" data-testid="pending-recruiter-invite-row">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3 className="font-black">
                      {inv.company_name || 'A company'} invited you: {pendingInviteDoorLabel(inv.permissions)}
                    </h3>
                    <p className="break-all text-sm text-muted-foreground">
                      Sent to {inv.invite_email} on {new Date(inv.invited_at).toLocaleString()}
                      {inv.invite_expires_at
                        ? `. Accept by ${new Date(inv.invite_expires_at).toLocaleString()}.`
                        : '.'}
                    </p>
                  </div>
                  <Badge variant="secondary" className="min-h-7 shrink-0">Waiting for you</Badge>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-bold">If you accept, you can:</p>
                  {labels.length ? (
                    <ul className="flex flex-wrap gap-1.5" aria-label="What you can do">
                      {labels.map((label) => (
                        <li key={label}>
                          <Badge variant="outline" className="min-h-7 text-xs font-medium">{label}</Badge>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      No permissions were granted yet. The company owner controls what you can do.
                    </p>
                  )}
                  <p className="text-sm text-muted-foreground">
                    Only the permissions above are granted. The company owner can remove you anytime
                    and access ends right away.
                  </p>
                </div>
                <Button
                  className="min-h-12 px-5"
                  disabled={acceptingId === inv.id}
                  onClick={() => void accept('recruiter', inv.id)}
                >
                  {acceptingId === inv.id ? 'Accepting…' : 'Accept invitation'}
                </Button>
              </article>
            );
          })}

          {assistantInvites.map((inv) => {
            const labels = Object.keys(ASSISTANT_PERMISSION_PLAIN)
              .filter((key) => inv.permissions?.[key] === true)
              .map((key) => ASSISTANT_PERMISSION_PLAIN[key]);
            return (
              <article key={inv.id} className="premium-card space-y-3 p-5" data-testid="pending-assistant-invite-row">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <h3 className="font-black">A driver invited you to help as their assistant</h3>
                    <p className="break-all text-sm text-muted-foreground">
                      Sent to {inv.invite_email} on {new Date(inv.invited_at).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant="secondary" className="min-h-7 shrink-0">Waiting for you</Badge>
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-bold">If you accept, you can:</p>
                  {labels.length ? (
                    <ul className="flex flex-wrap gap-1.5" aria-label="What you can do">
                      {labels.map((label) => (
                        <li key={label}>
                          <Badge variant="outline" className="min-h-7 text-xs font-medium">{label}</Badge>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-muted-foreground">No areas opened yet. The driver chooses what you can see.</p>
                  )}
                  <p className="text-sm text-muted-foreground">
                    You cannot see billing, plan, or account settings. Pay changes wait for the driver
                    to approve. The driver can remove you anytime.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Button
                    className="min-h-12 px-5"
                    disabled={acceptingId === inv.id}
                    onClick={() => void accept('assistant', inv.id)}
                  >
                    {acceptingId === inv.id ? 'Accepting…' : 'Accept invitation'}
                  </Button>
                  <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
                    Nothing is accepted until you tap Accept. {ASSISTANT_ACCEPT_CONSENT}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
        </>
      )}
    </section>
  );
}
