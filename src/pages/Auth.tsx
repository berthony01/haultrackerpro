import { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Truck, Mail, Lock, User, Briefcase, Users, Building2, Check, ArrowLeft } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { buildGoogleOAuthRedirectUrl, startGoogleSignIn } from '@/lib/googleOAuth';
import { toast } from 'sonner';
import SEOHead from '@/components/SEOHead';
import { trackSignUp, trackLogin } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import { isInternalTestEmail } from '@/lib/internalTestAccounts';
import { sanitizeNextPath, getCapabilityFromNext, resolveInitialAuthMode, type Capability } from '@/lib/authNavigation';
import { MARKETING } from '@/lib/marketingTokens';
import { MobileCollapse } from '@/components/marketing/PublicCollapse';

type AuthRole = 'driver' | 'recruiter';

const AMBER = MARKETING.amber;
const CTA_INK = MARKETING.ctaInk;
const NAVY_BG = MARKETING.bg;
const NAVY_SURFACE = MARKETING.surface;
const NAVY_CARD = MARKETING.card;
const NAVY_BORDER = MARKETING.borderStrong;
const TEXT_MUTED = MARKETING.textMuted;
const TEXT_DIM = MARKETING.textDim;

const CAPABILITIES: Array<{
  id: Capability;
  label: string;
  blurb: string;
  Icon: typeof Truck;
  nextDefault: string | null; // null = use intent=recruiter / driver default
}> = [
  {
    id: 'driver',
    label: 'Driver',
    blurb: 'Track loads, expenses, fuel logs, reports, and real profit.',
    Icon: Truck,
    nextDefault: null,
  },
  {
    id: 'recruiter',
    label: 'Recruiter / Carrier',
    blurb: 'Post structured opportunities, manage applicants, and recruit with transparency.',
    Icon: Briefcase,
    nextDefault: null,
  },
  {
    id: 'assistant',
    label: 'Driver Assistant',
    blurb: 'Help approved drivers manage trucking records and back-office tasks. Access begins through a driver invite.',
    Icon: Users,
    nextDefault: '/assistant',
  },
  {
    id: 'agency',
    label: 'Back-Office Agency',
    blurb: 'Create an agency workspace to manage approved driver clients.',
    Icon: Building2,
    nextDefault: '/agency',
  },
];

export default function Auth() {
  const { signIn, signUp } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'signup'>(() => resolveInitialAuthMode(location.search));
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', name: '' });
  const [emailSuggestion, setEmailSuggestion] = useState<string | null>(null);

  // Read & sanitize `next` once per location change.
  const safeNext = useMemo(() => {
    const params = new URLSearchParams(location.search);
    return sanitizeNextPath(params.get('next'));
  }, [location.search]);

  const intentParam = useMemo(() => {
    return new URLSearchParams(location.search).get('intent');
  }, [location.search]);

  // Initial capability: derive from `next` first, then `intent=recruiter`, else driver.
  const [capability, setCapability] = useState<Capability>(() => {
    const c = getCapabilityFromNext(safeNext);
    if (c) return c;
    if (intentParam === 'recruiter') return 'recruiter';
    return 'driver';
  });

  useEffect(() => {
    const c = getCapabilityFromNext(safeNext);
    if (c) setCapability(c);
    else if (intentParam === 'recruiter') setCapability('recruiter');
  }, [safeNext, intentParam]);

  // Onboarding role for handle_new_user(): only driver/recruiter are real
  // server-side intended_roles. Assistant/Agency are capabilities, not roles —
  // they default to 'driver' for sign-up but post-auth continuation routes
  // them to /assistant or /agency.
  const role: AuthRole = capability === 'recruiter' ? 'recruiter' : 'driver';
  const isRecruiter = capability === 'recruiter';

  // Persist recruiter intent for the reconciler (Google OAuth round-trip).
  useEffect(() => {
    try {
      if (capability === 'recruiter') sessionStorage.setItem('htp_auth_intent', 'recruiter');
      else sessionStorage.removeItem('htp_auth_intent');
    } catch {}
  }, [capability]);

  // Phase 1S-A8 — transient workspace choice hint consumed once by
  // `useViewMode` after capabilities resolve. Preference ONLY: it never
  // grants access and never rewrites `profiles.intended_role`. Written
  // eagerly so it survives both email/password sign-in and the Google
  // OAuth round-trip in the same tab. Assistant/Agency clear it so a
  // stale Driver/Recruiter choice cannot override their continuation.
  useEffect(() => {
    try {
      if (capability === 'driver' || capability === 'recruiter') {
        sessionStorage.setItem('htp_workspace_intent', capability);
      } else {
        sessionStorage.removeItem('htp_workspace_intent');
      }
    } catch {}
  }, [capability]);


  // Compute effective `next` for this capability. Manual capability switch
  // (e.g. user lands without ?next= and clicks Agency) overrides default.
  const effectiveNext: string | null = useMemo(() => {
    if (safeNext) return safeNext;
    const cap = CAPABILITIES.find((c) => c.id === capability);
    return cap?.nextDefault ?? null;
  }, [safeNext, capability]);

  const handleGoogleSignIn = async () => {
    if (googleLoading || loading) return;
    setGoogleLoading(true);
    try {
      // Build a redirect URL that the PublicRoute will honor after OAuth.
      // Recruiter keeps the legacy intent param; assistant/agency/driver
      // ride on the canonical `next` parameter.
      // Direct Supabase Google OAuth on the current origin (Gate A).
      // Works on haultrackerpro.com and haultrackerpro.pages.dev once
      // the Google provider and redirect allowlist are configured in
      // Supabase Auth. Until then this shows a plain message and email
      // sign-in is unaffected.
      const redirectTo = buildGoogleOAuthRedirectUrl(window.location.origin, {
        isRecruiter,
        effectiveNext,
      });
      const errorMessage = await startGoogleSignIn(supabase, redirectTo);
      if (errorMessage) {
        toast.error(errorMessage);
        setGoogleLoading(false);
        return;
      }
      // Success: browser is navigating to Google. Keep the loading
      // state so the button cannot be double-tapped mid-redirect.
    } catch {
      toast.error("Couldn't start Google sign-in. Please try again, or sign in with your email and password.");
      setGoogleLoading(false);
    }
  };

  const DOMAIN_TYPOS: Record<string, string> = {
    'gmail.comm': 'gmail.com',
    'gmail.con': 'gmail.com',
    'gmial.com': 'gmail.com',
    'gmaill.com': 'gmail.com',
    'yahoo.con': 'yahoo.com',
    'yaho.com': 'yahoo.com',
    'outlook.con': 'outlook.com',
    'hotmail.con': 'hotmail.com',
    'hotmial.com': 'hotmail.com',
    'icloud.con': 'icloud.com',
  };
  const suggestEmailFix = (email: string): string | null => {
    const at = email.lastIndexOf('@');
    if (at < 0) return null;
    const local = email.slice(0, at);
    const domain = email.slice(at + 1).toLowerCase();
    const fix = DOMAIN_TYPOS[domain];
    return fix ? `${local}@${fix}` : null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'signup') {
      const suggested = suggestEmailFix(form.email.trim());
      if (suggested && suggested !== form.email.trim()) {
        setEmailSuggestion(suggested);
        return;
      }
    }
    await submitAuth();
  };

  const submitAuth = async () => {
    setEmailSuggestion(null);
    setLoading(true);
    try {
      if (mode === 'signup') {
        const { error } = await signUp(form.email, form.password, form.name, role, {
          emailRedirectNext: effectiveNext,
          signupCapability: capability,
        });
        if (error) throw error;
        trackSignUp('email');
        if (!isInternalTestEmail(form.email)) {
          supabase.functions
            .invoke('send-transactional-email', {
              body: {
                templateName: 'lifecycle-day0',
                recipientEmail: form.email,
                idempotencyKey: `lifecycle-day0-${form.email.toLowerCase().trim()}`,
                templateData: { name: form.name },
              },
            })
            .catch(() => {});
        }
        setConfirmationEmail(form.email.trim());
        setResent(false);
        toast.success('Check your email to confirm your account!');
      } else {
        const { error } = await signIn(form.email, form.password);
        if (error) throw error;
        trackLogin('email');
        // Honor capability selection: if user picked Assistant/Agency on /auth
        // without ?next=, route to the matching workspace. ProtectedRoute will
        // also respect any pre-set ?next= via resolvePostAuthDestination.
        if (effectiveNext) {
          navigate(effectiveNext, { replace: true });
        }
      }
    } catch (err: any) {
      toast.error(err.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };


  const handleResendConfirmation = async () => {
    const email = (confirmationEmail ?? form.email).trim();
    if (!email || resending) return;
    setResending(true);
    try {
      const emailRedirectTo = effectiveNext
        ? `${window.location.origin}/auth?next=${encodeURIComponent(effectiveNext)}`
        : window.location.origin;
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email,
        options: { emailRedirectTo },
      });
      if (error) throw error;
      setResent(true);
      toast.success('Confirmation email sent again. Check your inbox and spam folder.');
    } catch (err: any) {
      toast.error(err.message || 'Could not resend the confirmation email. Try again in a minute.');
    } finally {
      setResending(false);
    }
  };

  const destinationLabel = (() => {
    if (!effectiveNext) return null;
    if (capability === 'assistant') return 'your Assistant workspace';
    if (capability === 'agency') return 'your Agency workspace';
    if (capability === 'recruiter') return 'your Recruiter workspace';
    if (effectiveNext.startsWith('/find-work') || effectiveNext.includes('opportunit')) return 'Find Work';
    return 'your dashboard';
  })();

  const titles: Record<Capability, { login: string; signup: string }> = {
    driver: { login: 'Welcome back, driver', signup: 'Create your driver account' },
    recruiter: { login: 'Welcome back, recruiter', signup: 'Create your recruiter account' },
    assistant: { login: 'Continue to Assistant Access Center', signup: 'Create your account for Assistant Access' },
    agency: { login: 'Continue to Agency Console', signup: 'Create your account to start an agency workspace' },
  };
  const title = titles[capability][mode];

  const helpers: Record<Capability, string> = {
    driver: 'Track your real profit, manage loads, compare opportunities, and get a guided setup after sign up.',
    recruiter: 'Add the recruiter workspace, complete the required recruiter details, and accept the current posting terms. Complete, active recruiter workspaces can post standard opportunities without admin approval; Verified Recruiter badge review is separate and optional.',
    assistant: 'Driver Assistant access begins through a driver invite or approved delegation. Create an account, then ask a driver to invite you. We do not auto-grant access to any driver account.',
    agency: 'Create a personal agency workspace, publish service packages, share your private agency request link, and manage approved driver clients. We do not process service payments or guarantee income.',
  };
  const helper = helpers[capability];

  return (
    <div className="min-h-dvh px-3 py-2 lg:px-4 lg:py-8" style={{ background: NAVY_BG }}>
      <SEOHead title="Sign in | HaulTrackerPro" description="Sign in to HaulTrackerPro." path="/auth" noindex />
      <div className="max-w-5xl mx-auto">
        <button
          onClick={() => navigate('/')}
          className="flex min-h-[44px] items-center gap-1.5 text-xs font-medium mb-1 lg:mb-6"
          style={{ color: TEXT_DIM }}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to home
        </button>

        <div className="grid md:grid-cols-[1fr_minmax(0,440px)] gap-2 lg:gap-8 items-start">
          {/* Side panel */}
          <aside className="order-1 space-y-3 md:order-1 lg:space-y-6">
            <div className="hidden items-center gap-2 lg:flex">
              <div
                className="inline-flex items-center justify-center rounded-2xl p-3"
                style={{ background: AMBER }}
              >
                <Truck className="h-7 w-7" style={{ color: CTA_INK }} />
              </div>
              <span className="text-2xl font-black tracking-tight text-white">HaulTrackerPro</span>
            </div>
            <h1 className="text-xl font-black leading-tight tracking-tight text-white sm:text-4xl lg:text-3xl">
              Choose how you want to start.
            </h1>
            <MobileCollapse label="who each choice is for" testid="auth-who-toggle">
              <p className="pt-2 text-sm lg:pt-0" style={{ color: TEXT_MUTED }}>
                HaulTrackerPro serves drivers, recruiters, driver assistants, and back-office agencies. Pick the
                capability that matches what you want to do today — you can use more than one over time.
              </p>
              <ul className="space-y-2 pt-3 lg:hidden">
                {CAPABILITIES.map((c) => (
                  <li key={c.id} className="text-xs leading-snug" style={{ color: TEXT_MUTED }}>
                    <span className="font-bold text-white">{c.label}: </span>{c.blurb}
                  </li>
                ))}
              </ul>
            </MobileCollapse>

            <div className="grid grid-cols-4 gap-1.5 lg:grid-cols-2 lg:gap-3">
              {CAPABILITIES.map((c) => {
                const active = capability === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCapability(c.id);
                      // Sync URL so refresh / sharing preserves the chosen capability.
                      // Recruiter keeps the legacy intent param; assistant/agency
                      // use the canonical `next` parameter; driver clears both.
                      const params = new URLSearchParams(location.search);
                      params.delete('intent');
                      params.delete('next');
                      if (c.id === 'recruiter') params.set('intent', 'recruiter');
                      else if (c.nextDefault) params.set('next', c.nextDefault);
                      const qs = params.toString();
                      navigate(
                        { pathname: '/auth', search: qs ? `?${qs}` : '' },
                        { replace: true },
                      );
                    }}
                    aria-pressed={active}
                    aria-label={`Select ${c.label} capability`}
                    className={cn(
                      'min-h-[52px] lg:min-h-[44px] text-center lg:text-left rounded-xl border p-2 lg:p-4 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F1115]',
                      active ? 'ring-2' : 'hover:border-white/20',
                    )}
                    style={{
                      background: NAVY_CARD,
                      borderColor: active ? AMBER : NAVY_BORDER,
                      boxShadow: active ? `0 0 0 3px hsl(25 95% 53% / 0.15)` : undefined,
                    }}
                  >
                    <div className="flex flex-col items-center gap-1 lg:flex-row lg:gap-2">
                      <c.Icon className="h-4 w-4" style={{ color: active ? AMBER : TEXT_MUTED }} />
                      <span className="font-bold text-xs leading-tight lg:text-sm text-white">{c.label}</span>
                    </div>
                    <p className="mt-1.5 hidden text-xs leading-snug lg:block" style={{ color: TEXT_MUTED }}>
                      {c.blurb}
                    </p>
                  </button>
                );
              })}
            </div>

            {effectiveNext && (
              <div
                className="rounded-lg border px-3 py-2 text-xs flex items-start gap-2"
                style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER, color: TEXT_MUTED }}
              >
                <Check className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: AMBER }} />
                <span>After sign-in you will continue to {destinationLabel}.</span>
              </div>
            )}
          </aside>

          {/* Auth card */}
          <div
            className="order-2 w-full rounded-2xl border p-3 lg:p-8 shadow-2xl backdrop-blur md:order-2"
            style={{
              background: NAVY_CARD,
              borderColor: NAVY_BORDER,
              boxShadow: '0 30px 80px -20px rgba(0,0,0,0.6)',
            }}
          >
            <div className="space-y-0.5 mb-2 lg:mb-5">
              <h2 className="text-lg font-bold text-white text-center">{title}</h2>
              <p className="text-xs text-center" style={{ color: TEXT_MUTED }}>
                {helper}
              </p>
              <p className="pt-1 text-center text-xs font-semibold text-white">
                {mode === 'signup' ? 'Free to start. No credit card required.' : 'Welcome back. Your records stay private to your account.'}
              </p>
            </div>

            {confirmationEmail && (
              <div
                role="status"
                data-testid="confirmation-panel"
                className="mb-5 space-y-3 rounded-xl border p-4 text-sm"
                style={{ background: NAVY_SURFACE, borderColor: NAVY_BORDER, color: TEXT_MUTED }}
              >
                <p className="font-bold text-white">Check your email to confirm your account</p>
                <p>
                  We sent a confirmation link to <span className="font-semibold text-white">{confirmationEmail}</span>.
                  Open it to finish creating your account. Check spam or promotions if it does not arrive in a few minutes.
                </p>
                {resent && <p className="font-semibold text-white">A new confirmation email is on its way.</p>}
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    onClick={handleResendConfirmation}
                    disabled={resending}
                    className="min-h-[44px] rounded-xl font-bold"
                    style={{ background: AMBER, color: CTA_INK }}
                  >
                    {resending ? 'Sending…' : 'Resend confirmation email'}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-[44px] rounded-xl border-white/20 bg-transparent text-white hover:bg-white/10 hover:text-white"
                    onClick={() => { setConfirmationEmail(null); setResent(false); }}
                  >
                    Use a different email
                  </Button>
                </div>
              </div>
            )}

            <Button
              type="button"
              variant="outline"
              onClick={handleGoogleSignIn}
              disabled={googleLoading || loading}
              className="w-full h-12 text-base font-semibold border-2 bg-white text-slate-900 hover:bg-white/90 hover:text-slate-900"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#EA4335"
                  d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.74-6-6.1s2.7-6.1 6-6.1c1.88 0 3.14.8 3.86 1.49l2.63-2.54C16.78 3.4 14.6 2.5 12 2.5 6.76 2.5 2.5 6.76 2.5 12S6.76 21.5 12 21.5c6.94 0 9.5-4.87 9.5-9.5 0-.64-.07-1.13-.16-1.6H12z"
                />
              </svg>
              {googleLoading ? 'Connecting...' : 'Continue with Google'}
            </Button>

            <div className="relative my-2.5 lg:my-4">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t" style={{ borderColor: NAVY_BORDER }} />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="px-2" style={{ background: NAVY_CARD, color: TEXT_DIM }}>
                  or continue with
                </span>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-2.5 lg:space-y-4">
              {mode === 'signup' && (
                <div>
                  <Label htmlFor="name" className="flex items-center gap-1.5 text-white/90">
                    <User className="h-3 w-3" /> Display Name
                  </Label>
                  <Input
                    id="name"
                    name="name"
                    autoComplete="name"
                    placeholder="Your name"
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    required
                    className="bg-white/5 border-white/10 text-white placeholder:text-white/50"
                  />
                </div>
              )}
              <div>
                <Label htmlFor="email" className="flex items-center gap-1.5 text-white/90">
                  <Mail className="h-3 w-3" /> Email
                </Label>
                <Input
                  id="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={(e) => { setForm((p) => ({ ...p, email: e.target.value })); setEmailSuggestion(null); }}
                  required
                  className="bg-white/5 border-white/10 text-white placeholder:text-white/50"
                />
              </div>
              {emailSuggestion && (
                <div role="alert" className="rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-white">
                  <p>Did you mean <span className="font-semibold">{emailSuggestion}</span>?</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      size="sm"
                      className="rounded-lg font-bold"
                      style={{ background: AMBER, color: CTA_INK }}
                      onClick={() => {
                        setForm((p) => ({ ...p, email: emailSuggestion }));
                        setEmailSuggestion(null);
                        toast.info(`Email updated to ${emailSuggestion}. Click Create Account to continue.`);
                      }}
                    >
                      Use {emailSuggestion}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="rounded-lg border-white/20 bg-transparent text-white hover:bg-white/10"
                      onClick={() => { void submitAuth(); }}
                    >
                      Keep {form.email.trim()}
                    </Button>
                  </div>
                </div>
              )}
              <div>
                <Label htmlFor="password" className="flex items-center gap-1.5 text-white/90">
                  <Lock className="h-3 w-3" /> Password
                </Label>
                <Input
                  id="password"
                  name="password"
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  type="password"
                  placeholder="••••••••"
                  value={form.password}
                  onChange={(e) => setForm((p) => ({ ...p, password: e.target.value }))}
                  required
                  minLength={6}
                  className="bg-white/5 border-white/10 text-white placeholder:text-white/50"
                />
                {mode === 'signup' && (
                  <p className="mt-1.5 text-xs" style={{ color: TEXT_MUTED }}>
                    Use at least 6 characters. Longer is stronger.
                  </p>
                )}
              </div>
              <Button
                type="submit"
                className="w-full h-12 rounded-xl text-base font-bold"
                disabled={loading}
                style={{ background: AMBER, color: CTA_INK }}
              >
                {loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}
              </Button>
            </form>

            {mode === 'login' && (
              <div className="mt-3 text-center">
                <button
                  type="button"
                  onClick={async () => {
                    if (!form.email) {
                      toast.error('Enter your email first, then click Forgot password');
                      return;
                    }
                    try {
                      const { error } = await supabase.auth.resetPasswordForEmail(form.email, {
                        redirectTo: `${window.location.origin}/reset-password`,
                      });
                      if (error) throw error;
                      toast.success('Check your email for a password reset link!');
                    } catch (err: any) {
                      toast.error(err.message || 'Failed to send reset email');
                    }
                  }}
                  className="text-xs hover:underline"
                  style={{ color: TEXT_MUTED }}
                >
                  Forgot password?
                </button>
              </div>
            )}

            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => { setConfirmationEmail(null); setMode((m) => (m === 'login' ? 'signup' : 'login')); }}
                className="inline-flex min-h-[44px] items-center text-sm font-semibold hover:underline"
                style={{ color: AMBER }}
              >
                {mode === 'login' ? "Don't have an account? Sign up" : 'Already have an account? Sign in'}
              </button>
            </div>
            <p className="mt-1 lg:mt-4 flex flex-wrap items-center justify-center gap-x-1 text-center text-xs leading-relaxed" style={{ color: TEXT_MUTED }}>
              <span>By continuing you agree to our</span>
              <a href="/terms" className="inline-flex min-h-[44px] items-center px-1 font-semibold text-white underline underline-offset-2">Terms</a>
              <span>and</span>
              <a href="/privacy" className="inline-flex min-h-[44px] items-center px-1 font-semibold text-white underline underline-offset-2">Privacy Policy</a>
              <span>. We do not sell your data.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
