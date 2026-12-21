import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft, Building2, Phone, ShieldCheck, CreditCard, ExternalLink,
  HelpCircle, BookOpen, Sparkles, ListChecks, LogOut, Trash2, Mail,
  FileText, Shield, AlertTriangle, CheckCircle2, Clock,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { useRecruiterProfile } from '@/hooks/opportunities/useRecruiterProfile';
import { useRecruiterBilling, RECRUITER_PLAN_LABELS, type RecruiterCheckoutFailure } from '@/hooks/opportunities/useRecruiterBilling';
import { DeleteAccountModal } from '@/components/DeleteAccountModal';
import { SendFeedbackModal } from '@/components/SendFeedbackModal';
import { NotificationPreferencesPanel } from '@/components/notifications/NotificationPreferencesPanel';
import { TelegramConnectionSection } from '@/components/TelegramConnectionSection';
import { DispatchTelegramGroupSection } from '@/components/opportunities/recruiter/DispatchTelegramGroupSection';
import {
  isLocalRecruiterTrial,
  recruiterBillingFieldLabel,
} from '@/lib/opportunities/recruiterBillingState';


interface Props {
  onBack: () => void;
  onOpenOnboarding?: () => void;
  onOpenBilling?: () => void;
}

export function RecruiterSettingsView({ onBack, onOpenOnboarding, onOpenBilling }: Props) {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { profile, isLoading: profileLoading } = useRecruiterProfile();
  const billingHook = useRecruiterBilling();
  const {
    plan, status, limit, activeCount, isBillingActive,
    isLoading: billingLoading, openPortal,
  } = billingHook;
  // Manual/comped (included) plan truth, read defensively for narrow mocks.
  const isManualPlan =
    billingHook.isManualPlan ??
    (status === 'active' &&
      plan !== 'none' &&
      !billingHook.billing?.stripe_customer_id &&
      !billingHook.billing?.stripe_subscription_id);
  const canOpenBillingPortal =
    billingHook.canOpenBillingPortal ?? !!billingHook.billing?.stripe_customer_id;
  const stripeCustomerId = billingHook.billing?.stripe_customer_id ?? null;
  const stripeSubscriptionId =
    billingHook.billing?.stripe_subscription_id ?? null;
  const isLocalTrial = isLocalRecruiterTrial({
    plan,
    status,
    stripeSubscriptionId,
  });
  // Billing field derives from Stripe ID presence, never status alone:
  // no "Active (Stripe)" for a trial or an active row with no customer.
  const billingFieldLabel = recruiterBillingFieldLabel({
    plan,
    status,
    stripeCustomerId,
    stripeSubscriptionId,
  });
  const retryableError = billingHook.retryableError ?? null;
  const [portalFallbackUrl, setPortalFallbackUrl] = useState<string | null>(null);

  const handleManageBilling = () => {
    if (!canOpenBillingPortal || openPortal.isPending) return;
    setPortalFallbackUrl(null);
    // Synchronous popup first, same as the billing panel, so a successful
    // portal URL is not popup-blocked.
    billingHook.prepareTab?.();
    openPortal.mutate(undefined, {
      onSuccess: () => toast.success('Opening billing portal…'),
      onError: (e: Error) => {
        const err = e as RecruiterCheckoutFailure;
        if (err.fallbackUrl) setPortalFallbackUrl(err.fallbackUrl);
        toast.error(err.message);
      },
    });
  };
  const [showDelete, setShowDelete] = useState(false);
  const [showFeedback, setShowFeedback] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  useEffect(() => {
    document.title = 'Recruiter Settings | HaulTrackerPro';
  }, []);

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setSendingReset(true);
    try {
      const { supabase } = await import('@/integrations/supabase/client');
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success('Password reset email sent.');
    } catch (e: any) {
      toast.error(e?.message ?? 'Could not send reset email');
    } finally {
      setSendingReset(false);
    }
  };

  const verificationBadge = () => {
    if (!profile) {
      return <Badge variant="outline" className="gap-1"><AlertTriangle className="h-3 w-3" /> Not started</Badge>;
    }
    if (profile.verification_status === 'approved') {
      return <Badge className="gap-1 bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/15"><CheckCircle2 className="h-3 w-3" /> Approved</Badge>;
    }
    if (profile.verification_status === 'rejected') {
      return <Badge variant="destructive" className="gap-1"><AlertTriangle className="h-3 w-3" /> Needs attention</Badge>;
    }
    if (profile.verification_status === 'suspended' || profile.status === 'suspended') {
      return <Badge variant="destructive" className="gap-1"><AlertTriangle className="h-3 w-3" /> Suspended</Badge>;
    }
    return <Badge variant="outline" className="gap-1 text-amber-400 border-amber-500/40"><Clock className="h-3 w-3" /> Pending review</Badge>;
  };

  if (profileLoading) {
    return (
      <div className="space-y-4 animate-fade-in">
        <Skeleton className="h-10 w-40" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2">
          <ArrowLeft className="h-4 w-4" /> Back
        </Button>
        <Button variant="ghost" size="sm" onClick={signOut} className="text-muted-foreground hover:text-foreground">
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </div>

      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-foreground mb-1">Recruiter Settings</h1>
        <p className="text-sm text-muted-foreground">
          Manage your company profile, billing, and recruiter account.
        </p>
      </div>

      {/* Company Profile */}
      <Card className="border-border/60">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-primary/15 p-2.5"><Building2 className="h-5 w-5 text-primary" /></div>
              <div>
                <h2 className="text-base font-bold text-foreground">Company Profile</h2>
                <p className="text-xs text-muted-foreground">How your company appears to drivers.</p>
              </div>
            </div>
            {verificationBadge()}
          </div>

          {profile ? (
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <Field label="Company name" value={profile.company_name} />
              <Field label="DOT number" value={profile.dot_number} />
              <Field label="MC number" value={profile.mc_number} />
              <Field label="Company phone" value={profile.company_phone} />
              <Field label="Recruiter contact phone" value={profile.recruiter_phone} />
              <Field label="Recruiter contact email" value={profile.recruiter_email} />
              <Field label="Account email" value={user?.email ?? '—'} />

              <Field label="Address" value={profile.company_address} className="sm:col-span-2" />
              <Field label="Hiring states" value={(profile.hiring_states ?? []).join(', ') || '—'} className="sm:col-span-2" />
              <Field label="Equipment types" value={(profile.equipment_types ?? []).join(', ') || '—'} className="sm:col-span-2" />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              You haven't submitted a recruiter profile yet. Apply for access from the Recruiter Dashboard.
            </p>
          )}

          {profile?.verification_status === 'rejected' && (
            <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-foreground">
              Your recruiter profile was not approved. Please update your information and resubmit, or contact support for details.
            </div>
          )}


          <div className="flex flex-wrap gap-2 pt-1">
            <Button size="sm" variant="outline" onClick={onOpenOnboarding}>
              {profile ? 'Update profile' : 'Start application'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Work doors: jobs, referrals, contracts, dispatch, team */}
      <Card className="border-border/60">
        <CardContent className="p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold text-foreground">Your work</h2>
            <p className="text-xs text-muted-foreground">Jobs, referrals, contracts, dispatch, and team in one place.</p>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <ResourceLink icon={ListChecks} label="Jobs" onClick={() => navigate('/recruiter/manage')} />
            <ResourceLink icon={ListChecks} label="Applicants" onClick={() => navigate('/recruiter/applications')} />
            <ResourceLink icon={Sparkles} label="Referrals and bonuses" onClick={() => { try { sessionStorage.setItem('htp_recruiter_manager_view', 'referrals'); } catch {} navigate('/recruiter/manage'); }} />
            <ResourceLink icon={FileText} label="Contracts" onClick={() => navigate('/dashboard?page=contracts')} />
            <ResourceLink icon={ShieldCheck} label="Dispatch board" onClick={() => navigate('/dispatch')} />
            <ResourceLink icon={BookOpen} label="Conversations" onClick={() => navigate('/conversations?workspace=recruiter')} />
            <ResourceLink icon={HelpCircle} label="Safety workspace" onClick={() => navigate('/safety')} />
          </div>
          <p className="text-[11px] text-muted-foreground">
            Verification and DOT/MC are in Company Profile above. Telegram and dispatch groups are below. Team permissions are managed by the workspace owner.
          </p>
        </CardContent>
      </Card>

      {/* Billing */}
      <Card className="border-border/60">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary/15 p-2.5"><CreditCard className="h-5 w-5 text-primary" /></div>
            <div>
              <h2 className="text-base font-bold text-foreground">Billing & Plan</h2>
              <p className="text-xs text-muted-foreground">Manage your recruiter subscription.</p>
            </div>
          </div>

          {billingLoading ? (
            <Skeleton className="h-20 w-full" />
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              <Field
                label="Current plan"
                value={
                  isManualPlan
                    ? `${RECRUITER_PLAN_LABELS[plan]} included`
                    : RECRUITER_PLAN_LABELS[plan]
                }
              />
              <Field
                label="Status"
                value={isManualPlan ? 'Active (included plan)' : status}
              />
              <Field
                label="Active opportunities"
                value={`${activeCount} of ${limit}`}
              />
              <Field label="Billing" value={billingFieldLabel} />
            </div>
          )}

          {retryableError && (
            <div
              role="alert"
              aria-live="assertive"
              data-testid="recruiter-settings-billing-error"
              className="text-xs text-destructive"
            >
              <p className="break-words">{retryableError}</p>
            </div>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            {canOpenBillingPortal && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleManageBilling}
                disabled={openPortal.isPending}
                aria-busy={openPortal.isPending || undefined}
                data-testid="recruiter-settings-manage-billing"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Manage billing
              </Button>
            )}
            {portalFallbackUrl && (
              <Button
                asChild
                size="sm"
                variant="outline"
                data-testid="recruiter-settings-portal-fallback"
              >
                <a href={portalFallbackUrl} target="_blank" rel="noopener noreferrer">
                  Open billing portal
                </a>
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={onOpenBilling}>
              {isManualPlan
                ? 'View included plan'
                : isLocalTrial
                  ? 'Keep plan after trial'
                  : isBillingActive
                    ? 'Change plan'
                    : 'Choose a plan'}
            </Button>
          </div>
          {isManualPlan ? (
            <p
              className="text-[11px] text-muted-foreground"
              data-testid="recruiter-settings-manual-plan"
            >
              {RECRUITER_PLAN_LABELS[plan]} is included and active on this
              account. No Stripe subscription is attached, so there is no
              billing portal and nothing to cancel in Stripe. Contact
              support to change this plan.
            </p>
          ) : isLocalTrial ? (
            <p
              className="text-[11px] text-muted-foreground"
              data-testid="recruiter-settings-trial-no-stripe"
            >
              This is a no-card trial, so no Stripe billing is attached
              yet and there is nothing to cancel in Stripe. Use Keep{' '}
              {RECRUITER_PLAN_LABELS[plan]} after trial on the plan page
              to start Stripe checkout, or let the trial end.
            </p>
          ) : isBillingActive && !stripeSubscriptionId ? (
            <p
              className="text-[11px] text-muted-foreground"
              data-testid="recruiter-settings-no-portal"
            >
              No Stripe subscription is attached to this account yet, so
              there is no Stripe billing to manage. Contact support if
              this status looks wrong.
            </p>
          ) : stripeSubscriptionId && !canOpenBillingPortal ? (
            <p
              className="text-[11px] text-muted-foreground"
              data-testid="recruiter-settings-no-portal"
            >
              A Stripe subscription is on file, but no Stripe billing
              portal is available for this account yet. Contact support
              if you need to change or cancel this plan.
            </p>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Billing is handled securely by Stripe. Cancellations take effect at the end of the current period.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Help & Resources */}
      <Card className="border-border/60">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary/15 p-2.5"><BookOpen className="h-5 w-5 text-primary" /></div>
            <div>
              <h2 className="text-base font-bold text-foreground">Help & Resources</h2>
              <p className="text-xs text-muted-foreground">Recruiter-specific docs and updates.</p>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <ResourceLink icon={ListChecks} label="Recruiter Features" onClick={() => navigate('/recruiter/features')} />
            <ResourceLink icon={BookOpen} label="Recruiter User Guide" onClick={() => navigate('/recruiter/guide')} />
            <ResourceLink icon={HelpCircle} label="Recruiter FAQ" onClick={() => navigate('/recruiter/faq')} />
            <ResourceLink icon={Sparkles} label="What's New for Recruiters" onClick={() => navigate('/recruiter/updates')} />
            <ResourceLink icon={HelpCircle} label="Help Center" onClick={() => navigate('/docs')} />
          </div>

        </CardContent>
      </Card>

      {/* Account */}
      <Card className="border-border/60">
        <CardContent className="p-5 space-y-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-primary/15 p-2.5"><ShieldCheck className="h-5 w-5 text-primary" /></div>
            <div>
              <h2 className="text-base font-bold text-foreground">Account & Security</h2>
              <p className="text-xs text-muted-foreground">Manage password, feedback, and account deletion.</p>
            </div>
          </div>
          <div className="grid gap-2">
            <Button variant="outline" className="justify-start h-11 rounded-xl gap-2" onClick={handlePasswordReset} disabled={sendingReset}>
              <Mail className="h-4 w-4" /> Send password reset email
            </Button>
            <Button variant="outline" className="justify-start h-11 rounded-xl gap-2" onClick={() => setShowFeedback(true)}>
              <FileText className="h-4 w-4" /> Send feedback
            </Button>
            <Button variant="outline" className="justify-start h-11 rounded-xl gap-2" onClick={() => navigate('/terms')}>
              <Shield className="h-4 w-4" /> Terms of Service
            </Button>
            <Button variant="outline" className="justify-start h-11 rounded-xl gap-2" onClick={() => navigate('/privacy')}>
              <Shield className="h-4 w-4" /> Privacy Policy
            </Button>
            <Button variant="outline" className="justify-start h-11 rounded-xl gap-2" onClick={() => navigate('/legal')}>
              <FileText className="h-4 w-4" /> Legal Center
            </Button>

            <Button
              variant="outline"
              className="justify-start h-11 rounded-xl gap-2 border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setShowDelete(true)}
            >
              <Trash2 className="h-4 w-4" /> Delete account
            </Button>
          </div>
          <div className="space-y-2 pt-1 text-[11px] text-muted-foreground leading-relaxed">
            <p>
              <span className="font-semibold text-foreground">Delete Account</span> removes your entire personal login — not only the recruiter profile. It may cancel both the driver and recruiter subscriptions owned by the same login.
            </p>
            <p>
              Personal recruiter, profile, and listing data may be removed through account cleanup. Shared applications, events, contracts, signatures, audit, billing/payment, fraud, dispute, legal/compliance, backup, or third-party records may be retained, detached, anonymized, or remain where operationally or lawfully necessary.
            </p>
            <p>
              If you own an agency, personal deletion is blocked until ownership is transferred or the agency is closed through support.
            </p>
            <p>
              <Link to="/docs/account-deletion-data-retention" className="text-primary hover:underline font-medium">
                Review deletion and retention details
              </Link>
            </p>
          </div>
        </CardContent>
      </Card>

      <TelegramConnectionSection />

      <DispatchTelegramGroupSection recruiterId={profile?.id ?? null} />

      <NotificationPreferencesPanel />

      <DeleteAccountModal open={showDelete} onOpenChange={setShowDelete} />
      <SendFeedbackModal open={showFeedback} onOpenChange={setShowFeedback} source={{ role: 'recruiter', workspaceId: profile?.id ?? null, companyName: profile?.company_name ?? null }} />
    </div>
  );
}

function Field({ label, value, className }: { label: string; value: string | null | undefined; className?: string }) {
  return (
    <div className={`rounded-lg border border-border/60 bg-card/40 p-3 ${className ?? ''}`}>
      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">{label}</p>
      <p className="text-sm font-medium text-foreground mt-0.5 break-words">{value || '—'}</p>
    </div>
  );
}

function ResourceLink({ icon: Icon, label, onClick }: { icon: typeof BookOpen; label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-3 p-3 rounded-xl border border-border/60 hover:bg-muted/40 transition-colors text-left"
    >
      <div className="rounded-lg bg-primary/15 p-2 shrink-0"><Icon className="h-4 w-4 text-primary" /></div>
      <span className="text-sm font-semibold text-foreground">{label}</span>
    </button>
  );
}
