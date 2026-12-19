/**
 * Phase CF-1B — shared recruiter conversation inbox (owner + staff).
 *
 * Fail-closed: `canView === false` renders no thread content at all.
 * `canReply === false` renders readable messages with no mutation control.
 * Every mutation is a CF-1A RPC; the server re-resolves recruiter authority
 * on every call, so client props are UX only.
 *
 * Peer identity is neutral ("Driver") — no profile, auth.users, or
 * driver_opportunity_profiles lookup exists in this component.
 */
import { useAuth } from '@/hooks/useAuth';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { ArrowLeft, ChevronRight, Inbox, Loader2, MessageSquare, MessageSquareText, Search, ShieldCheck } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { ConversationSafetyControls } from './ConversationSafetyControls';
import { conversationStartedLabel, conversationStatusLabel, conversationTimestampLabel } from './conversationPresentation';
import { ClosedArchiveSection, ShowMoreList } from '@/components/opportunities/ClosedArchiveSection';
import { newestFirst } from '@/lib/opportunities/closedList';
import { unreadBadgeLabel } from '@/lib/lockedBatchD';
import { contractTagLabel, stripContractTag, type ContractAskLink } from '@/lib/contracts/contractAsk';
import { useContractThreadTags } from '@/hooks/contracts/useContractThreadTags';
import {
  markConversationRead,
  useConversationMessages,
  useRecruiterConversationActions,
  useRecruiterConversationThreads,
  type ConversationMessage,
} from '@/hooks/conversations/useConversations';

interface Props {
  recruiterId: string;
  companyName?: string | null;
  canView: boolean;
  canReply: boolean;
  onBack?: () => void;
  includeHistory?: boolean;
  selectedThreadId?: string | null;
  onSelectedThreadChange?: (id: string) => void;
}

/**
 * Stable, privacy-safe conversation label derived ONLY from the thread row that
 * is already readable here. No lookup of any kind is performed for a name, and
 * the full identifier is never rendered.
 */
function conversationLabel(threadId: string) {
  const compact = threadId.replace(/-/g, '').toUpperCase();
  return `Driver • ${compact.slice(-4)}`;
}

function MessageRow({ message, contractTag }: { message: ConversationMessage; contractTag?: ContractAskLink | null }) {
  const fromRecruiter = message.sender_actor_type === 'recruiter';
  return (
    <div
      className={`flex ${fromRecruiter ? 'justify-end' : 'justify-start'}`}
      data-testid="conversation-message"
      data-actor={message.sender_actor_type}
    >
      <div
        className={`max-w-[85%] rounded-2xl px-3 py-2 ${
          fromRecruiter ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'
        }`}
      >
        <p className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider opacity-80">
          <span>{fromRecruiter ? 'You' : 'Driver'}</span>
          {contractTag && (
            <span data-testid="conversation-contract-tag" className="rounded-full border border-current/30 px-1.5 py-0.5 normal-case tracking-normal">
              {contractTagLabel(contractTag)}
            </span>
          )}
        </p>
        <p className="text-sm whitespace-pre-line break-words">{contractTag ? stripContractTag(message.body) : message.body}</p>
        {conversationTimestampLabel(message.created_at) && (
          <p className="mt-1 text-[10px] opacity-70" data-testid="conversation-message-time">
            <time dateTime={message.created_at}>{conversationTimestampLabel(message.created_at)}</time>
          </p>
        )}
      </div>
    </div>
  );
}

export function RecruiterConversationInbox({
  recruiterId,
  companyName,
  canView,
  canReply,
  onBack,
  includeHistory = false,
  selectedThreadId,
  onSelectedThreadChange,
}: Props) {
  const { user } = useAuth();
  const listKey = JSON.stringify([user?.id, recruiterId, canView]);
  const [selection, setSelection] = useState<{ key: string; id: string | null }>({ key: listKey, id: null });
  const selectedId = selectedThreadId !== undefined ? selectedThreadId : selection.key === listKey ? selection.id : null;
  const replyKey = JSON.stringify([listKey, selectedId, canReply]);
  const currentReplyKey = useRef(replyKey);
  currentReplyKey.current = replyKey;
  const [replyState, setReplyState] = useState({ key: replyKey, value: '' });
  const [search, setSearch] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const reply = replyState.key === replyKey ? replyState.value : '';
  const setReply = (value: string) => setReplyState({ key: replyKey, value });
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const { threads, opportunityTitles, unreadByThread, totalUnread, isLoading, error, refetch } =
    useRecruiterConversationThreads(recruiterId, canView, includeHistory);
  const contractTags = useContractThreadTags(threads.map((t) => t.id), canView);
  const selected = useMemo(
    () => threads.find((t) => t.id === selectedId) ?? null,
    [threads, selectedId],
  );
  const {
    messages,
    isLoading: messagesLoading,
    error: messagesError,
    refetch: refetchMessages,
  } = useConversationMessages(selected?.id ?? null, canView && !!selected);

  const { isBusy, actionError, acceptThread, declineThread, replyToThread, closeThread } =
    useRecruiterConversationActions(() => {
      refetch();
      refetchMessages();
    }, replyKey);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [selected?.id, messages.length]);

  // Batch D: opening a thread clears this user's unread badge for it.
  const readKey = selected?.id && messages.length ? `${selected.id}:${messages[messages.length - 1].id}` : null;
  useEffect(() => {
    if (!canView || !selected?.id || !readKey) return;
    void markConversationRead(selected.id).then(() => refetch()).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canView, selected?.id, readKey]);

  if (!canView) {
    return (
      <Card
        className="p-5 border-border/60"
        role="status"
        data-testid="recruiter-conversation-inbox-unavailable"
      >
        <p className="text-sm text-muted-foreground">Conversations are unavailable.</p>
      </Card>
    );
  }

  const handleReply = async () => {
    if (!canView || !canReply || !selected || selected.status !== 'active') return;
    await replyToThread(selected.id, reply);
    if (currentReplyKey.current === replyKey) setReply('');
  };

  const filteredThreads = threads.filter((t) => {
    if (unreadOnly && !(unreadByThread[t.id] > 0)) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const title = t.opportunity_id ? (opportunityTitles[t.opportunity_id] ?? '') : 'General enquiry';
    const tag = contractTags.byThread[t.id];
    return title.toLowerCase().includes(q) || conversationLabel(t.id).toLowerCase().includes(q)
      || (tag ? contractTagLabel(tag).toLowerCase().includes(q) || q === 'contract' : false);
  });
  const activeThreads = filteredThreads.filter((t) => !['closed', 'declined'].includes(t.status));
  const closedThreads = newestFirst(filteredThreads.filter((t) => ['closed', 'declined'].includes(t.status)));
  const openCount = threads.filter((t) => !['closed', 'declined'].includes(t.status)).length;
  const requestedCount = threads.filter((t) => t.status === 'requested').length;
  const hasFilters = search.trim() !== '' || unreadOnly;
  const renderThread = (t: (typeof threads)[number]) => {
    const title = t.opportunity_id ? (opportunityTitles[t.opportunity_id] ?? 'Opportunity') : 'General enquiry';
    return (
      <li key={t.id}>
        <Button variant="outline" type="button" onClick={() => { setSelection({ key: listKey, id: t.id }); onSelectedThreadChange?.(t.id); }} data-testid="conversation-thread-item" aria-current={selectedId === t.id} className={`block h-auto w-full min-h-[44px] whitespace-normal rounded-2xl border p-3 text-left hover:bg-muted/50 hover:text-foreground sm:p-4 ${selectedId === t.id ? 'border-primary/50 bg-primary/5' : 'border-border/60'}`}>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/20">
              <MessageSquareText className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-foreground" data-testid="conversation-peer-label">{conversationLabel(t.id)}</span>
                {unreadBadgeLabel(unreadByThread[t.id] ?? 0) && <Badge data-testid="conversation-unread-badge" className="text-[10px]" aria-label={`${unreadByThread[t.id]} unread`}>{unreadBadgeLabel(unreadByThread[t.id] ?? 0)} unread</Badge>}
                <Badge variant={t.status === 'requested' ? 'default' : 'outline'} className="text-[10px]">{conversationStatusLabel(t.status)}</Badge>
                {contractTags.byThread[t.id] && (
                  <Badge variant="outline" data-testid="conversation-contract-tag" className="text-[10px]">
                    {contractTagLabel(contractTags.byThread[t.id])}
                  </Badge>
                )}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground break-words">{title}</span>
              <span className="mt-0.5 block text-[11px] text-muted-foreground">
                {t.status === 'requested' ? 'Waiting for you to accept or decline' : t.status === 'active' ? 'Open conversation' : 'Archived conversation'}
                {conversationStartedLabel(t.created_at) ? ` · Started ${conversationStartedLabel(t.created_at)}` : ''}
              </span>
            </span>
            <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          </div>
        </Button>
      </li>
    );
  };

  return (
    <Card className="p-5 border-border/60" data-testid="recruiter-conversation-inbox">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-bold text-foreground">
            <MessageSquare className="h-4 w-4 text-primary" aria-hidden />
            Conversation Inbox
          </h3>
          {companyName && (
            <p className="text-xs text-muted-foreground break-words">{companyName}</p>
          )}
        </div>
        {totalUnread > 0 && (
          <Badge data-testid="recruiter-inbox-unread-total">{totalUnread} unread</Badge>
        )}
        {!canReply && (
          <Badge variant="outline" data-testid="conversation-view-only">
            View only
          </Badge>
        )}
        {onBack && (
          <Button variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="h-4 w-4" /> Back
          </Button>
        )}
      </div>

      {threads.length > 0 && (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="recruiter-inbox-summary">
          {[
            { label: 'Unread', value: totalUnread },
            { label: 'Open', value: openCount },
            { label: 'Requested', value: requestedCount },
            { label: 'Total', value: threads.length },
          ].map((item) => (
            <div key={item.label} className="rounded-2xl border border-border/60 bg-muted/20 px-4 py-3 text-center" aria-label={`${item.value} ${item.label.toLowerCase()}`}>
              <p className="text-xl font-black tracking-tight">{item.value}</p>
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{item.label}</p>
            </div>
          ))}
        </div>
      )}

      {(error || actionError || messagesError) && (
        <p role="alert" className="mb-3 text-sm text-destructive break-words">
          {error ?? messagesError ?? actionError}
        </p>
      )}

      {isLoading && threads.length === 0 ? (
        <div role="status" aria-label="Loading conversations" className="space-y-2">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading conversations…
          </p>
          {[0, 1, 2].map((i) => <div key={i} aria-hidden="true" className="h-[72px] animate-pulse rounded-2xl bg-muted/40" />)}
        </div>
      ) : threads.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-border/60 bg-muted/20 px-5 py-8 text-center sm:px-8 sm:py-10" data-testid="conversation-empty">
          <div className="mb-4 rounded-2xl bg-primary/10 p-3 text-primary ring-1 ring-primary/20">
            <MessageSquareText className="h-7 w-7" aria-hidden="true" />
          </div>
          <h4 className="text-base font-bold">{includeHistory ? 'No driver conversations yet.' : 'No open driver conversations yet.'}</h4>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            When a driver starts a conversation about one of your opportunities, it will appear here for you to accept or decline.
          </p>
          <p className="mt-2 flex max-w-md items-start justify-center gap-1.5 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Drivers are shown with a neutral label. Phone and email stay private until the driver approves a separate contact request.
          </p>
        </div>
      ) : (
        <>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input type="search" aria-label="Search conversations" className="min-h-12 pl-9" placeholder="Search job or driver…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Button variant={unreadOnly ? 'default' : 'outline'} className="min-h-12" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(!unreadOnly)}>
            Unread only{totalUnread > 0 ? ` (${totalUnread})` : ''}
          </Button>
        </div>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,18rem)_1fr]">
          <div className={`min-w-0 space-y-4 ${selected ? 'hidden lg:block' : ''}`} data-testid="conversation-list-pane">
            <p className="text-xs text-muted-foreground">{filteredThreads.length} matching · {activeThreads.length} open first · {closedThreads.length} in closed archive</p>
            {filteredThreads.length === 0 && (
              <div className="flex flex-col items-center rounded-2xl border border-border/60 bg-muted/20 px-5 py-8 text-center" data-testid="conversation-no-match">
                <div className="mb-3 rounded-2xl bg-primary/10 p-3 text-primary ring-1 ring-primary/20">
                  <Inbox className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-bold">No conversations match your filters.</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">Try a different search, or clear the filters to see every conversation again.</p>
                {hasFilters && (
                  <Button type="button" variant="outline" className="mt-4 min-h-11" onClick={() => { setSearch(''); setUnreadOnly(false); }}>
                    Clear filters
                  </Button>
                )}
              </div>
            )}
            <ul className="space-y-2" data-testid="conversation-thread-list">
              <ShowMoreList items={activeThreads} resetKey={`${search}|${unreadOnly}`} label="open conversations" renderItem={renderThread} />
            </ul>
            <ClosedArchiveSection title="Closed conversations" items={closedThreads} statusLabels={{ closed: 'Closed', declined: 'Declined' }} resetKey={`${search}|${unreadOnly}`} testId="conversation-closed-archive" renderItem={renderThread} />
          </div>

          <div className="min-w-0">
            {!selected ? (
              <div className={`${selectedId ? 'flex' : 'hidden lg:flex'} flex-col items-center rounded-2xl border border-dashed border-border/60 bg-muted/10 px-5 py-10 text-center`} role="status">
                <div className="mb-3 rounded-2xl bg-primary/10 p-3 text-primary ring-1 ring-primary/20">
                  <MessageSquareText className="h-6 w-6" aria-hidden="true" />
                </div>
                <p className="text-sm font-bold">{selectedId ? 'Conversation unavailable.' : 'Select a conversation to read it.'}</p>
                {!selectedId && <p className="mt-1 max-w-sm text-sm text-muted-foreground">Requested conversations need your accept or decline. Opening a thread clears its unread badge.</p>}
              </div>
            ) : (
              <div className="space-y-3" data-testid="conversation-thread-detail">
                <div className="rounded-xl border border-border/60 bg-muted/20 p-3">
                  <Button variant="ghost" size="sm" className="mb-1 min-h-11 lg:hidden" onClick={() => { setSelection({ key: listKey, id: null }); onSelectedThreadChange?.(''); }}>
                    <ArrowLeft className="h-4 w-4" /> Back to inbox
                  </Button>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold">{selected.opportunity_id ? (opportunityTitles[selected.opportunity_id] ?? 'Opportunity') : 'General enquiry'}</p>
                    <Badge variant={selected.status === 'requested' ? 'default' : 'outline'} className="text-[10px]">{conversationStatusLabel(selected.status)}</Badge>
                    {!canReply && <Badge variant="outline" className="text-[10px]">View only</Badge>}
                    {contractTags.byThread[selected.id] && (
                      <Badge variant="outline" data-testid="conversation-contract-tag" className="text-[10px]">
                        {contractTagLabel(contractTags.byThread[selected.id])}
                      </Badge>
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{conversationLabel(selected.id)}{conversationStartedLabel(selected.created_at) ? ` · Started ${conversationStartedLabel(selected.created_at)}` : ''} · Private conversation, not public chat</p>
                </div>
                {messagesLoading && messages.length === 0 ? (
                  <div className="flex items-center justify-center py-6 text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin" aria-label="Loading messages" />
                  </div>
                ) : (
                  <div
                    className="max-h-[42vh] space-y-2 overflow-y-auto pr-1"
                    data-testid="conversation-message-list"
                  >
                    {messages.map((m) => (
                      <MessageRow key={m.id} message={m} contractTag={contractTags.byMessage[m.id] ?? null} />
                    ))}
                    <div ref={bottomRef} />
                  </div>
                )}

                {canReply && selected.status === 'requested' && (
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Button
                      onClick={() => void acceptThread(selected.id)}
                      disabled={isBusy}
                      className="flex-1 min-h-[44px]"
                      data-testid="conversation-accept"
                    >
                      Accept
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => void declineThread(selected.id)}
                      disabled={isBusy}
                      className="flex-1 min-h-[44px]"
                      data-testid="conversation-decline"
                    >
                      Decline
                    </Button>
                  </div>
                )}

                {canReply && selected.status === 'active' && (
                  <div className="sticky bottom-0 space-y-2 rounded-2xl border border-border/60 bg-card/95 p-3 shadow-lg backdrop-blur" data-testid="conversation-composer">
                    <div className="flex flex-wrap gap-2" aria-label="Quick replies">
                      {['Thanks for reaching out. When can we talk?', 'Please send your CDL experience and home time needs.', 'I will review your application and follow up here.'].map((q) => (
                        <Button key={q} variant="outline" size="sm" className="min-h-11 whitespace-normal text-left" onClick={() => setReply(q)}>{q}</Button>
                      ))}
                    </div>
                    <Textarea
                      aria-label="Reply to driver"
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      rows={3}
                      maxLength={4000}
                      placeholder="Write a reply…"
                    />
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <Button
                        onClick={() => void handleReply()}
                        disabled={isBusy || reply.trim().length === 0}
                        className="flex-1 min-h-[44px]"
                        data-testid="conversation-send"
                      >
                        Send Reply
                      </Button>
                      <Button
                        variant="outline"
                        onClick={() => void closeThread(selected.id)}
                        disabled={isBusy}
                        className="flex-1 min-h-[44px]"
                        data-testid="conversation-close"
                      >
                        Close
                      </Button>
                    </div>
                  </div>
                )}
                {canReply && (
                  <ConversationSafetyControls threadId={selected.id} viewerActor="recruiter"
                    onBlocked={() => { refetch(); refetchMessages(); }} />
                )}
              </div>
            )}
          </div>
        </div>
        </>
      )}
    </Card>
  );
}
