import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MiniAppAuth } from '@/components/telegram/MiniAppAuth';

const h = vi.hoisted(() => ({
  invoke: vi.fn(),
  verifyOtp: vi.fn(),
  rpc: vi.fn(),
  openLink: vi.fn(),
  signIn: vi.fn(),
  signUp: vi.fn(),
}));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ signIn: h.signIn, signUp: h.signUp }) }));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: { invoke: (...args: unknown[]) => h.invoke(...args) },
    auth: { verifyOtp: (...args: unknown[]) => h.verifyOtp(...args) },
    rpc: (...args: unknown[]) => h.rpc(...args),
  },
}));

const code = 'c'.repeat(64);

beforeEach(() => {
  vi.clearAllMocks();
  h.signIn.mockResolvedValue({ error: null });
  h.signUp.mockResolvedValue({ error: null });
  h.verifyOtp.mockResolvedValue({ error: null });
  h.rpc.mockResolvedValue({ data: null, error: null });
  window.Telegram = {
    WebApp: {
      initData: 'synthetic-launch-data',
      ready: vi.fn(), expand: vi.fn(), close: vi.fn(),
      openLink: h.openLink, openTelegramLink: vi.fn(),
      onEvent: vi.fn(), offEvent: vi.fn(),
      BackButton: { show: vi.fn(), hide: vi.fn(), onClick: vi.fn(), offClick: vi.fn() },
    },
  } as never;
});
afterEach(() => { delete (window as { Telegram?: unknown }).Telegram; });

const tree = () => (
  <MemoryRouter initialEntries={['/telegram?view=home']}>
    <MiniAppAuth view="home" />
  </MemoryRouter>
);

describe('Mini App Google sign-in UI', () => {
  it('keeps create, existing-account, and invite doors, with Google plus email in sign-in', async () => {
    render(tree());
    expect(screen.getByRole('button', { name: 'Create account' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I have an invite' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'I already have an account' }));
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    expect(screen.getByText(/Google blocks sign-in inside Telegram/)).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('starts the handoff, opens the real browser, confirms the email, and redeems once', async () => {
    h.invoke
      .mockResolvedValueOnce({ data: { status: 'pending', code }, error: null })
      .mockResolvedValueOnce({ data: { status: 'approved', email: 'owner@example.com', view: 'home', purpose: 'sign-in', intent: 'driver' }, error: null })
      .mockResolvedValueOnce({ data: { status: 'redeemed', tokenHash: 'hashed-token', email: 'owner@example.com', view: 'home', purpose: 'sign-in', intent: 'driver' }, error: null });
    render(tree());
    fireEvent.click(screen.getByRole('button', { name: 'I already have an account' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));

    expect(await screen.findByText(/Finish Google sign-in in your phone browser/)).toBeInTheDocument();
    expect(h.invoke.mock.calls[0][1].body).toEqual({
      action: 'google_start', initData: 'synthetic-launch-data', view: 'home', purpose: 'sign-in', intent: 'driver',
    });
    expect(h.openLink).toHaveBeenCalledWith(`https://haultrackerpro.com/telegram-google?handoff=${code}`);

    fireEvent.click(screen.getByRole('button', { name: 'I finished in the browser' }));
    expect(await screen.findByText(/Google sign-in is ready for/)).toBeInTheDocument();
    expect(screen.getByText('owner@example.com')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and sign in' }));
    await waitFor(() => expect(h.verifyOtp).toHaveBeenCalledWith({ token_hash: 'hashed-token', type: 'magiclink' }));
    expect(h.invoke.mock.calls[2][1].body).toEqual({ action: 'google_redeem', initData: 'synthetic-launch-data', code });
  });

  it('shows a plain error and keeps email sign-in when the handoff cannot start', async () => {
    h.invoke.mockResolvedValueOnce({
      data: null,
      error: { context: new Response(JSON.stringify({ code: 'handoff_rate_limited' }), { status: 429 }) },
    });
    render(tree());
    fireEvent.click(screen.getByRole('button', { name: 'I already have an account' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByText(/Too many Google sign-in attempts/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(h.openLink).not.toHaveBeenCalled();
  });

  it('offers Google in create mode with the chosen account type kept', async () => {
    h.invoke.mockResolvedValueOnce({ data: { status: 'pending', code }, error: null });
    render(tree());
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));
    fireEvent.click(screen.getByRole('button', { name: 'I recruit / hire' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByText(/Finish Google sign-in in your phone browser/)).toBeInTheDocument();
    expect(h.invoke.mock.calls[0][1].body).toMatchObject({ action: 'google_start', purpose: 'sign-up', intent: 'recruiter' });
  });
});
