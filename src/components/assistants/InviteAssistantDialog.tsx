import { useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useAssistants } from '@/hooks/useAssistants';
import {
  ASSISTANT_PERMISSION_KEYS,
  PERMISSION_DEFAULTS,
  PERMISSION_LABELS,
  type AssistantPermissionKey,
  type AssistantPermissions,
} from '@/lib/assistantPermissions';
import { useToast } from '@/hooks/use-toast';
import { sendInviteEmail } from '@/lib/inviteEmail';
import { UserPlus, Copy, Check } from 'lucide-react';
import { ASSISTANT_PRESETS, presetPermissions, expiryFromDays, type AssistantPreset } from '@/lib/lockedBatchB2';
import { supabase } from '@/integrations/supabase/client';

export function InviteAssistantDialog({ trigger, disabled }: { trigger?: React.ReactNode; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [perms, setPerms] = useState<AssistantPermissions>(PERMISSION_DEFAULTS);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [emailSent, setEmailSent] = useState<boolean | null>(null);
  const [copied, setCopied] = useState(false);
  const [preset, setPreset] = useState<AssistantPreset>('paperwork');
  const [expiryDays, setExpiryDays] = useState('90');
  const { invite } = useAssistants();
  const { toast } = useToast();

  function reset() {
    setEmail('');
    setPerms(presetPermissions('paperwork')); setPreset('paperwork'); setExpiryDays('90');
    setInviteLink(null);
    setEmailSent(null);
    setCopied(false);
  }

  function toggle(k: AssistantPermissionKey) {
    setPerms((p) => ({ ...p, [k]: !p[k] }));
  }

  async function handleSubmit() {
    try {
      const result = await invite.mutateAsync({ email: email.trim(), permissions: perms });
      await (supabase as any).rpc('set_assistant_preset_expiry', { _delegate_id: result.id, _preset: preset, _expires_at: expiryFromDays(Number(expiryDays) || null) });
      const link = `${window.location.origin}/assistant/invite/${result.invite_token}`;
      setInviteLink(link);
      const sent = await sendInviteEmail({
        kind: 'assistant', email: email.trim(), inviteUrl: link, inviteId: result.id,
      });
      setEmailSent(sent);
      toast({
        title: 'Invitation created',
        description: sent
          ? 'Invite email sent. The link below is your backup.'
          : 'Email could not be sent. Share the link below.',
      });
    } catch (e: any) {
      toast({ title: 'Could not create invitation', description: e?.message ?? 'Unknown error', variant: 'destructive' });
    }
  }

  async function copyLink() {
    if (!inviteLink) return;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) reset(); }}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button disabled={disabled}>
            <UserPlus className="mr-2 h-4 w-4" />
            Invite assistant
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Invite an assistant</DialogTitle>
        </DialogHeader>

        {!inviteLink ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Invite someone you trust to help manage your loads, expenses, fuel logs, and reports.
              We email them the invite link. They start view-only unless you check more below,
              and they will never see your billing, plan, or account settings.
            </p>

            <div className="space-y-2">
              <Label htmlFor="ai-email">Assistant email</Label>
              <Input
                id="ai-email"
                type="email"
                placeholder="assistant@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>

            <div className="space-y-2">
              <Label>Preset (one tap, plain words)</Label>
              <div className="grid gap-2">
                {(Object.keys(ASSISTANT_PRESETS) as AssistantPreset[]).map((k) => (
                  <button key={k} type="button" aria-pressed={preset === k} className="min-h-[48px] rounded-xl border p-3 text-left"
                    onClick={() => { setPreset(k); setPerms(presetPermissions(k)); }}>
                    <strong>{ASSISTANT_PRESETS[k].label}</strong>
                    <span className="block text-xs text-muted-foreground">{ASSISTANT_PRESETS[k].plain}</span>
                  </button>
                ))}
              </div>
              <Label htmlFor="ai-expiry">Access expires in days (blank keeps until revoked)</Label>
              <Input id="ai-expiry" type="number" min="1" value={expiryDays} onChange={(e) => setExpiryDays(e.target.value)} />
              <p className="text-xs text-muted-foreground">No bot access by default. Pay edits need your OK. You get an activity digest.</p>
            </div>
            <div className="space-y-2">
              <Label>Permissions</Label>
              <div className="space-y-2 rounded-md border p-3">
                {ASSISTANT_PERMISSION_KEYS.map((k) => (
                  <label key={k} className="flex items-start gap-2 text-sm cursor-pointer">
                    <Checkbox
                      checked={!!perms[k]}
                      onCheckedChange={() => toggle(k)}
                      className="mt-0.5"
                    />
                    <span>{PERMISSION_LABELS[k]}</span>
                  </label>
                ))}
              </div>
            </div>

            <DialogFooter>
              <Button variant="ghost" onClick={() => setOpen(false)}>Cancel</Button>
              <Button onClick={handleSubmit} disabled={!email || invite.isPending}>
                {invite.isPending ? 'Creating…' : 'Create invitation'}
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-sm">
              {emailSent
                ? <>Invite email sent to <strong>{email}</strong>. This link is your backup.</>
                : <>Email could not be sent, so share this link with <strong>{email}</strong>.</>}{' '}
              They will need to sign in to HaulTrackerPro with that exact email to accept.
              New assistants start view-only unless you granted more above.
            </p>
            <div className="flex gap-2">
              <Input readOnly value={inviteLink} className="font-mono text-xs" />
              <Button onClick={copyLink} variant="secondary" size="icon" aria-label="Copy link">
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </Button>
            </div>
            <DialogFooter>
              <Button onClick={() => setOpen(false)}>Done</Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
