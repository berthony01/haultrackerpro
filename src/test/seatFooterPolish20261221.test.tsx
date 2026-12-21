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
const renderLanding = () =>
  render(<MemoryRouter initialEntries={['/']}><Landing /></MemoryRouter>);
const src = readFileSync(`${process.cwd()}/src/pages/Landing.tsx`, 'utf8');
const footerSrc = readFileSync(`${process.cwd()}/src/components/marketing/MarketingFooter.tsx`, 'utf8');
const guideSrc = readFileSync(`${process.cwd()}/src/pages/HowToUseHaulTrackerPro.tsx`, 'utf8');

// Bert, Dec 21 2026 (screenshot): Pick your seat cards were uneven (text
// lengths, price/button alignment, secondary buttons on only some cards,
// button text wrapping unevenly) and the footer could be much more
// professional on phone and desktop. Fix is layout only: same seats,
// truth, prices, button labels and destinations, same 30 footer links
// and content on both screens, nothing hidden.
describe('seat cards and premium footer polish (Dec 21, 2026)', () => {
  it('seat grid equalizes card heights in every multi-column row', () => {
    expect(src).toContain('min-[480px]:auto-rows-fr');
    expect(src).toContain('items-stretch');
    renderLanding();
    for (const key of ['driver', 'recruiter', 'dispatch', 'safety', 'support']) {
      const card = screen.getByTestId(`role-door-${key}`);
      expect(card.className, key).toContain('flex h-full flex-col');
      expect(card.className, key).toContain('p-5');
    }
  });

  it('every seat card has a real secondary button so buttons line up', () => {
    renderLanding();
    // Dec 21, 2026 (Bert, later same day): Dispatch and Safety got real
    // guide buttons replacing the reserved spacers, same 48px outline row.
    for (const id of ['hero-path-find-work', 'hero-path-hire-drivers', 'hero-path-dispatch-guide', 'hero-path-safety-guide', 'hero-path-agency-pricing']) {
      const btn = screen.getByTestId(id);
      expect(btn.className, id).toContain('h-[48px]');
      expect(btn.className, id).toContain('w-full');
    }
    fireEvent.click(screen.getByTestId('hero-path-hire-drivers'));
    expect(navigateSpy).toHaveBeenCalledWith('/auth?mode=signup&intent=recruiter');
    navigateSpy.mockReset();
    fireEvent.click(screen.getByTestId('hero-path-agency-pricing'));
    expect(navigateSpy).toHaveBeenCalledWith('/pricing?audience=agency');
    navigateSpy.mockReset();
    fireEvent.click(screen.getByTestId('hero-path-dispatch-guide'));
    expect(navigateSpy).toHaveBeenCalledWith('/recruiter/guide#dispatch');
    navigateSpy.mockReset();
    fireEvent.click(screen.getByTestId('hero-path-safety-guide'));
    expect(navigateSpy).toHaveBeenCalledWith('/recruiter/guide#safety');
    // No reserved spacer renders on any card now.
    for (const key of ['driver', 'recruiter', 'dispatch', 'safety', 'support']) {
      expect(screen.queryByTestId(`role-door-secondary-spacer-${key}`), key).toBeNull();
    }
  });

  it('primary buttons are one fixed height, full width, same labels and doors', () => {
    renderLanding();
    const doors: Array<[string, string]> = [
      ['driver', 'Check a load free'],
      ['recruiter', 'See recruiting tools'],
      ['dispatch', 'Dispatcher sign in'],
      ['safety', 'Safety sign in'],
      ['support', 'See back-office tools'],
    ];
    for (const [key, label] of doors) {
      const cta = screen.getByTestId(`role-door-cta-${key}`);
      expect(cta, key).toHaveTextContent(label);
      expect(cta.className, key).toContain('h-[52px]');
      expect(cta.className, key).toContain('w-full');
      expect(cta.className, key).toContain('text-sm');
    }
    fireEvent.click(screen.getByTestId('role-door-cta-recruiter'));
    expect(navigateSpy).toHaveBeenCalledWith('/recruiters');
    navigateSpy.mockReset();
    fireEvent.click(screen.getByTestId('role-door-cta-dispatch'));
    expect(navigateSpy).toHaveBeenCalledWith('/auth?mode=login&next=%2Fdispatch');
    navigateSpy.mockReset();
    fireEvent.click(screen.getByTestId('role-door-cta-safety'));
    expect(navigateSpy).toHaveBeenCalledWith('/auth?mode=login&next=%2Fsafety');
    navigateSpy.mockReset();
    fireEvent.click(screen.getByTestId('role-door-cta-support'));
    expect(navigateSpy).toHaveBeenCalledWith('/assistants-agencies');
  });

  it('seat truth and entry prices are unchanged', () => {
    renderLanding();
    const expected: Array<[string, string]> = [
      ['driver', 'Free to start. Pro $19.99/month optional.'],
      ['recruiter', 'First active opportunity free. Plans $19 to $149/month.'],
      ['dispatch', 'Included in the authorized company Dispatch workspace. Invite only.'],
      ['safety', 'Included with an authorized company workspace. Invite only.'],
      ['support', 'Assistants free for up to 3 drivers by invite. Agency from $29/month.'],
    ];
    for (const [key, entry] of expected) {
      expect(screen.getByTestId(`role-door-${key}`), key).toHaveTextContent(entry);
    }
    // Title and price zones reserve the same lines in multi-column rows.
    expect(src).toContain('min-[480px]:min-h-[2.75rem]');
    expect(src).toContain('min-[480px]:min-h-[4.35rem]');
  });

  it('footer keeps all 30 links plus brand and legal doors, nothing hidden', () => {
    renderLanding();
    const footer = document.querySelector('footer');
    expect(footer).not.toBeNull();
    const nav = within(footer as HTMLElement).getByRole('navigation', { name: 'Footer' });
    const links = within(nav).getAllByRole('link');
    expect(links).toHaveLength(25);
    for (const link of links) {
      expect(link.className).toContain('min-h-[44px]');
    }
    // Brand door, Start Free, Sign In, Terms, Privacy = 30 footer links.
    expect(within(footer as HTMLElement).getAllByRole('link')).toHaveLength(30);
    expect(footer).toHaveTextContent('One platform for drivers, recruiters, dispatch, safety, assistants, and agencies, connected by driver approval.');
    expect(footer).toHaveTextContent('All rights reserved.');
    expect(footer).toHaveTextContent('Driver approval controls every connection. Always verify financial and tax information.');
    // No hiding mechanism on any screen size.
    expect(footerSrc).not.toMatch(/className="[^"]*\bhidden\b/);
    expect(footerSrc).not.toContain('<details');
  });

  it('footer hierarchy: brand row, aligned columns, clean legal row', () => {
    expect(footerSrc).toContain('lg:grid-cols-[minmax(0,1fr)_auto]');
    expect(footerSrc).toContain('grid-cols-2');
    expect(footerSrc).toContain('md:grid-cols-3');
    expect(footerSrc).toContain('lg:grid-cols-5');
    // Equal full-width brand doors on phone, fixed height both screens.
    expect(footerSrc).toContain('grid grid-cols-2 gap-3 lg:flex');
    expect(footerSrc).toContain('h-[52px]');
    // Column headings reserve the same lines so link rows start aligned.
    expect(footerSrc).toContain('min-h-[2.5rem]');
    expect(footerSrc).toContain('env(safe-area-inset-bottom)');
  });

  it('guide homepage card still matches the page', () => {
    expect(guideSrc).toContain('evenly lined-up cards');
    expect(guideSrc).toContain('footer shows every link column in full on both screens');
  });
});
