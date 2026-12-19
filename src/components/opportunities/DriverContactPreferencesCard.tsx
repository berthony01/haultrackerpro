import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PhoneCall, Save } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';

/**
 * Driver-owned call preferences (driver_contact_preferences, own-row RLS).
 *
 * This saves independently of the Opportunity Preferences form so it can
 * never block or corrupt that save flow. Plain rule, shown to the driver:
 * a recruiter can call only if the driver released their number on an
 * application AND this allow-calls switch is on.
 */
export function DriverContactPreferencesCard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [allowCalls, setAllowCalls] = useState(true);
  const [callTimes, setCallTimes] = useState('');
  const [dirty, setDirty] = useState(false);

  const query = useQuery({
    queryKey: ['driver-contact-preferences', user?.id],
    enabled: Boolean(user?.id),
    staleTime: 30_000,
    queryFn: async (): Promise<{ allow_calls: boolean; preferred_call_times: string | null } | null> => {
      const { supabase } = await import('@/integrations/supabase/client');
      const { data, error } = await (supabase as any)
        .from('driver_contact_preferences')
        .select('allow_calls, preferred_call_times')
        .eq('user_id', user!.id)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
  });

  useEffect(() => {
    if (query.data === undefined || dirty) return;
    // No row yet means the database default: calls allowed, no set times.
    setAllowCalls(query.data?.allow_calls !== false);
    setCallTimes(query.data?.preferred_call_times ?? '');
  }, [query.data, dirty]);

  const save = useMutation({
    mutationFn: async () => {
      if (!user?.id) throw new Error('Sign in to save call preferences.');
      const { supabase } = await import('@/integrations/supabase/client');
      const { error } = await (supabase as any).from('driver_contact_preferences').upsert(
        {
          user_id: user.id,
          allow_calls: allowCalls,
          preferred_call_times: callTimes.trim().slice(0, 200) || null,
        },
        { onConflict: 'user_id' },
      );
      if (error) throw error;
    },
    onSuccess: () => {
      setDirty(false);
      void queryClient.invalidateQueries({ queryKey: ['driver-contact-preferences', user?.id] });
      toast.success(
        allowCalls ? 'Call preferences saved.' : 'Calls turned off. Recruiters can still message you in-app.',
      );
    },
    onError: (e: Error) => toast.error(e.message || 'Could not save call preferences.'),
  });

  if (!user) return null;

  return (
    <div
      className="min-w-0 space-y-3 rounded-lg border border-border/60 bg-muted/20 p-3"
      data-testid="driver-contact-preferences"
    >
      <div className="flex items-start gap-2">
        <PhoneCall className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">Recruiter phone calls</p>
          <p className="mt-0.5 break-words text-xs text-muted-foreground">
            A recruiter can call you only if you released your number on an application and this
            switch is on. Turn it off and recruiters can still message you in-app, but the Call
            button disappears for them.
          </p>
        </div>
      </div>

      {query.isLoading ? (
        <Skeleton className="h-20 w-full" />
      ) : query.isError ? (
        <p className="text-xs text-muted-foreground">
          Call preferences could not load right now. Your other preferences above still save
          normally.
        </p>
      ) : (
        <>
          <div className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border/60 bg-card/40 p-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground">Allow recruiters to call me</p>
              <p className="text-[11px] text-muted-foreground">
                {allowCalls
                  ? 'On: recruiters you released your number to may call.'
                  : 'Off: no recruiter calls, even if you released your number before.'}
              </p>
            </div>
            <Switch
              aria-label="Allow recruiters to call me"
              checked={allowCalls}
              onCheckedChange={(v) => {
                setAllowCalls(v);
                setDirty(true);
              }}
            />
          </div>

          <div className="space-y-1.5">
            <Label
              htmlFor="driver-preferred-call-times"
              className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Preferred call times (optional)
            </Label>
            <Input
              id="driver-preferred-call-times"
              value={callTimes}
              maxLength={200}
              disabled={!allowCalls}
              onChange={(e) => {
                setCallTimes(e.target.value);
                setDirty(true);
              }}
              placeholder="Weekdays 9 AM - 6 PM Central"
            />
            <p className="text-[11px] text-muted-foreground">
              Shown to recruiters who can call you, so they call at a good time.
            </p>
          </div>

          <Button
            variant="outline"
            className="min-h-11 w-full sm:w-auto"
            onClick={() => save.mutate()}
            disabled={save.isPending || !dirty}
          >
            <Save className="h-4 w-4" />
            {save.isPending ? 'Saving\u2026' : 'Save call preferences'}
          </Button>
        </>
      )}
    </div>
  );
}
