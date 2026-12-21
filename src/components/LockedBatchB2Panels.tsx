import { AI_HONEST_LABEL, APPLY_CONSENT_TEXT, HELP_TOPICS, PLAN_ONE_SENTENCE, PLAN_STORY, SETTINGS_SECTIONS, SUPPORT_DOOR, buildWorkQueue, type WorkQueueInput } from '@/lib/lockedBatchB2';

/** Super-easy theme: one clear action, big tap targets, plain words. */
export const easeButtonClass = 'min-h-[48px] px-5 text-base font-bold rounded-xl';

export function AssistantWorkQueue({ input, onAction }: { input: WorkQueueInput; onAction?: (key: string) => void }) {
  const q = buildWorkQueue(input);
  // Counts are totals across granted drivers, with no single driver
  // attached. The honest action is to pick the driver first, so the
  // button scrolls to My drivers instead of pretending to open work.
  const handleAction = (key: string) => {
    if (onAction) { onAction(key); return; }
    document.getElementById('assistant-managed-drivers')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  return (
    <section aria-label="Work queue" className="premium-card space-y-3 p-4 lg:p-5" data-testid="assistant-work-queue">
      <div>
        <h2 className="text-xl font-black">Work queue: what needs doing</h2>
        <p className="text-sm text-muted-foreground" role="status">
          {q.items.length === 0
            ? q.emptyText
            : `${q.total} item${q.total === 1 ? '' : 's'} across the drivers you help. Pick the driver below, then open the area they allowed.`}
        </p>
      </div>
      {q.items.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-background/60" data-testid="assistant-work-queue-rows">
          {q.items.map((i) => (
            <li key={i.key} className="flex flex-wrap items-center justify-between gap-3 p-3" data-row="assistant-work-queue-row">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-xl font-black tabular-nums text-primary" aria-hidden>
                  {i.count}
                </span>
                <p className="text-sm font-bold leading-snug">{i.label}</p>
              </div>
              <button type="button" className={`${easeButtonClass} shrink-0 border`} onClick={() => handleAction(i.key)}>
                {i.action}: pick a driver
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs leading-relaxed text-muted-foreground">
        Counts cover every driver who granted you access, and only the areas they allowed.
        Billing, plan, and deleting the account always stay with the driver.
      </p>
    </section>
  );
}

export function SettingsSectionsNav() {
  return (
    <nav aria-label="Settings sections" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" data-testid="settings-sections-nav">
      {SETTINGS_SECTIONS.map((s) => (
        <a key={s.hash} href={`#${s.hash}`} className={`${easeButtonClass} inline-flex shrink-0 items-center border min-h-[44px]`}>{s.label}</a>
      ))}
    </nav>
  );
}

export function PlanStory() {
  return (
    <section aria-label="Plans in plain words" className="rounded-3xl border border-white/10 bg-white/[0.04] p-5 sm:p-6 text-white">
      <h2 className="text-lg font-black">Plans in plain words</h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Object.values(PLAN_ONE_SENTENCE).map((s) => <p key={s} className="rounded-2xl border border-white/10 bg-black/20 p-4 text-sm leading-relaxed">{s}</p>)}</div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">{PLAN_STORY.map((s) => <p key={s} className="text-sm leading-relaxed text-white/70">{s}</p>)}</div>
      <p className="mt-4 border-t border-white/10 pt-4 text-sm text-white/70">{AI_HONEST_LABEL}</p>
    </section>
  );
}

export function SupportDoor() {
  return (
    <section aria-label="Help" className="rounded-2xl border p-4 space-y-2">
      <h2 className="text-lg font-black">{SUPPORT_DOOR.label}</h2>
      <p className="text-sm">Email <a className="font-bold underline" href={`mailto:${SUPPORT_DOOR.email}`}>{SUPPORT_DOOR.email}</a> or use the <a className="font-bold underline" href={SUPPORT_DOOR.href}>Contact page</a>. Same team, same door.</p>
      {HELP_TOPICS.map((h) => (
        <details key={h.q} className="text-sm"><summary className="min-h-[48px] flex items-center font-bold cursor-pointer">{h.q}</summary><p className="pb-2 text-muted-foreground">{h.a}</p></details>
      ))}
    </section>
  );
}

export function ApplyConsentNote() {
  return <p className="text-xs text-muted-foreground">{APPLY_CONSENT_TEXT}</p>;
}

export function AdminOversightNote() {
  return (
    <section aria-label="Platform oversight" className="rounded-2xl border p-4 space-y-2">
      <h2 className="text-lg font-black">Platform oversight</h2>
      <p className="text-sm text-muted-foreground">Scoped roles: Support views, Moderator moderates, Super manages admins and billing overrides with a reason and expiry. Oversight covers agencies, assistants, dispatch, Telegram and smart-tool usage. No impersonation.</p>
    </section>
  );
}

export function AgencyLifecycleNote() {
  return (
    <section aria-label="Agency lifecycle" className="rounded-2xl border p-4 space-y-2">
      <h2 className="text-lg font-black">Agency lifecycle</h2>
      <p className="text-sm text-muted-foreground">Owner controls billing. Members can leave, owners can archive or transfer, and past-due keeps work going during grace while new clients pause. Use Switch Workspace to move between driver, recruiter and agency. Presets: Paperwork, Bookkeeper, Full Office, each with an expiry you set.</p>
    </section>
  );
}
