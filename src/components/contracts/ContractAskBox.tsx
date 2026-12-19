/**
 * Queue item 5: Contract Ask box (Bert locked Dec 19, 2026).
 *
 * Under the contract summary: ask the other side, see tagged questions and
 * answers from the same recruiter-driver thread, quick driver actions, and
 * the contract audit trail. Under each flagged clause: a compact ask
 * composer tagged to that clause. Presentation only; the RPC and the
 * existing decision/sign paths stay authoritative.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  History,
  Loader2,
  MessageSquareText,
  MessagesSquare,
  PenLine,
  Send,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  MessageSquareWarning,
} from 'lucide-react';
import {
  CONTRACT_ASK_DISCLAIMER,
  clauseLabel,
  contractAuditLabel,
  contractTagLabel,
  stripContractTag,
  type ContractAskMessage,
  type ContractAuditEntry,
} from '@/lib/contracts/contractAsk';
import { conversationTimestampLabel } from '@/components/conversations/conversationPresentation';

export interface ContractAskQuickActions {
  canDecide: boolean;
  canSign: boolean;
  isBusy: boolean;
  onApprove: () => void;
  onDecline: () => void;
  onRequestChange: (note: string) => void;
  onSign: () => void;
}

interface PanelProps {
  role: 'driver' | 'recruiter';
  versionNumber: number | null;
  messages: ContractAskMessage[];
  audit: ContractAuditEntry[];
  threadId: string | null;
  conversationsHref: string | null;
  isLoading: boolean;
  error: string | null;
  canAsk: boolean;
  askUnavailableReason?: string | null;
  isAsking: boolean;
  onAsk: (body: string) => Promise<void>;
  quickActions?: ContractAskQuickActions | null;
}

export function ContractAskPanel({
  role,
  versionNumber,
  messages,
  audit,
  threadId,
  conversationsHref,
  isLoading,
  error,
  canAsk,
  askUnavailableReason,
  isAsking,
  onAsk,
  quickActions,
}: PanelProps) {
  const [draft, setDraft] = useState('');
  const otherSide = role === 'driver' ? 'the recruiter' : 'the driver';
  const send = async () => {
    const body = draft.trim();
    if (!body || isAsking) return;
    try {
      await onAsk(body);
      setDraft('');
    } catch {
      /* caller toasts; draft stays so nothing is lost */
    }
  };

  return (
    <section
      aria-label="Ask about this contract"
      data-testid="contract-ask-panel"
      className="mt-2 rounded-md border border-primary/30 bg-primary/5 p-3 space-y-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <MessageSquareText className="h-4 w-4 text-primary" aria-hidden="true" />
        <h4 className="text-xs font-semibold uppercase tracking-wider text-primary">
          Ask about this contract
        </h4>
        {versionNumber != null && (
          <Badge variant="outline" className="text-[10px]">Contract v{versionNumber}</Badge>
        )}
        {threadId && conversationsHref && (
          <Button asChild variant="ghost" size="sm" className="ml-auto min-h-11">
            <Link to={conversationsHref}>
              <MessagesSquare className="h-4 w-4" aria-hidden="true" />
              Open in Conversations
            </Link>
          </Button>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-foreground/75">
        Ask {otherSide} before you decide. Your question is tagged to this contract
        version and lands in the same private conversation you both already use, so
        the answer stays on the record. {CONTRACT_ASK_DISCLAIMER}
      </p>

      {error && (
        <p role="alert" className="text-[11px] font-semibold text-destructive">{error}</p>
      )}

      {isLoading ? (
        <div role="status" aria-label="Loading contract questions" className="space-y-2">
          <p className="flex items-center gap-2 text-[11px] text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            Loading contract questions…
          </p>
          <div aria-hidden="true" className="h-10 animate-pulse rounded-md bg-muted/40" />
        </div>
      ) : messages.length === 0 ? (
        <p className="rounded-md border border-dashed border-border/60 bg-background/40 px-3 py-2.5 text-[11px] text-muted-foreground" data-testid="contract-ask-empty">
          No contract questions yet. Ask about pay, escrow, chargebacks, home time, or
          anything in the summary or a flagged clause before you approve or sign.
        </p>
      ) : (
        <ul className="space-y-2" data-testid="contract-ask-messages">
          {messages.map((m) => {
            const mine =
              (role === 'driver' && m.sender_actor_type === 'driver') ||
              (role === 'recruiter' && m.sender_actor_type === 'recruiter');
            return (
              <li key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                <div
                  className={`max-w-[92%] rounded-2xl px-3 py-2 sm:max-w-[85%] ${
                    mine ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground'
                  }`}
                >
                  <p className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider opacity-90">
                    <span>{mine ? 'You' : role === 'driver' ? 'Recruiter' : 'Driver'}</span>
                    {m.link && (
                      <span
                        data-testid="contract-ask-tag"
                        className="rounded-full border border-current/30 px-1.5 py-0.5 normal-case tracking-normal"
                      >
                        {contractTagLabel(m.link)}
                      </span>
                    )}
                  </p>
                  <p className="whitespace-pre-line break-words text-sm">{stripContractTag(m.body)}</p>
                  {conversationTimestampLabel(m.created_at) && (
                    <p className="mt-1 text-[10px] opacity-70">
                      <time dateTime={m.created_at}>{conversationTimestampLabel(m.created_at)}</time>
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {canAsk ? (
        <div className="space-y-2">
          <Textarea
            aria-label={`Ask ${otherSide} about this contract`}
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, 3600))}
            rows={3}
            placeholder={
              role === 'driver'
                ? 'Example: When is the escrow refunded, and what can be deducted from it?'
                : 'Example: Can you confirm your start date once you approve this version?'
            }
            className="text-sm"
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              className="min-h-11"
              onClick={() => void send()}
              disabled={isAsking || draft.trim().length === 0}
              data-testid="contract-ask-send"
            >
              {isAsking ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              Send question
            </Button>
            <span className="text-[10px] text-muted-foreground">
              Private to you and {otherSide}. They get an inbox and bot alert if alerts are on.
            </span>
          </div>
        </div>
      ) : (
        askUnavailableReason && (
          <p className="text-[11px] text-muted-foreground" data-testid="contract-ask-unavailable">
            {askUnavailableReason}
          </p>
        )
      )}

      {role === 'driver' && quickActions && (quickActions.canDecide || quickActions.canSign) && (
        <div className="space-y-2 rounded-md border border-border/60 bg-background/40 p-2.5" data-testid="contract-ask-quick-actions">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold text-foreground/90">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Ready to decide on this version?
          </p>
          <div className="flex flex-wrap gap-2">
            {quickActions.canDecide && (
              <>
                <Button type="button" size="sm" className="min-h-11" disabled={quickActions.isBusy}
                  onClick={quickActions.onApprove} data-testid="contract-quick-approve">
                  <ThumbsUp className="h-4 w-4" aria-hidden="true" /> Approve
                </Button>
                <Button type="button" variant="secondary" size="sm" className="min-h-11"
                  disabled={quickActions.isBusy || draft.trim().length === 0}
                  onClick={() => quickActions.onRequestChange(draft.trim())}
                  data-testid="contract-quick-request-change">
                  <MessageSquareWarning className="h-4 w-4" aria-hidden="true" /> Request change
                </Button>
                <Button type="button" variant="outline" size="sm" className="min-h-11"
                  disabled={quickActions.isBusy} onClick={quickActions.onDecline}
                  data-testid="contract-quick-decline">
                  <ThumbsDown className="h-4 w-4" aria-hidden="true" /> Decline
                </Button>
              </>
            )}
            {quickActions.canSign && (
              <Button type="button" size="sm" className="min-h-11" disabled={quickActions.isBusy}
                onClick={quickActions.onSign} data-testid="contract-quick-sign">
                <PenLine className="h-4 w-4" aria-hidden="true" /> Sign
              </Button>
            )}
          </div>
          <p className="text-[10px] leading-relaxed text-muted-foreground">
            {quickActions.canDecide
              ? 'Request change uses the text in the box above, so write what must change first. '
              : ''}
            Every decision is recorded for this contract version only and posted to the
            same conversation. Signing still asks for your typed name and consent below.
          </p>
        </div>
      )}

      {audit.length > 0 && (
        <details className="rounded-md border border-border/60 bg-background/40 p-2.5" data-testid="contract-audit-trail">
          <summary className="flex min-h-11 cursor-pointer items-center gap-1.5 text-[11px] font-semibold text-foreground/90">
            <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            Contract record ({audit.length})
          </summary>
          <ul className="mt-1 space-y-1.5">
            {audit.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-3 text-[11px]">
                <span className="text-foreground/90">{contractAuditLabel(entry)}</span>
                {conversationTimestampLabel(entry.created_at) && (
                  <time dateTime={entry.created_at} className="text-muted-foreground">
                    {conversationTimestampLabel(entry.created_at)}
                  </time>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

interface ClauseAskProps {
  clauseType: string;
  canAsk: boolean;
  isAsking: boolean;
  onAsk: (body: string) => Promise<void>;
}

/** Compact per-red-flag composer, tagged to the exact clause. */
export function ContractClauseAsk({ clauseType, canAsk, isAsking, onAsk }: ClauseAskProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  if (!canAsk) return null;
  const label = clauseLabel(clauseType);
  const send = async () => {
    const body = draft.trim();
    if (!body || isAsking) return;
    try {
      await onAsk(body);
      setDraft('');
      setOpen(false);
    } catch {
      /* caller toasts; draft stays */
    }
  };
  return (
    <div className="pt-1">
      {!open ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-11"
          onClick={() => setOpen(true)}
          data-testid="contract-clause-ask-open"
        >
          <MessageSquareText className="h-4 w-4" aria-hidden="true" />
          Ask about this clause
        </Button>
      ) : (
        <div className="space-y-2" data-testid="contract-clause-ask-box">
          <Textarea
            aria-label={`Ask about the ${label.toLowerCase()} clause`}
            value={draft}
            onChange={(e) => setDraft(e.target.value.slice(0, 3600))}
            rows={2}
            placeholder={`Ask about the ${label.toLowerCase()} clause…`}
            className="text-sm"
            autoFocus
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" className="min-h-11" disabled={isAsking || !draft.trim()}
              onClick={() => void send()} data-testid="contract-clause-ask-send">
              {isAsking ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-4 w-4" aria-hidden="true" />
              )}
              Send tagged question
            </Button>
            <Button type="button" variant="ghost" size="sm" className="min-h-11"
              onClick={() => { setOpen(false); setDraft(''); }}>
              Cancel
            </Button>
          </div>
          <p className="text-[10px] text-muted-foreground">
            Tagged to this clause in your private conversation. Not legal advice.
          </p>
        </div>
      )}
    </div>
  );
}
