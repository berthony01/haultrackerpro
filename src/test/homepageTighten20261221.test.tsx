import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Landing from '@/pages/Landing';
import { MarketingHeader } from '@/components/marketing/MarketingHeader';

vi.mock('@/components/SEOHead', () => ({ default: () => null }));
const navigateSpy = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateSpy };
});
beforeEach(() => { navigateSpy.mockReset(); sessionStorage.clear(); });
const renderLanding = () => render(<MemoryRouter initialEntries={['/']}><Landing /></MemoryRouter>);

// Bert, Dec 21, 2026: homepage busy + phone menu crammed. Tighten to
// straight-to-the-point, premium, same story phone and desktop.
describe('homepage tighten + grouped menu (Dec 21, 2026)', () => {
  it('first screen: problem, who, primary Check a load, secondary Find Work, Guide', () => {
    renderLanding();
    const hero = screen.getByTestId('landing-hero');
    expect(within(hero).getByRole('heading', { level: 1 })).toHaveTextContent('Gross pay is not profit');
    expect(hero).toHaveTextContent('Drivers: real profit after deadhead, fuel, and expenses');
    expect(hero).toHaveTextContent('connect only with driver approval');
    expect(screen.getByTestId('hero-primary-calculator')).toHaveTextContent('Check a load free');
    expect(screen.getByTestId('hero-guide-link')).toHaveTextContent('Read the Guide');
    expect(screen.getByTestId('hero-guide-link').className).toContain('min-h-[44px]');
    fireEvent.click(screen.getByTestId('hero-guide-link'));
    expect(navigateSpy).toHaveBeenLastCalledWith('/how-to-use-haultrackerpro');
    // Money doors come right after the hero, before pick-your-seat.
    const doors = screen.getByTestId('money-doors');
    expect(hero.compareDocumentPosition(doors) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(doors.compareDocumentPosition(screen.getByTestId('role-doors')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('sample detail collapses behind a phone tap, summary stays, nothing deleted', () => {
    renderLanding();
    const toggle = screen.getByTestId('sample-toggle');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle.className).toContain('min-h-[44px]');
    expect(screen.getByTestId('hero-product-visual')).toHaveTextContent('Sample net');
    expect(screen.getByTestId('hero-product-visual')).toHaveTextContent('Sample numbers');
    // Detail exists in DOM (desktop shows it; phone opens it), not removed.
    expect(screen.getByTestId('hero-product-visual')).toHaveTextContent('Gross pay');
    expect(screen.getByTestId('hero-product-visual')).toHaveTextContent('One platform. Every seat in trucking');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Hide sample');
  });

  it('money doors and seat benefits are punchy, limits and entry/price unchanged', () => {
    renderLanding();
    const doors = screen.getByTestId('money-doors');
    expect(doors).toHaveTextContent('Three money doors. Limits up front.');
    expect(screen.getByTestId('money-door-recruiting')).toHaveTextContent('No trucks or DOT/MC needed');
    expect(screen.getByTestId('money-door-assistant')).toHaveTextContent('only with approval');
    expect(screen.getByTestId('money-door-referral')).toHaveTextContent('recruiter pays it externally');
    expect(doors).toHaveTextContent('No income is guaranteed');
    expect(doors).toHaveTextContent('Plans and tools can cost money later');
    expect(doors.textContent ?? '').not.toMatch(/spend no money|no money needed|guaranteed income/i);
    const seats: Record<string, string[]> = {
      driver: ['Know what every load really makes', 'Free to start. Pro $19.99/month optional.', 'Check a load free'],
      recruiter: ['one queue', 'First active opportunity free. Plans from $19/month.', 'See recruiting tools'],
      dispatch: ['connected drivers', 'Invite only', 'Dispatcher sign in'],
      safety: ['active loads', 'Invite only', 'Safety sign in'],
      support: ['bookkeeping straight, with driver approval', 'Assistants free for up to 3 drivers by invite. Agency from $29/month.', 'See back-office tools'],
    };
    for (const [key, texts] of Object.entries(seats)) {
      const door = screen.getByTestId(`role-door-${key}`);
      for (const t of texts) expect(door, key).toHaveTextContent(t);
      expect(within(door).getByRole('button').className).toContain('min-h-[44px]');
    }
  });

  it('homepage phone menu: grouped, Guide first, Sign In separate, no lost links, Escape closes', () => {
    renderLanding();
    const button = screen.getByTestId('landing-header-menu-button');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    expect(button.className).toContain('h-11');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByTestId('landing-header-mobile-menu');
    for (const g of ['Start here', 'Build a business', 'Explore']) expect(menu).toHaveTextContent(g);
    for (const label of ['Guide: How to use HaulTrackerPro', 'Check a load free', 'Find Work',
      'For Recruiters', 'Assistants & Agencies', 'Features', 'Pricing', 'Resources', 'Sign In']) {
      const item = within(menu).getByRole('button', { name: label });
      expect(item.className, label).toContain('min-h-[48px]');
    }
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('landing-header-mobile-menu')).toBeNull();
    expect(button).toHaveAttribute('aria-expanded', 'false');
    // Tapping a link closes the menu and navigates.
    fireEvent.click(button);
    fireEvent.click(within(screen.getByTestId('landing-header-mobile-menu')).getByRole('button', { name: 'Guide: How to use HaulTrackerPro' }));
    expect(navigateSpy).toHaveBeenLastCalledWith('/how-to-use-haultrackerpro');
    expect(screen.queryByTestId('landing-header-mobile-menu')).toBeNull();
    // Desktop Guide is prominent in the header too.
    expect(screen.getByTestId('landing-header-guide')).toHaveTextContent('Guide');
  });

  it('marketing header menu: grouped, Guide, no lost links, Escape closes', () => {
    render(<MemoryRouter initialEntries={['/pricing']}><MarketingHeader /></MemoryRouter>);
    const button = screen.getByTestId('marketing-header-menu-button');
    expect(button).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(button);
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByTestId('marketing-header-mobile-menu');
    for (const g of ['Start here', 'Build a business', 'Explore']) expect(menu).toHaveTextContent(g);
    for (const label of ['Guide: How to use HaulTrackerPro', 'Features', 'For Recruiters',
      'Assistants & Agencies', 'Pricing', 'Resources', 'FAQ', 'Sign In']) {
      const item = within(menu).getByRole('button', { name: label });
      expect(item.className, label).toContain('min-h-[48px]');
    }
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('marketing-header-mobile-menu')).toBeNull();
    expect(screen.getByTestId('marketing-header-guide')).toHaveTextContent('Guide');
  });
});
