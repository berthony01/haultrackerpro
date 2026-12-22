/**
 * Phase CF-1B — driver conversation surface for a single opportunity.
 *
 * Mounted only from the OpportunityDetail sticky decision bar. All writes go
 * through CF-1A RPCs via `useConversations`. The peer is labeled with the
 * recruiter name and company (public display fields only, actual sender
 * name for staff) so drivers can tell recruiters apart. No contact details.
 */
import { useAuth } from '@/hooks/useAuth';
import { conversationUrl } from '@/lib/conversations/conversationNavigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Loader2, MessageSquare, Send } from 'lucide-react';
import {
  markConversationRead,
  useDriverConversationLabels,
  useDriverOpportunityConversation,
  type ConversationMessage,
} from '@/hooks/conversations/useConversations';
import { ConversationSafetyControls } from './ConversationSafetyControls';
import { conversationPeerLabel, conversationSenderRowLabel, conversationTimestampLabel } from './conversationPresentation';
import { contractTagLabel, stripContractTag, type ContractAskLink } from '@/lib/contracts/contractAsk';
import { useContractThreadTags } from '@/hooks/contracts/useContractThreadTags';

const DEFAULT_INITIAL_MESSAGE =
  "Hi, I'm interested in this opportunity and would like to speak with a recruiter.";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opportunityId: string;
  opportunityTitle: string;
  companyName?: string | null;
  recruiterName?: string | null;
  existingThreadId?: string | null;
}

function MessageRow({ message, contractTag, peerLabel }: { message: ConversationMessage; contractTag?: ContractAskLink | null; peerLabel?: string }) {
  // Actor is server-derived on insert; the client never supplies it.
  const mine = message.sender_actor_type === 'driver';
  return (
    <div
      className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
      data-testid="conversation-message"
      data-actor={message.sender_actor_type}
    >
      <div
        className={`max-w-[85%] rounded-2xl px-3 py-2 ${
          mine ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'
        }`}
      >
        <p className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider opacity-80">
          <span>{mine ? 'You' : (peerLabel ?? 'Recruiter')}</span>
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

export function DriverConversationDialog({
  open,
  onOpenChange,
  opportunityId,
  opportunityTitle,
  companyName,
  recruiterName,
  existingThreadId,
}: Props) {
  const {
    thread,
    messages,
    isLoading,
    isBusy,
    error,
    startConversation,
    sendMessage,
    closeConversation,
  } = useDriverOpportunityConversation(opportunityId, open, existingThreadId);

  const { user } = useAuth();
  const contractTags = useContractThreadTags(thread?.id ? [thread.id] : [], open && !!thread?.id);
  const labels = useDriverConversationLabels(open && !!thread?.id);
  const threadLabel = thread?.id ? labels.byThread[thread.id] : undefined;
  const peerLabel = conversationPeerLabel({
    recruiterName: recruiterName ?? threadLabel?.recruiterName,
    companyName: companyName ?? threadLabel?.companyName,
  });
  // Message rows name the actual sender only. Fallback is company or plain
  // "Recruiter", never peerLabel: peerLabel carries the workspace owner
  // name, and a staff message must never be labeled as the owner.
  const rowCompanyName = companyName ?? threadLabel?.companyName;
  const labelsPending = !!thread?.id && !labels.isLoaded;
  const inputKey = JSON.stringify([user?.id, opportunityId, existingThreadId, thread?.id, open]);
  const currentInputKey = useRef(inputKey);
  currentInputKey.current = inputKey;
  const [draftState, setDraftState] = useState({ key: inputKey, value: DEFAULT_INITIAL_MESSAGE });
  const [replyState, setReplyState] = useState({ key: inputKey, value: '' });
  const draft = draftState.key === inputKey ? draftState.value : DEFAULT_INITIAL_MESSAGE;
  const reply = replyState.key === inputKey ? replyState.value : '';
  const setDraft = (value: string) => setDraftState({ key: inputKey, value });
  const setReply = (value: string) => setReplyState({ key: inputKey, value });
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      setDraft(DEFAULT_INITIAL_MESSAGE);
      setReply('');
    }
  }, [open]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [thread?.id, messages.length]);

  // Batch D: opening the thread clears this driver's unread badge.
  const readKey = thread?.id && messages.length ? `${thread.id}:${messages[messages.length - 1].id}` : null;
  useEffect(() => {
    if (!open || !thread?.id || !readKey) return;
    void markConversationRead(thread.id).catch(() => undefined);
  }, [open, thread?.id, readKey]);

  const statusLabel = useMemo(() => {
    if (!thread) return null;
    if (thread.status === 'requested') return 'Waiting for recruiter';
    if (thread.status === 'active') return 'Connected';
    return thread.status === 'closed' ? 'Closed' : 'Declined';
  }, [thread]);

  const handleStart = async () => {
    try {
      await startConversation(draft);
    } catch {
      /* error surfaced through hook state */
    }
  };

  const handleSend = async () => {
    try {
      await sendMessage(reply);
      if (currentInputKey.current === inputKey) setReply('');
    } catch {
      /* error surfaced through hook state */
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg" data-testid="driver-conversation-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-primary" aria-hidden />
            Driver conversation
          </DialogTitle>
          <DialogDescription className="break-words">
            {labelsPending && !recruiterName && !companyName
              ? opportunityTitle
              : `${peerLabel} · ${opportunityTitle}`}
          </DialogDescription>
        </DialogHeader>

        {existingThreadId === undefined && thread && (
          <Button asChild variant="outline" size="sm"><a href={conversationUrl('driver', thread.id)}>Open Conversations</a></Button>
        )}

        {statusLabel && (
          <Badge variant="outline" className="w-fit" data-testid="conversation-status">
            {statusLabel}
          </Badge>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive break-words">
            {error}
          </p>
        )}

        {(isLoading && !thread) || labelsPending ? (
          <div className="flex items-center justify-center py-8 text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" aria-label="Loading" />
          </div>
        ) : !thread && (existingThreadId !== undefined || error) ? (
          <p role="status" className="text-sm text-muted-foreground">Conversation unavailable.</p>
        ) : !thread ? (
          <div className="space-y-3">
            <label htmlFor="cf1b-initial-message" className="text-sm font-semibold text-foreground">
              Your message
            </label>
            <Textarea
              id="cf1b-initial-message"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={4}
              maxLength={4000}
            />
            <Button
              onClick={handleStart}
              disabled={isBusy || draft.trim().length === 0}
              className="w-full min-h-[44px]"
            >
              {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Start Conversation
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div
              className="max-h-[42vh] space-y-2 overflow-y-auto pr-1"
              data-testid="conversation-message-list"
            >
              {messages.map((m) => (
                <MessageRow key={m.id} message={m} contractTag={contractTags.byMessage[m.id] ?? null} peerLabel={conversationSenderRowLabel(thread?.id ? labels.senderNameByThreadUser[`${thread.id}:${m.sender_user_id}`] : null, rowCompanyName)} />
              ))}
              <div ref={bottomRef} />
            </div>

            {(thread.status === 'active' || thread.status === 'requested') && (
            <div className="sticky bottom-0 space-y-2 rounded-2xl border border-border/60 bg-card/95 p-3 shadow-lg backdrop-blur" data-testid="conversation-composer">
            <Textarea
              aria-label="Message the recruiter"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              rows={3}
              maxLength={4000}
              placeholder="Write a message…"
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                onClick={handleSend}
                disabled={isBusy || reply.trim().length === 0}
                className="flex-1 min-h-[44px]"
              >
                {isBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send
              </Button>
              <Button
                variant="outline"
                onClick={() => void closeConversation().catch(() => undefined)}
                disabled={isBusy}
                className="flex-1 min-h-[44px]"
              >
                Close Conversation
              </Button>
            </div>
            </div>
            )}
            <ConversationSafetyControls threadId={thread.id} viewerActor="driver"
              onBlocked={() => onOpenChange(false)} />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
