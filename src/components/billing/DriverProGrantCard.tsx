import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useDriverProGrant } from '@/hooks/useDriverProGrant';
import { useSubscription } from '@/hooks/useSubscription';
import {
  grantDaysRemaining,
  grantDisplayState,
  plainGrantError,
} from '@/lib/driverProGrant';

/**
 * Claim / active card for the existing-driver free Driver Pro month.
 * Renders nothing for accounts with no grant row, a lapsed grant, or a
 * finished grant, so the rest of the app looks exactly as before.
 * Audit fixes D-1/D-2: also renders nothing when the holder already has
 * Pro (no claim offer to an already-Pro driver) and never claims the
 * free month is active once the subscription row is no longer the
 * no-card grant row (subscribe then cancel inside the window).
 */
export function DriverProGrantCard({ onClaimed }: { onClaimed?: () => void }) {
  const { grant, claimGrant, claiming } = useDriverProGrant();
  const subscription = useSubscription();
  const [msg, setMsg] = useState<string | null>(null);
  const display = grantDisplayState(grant, subscription);

  if (display === 'active' && grant?.ends_at) {
    return (
      <Card className="flex h-full flex-col p-4 lg:p-5 border-primary/40" data-testid="driver-pro-grant-active">
        <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
          Thank you for being here early
        </p>
        <h3 className="mt-1 text-lg font-black">Your free Driver Pro month is active</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {grantDaysRemaining(grant.ends_at)} days remaining. It ends{' '}
          {new Date(grant.ends_at).toLocaleDateString()}. No card is on file for
          this month, nothing renews, and nothing will be charged. After that
          date you return to the Free plan and your data stays, unless you
          choose to subscribe.
        </p>
        <div className="mt-auto pt-4">
          <Button asChild variant="outline" className="min-h-11 w-full">
            <Link to="/pricing">See Driver Pro pricing</Link>
          </Button>
        </div>
      </Card>
    );
  }

  if (display !== 'claim' || !grant) return null;

  return (
    <Card className="flex h-full flex-col p-4 lg:p-5 border-primary/30" data-testid="driver-pro-grant-claim">
      <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-primary">
        Thank you for being here early
      </p>
      <h3 className="mt-1 text-lg font-black">Claim your free month of Driver Pro</h3>
      <p className="mt-1 text-sm text-muted-foreground">
        Because your driver account was here before our Dec 20, 2026 move, you
        get 30 days of Driver Pro free. No card required. The 30 days start
        when you tap Claim, not before, so claim when you are ready to use it.
        Claim by {new Date(grant.claim_deadline).toLocaleDateString()}.
      </p>
      <p className="mt-2 text-sm font-semibold">
        When the month ends you return to the Free plan automatically. Nothing
        is charged and your data stays. This free month replaces the 7-day
        Driver Pro trial on your account.
      </p>
      <div className="mt-auto pt-4">
        <Button
          className="min-h-11 w-full"
          disabled={claiming}
          onClick={async () => {
            setMsg(null);
            try {
              await claimGrant();
              setMsg('Your free Driver Pro month has started.');
              onClaimed?.();
            } catch (e) {
              setMsg(plainGrantError(e));
            }
          }}
        >
          {claiming ? 'Claiming…' : 'Claim my free month'}
        </Button>
        {msg && (
          <p role="status" className="mt-2 text-sm text-muted-foreground">
            {msg}
          </p>
        )}
      </div>
    </Card>
  );
}
