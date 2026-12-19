import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Briefcase,
  FileText,
  History,
  Loader2,
  MessageSquare,
  Phone,
  PhoneOff,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { STATUS_BADGE_CLASS, STATUS_LABEL } from '@/lib/opportunities/applicationStatus';
import { isMiniAppLocation, readMiniAppRuntime } from '@/lib/telegramMiniApp';

/**
 * Driver relationship timeline for one recruiter workspace + driver pair.
 *
 * Data comes only from the `recruiter_driver_timeline` RPC, which is the
 * consent gate: a phone number is present in the payload only when the
 * driver released it (contact_sharing_consent) for that application, and
 * `allow_calls` carries the driver's own call opt-out. The Call button is
 * rendered only when a released number exists AND calls are allowed, and a
 * tap first records the attempt through `log_recruiter_contact_attempt`
 * (which re-checks consent server-side) before any tel: navigation.
 */

export interface TimelineApplication {
  id: string;
  status: string;
  submitted_at: string | null;
  opportunity_title: string | null;
  follow_up_at: string | null;
  decline_reason: string | null;
  phone_released: boolean;
  phone: string | null;
  preferred_contact_method: string | null;
}

export interface TimelineContract {
  id: string;
  status: string;
  title: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface TimelineConversation {
  id: string;
  status: string | null;
  updated_at: string | null;
  last_message_at: string | null;
}

export interface TimelineContactAttempt {
  kind: string;
  channel: string | null;
  created_at: string | null;
}

export interface DriverTimeline {
  applications: TimelineApplication[];
  contracts: TimelineContract[];
  conversations: TimelineConversation[];
  contact_attempts: TimelineContactAttempt[];
  allow_calls: boolean;
  preferred_call_times: string | null;
}

interface Props {
  recruiterId: string;
  driverUserId: string;
  /** The application this card was opened from; used to anchor stage + call logging. */
  applicationId?: string;
  driverName?: string | null;
  /** Link to the existing conversation thread, when one exists. */
  conversationHref?: string | null;
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

export function normalizeTimeline(raw: unknown): DriverTimeline {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    applications: asArray<TimelineApplication>(r.applications),
    contracts: asArray<TimelineContract>(r.contracts),
    conversations: asArray<TimelineConversation>(r.conversations),
    contact_attempts: asArray<TimelineContactAttempt>(r.contact_attempts),
    // No preference row means calls allowed (matches the DB default).
    allow_calls: r.allow_calls !== false,
    preferred_call_times:
      typeof r.preferred_call_times === 'string' && r.preferred_call_times.trim()
        ? r.preferred_call_times.trim()
        : null,
  };
}

/** The application a Call tap may use: released number + calls allowed. */
export function callableApplication(
  timeline: DriverTimeline,
  preferredApplicationId?: string,
): TimelineApplication | null {
  if (!timeline.allow_calls) return null;
  const released = timeline.applications.filter((a) => a.phone_released && a.phone?.trim());
  if (!released.length) return null;
  return released.find((a) => a.id === preferredApplicationId) ?? released[0];
}

export interface RelationshipSummary {
  stage: string;
  verdict: string;
  nextAction: string;
}

/** Plain top-line read of where this relationship stands. */
export function deriveRelationshipSummary(
  timeline: DriverTimeline,
  applicationId?: string,
): RelationshipSummary {
  const current =
    timeline.applications.find((a) => a.id === applicationId) ?? timeline.applications[0] ?? null;
  const signed = timeline.contracts.some((c) => c.status === 'signed');
  const callable = callableApplication(timeline, applicationId);

  if (!current) {
    return {
      stage: 'No application yet',
      verdict: 'No applications from this driver to your workspace yet.',
      nextAction: 'Nothing to do until the driver applies or requests info.',
    };
  }

  const stage = STATUS_LABEL[current.status] ?? current.status;

  if (current.status === 'hired') {
    return {
      stage,
      verdict: signed ? 'Hired, with a signed contract on file.' : 'Hired.',
      nextAction: timeline.allow_calls
        ? 'Keep onboarding and dispatch moving.'
        : 'Keep onboarding moving in-app. This driver opted out of calls.',
    };
  }
  if (current.status === 'rejected' || current.status === 'withdrawn') {
    return {
      stage,
      verdict:
        current.status === 'withdrawn'
          ? 'The driver withdrew this application.'
          : 'This application was closed as not a fit.',
      nextAction: 'No outreach on this application. If the driver applies again, it will show here.',
    };
  }
  if (signed) {
    return {
      stage,
      verdict: 'Contract signed. This driver is past the paperwork stage.',
      nextAction: 'Move to onboarding and confirm the start plan.',
    };
  }
  if (current.follow_up_at) {
    const due = new Date(current.follow_up_at).getTime() <= Date.now();
    return {
      stage,
      verdict: due
        ? `Follow-up was due ${fmtDate(current.follow_up_at)}.`
        : `Follow-up is set for ${fmtDate(current.follow_up_at)}.`,
      nextAction: !timeline.allow_calls
        ? 'Follow up by in-app message. This driver opted out of calls.'
        : callable
          ? 'Follow up by phone or in-app message, inside the driver\u2019s preferred call times.'
          : 'Follow up by in-app message. The driver has not released a phone number.',
    };
  }
  if (!timeline.allow_calls) {
    return {
      stage,
      verdict: 'This driver opted out of phone calls.',
      nextAction: 'Use in-app messaging only. Do not call, even if a number was released earlier.',
    };
  }
  if (callable) {
    return {
      stage,
      verdict: 'The driver released their number and allows calls.',
      nextAction: timeline.preferred_call_times
        ? `Call inside the preferred window: ${timeline.preferred_call_times}.`
        : 'You can call, or message in-app first.',
    };
  }
  return {
    stage,
    verdict: 'The driver has not released a phone number to you.',
    nextAction: 'Message in-app, or request contact and wait for the driver to approve.',
  };
}

function fmtDate(d?: string | null): string {
  if (!d) return '\u2014';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '\u2014';
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtDateTime(d?: string | null): string {
  if (!d) return '\u2014';
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return '\u2014';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function humanize(value?: string | null): string {
  if (!value) return '\u2014';
  return value
    .split(/[_\s]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join(' ');
}

const PREFERRED_CONTACT_LABELS: Record<string, string> = {
  in_app: 'In-app message',
  email: 'Email',
  phone: 'Phone',
  sms: 'SMS',
};

function preferredContactLabel(value?: string | null): string {
  if (!value) return 'Not set';
  return PREFERRED_CONTACT_LABELS[value.toLowerCase()] ?? humanize(value);
}

function detectChannel(): 'web' | 'mini_app' {
  if (typeof window === 'undefined') return 'web';
  return readMiniAppRuntime()?.initData ||
    isMiniAppLocation(window.location.pathname, window.location.search)
    ? 'mini_app'
    : 'web';
}

export function DriverRelationshipTimeline({
  recruiterId,
  driverUserId,
  applicationId,
  driverName,
  conversationHref,
}: Props) {
  const queryClient = useQueryClient();
  const [calling, setCalling] = useState(false);

  const query = useQuery({
    queryKey: ['recruiter-driver-timeline', recruiterId, driverUserId],
    enabled: Boolean(recruiterId && driverUserId),
    staleTime: 30_000,
    queryFn: async (): Promise<DriverTimeline> => {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await (supabase as any).rpc('recruiter_driver_timeline', {
        _recruiter_id: recruiterId,
        _driver_user_id: driverUserId,
      });
      if (error) throw error;
      return normalizeTimeline(data);
    },
  });

  const timeline = query.data;
  const summary = useMemo(
    () => (timeline ? deriveRelationshipSummary(timeline, applicationId) : null),
    [timeline, applicationId],
  );
  const callable = timeline ? callableApplication(timeline, applicationId) : null;
  const currentApplication = timeline
    ? (timeline.applications.find((a) => a.id === applicationId) ?? timeline.applications[0] ?? null)
    : null;

  const handleCall = async () => {
    if (!callable?.phone || calling) return;
    setCalling(true);
    try {
      // Audit first: the RPC re-checks released-number consent and the
      // driver's allow-calls preference. Only dial when it records true.
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await (supabase as any).rpc('log_recruiter_contact_attempt', {
        _recruiter_id: recruiterId,
        _application_id: callable.id,
        _kind: 'call',
        _channel: detectChannel(),
      });
      if (error || data !== true) {
        toast.error('Call not placed', {
          description:
            'The driver\u2019s contact permission may have changed. Refreshing this timeline.',
        });
        void queryClient.invalidateQueries({
          queryKey: ['recruiter-driver-timeline', recruiterId, driverUserId],
        });
        return;
      }
      const digits = callable.phone.replace(/[^\d+]/g, '');
      window.location.href = `tel:${digits}`;
      void queryClient.invalidateQueries({
        queryKey: ['recruiter-driver-timeline', recruiterId, driverUserId],
      });
    } catch {
      toast.error('Call not placed', {
        description: 'We could not record the call attempt, so the number was not dialed.',
      });
    } finally {
      setCalling(false);
    }
  };

  if (!recruiterId || !driverUserId) return null;

  if (query.isLoading) {
    return (
      <div className="space-y-2" data-testid="driver-relationship-timeline-loading">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }

  if (query.isError || !timeline || !summary) {
    return (
      <div
        className="rounded-lg border border-border/60 bg-muted/20 p-3 text-sm"
        data-testid="driver-relationship-timeline-error"
      >
        <p className="font-semibold text-foreground">Relationship history could not load.</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Nothing here changes the application above. Try again in a moment.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-2 min-h-11"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          <RefreshCw className="h-4 w-4" /> Retry
        </Button>
      </div>
    );
  }

  const isEmpty =
    timeline.applications.length === 0 &&
    timeline.contracts.length === 0 &&
    timeline.conversations.length === 0 &&
    timeline.contact_attempts.length === 0;
  const recentAttempts = timeline.contact_attempts.slice(0, 8);

  return (
    <section
      className="min-w-0 space-y-3"
      data-testid="driver-relationship-timeline"
      aria-label={`Relationship timeline${driverName ? ` for ${driverName}` : ''}`}
    >
      {/* Verdict first: stage, plain read, next action, then the two contact doors. */}
      <div className="rounded-xl border border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2">
          <History className="h-4 w-4 shrink-0 text-primary" />
          <h4 className="text-sm font-bold text-foreground">Relationship timeline</h4>
          <Badge
            variant="outline"
            className={
              currentApplication
                ? (STATUS_BADGE_CLASS[currentApplication.status] ??
                  'bg-muted text-foreground border-border')
                : 'bg-muted text-foreground border-border'
            }
          >
            {summary.stage}
          </Badge>
        </div>
        <p className="mt-2 break-words text-sm font-semibold text-foreground">{summary.verdict}</p>
        <p className="mt-0.5 break-words text-xs text-muted-foreground">
          <span className="font-semibold text-foreground/80">Next:</span> {summary.nextAction}
        </p>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {callable?.phone && (
            <Button
              size="sm"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => void handleCall()}
              disabled={calling}
              data-testid="driver-timeline-call"
            >
              {calling ? <Loader2 className="h-4 w-4 animate-spin" /> : <Phone className="h-4 w-4" />}
              {calling ? 'Checking permission\u2026' : `Call ${callable.phone}`}
            </Button>
          )}
          {conversationHref ? (
            <Button asChild variant="outline" size="sm" className="min-h-11 w-full sm:w-auto">
              <Link to={conversationHref}>
                <MessageSquare className="h-4 w-4" /> Message
              </Link>
            </Button>
          ) : (
            <p className="flex min-h-11 items-center gap-2 text-xs text-muted-foreground">
              <MessageSquare className="h-4 w-4 shrink-0" />
              No conversation thread yet. Messaging opens once the driver replies in-app.
            </p>
          )}
        </div>
        {!timeline.allow_calls && (
          <p className="mt-2 flex items-start gap-1.5 text-xs font-semibold text-amber-500">
            <PhoneOff className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Calls are off for this driver. In-app message only.
          </p>
        )}
      </div>

      {timeline.applications.length > 1 && (
        <p
          className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-medium text-foreground"
          data-testid="driver-timeline-duplicate-warning"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
          <span className="min-w-0 break-words">
            This driver has {timeline.applications.length} applications with your workspace. Check
            the list below before reaching out, so you do not double-contact them.
          </span>
        </p>
      )}

      {isEmpty ? (
        <p className="rounded-lg border border-dashed border-border/60 bg-muted/20 p-3 text-xs text-muted-foreground">
          No relationship history yet for this driver.
        </p>
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
          <TimelineSection icon={Briefcase} title={`Applications (${timeline.applications.length})`}>
            {timeline.applications.length === 0 ? (
              <EmptyLine text="No applications." />
            ) : (
              timeline.applications.map((a) => (
                <div
                  key={a.id}
                  className={`min-w-0 rounded-lg border p-2.5 ${
                    a.id === applicationId
                      ? 'border-primary/40 bg-primary/5'
                      : 'border-border/60 bg-muted/20'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 break-words text-sm font-semibold text-foreground">
                      {a.opportunity_title || 'Opportunity'}
                    </p>
                    <Badge
                      variant="outline"
                      className={
                        STATUS_BADGE_CLASS[a.status] ?? 'bg-muted text-foreground border-border'
                      }
                    >
                      {STATUS_LABEL[a.status] ?? humanize(a.status)}
                    </Badge>
                  </div>
                  <dl className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                    <Row label="Submitted" value={fmtDate(a.submitted_at)} />
                    {a.follow_up_at && <Row label="Follow up" value={fmtDate(a.follow_up_at)} />}
                    {a.decline_reason && (
                      <Row label="Decline reason" value={a.decline_reason} wrap />
                    )}
                    <Row
                      label="Preferred contact"
                      value={preferredContactLabel(a.preferred_contact_method)}
                    />
                    <Row
                      label="Phone"
                      value={
                        a.phone_released && a.phone
                          ? timeline.allow_calls
                            ? `Released: ${a.phone}`
                            : 'Released, but calls are off'
                          : 'Not released'
                      }
                    />
                  </dl>
                </div>
              ))
            )}
          </TimelineSection>

          <TimelineSection icon={FileText} title={`Contracts (${timeline.contracts.length})`}>
            {timeline.contracts.length === 0 ? (
              <EmptyLine text="No contracts yet." />
            ) : (
              timeline.contracts.map((c) => (
                <div key={c.id} className="min-w-0 rounded-lg border border-border/60 bg-muted/20 p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 break-words text-sm font-semibold text-foreground">
                      {c.title || 'Contract'}
                    </p>
                    {/* Signed is claimed only for the exact signed status. */}
                    {c.status === 'signed' ? (
                      <Badge
                        variant="outline"
                        className="border-green-500/40 bg-green-500/10 text-green-400"
                      >
                        Signed
                      </Badge>
                    ) : (
                      <Badge variant="outline" className="bg-muted text-foreground border-border">
                        {humanize(c.status)}
                      </Badge>
                    )}
                  </div>
                  <dl className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                    <Row label="Created" value={fmtDate(c.created_at)} />
                    <Row label="Updated" value={fmtDate(c.updated_at)} />
                  </dl>
                </div>
              ))
            )}
          </TimelineSection>

          <TimelineSection
            icon={MessageSquare}
            title={`Conversations (${timeline.conversations.length})`}
          >
            {timeline.conversations.length === 0 ? (
              <EmptyLine text="No conversation threads yet." />
            ) : (
              timeline.conversations.map((t) => (
                <div key={t.id} className="min-w-0 rounded-lg border border-border/60 bg-muted/20 p-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="min-w-0 flex-1 text-sm font-semibold text-foreground">
                      In-app conversation
                    </p>
                    <Badge variant="outline" className="bg-muted text-foreground border-border">
                      {humanize(t.status)}
                    </Badge>
                  </div>
                  <dl className="mt-1.5 space-y-0.5 text-xs text-muted-foreground">
                    <Row label="Last message" value={fmtDateTime(t.last_message_at)} />
                    <Row label="Updated" value={fmtDateTime(t.updated_at)} />
                  </dl>
                </div>
              ))
            )}
          </TimelineSection>

          <TimelineSection
            icon={Phone}
            title={`Recent contact attempts (${timeline.contact_attempts.length})`}
          >
            {recentAttempts.length === 0 ? (
              <EmptyLine text="No calls or messages logged yet." />
            ) : (
              <ul className="space-y-1.5">
                {recentAttempts.map((attempt, i) => (
                  <li
                    key={`${attempt.created_at ?? 'attempt'}-${i}`}
                    className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-border/60 bg-muted/20 px-2.5 py-2 text-xs"
                  >
                    <span className="font-semibold text-foreground">{humanize(attempt.kind)}</span>
                    <span className="text-muted-foreground">
                      via {attempt.channel === 'mini_app' ? 'Mini App' : humanize(attempt.channel)}
                    </span>
                    <span className="ml-auto text-muted-foreground">
                      {fmtDateTime(attempt.created_at)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </TimelineSection>
        </div>
      )}

      {/* Driver's own contact preferences, same weight as every other section. */}
      <TimelineSection icon={ShieldCheck} title="Driver contact preferences">
        <dl className="space-y-1 text-xs text-muted-foreground">
          <Row
            label="Preferred contact"
            value={preferredContactLabel(currentApplication?.preferred_contact_method)}
          />
          <Row
            label="Phone calls"
            value={timeline.allow_calls ? 'Allowed, if the number was released' : 'Opted out'}
          />
          <Row label="Preferred call times" value={timeline.preferred_call_times ?? 'Not set'} wrap />
        </dl>
      </TimelineSection>
    </section>
  );
}

function TimelineSection({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Briefcase;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-border/60 bg-card/40 p-3">
      <h5 className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3.5 w-3.5 shrink-0" />
        <span className="min-w-0 break-words">{title}</span>
      </h5>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

function Row({ label, value, wrap }: { label: string; value: string; wrap?: boolean }) {
  return (
    <div className="flex min-w-0 gap-2">
      <dt className="shrink-0 font-semibold text-foreground/70">{label}:</dt>
      <dd className={`min-w-0 ${wrap ? 'break-words' : 'truncate'}`}>{value}</dd>
    </div>
  );
}

function EmptyLine({ text }: { text: string }) {
  return <p className="text-xs text-muted-foreground">{text}</p>;
}
