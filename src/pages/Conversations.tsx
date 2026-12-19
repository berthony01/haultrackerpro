import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Lock, MessageSquareText, ShieldCheck } from 'lucide-react';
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
      <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <header className="premium-card space-y-4 p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <div className="rounded-xl bg-primary/10 p-2.5 text-primary ring-1 ring-primary/20">
              <MessageSquareText className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-label">Workspace inbox</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight">Conversations</h1>
              <p className="mt-1 text-sm text-muted-foreground">{workspace === 'recruiter' ? 'Your conversations with drivers.' : 'Your conversations with recruiters.'}</p>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {workspace === 'recruiter'
                  ? 'Requested conversations need your accept or decline. Open threads show unread first, and closed threads stay in the archive below.'
                  : 'Requested means waiting for the recruiter to accept. Open a thread to read and reply; closed threads stay in the archive below.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2" aria-label="Conversation privacy">
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border/60 bg-muted/20 px-3 text-xs font-semibold">
              <Lock className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Private, not public chat
            </span>
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border/60 bg-muted/20 px-3 text-xs font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Contact details stay private until approved
            </span>
            <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-border/60 bg-muted/20 px-3 text-xs font-semibold">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" /> Report and block inside every thread
            </span>
          </div>
          {(driverAllowed || recruiterAllowed) && (workspace === 'driver' || workspace === 'recruiter') && (
            <nav aria-label="Conversation workspace" className="flex flex-wrap gap-2">
              {driverAllowed && (
                <Button asChild variant={workspace === 'driver' ? 'default' : 'outline'} className="min-h-11 flex-1 sm:flex-none">
                  <Link to={conversationUrl('driver')} aria-current={workspace === 'driver' ? 'page' : undefined}>
                    Driver inbox <DoorUnreadBadge workspace="driver" enabled={driverAllowed} />
                  </Link>
                </Button>
              )}
              {recruiterAllowed && (
                <Button asChild variant={workspace === 'recruiter' ? 'default' : 'outline'} className="min-h-11 flex-1 sm:flex-none">
                  <Link to={conversationUrl('recruiter')} aria-current={workspace === 'recruiter' ? 'page' : undefined}>
                    Recruiter inbox <DoorUnreadBadge workspace="recruiter" enabled={recruiterAllowed} />
                  </Link>
                </Button>
              )}
            </nav>
          )}
          {(workspace === 'driver' || workspace === 'recruiter') && allowed && (
            <DoorUnreadBadge workspace={workspace} enabled={allowed} />
          )}
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="min-h-11"><Link onClick={() => { if (allowed && (workspace === 'driver' || workspace === 'recruiter')) access.setViewMode(workspace); }} to={workspace === 'recruiter' ? '/dashboard?page=recruiter-access' : '/dashboard'}><ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to dashboard</Link></Button>
            <Button asChild variant="ghost" className="min-h-11"><Link to="/start">Switch workspace</Link></Button>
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
