import { Link } from 'react-router-dom';
import { BriefcaseBusiness, ChevronRight, Inbox, MessageSquareText, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { ClosedArchiveSection, ShowMoreList } from '@/components/opportunities/ClosedArchiveSection';
import { newestFirst } from '@/lib/opportunities/closedList';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useDriverConversationLabels, useDriverConversationThreads } from '@/hooks/conversations/useConversations';
import { useContractThreadTags } from '@/hooks/contracts/useContractThreadTags';
import { DriverConversationDialog } from './DriverConversationDialog';
import { DriverJobSearchInvitations } from './DriverJobSearchInvitations';
import { conversationPeerLabel, conversationStartedLabel, conversationStatusLabel, safeConversationLabel } from './conversationPresentation';
import { unreadBadgeLabel } from '@/lib/lockedBatchD';
import { contractTagLabel } from '@/lib/contracts/contractAsk';

interface Props {
  selectedThreadId: string | null;
  onSelectedThreadChange: (id: string | null) => void;
}

export function DriverConversationInbox({ selectedThreadId, onSelectedThreadChange }: Props) {
  const { threads, opportunityTitles, unreadByThread, totalUnread, isLoading, error } = useDriverConversationThreads(true);
  const labels = useDriverConversationLabels(threads.length > 0);
  const contractTags = useContractThreadTags(threads.map((t) => t.id), true);
  const selected = threads.find(t => t.id === selectedThreadId) ?? null;
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('any');
  const filteredThreads = useMemo(() => threads.filter((t) => {
    if (statusFilter !== 'any' && t.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const title = t.opportunity_id ? opportunityTitles[t.opportunity_id] ?? 'Opportunity' : 'General enquiry';
    const peer = conversationPeerLabel(labels.byThread[t.id]);
    const tag = contractTags.byThread[t.id];
    return title.toLowerCase().includes(q) || peer.toLowerCase().includes(q) || (tag ? contractTagLabel(tag).toLowerCase().includes(q) || q === 'contract' : false);
  }), [threads, opportunityTitles, search, statusFilter, contractTags.byThread, labels.byThread]);
  const activeThreads = filteredThreads.filter((t) => !['closed', 'declined'].includes(t.status));
  const closedThreads = newestFirst(filteredThreads.filter((t) => ['closed', 'declined'].includes(t.status)));
  const openCount = threads.filter((t) => !['closed', 'declined'].includes(t.status)).length;
  const requestedCount = threads.filter((t) => t.status === 'requested').length;
  const hasFilters = search.trim() !== '' || statusFilter !== 'any';
  const renderThread = (t: (typeof threads)[number]) => {
    const title = t.opportunity_id ? opportunityTitles[t.opportunity_id] ?? 'Opportunity' : 'General enquiry';
    const peer = conversationPeerLabel(labels.byThread[t.id]);
    const started = conversationStartedLabel(t.created_at);
    const unread = unreadByThread[t.id] ?? 0;
    return (
      <li key={t.id}>
        <Button variant="outline" className="h-auto min-h-[44px] w-full justify-start gap-3 whitespace-normal rounded-2xl p-3 text-left hover:bg-muted/50 hover:text-foreground sm:p-4" onClick={() => onSelectedThreadChange(t.id)}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
            <MessageSquareText className="h-5 w-5" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-2">
              <span className="break-words text-sm font-bold text-foreground">{peer}</span>
              {contractTags.byThread[t.id] && (
                <Badge variant="outline" data-testid="conversation-contract-tag" className="text-[10px]">
                  {contractTagLabel(contractTags.byThread[t.id])}
                </Badge>
              )}
            </span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              {title} · {t.status === 'requested' ? `Waiting for ${peer} to accept` : t.status === 'active' ? `Open conversation with ${peer}` : 'Archived conversation'}
              {started ? ` · Started ${started}` : ''}
            </span>
          </span>
          <span className="flex shrink-0 flex-wrap items-center justify-end gap-2">
            {unreadBadgeLabel(unread) && <Badge data-testid="conversation-unread-badge" aria-label={`${unread} unread`}>{unreadBadgeLabel(unread)} unread</Badge>}
            <Badge variant={t.status === 'requested' ? 'default' : 'outline'}>{conversationStatusLabel(t.status)}</Badge>
            <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
          </span>
        </Button>
      </li>
    );
  };
  return (
    <section aria-label="Driver conversations" className="space-y-4">
      <DriverJobSearchInvitations onOpenThread={onSelectedThreadChange} />
      {threads.length > 0 && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="driver-inbox-summary">
          {[
            { label: 'Unread', value: totalUnread },
            { label: 'Open', value: openCount },
            { label: 'Requested', value: requestedCount },
            { label: 'Total', value: threads.length },
          ].map((item) => (
            <div key={item.label} className="premium-card px-4 py-3 text-center" aria-label={`${item.value} ${item.label.toLowerCase()}`}>
              <p className="text-xl font-black tracking-tight">{item.value}</p>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{item.label}</p>
            </div>
          ))}
        </div>
      )}
      {totalUnread > 0 && (
        <p role="status" className="text-sm font-semibold" data-testid="driver-inbox-unread-total">
          {totalUnread} unread message{totalUnread === 1 ? '' : 's'}
        </p>
      )}
      {error && <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm font-semibold text-destructive">Unable to load conversations.</p>}
      {(isLoading && threads.length === 0) || (threads.length > 0 && !labels.isLoaded) ? (
        <div role="status" aria-label="Loading conversations" className="space-y-2">
          <p className="text-sm text-muted-foreground">Loading conversations…</p>
          {[0, 1, 2].map((i) => <div key={i} aria-hidden="true" className="h-[72px] animate-pulse rounded-2xl bg-muted/40" />)}
        </div>
      ) :
        threads.length === 0 ? (
          <div className="premium-card flex flex-col items-center px-5 py-8 text-center sm:px-8 sm:py-10">
            <div className="mb-4 rounded-2xl bg-primary/10 p-3 text-primary ring-1 ring-primary/20">
              <MessageSquareText className="h-7 w-7" aria-hidden="true" />
            </div>
            <h2 className="text-lg font-bold">No conversations yet</h2>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
              Review an opportunity and use its available application or contact options. When a recruiter conversation starts, it will appear here.
            </p>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
              Conversations are private, not public chat. Your phone and email stay private until you approve a separate contact request.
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
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input type="search" aria-label="Search conversations" placeholder="Search conversations…" value={search} onChange={(e) => setSearch(e.target.value)} className="min-h-12 pl-9" />
              </div>
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="flex min-h-12 w-full rounded-md border border-input bg-background px-3 py-2 text-sm sm:w-48" aria-label="Conversation status">
                <option value="any">Any status</option><option value="requested">Requested</option><option value="active">Active</option><option value="closed">Closed</option><option value="declined">Declined</option>
              </select>
            </div>
            <p className="text-xs text-muted-foreground">{filteredThreads.length} matching · {activeThreads.length} open first · {closedThreads.length} in closed archive</p>
            {filteredThreads.length === 0 ? (
              <div className="premium-card flex flex-col items-center px-5 py-8 text-center" data-testid="driver-conversation-no-match">
                <div className="mb-3 rounded-2xl bg-primary/10 p-3 text-primary ring-1 ring-primary/20">
                  <Inbox className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-bold">No conversations match your filters.</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">Try a different search, or clear the filters to see every conversation again.</p>
                {hasFilters && (
                  <Button type="button" variant="outline" className="mt-4 min-h-11" onClick={() => { setSearch(''); setStatusFilter('any'); }}>
                    Clear filters
                  </Button>
                )}
              </div>
            ) : <>
              <ul className="space-y-2"><ShowMoreList items={activeThreads} resetKey={`${search}|${statusFilter}`} label="open conversations" renderItem={renderThread} /></ul>
              <ClosedArchiveSection title="Closed conversations" items={closedThreads} statusLabels={{ closed: 'Closed', declined: 'Declined' }} forceOpen={['closed','declined'].includes(statusFilter)} resetKey={`${search}|${statusFilter}`} testId="driver-conversation-closed-archive" renderItem={renderThread} />
            </>}
          </div>
        )}
      {selectedThreadId && !selected && !isLoading && <p role="status">Conversation unavailable.</p>}
      {selected && <DriverConversationDialog key={selected.id} open onOpenChange={open => { if (!open) onSelectedThreadChange(null); }}
        existingThreadId={selected.id} opportunityId={selected.opportunity_id ?? ''}
        opportunityTitle={selected.opportunity_id ? opportunityTitles[selected.opportunity_id] ?? 'Opportunity' : 'General enquiry'}
        recruiterName={safeConversationLabel(labels.byThread[selected.id]?.recruiterName)}
        companyName={safeConversationLabel(labels.byThread[selected.id]?.companyName)} />}
    </section>
  );
}
