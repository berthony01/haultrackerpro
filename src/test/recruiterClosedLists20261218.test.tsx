import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ClosedArchiveSection, ShowMoreList } from '@/components/opportunities/ClosedArchiveSection';
import { paginateList, statusBreakdown } from '@/lib/opportunities/closedList';
import { isClosedReferral } from '@/lib/opportunities/referralStatus';

const read = (path: string) => readFileSync(path, 'utf8');

describe('closed archive pagination', () => {
  it('clamps pages and reports exact ranges for 100 closed records', () => {
    const items = Array.from({ length: 100 }, (_, i) => ({ id: String(i + 1) }));
    expect(paginateList(items, 1)).toMatchObject({ start: 1, end: 10, pageCount: 10, total: 100 });
    expect(paginateList(items, 99)).toMatchObject({ page: 10, start: 91, end: 100 });
    expect(paginateList(items, 0).page).toBe(1);
  });

  it('breaks closed counts down by status', () => {
    expect(
      statusBreakdown(
        [
          { status: 'hired' },
          { status: 'rejected' },
          { status: 'rejected' },
          { status: 'withdrawn' },
        ],
        { hired: 'Hired', rejected: 'Rejected', withdrawn: 'Withdrawn' },
      ),
    ).toEqual([
      { status: 'rejected', label: 'Rejected', count: 2 },
      { status: 'hired', label: 'Hired', count: 1 },
      { status: 'withdrawn', label: 'Withdrawn', count: 1 },
    ]);
  });

  it('keeps 100 closed records collapsed, then shows only one page', () => {
    const items = Array.from({ length: 100 }, (_, i) => ({
      id: String(i + 1),
      status: i % 2 ? 'rejected' : 'hired',
    }));
    render(
      <ClosedArchiveSection
        items={items}
        statusLabels={{ hired: 'Hired', rejected: 'Rejected' }}
        renderItem={(item) => <div key={item.id}>Closed driver {item.id}</div>}
      />,
    );
    expect(screen.getByText('100')).toBeTruthy();
    expect(screen.getByText('Hired: 50')).toBeTruthy();
    expect(screen.queryByText('Closed driver 1')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /show closed/i }));
    expect(screen.getByText('Closed driver 1')).toBeTruthy();
    expect(screen.getByText('Closed driver 10')).toBeTruthy();
    expect(screen.queryByText('Closed driver 11')).toBeNull();
    expect(screen.getAllByText(/Showing 1–10 of 100 closed/)).toHaveLength(2);

    fireEvent.click(screen.getAllByRole('button', { name: /next closed page/i })[0]);
    expect(screen.getByText('Closed driver 11')).toBeTruthy();
    expect(screen.queryByText('Closed driver 1')).toBeNull();
  });

  it('caps long active lists behind show more', () => {
    const items = Array.from({ length: 25 }, (_, i) => ({ id: String(i + 1) }));
    render(<ShowMoreList items={items} label="active records" renderItem={(item) => <div key={item.id}>Active {item.id}</div>} />);
    expect(screen.getByText('Active 10')).toBeTruthy();
    expect(screen.queryByText('Active 11')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /show more/i }));
    expect(screen.getByText('Active 20')).toBeTruthy();
  });

  it('only paid-externally and closed-not-hired referrals are closed', () => {
    expect(isClosedReferral('marked_paid_externally')).toBe(true);
    expect(isClosedReferral('closed_not_hired')).toBe(true);
    expect(isClosedReferral('hired')).toBe(false);
    expect(isClosedReferral('eligible_for_bonus')).toBe(false);
  });
});

describe('recruiter closed-list wiring', () => {
  it('merges the duplicate Contact Requests door into Driver Requests', () => {
    const access = read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx');
    expect(access).toContain('request contact permission inside each driver record');
    expect(access).not.toContain('title="Contact Requests"');
    expect(access).not.toContain('Manage Contact Requests');
  });

  it.each([
    'src/components/opportunities/RecruiterApplicationsDashboard.tsx',
    'src/components/opportunities/RecruiterStaffApplicationsDashboard.tsx',
    'src/components/opportunities/DriverApplicationsPanel.tsx',
    'src/components/opportunities/RecruiterOpportunityManager.tsx',
    'src/components/opportunities/RecruiterReferralsPanel.tsx',
    'src/components/opportunities/RecruiterStaffReferralsPanel.tsx',
    'src/components/conversations/RecruiterConversationInbox.tsx',
    'src/components/conversations/DriverConversationInbox.tsx',
  ])('%s uses the collapsed closed archive', (path) => {
    expect(read(path)).toContain('ClosedArchiveSection');
  });
});

describe('recruiter dashboard strict audit fixes', () => {
  it('team, analytics, and billing open in view with focus anchors', () => {
    const access = read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx');
    expect(access).toContain('teamRef.current');
    expect(access).toContain('analyticsRef.current');
    expect(access).toContain('billingFocusNonce');
    expect(access).toContain('Back to recruiter home');
    expect(access).toContain('Plan and billing');
  });

  it('analytics is real and no longer coming soon', () => {
    const access = read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx');
    expect(access).toContain('RecruiterAnalyticsPanel');
    expect(access).toContain('Top opportunities by driver requests');
    expect(access).not.toContain('Analytics Coming Soon');
    expect(access).not.toContain('comingSoon');
  });

  it('post opportunity is contextual, not duplicated in tools', () => {
    const access = read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx');
    expect(access).not.toContain('cta="Create Post"');
    expect(access).toContain('title="Contracts"');
    expect(read('src/components/opportunities/RecruiterOpportunityManager.tsx')).toContain('Post Opportunity');
  });

  it('conversation route aliases and back paths exist', () => {
    expect(read('src/App.tsx')).toContain('path="/conversations/*"');
    expect(read('src/pages/NotFound.tsx')).toContain('Go Back');
    expect(read('src/pages/NotFound.tsx')).toContain('Recruiter Conversations');
    expect(read('src/pages/Conversations.tsx')).toContain('Recruiter home');
  });

  it('archive is primary and permanent delete explains connected records', () => {
    const manager = read('src/components/opportunities/RecruiterOpportunityManager.tsx');
    expect(manager).toContain('Archive listing');
    expect(manager).toContain('Archive this opportunity instead');
    expect(manager).toContain('Permanent delete only succeeds when there are no connected applications');
    expect(manager).toContain('Removed from public view; applications, contracts, and audit history are preserved');
  });

  it('multi-company truth is clear in owner and staff views', () => {
    expect(read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx')).toContain(
      'One login can own one recruiter company today',
    );
    expect(read('src/components/opportunities/recruiter/RecruiterAccessRoute.tsx')).toContain(
      'jobs, applicants, contracts, and permissions do not mix between companies',
    );
  });
});

describe('safety load and return navigation', () => {
  it('safety returns to recruiter, switch workspace is separate', () => {
    const safety = read('src/pages/SafetyDashboard.tsx');
    expect(safety).toContain('Back to Recruiter');
    expect(safety).toContain('Switch workspace');
    expect(safety).not.toContain('Back to workspaces');
  });
  it('safety uses skeleton, lazy fleet, capped fleet render', () => {
    expect(read('src/pages/SafetyDashboard.tsx')).toContain('safety-skeleton');
    expect(read('src/pages/SafetyDashboard.tsx')).toContain('lazy(() => import');
    expect(read('src/components/safety/SafetyFleetAssets.tsx')).toContain('assets.slice(0, visible)');
  });
  it('dispatch read is parallel and cached per user-company-query', () => {
    const hook = read('src/hooks/useDispatchWorkspace.ts');
    expect(hook).toContain('Promise.all');
    expect(hook).toContain('PAGE_CACHE_TTL_MS');
    expect(hook).toContain('pageCache.delete');
  });
});

describe('deterministic workspace back', () => {
  it('launcher and PageNav never use history back', () => {
    expect(read('src/pages/CapabilityLauncher.tsx')).toContain("navigate('/dashboard')");
    expect(read('src/pages/CapabilityLauncher.tsx')).toContain('Back to Dashboard');
    expect(read('src/pages/CapabilityLauncher.tsx')).not.toContain('navigate(-1)');
    expect(read('src/components/layout/PageNav.tsx')).not.toContain('navigate(-1)');
    expect(read('src/components/layout/PageNav.tsx')).toContain('Back to {resolvedHomeLabel}');
  });
});

describe('guided help honesty', () => {
  it('optional AI page does not wear the Guided Help name', () => {
    const page = read('src/pages/AiAssistant.tsx');
    expect(page).toContain('>Optional AI</h1>');
    expect(page).toContain('Free Guided Help uses built-in rules, not AI');
    expect(page).toContain('Contact support');
  });
  it('guided topics route unknowns to support', () => {
    expect(read('src/components/assistant/guidedTopics.ts')).toContain("to: '/contact'");
  });
});
