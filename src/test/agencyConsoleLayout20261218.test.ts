import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';

const dash = readFileSync('src/pages/AgencyDashboard.tsx', 'utf8');
const queue = readFileSync('src/components/agency/WorkQueueSection.tsx', 'utf8');
const packages = readFileSync('src/components/agency/ServicePackagesSection.tsx', 'utf8');
const requests = readFileSync('src/components/agency/ClientRequestsSection.tsx', 'utf8');

describe('agency console layout Dec 18 2026', () => {
  it('work queue first, then manage lane, checklist, funnel (Dec 21 2026 Step 4 supersedes Dec 18 checklist-first)', () => {
    const checklist = dash.indexOf('<AgencySetupChecklist');
    const work = dash.indexOf('<WorkQueueSection');
    const funnel = dash.indexOf('data-testid="agency-funnel"');
    const manage = dash.indexOf('data-testid="agency-manage"');
    expect(checklist).toBeGreaterThan(-1);
    expect(work).toBeLessThan(manage);
    expect(manage).toBeLessThan(checklist);
    expect(checklist).toBeLessThan(funnel);
    // The old duplicated bottom header is gone. Switch Workspace appears
    // twice in source (desktop header + phone bottom-bar More) but the
    // header copy is desktop-only, so only one is ever visible.
    expect(dash.match(/Switch Workspace/g)).toHaveLength(2);
    expect(dash).toContain('hidden min-h-11 lg:inline-flex');
  });

  it('every shortcut scrolls to and focuses the manage lane', () => {
    expect(dash).toContain('const openAgencyTab');
    expect(dash).toContain('scrollIntoView');
    expect(dash).toContain('manageHeadingRef.current?.focus');
    expect(dash).toContain("onOpenTab={openAgencyTab}");
    expect(dash).toContain("openAgencyTab('packages')");
    expect(dash).not.toContain("onClick={() => setActiveTab('packages')}");
  });

  it('checklist is readable, progress based, next step highlighted', () => {
    expect(dash).toContain('Finish setting up your agency');
    expect(dash).toContain('role="progressbar"');
    // Track must stay dark and fill exactly pct, never a full orange bar at 25%.
    expect(dash).toContain('data-testid="agency-setup-progress-track"');
    expect(dash).toContain("backgroundColor: 'hsl(220 30% 18%)'");
    expect(dash).toContain('data-testid="agency-setup-progress-fill"');
    expect(dash).toContain('width: `${pct}%`');
    expect(dash).toContain('Next step');
    expect(dash).toContain('Manual beta access is active');
    expect(dash).toContain("label: 'Get my share link', tab: 'overview'");
    expect(dash).toContain('optional: true');
    expect(dash).not.toContain('doneCount >= 4');
  });

  it('funnel is plain and empty states teach the next action', () => {
    expect(dash).toContain('How clients come in');
    expect(dash).toContain('Nothing starts until the driver approves');
    expect(queue).toContain('No work waiting today.');
    expect(queue).toContain('Add a task');
    expect(requests).toContain('No driver requests waiting.');
    expect(packages).toContain('Setup & Billing');
    expect(packages).not.toContain('Overview tab');
  });
});
