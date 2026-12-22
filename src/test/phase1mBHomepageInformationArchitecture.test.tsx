import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Landing from '@/pages/Landing';

vi.mock('@/components/SEOHead', () => ({
  default: () => null,
}));

const navigateSpy = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => navigateSpy,
  };
});

beforeEach(() => {
  navigateSpy.mockReset();
  sessionStorage.clear();
});

function renderLanding() {
  return render(
    <MemoryRouter initialEntries={['/']}>
      <Landing />
    </MemoryRouter>,
  );
}

/**
 * Homepage positioning re-pin: three audiences precede the guided driver chat.
 * The existing ordered section anchors remain protected. Sections removed from `/` (workspace walkthrough,
 * role sales cards, pricing preview, FAQ, founder story, duplicate CTAs) keep
 * their dedicated routes — they are simply no longer competing with the hero.
 */
describe('Phase 1M-B — Homepage information architecture', () => {
  it('renders the problem-first hero headline and live calculator (company redesign Dec 21, 2026)', () => {
    renderLanding();
    const hero = screen.getByTestId('landing-hero');
    expect(
      within(hero).getByRole('heading', {
        level: 1,
        name: 'Gross pay is not profit. Know what every load really makes.',
      }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('role-doors')).toHaveTextContent('Pick your seat. See your tools first.');
    expect(within(hero).getByTestId('hero-load-calculator')).toHaveTextContent('No account needed');
    expect(within(hero).getByTestId('hero-load-calculator')).toHaveTextContent('Sample numbers prefilled');
    expect(hero).toHaveTextContent('Every seat in trucking, driver-approved');
  });

  it('contains none of the forbidden phrases anywhere on the page', () => {
    const { container } = renderLanding();
    const text = container.textContent ?? '';
    expect(/two sides/i.test(text)).toBe(false);
    expect(/pick your side/i.test(text)).toBe(false);
    expect(/side hustle/i.test(text)).toBe(false);
  });

  it('keeps the driver, recruiter, and support actions wired in the seat doors (Option B)', () => {
    renderLanding();
    const seats = screen.getByTestId('role-doors');
    const findWork = within(seats).getByTestId('hero-path-find-work');
    const hire = within(seats).getByTestId('hero-path-hire-drivers');
    const agencyPlans = within(seats).getByTestId('hero-path-agency-pricing');
    expect(findWork).toHaveTextContent(/Find Work/);
    expect(hire).toHaveTextContent('Add Recruiter Workspace');
    expect(agencyPlans).toHaveTextContent('See Agency Plans');
    expect(screen.getByTestId('role-door-cta-support')).toHaveTextContent('See back-office tools');

    // Company redesign Dec 21, 2026: Find Work button opens the Find
    // Work page; the full chapter no longer lives on the frontpage.
    fireEvent.click(findWork);
    expect(navigateSpy).toHaveBeenLastCalledWith('/find-work');

    fireEvent.click(hire);
    expect(navigateSpy).toHaveBeenLastCalledWith('/auth?mode=signup&intent=recruiter');
    fireEvent.click(agencyPlans);
    expect(navigateSpy).toHaveBeenLastCalledWith('/pricing?audience=agency');
    fireEvent.click(screen.getByTestId('role-door-cta-support'));
    expect(navigateSpy).toHaveBeenLastCalledWith('/assistants-agencies');
  });

  it('renders exactly the locked hierarchy in order', () => {
    renderLanding();
    // Dec 21, 2026 company redesign story (Bert): hero with live
    // calculator, money doors, seats, how it connects, trust, Starter
    // Kit, tools, blunt, closing. Lower calculator and Find Work
    // chapters removed from the frontpage.
    const order = [
      'landing-header',
      'landing-hero',
      'money-doors',
      'role-doors',
      'role-overview-section',
      'trust-section',
      'home-starter-kit-section',
      'secondary-tools-section',
      'home-blunt-door',
      'closing-cta',
    ].map((id) => screen.getByTestId(id));

    for (let i = 1; i < order.length; i += 1) {
      expect(
        order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it('how-it-connects is a single four-step explanation; Find Work chapter is off the frontpage', () => {
    // Company redesign Dec 21, 2026 (Bert): the four-step Find Work
    // chapter was removed from the frontpage; the four connect steps
    // remain and the Find Work button/page/route stay.
    renderLanding();
    expect(screen.queryByTestId('how-it-works-section')).toBeNull();
    const section = screen.getByTestId('role-overview-section');
    expect(
      within(section).getByRole('heading', { name: 'How the work connects' }),
    ).toBeInTheDocument();
    const steps = section.querySelectorAll('[data-testid^="connect-step-"]');
    expect(steps.length).toBe(4);
  });

  it('keeps the driver seat door wired without a mockup image (Option B)', () => {
    renderLanding();
    const door = screen.getByTestId('role-door-driver');
    expect(within(door).queryByRole('img')).not.toBeInTheDocument();
    expect(door).toHaveTextContent('weekly closeouts');
    expect(door).toHaveTextContent('Free to start. Pro $19.99/month optional.');
    fireEvent.click(within(door).getByTestId('hero-path-find-work'));
    expect(navigateSpy).toHaveBeenLastCalledWith('/find-work');
  });

  it('removes the workspace walkthrough, role sales cards, pricing preview, FAQ, founder story, and duplicate CTAs from the homepage', () => {
    renderLanding();
    expect(screen.queryByRole('tablist', { name: /workspace previews/i })).not.toBeInTheDocument();
    expect(document.getElementById('solutions')).toBeNull();
    expect(document.querySelectorAll('[data-testid^="solution-card-"]').length).toBe(0);
    expect(screen.queryByTestId('pricing-preview-section')).not.toBeInTheDocument();
    expect(document.querySelectorAll('[data-testid^="pricing-preview-"]').length).toBe(0);
    expect(screen.queryByTestId('final-cta-section')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Quick answers' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Built from firsthand trucking experience.' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Start Free as a Driver/i })).not.toBeInTheDocument();
  });

  it('preserves the dedicated routes those sections moved back to', () => {
    renderLanding();
    // Desktop nav order: Find Work first (top header, Dec 21 2026), then
    // Features, then Pricing.
    fireEvent.click(screen.getByTestId('landing-header-desktop-nav').querySelectorAll('button')[2]);
    expect(navigateSpy).toHaveBeenLastCalledWith('/pricing');
    fireEvent.click(within(screen.getByTestId('secondary-tools-section')).getByTestId('secondary-tool-cta-calculators'));
    expect(navigateSpy).toHaveBeenLastCalledWith('/trucking-load-profit-calculator');
  });

  it('requires review, approved limited delegation, and outside-payment disclosures without unsupported claims', () => {
    const { container } = renderLanding();
    const text = container.textContent ?? '';
    const trust = screen.getByTestId('trust-section');
    // Company redesign Dec 21, 2026: trust copy is company proof now.
    expect(trust).toHaveTextContent(/built on driver approval/i);
    expect(/driver approv/i.test(text)).toBe(true);
    expect(trust).toHaveTextContent(/granted by the driver/i);
    expect(trust).toHaveTextContent(/limited to the permissions granted/i);
    expect(/does not process (service )?payments/i.test(text)).toBe(true);
    expect(trust).toHaveTextContent(/service payments.*arranged outside HaulTrackerPro/i);
    expect(/Verified recruiters post/i.test(text)).toBe(false);
    expect(/every action is audit[-\s]logged/i.test(text)).toBe(false);
    expect(/revoked instantly/i.test(text)).toBe(false);
    expect(/\b(?:verified|qualified|automatically vetted)\s+drivers\b/i.test(text)).toBe(false);
    expect(/\b(?:live\s+candidate[-\s]+(?:discovery|cards)|candidate[-\s]+discovery\s+is\s+live)\b/i.test(text)).toBe(false);
  });

  it('respects the responsive contract: desktop nav gated at lg, multi-card grids one-column by default, root overflow-x-hidden', () => {
    const { container } = renderLanding();
    const root = container.firstElementChild as HTMLElement;
    expect(root.className).toMatch(/overflow-x-hidden/);

    const desktopNav = screen.getByTestId('landing-header-desktop-nav');
    expect(desktopNav.className).toMatch(/hidden/);
    expect(desktopNav.className).toMatch(/lg:flex/);

    const paths = screen.getByTestId('role-doors');
    const articles = within(paths).getAllByRole('article');
    expect(articles).toHaveLength(5);
    articles.forEach((article) => {
      expect(article.className).toMatch(/flex h-full flex-col/);
      expect(article.className).not.toMatch(/(?:^|\s)grid-cols-[2-9]/);
    });
  });

  it('does not render the legacy six-card driver+recruiter pricing grid on the homepage', () => {
    renderLanding();
    expect(screen.queryByText('Free Verified')).not.toBeInTheDocument();
    expect(screen.queryByText('Fleet')).not.toBeInTheDocument();
    expect(screen.queryByText(/^See full pricing/)).not.toBeInTheDocument();
  });
});
