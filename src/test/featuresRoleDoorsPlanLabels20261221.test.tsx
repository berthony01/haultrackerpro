import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import Features from '@/pages/Features';
import { featureList } from '@/lib/featureList';

vi.mock('@/components/SEOHead', () => ({ default: () => null }));
vi.mock('@/components/marketing/MarketingHeader', () => ({ default: () => null }));
vi.mock('@/components/marketing/MarketingFooter', () => ({ default: () => null }));
const navigateSpy = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateSpy };
});
beforeEach(() => { navigateSpy.mockReset(); });
const src = (p: string) => readFileSync(`${process.cwd()}/src/${p}`, 'utf8');

// Bert, Dec 21, 2026: Features role doors said only "Open door" for five
// combined seats, and every non-Pro tool carried a non-clickable
// "See plan" badge, including free core tracking. Now six seats
// (Driver, Recruiter, Dispatcher, Safety Team, Assistant, Agencies)
// each carry one named real button to that seat, plan labels are
// truthful (Free / Driver Pro / See plan) real buttons that open the
// exact plan anchor, and plain feature text is never fake-clickable.
describe('features role doors + plan labels (Dec 21, 2026)', () => {
  it('six role doors, professional labels, correct seat destinations, no Open door', () => {
    render(<MemoryRouter initialEntries={['/features']}><Features /></MemoryRouter>);
    const doors = within(screen.getByTestId('features-role-doors'));
    const expected: [string, string][] = [
      ['Driver: See driver plans', '/pricing?audience=driver#driver-plans'],
      ['Recruiter: Explore recruiter tools', '/recruiters'],
      ['Dispatcher: How Dispatch works', '/recruiter/guide#dispatch'],
      ['Safety Team: How Safety works', '/recruiter/guide#safety'],
      ['Assistant: See assistant access', '/pricing?audience=agency#assistant-plan'],
      ['Agencies: See agency plans', '/pricing?audience=agency#agency-plans'],
    ];
    const buttons = doors.getAllByRole('button');
    expect(buttons).toHaveLength(6);
    for (const [name, to] of expected) {
      const btn = doors.getByRole('button', { name });
      expect(btn.className).toContain('min-h-11');
      expect(btn.className).toBe(buttons[0].className);
      fireEvent.click(btn);
      expect(navigateSpy).toHaveBeenLastCalledWith(to);
    }
    expect(screen.queryByText('Open door')).toBeNull();
    expect(screen.getByText('role doors')).toBeTruthy();
    expect(src('pages/Features.tsx')).toContain("['6','role doors']");
  });

  it('plan labels are truthful real buttons to the exact plan anchor', () => {
    render(<MemoryRouter initialEntries={['/features']}><Features /></MemoryRouter>);
    const cases: [string, string, string][] = [
      // Core tracking is free: Load Tracking must say Free, not See plan.
      ['Load Tracking: Free, see the exact plan', 'Free', '/pricing?audience=driver#driver-free-plan'],
      ['Expense Tracking: Free, see the exact plan', 'Free', '/pricing?audience=driver#driver-free-plan'],
      ['Private Parking Spots: Free, see the exact plan', 'Free', '/pricing?audience=driver#driver-free-plan'],
      ['Basic Tax Set-Aside Estimate: Free, see the exact plan', 'Free', '/pricing?audience=driver#driver-free-plan'],
      // Contract protection (non-Pro) says See plan, driver plans anchor.
      ['Contract Ask Box: See plan, see the exact plan', 'See plan', '/pricing?audience=driver#driver-plans'],
      ['Driver Review & Decision: See plan, see the exact plan', 'See plan', '/pricing?audience=driver#driver-plans'],
      // Profit intelligence is Driver Pro, exact Pro card anchor.
      ['Score A Load Before You Take It: Driver Pro, see the exact plan', 'Driver Pro', '/pricing?audience=driver#driver-pro-plan'],
      ['Plain-English Clause Rewrite (Pro): Driver Pro, see the exact plan', 'Driver Pro', '/pricing?audience=driver#driver-pro-plan'],
      // Seat-specific See plan anchors.
      ['Telegram Group Loads: See plan, see the exact plan', 'See plan', '/pricing?audience=recruiter#for-recruiters'],
      ['Driver Assistants: See plan, see the exact plan', 'See plan', '/pricing?audience=agency#assistant-plan'],
      ['Agency Workspace: See plan, see the exact plan', 'See plan', '/pricing?audience=agency#agency-plans'],
    ];
    for (const [name, label, to] of cases) {
      // Phone and desktop both render the same button.
      const btns = screen.getAllByRole('button', { name });
      expect(btns, name).toHaveLength(2);
      for (const btn of btns) {
        expect(btn).toHaveTextContent(label);
        expect(btn.className).toContain('min-h-11');
        fireEvent.click(btn);
        expect(navigateSpy).toHaveBeenLastCalledWith(to);
      }
    }
  });

  it('every tool label matches its truth; no-plan tools carry no label; text is plain', () => {
    render(<MemoryRouter initialEntries={['/features']}><Features /></MemoryRouter>);
    const total = featureList.reduce((n, c) => n + c.features.length, 0);
    const proCount = featureList.flatMap((c) => c.features).filter((f) => f.pro).length;
    const labelButtons = document.querySelectorAll('[data-plan-label]');
    // Phone + desktop render each label once; 4 no-label tools excluded.
    expect(labelButtons).toHaveLength((total - 4) * 2);
    expect(document.querySelectorAll('[data-plan-label="Driver Pro"]')).toHaveLength(proCount * 2);
    for (const title of ['Admin Moderation', 'Secure Authentication', 'Complete Account Deletion']) {
      expect(screen.queryByRole('button', { name: new RegExp(`^${title}:`) })).toBeNull();
      expect(screen.getAllByText(title).length).toBeGreaterThan(0);
    }
    // Feature titles/descriptions are plain text, not buttons or links.
    for (const title of ['Load Tracking', 'Contract Ask Box', 'Agency Workspace']) {
      for (const el of screen.getAllByText(title)) {
        expect(el.closest('button')).toBeNull();
        expect(el.closest('a')).toBeNull();
      }
    }
  });

  it('pricing anchors exist and hash scroll lands on the exact plan; prices untouched', () => {
    const p = src('pages/Pricing.tsx');
    for (const id of ['driver-plans', 'driver-free-plan', 'driver-pro-plan', 'for-recruiters', 'assistant-plan', 'agency-plans']) {
      expect(p).toContain(`id="${id}"`);
    }
    expect(p).toContain('scrollIntoView');
    expect(p).toContain("annual ? '14.99' : '19.99'");
    expect(p).toContain('create-checkout');
  });

  it('guide matches the shipped doors and plan labels', () => {
    const g = src('pages/HowToUseHaulTrackerPro.tsx');
    expect(g).toContain('six role doors (Driver, Recruiter, Dispatcher, Safety Team, Assistant, and Agencies)');
    expect(g).toContain('every plan label on a tool (Free, Driver Pro, or See plan) is a real button that opens the exact plan it names');
    expect(g).toContain('no chapter, description, or key link is removed');
  });
});
