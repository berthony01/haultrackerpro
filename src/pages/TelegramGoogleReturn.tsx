import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Truck } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { startGoogleSignIn } from '@/lib/googleOAuth';
import { MINI_APP_BOT_URL } from '@/lib/telegramMiniApp';
import {
  completeGoogleHandoff,
  googleHandoffErrorMessage,
  googleHandoffReturnUrl,
  isValidHandoffCode,
} from '@/lib/telegramGoogleHandoff';

const STORAGE_KEY = 'htp_telegram_google_handoff';

/**
 * Real-browser half of Mini App Google sign-in. Google blocks OAuth inside
 * Telegram's embedded webview, so this page runs in the phone's browser:
 * finish Google sign-in here, confirm the account, then return to Telegram
 * where the Mini App shows the same email for a final confirm.
 */
export default function TelegramGoogleReturn() {
  const { user, loading } = useAuth();
  const [code, setCode] = useState<string | null>(null);
  const [phase, setPhase] = useState<'ready' | 'google' | 'completing' | 'done' | 'error'>('ready');
  const [message, setMessage] = useState('');
  const codeRead = useRef(false);

  useEffect(() => {
    if (codeRead.current) return;
    codeRead.current = true;
    const params = new URLSearchParams(window.location.search);
    const fromUrl = params.get('handoff');
    let stored: string | null = null;
    try { stored = sessionStorage.getItem(STORAGE_KEY); } catch { /* storage optional */ }
    const candidate = isValidHandoffCode(fromUrl) ? fromUrl : isValidHandoffCode(stored) ? stored : null;
    if (candidate) {
      try { sessionStorage.setItem(STORAGE_KEY, candidate); } catch { /* storage optional */ }
    }
    // Strip the handoff code (and any OAuth fragment) from the visible URL
    // so it is not copied, logged, or sent to analytics.
    window.history.replaceState(window.history.state, '', '/telegram-google');
    setCode(candidate);
    if (!candidate) {
      setPhase('error');
      setMessage('This Google sign-in link is missing or expired. Go back to Telegram, open the Mini App, and tap Continue with Google again.');
    }
  }, []);

  const handleGoogle = async () => {
    if (!code || phase === 'google') return;
    setPhase('google');
    setMessage('');
    const redirectTo = googleHandoffReturnUrl(window.location.origin, code);
    const errorMessage = await startGoogleSignIn(supabase, redirectTo);
    if (errorMessage) {
      setPhase('error');
      setMessage(errorMessage);
    }
    // Success: browser is navigating to Google and returns to this page.
  };

  const handleComplete = async () => {
    if (!code || phase === 'completing') return;
    setPhase('completing');
    setMessage('');
    const result = await completeGoogleHandoff(code);
    if (result.status === 'approved') {
      try { sessionStorage.removeItem(STORAGE_KEY); } catch { /* storage optional */ }
      setPhase('done');
    } else {
      setPhase('error');
      setMessage(googleHandoffErrorMessage(result.errorCode));
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground">
      <Card className="w-full max-w-md space-y-5 border-border/60 p-5 sm:p-7">
        <div>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Truck className="h-5 w-5" />
          </span>
          <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-primary">HaulTrackerPro inside Telegram</p>
          <h1 className="mt-2 text-2xl font-bold">Finish Google sign-in</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            Google does not allow sign-in inside Telegram, so this step happens in your phone browser.
            Finish here, then go back to Telegram. The Mini App will show your email and ask you to confirm before it signs you in and links your Telegram account.
          </p>
        </div>

        {loading ? (
          <p role="status" className="text-sm text-muted-foreground">Checking your sign-in…</p>
        ) : phase === 'done' ? (
          <div className="space-y-4">
            <p role="status" className="flex items-start gap-2 text-sm leading-relaxed">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
              <span>Google sign-in is ready for <strong className="break-all">{user?.email}</strong>. Go back to Telegram, open the Mini App, and confirm that email to finish.</span>
            </p>
            <Button className="min-h-11 w-full" asChild>
              <a href={MINI_APP_BOT_URL} target="_blank" rel="noopener noreferrer">Return to Telegram</a>
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            {message && <p role="status" className="text-sm leading-relaxed text-muted-foreground">{message}</p>}
            {user ? (
              <>
                <p className="text-sm leading-relaxed">
                  This browser is signed in as <strong className="break-all">{user.email}</strong>.
                  Use this account for the Telegram Mini App?
                </p>
                <Button className="min-h-11 w-full" disabled={!code || phase === 'completing'} onClick={() => { void handleComplete(); }}>
                  {phase === 'completing' ? 'Please wait…' : 'Use this account for Telegram'}
                </Button>
                <Button className="min-h-11 w-full" variant="outline" disabled={!code || phase === 'google'} onClick={() => { void handleGoogle(); }}>
                  {phase === 'google' ? 'Connecting…' : 'Use a different Google account'}
                </Button>
              </>
            ) : (
              <>
                <Button className="min-h-11 w-full" disabled={!code || phase === 'google'} onClick={() => { void handleGoogle(); }}>
                  {phase === 'google' ? 'Connecting…' : 'Continue with Google'}
                </Button>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Use the Google account for your HaulTrackerPro account. If you were invited, use the exact email on your invitation.
                  You can also <Link to="/auth" className="underline underline-offset-4">sign in on the website</Link> and return to this page.
                </p>
              </>
            )}
          </div>
        )}
      </Card>
    </main>
  );
}
