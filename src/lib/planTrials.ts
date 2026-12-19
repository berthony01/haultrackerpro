export type TrialFamily = 'driver' | 'recruiter' | 'agency';
export interface PlanTrial { family: TrialFamily; plan_key: string; status: 'active'|'expired'|'converted'; started_at: string; ends_at: string; }
export const TRIAL_OFFERS: Record<TrialFamily,{label:string;plan:string;price:string;preview:string}> = {
  driver:{label:'Driver Pro',plan:'pro_monthly',price:'$19.99/month',preview:'Settlement-short protection, advanced money insights, scanning, and assistant access.'},
  recruiter:{label:'Recruiter Starter',plan:'starter',price:'$19/month',preview:'5 active opportunities, premium recruiting tools, contracts, reports, and team tools.'},
  agency:{label:'Agency Starter',plan:'agency_starter',price:'$29/month',preview:'Up to 5 driver clients, 2 members, service packages, work queue, and private request link.'},
};
export function trialDaysLeft(endsAt:string, now=Date.now()){return Math.max(0,Math.ceil((Date.parse(endsAt)-now)/86400000));}
