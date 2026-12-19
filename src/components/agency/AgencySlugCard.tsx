import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Copy, Link2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useSetAgencySlug } from '@/hooks/useAgencyWorkflow';
import { useAgencyEntitlement } from '@/hooks/useAgencyEntitlement';


/**
 * Owner-only: pick a memorable public slug so drivers can reach the agency
 * request page at /a/<slug> instead of /agency/request/<uuid>.
 */
export function AgencySlugCard({ agencyId, isOwner }: { agencyId: string; isOwner: boolean }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const set = useSetAgencySlug();
  const { data: slug } = useQuery({
    queryKey: ['agency-profile-slug', agencyId],
    enabled: !!agencyId,
    staleTime: 60_000,
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await (supabase as any)
        .from('agency_profiles')
        .select('slug')
        .eq('id', agencyId)
        .maybeSingle();
      if (error) throw error;
      return (data?.slug as string | null) ?? null;
    },
  });

  const [value, setValue] = useState(slug ?? '');
  useEffect(() => {
    setValue(slug ?? '');
  }, [slug]);

  const { entitlement } = useAgencyEntitlement(agencyId);
  const billingCancelled = entitlement.status === 'cancelled';
  const isClearing = value.trim() === '';

  const shareUrl = slug
    ? `${window.location.origin}/a/${slug}`
    : `${window.location.origin}/agency/request/${agencyId}`;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Link2 className="h-4 w-4 text-primary" />
          Share with drivers who may hire you
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm leading-relaxed text-muted-foreground">
          This is your hiring link. Share request link with drivers who may hire you for
          paperwork or back-office help. Where to put it: your TikTok bio or a TikTok video,
          a Facebook post or group, a WhatsApp message to a driver you know, or turned into a
          QR code on a flyer or business card.
        </p>
        <ol className="list-decimal space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
          <li>The driver opens your link and signs in.</li>
          <li>They pick one of your service packages and send a request. A request alone gives you no access to their account.</li>
          <li>You assign a team member in Requests.</li>
          <li>The driver approves the exact access. Only then can you act, and they can revoke it anytime.</li>
        </ol>

        {billingCancelled && (
          <p className="text-xs text-muted-foreground">
            Agency billing is not active, so the request page is unavailable until billing is
            restarted from Setup & Billing. You can still remove an existing link.
          </p>
        )}

        {isOwner ? (
          <div className="space-y-2">
            <Label htmlFor="ag-slug">Short name in your link (optional)</Label>
            <div className="flex gap-2">
              <Input
                id="ag-slug"
                value={value}
                onChange={(e) => setValue(e.target.value.toLowerCase())}
                placeholder="sunrise-bookkeeping"
                maxLength={40}
              />
              <Button
                className="min-h-11"
                disabled={
                  set.isPending ||
                  value === (slug ?? '') ||
                  (billingCancelled && !isClearing)
                }
                onClick={async () => {
                  try {
                    await set.mutateAsync({
                      agencyId,
                      slug: isClearing ? null : value.trim(),
                    });
                    qc.invalidateQueries({ queryKey: ['agency-profile-slug', agencyId] });
                    toast({ title: 'Slug saved' });
                  } catch (e: any) {
                    toast({
                      title: 'Could not save slug',
                      description: e?.message,
                      variant: 'destructive',
                    });
                  }
                }}
              >
                Save
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Example: sunrise-bookkeeping makes your link end in /a/sunrise-bookkeeping.
              3 to 40 characters, lowercase letters, digits, or dashes. Leave blank and save to remove it.
            </p>
          </div>
        ) : null}

        <div className="rounded-md border bg-muted/40 p-3 text-xs space-y-2">
          <p className="font-medium">Your share link</p>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded bg-background px-2 py-2">{shareUrl}</code>
            <Button
              variant="outline"
              className="min-h-11 shrink-0"
              disabled={billingCancelled}
              aria-label="Copy share link"
              onClick={() => {
                navigator.clipboard.writeText(shareUrl);
                toast({ title: 'Link copied', description: 'Paste it on TikTok, Facebook, or WhatsApp, or turn it into a QR code.' });
              }}
            >
              <Copy className="mr-1 h-4 w-4" aria-hidden /> Copy link
            </Button>
          </div>
        </div>

      </CardContent>
    </Card>
  );
}
