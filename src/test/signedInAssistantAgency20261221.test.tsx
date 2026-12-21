/**
 * Dec 21, 2026 signed-in role-first Step 4: Assistant + Agency work-queue
 * first screens with row lists. Source contracts: work queue first, driver
 * and client rows, invitations/checklist/funnel below work, same story
 * phone and desktop, deep links/bottom nav/permissions/prices unchanged.
 * No live accounts, no network.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (p: string) => readFileSync(`${process.cwd()}/${p}`, 'utf8');
const assistant = read('src/pages/AssistantDashboard.tsx');
const agency = read('src/pages/AgencyDashboard.tsx');
const queuePanel = read('src/components/LockedBatchB2Panels.tsx');
const workQueue = read('src/components/agency/WorkQueueSection.tsx');
const clients = read('src/components/agency/ClientListSection.tsx');
const guide = read('src/pages/HowToUseHaulTrackerPro.tsx');

describe('Assistant work-queue first (Step 4)', () => {
  it('problem, what they get, then work queue before drivers and invitations', () => {
    expect(assistant.indexOf('Who needs your help today?')).toBeLessThan(
      assistant.indexOf("Today&apos;s work queue first, then your drivers in clean rows."),
    );
    expect(assistant.indexOf('<LiveAssistantWorkQueue />')).toBeLessThan(
      assistant.indexOf('assistant-my-drivers-heading'),
    );
    expect(assistant.indexOf('assistant-my-drivers-heading')).toBeLessThan(
      assistant.indexOf('assistant-invites-heading'),
    );
    expect(assistant.indexOf('assistant-invites-heading')).toBeLessThan(
      assistant.indexOf('<PendingInvitations'),
    );
    expect(assistant.indexOf('<PendingInvitations')).toBeLessThan(
      assistant.indexOf('assistant-free-limit'),
    );
  });

  it('counts are not shown twice: no duplicate stat cards', () => {
    expect(assistant).not.toContain('label="Drivers you help"');
    expect(assistant).not.toContain('Invitations waiting');
    expect(assistant).toContain('role="status">{verdict}');
  });

  it('drivers are one-row entries, detail behind a tap, Start managing visible', () => {
    expect(assistant).toContain('data-testid="assistant-driver-rows"');
    expect(assistant).toContain('data-row="assistant-driver-row"');
    expect(assistant).toContain('divide-y overflow-hidden');
    expect(assistant).not.toContain('grid gap-4 md:grid-cols-2');
    const row = assistant.slice(assistant.indexOf('assistant-driver-rows'));
    expect(row.indexOf('Start managing')).toBeLessThan(row.indexOf('lets you do</summary>'));
    expect(row).toContain('min-h-11 cursor-pointer');
    expect(row).toContain('PermissionChips');
    expect(row).toContain('Add a load');
    expect(row).toContain('Turn on Driver tools (free)');
  });

  it('work queue items are rows and point to drivers below', () => {
    expect(queuePanel).toContain('data-testid="assistant-work-queue-rows"');
    expect(queuePanel).toContain('data-row="assistant-work-queue-row"');
    expect(queuePanel).toContain('Pick the driver below');
    expect(queuePanel).not.toContain('Pick the driver above');
    expect(queuePanel).not.toContain('<ul className="grid gap-3 sm:grid-cols-2">');
  });

  it('explanation collapsed on both screens, never deleted', () => {
    expect(assistant).toContain('How helping works');
    expect(assistant).toContain('A driver invites you. You accept here.');
    expect(assistant).toContain('Billing and account settings stay private');
    expect(assistant).not.toContain('hidden gap-2 text-sm sm:grid-cols-3 lg:grid');
  });

  it('free-3 / Agency Starter rule and tabs/bottom nav/deep links unchanged', () => {
    expect(assistant).toContain('Helping is free for up to ${freeDriverLimit} drivers');
    expect(assistant).toContain('Driver Pro or an active Pro trial');
    expect(assistant).toContain('A 4th driver needs');
    expect(assistant).toContain("useWorkspaceTab(assistantTabs, 'drivers')");
    expect(assistant).toContain('<MobileBottomNav');
    expect(assistant).toContain("label: 'Drivers'");
    expect(assistant).toContain("label: 'Activity'");
    expect(assistant).toContain('<FeedbackButton');
  });
});

describe('Agency work-queue first (Step 4)', () => {
  it('problem, what they get, then work queue before manage, checklist, funnel', () => {
    expect(agency.indexOf('What work needs doing today?')).toBeLessThan(
      agency.indexOf("Today&apos;s work queue first, then requests, clients, and money"),
    );
    expect(agency.indexOf('<WorkQueueSection')).toBeLessThan(
      agency.indexOf('data-testid="agency-manage"'),
    );
    expect(agency.indexOf('data-testid="agency-manage"')).toBeLessThan(
      agency.indexOf('<AgencySetupChecklist'),
    );
    expect(agency.indexOf('<AgencySetupChecklist')).toBeLessThan(
      agency.indexOf('data-testid="agency-funnel"'),
    );
  });

  it('funnel is the same chapter on phone and desktop, collapsed steps', () => {
    expect(agency).not.toContain('premium-card hidden space-y-3 p-5 lg:block');
    expect(agency).toContain('How clients come in');
    expect(agency).toContain('Show the 5 steps');
    expect(agency).toContain('<AgencyClientSwitcher');
  });

  it('queue filters behind one Filter button with removable chips', () => {
    expect(workQueue).toContain('aria-controls="agency-work-queue-filters"');
    expect(workQueue).toContain('agency-queue-filter-chip');
    expect(workQueue).toContain('Remove status filter');
    expect(workQueue.indexOf('Filter{activeFilterCount')).toBeLessThan(
      workQueue.indexOf('All status'),
    );
    expect(workQueue).toContain('No work waiting today.');
    expect(workQueue).toContain('New task');
  });

  it('clients stay clean rows with 44px actions', () => {
    expect(clients).toContain('data-row="agency-client-row"');
    expect(clients).toContain('Open driver records');
    expect(clients).toContain('className="min-h-11"');
    expect(clients).toContain('min-h-11 text-destructive');
    expect(clients).toContain('canManageDelegations');
  });

  it('permission tabs, bottom nav, deep links and prices unchanged', () => {
    expect(agency).toContain("searchParams.get('tab')");
    expect(agency).toContain("value: 'requests'");
    expect(agency).toContain("value: 'clients'");
    expect(agency).toContain("value: 'settlements', label: 'Settlements'");
    expect(agency).toContain('<MobileBottomNav');
    expect(agency).toContain('canViewClients');
    expect(agency).toContain('data-testid="agency-price-disclosure"');
    expect(agency).toContain('ASSISTANT_AGENCY_PLANS.agency_starter.monthlyPrice');
    expect(agency).toContain('<FeedbackButton');
  });
});

describe('Guide matches shipped Step 4 behavior', () => {
  it('workspace-home and assistant sections describe queue-first rows', () => {
    expect(guide).toContain("Assistants open on today\\'s work queue, then their drivers in clean rows");
    expect(guide).toContain("Agencies open on today\\'s work queue with status, driver, and member behind one Filter button");
    expect(guide).toContain('pending invitations and the free-3 plan line below');
    expect(guide).not.toContain('pending invitations first, then the drivers');
    expect(guide).not.toContain('Agencies see setup and today');
  });
});
