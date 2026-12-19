/**
 * Assistant growth (Dec 18 2026) — frontend slice.
 * Locks the 3-free-drivers rule, the Starter/Team/Growth/Scale ladder,
 * custom >250, and every frontend surface that states them.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ASSISTANT_AGENCY_PLANS, ALL_AGENCY_PLAN_KEYS } from '@/lib/agencyPlans';
import { TRIAL_OFFERS } from '@/lib/planTrials';
import { mapAgencyPlanToIncludedRecruiterTier } from '@/lib/billing/effectiveBusinessEntitlement';
import {
  OWNER_QA_AGENCY_PERSONAS,
  agencyQaOverlay,
  isValidOwnerQaSelection,
} from '@/lib/billing/ownerQaPersona';
import { GUIDE_TOPICS } from '@/components/assistant/guidedTopics';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

describe('assistant growth frontend — plan ladder', () => {
  it('assistant free covers up to 3 drivers; 4th needs Starter up to 10', () => {
    expect(ASSISTANT_AGENCY_PLANS.assistant_free.monthlyPrice).toBe(0);
    expect(ASSISTANT_AGENCY_PLANS.assistant_free.limits.activeClientLimit).toBe(3);
    expect(ASSISTANT_AGENCY_PLANS.agency_starter.monthlyPrice).toBe(29);
    expect(ASSISTANT_AGENCY_PLANS.agency_starter.limits.activeClientLimit).toBe(10);
    expect(ASSISTANT_AGENCY_PLANS.assistant_free.publicBullets.join(' ')).toMatch(
      /4th driver client needs Agency Starter/,
    );
    expect(ASSISTANT_AGENCY_PLANS.assistant_free.publicBullets.join(' ')).toMatch(
      /each inviting driver needs Driver Pro or an active Pro trial/,
    );
  });

  it('Team 25 / Growth 100 / Scale 250 with Scale members and packages', () => {
    expect(ALL_AGENCY_PLAN_KEYS).toEqual([
      'agency_starter',
      'agency_team',
      'agency_growth',
      'agency_scale',
    ]);
    expect(ASSISTANT_AGENCY_PLANS.agency_team.limits.activeClientLimit).toBe(25);
    expect(ASSISTANT_AGENCY_PLANS.agency_growth.limits.activeClientLimit).toBe(100);
    const scale = ASSISTANT_AGENCY_PLANS.agency_scale;
    expect(scale.monthlyPrice).toBe(249);
    expect(scale.limits.activeClientLimit).toBe(250);
    expect(scale.limits.memberLimit).toBe(25);
    expect(scale.limits.servicePackageLimit).toBe(250);
    expect(scale.publicBullets.join(' ')).toMatch(/More than 250 driver clients: contact us/);
  });

  it('Scale maps to included Recruiter Fleet and is a valid QA persona', () => {
    expect(mapAgencyPlanToIncludedRecruiterTier('agency_scale')).toBe('fleet');
    expect(OWNER_QA_AGENCY_PERSONAS).toContain('agency_scale');
    expect(isValidOwnerQaSelection('agency', 'agency_scale')).toBe(true);
    const overlay = agencyQaOverlay('agency_scale')!;
    expect(overlay.planKey).toBe('agency_scale');
    expect(overlay.activeClientLimit).toBe(250);
  });

  it('trial preview states Starter up to 10 clients', () => {
    expect(TRIAL_OFFERS.agency.preview).toContain('Up to 10 driver clients');
  });

  it('guided topics state the 3-free rule and the agency ladder', () => {
    const acting = GUIDE_TOPICS.acting_assistant.map((t) => t.body ?? '').join(' ');
    expect(acting).toMatch(/free for you for up to 3 drivers/);
    expect(acting).toMatch(/4th driver client needs Agency Starter/);
    const agency = GUIDE_TOPICS.agency.map((t) => t.body ?? '').join(' ');
    expect(agency).toMatch(/Scale 250/);
    expect(agency).toMatch(/stay on Driver Free/);
  });
});

describe('assistant growth frontend — surfaces', () => {
  it('pricing grid handles 4 paid cards plus custom note', () => {
    const pricing = read('src/pages/Pricing.tsx');
    expect(pricing).toContain('sm:grid-cols-2 xl:grid-cols-4');
    expect(pricing).toContain('data-testid="agency-custom-plan-note"');
    expect(pricing).toContain('More than 250 driver clients?');
    expect(pricing).toMatch(/up to 3 drivers/);
    expect(pricing).not.toMatch(/Help one driver at a time/);
  });

  it('assistants-agencies, FAQ, launcher, and landing state the new rule', () => {
    const page = read('src/pages/AssistantsAgencies.tsx');
    expect(page).toMatch(/help up to 3 drivers free/);
    expect(page).toMatch(/Scale \(\$249\/month\) up to 250/);
    expect(page).not.toMatch(/One driver only/);
    const faq = read('src/pages/FAQ.tsx');
    expect(faq).toContain("id: 'assistant-agency-plans'");
    expect(faq).toMatch(/Agency Starter, Team, Growth, or Scale/);
    expect(read('src/pages/CapabilityLauncher.tsx')).toContain(
      'Free for up to 3 drivers by invite',
    );
    expect(read('src/pages/Landing.tsx')).toMatch(/free for up to 3 drivers/);
  });

  it('Assistant Access Center shows X of 3 with an upgrade path', () => {
    const dash = read('src/pages/AssistantDashboard.tsx');
    expect(dash).toContain('data-testid="assistant-free-limit"');
    expect(dash).toMatch(/of \$\{freeDriverLimit\} free drivers/);
    expect(dash).toContain('Upgrade for a 4th driver');
  });

  it('invite accept explains the 4th-driver agency path', () => {
    const accept = read('src/pages/AssistantInviteAccept.tsx');
    expect(accept).toMatch(/already help 3 drivers for free/);
    expect(accept).toMatch(/A 4th driver needs an Agency Workspace/);
    expect(accept).toMatch(/up to 10 driver clients/);
    expect(accept).not.toMatch(/direct assistants cover one driver/);
  });

  it('AgencyPlanLimitsCard checkout includes Scale via ALL keys and custom note', () => {
    const card = read('src/components/agency/AgencyPlanLimitsCard.tsx');
    expect(card).toContain('ALL_AGENCY_PLAN_KEYS.map');
    expect(card).toContain("'agency_scale'");
    expect(card).toMatch(/More than 250 driver clients\? Contact us/);
    expect(card).toContain('sm:grid-cols-4');
  });

  it('settlement domain allowlist includes Scale', () => {
    expect(read('src/lib/settlements/settlementDomain.ts')).toContain("'agency_scale'");
  });
});
