import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { PageNav } from '@/components/layout/PageNav';

const read = (p: string) => readFileSync(p, 'utf8');

/**
 * Queue item 11 (Dec 19 2026): Agency Packages easy-understand.
 * Bert defects: "Back to agency" did nothing on /agency itself, and Agency
 * Guided Help opened the Optional AI page instead of free built-in help.
 * Clarity lock: "Share with drivers who may hire you" with TikTok / Facebook /
 * WhatsApp / QR examples and detailed package/access steps.
 */
describe('Agency Packages easy-understand (item 11)', () => {
  it('Back on the agency root goes to Workspaces, never a same-page no-op', () => {
    render(
      <MemoryRouter initialEntries={['/agency']}>
        <Routes>
          <Route path="/agency" element={<PageNav home={{ label: 'Agency', to: '/agency' }} trail={[{ label: 'Agency Console' }]} />} />
          <Route path="/start" element={<div>WORKSPACE PICKER</div>} />
        </Routes>
      </MemoryRouter>,
    );
    const back = screen.getByTestId('pagenav-back');
    expect(back).toHaveTextContent('Back to Workspaces');
    expect(screen.queryByText('Back to Agency')).toBeNull();
    // Duplicate same-page home button is gone; breadcrumb shows location.
    expect(screen.queryByRole('link', { name: /go to agency/i })).toBeNull();
    expect(screen.getByText('Agency Console')).toBeInTheDocument();
    fireEvent.click(back);
    expect(screen.getByText('WORKSPACE PICKER')).toBeInTheDocument();
  });

  it('Back off the root still returns to the workspace home', () => {
    render(
      <MemoryRouter initialEntries={['/agency/deeper']}>
        <Routes>
          <Route path="*" element={<PageNav home={{ label: 'Agency', to: '/agency' }} trail={[{ label: 'Deeper' }]} />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('pagenav-back')).toHaveTextContent('Back to Agency');
    expect(screen.getByRole('link', { name: /go to agency/i })).toHaveAttribute('href', '/agency');
  });

  it('Agency Guided Help opens free built-in help, never the Optional AI page', () => {
    const dash = read('src/pages/AgencyDashboard.tsx');
    expect(dash).toContain('Guided Help (free)');
    expect(dash).toContain('openHaulTrackerAssistant()');
    expect(dash).toContain("navigate('/how-to-use-haultrackerpro#agency-packages')");
    expect(dash).toContain('Read the agency guide');
    expect(dash).not.toContain("navigate('/ai-assistant')");
    expect(dash).not.toContain('agency-ai-assistant-link');
  });

  it('share label and examples are plain everywhere drivers are hired', () => {
    for (const f of [
      'src/pages/AgencyDashboard.tsx',
      'src/components/agency/AgencySlugCard.tsx',
      'src/pages/HowToUseHaulTrackerPro.tsx',
      'src/pages/FAQ.tsx',
      'src/components/assistant/guidedTopics.ts',
    ]) {
      const src = read(f);
      expect(src, f).toContain('Share with drivers who may hire you');
      for (const ex of ['TikTok', 'Facebook', 'WhatsApp', 'QR']) expect(src, f).toContain(ex);
    }
    const slug = read('src/components/agency/AgencySlugCard.tsx');
    expect(slug).toContain('Copy link');
    expect(slug).toContain('aria-label="Copy share link"');
    expect(slug).toContain('A request alone gives you no access');
  });

  it('package and access steps state price truth and driver approval', () => {
    const pkgs = read('src/components/agency/ServicePackagesSection.tsx');
    for (const s of [
      'Service packages drivers can pick',
      'display text only',
      'does not charge the driver',
      'suggestion only',
      'Active: drivers can pick this',
      'Inactive: hidden from drivers',
      'Suggested access (driver approves the real access later)',
      'Billing, account deletion, and inviting other assistants',
    ]) expect(pkgs).toContain(s);
    const req = read('src/pages/AgencyRequestPublic.tsx');
    for (const s of [
      'How hiring this agency works',
      'Pick a package (optional)',
      'gives the agency no access to your account',
      'You approve the exact access',
      'revoke access anytime',
      'does not charge you for the package',
    ]) expect(req).toContain(s);
  });

  it('guide, FAQ, docs, and Guided Help match shipped labels and prices', () => {
    const howTo = read('src/pages/HowToUseHaulTrackerPro.tsx');
    expect(howTo).toContain('id="agency-packages"');
    expect(howTo).toContain('Agency packages, share link, and driver approval');
    expect(howTo).toContain('Starter 3 active packages, Team 25, Growth 100, Scale 250');
    expect(howTo).toContain('Back to Workspaces');
    const registry = read('src/lib/docs/docsRegistry.ts');
    expect(registry).toContain("id: 'agency-packages-share-link-guide'");
    expect(registry).toContain("route: '/how-to-use-haultrackerpro#agency-packages'");
    const topics = read('src/components/assistant/guidedTopics.ts');
    expect(topics).toContain('Packages, share link, and requests');
    expect(topics).toContain('Guided Help (free) on the Agency page is this built-in help, not Optional AI');
    // Pricing truth unchanged.
    const plans = read('src/lib/agencyPlans.ts');
    expect(plans).toContain('monthlyPrice: 29');
    expect(plans).toContain('monthlyPrice: 79');
    expect(plans).toContain('monthlyPrice: 149');
    expect(plans).toContain('monthlyPrice: 249');
  });
});
