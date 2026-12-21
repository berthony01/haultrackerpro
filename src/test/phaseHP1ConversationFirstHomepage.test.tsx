import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'fs';
import { join } from 'path';
import Landing from '@/pages/Landing';
import { HOME_CONVERSATION_NEXT_PATH } from '@/components/home/HomeConversationHero';

vi.mock('@/components/SEOHead', () => ({ default: () => null }));

const navigateSpy = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return { ...actual, useNavigate: () => navigateSpy };
});

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const HERO_SRC = read('src/components/home/HomeConversationHero.tsx');
const FLOW_SRC = read('src/components/home/HomeConversationFlow.tsx');
const INTAKE_SRC = read('src/lib/home/conversationIntake.ts');
const LANDING_SRC = read('src/pages/Landing.tsx');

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

// Company redesign Dec 21, 2026 (Bert, audited plan): the full Find Work
// chapter was removed from the frontpage. The guided conversation lives
// on the Find Work page; the frontpage keeps the Find Work button and
// route. The conversation component contracts below now assert its
// absence from the homepage instead of its presence.
describe('Homepage — audience-first front door, Find Work chapter removed Dec 21 2026', () => {
  it('does not render the driver conversation chapter on the homepage', () => {
    renderLanding();
    expect(screen.queryByTestId('home-conversation-surface')).toBeNull();
    expect(screen.queryByTestId('how-it-works-section')).toBeNull();
    expect(LANDING_SRC).not.toContain('HomeConversationHero');
    // Hero carries the live calculator instead; money doors follow.
    const hero = screen.getByTestId('landing-hero');
    expect(within(hero).getByTestId('hero-load-calculator')).toBeInTheDocument();
    expect(
      hero.compareDocumentPosition(screen.getByTestId('money-doors')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('hero opens with the money headline and calculator, not a signup wall', () => {
    renderLanding();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Gross pay is not profit');
    expect(screen.getByTestId('hero-load-calculator')).toHaveTextContent('No account needed');
    expect(screen.queryByRole('button', { name: /Start Free as a Driver/i })).not.toBeInTheDocument();
  });

  it('calculator answers in place rather than navigating away', () => {
    renderLanding();
    fireEvent.change(screen.getByTestId('hero-calc-gross'), { target: { value: '3000' } });
    expect(screen.getByTestId('hero-calc-net')).toHaveTextContent('$2,388.00');
    expect(navigateSpy).not.toHaveBeenCalled();
  });

  it('calculator guards invalid input instead of showing a wrong result', () => {
    renderLanding();
    fireEvent.change(screen.getByTestId('hero-calc-loaded'), { target: { value: '-1' } });
    expect(screen.getByTestId('hero-load-calculator')).toHaveTextContent('Enter numbers of 0 or more');
    expect(screen.queryByTestId('hero-calc-net')).toBeNull();
  });

  it('seat doors carry the folded audience actions, five doors in order (Option B)', () => {
    renderLanding();
    const paths = screen.getByTestId('role-doors');
    const ids = Array.from(paths.querySelectorAll('[data-testid^="hero-path-"]')).map((el) =>
      el.getAttribute('data-testid'),
    );
    // Dec 21, 2026 (Bert, later same day): Dispatch and Safety seat cards
    // gained How Dispatch works / How Safety works guide buttons, so every
    // seat now carries a secondary action in seat order.
    expect(ids).toEqual([
      'hero-path-find-work',
      'hero-path-hire-drivers',
      'hero-path-dispatch-guide',
      'hero-path-safety-guide',
      'hero-path-agency-pricing',
    ]);
    const articles = within(paths).getAllByRole('article');
    expect(articles).toHaveLength(5);
    const seatTitles = [
      'Drivers & Owner-Operators',
      'Recruiters & Carriers',
      'Dispatchers',
      'Safety Teams',
      'Assistants & Agencies',
    ];
    articles.forEach((article, index) => {
      expect(within(article).getAllByRole('heading')).toHaveLength(1);
      expect(article).toHaveTextContent(seatTitles[index]);
    });
    expect(screen.queryByTestId('hero-audience-paths')).toBeNull();
  });

  it('Find Work opens the Find Work page instead of a homepage chapter', () => {
    renderLanding();
    fireEvent.click(screen.getByTestId('hero-path-find-work'));
    expect(navigateSpy).toHaveBeenLastCalledWith('/find-work');
    fireEvent.click(screen.getByTestId('hero-find-work'));
    expect(navigateSpy).toHaveBeenLastCalledWith('/find-work');
  });

  it('header primary action is Start Free into signup, matching marketing pages', () => {
    renderLanding();
    fireEvent.click(screen.getByTestId('landing-header-start-free'));
    expect(navigateSpy).toHaveBeenLastCalledWith('/auth?mode=signup');
  });

  it('keeps supporting tools secondary and linked to existing routes', () => {
    renderLanding();
    const section = screen.getByTestId('secondary-tools-section');
    for (const [key, href] of [
      ['calculators', '/trucking-load-profit-calculator'],
      ['reports', '/features#reports-exports'],
      ['resources', '/resources'],
      ['telegram', '/telegram'],
    ] as const) {
      fireEvent.click(within(section).getByTestId(`secondary-tool-cta-${key}`));
      expect(navigateSpy).toHaveBeenLastCalledWith(href);
    }
  });

  it('does not publish unsupported social-proof metrics or verified-driver claims', () => {
    const { container } = renderLanding();
    const text = container.textContent ?? '';
    expect(/\d[\d,]*\+?\s*(drivers|recruiters|carriers|loads)\s*(joined|hired|matched)/i.test(text))
      .toBe(false);
    expect(/testimonial|success stories|\d\.\d\s*\/\s*5|star rating/i.test(text)).toBe(false);
    expect(/verified drivers/i.test(text)).toBe(false);
  });

  it('scope guard — the conversation surface owns no chat backend, auth system, billing, or Telegram code', () => {
    for (const src of [HERO_SRC, FLOW_SRC, INTAKE_SRC]) {
      for (const pattern of [
        /from '@\/integrations\/supabase/,
        /\.rpc\(/,
        /conversation_threads/,
        /signIn|signUp/,
        /stripe/i,
        /telegram/i,
        /fetch\(/,
      ]) {
        expect(pattern.test(src)).toBe(false);
      }
    }
    // The homepage reuses the existing auth route; it never invents a second identity system.
    expect(LANDING_SRC).toContain('/auth?mode=signup&intent=driver');
    expect(HOME_CONVERSATION_NEXT_PATH).toBe('/dashboard?page=opportunities&view=driver-profile');
  });

  it('the dead one-shot draft capture is gone', () => {
    expect(HERO_SRC).not.toMatch(/htp_home_conversation_draft|HOME_CONVERSATION_DRAFT_KEY/);
    expect(LANDING_SRC).not.toMatch(/htp_home_conversation_draft|HOME_CONVERSATION_DRAFT_KEY/);
  });
});

describe('public Find Work guide labeling', () => {
  it('no embedded conversation or second assistant on the homepage', () => {
    renderLanding();
    expect(screen.queryByTestId('free-find-work-guide-label')).toBeNull();
    expect(screen.queryByText(/Talk to HaulTracker/)).toBeNull();
    expect(screen.queryByTestId('assistant-launcher')).toBeNull();
  });
});
