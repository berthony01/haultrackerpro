import { useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useAssistants } from '@/hooks/useAssistants';
import {
  ASSISTANT_PERMISSION_KEYS, PERMISSION_LABELS,
  type AssistantPermissionKey, type AssistantPermissions,
} from '@/lib/assistantPermissions';
import { useToast } from '@/hooks/use-toast';
import { sendInviteEmail } from '@/lib/inviteEmail';
import { Check, CheckCircle2, Copy, LockKeyhole, Mail, ShieldCheck, UserPlus } from 'lucide-react';
import { ASSISTANT_PRESETS, presetPermissions, expiryFromDays, type AssistantPreset } from '@/lib/lockedBatchB2';
import { supabase } from '@/integrations/supabase/client';

const EXPIRY_OPTIONS = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days (recommended)' },
  { value: '180', label: '180 days' },
  { value: '0', label: 'Until I revoke it' },
] as const;

export function InviteAssistantDialog({ trigger, disabled }: { trigger?: React.ReactNode; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [perms, setPerms] = useState<AssistantPermissions>(() => presetPermissions('paperwork'));
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);
  const [preset, setPreset] = useState<AssistantPreset>('paperwork');
  const [expiryDays, setExpiryDays] = useState('90');
  const [presetWarning, setPresetWarning] = useState(false);
  const { invite } = useAssistants();
  const { toast } = useToast();

  const cleanEmail = email.trim().toLowerCase();
  const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
  const granted = useMemo(
    () => ASSISTANT_PERMISSION_KEYS.filter((key) => perms[key]),
    [perms],
  );
  const canSubmit = emailValid && granted.length > 0 && !invite.isPending;

  function reset() {
    setEmail('');
    setPerms(presetPermissions('paperwork'));
    setPreset('paperwork');
    setExpiryDays('90');
    setInviteLink(null);
    setEmailSent(null);
    setCopied(false);
    setPresetWarning(false);
  }

  function toggle(key: AssistantPermissionKey) {
    setPerms((current) => ({ ...current, [key]: !current[key] }));
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    try {
      const result = await invite.mutateAsync({ email: cleanEmail, permissions: perms });
      const { error: presetError } = await (supabase as any).rpc('set_assistant_preset_expiry', {
        _delegate_id: result.id,
        _preset: preset,
        _expires_at: expiryFromDays(Number(expiryDays) || null),
      });
      setPresetWarning(!!presetError);
      const link = `${window.location.origin}/assistant/invite/${result.invite_token}`;
      setInviteLink(link);
      const sent = await sendInviteEmail({
        kind: 'assistant', email: cleanEmail, inviteUrl: link, inviteId: result.id,
      });
      setEmailSent(sent);
      toast({
        title: 'Invitation created',
        description: presetError
          ? 'The invite exists, but its preset or expiry could not be confirmed. Review it in Pending invites.'
          : sent
            ? 'Invite email sent. The link in this window is your backup.'
            : 'Email could not be sent. Share the backup link yourself.',
      });
    } catch (e: any) {
      toast({
        title: 'Could not create invitation',
        description: e?.message ?? 'Nothing was created. Check the email and try again.',
        variant: 'destructive',
      });
    }
  }

  async function copyLink() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast({ title: 'Copy did not work', description: 'Select the link and copy it manually.', variant: 'destructive' });
    }
  }

  return (
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); if (!value) reset(); }}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button disabled={disabled} className="min-h-12">
            <UserPlus className="mr-2 h-4 w-4" aria-hidden="true" />
            Invite assistant
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[calc(100%-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="text-2xl font-black tracking-tight">Invite a trusted assistant</DialogTitle>
          <DialogDescription className="leading-relaxed">
            They get no access until they sign in with this exact email and accept. Billing, plan, and account settings stay private.
          </DialogDescription>
        </DialogHeader>

        {!inviteLink ? (
          <div className="space-y-6">
            <div className="grid gap-3 rounded-2xl border border-primary/25 bg-primary/[0.04] p-4 text-sm sm:grid-cols-3">
              <p className="flex gap-2"><Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Exact email required</p>
              <p className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />You choose every permission</p>
              <p className="flex gap-2"><LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Revoke anytime</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="ai-email">Assistant email</Label>
              <Input
                id="ai-email" type="email" inputMode="email" placeholder="assistant@example.com"
                value={email} onChange={(event) => setEmail(event.target.value)}
                autoComplete="email" className="min-h-12" aria-invalid={email.length > 0 && !emailValid}
              />
              {email.length > 0 && !emailValid && <p className="text-sm text-destructive">Enter a complete email address.</p>}
            </div>

            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold">Start with a preset</legend>
              <div className="grid gap-2 sm:grid-cols-3">
                {(Object.keys(ASSISTANT_PRESETS) as AssistantPreset[]).map((key) => {
                  const selected = preset === key;
                  return (
                    <button
                      key={key} type="button" aria-pressed={selected}
                      className={`min-h-24 rounded-2xl border p-3 text-left transition ${selected ? 'border-primary bg-primary/10 ring-2 ring-primary/30' : 'border-border bg-muted/10 hover:border-primary/50'}`}
                      onClick={() => { setPreset(key); setPerms(presetPermissions(key)); }}
                    >
                      <span className="flex items-center justify-between gap-2 font-bold">
                        {ASSISTANT_PRESETS[key].label}
                        {selected && <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />}
                      </span>
                      <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">{ASSISTANT_PRESETS[key].plain}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="space-y-3">
              <legend className="text-sm font-semibold">Fine-tune access</legend>
              <p className="text-xs leading-relaxed text-muted-foreground">Only checked items are granted. Pay edits still wait for your OK.</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {ASSISTANT_PERMISSION_KEYS.map((key) => (
                  <label key={key} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-border/60 bg-muted/10 p-3 text-sm">
                    <Checkbox checked={!!perms[key]} onCheckedChange={() => toggle(key)} className="mt-0.5 h-5 w-5" />
                    <span>{PERMISSION_LABELS[key]}</span>
                  </label>
                ))}
              </div>
              {granted.length === 0 && <p role="alert" className="text-sm font-semibold text-destructive">Choose at least one permission, or cancel the invite.</p>}
            </fieldset>

            <div className="space-y-2">
              <Label htmlFor="ai-expiry">Access ends</Label>
              <select
                id="ai-expiry" value={expiryDays} onChange={(event) => setExpiryDays(event.target.value)}
                className="min-h-12 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {EXPIRY_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              <p className="text-xs text-muted-foreground">You can revoke sooner at any time. No bot access is granted by this invite.</p>
            </div>

            <div className="rounded-2xl border border-border/60 bg-muted/10 p-4 text-sm" aria-live="polite">
              <p className="font-bold">Before you send</p>
              <p className="mt-1 leading-relaxed text-muted-foreground">
                {emailValid ? cleanEmail : 'Your assistant'} will be offered {granted.length} {granted.length === 1 ? 'permission' : 'permissions'} using the {ASSISTANT_PRESETS[preset].label} starting point.
              </p>
            </div>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button variant="ghost" className="min-h-12" onClick={() => setOpen(false)}>Cancel</Button>
              <Button className="min-h-12" onClick={handleSubmit} disabled={!canSubmit}>
                {invite.isPending ? 'Creating invite…' : 'Create invitation'}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="rounded-2xl border border-primary/25 bg-primary/[0.04] p-5 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
              <h3 className="mt-3 text-lg font-black">Invite ready</h3>
              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                {emailSent
                  ? <>Email sent to <strong className="break-all text-foreground">{cleanEmail}</strong>. Keep this backup link private.</>
                  : <>Email could not be sent. Share this private link with <strong className="break-all text-foreground">{cleanEmail}</strong> yourself.</>}
              </p>
            </div>
            {presetWarning && (
              <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm">
                The invite was created, but its preset or expiry could not be confirmed. Check Pending invites before relying on the expiry.
              </p>
            )}
            <p className="text-sm leading-relaxed text-muted-foreground">
              They must sign in with that exact email to accept. Until then, they have no access. You can cancel the invite from Assistant control.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input readOnly value={inviteLink} className="min-h-12 font-mono text-xs" aria-label="Private invitation link" />
              <Button onClick={copyLink} variant="secondary" className="min-h-12 shrink-0">
                {copied ? <Check className="mr-2 h-4 w-4" /> : <Copy className="mr-2 h-4 w-4" />}
                {copied ? 'Copied' : 'Copy link'}
              </Button>
            </div>
            <DialogFooter>
              <Button className="min-h-12 w-full sm:w-auto" onClick={() => setOpen(false)}>Done</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
