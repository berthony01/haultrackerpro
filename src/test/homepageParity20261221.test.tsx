import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import Landing from '@/pages/Landing';

vi.mock('@/components/SEOHead', () => ({ default: () => null }));
const navigateSpy = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateSpy };
});
beforeEach(() => { navigateSpy.mockReset(); sessionStorage.clear(); });
const renderLanding = () => render(<MemoryRouter initialEntries={['/']}><Landing /></MemoryRouter>);
const src = readFileSync(`${process.cwd()}/src/pages/Landing.tsx`, 'utf8');

// Bert, Dec 21 2026: one homepage story on phone and desktop, same order.
// Phone may collapse detail behind a tap; it may not delete a chapter,
// and desktop may not hide the money doors.
describe('homepage content parity (Dec 21, 2026)', () => {
  it('renders the unified story in the locked order', () => {
    renderLanding();
    const order = [
      'landing-hero', 'money-doors', 'role-doors', 'home-calculator-section',
      'role-overview-section', 'trust-section', 'home-starter-kit-section',
      'how-it-works-section', 'hero-audience-paths', 'secondary-tools-section',
      'home-blunt-door', 'closing-cta',
    ].map((id) => screen.getByTestId(id));
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });

  it('shows all three money doors with truthful limits, no income or no-spend claim', () => {
    renderLanding();
    const doors = screen.getByTestId('money-doors');
    expect(within(doors).getByTestId('money-door-recruiting')).toHaveTextContent('Start a recruiting business');
    expect(within(doors).getByTestId('money-door-recruiting')).toHaveTextContent('First active opportunity free');
    expect(within(doors).getByTestId('money-door-assistant')).toHaveTextContent('Driver-assistant or bookkeeping business');
    expect(within(doors).getByTestId('money-door-assistant')).toHaveTextContent('only with approval');
    expect(within(doors).getByTestId('money-door-referral')).toHaveTextContent('recruiter pays it externally');
    expect(doors).toHaveTextContent('No income is guaranteed');
    expect(doors).toHaveTextContent('Plans and tools can cost money later');
    expect(doors.textContent ?? '').not.toMatch(/spend no money|no money needed|guaranteed income/i);
    // Not phone-only or desktop-only.
    expect(doors.className).not.toMatch(/hidden|lg:hidden/);
    fireEvent.click(within(doors).getByTestId('money-door-recruiting'));
    expect(navigateSpy).toHaveBeenLastCalledWith('/recruiters');
  });

  it('keeps pick-your-seat value, entry, and CTA text for every seat', () => {
    renderLanding();
    for (const key of ['driver', 'recruiter', 'dispatch', 'safety', 'support']) {
      const door = screen.getByTestId(`role-door-${key}`);
      expect(door.textContent?.length).toBeGreaterThan(60);
      expect(within(door).getByRole('button')).toBeInTheDocument();
    }
    expect(screen.getByTestId('role-door-driver')).toHaveTextContent('Know what every load really makes');
    expect(screen.getByTestId('role-door-driver')).toHaveTextContent('Free to start. Pro $19.99/month optional.');
    expect(screen.getByTestId('role-door-support')).toHaveTextContent('Assistants free for up to 3 drivers by invite');
    // Body copy is not hidden on phone anymore.
    expect(src).not.toContain('hidden flex-1 text-sm leading-relaxed lg:block');
  });

  it('no homepage chapter is hidden by screen width; collapse toggles exist instead', () => {
    renderLanding();
    for (const id of ['money-doors', 'role-doors', 'home-calculator-section', 'role-overview-section',
      'trust-section', 'home-starter-kit-section', 'how-it-works-section', 'hero-audience-paths',
      'secondary-tools-section', 'home-blunt-door', 'closing-cta']) {
      expect(screen.getByTestId(id).className, id).not.toMatch(/(^|\s)hidden(\s|$)|lg:hidden/);
    }
    expect(src).not.toContain('mobile-opportunity-strip');
    expect(src).not.toContain('hidden border-t lg:block');
    expect(src).not.toContain('hidden lg:block border-t');
    for (const id of ['trust-toggle', 'find-work-toggle', 'audience-toggle', 'tools-toggle', 'blunt-toggle']) {
      const toggle = screen.getByTestId(id);
      expect(toggle.className).toContain('min-h-[44px]');
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');
    }
  });

  it('how-it-connects and trust keep the same words; closing CTA present', () => {
    renderLanding();
    const connect = screen.getByTestId('role-overview-section');
    for (const t of ['Recruiting', 'Driver approves a connection', 'Authorized staff assign loads', 'Driver sees the load']) {
      expect(connect).toHaveTextContent(t);
    }
    expect(screen.getByTestId('trust-section')).toHaveTextContent('Your data. Your decisions.');
    expect(screen.getByTestId('closing-cta')).toHaveTextContent('Pick your seat. Start in minutes.');
    expect(screen.getByTestId('home-starter-kit-section')).toHaveTextContent('Get the free Starter Kit');
  });

  it('footer carries the same key link columns on the homepage', () => {
    const { container } = renderLanding();
    const footer = container.querySelector('footer');
    expect(footer).not.toBeNull();
    for (const title of ['Drivers', 'Recruiters & Carriers', 'Company Operations', 'Assistants & Agencies', 'Company']) {
      expect(footer).toHaveTextContent(title);
    }
    for (const label of ['Find Work', 'Recruiter Pricing', 'Safety Sign In', 'Agency Pricing', 'Legal Center', 'Terms', 'Privacy', 'Sign In']) {
      expect(footer).toHaveTextContent(label);
    }
    expect(src).toContain('parityLinks');
  });
});
