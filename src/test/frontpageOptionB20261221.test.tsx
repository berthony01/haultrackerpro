import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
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
const footerSrc = readFileSync(`${process.cwd()}/src/components/marketing/MarketingFooter.tsx`, 'utf8');
const guideSrc = readFileSync(`${process.cwd()}/src/pages/HowToUseHaulTrackerPro.tsx`, 'utf8');

// Bert, Dec 21 2026, frontpage Option B + mobile layout fix: same default
// setup phone and desktop, shorter everywhere. Repeated chapters cut on
// both screens, what remains shows in full by default on both, phone card
// text at least 13px, no phone-only Show stubs.
describe('frontpage Option B same default setup (Dec 21, 2026)', () => {
  it('section order is the shortened story, audience chapter gone', () => {
    renderLanding();
    const order = [
      // Company redesign Dec 21, 2026: lower calculator chapter and full
      // Find Work chapter removed; calculator now lives in the hero.
      'landing-hero', 'money-doors', 'role-doors',
      'role-overview-section', 'trust-section', 'home-starter-kit-section',
      'secondary-tools-section', 'home-blunt-door', 'closing-cta',
    ].map((id) => screen.getByTestId(id));
    for (let i = 1; i < order.length; i += 1) {
      expect(order[i - 1].compareDocumentPosition(order[i]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    expect(screen.queryByTestId('hero-audience-paths')).toBeNull();
    expect(src).not.toContain('Built around the work you do');
  });

  it('no phone-only hidden chapters and no Show toggles anywhere', () => {
    renderLanding();
    for (const id of ['sample-toggle', 'trust-toggle', 'find-work-toggle', 'audience-toggle', 'tools-toggle', 'blunt-toggle']) {
      expect(screen.queryByTestId(id), id).toBeNull();
    }
    expect(src).not.toContain('CollapseToggle');
    // Only the header nav may differ by width (desktop links vs phone menu).
    expect(src.match(/hidden lg:flex/g)).toHaveLength(1);
    expect(src.match(/lg:hidden/g)).toHaveLength(2);
    expect(src).not.toMatch(/hidden lg:(block|grid)/);
    // Trust and Blunt detail present by default. Find Work chapter was
    // removed Dec 21, 2026 (company redesign); its button stays.
    expect(screen.getByTestId('trust-section')).toHaveTextContent('Driver approval first');
    expect(screen.getByTestId('trust-section')).toHaveTextContent('does not process service payments');
    expect(screen.queryByTestId('how-it-works-section')).toBeNull();
    expect(screen.getByTestId('hero-find-work')).toHaveTextContent('Find Work');
    const blunt = screen.getByTestId('home-blunt-link');
    expect(blunt).toHaveTextContent('Visit Blunt N Uncut');
    expect(blunt.className).toContain('inline-flex');
    expect(blunt.className).not.toContain('hidden');
  });

  it('audience value folded into seat doors: benefit, price, second action', () => {
    renderLanding();
    expect(screen.getByTestId('role-door-driver')).toHaveTextContent('weekly closeouts');
    expect(screen.getByTestId('role-door-driver')).toHaveTextContent('Pro $19.99/month optional');
    expect(screen.getByTestId('hero-path-find-work')).toHaveTextContent('Find Work');
    expect(screen.getByTestId('role-door-recruiter')).toHaveTextContent('in front of drivers');
    expect(screen.getByTestId('role-door-recruiter')).toHaveTextContent('Plans $19 to $149/month');
    expect(screen.getByTestId('hero-path-hire-drivers')).toHaveTextContent('Add Recruiter Workspace');
    expect(screen.getByTestId('role-door-support')).toHaveTextContent('kept clearly separated');
    expect(screen.getByTestId('role-door-support')).toHaveTextContent('Agency from $29/month');
    expect(screen.getByTestId('hero-path-agency-pricing')).toHaveTextContent('See Agency Plans');
  });

  it('more tools keeps only non-duplicative tools, shown in full', () => {
    renderLanding();
    const tools = screen.getByTestId('secondary-tools-section');
    for (const key of ['calculators', 'reports', 'resources', 'telegram']) {
      expect(within(tools).getByTestId(`secondary-tool-${key}`)).toBeInTheDocument();
    }
    expect(within(tools).queryByTestId('secondary-tool-assistants')).toBeNull();
    expect(within(tools).queryByTestId('secondary-tool-find-work')).toBeNull();
  });

  it('recruiting door carries the Independent Recruiter qualifier and limits', () => {
    renderLanding();
    const door = screen.getByTestId('money-door-recruiting');
    expect(door).toHaveTextContent('as an Independent Recruiter');
    expect(door).toHaveTextContent('No trucks or DOT/MC needed');
    expect(screen.getByTestId('money-doors')).toHaveTextContent('No income is guaranteed');
  });

  it('phone card text is at least 13px and grids do not balloon at 1024', () => {
    expect(src).not.toContain('text-[11px]');
    expect(src).not.toContain('text-[10px]');
    // Seat doors: 1 col phone, 2 col large phone, 3 col tablet/small laptop, 5 col xl.
    expect(src).toContain('grid-cols-1 min-[480px]:grid-cols-2');
    expect(src).toContain('md:grid-cols-3');
    expect(src).toContain('xl:grid-cols-5');
    // Connect steps stack on phone instead of crammed 2x2.
    expect(src).toContain('grid-cols-1 min-[560px]:grid-cols-2');
    // Consistent heading scale at tablet width.
    expect(src).not.toContain('text-xl lg:mt-2 lg:text-4xl');
    expect(src).toContain('sm:text-4xl');
  });

  it('footer shows every link by default on both screens, no column toggles', () => {
    const { container } = renderLanding();
    const footer = container.querySelector('footer');
    expect(footer).not.toBeNull();
    const links = footer!.querySelectorAll('a');
    // Brand + Start Free + Sign In + 25 column links + Terms + Privacy.
    expect(links.length).toBeGreaterThanOrEqual(30);
    expect(footer!.querySelectorAll('button').length).toBe(0);
    expect(footerSrc).not.toContain('openCols');
    expect(footerSrc).not.toContain('aria-expanded');
    expect(footerSrc).toContain('grid-cols-2');
    // Premium footer polish Dec 21, 2026: 5 columns from lg, same links.
    expect(footerSrc).toContain('lg:grid-cols-5');
  });

  it('guide describes the same-setup homepage with no Show taps', () => {
    expect(guideSrc).toContain('Homepage: same setup on phone and computer');
    expect(guideSrc).toContain('Nothing on the homepage sits behind a Show tap');
    expect(guideSrc).toContain('footer shows every link column');
  });
});
