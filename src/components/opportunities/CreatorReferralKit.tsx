import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Download, Megaphone } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import QRCode from 'react-qr-code';
import {
  CREATOR_BONUS_SNAPSHOT_WARNING,
  CREATOR_CAPTION_TEMPLATES,
  CREATOR_DISCLOSURE,
  CREATOR_PAYOUT_NOTE,
  buildCreatorCaption,
  creatorHandleError,
  creatorPayoutLabel,
  creatorShareUrl,
  needsPayoutConfirm,
  normalizeCreatorHandle,
} from '@/lib/opportunities/creatorReferral';
import { referralStatusLabel } from '@/lib/opportunities/referralStatus';

const rpc = supabase.rpc.bind(supabase) as unknown as (
  name: string, args?: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;

interface CreatorProfile {
  display_name: string;
  handle: string;
  bio: string | null;
  status: 'active' | 'paused';
  disclosure_accepted_at: string | null;
}

interface CreatorDashboard {
  profile: CreatorProfile | null;
  stats: Record<string, number>;
  recent_referrals: Array<Record<string, any>>;
}

interface MarketplaceOpportunity {
  opportunity_id: string;
  title: string;
  company_name: string | null;
  hiring_city: string | null;
  hiring_state: string | null;
  bonus_amount: number | string | null;
  payment_trigger: string | null;
  waiting_period_days: number | null;
  bonus_terms: string | null;
}

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(label);
  } catch {
    toast.error('Copy failed. Long-press the text instead.');
  }
}

function downloadLinkCard(filename: string, text: string) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadQrSvg(containerId: string, filename: string) {
  const svg = document.getElementById(containerId)?.querySelector('svg');
  if (!svg) { toast.error('QR code is not ready yet.'); return; }
  const blob = new Blob([new XMLSerializer().serializeToString(svg)],
    { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Creator referral marketplace (basic): creator profile, tracked links
 * for bonus-enabled jobs, copy-ready disclosure captions, honest stats
 * and payout receipt confirmation. Credit still requires the driver to
 * apply through the link and consent to credit the creator.
 */
export function CreatorReferralKit({ isPro = true }: { isPro?: boolean }) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [displayName, setDisplayName] = useState('');
  const [handle, setHandle] = useState('');
  const [bio, setBio] = useState('');
  const [status, setStatus] = useState<'active' | 'paused'>('active');
  const [disclosure, setDisclosure] = useState(false);
  const [templateId, setTemplateId] = useState(CREATOR_CAPTION_TEMPLATES[0].id);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const dashboard = useQuery({
    queryKey: ['creator-referral-dashboard', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<CreatorDashboard> => {
      const { data, error } = await rpc('my_creator_referral_dashboard');
      if (error) throw error;
      return data as CreatorDashboard;
    },
  });

  const marketplace = useQuery({
    queryKey: ['creator-referral-opportunities', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<MarketplaceOpportunity[]> => {
      const { data, error } = await rpc('list_creator_referral_opportunities', { _limit: 20 });
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as MarketplaceOpportunity[];
    },
  });

  const profile = dashboard.data?.profile ?? null;
  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.display_name);
    setHandle(profile.handle);
    setBio(profile.bio ?? '');
    setStatus(profile.status);
    setDisclosure(!!profile.disclosure_accepted_at);
  }, [profile?.handle, profile?.display_name, profile?.bio, profile?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!user) return null;
  if (dashboard.isLoading) return <Skeleton className="h-40 w-full" />;
  if (dashboard.isError) {
    return (
      <Card className="p-5 border-border/60">
        <p className="text-sm font-bold">Creator referral marketplace</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Creator tools could not load right now. Your existing referrals below are unchanged.
        </p>
      </Card>
    );
  }

  const stats = dashboard.data?.stats ?? {};
  const recent = dashboard.data?.recent_referrals ?? [];
  const pendingConfirm = recent.filter((r) => needsPayoutConfirm(r as never));

  const saveProfile = async () => {
    const handleError = creatorHandleError(handle);
    if (!displayName.trim()) { setFeedback('Add a display name first.'); return; }
    if (handleError) { setFeedback(handleError); return; }
    if (status === 'active' && !disclosure) {
      setFeedback('Accept the disclosure rule to keep your creator profile active.');
      return;
    }
    setSaving(true);
    const { error } = await rpc('upsert_my_creator_referral_profile', {
      _display_name: displayName.trim(),
      _handle: normalizeCreatorHandle(handle),
      _bio: bio.trim() || null,
      _status: status,
      _disclosure_accepted: disclosure,
    });
    setSaving(false);
    if (error) {
      setFeedback(String(error.message ?? '').includes('creator_handle_taken')
        ? 'That handle is taken. Pick another one.'
        : 'Profile was not saved. Check the fields and try again.');
      return;
    }
    setFeedback('Creator profile saved.');
    await qc.invalidateQueries({ queryKey: ['creator-referral-dashboard'] });
  };

  const confirmPayout = async (referralId: string, received: boolean) => {
    const { error } = await rpc('confirm_referral_receipt', {
      _referral_id: referralId, _received: received,
    });
    if (error) { toast.error('Confirmation was not saved.'); return; }
    toast.success(received ? 'Receipt confirmed' : 'Flagged not paid. Admin was notified.');
    await qc.invalidateQueries({ queryKey: ['creator-referral-dashboard'] });
    await qc.invalidateQueries({ queryKey: ['driver_referrals'] });
  };

  const statItems: [string, number][] = [
    ['Attributed applications', stats.attributed_applications ?? 0],
    ['Credited referrals', stats.credited_referrals ?? 0],
    ['Creator referrals', stats.creator_referrals ?? 0],
    ['Hires', stats.hires ?? 0],
    ['Eligible for bonus', stats.eligible_for_bonus ?? 0],
    ['Receipt confirmed', stats.receipt_confirmed ?? 0],
  ];

  return (
    <Card className="p-5 border-border/60 space-y-5" data-testid="creator-referral-kit">
      <div className="flex items-start gap-3">
        <div className="rounded-2xl bg-primary p-3 shrink-0">
          <Megaphone className="h-5 w-5 text-primary-foreground" />
        </div>
        <div className="min-w-0">
          <h2 className="text-lg font-black tracking-tight">Creator referral marketplace</h2>
          <p className="text-sm text-muted-foreground">
            Share bonus-enabled jobs with your tracked link. You are credited only when a driver
            applies through your link and consents to credit you. Self-referrals and referrals to
            your own company never earn credit, and one driver can credit only one referrer per job.
          </p>
          {!isPro && (
            <p className="mt-1 text-xs text-muted-foreground">
              Manual driver referrals are a Pro feature. Tracked-link credit follows the same
              consent and anti-fraud rules for every account.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" aria-label="Creator referral stats">
        {statItems.map(([label, value]) => (
          <div key={label} className="rounded-lg border border-border/60 bg-muted/20 p-3">
            <p className="text-xl font-black">{value}</p>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        Eligible or marked-paid bonus snapshots total $
        {Number(stats.bonus_snapshot_eligible_total ?? 0).toLocaleString()}. {CREATOR_PAYOUT_NOTE}
      </p>

      {pendingConfirm.length > 0 && (
        <section aria-label="Payouts waiting for your confirmation" className="space-y-2">
          <h3 className="text-sm font-bold">Payouts waiting for your confirmation</h3>
          {pendingConfirm.map((r) => (
            <div key={r.id} className="rounded-lg border border-primary/40 bg-primary/5 p-3">
              <p className="text-sm font-semibold">
                {r.opportunity_title ?? 'Opportunity'}
                {r.company_name ? ` · ${r.company_name}` : ''}
              </p>
              <p className="text-xs text-muted-foreground">{creatorPayoutLabel(r as never)}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button size="sm" className="min-h-11" onClick={() => void confirmPayout(r.id, true)}>
                  <Check className="h-4 w-4" /> I received the bonus
                </Button>
                <Button size="sm" variant="outline" className="min-h-11" onClick={() => void confirmPayout(r.id, false)}>
                  Not paid yet
                </Button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section aria-label="Creator profile" className="space-y-3">
        <h3 className="text-sm font-bold">{profile ? 'Your creator profile' : 'Create your creator profile'}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label htmlFor="creator-display-name">Display name</Label>
            <Input id="creator-display-name" value={displayName} maxLength={80}
              onChange={(e) => setDisplayName(e.target.value)} placeholder="Your name or channel" />
          </div>
          <div>
            <Label htmlFor="creator-handle">Handle</Label>
            <Input id="creator-handle" value={handle} maxLength={30}
              onChange={(e) => setHandle(e.target.value)} placeholder="yourhandle" />
          </div>
        </div>
        <div>
          <Label htmlFor="creator-bio">Bio (shown to companies, no contact details)</Label>
          <Textarea id="creator-bio" value={bio} maxLength={500}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Who you reach and what you post about." />
        </div>
        <div>
          <Label htmlFor="creator-status">Profile status</Label>
          <select id="creator-status" value={status}
            onChange={(e) => setStatus(e.target.value as 'active' | 'paused')}
            className="mt-1 flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
            <option value="active">Active: companies can see my profile, new referrals tag as creator</option>
            <option value="paused">Paused: hidden from companies, new referrals tag as driver</option>
          </select>
        </div>
        <div className="flex items-start gap-2">
          <Checkbox id="creator-disclosure" checked={disclosure}
            onCheckedChange={(v) => setDisclosure(v === true)} className="mt-0.5" />
          <Label htmlFor="creator-disclosure" className="text-sm font-normal leading-snug cursor-pointer">
            I will put the paid-referral disclosure in every post with my tracked link and never
            promise income, a hire, or a bonus.
          </Label>
        </div>
        {feedback && <p role="status" className="text-sm">{feedback}</p>}
        <Button className="min-h-11" disabled={saving} onClick={() => void saveProfile()}>
          {saving ? 'Saving…' : profile ? 'Save creator profile' : 'Create creator profile'}
        </Button>
      </section>

      <section aria-label="Content kit" className="space-y-3">
        <h3 className="text-sm font-bold">Content kit</h3>
        <div className="rounded-lg border border-border/60 bg-muted/20 p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Required disclosure</p>
          <p className="mt-1 text-sm">{CREATOR_DISCLOSURE}</p>
          <Button size="sm" variant="outline" className="mt-2 min-h-11"
            onClick={() => void copyText(CREATOR_DISCLOSURE, 'Disclosure copied')}>
            <Copy className="h-4 w-4" /> Copy disclosure
          </Button>
        </div>
        <div>
          <Label htmlFor="creator-template">Caption template</Label>
          <select id="creator-template" value={templateId}
            onChange={(e) => setTemplateId(e.target.value)}
            className="mt-1 flex min-h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm">
            {CREATOR_CAPTION_TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>{t.label}</option>
            ))}
          </select>
          <p className="mt-1 text-xs text-muted-foreground">
            Every caption includes the disclosure. {CREATOR_BONUS_SNAPSHOT_WARNING}
          </p>
        </div>
      </section>

      <section aria-label="Bonus-enabled jobs" className="space-y-3">
        <h3 className="text-sm font-bold">Bonus-enabled jobs you can share</h3>
        {marketplace.isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : marketplace.isError ? (
          <p className="text-sm text-muted-foreground">Marketplace jobs could not load right now.</p>
        ) : (marketplace.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No approved live jobs have a referral bonus turned on right now. Nothing is listed
            until a company turns its bonus on.
          </p>
        ) : (
          (marketplace.data ?? []).map((opp) => {
            const link = creatorShareUrl(opp.opportunity_id, user.id);
            const caption = buildCreatorCaption(templateId, {
              title: opp.title,
              companyName: opp.company_name,
              link,
              bonusAmount: opp.bonus_amount,
              waitingPeriodDays: opp.waiting_period_days,
            });
            return (
              <div key={opp.opportunity_id} className="rounded-lg border border-border/60 p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold">{opp.title}</p>
                  {opp.bonus_amount != null && (
                    <Badge variant="outline" className="border-primary/40 text-primary">
                      ${Number(opp.bonus_amount).toLocaleString()} referral bonus listed
                    </Badge>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {opp.company_name}
                  {opp.hiring_city || opp.hiring_state
                    ? ` · ${[opp.hiring_city, opp.hiring_state].filter(Boolean).join(', ')}` : ''}
                  {opp.waiting_period_days != null ? ` · ${opp.waiting_period_days}-day waiting period` : ''}
                </p>
                {opp.bonus_terms && <p className="text-xs text-muted-foreground">{opp.bonus_terms}</p>}
                <p className="break-all rounded-md bg-muted/30 p-2 text-xs">{link}</p>
                <div className="flex items-start gap-3">
                  <div id={`creator-qr-${opp.opportunity_id}`}
                    className="rounded-lg bg-white p-2" role="img"
                    aria-label={`QR code for your tracked creator link for ${opp.title}`}>
                    <QRCode value={link} size={96} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Tracked creator QR. It encodes your tracked link and is generated on this
                    device only. Your link is never sent to an outside QR service.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" className="min-h-11"
                    onClick={() => void copyText(link, 'Tracked creator link copied')}>
                    <Copy className="h-4 w-4" /> Copy tracked link
                  </Button>
                  <Button size="sm" variant="outline" className="min-h-11"
                    onClick={() => void copyText(caption, 'Caption with disclosure copied')}>
                    <Copy className="h-4 w-4" /> Copy caption
                  </Button>
                  <Button size="sm" variant="outline" className="min-h-11"
                    onClick={() => downloadQrSvg(
                      `creator-qr-${opp.opportunity_id}`,
                      `creator-qr-${opp.opportunity_id}.svg`,
                    )}>
                    <Download className="h-4 w-4" /> Download QR
                  </Button>
                  <Button size="sm" variant="outline" className="min-h-11"
                    onClick={() => downloadLinkCard(
                      `creator-link-${opp.opportunity_id}.txt`,
                      `${caption}\n\n${CREATOR_BONUS_SNAPSHOT_WARNING}\n${CREATOR_PAYOUT_NOTE}\n`,
                    )}>
                    <Download className="h-4 w-4" /> Download link card
                  </Button>
                </div>
              </div>
            );
          })
        )}
        <p className="text-xs text-muted-foreground">
          QR codes are generated on your device only. Your tracked link is never sent to an
          outside QR service.
        </p>
      </section>

      {recent.length > 0 && (
        <section aria-label="Recent credited referrals" className="space-y-2">
          <h3 className="text-sm font-bold">Recent credited referrals</h3>
          <ul className="space-y-2">
            {recent.slice(0, 5).map((r) => (
              <li key={r.id} className="rounded-lg border border-border/60 p-3 text-sm">
                <span className="font-semibold">{r.opportunity_title ?? 'Opportunity'}</span>
                {r.company_name ? ` · ${r.company_name}` : ''}
                <span className="block text-xs text-muted-foreground">
                  {referralStatusLabel(r.status)} · {creatorPayoutLabel(r as never)}
                  {r.bonus_due_at ? ` · bonus due ${new Date(r.bonus_due_at).toLocaleDateString()}` : ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Card>
  );
}

/** Company side of the marketplace: active creators, honest counts, no
 * contact details. Creators choose which jobs to share themselves. */
export function CreatorMarketplaceDirectory() {
  const { user } = useAuth();
  const creators = useQuery({
    queryKey: ['creator-referral-creators', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await rpc('list_creator_referral_creators', { _limit: 30 });
      if (error) throw error;
      return (Array.isArray(data) ? data : []) as Array<Record<string, any>>;
    },
  });
  if (!user) return null;
  return (
    <Card className="p-5 border-border/60 space-y-3" data-testid="creator-marketplace-directory">
      <div>
        <h2 className="text-base font-black">Creator referral marketplace</h2>
        <p className="text-sm text-muted-foreground">
          Drivers and creators with an active profile can share your bonus-enabled jobs with a
          tracked link. Credit requires the driver to apply through the link and consent.
          Bonuses are paid by you externally; HaulTrackerPro tracks status and receipt
          confirmation only.
        </p>
      </div>
      {creators.isLoading ? (
        <Skeleton className="h-20 w-full" />
      ) : creators.isError ? (
        <p className="text-sm text-muted-foreground">Creator directory could not load right now.</p>
      ) : (creators.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No active creator profiles yet. Turn your referral bonus on and creators who join will
          appear here with real credited-referral counts.
        </p>
      ) : (
        <ul className="space-y-2">
          {(creators.data ?? []).map((c) => (
            <li key={c.handle} className="rounded-lg border border-border/60 p-3">
              <p className="font-bold">{c.display_name} <span className="text-sm font-normal text-muted-foreground">@{c.handle}</span></p>
              {c.bio && <p className="mt-0.5 text-sm text-muted-foreground">{c.bio}</p>}
              <p className="mt-1 text-xs text-muted-foreground">
                {c.credited_referrals} credited referrals · {c.hires} hires · {c.receipt_confirmed} receipts confirmed
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
