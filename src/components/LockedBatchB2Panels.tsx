import { AI_HONEST_LABEL, APPLY_CONSENT_TEXT, HELP_TOPICS, PLAN_ONE_SENTENCE, PLAN_STORY, SETTINGS_SECTIONS, SUPPORT_DOOR, buildWorkQueue, type WorkQueueInput } from '@/lib/lockedBatchB2';

/** Super-easy theme: one clear action, big tap targets, plain words. */
export const easeButtonClass = 'min-h-[48px] px-5 text-base font-bold rounded-xl';

export function AssistantWorkQueue({ input }: { input: WorkQueueInput }) {
  const q = buildWorkQueue(input);
  return (
    <section aria-label="Work queue" className="rounded-2xl border p-4 space-y-3">
      <h2 className="text-lg font-black">Work queue</h2>
      {q.items.length === 0 ? <p className="text-sm text-muted-foreground">{q.emptyText}</p> : q.items.map((i) => (
        <div key={i.key} className="flex items-center justify-between gap-3">
          <p className="text-sm"><strong>{i.count}</strong> {i.label}</p>
          <button type="button" className={`${easeButtonClass} border`}>{i.action}</button>
        </div>
      ))}
      <p className="text-xs text-muted-foreground">You only see clients who granted you access. Billing and delete stay with the driver.</p>
    </section>
  );
}

export function SettingsSectionsNav() {
  return (
    <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
      {SETTINGS_SECTIONS.map((s) => (
        <a key={s} href={`#settings-${s.toLowerCase()}`} className={`${easeButtonClass} inline-flex items-center border`}>{s}</a>
      ))}
    </nav>
  );
}

export function PlanStory() {
  return (
    <section aria-label="Plans in plain words" className="rounded-2xl border border-white/10 bg-white/[0.04] p-4 space-y-2 text-white">
      <h2 className="text-lg font-black">Plans in plain words</h2>
      {Object.values(PLAN_ONE_SENTENCE).map((s) => <p key={s} className="text-sm">{s}</p>)}
      {PLAN_STORY.map((s) => <p key={s} className="text-sm text-white/70">{s}</p>)}
      <p className="text-sm text-white/70">{AI_HONEST_LABEL}</p>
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
