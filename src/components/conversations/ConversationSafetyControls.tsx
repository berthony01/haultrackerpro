/**
 * Batch D: Report + Block inside a conversation thread.
 * One tap opens the reason list; the server derives who reported whom and
 * who is blocked. The other side is never told who reported them.
 */
import { useState } from 'react';
import { Ban, Flag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  CONVERSATION_REPORT_REASONS, BLOCK_COPY_DRIVER, BLOCK_COPY_RECRUITER, REPORT_COPY,
  type ConversationReportReason,
} from '@/lib/lockedBatchD';
import { blockConversationThread, reportConversationThread } from '@/hooks/conversations/useConversations';

interface Props {
  threadId: string;
  viewerActor: 'driver' | 'recruiter';
  onBlocked?: () => void;
}

export function ConversationSafetyControls({ threadId, viewerActor, onBlocked }: Props) {
  const [panel, setPanel] = useState<'none' | 'report' | 'block'>('none');
  const [reason, setReason] = useState<ConversationReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const submitReport = async () => {
    setBusy(true); setFeedback(null);
    try {
      await reportConversationThread(threadId, reason, details);
      setPanel('none'); setDetails('');
      setFeedback('Report sent. A moderator will review this conversation.');
    } catch {
      setFeedback('Report could not be sent. Try again.');
    } finally { setBusy(false); }
  };
  const submitBlock = async () => {
    setBusy(true); setFeedback(null);
    try {
      await blockConversationThread(threadId);
      setPanel('none');
      setFeedback(viewerActor === 'driver'
        ? 'Blocked. This company cannot message you again.'
        : 'Blocked. This driver cannot message your company again.');
      onBlocked?.();
    } catch {
      setFeedback('Block could not be saved. Try again.');
    } finally { setBusy(false); }
  };

  return (
    <div className="space-y-2" data-testid="conversation-safety-controls">
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="ghost" size="sm" className="min-h-[44px]"
          onClick={() => setPanel(panel === 'report' ? 'none' : 'report')}
          data-testid="conversation-report-open">
          <Flag className="mr-1 h-4 w-4" aria-hidden="true" /> Report
        </Button>
        <Button type="button" variant="ghost" size="sm" className="min-h-[44px] text-destructive"
          onClick={() => setPanel(panel === 'block' ? 'none' : 'block')}
          data-testid="conversation-block-open">
          <Ban className="mr-1 h-4 w-4" aria-hidden="true" /> Block
        </Button>
      </div>
      {feedback && <p role="status" className="text-sm text-muted-foreground">{feedback}</p>}
      {panel === 'report' && (
        <div className="space-y-2 rounded-xl border border-border/60 p-3" data-testid="conversation-report-panel">
          <p className="text-sm font-bold">Report this conversation</p>
          <p className="text-xs text-muted-foreground">{REPORT_COPY}</p>
          <label className="block text-xs font-medium" htmlFor={`report-reason-${threadId}`}>Reason</label>
          <select id={`report-reason-${threadId}`} value={reason}
            onChange={(e) => setReason(e.target.value as ConversationReportReason)}
            className="min-h-[44px] w-full rounded-md border border-input bg-background px-3 text-sm">
            {CONVERSATION_REPORT_REASONS.map((r) => (
              <option key={r.key} value={r.key}>{r.label}</option>
            ))}
          </select>
          <Textarea aria-label="Report details (optional)" value={details} maxLength={1000}
            onChange={(e) => setDetails(e.target.value)} rows={2}
            placeholder="Anything a moderator should know (optional)" />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" className="min-h-[44px] flex-1" disabled={busy}
              onClick={() => void submitReport()} data-testid="conversation-report-submit">
              Send report
            </Button>
            <Button type="button" variant="outline" className="min-h-[44px] flex-1" disabled={busy}
              onClick={() => setPanel('none')}>Cancel</Button>
          </div>
        </div>
      )}
      {panel === 'block' && (
        <div className="space-y-2 rounded-xl border border-destructive/40 p-3" data-testid="conversation-block-panel">
          <p className="text-sm">{viewerActor === 'driver' ? BLOCK_COPY_DRIVER : BLOCK_COPY_RECRUITER}</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button type="button" variant="destructive" className="min-h-[44px] flex-1" disabled={busy}
              onClick={() => void submitBlock()} data-testid="conversation-block-submit">
              Block
            </Button>
            <Button type="button" variant="outline" className="min-h-[44px] flex-1" disabled={busy}
              onClick={() => setPanel('none')}>Cancel</Button>
          </div>
        </div>
      )}
    </div>
  );
}
