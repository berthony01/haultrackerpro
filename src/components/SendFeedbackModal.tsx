import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { MessageSquare, CheckCircle } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import {
  FEEDBACK_CATEGORIES, FEEDBACK_ROLE_LABELS, deviceClass, inferFeedbackSource,
  newIdempotencyKey, sanitizeFeedbackPage, submitFeedback,
  type FeedbackClient, type FeedbackSource,
} from '@/lib/feedback';

interface SendFeedbackModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Preset category, e.g. 'bug' from Report a Bug. */
  initialCategory?: string;
  /** Workspace the feedback is sent from. Defaults to the current route. */
  source?: FeedbackSource;
}

export function SendFeedbackModal({ open, onOpenChange, initialCategory, source }: SendFeedbackModalProps) {
  const { user } = useAuth();
  const [category, setCategory] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [appVersion, setAppVersion] = useState('checking…');
  const idempotencyKey = useRef(newIdempotencyKey());

  const resolvedSource = useMemo<FeedbackSource>(
    () => source ?? inferFeedbackSource(typeof window !== 'undefined' ? window.location.pathname : '/'),
    [source],
  );
  const page = typeof window !== 'undefined'
    ? sanitizeFeedbackPage(window.location.pathname, window.location.search)
    : '/';
  const device = typeof navigator !== 'undefined'
    ? deviceClass(navigator.userAgent, navigator.maxTouchPoints ?? 0)
    : 'unknown';

  // Report a Bug must open with Bug already chosen, not a blank form.
  useEffect(() => {
    if (open) {
      idempotencyKey.current = newIdempotencyKey();
      if (initialCategory) setCategory(initialCategory);
      fetch('/version.json', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((v) => setAppVersion(typeof v?.sha === 'string' ? v.sha.slice(0, 12) : 'unknown'))
        .catch(() => setAppVersion('unknown'));
    }
  }, [open, initialCategory]);

  const handleSubmit = async () => {
    if (!category || !message.trim() || !user) return;
    setLoading(true);
    try {
      await submitFeedback(supabase as unknown as FeedbackClient, user.id, {
        category,
        message: message.trim(),
        source: resolvedSource,
        page,
        appVersion: appVersion === 'checking…' ? 'unknown' : appVersion,
        device,
        idempotencyKey: idempotencyKey.current,
      });
      setSubmitted(true);
      toast.success('Feedback sent! Thank you.');
      setTimeout(() => {
        onOpenChange(false);
        setSubmitted(false);
        setCategory('');
        setMessage('');
      }, 1500);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send feedback');
    } finally {
      setLoading(false);
    }
  };

  const sourceRows: [string, string][] = [
    ['Sent from', `${FEEDBACK_ROLE_LABELS[resolvedSource.role] ?? resolvedSource.role} workspace${resolvedSource.channel === 'telegram' ? ' (Telegram Mini App)' : ''}`],
    ...(resolvedSource.companyName ? [['Company', resolvedSource.companyName] as [string, string]] : []),
    ['Page (reported by your device)', page],
    ['App version (reported)', appVersion],
    ['Device (reported)', device],
    ['Reply email', user?.email ?? 'your account email'],
  ];

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) { setSubmitted(false); setCategory(''); setMessage(''); } }}>
      <DialogContent className="sm:max-w-sm sm:rounded-2xl sm:max-h-[92dvh] overflow-y-auto">
        {submitted ? (
          <div className="py-8 text-center space-y-3">
            <div className="inline-flex items-center justify-center rounded-2xl bg-success/10 p-4">
              <CheckCircle className="h-10 w-10 text-success" />
            </div>
            <p className="text-lg font-bold">Thank you!</p>
            <p className="text-sm text-muted-foreground">Your feedback has been submitted.</p>
          </div>
        ) : (
          <>
            <DialogHeader className="text-center">
              <div className="mx-auto mb-2 inline-flex items-center justify-center rounded-2xl bg-primary/10 p-4">
                <MessageSquare className="h-8 w-8 text-primary" />
              </div>
              <DialogTitle className="text-lg font-heading">Send Feedback</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Category</Label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger className="rounded-xl">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {FEEDBACK_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">Message</Label>
                <Textarea
                  value={message}
                  onChange={e => setMessage(e.target.value)}
                  placeholder="Tell us what's on your mind..."
                  className="rounded-xl min-h-[100px]"
                  maxLength={1000}
                />
                <p className="text-[11px] text-muted-foreground">
                  Screenshot attachments are not available yet. Describe what you tapped and what
                  happened. Do not include CDL numbers, passwords, or payment details.
                </p>
              </div>
              <div className="rounded-xl border border-border/60 bg-muted/30 p-3" data-testid="feedback-source-summary">
                <p className="text-xs font-semibold">Sent with your feedback, so support knows where it came from:</p>
                <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
                  {sourceRows.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3">
                      <dt className="shrink-0 font-medium">{k}</dt>
                      <dd className="min-w-0 break-all text-right">{v}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2 text-[11px] text-muted-foreground">
                  The workspace and company are checked on the server against your
                  actual access. If they cannot be verified (for example a pending
                  invitation), the feedback is stored as unknown instead of trusting
                  the label above. Page, app version, device, and web/Telegram
                  channel are reported by your device and are not verified.
                  No pay, load, or private record data is attached unless you write it above.
                </p>
              </div>
              <Button
                className="w-full h-11 rounded-xl font-bold"
                onClick={handleSubmit}
                disabled={!category || !message.trim() || loading}
              >
                {loading ? 'Sending...' : 'Submit Feedback'}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
