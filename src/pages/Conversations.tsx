import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, MessageSquareText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useViewMode } from '@/hooks/useViewMode';
import { useActingContext } from '@/hooks/useActingContext';
import { useRecruiterProfile } from '@/hooks/opportunities/useRecruiterProfile';
import { DriverConversationInbox } from '@/components/conversations/DriverConversationInbox';
import { RecruiterConversationInbox } from '@/components/conversations/RecruiterConversationInbox';
import { conversationUrl, validThreadId } from '@/lib/conversations/conversationNavigation';
import { AppShell } from '@/components/layout/AppShell';
import { Badge } from '@/components/ui/badge';
import { useConversationUnreadTotal } from '@/hooks/conversations/useConversations';
import { unreadBadgeLabel } from '@/lib/lockedBatchD';

function DoorUnreadBadge({ workspace, enabled }: { workspace: 'driver' | 'recruiter'; enabled: boolean }) {
  const total = useConversationUnreadTotal(workspace, enabled);
  const label = unreadBadgeLabel(total);
  if (!label) return null;
  return <Badge data-testid={`conversation-door-unread-${workspace}`} aria-label={`${total} unread`}>{label} unread</Badge>;
}

/** Owner hooks mount only after the personal capability gate; never for staff. */
function OwnerInbox({ selectedThreadId, onSelect }: { selectedThreadId: string | null; onSelect: (id: string) => void }) {
  const { user } = useAuth();
  const { profile, isLoading, isSuspended, canPost } = useRecruiterProfile();
  if (isLoading) return <p role="status">Loading conversations…</p>;
  if (!profile || profile.user_id !== user?.id || isSuspended || !canPost) return <p role="status">Conversations are unavailable for this workspace.</p>;
  return <RecruiterConversationInbox key={`${user?.id}:${profile.id}`} recruiterId={profile.id} canView canReply
    includeHistory selectedThreadId={selectedThreadId} onSelectedThreadChange={onSelect} />;
}

export default function Conversations() {
  const { user, loading } = useAuth();
  const access = useViewMode();
  const acting = useActingContext();
  const [query, setQuery] = useSearchParams();
  const workspace = query.get('workspace') ?? access.effectiveRole;
  const threadHint = query.get('thread');
  const blocked = loading || !user || access.isLoading || !!access.error || acting.isActingAsAssistant || acting.isLoadingManagedDrivers;
  const driverAllowed = !blocked && access.driverWorkspaceAllowed;
  const recruiterAllowed = !blocked && access.recruiterAccessKind === 'capability' &&
    access.recruiterCapabilityStatus === 'active' && access.recruiterOperationsAllowed;
  const selectedThreadId = validThreadId(threadHint) ? threadHint : null;
  const select = (id: string | null) => {
    const next = new URLSearchParams(query);
    if (id) next.set('thread', id); else next.delete('thread');
    if (workspace === 'driver' || workspace === 'recruiter') next.set('workspace', workspace);
    setQuery(next);
  };
  const allowed = workspace === 'driver' ? driverAllowed : workspace === 'recruiter' ? recruiterAllowed : false;
  return (
    <AppShell><main>
      <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <header className="premium-card space-y-4 p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-primary/10 p-2.5 text-primary ring-1 ring-primary/20">
              <MessageSquareText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-label">Workspace inbox</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight">Conversations</h1>
              <p className="mt-1 text-sm text-muted-foreground">{workspace === 'recruiter' ? 'Your conversations with drivers.' : 'Your conversations with recruiters.'}</p>
            </div>
          </div>
          {(workspace === 'driver' || workspace === 'recruiter') && allowed && (
            <DoorUnreadBadge workspace={workspace} enabled={allowed} />
          )}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link onClick={() => { if (allowed && (workspace === 'driver' || workspace === 'recruiter')) access.setViewMode(workspace); }} to={workspace === 'recruiter' ? '/dashboard?page=recruiter-access' : '/dashboard'}><ArrowLeft className="h-4 w-4" /> Back to dashboard</Link></Button>
            <Button asChild variant="ghost"><Link to="/start">Switch workspace</Link></Button>
            {driverAllowed && workspace !== 'driver' && <Button asChild variant="outline"><Link to={conversationUrl('driver')}>Driver Conversations <DoorUnreadBadge workspace="driver" enabled={driverAllowed} /></Link></Button>}
            {recruiterAllowed && workspace !== 'recruiter' && <Button asChild variant="outline"><Link to={conversationUrl('recruiter')}>Recruiter Conversations <DoorUnreadBadge workspace="recruiter" enabled={recruiterAllowed} /></Link></Button>}
          </div>
        </header>
        {loading || access.isLoading ? <p role="status">Loading conversations…</p> : !allowed ?
          <div role="status" className="premium-card space-y-3 p-5">
            <h2 className="text-base font-bold">Conversations are unavailable for this workspace.</h2>
            <p className="text-sm text-muted-foreground">This can happen when the link points to a workspace your account cannot open, or while acting for another driver. Use Back to dashboard above, or open the other workspace inbox if it is shown.</p>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline"><Link to="/dashboard?page=recruiter-access">Recruiter home</Link></Button>
              <Button asChild variant="outline"><Link to="/dashboard">Driver dashboard</Link></Button>
              <Button asChild variant="ghost"><Link to="/start">Switch workspace</Link></Button>
            </div>
          </div> : threadHint && !validThreadId(threadHint) ?
            <p role="status">Conversation unavailable.</p> : workspace === 'driver' ?
              <DriverConversationInbox key={user?.id} selectedThreadId={selectedThreadId} onSelectedThreadChange={select} /> :
              <OwnerInbox key={user?.id} selectedThreadId={selectedThreadId} onSelect={select} />}
      </div>
    </main></AppShell>
  );
}
