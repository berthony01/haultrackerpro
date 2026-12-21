export type TrialFamily = 'driver' | 'recruiter' | 'agency';
export interface PlanTrial { family: TrialFamily; plan_key: string; status: 'active'|'expired'|'converted'; started_at: string; ends_at: string; }
export const TRIAL_OFFERS: Record<TrialFamily,{label:string;plan:string;price:string;preview:string}> = {
  driver:{label:'Driver Pro',plan:'pro_monthly',price:'$19.99/month',preview:'Settlement-short protection, advanced money insights, scanning, and assistant access.'},
  recruiter:{label:'Recruiter Starter',plan:'starter',price:'$19/month',preview:'5 active opportunities, enhanced applicant tracking, applicant status history, pipeline analytics, and a recruiter trust badge.'},
  agency:{label:'Agency Starter',plan:'agency_starter',price:'$29/month',preview:'Up to 10 driver clients, 2 members, service packages, work queue, and private request link.'},
};
export function trialDaysLeft(endsAt:string, now=Date.now()){return Math.max(0,Math.ceil((Date.parse(endsAt)-now)/86400000));}

/** Plain-language trial errors. Raw server codes never reach the user. */
const TRIAL_ERROR_MESSAGES: Record<string,string> = {
  create_agency_first: 'Create your agency first, then start the 7-day Agency Starter trial from your agency page.',
  paid_plan_already_active: 'This plan is already active on your account, so there is no trial to start.',
  business_plan_already_active: 'You already have a paid business plan (Recruiter or Agency). One paid business plan covers this account, so this trial cannot start.',
  trial_already_used: 'You have already used this 7-day trial. Your data is preserved; continue at the regular price when ready.',
  business_trial_already_active: 'A business trial is already running on this account. Recruiter and Agency trials cannot run at the same time.',
  driver_pro_grant_blocks_trial: 'Your free Driver Pro month replaces the 7-day trial on this account. Claim it from your dashboard or Settings.',
  driver_workspace_required: 'Turn on Driver tools first, then start the Driver Pro trial.',
  complete_recruiter_profile_first: 'Finish your recruiter profile first (Step 1), then start the Recruiter Starter trial.',
  invalid_trial_family: 'That trial is not available. Refresh and try again.',
  not_authenticated: 'Please sign in again, then start the trial.',
};
export function plainTrialError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String((error as { message?: unknown } | null)?.message ?? error ?? '');
  for (const [code, message] of Object.entries(TRIAL_ERROR_MESSAGES)) {
    if (raw.includes(code)) return message;
  }
  return 'Could not start the trial. Please try again in a moment.';
}

export interface TrialEligibilityInput {
  driverStatus: string | null;
  driverPaidPro: boolean;
  driverTrialActive: boolean;
  recruiterStatus: string | null;
  recruiterPaidActive: boolean;
  agencyExists: boolean;
  agencyEntitlementStatus: string | null;
  agencyTrialActive: boolean;
}
/**
 * Which trial cards belong on /start. A card shows only when the workspace
 * prerequisite is met and the plan is not already paid for. An already
 * running trial still shows so its days-left stays visible.
 */
export function eligibleTrialFamilies(i: TrialEligibilityInput): TrialFamily[] {
  const out: TrialFamily[] = [];
  if (i.driverStatus === 'active' && (!i.driverPaidPro || i.driverTrialActive)) out.push('driver');
  if (i.recruiterStatus === 'active' && !i.recruiterPaidActive) out.push('recruiter');
  if (
    i.agencyExists &&
    i.agencyEntitlementStatus !== 'active' &&
    i.agencyEntitlementStatus !== 'manual_beta' &&
    i.agencyEntitlementStatus !== 'past_due'
  ) out.push('agency');
  return out;
}

/** Expiry-exact Driver Pro check from subscription fields. */
export function driverProState(planKey: string | null | undefined, status: string | null | undefined, periodEnd: string | null | undefined, now = Date.now()): { paidPro: boolean; trialActive: boolean } {
  const proPlan = planKey === 'pro_monthly' || planKey === 'pro_yearly';
  if (!proPlan) return { paidPro: false, trialActive: false };
  if (status === 'active') return { paidPro: true, trialActive: false };
  if (status === 'trialing' && periodEnd && Date.parse(periodEnd) > now) return { paidPro: false, trialActive: true };
  return { paidPro: false, trialActive: false };
}
