import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card } from '@/components/ui/card';
import { invitePathFromInput, isDriverMiniAppView, miniAppPath, readMiniAppRuntime, type MiniAppView } from '@/lib/telegramMiniApp';
import { supabase } from '@/integrations/supabase/client';
import {
  googleHandoffErrorMessage,
  isValidHandoffCode,
  openGoogleHandoffBrowser,
  pollGoogleHandoff,
  redeemGoogleHandoff,
  startGoogleHandoff,
} from '@/lib/telegramGoogleHandoff';

type Mode = 'choose' | 'sign-in' | 'sign-up' | 'invite';
type Intent = 'driver' | 'recruiter';

export function MiniAppAuth({ view }: { view: MiniAppView }) {
  const { signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('choose');
  const [intent, setIntent] = useState<Intent>(isDriverMiniAppView(view) || view === 'home' ? 'driver' : 'recruiter');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [invite, setInvite] = useState('');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  // Google handoff: Google blocks sign-in inside Telegram's webview, so the
  // browser step happens outside and this screen waits, then confirms the
  // exact email before redeeming. Email/password below stays available.
  const [googlePhase, setGooglePhase] = useState<'idle' | 'starting' | 'waiting' | 'approved' | 'redeeming'>('idle');
  const [googleEmail, setGoogleEmail] = useState('');
  const googleCode = useRef<string | null>(null);
  const googlePolling = useRef(false);

  const pollGoogle = async () => {
    const code = googleCode.current;
    if (!code || googlePolling.current) return;
    googlePolling.current = true;
    try {
      const result = await pollGoogleHandoff(code);
      if (googleCode.current !== code) return;
      if (result.status === 'approved' && result.email) {
        setGoogleEmail(result.email);
        setGooglePhase('approved');
        setMessage('');
      } else if (result.errorCode) {
        googleCode.current = null;
        setGooglePhase('idle');
        setMessage(googleHandoffErrorMessage(result.errorCode));
      }
      // status pending: keep waiting for the browser step.
    } finally {
      googlePolling.current = false;
    }
  };

  useEffect(() => {
    if (googlePhase !== 'waiting') return;
    const interval = setInterval(() => { void pollGoogle(); }, 3000);
    const runtime = readMiniAppRuntime();
    const recheck = () => { void pollGoogle(); };
    runtime?.onEvent('activated', recheck);
    window.addEventListener('focus', recheck);
    return () => {
      clearInterval(interval);
      runtime?.offEvent('activated', recheck);
      window.removeEventListener('focus', recheck);
    };
    // pollGoogle reads refs/state setters only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [googlePhase]);

  const startGoogle = async () => {
    if (busy || googlePhase === 'starting' || googlePhase === 'redeeming') return;
    setGooglePhase('starting');
    setMessage('');
    const result = await startGoogleHandoff(view, mode === 'sign-up' ? 'sign-up' : 'sign-in', intent);
    if (!isValidHandoffCode(result.code)) {
      setGooglePhase('idle');
      setMessage(googleHandoffErrorMessage(result.errorCode));
      return;
    }
    googleCode.current = result.code;
    setGooglePhase('waiting');
    openGoogleHandoffBrowser(result.code);
  };

  const cancelGoogle = () => {
    googleCode.current = null;
    setGooglePhase('idle');
    setGoogleEmail('');
    setMessage('');
  };

  const confirmGoogle = async () => {
    const code = googleCode.current;
    if (!code || googlePhase !== 'approved') return;
    setGooglePhase('redeeming');
    setMessage('');
    const result = await redeemGoogleHandoff(code);
    if (!result.tokenHash) {
      googleCode.current = null;
      setGooglePhase('idle');
      setMessage(googleHandoffErrorMessage(result.errorCode));
      return;
    }
    const { error } = await supabase.auth.verifyOtp({ token_hash: result.tokenHash, type: 'magiclink' });
    googleCode.current = null;
    if (error) {
      setGooglePhase('idle');
      setMessage('Google sign-in could not be completed. Please try again, or sign in with email and password.');
      return;
    }
    // New-account intent chosen before leaving for Google. Recruiter rides
    // the existing reconciler hint plus its server RPC; driver uses the
    // existing self-activation RPC. Neither grants a privileged role.
    if (result.purpose === 'sign-up' && result.intent === 'recruiter') {
      try { sessionStorage.setItem('htp_auth_intent', 'recruiter'); } catch { /* storage optional */ }
      void supabase.rpc('apply_recruiter_intent');
    } else if (result.purpose === 'sign-up' && result.intent === 'driver') {
      void supabase.rpc('activate_my_driver_workspace');
    }
    // Session is live: parent swaps to the workspace for this same view and
    // the Telegram identity links automatically.
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const email = form.email.trim();
      const result = mode === 'sign-up'
        ? await signUp(email, form.password, form.name.trim(), intent, {
            emailRedirectNext: miniAppPath(intent === 'driver' && view === 'home' ? 'today' : view),
            signupCapability: intent,
          })
        : await signIn(email, form.password);
      if (result.error) {
        setMessage(mode === 'sign-up'
          ? 'Account creation could not be completed. Check your details, or sign in if you already have an account.'
          : 'Sign-in could not be completed. Check your email and password and confirm your email address.');
      } else if (mode === 'sign-up') {
        setForm(previous => ({ ...previous, password: '' }));
        setMessage('Check your email to confirm your account. Then return to this Mini App and sign in. This Telegram account links automatically after sign-in.');
      }
      // Sign-in success: parent swaps to the workspace for this same view and
      // the Telegram identity links automatically. No website trip.
    } catch { setMessage('The connection could not be completed. Please try again.'); }
    finally { setBusy(false); }
  };

  const openInvite = () => {
    const path = invitePathFromInput(invite);
    if (!path) { setMessage('Paste the full invite link your company or driver sent you.'); return; }
    navigate(path);
  };

  return <Card className="mx-auto w-full max-w-md space-y-5 border-border/60 p-5 sm:p-7">
    <div>
      <p className="text-xs font-semibold uppercase tracking-widest text-primary">HaulTrackerPro inside Telegram</p>
      <h1 className="mt-2 text-2xl font-bold">
        {mode === 'choose' ? 'Get set up here' : mode === 'sign-in' ? 'Welcome back' : mode === 'invite' ? 'Use your invite' : intent === 'driver' ? 'Create your driver account' : 'Create your recruiter account'}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {mode === 'choose' && 'Create an account, sign in, or use an invite. Email and invite stay right here; Google takes one short step in your phone browser, then returns here. Your Telegram account links automatically after sign-in.'}
        {mode === 'sign-in' && 'Sign in to continue inside Telegram. You return to the door you opened, with only the tools your account is granted.'}
        {mode === 'sign-up' && (intent === 'driver'
          ? 'Free driver account: your loads, expenses and money stay private to you.'
          : 'Recruiter account: complete your company profile next, then post and hire.')}
        {mode === 'invite' && 'Dispatcher, safety, assistant and agency access is invite-only. Paste your invite link, or sign in with the exact email on your invitation.'}
      </p>
    </div>

    {mode === 'choose' && <div className="grid gap-3">
      <Button className="min-h-12 w-full" onClick={() => { setMode('sign-up'); setMessage(''); }}>Create account</Button>
      <Button className="min-h-12 w-full" variant="outline" onClick={() => { setMode('sign-in'); setMessage(''); }}>I already have an account</Button>
      <Button className="min-h-12 w-full" variant="outline" onClick={() => { setMode('invite'); setMessage(''); }}>I have an invite</Button>
      <p className="text-xs leading-relaxed text-muted-foreground">Roles are never self-declared. Driver and recruiter accounts can be created here; dispatcher and safety seats are granted by a company invite.</p>
    </div>}

    {mode === 'invite' && <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="mini-invite">Invite link</Label>
        <Input id="mini-invite" inputMode="url" autoComplete="off" placeholder="Paste your invite link" value={invite} onChange={event => setInvite(event.target.value)} />
      </div>
      {message && <p role="status" className="text-sm leading-relaxed text-muted-foreground">{message}</p>}
      <Button className="min-h-11 w-full" onClick={openInvite}>Open invite</Button>
      <Button className="min-h-11 w-full" variant="outline" onClick={() => { setMode('sign-in'); setMessage(''); }}>Sign in with invited email</Button>
    </div>}

    {(mode === 'sign-in' || mode === 'sign-up') && <div className="space-y-3">
      {googlePhase === 'approved' || googlePhase === 'redeeming' ? <>
        <p role="status" className="text-sm leading-relaxed">
          Google sign-in is ready for <strong className="break-all">{googleEmail}</strong>.
          Confirm this is your HaulTracker account. This Telegram account will link to it automatically.
        </p>
        <Button className="min-h-11 w-full" disabled={googlePhase === 'redeeming'} onClick={() => { void confirmGoogle(); }}>
          {googlePhase === 'redeeming' ? 'Please wait…' : 'Confirm and sign in'}
        </Button>
        <Button className="min-h-11 w-full" variant="outline" disabled={googlePhase === 'redeeming'} onClick={cancelGoogle}>Use a different account</Button>
      </> : googlePhase === 'waiting' ? <>
        <p role="status" className="text-sm leading-relaxed text-muted-foreground">
          Finish Google sign-in in your phone browser, then come back here. Google does not allow sign-in inside Telegram, so that one step happens outside. This screen checks automatically.
        </p>
        <Button className="min-h-11 w-full" onClick={() => { void pollGoogle(); }}>I finished in the browser</Button>
        <Button className="min-h-11 w-full" variant="outline" onClick={() => { if (googleCode.current) openGoogleHandoffBrowser(googleCode.current); }}>Open browser step again</Button>
        <Button className="min-h-11 w-full" variant="ghost" onClick={cancelGoogle}>Cancel Google sign-in</Button>
      </> : <>
        <Button className="min-h-11 w-full" variant="outline" disabled={busy || googlePhase === 'starting'} onClick={() => { void startGoogle(); }}>
          {googlePhase === 'starting' ? 'Connecting…' : 'Continue with Google'}
        </Button>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Google opens in your phone browser because Google blocks sign-in inside Telegram. Finish there, come back here, and confirm your email. {mode === 'sign-up' ? 'Your account type choice above is kept.' : 'Use the Google account for your existing HaulTracker account.'}
        </p>
      </>}
      <div className="flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">or use email</span>
        <span className="h-px flex-1 bg-border" />
      </div>
    </div>}

    {(mode === 'sign-in' || mode === 'sign-up') && <form onSubmit={submit} className="space-y-4">
      {mode === 'sign-up' && <>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Account type">
          <Button type="button" className="min-h-11" variant={intent === 'driver' ? 'default' : 'outline'} aria-pressed={intent === 'driver'} onClick={() => setIntent('driver')}>I drive</Button>
          <Button type="button" className="min-h-11" variant={intent === 'recruiter' ? 'default' : 'outline'} aria-pressed={intent === 'recruiter'} onClick={() => setIntent('recruiter')}>I recruit / hire</Button>
        </div>
        <p className="text-xs text-muted-foreground">Dispatcher or safety? Those seats come from a company invite, not signup.</p>
        <div className="space-y-2"><Label htmlFor="mini-name">Your name</Label><Input id="mini-name" autoComplete="name" maxLength={120} required value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></div>
      </>}
      <div className="space-y-2"><Label htmlFor="mini-email">Email</Label><Input id="mini-email" type="email" autoComplete="email" maxLength={254} required value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></div>
      <div className="space-y-2"><Label htmlFor="mini-password">Password</Label><Input id="mini-password" type="password" autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'} minLength={mode === 'sign-up' ? 8 : undefined} maxLength={128} required value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} /></div>
      {message && <p role="status" className="text-sm leading-relaxed text-muted-foreground">{message}</p>}
      <Button className="min-h-11 w-full" type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : intent === 'driver' ? 'Create driver account' : 'Create recruiter account'}</Button>
    </form>}

    {mode !== 'choose' && <Button className="min-h-11 w-full whitespace-normal" variant="ghost" disabled={busy} onClick={() => { setMode('choose'); setMessage(''); setForm(previous => ({ ...previous, password: '' })); }}>Back to setup options</Button>}
    <p className="text-xs text-muted-foreground">By continuing, you agree to the <a href="https://haultrackerpro.com/terms" target="_blank" rel="noopener noreferrer" className="underline">Terms</a> and <a href="https://haultrackerpro.com/privacy" target="_blank" rel="noopener noreferrer" className="underline">Privacy Policy</a>.</p>
  </Card>;
}
