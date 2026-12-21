import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import Landing from '@/pages/Landing';
import RecruiterGuide from '@/pages/recruiter/RecruiterGuide';

vi.mock('@/components/SEOHead', () => ({ default: () => null }));
const navigateSpy = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateSpy };
});
beforeEach(() => { navigateSpy.mockReset(); sessionStorage.clear(); });
const guideSrc = readFileSync(`${process.cwd()}/src/pages/HowToUseHaulTrackerPro.tsx`, 'utf8');

// Bert, Dec 21, 2026: Dispatch and Safety seat cards showed a blank
// reserved row where the other cards have a secondary button. They now
// carry real "How Dispatch works" / "How Safety works" buttons in the
// same 48px outline style, opening the Dispatch and Safety sections of
// the existing company guide. Invite-only truth unchanged: no fake
// signup, no standalone dispatch/safety claim.
describe('dispatch and safety guide buttons (Dec 21, 2026)', () => {
  it('both cards carry the exact labels under their sign-in buttons', () => {
    render(<MemoryRouter initialEntries={['/']}><Landing /></MemoryRouter>);
    const dispatch = within(screen.getByTestId('role-door-dispatch'));
    const safety = within(screen.getByTestId('role-door-safety'));
    expect(dispatch.getByTestId('role-door-cta-dispatch')).toHaveTextContent('Dispatcher sign in');
    expect(dispatch.getByTestId('hero-path-dispatch-guide')).toHaveTextContent('How Dispatch works');
    expect(safety.getByTestId('role-door-cta-safety')).toHaveTextContent('Safety sign in');
    expect(safety.getByTestId('hero-path-safety-guide')).toHaveTextContent('How Safety works');
    // Secondary comes after the primary in each card.
    for (const [card, primary, secondary] of [
      ['role-door-dispatch', 'role-door-cta-dispatch', 'hero-path-dispatch-guide'],
      ['role-door-safety', 'role-door-cta-safety', 'hero-path-safety-guide'],
    ] as const) {
      const buttons = within(screen.getByTestId(card)).getAllByRole('button');
      expect(buttons.map((b) => b.getAttribute('data-testid'))).toEqual([primary, secondary]);
    }
    // Invite-only entry truth unchanged, no signup claim added.
    expect(screen.getByTestId('role-door-dispatch')).toHaveTextContent('Included in the authorized company Dispatch workspace. Invite only.');
    expect(screen.getByTestId('role-door-safety')).toHaveTextContent('Included with an authorized company workspace. Invite only.');
  });

  it('buttons match the other secondary buttons and open real guide sections', () => {
    render(<MemoryRouter initialEntries={['/']}><Landing /></MemoryRouter>);
    const reference = screen.getByTestId('hero-path-find-work');
    for (const id of ['hero-path-dispatch-guide', 'hero-path-safety-guide']) {
      const btn = screen.getByTestId(id);
      expect(btn.className, id).toBe(reference.className);
      expect(btn.className, id).toContain('h-[48px]');
      expect(btn.className, id).toContain('min-h-[48px]');
      expect(btn.className, id).toContain('w-full');
      expect(btn.className, id).toContain('border');
    }
    fireEvent.click(screen.getByTestId('hero-path-dispatch-guide'));
    expect(navigateSpy).toHaveBeenCalledWith('/recruiter/guide#dispatch');
    navigateSpy.mockReset();
    fireEvent.click(screen.getByTestId('hero-path-safety-guide'));
    expect(navigateSpy).toHaveBeenCalledWith('/recruiter/guide#safety');
    // No blank reserved row remains on any seat card.
    for (const key of ['driver', 'recruiter', 'dispatch', 'safety', 'support']) {
      expect(screen.queryByTestId(`role-door-secondary-spacer-${key}`), key).toBeNull();
    }
  });

  it('guide destinations exist and tell the invite-only truth', () => {
    render(<MemoryRouter initialEntries={['/recruiter/guide#safety']}><RecruiterGuide /></MemoryRouter>);
    const dispatchSection = document.getElementById('dispatch');
    const safetySection = document.getElementById('safety');
    expect(dispatchSection).not.toBeNull();
    expect(dispatchSection).toHaveTextContent('Company Dispatch and Telegram Mini App');
    expect(safetySection).not.toBeNull();
    expect(safetySection).toHaveTextContent('Company Safety workspace');
    expect(safetySection).toHaveTextContent('invite-only');
    expect(safetySection).toHaveTextContent('no standalone Safety signup');
    expect(safetySection).toHaveTextContent('agreed pay is not shown');
    const safetySignIn = within(safetySection as HTMLElement).getByRole('link', { name: /Safety sign in/ });
    expect(safetySignIn.getAttribute('href')).toBe('/auth?mode=login&next=%2Fsafety');
  });

  it('how-to-use guide homepage card matches the new buttons', () => {
    expect(guideSrc).toContain('How Dispatch works and How Safety works buttons');
    expect(guideSrc).toContain('both seats stay invite-only');
  });
});
