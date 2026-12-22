/** Locked Batch A (Dec 18): driver Mini App. Tabs Today / Loads / Money /
 * More. Own data only: every query is scoped to the signed-in driver by the
 * existing hooks and RLS. Group cards never carry private money. */
import { Suspense, useMemo, useState } from 'react';
import { lazyWithRetry } from '@/lib/lazyWithRetry';
import { BriefcaseBusiness, CalendarDays, DollarSign, Home, ListChecks, MessageSquare, MoreHorizontal, Plus, ShieldCheck, Truck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/hooks/useAuth';
import { useLoads, type Load } from '@/hooks/useLoads';
import { useExpenses, EXPENSE_CATEGORIES } from '@/hooks/useExpenses';
import {
  driverMoneySummary, driverNextStatus, driverStatusLabel, loadAgreedPay,
  loadMiles, loadRpm, nextDriverLoad, splitDriverLoads,
} from '@/lib/driverMiniApp';
import { DRIVER_PRIVACY_LINE, openMiniAppWebsite, type DriverMiniAppView, type MiniAppView } from '@/lib/telegramMiniApp';
import { MiniAppNotice } from './MiniAppNotice';
import { DriverConversationInbox } from '@/components/conversations/DriverConversationInbox';
import { useConversationUnreadTotal } from '@/hooks/conversations/useConversations';
import { DRIVER_INBOX_PRIVACY_COPY, unreadBadgeLabel } from '@/lib/lockedBatchD';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { detentionAmount } from '@/lib/dispatchOps';
import { LIFECYCLE_LABEL, LIFECYCLE_NEXT, stageOf } from '@/lib/loadLifecycle';
import { FeedbackButton } from '@/components/FeedbackButton';

const OpportunitiesPage = lazyWithRetry(() => import('@/components/opportunities/OpportunitiesPage').then(m => ({ default: m.OpportunitiesPage })), 'OpportunitiesPage');
const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;

const money = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function LoadCard({ load, onStatus, busy, onRespond, onCapture, onAdvance }: {
  load: Load; onStatus: (load: Load) => void; busy: boolean;
  onRespond?: (load: Load, accept: boolean) => void;
  onCapture?: (load: Load, minutes: number, amount: number) => void;
  onAdvance?: (load: Load, action: string) => void;
}) {
  const [detMinutes, setDetMinutes] = useState('');
  const awaiting = load.status === 'pending' && load.carrier_driver_relationship_id
    && (load.driver_response_status ?? 'pending') === 'pending';
  const declined = load.driver_response_status === 'declined';
  const next = driverNextStatus(load.status);
  const rpm = loadRpm(load);
  return <article className="rounded-2xl border border-border/60 bg-card p-4">
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="break-words font-bold">{load.pickup_location} to {load.dropoff_location}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {load.load_reference ? `${load.load_reference} · ` : ''}Pickup {load.load_date}
          {load.dispatch_company_name ? ` · ${load.dispatch_company_name}` : ''}
        </p>
      </div>
      <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1 text-[11px] font-semibold text-primary">{LIFECYCLE_LABEL[stageOf(load)]}</span>
    </div>
    <p className="mt-3 text-sm text-muted-foreground">
      Agreed pay <span className="font-semibold text-foreground">{money(loadAgreedPay(load))}</span>
      {' · '}{loadMiles(load).toLocaleString()} mi{rpm !== null ? ` · $${rpm.toFixed(2)}/mi` : ''}
    </p>
    {declined && <p className="mt-3 text-sm font-semibold">You declined this load. Dispatch sees it in the exceptions queue.</p>}
    {awaiting && onRespond && <div className="mt-3 space-y-2">
      <p className="text-sm font-semibold">Dispatch assigned this load. Accept or decline so they can plan.</p>
      <div className="grid grid-cols-2 gap-3">
        <Button variant="outline" className="min-h-11" disabled={busy} onClick={() => onRespond(load, false)}>Decline</Button>
        <Button className="min-h-11" disabled={busy} onClick={() => onRespond(load, true)}>Accept load</Button>
      </div>
    </div>}
    {!awaiting && !declined && LIFECYCLE_NEXT[stageOf(load)] && onAdvance && (
      <Button className="mt-3 min-h-11 w-full" disabled={busy}
        onClick={() => onAdvance(load, LIFECYCLE_NEXT[stageOf(load)]!.action)}>
        {LIFECYCLE_NEXT[stageOf(load)]!.label}
      </Button>)}
    {!awaiting && !declined && !LIFECYCLE_NEXT[stageOf(load)] && next && <Button className="mt-3 min-h-11 w-full" disabled={busy} onClick={() => onStatus(load)}>
      {next === 'en_route' ? 'Start load' : 'Mark delivered'}
    </Button>}
    {stageOf(load) === 'delivered' && <p className="mt-2 text-xs text-muted-foreground">
      Or drop the POD picture in your driver Telegram group and the bot files it to this load.</p>}
    {load.carrier_driver_relationship_id && onCapture && load.status !== 'cancelled' && <div className="mt-3 flex items-end gap-2">
      <div className="min-w-0 flex-1"><Label htmlFor={`det-${load.id}`}>Detention minutes waited</Label>
        <Input id={`det-${load.id}`} inputMode="numeric" value={detMinutes}
          onChange={e => setDetMinutes(e.target.value)} placeholder="240" /></div>
      <Button variant="outline" className="min-h-11 shrink-0" disabled={busy || !(Number(detMinutes) > 0)}
        onClick={() => onCapture(load, Number(detMinutes), detentionAmount(Number(detMinutes), 120, 25))}>
        Capture detention</Button>
    </div>}
    {load.carrier_driver_relationship_id && <p className="mt-1 text-xs text-muted-foreground">
      Detention estimate uses 2 free hours at $25/hr. Dispatch approves the final amount.</p>}
    {(load.status === 'completed' || stageOf(load) === 'delivered' || stageOf(load) === 'pod_uploaded') && <FacilityMemory load={load} />}
  </article>;
}

const FACILITY_TAGS = [
  ['parking','Parking'],['no_parking','No parking'],['restroom','Restroom'],
  ['long_wait','Long wait'],['rude_staff','Rude staff'],['safety_concern','Safety concern'],
  ['hard_checkin','Hard check-in'],['good_experience','Good experience'],
] as const;
function FacilityMemory({ load }: { load: Load }) {
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState<number | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [dont, setDont] = useState(false);
  const [msg, setMsg] = useState('');
  if (!open) return <Button variant="outline" className="mt-3 min-h-11 w-full" onClick={() => setOpen(true)}>
    Rate this facility (optional)</Button>;
  const save = async () => {
    const r = await rpc('driver_save_facility_memory', { _load_id: load.id, _rating: rating, _tags: tags, _note: note || null, _dont_send_again: dont });
    setMsg(r.error ? 'Could not save. Try again.' : 'Saved. Your company sees this warning before booking you there again. Not public.');
  };
  return <div className="mt-3 space-y-3 rounded-xl border border-border/60 p-3">
    <p className="text-sm font-bold">Facility memory: {load.dropoff_location}</p>
    <p className="text-xs text-muted-foreground">Optional, no cutoff. Company-private, verified visit. Come back later any time.</p>
    <div className="flex gap-1" role="group" aria-label="Rating">{[1,2,3,4,5].map(n =>
      <Button key={n} type="button" size="sm" className="min-h-11 flex-1" variant={rating===n?'default':'outline'} aria-pressed={rating===n} onClick={() => setRating(n)}>{n}★</Button>)}</div>
    <div className="flex flex-wrap gap-2">{FACILITY_TAGS.map(([k,label]) =>
      <Button key={k} type="button" size="sm" className="min-h-11" variant={tags.includes(k)?'default':'outline'} aria-pressed={tags.includes(k)}
        onClick={() => setTags(tags.includes(k) ? tags.filter(t=>t!==k) : [...tags,k])}>{label}</Button>)}</div>
    <Input aria-label="Facility note" maxLength={500} value={note} onChange={e=>setNote(e.target.value)} placeholder="Note (optional)" />
    <Button type="button" variant={dont?'default':'outline'} className="min-h-11 w-full" aria-pressed={dont} onClick={() => setDont(!dont)}>
      {dont ? '✓ ' : ''}Don’t send me here again</Button>
    {msg && <p role="status" className="text-sm">{msg}</p>}
    <Button className="min-h-11 w-full" onClick={() => { void save(); }}>Save facility memory</Button>
  </div>;
}

function ExpenseQuickAdd({ linkedLoadId }: { linkedLoadId: string | null }) {
  const { addExpense } = useExpenses();
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>('Fuel');
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const submit = async () => {
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) { setFeedback('Enter an amount above $0.'); return; }
    try {
      await addExpense.mutateAsync({
        expense_date: todayLocal(), category, amount: Math.round(value * 100) / 100,
        linked_load_id: linkedLoadId, notes: note.trim() || null, expense_type: 'variable',
      });
      setAmount(''); setNote(''); setFeedback('Expense saved to your private records.');
    } catch { setFeedback('Expense could not be saved. Try again.'); }
  };
  return <section className="rounded-2xl border border-border/60 bg-card p-4" aria-label="Add expense">
    <p className="font-bold">Add expense</p>
    <p className="mt-1 text-xs text-muted-foreground">Private to you. It never posts to the group.</p>
    <div className="mt-3 grid grid-cols-2 gap-3">
      <div><Label htmlFor="driver-expense-amount">Amount ($)</Label>
        <Input id="driver-expense-amount" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" /></div>
      <div><Label htmlFor="driver-expense-category">Category</Label>
        <select id="driver-expense-category" className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm" value={category} onChange={e => setCategory(e.target.value)}>
          {EXPENSE_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
        </select></div>
    </div>
    <div className="mt-3"><Label htmlFor="driver-expense-note">Note (optional)</Label>
      <Input id="driver-expense-note" value={note} onChange={e => setNote(e.target.value)} placeholder="Fuel stop, toll, scale" /></div>
    {feedback && <p role="status" className="mt-3 text-sm">{feedback}</p>}
    <Button className="mt-3 min-h-11 w-full" disabled={addExpense.isPending} onClick={() => { void submit(); }}>
      <Plus className="mr-2 h-4 w-4" />{addExpense.isPending ? 'Saving…' : 'Save expense'}
    </Button>
  </section>;
}

export function DriverMiniAppWorkspace({ view, navigate, thread = null, onSelectThread }: {
  view: DriverMiniAppView;
  navigate: (view: MiniAppView) => void;
  thread?: string | null;
  onSelectThread?: (id: string | null) => void;
}) {
  const inboxUnread = useConversationUnreadTotal('driver', true);
  const [localThread, setLocalThread] = useState<string | null>(null);
  const selectedThread = onSelectThread ? thread : localThread;
  const selectThread = onSelectThread ?? setLocalThread;
  const { user } = useAuth();
  const { loads, isLoading, error, updateLoad } = useLoads(undefined, undefined, { watchDispatch: true });
  const { expenses, isLoading: expensesLoading } = useExpenses();
  const [confirm, setConfirm] = useState<Load | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const next = useMemo(() => nextDriverLoad(loads), [loads]);
  const split = useMemo(() => splitDriverLoads(loads), [loads]);
  const summary = useMemo(() => driverMoneySummary(loads, expenses, todayLocal()), [loads, expenses]);

  const applyStatus = async (load: Load) => {
    const target = driverNextStatus(load.status);
    if (!target) return;
    try {
      await updateLoad.mutateAsync({ id: load.id, data: { status: target }, expectedStatus: load.status });
      setFeedback(target === 'en_route' ? 'Load started. Drive safe.' : 'Delivered. Nice work.');
    } catch { setFeedback('That status could not be saved. The load may have changed; reopen it and try again.'); }
    setConfirm(null);
  };

  const respond = async (load: Load, accept: boolean) => {
    const result = await rpc('driver_respond_to_load', { _load_id: load.id, _accept: accept, _note: null });
    setFeedback(result.error
      ? 'That response was not confirmed. The load may have changed; reopen it and try again.'
      : accept ? 'Load accepted. Dispatch can see it on the board.' : 'Load declined. Dispatch sees it in the exceptions queue.');
  };
  const advance = async (load: Load, action: string) => {
    const result = await rpc('driver_advance_lifecycle', { _load_id: load.id, _action: action });
    setFeedback(result.error
      ? 'That step was not confirmed. The load may have changed; reopen it and try again.'
      : 'Status updated. Dispatch and the group card see the same load.');
  };
  const captureDetention = async (load: Load, minutes: number, amount: number) => {
    const result = await rpc('capture_load_accessorial', {
      _recruiter_id: null, _load_id: load.id, _kind: 'detention',
      _minutes: minutes, _amount: amount, _note: 'Captured by driver in Mini App',
    });
    setFeedback(result.error
      ? 'Detention capture was not confirmed. Try again.'
      : 'Detention captured for dispatcher review. It is not approved pay yet.');
  };

  const tabs: { view: Exclude<DriverMiniAppView, 'inbox'>; label: string; Icon: typeof Home }[] = [
    { view: 'today', label: 'Today', Icon: Home },
    { view: 'loads', label: 'Loads', Icon: ListChecks },
    { view: 'money', label: 'Money', Icon: DollarSign },
    { view: 'more', label: 'More', Icon: MoreHorizontal },
  ];

  let content: React.ReactNode;
  // Inbox and Find Work do not depend on loads/expenses: a bot alert's
  // Open Inbox button must reach the message even if loads fail to load.
  if (view === 'inbox') content = <div className="space-y-4">
    <div><h1 className="text-2xl font-bold">Inbox</h1>
      <p className="mt-1 text-sm text-muted-foreground">{DRIVER_INBOX_PRIVACY_COPY}</p></div>
    <DriverConversationInbox selectedThreadId={selectedThread} onSelectedThreadChange={selectThread} />
  </div>;
  else if (view === 'jobs') content = <div className="space-y-4">
    <div><h1 className="text-2xl font-bold">Find Work</h1>
      <p className="mt-1 text-sm text-muted-foreground">The same published opportunities as the website. Review pay and terms before you apply.</p></div>
    <Suspense fallback={<MiniAppNotice title="Loading jobs…" />}><OpportunitiesPage onUpgrade={() => openMiniAppWebsite('jobs')} /></Suspense>
  </div>;
  else if (view !== 'more' && (isLoading || expensesLoading)) content = <MiniAppNotice title="Loading your loads…" />;
  else if (view !== 'more' && error) content = <MiniAppNotice title="Your loads could not be loaded">Check your connection and reopen the Mini App.</MiniAppNotice>;
  else if (view === 'today') content = <div className="space-y-4">
    <div><h1 className="text-2xl font-bold">Today</h1>
      <p className="mt-1 text-sm text-muted-foreground">Your next load and one-tap status.</p></div>
    {next ? <LoadCard load={next} busy={updateLoad.isPending} onStatus={setConfirm} onRespond={(l, a) => void respond(l, a)} onCapture={(l, m, amt) => void captureDetention(l, m, amt)} onAdvance={(l, a) => void advance(l, a)} />
      : <MiniAppNotice title="No load assigned right now">When dispatch assigns a load, it appears here and on your board. No double entry.</MiniAppNotice>}
    <Button variant="outline" className="min-h-12 w-full justify-between" onClick={() => navigate('inbox')}>
      <span className="flex items-center gap-2"><MessageSquare className="h-4 w-4" aria-hidden="true" />Inbox</span>
      {unreadBadgeLabel(inboxUnread) && <Badge data-testid="driver-miniapp-inbox-unread">{unreadBadgeLabel(inboxUnread)} unread</Badge>}
    </Button>
    <ExpenseQuickAdd linkedLoadId={next?.id ?? null} />
  </div>;
  else if (view === 'loads') content = <div className="space-y-5">
    <div><h1 className="text-2xl font-bold">Loads</h1>
      <p className="mt-1 text-sm text-muted-foreground">Assigned, on the road and history. Agreed pay, miles and rate per mile.</p></div>
    {([['Assigned', split.assigned], ['On the road', split.active], ['History', split.history]] as const).map(([label, list]) =>
      <section key={label} className="space-y-3" aria-label={label}>
        <h2 className="text-sm font-bold uppercase tracking-wide text-muted-foreground">{label} ({list.length})</h2>
        {list.length === 0 ? <p className="text-sm text-muted-foreground">Nothing here yet.</p>
          : list.map(load => <LoadCard key={load.id} load={load} busy={updateLoad.isPending} onStatus={setConfirm} onRespond={(l, a) => void respond(l, a)} onCapture={(l, m, amt) => void captureDetention(l, m, amt)} onAdvance={(l, a) => void advance(l, a)} />)}
      </section>)}
  </div>;
  else if (view === 'money') content = <div className="space-y-4">
    <div><h1 className="text-2xl font-bold">Money</h1>
      <p className="mt-1 text-sm text-muted-foreground">This week, from your own records only.</p></div>
    <div className="grid grid-cols-2 gap-3">
      {([['Week gross', summary.weekGross], ['Week expenses', summary.weekExpenses], ['Week net', summary.weekNet], ['Settlement pending', summary.settlementPending]] as const)
        .map(([label, value]) => <div key={label} className="rounded-2xl border border-border/60 bg-card p-4">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="mt-1 text-xl font-extrabold">{money(value)}</p>
          {label === 'Settlement pending' && <p className="mt-1 text-xs text-muted-foreground">{summary.settlementPendingCount} delivered load{summary.settlementPendingCount === 1 ? '' : 's'} not marked paid</p>}
        </div>)}
    </div>
    <p className="flex gap-2 text-xs text-muted-foreground"><ShieldCheck className="h-4 w-4 shrink-0" />{DRIVER_PRIVACY_LINE}</p>
  </div>;
  else content = <div className="space-y-4">
    <div><h1 className="text-2xl font-bold">More</h1>
      <p className="mt-1 break-all text-sm text-muted-foreground">{user?.email ?? 'HaulTracker account'}</p></div>
    <div className="rounded-2xl border border-border/60 bg-card p-4">
      <p className="flex items-center gap-2 font-bold"><ShieldCheck className="h-5 w-5 text-primary" />Your privacy</p>
      <p className="mt-2 text-sm text-muted-foreground">{DRIVER_PRIVACY_LINE}</p>
      <p className="mt-2 text-sm text-muted-foreground">The bot stays quiet: it speaks only for confirm cards, alerts and errors. Buttons over typing.</p>
    </div>
    <Button variant="outline" className="min-h-12 w-full justify-between" onClick={() => navigate('inbox')}>
      <span className="flex items-center gap-2"><MessageSquare className="h-4 w-4" aria-hidden="true" />Inbox: recruiter conversations</span>
      {unreadBadgeLabel(inboxUnread) && <Badge data-testid="driver-miniapp-inbox-unread">{unreadBadgeLabel(inboxUnread)} unread</Badge>}
    </Button>
    <Button variant="outline" className="min-h-12 w-full justify-between" onClick={() => navigate('jobs')}>
      <span className="flex items-center gap-2"><BriefcaseBusiness className="h-4 w-4" aria-hidden="true" />Find Work: published jobs</span>
    </Button>
    <FeedbackButton source={{ role: 'driver', channel: 'telegram' }} fullWidth className="min-h-12" />
    <Button variant="outline" className="min-h-11 w-full" onClick={() => openMiniAppWebsite('more')}>
      <Truck className="mr-2 h-4 w-4" />Open full HaulTrackerPro
    </Button>
    <p className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="h-4 w-4" />Reports, settlements and documents live on the full website.</p>
  </div>;

  return <section className="min-w-0 space-y-5">
    {feedback && <p role="status" className="rounded-xl border border-border/60 bg-card px-4 py-3 text-sm">{feedback}</p>}
    {confirm && <div className="rounded-2xl border border-primary/40 bg-card p-4" role="alertdialog" aria-label="Confirm status change">
      <p className="font-bold">{driverNextStatus(confirm.status) === 'en_route' ? 'Start this load?' : 'Mark this load delivered?'}</p>
      <p className="mt-1 text-sm text-muted-foreground">{confirm.pickup_location} to {confirm.dropoff_location}. Nothing changes until you confirm.</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Button variant="outline" className="min-h-11" disabled={updateLoad.isPending} onClick={() => setConfirm(null)}>Cancel</Button>
        <Button className="min-h-11" disabled={updateLoad.isPending} onClick={() => { void applyStatus(confirm); }}>Confirm</Button>
      </div>
    </div>}
    {content}
    <nav aria-label="Driver Mini App navigation" className="mini-app-navigation">
      <div className="mx-auto grid w-full max-w-4xl grid-cols-4 gap-1 px-2">
        {tabs.map(({ view: target, label, Icon }) => <button key={target} type="button"
          aria-current={view === target || ((view === 'inbox' || view === 'jobs') && target === 'more') ? 'page' : undefined} onClick={() => navigate(target)}
          className="flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-1 whitespace-nowrap rounded-xl text-[11px] font-medium text-muted-foreground aria-[current=page]:bg-primary/10 aria-[current=page]:text-primary">
          <Icon className="h-5 w-5" aria-hidden="true" />{label}{target === 'more' && unreadBadgeLabel(inboxUnread) ? ` (${unreadBadgeLabel(inboxUnread)})` : ''}
        </button>)}
      </div>
    </nav>
  </section>;
}
