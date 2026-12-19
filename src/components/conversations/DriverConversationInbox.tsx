import { Link } from 'react-router-dom';
import { BriefcaseBusiness, MessageSquareText, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { ClosedArchiveSection, ShowMoreList } from '@/components/opportunities/ClosedArchiveSection';
import { newestFirst } from '@/lib/opportunities/closedList';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useDriverConversationThreads } from '@/hooks/conversations/useConversations';
import { DriverConversationDialog } from './DriverConversationDialog';
import { DriverJobSearchInvitations } from './DriverJobSearchInvitations';
import { unreadBadgeLabel } from '@/lib/lockedBatchD';

interface Props {
  selectedThreadId: string | null;
  onSelectedThreadChange: (id: string | null) => void;
}

export function DriverConversationInbox({ selectedThreadId, onSelectedThreadChange }: Props) {
  const { threads, opportunityTitles, unreadByThread, totalUnread, isLoading, error } = useDriverConversationThreads(true);
  const selected = threads.find(t => t.id === selectedThreadId) ?? null;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('any');
  const filteredThreads = useMemo(() => threads.filter((t) => {
    if (statusFilter !== 'any' && t.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const title = t.opportunity_id ? opportunityTitles[t.opportunity_id] ?? 'Opportunity' : 'General enquiry';
    return title.toLowerCase().includes(q);
  }), [threads, opportunityTitles, search, statusFilter]);
  const activeThreads = filteredThreads.filter((t) => !['closed', 'declined'].includes(t.status));
  const closedThreads = newestFirst(filteredThreads.filter((t) => ['closed', 'declined'].includes(t.status)));
  const renderThread = (t: (typeof threads)[number]) => (
    <li key={t.id}>
      <Button variant="outline" className="h-auto min-h-[44px] w-full justify-between gap-3 whitespace-normal text-left" onClick={() => onSelectedThreadChange(t.id)}>
        <span className="min-w-0 break-words">{t.opportunity_id ? opportunityTitles[t.opportunity_id] ?? 'Opportunity' : 'General enquiry'}</span>
        <span className="flex shrink-0 items-center gap-2">
          {unreadBadgeLabel(unreadByThread[t.id] ?? 0) && <Badge data-testid="conversation-unread-badge" aria-label={`${unreadByThread[t.id]} unread`}>{unreadBadgeLabel(unreadByThread[t.id] ?? 0)} unread</Badge>}
          <Badge variant="outline">{t.status === 'requested' ? 'Requested' : t.status === 'active' ? 'Active' : t.status === 'closed' ? 'Closed' : 'Declined'}</Badge>
        </span>
      </Button>
    </li>
  );
  return (
    <section aria-label="Driver conversations" className="space-y-4">
      <DriverJobSearchInvitations onOpenThread={onSelectedThreadChange} />
      {totalUnread > 0 && (
        <p role="status" className="text-sm font-semibold" data-testid="driver-inbox-unread-total">
          {totalUnread} unread message{totalUnread === 1 ? '' : 's'}
        </p>
      )}
      {error && <p role="alert" className="text-destructive">Unable to load conversations.</p>}
      {isLoading && threads.length === 0 ? <p role="status">Loading conversations…</p> :
        threads.length === 0 ? (
          <div className="premium-card flex flex-col items-center px-5 py-8 text-center sm:px-8 sm:py-10">
            <div className="mb-4 rounded-2xl bg-primary/10 p-3 text-primary ring-1 ring-primary/20">
              <MessageSquareText className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold">No conversations yet</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              Review an opportunity and use its available application or contact options. When a recruiter conversation starts, it will appear here.
            </p>
            <Button asChild className="mt-5 min-h-12 w-full gap-2 sm:w-auto">
              <Link to="/dashboard?page=opportunities">
                <BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />
                Explore opportunities
              </Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input type="search" aria-label="Search conversations" placeholder="Search conversations…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" /></div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" aria-label="Conversation status">
              <option value="any">Any status</option><option value="requested">Requested</option><option value="active">Active</option><option value="closed">Closed</option><option value="declined">Declined</option>
            </select>
            <p className="text-xs text-muted-foreground">{filteredThreads.length} matching · {activeThreads.length} open first · {closedThreads.length} in closed archive</p>
            {filteredThreads.length === 0 ? <p className="text-sm text-muted-foreground">No conversations match your filters.</p> : <>
              <ul className="space-y-2"><ShowMoreList items={activeThreads} resetKey={`${search}|${statusFilter}`} label="open conversations" renderItem={renderThread} /></ul>
              <ClosedArchiveSection title="Closed conversations" items={closedThreads} statusLabels={{ closed: 'Closed', declined: 'Declined' }} forceOpen={['closed','declined'].includes(statusFilter)} resetKey={`${search}|${statusFilter}`} testId="driver-conversation-closed-archive" renderItem={renderThread} />
            </>}
          </div>
        )}
      {selectedThreadId && !selected && !isLoading && <p role="status">Conversation unavailable.</p>}
      {selected && <DriverConversationDialog key={selected.id} open onOpenChange={open => { if (!open) onSelectedThreadChange(null); }}
        existingThreadId={selected.id} opportunityId={selected.opportunity_id ?? ''}
        opportunityTitle={selected.opportunity_id ? opportunityTitles[selected.opportunity_id] ?? 'Opportunity' : 'General enquiry'} />}
    </section>
  );
}
