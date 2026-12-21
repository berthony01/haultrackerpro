import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import Landing from '@/pages/Landing';
import { computeHeroLoadProfit, HERO_CALCULATOR_SAMPLE } from '@/components/home/HeroLoadCalculator';

vi.mock('@/components/SEOHead', () => ({ default: () => null }));
const navigateSpy = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateSpy };
});
beforeEach(() => { navigateSpy.mockReset(); sessionStorage.clear(); });
const renderLanding = (entry = '/') =>
  render(<MemoryRouter initialEntries={[entry]}><Landing /></MemoryRouter>);
const src = readFileSync(`${process.cwd()}/src/pages/Landing.tsx`, 'utf8');
const footerSrc = readFileSync(`${process.cwd()}/src/components/marketing/MarketingFooter.tsx`, 'utf8');
const guideSrc = readFileSync(`${process.cwd()}/src/pages/HowToUseHaulTrackerPro.tsx`, 'utf8');

// Bert, Dec 21 2026, frontpage company redesign (audited plan): live dark
// hero Load Profit Calculator instead of the sample mockup, all-seat hero,
// money doors right after the hero, framed sections with consistent
// buttons, full Find Work chapter and duplicate lower calculator chapter
// removed from the frontpage, personal driver language removed, company
// voice. Same default content and order on phone and desktop.
describe('frontpage company calculator redesign (Dec 21, 2026)', () => {
  it('section order: hero+calculator, money, seats, connects, trust, kit, tools, blunt, closing', () => {
    renderLanding();
    const order = [
      'landing-hero', 'money-doors', 'role-doors', 'role-overview-section',
      'trust-section', 'home-starter-kit-section', 'secondary-tools-section',
      'home-blunt-door', 'closing-cta',
    ].map((id) => screen.getByTestId(id));
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    // Calculator lives inside the hero, before the money doors.
    const calc = screen.getByTestId('hero-load-calculator');
    expect(screen.getByTestId('landing-hero').contains(calc)).toBe(true);
    expect(calc.compareDocumentPosition(screen.getByTestId('money-doors')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('removed chapters stay removed: Find Work chapter, lower calculator, sample mockup', () => {
    renderLanding();
    expect(screen.queryByTestId('how-it-works-section')).toBeNull();
    expect(screen.queryByTestId('home-calculator-section')).toBeNull();
    expect(screen.queryByTestId('hero-product-visual')).toBeNull();
    expect(screen.queryByTestId('home-conversation-input')).toBeNull();
    expect(src).not.toContain('Find trucking work');
    expect(src).not.toContain('Sample load: Atlanta to Miami');
    expect(src).not.toContain('LoadProfitCalculatorCard');
    expect(src).not.toContain('HomeConversationHero');
    // Find Work button, page route, and driver-card button stay.
    fireEvent.click(screen.getByTestId('hero-find-work'));
    expect(navigateSpy).toHaveBeenCalledWith('/find-work');
    navigateSpy.mockReset();
    fireEvent.click(screen.getByTestId('hero-path-find-work'));
    expect(navigateSpy).toHaveBeenCalledWith('/find-work');
  });

  it('hero headline keeps the driver money hook, subline speaks to every seat', () => {
    renderLanding();
    const hero = screen.getByTestId('landing-hero');
    expect(within(hero).getByRole('heading', { level: 1 })).toHaveTextContent(
      'Gross pay is not profit. Know what every load really makes.',
    );
    for (const seat of ['Drivers see real profit', 'Recruiters hire', 'Dispatchers keep loads organized', 'Safety stays ahead', 'Assistants and agencies run the back office', 'Driver approval starts every connection']) {
      expect(hero, seat).toHaveTextContent(seat);
    }
  });

  it('calculator is live, no account, sample defaults labeled, instant math', () => {
    renderLanding();
    const calc = screen.getByTestId('hero-load-calculator');
    expect(calc).toHaveTextContent('Load Profit Calculator');
    expect(calc).toHaveTextContent('No account needed');
    expect(calc).toHaveTextContent('Sample numbers prefilled');
    expect(screen.getByTestId('hero-calc-gross')).toHaveValue(HERO_CALCULATOR_SAMPLE.grossPay);
    expect(screen.getByTestId('hero-calc-net')).toHaveTextContent('$1,953.00');
    expect(screen.getByTestId('hero-calc-net-rpm')).toHaveTextContent('$1.95');
    expect(screen.getByTestId('hero-calc-gross-rpm')).toHaveTextContent('$2.57');
    // Instant update on edit, sample label clears.
    fireEvent.change(screen.getByTestId('hero-calc-gross'), { target: { value: '3000' } });
    expect(screen.getByTestId('hero-calc-net')).toHaveTextContent('$2,388.00');
    expect(calc).toHaveTextContent('Your numbers');
    expect(calc).not.toHaveTextContent('Sample net profit');
    // Full calculator link for detail.
    fireEvent.click(screen.getByTestId('hero-calc-full'));
    expect(navigateSpy).toHaveBeenCalledWith('/trucking-load-profit-calculator');
  });

  it('calculator math edges: zero miles, blank, negative, non-numeric, expenses over gross', () => {
    expect(computeHeroLoadProfit({ grossPay: '2565', loadedMiles: '900', emptyMiles: '100', expenses: '612' }))
      .toEqual({ ok: true, allMiles: 1000, net: 1953, netRpm: 1.953, grossRpm: 2.565 });
    const zeroMiles = computeHeroLoadProfit({ grossPay: '1000', loadedMiles: '0', emptyMiles: '0', expenses: '200' });
    expect(zeroMiles).toEqual({ ok: true, allMiles: 0, net: 800, netRpm: null, grossRpm: null });
    const blank = computeHeroLoadProfit({ grossPay: '', loadedMiles: '', emptyMiles: '', expenses: '' });
    expect(blank).toEqual({ ok: true, allMiles: 0, net: 0, netRpm: null, grossRpm: null });
    expect(computeHeroLoadProfit({ grossPay: '-5', loadedMiles: '10', emptyMiles: '0', expenses: '0' }).ok).toBe(false);
    expect(computeHeroLoadProfit({ grossPay: 'abc', loadedMiles: '10', emptyMiles: '0', expenses: '0' }).ok).toBe(false);
    const loss = computeHeroLoadProfit({ grossPay: '500', loadedMiles: '400', emptyMiles: '100', expenses: '700' });
    expect(loss.net).toBe(-200);
    expect(loss.netRpm).toBe(-0.4);
    // $ and commas are accepted.
    expect(computeHeroLoadProfit({ grossPay: '$2,565', loadedMiles: '900', emptyMiles: '100', expenses: '612' }).net).toBe(1953);
  });

  it('invalid calculator input shows a guard message, not a wrong result', () => {
    renderLanding();
    fireEvent.change(screen.getByTestId('hero-calc-loaded'), { target: { value: '-10' } });
    expect(screen.getByTestId('hero-load-calculator')).toHaveTextContent('Enter numbers of 0 or more');
    expect(screen.queryByTestId('hero-calc-net')).toBeNull();
  });

  it('money doors framed with real buttons and truthful limits', () => {
    renderLanding();
    for (const key of ['recruiting', 'assistant', 'referral']) {
      const cta = screen.getByTestId(`money-door-cta-${key}`);
      expect(cta.tagName).toBe('BUTTON');
      expect(cta.className).toContain('min-h-[48px]');
    }
    expect(screen.getByTestId('money-door-recruiting')).toHaveTextContent('as an Independent Recruiter');
    expect(screen.getByTestId('money-doors')).toHaveTextContent('No income is guaranteed');
    fireEvent.click(screen.getByTestId('money-door-cta-recruiting'));
    expect(navigateSpy).toHaveBeenCalledWith('/recruiters');
  });

  it('pick your seat: problem, benefit, entry price, orange primary and outline secondary', () => {
    renderLanding();
    const seats: Array<[string, string, string]> = [
      ['driver', 'Gross pay hides deadhead', 'Free to start. Pro $19.99/month optional.'],
      ['recruiter', 'lost in texts and spreadsheets', 'First active opportunity free. Plans $19 to $149/month.'],
      ['dispatch', 'scattered across calls and chats', 'Invite only.'],
      ['safety', 'Expirations sneak up', 'Invite only.'],
      ['support', 'paperwork piles up', 'Assistants free for up to 3 drivers by invite. Agency from $29/month.'],
    ];
    for (const [key, problem, entry] of seats) {
      const card = screen.getByTestId(`role-door-${key}`);
      expect(card, key).toHaveTextContent(problem);
      expect(card, key).toHaveTextContent(entry);
      const cta = screen.getByTestId(`role-door-cta-${key}`);
      expect(cta.className).toContain('min-h-[48px]');
      expect(cta.getAttribute('style') || '').toContain('background');
    }
    for (const id of ['hero-path-find-work', 'hero-path-hire-drivers', 'hero-path-agency-pricing']) {
      const btn = screen.getByTestId(id);
      expect(btn.tagName).toBe('BUTTON');
      expect(btn.className).toContain('border');
      expect(btn.className).not.toContain('underline');
    }
  });

  it('no mixed underline text links remain on the frontpage', () => {
    renderLanding();
    expect(src).not.toContain('underline underline-offset-4');
  });

  it('trust section is company proof with an obvious Help Center button', () => {
    renderLanding();
    const trust = screen.getByTestId('trust-section');
    for (const key of ['approval', 'permissions', 'roles', 'support']) {
      expect(within(trust).getByTestId(`trust-card-${key}`)).toBeInTheDocument();
    }
    expect(trust).toHaveTextContent('does not process service payments');
    fireEvent.click(screen.getByTestId('trust-help-center-cta'));
    expect(navigateSpy).toHaveBeenCalledWith('/docs');
  });

  it('starter kit orange primary, blunt separate product, closing company voice', () => {
    renderLanding();
    const kit = screen.getByTestId('home-starter-kit-cta');
    expect(kit).toHaveTextContent('Get free Starter Kit');
    expect(kit.getAttribute('style') || '').toContain('background');
    expect(screen.getByTestId('home-starter-kit-section')).toHaveTextContent('Free, no card.');
    const blunt = screen.getByTestId('home-blunt-door');
    expect(blunt).toHaveTextContent('A separate product and site');
    expect(blunt).toHaveTextContent('no shared account, no merged list');
    expect(screen.getByTestId('home-blunt-link')).toHaveTextContent('Visit Blunt N Uncut');
    const closing = screen.getByTestId('closing-cta');
    expect(closing).toHaveTextContent('Pick your seat. Start in minutes.');
    expect(closing).toHaveTextContent('One platform. Every seat in trucking, driver-approved.');
  });

  it('personal driver language is gone from frontpage and footer', () => {
    renderLanding();
    for (const phrase of ['separate site by the same driver', 'Built by a working', 'working Class A truck driver', 'working truck driver']) {
      expect(src, phrase).not.toContain(phrase);
      expect(footerSrc, phrase).not.toContain(phrase);
    }
    expect(footerSrc).toContain('connected by driver approval');
  });

  it('shared job link landing on the homepage goes to Find Work for that job', () => {
    window.history.pushState({}, '', '/?job=123e4567-e89b-12d3-a456-426614174000');
    try {
      renderLanding('/?job=123e4567-e89b-12d3-a456-426614174000');
    } finally {
      window.history.pushState({}, '', '/');
    }
    expect(navigateSpy).toHaveBeenCalledWith(
      '/find-work?job=123e4567-e89b-12d3-a456-426614174000',
      { replace: true },
    );
  });

  it('same default content both screens: no width-hidden main content, card text at least 13px', () => {
    expect(src.match(/hidden lg:flex/g)).toHaveLength(1);
    expect(src).not.toMatch(/hidden lg:(block|grid)/);
    expect(src).not.toContain('text-[11px]');
    expect(src).not.toContain('text-[10px]');
    expect(src).not.toContain('text-xs leading-relaxed');
  });

  it('guide matches the redesigned homepage', () => {
    expect(guideSrc).toContain('live Load Profit Calculator');
    expect(guideSrc).toContain('needs no account');
    expect(guideSrc).toContain('the full Find Work conversation lives on that page, not on the homepage');
    expect(guideSrc).toContain('Nothing on the homepage sits behind a Show tap');
    expect(guideSrc).not.toContain('sample numbers and seat buttons');
  });
});
