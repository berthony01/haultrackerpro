import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import { toast } from 'sonner';
import { FEEDBACK_ROLE_LABELS, FEEDBACK_STATUS_LABELS } from '@/lib/feedback';

export interface AdminFeedbackRow {
  id: string;
  /** Super scope only; the server omits it below super. */
  user_id?: string;
  email: string;
  response: string;
  category: string | null;
  loads_count: number;
  created_at: string;
  source_role: string | null;
  source_channel: string | null;
  source_company_name: string | null;
  source_page: string | null;
  app_version: string | null;
  device_class: string | null;
  source_verified: boolean;
  status: string;
  admin_notes: string | null;
  admin_reply: string | null;
  replied_at: string | null;
  alert_sent_at: string | null;
  digest_sent_at: string | null;
}

interface Api {
  get: (action: string, params?: Record<string, string>) => Promise<unknown>;
  post: (action: string, body: unknown) => Promise<unknown>;
}

const PAGE_SIZE = 25;

/**
 * Admin Feedback inbox: unread badge count, role/category/status filters,
 * search, cursor pagination, status + internal notes, recorded email reply,
 * and super-admin-only contact reveal. Support email remains a separate
 * public door (support@haultrackerpro.com); this queue is in-app feedback.
 */
export function AdminFeedbackPanel({
  api, isSuperAdmin, canReply, onUnreadChange,
}: {
  api: Api;
  /** Super SCOPE (not just the legacy role): gates contact reveal. */
  isSuperAdmin: boolean;
  /** Moderator+ scope: gates the reply form, matching the server. */
  canReply: boolean;
  onUnreadChange?: (count: number) => void;
}) {
  const [rows, setRows] = useState<AdminFeedbackRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [category, setCategory] = useState('all');
  const [status, setStatus] = useState('all');
  const [role, setRole] = useState('all');
  const [channel, setChannel] = useState('all');
  // Server-reported scope wins over props once the first page loads, so
  // the UI can never offer an action the server would reject.
  const [serverCanReply, setServerCanReply] = useState<boolean | null>(null);
  const [serverCanReveal, setServerCanReveal] = useState<boolean | null>(null);
  const effectiveCanReply = serverCanReply ?? canReply;
  const effectiveCanReveal = serverCanReveal ?? isSuperAdmin;
  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [cursor, setCursor] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [cursorStack, setCursorStack] = useState<(string | null)[]>([]);
  const [unread, setUnread] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notesDraft, setNotesDraft] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<{ id: string; email: string } | null>(null);
  const requestRef = useRef(0);

  const fetchPage = useCallback(async (pageCursor: string | null) => {
    const request = ++requestRef.current;
    setLoading(true);
    const params: Record<string, string> = { limit: String(PAGE_SIZE) };
    if (category !== 'all') params.category = category;
    if (status !== 'all') params.status = status;
    if (role !== 'all') params.role = role;
    if (channel !== 'all') params.channel = channel;
    if (appliedSearch) params.search = appliedSearch;
    if (pageCursor) params.cursor = pageCursor;
    try {
      const data = await api.get('list-feedback', params) as { rows?: AdminFeedbackRow[]; next_cursor?: string | null; unread_count?: number; can_reply?: boolean; can_reveal_contact?: boolean } | AdminFeedbackRow[];
      if (request !== requestRef.current) return;
      // Tolerate the pre-upgrade array shape during the deploy window.
      const list: AdminFeedbackRow[] = Array.isArray(data) ? data : (data?.rows ?? []);
      setRows(list);
      setNextCursor(Array.isArray(data) ? null : (data?.next_cursor ?? null));
      const count = Array.isArray(data)
        ? list.filter((r) => r.status === 'new').length
        : (data?.unread_count ?? 0);
      setUnread(count);
      onUnreadChange?.(count);
      if (!Array.isArray(data)) {
        if (typeof data?.can_reply === 'boolean') setServerCanReply(data.can_reply);
        if (typeof data?.can_reveal_contact === 'boolean') setServerCanReveal(data.can_reveal_contact);
      }
    } catch (e) {
      if (request === requestRef.current) {
        toast.error(e instanceof Error ? e.message : 'Failed to load feedback');
      }
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }, [api, category, status, role, channel, appliedSearch, onUnreadChange]);

  useEffect(() => {
    setCursor(null);
    setCursorStack([]);
    void fetchPage(null);
  }, [fetchPage]);

  const selected = rows.find((r) => r.id === selectedId) ?? null;

  const openRow = (row: AdminFeedbackRow) => {
    setSelectedId(row.id);
    setNotesDraft(row.admin_notes ?? '');
    setReplyDraft('');
    setRevealed(null);
    if (row.status === 'new') void changeStatus(row, 'read', true);
  };

  const patchRow = (id: string, patch: Partial<AdminFeedbackRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  async function changeStatus(row: AdminFeedbackRow, next: string, silent = false) {
    setBusy(`status-${row.id}`);
    try {
      await api.post('update-feedback', { feedback_id: row.id, status: next });
      patchRow(row.id, { status: next });
      if (row.status === 'new' && next !== 'new') {
        setUnread((c) => {
          const nextCount = Math.max(0, c - 1);
          onUnreadChange?.(nextCount);
          return nextCount;
        });
      }
      if (!silent) toast.success(`Marked ${FEEDBACK_STATUS_LABELS[next] ?? next}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Status update failed');
    } finally {
      setBusy(null);
    }
  }

  async function saveNotes(row: AdminFeedbackRow) {
    setBusy(`notes-${row.id}`);
    try {
      await api.post('update-feedback', { feedback_id: row.id, admin_notes: notesDraft });
      patchRow(row.id, { admin_notes: notesDraft });
      toast.success('Internal notes saved');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Notes save failed');
    } finally {
      setBusy(null);
    }
  }

  async function sendReply(row: AdminFeedbackRow) {
    if (!replyDraft.trim()) return;
    setBusy(`reply-${row.id}`);
    try {
      const res = await api.post('reply-feedback', {
        feedback_id: row.id,
        reply_text: replyDraft.trim(),
      });
      patchRow(row.id, {
        status: 'replied',
        admin_reply: replyDraft.trim(),
        replied_at: (res as { replied_at?: string } | null)?.replied_at ?? new Date().toISOString(),
      });
      if (row.status === 'new') {
        setUnread((c) => {
          const nextCount = Math.max(0, c - 1);
          onUnreadChange?.(nextCount);
          return nextCount;
        });
      }
      setReplyDraft('');
      toast.success('Reply emailed and recorded');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Reply failed');
    } finally {
      setBusy(null);
    }
  }

  async function revealContact(row: AdminFeedbackRow) {
    const reason = window.prompt('Reason for revealing this contact email (super admin, audited, 8+ characters):') ?? '';
    if (reason.trim().length < 8) return;
    setBusy(`reveal-${row.id}`);
    try {
      const res = await api.post('reveal-feedback-contact', { feedback_id: row.id, reason }) as { email?: string } | null;
      if (res?.email) setRevealed({ id: row.id, email: res.email });
      else toast.error('No email was returned for this feedback.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Reveal failed');
    } finally {
      setBusy(null);
    }
  }

  const filterSelect = (
    label: string,
    value: string,
    setValue: (v: string) => void,
    options: [string, string][],
  ) => (
    <Select value={value} onValueChange={setValue}>
      <SelectTrigger className="w-full max-w-[170px] min-h-11" aria-label={label}>
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        {options.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
      </SelectContent>
    </Select>
  );

  return (
    <div className="space-y-3" data-testid="admin-feedback-panel">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-black">Feedback inbox</h2>
        {unread > 0 && (
          <Badge data-testid="admin-feedback-unread">{unread} new</Badge>
        )}
        <span className="text-xs text-muted-foreground">
          In-app feedback from every workspace. Support email
          (support@haultrackerpro.com) is a separate public door.
        </span>
        <Button
          variant="outline" size="sm" className="ml-auto min-h-11"
          onClick={() => void fetchPage(cursor)} disabled={loading}
        >
          Refresh
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {filterSelect('Status', status, setStatus, [
          ['all', 'All statuses'], ['new', 'New'], ['read', 'Read'],
          ['replied', 'Replied'], ['resolved', 'Resolved'],
        ])}
        {filterSelect('Workspace role', role, setRole, [
          ['all', 'All workspaces'],
          ...Object.entries(FEEDBACK_ROLE_LABELS).map(([v, l]) => [v, l] as [string, string]),
        ])}
        {filterSelect('Channel (reported)', channel, setChannel, [
          ['all', 'All channels'], ['web', 'Web (reported)'],
          ['telegram', 'Telegram (reported)'], ['unknown', 'Unknown channel'],
        ])}
        {filterSelect('Category', category, setCategory, [
          ['all', 'All categories'], ['bug', 'Bug'], ['suggestion', 'Suggestion'],
          ['question', 'Question'], ['billing', 'Billing'], ['other', 'Other'],
          ['great', 'Great'], ['needs_improvement', 'Needs improvement'],
        ])}
        <form
          className="flex gap-2"
          onSubmit={(e) => { e.preventDefault(); setAppliedSearch(search.trim()); }}
        >
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search message, company, page"
            aria-label="Search feedback"
            className="min-h-11 w-56"
          />
          <Button type="submit" variant="outline" className="min-h-11">Search</Button>
        </form>
      </div>

      {loading ? (
        <p className="text-muted-foreground text-center py-8">Loading...</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-8">No feedback found.</p>
      ) : (
        <div className="space-y-2">
          {rows.map((row) => (
            <Card key={row.id} className={row.status === 'new' ? 'border-primary/50' : undefined}>
              <CardContent className="space-y-2 p-4">
                <button
                  type="button"
                  className="w-full text-left"
                  onClick={() => (selectedId === row.id ? setSelectedId(null) : openRow(row))}
                  aria-expanded={selectedId === row.id}
                >
                  <span className="flex flex-wrap items-center gap-2 text-xs">
                    <Badge variant={row.status === 'new' ? 'default' : 'secondary'}>
                      {FEEDBACK_STATUS_LABELS[row.status] ?? row.status}
                    </Badge>
                    <Badge variant="outline">{row.category || 'feedback'}</Badge>
                    <span className="font-semibold">
                      {FEEDBACK_ROLE_LABELS[row.source_role ?? 'unknown'] ?? row.source_role}
                      {row.source_channel === 'telegram' ? ' · Telegram (reported)' : row.source_channel === 'web' ? ' · Web (reported)' : ''}
                      {row.source_company_name ? ` · ${row.source_company_name}` : ''}
                    </span>
                    <span className="text-muted-foreground">
                      {new Date(row.created_at).toLocaleString()} · {row.email}
                    </span>
                  </span>
                  <span className="mt-1 block text-sm">{row.response}</span>
                </button>

                {selected?.id === row.id && (
                  <div className="space-y-3 border-t border-border/60 pt-3">
                    <dl className="grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                      <div>Page: {row.source_page || 'not captured (older feedback)'}</div>
                      <div>App version (reported, unverified): {row.app_version || 'unknown'}</div>
                      <div>Device (reported, unverified): {row.device_class || 'unknown'}</div>
                      <div>Role/company verified by server: {row.source_verified ? 'yes' : 'no (stored as unknown)'}</div>
                      <div>Channel (reported, unverified): {row.source_channel || 'unknown (older feedback)'}</div>
                      <div>Bug alert: {row.category === 'bug' ? (row.alert_sent_at ? 'sent' : 'not sent yet (digest covers it)') : 'n/a'}</div>
                      <div>Digest: {row.digest_sent_at ? 'included' : 'pending'}</div>
                    </dl>

                    <div className="flex flex-wrap gap-2">
                      {(row.status === 'new' ? ['read', 'resolved'] as const
                        : row.status === 'read' ? ['resolved', 'new'] as const
                        : row.status === 'replied' ? ['resolved', 'read'] as const
                        : ['read', 'new'] as const).map((next) => (
                        <Button
                          key={next} size="sm" variant="outline" className="min-h-11"
                          disabled={busy !== null || row.status === next}
                          onClick={() => void changeStatus(row, next)}
                        >
                          Mark {FEEDBACK_STATUS_LABELS[next]}
                        </Button>
                      ))}
                      {effectiveCanReveal && (
                        <Button
                          size="sm" variant="outline" className="min-h-11"
                          disabled={busy !== null}
                          onClick={() => void revealContact(row)}
                        >
                          Reveal contact (super admin)
                        </Button>
                      )}
                      {revealed?.id === row.id && (
                        <span className="self-center text-sm font-semibold">{revealed.email}</span>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">Internal notes (admin only, never shown to the user)</Label>
                      <Textarea
                        value={notesDraft}
                        onChange={(e) => setNotesDraft(e.target.value)}
                        className="min-h-[70px] rounded-xl"
                        maxLength={4000}
                      />
                      <Button
                        size="sm" variant="outline" className="min-h-11"
                        disabled={busy !== null}
                        onClick={() => void saveNotes(row)}
                      >
                        Save notes
                      </Button>
                    </div>

                    {row.admin_reply && (
                      <div className="rounded-xl border border-border/60 bg-muted/30 p-3 text-sm">
                        <p className="text-xs font-semibold">
                          Reply sent{row.replied_at ? ` ${new Date(row.replied_at).toLocaleString()}` : ''}
                        </p>
                        <p className="mt-1 whitespace-pre-wrap">{row.admin_reply}</p>
                      </div>
                    )}
                    {!effectiveCanReply ? (
                      <p className="text-xs text-muted-foreground">
                        Replying by email needs moderator admin scope. You can read,
                        set status, and save internal notes with support scope.
                      </p>
                    ) : (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        Reply by email (recorded here; follow-ups go to support@haultrackerpro.com)
                      </Label>
                      <Textarea
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder="Write the reply the user will receive by email..."
                        className="min-h-[80px] rounded-xl"
                        maxLength={2000}
                      />
                      <Button
                        size="sm" className="min-h-11"
                        disabled={busy !== null || !replyDraft.trim()}
                        onClick={() => void sendReply(row)}
                      >
                        {busy === `reply-${row.id}` ? 'Sending...' : 'Send reply email'}
                      </Button>
                    </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <Button
          variant="outline" className="min-h-11"
          disabled={loading || cursorStack.length === 0}
          onClick={() => {
            const prev = cursorStack[cursorStack.length - 1] ?? null;
            setCursorStack((s) => s.slice(0, -1));
            setCursor(prev);
            void fetchPage(prev);
          }}
        >
          Previous
        </Button>
        <Button
          variant="outline" className="min-h-11"
          disabled={loading || !nextCursor}
          onClick={() => {
            if (!nextCursor) return;
            setCursorStack((s) => [...s, cursor]);
            setCursor(nextCursor);
            void fetchPage(nextCursor);
          }}
        >
          Next
        </Button>
        <span className="text-xs text-muted-foreground">{rows.length} shown</span>
      </div>
    </div>
  );
}
