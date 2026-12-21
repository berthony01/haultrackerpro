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
    // Company redesign Dec 21, 2026: subline speaks to every seat.
    expect(hero).toHaveTextContent('Drivers see real profit after deadhead, fuel, and expenses');
    expect(hero).toHaveTextContent('Recruiters hire');
    expect(hero).toHaveTextContent('Driver approval starts every connection');
    expect(screen.getByTestId('hero-primary-calculator')).toHaveTextContent('Check a load free');
    expect(screen.getByTestId('hero-guide-link')).toHaveTextContent('Read the Guide');
    expect(screen.getByTestId('hero-guide-link').className).toContain('min-h-[48px]');
    fireEvent.click(screen.getByTestId('hero-guide-link'));
    expect(navigateSpy).toHaveBeenLastCalledWith('/how-to-use-haultrackerpro');
    // Money doors come right after the hero, before pick-your-seat.
    const doors = screen.getByTestId('money-doors');
    expect(hero.compareDocumentPosition(doors) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(doors.compareDocumentPosition(screen.getByTestId('role-doors')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('live calculator shows in full by default on both screens, no tap (company redesign)', () => {
    // Dec 21, 2026: static sample mockup replaced by the live calculator
    // with labeled sample defaults; seat quick-buttons removed, seats are
    // in Pick your seat right below the money doors.
    renderLanding();
    expect(screen.queryByTestId('sample-toggle')).toBeNull();
    const calc = screen.getByTestId('hero-load-calculator');
    expect(calc).toHaveTextContent('Load Profit Calculator');
    expect(calc).toHaveTextContent('No account needed');
    expect(calc).toHaveTextContent('Sample numbers prefilled');
    expect(calc).toHaveTextContent('Sample net profit');
    expect(calc).toHaveTextContent('Every seat in trucking, driver-approved');
    for (const id of ['hero-calc-gross', 'hero-calc-loaded', 'hero-calc-empty', 'hero-calc-expenses']) {
      expect(screen.getByTestId(id).className).toContain('h-11');
    }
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
      recruiter: ['one queue', 'First active opportunity free. Plans $19 to $149/month.', 'See recruiting tools'],
      dispatch: ['connected drivers', 'Invite only', 'Dispatcher sign in'],
      safety: ['active loads', 'Invite only', 'Safety sign in'],
      support: ['bookkeeping straight for each client', 'Assistants free for up to 3 drivers by invite. Agency from $29/month.', 'See back-office tools'],
    };
    for (const [key, texts] of Object.entries(seats)) {
      const door = screen.getByTestId(`role-door-${key}`);
      for (const t of texts) expect(door, key).toHaveTextContent(t);
      for (const b of within(door).getAllByRole('button')) expect(b.className).toMatch(/min-h-\[(44|48)px\]/);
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
