import { describe,it,expect } from 'vitest';
import { readFileSync } from 'fs';
const read=(p:string)=>readFileSync(p,'utf8');
describe('onboarding workspace trials',()=>{
 it('Step 1 top Start Finish progress no duplicate',()=>{const s=read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx');expect(s).toContain('recruiter-step1-profile');expect(s.indexOf('recruiter-step1-profile')).toBeLessThan(s.indexOf('<PipelineSummary'));expect(s).toContain('Start your recruiter profile');expect(s).toContain('Finish your recruiter profile');expect(s).toContain("state === 'incomplete' || state === 'none') return null");});
 it('launcher your vs add price upfront trials',()=>{const s=read('src/pages/CapabilityLauncher.tsx');expect(s).toContain('Your workspaces');expect(s).toContain('Add a workspace');expect(s).toContain('Price is shown before any form');expect(s).toContain('$29/month after 7-day trial');});
 it('dead tab hint cleared, tabs granted only',()=>{expect(read('src/pages/Index.tsx')).toContain("u.searchParams.delete('page')");expect(read('src/hooks/useViewMode.ts')).toContain('canSwitch: decisions.driverWorkspaceAllowed && recruiterHubAllowed');});
 it('trial server one per family 7 days expiry preserve',()=>{const s=read('supabase/migrations/20261218150000_onboarding_workspace_trials.sql');expect(s).toContain('UNIQUE(user_id, family)');expect(s).toContain("interval '7 days'");expect(s).toContain('trial_already_used');expect(s).toContain("status='expired'");expect(s).not.toContain('DELETE FROM');});
 it('trial card no card clear end price',()=>{const s=read('src/components/billing/TrialOfferCard.tsx');expect(s).toContain('No card upfront');expect(s).toContain('data stays');expect(s).toContain('7-day');});
});
