import { describe, expect, it, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { assistantMiniAppScopes, PERMISSION_DEFAULTS } from '@/lib/assistantPermissions';
import { estimateFinancialScenario } from '@/lib/financialEstimates';
import { DispatchOpsPanel } from '@/components/telegram/DispatchOpsPanel';
import { LoadProfitCalculatorCard } from '@/components/calculators/SharedCalculators';
import { ApplicantStatusHistory } from '@/components/opportunities/ApplicantStatusHistory';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');
const migration = read('supabase/migrations/20261218120000_fix_batch5_audit_loop.sql');

const h = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/hooks/useDispatchWorkspace', () => ({
  dispatchRpc: (...args: unknown[]) => h.rpc(...args),
  useDispatchWorkspace: () => ({}),
}));
vi.mock('@/integrations/supabase/client', () => ({
  supabase: { rpc: (...args: unknown[]) => h.rpc(...args) },
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Fix Batch 5 audit loop', () => {
  it('Audit2: agency work queue before header, lifecycle, tabs; one primary', () => {
    const src = read('src/pages/AgencyDashboard.tsx');
    expect(src.indexOf('<WorkQueueSection')).toBeLessThan(src.indexOf('<Tabs value={safeActive}'));
    expect(src.indexOf('<Tabs value={safeActive}')).toBeLessThan(src.indexOf('<AgencyLifecycleNote />', src.indexOf('<Tabs')));
    expect(src).not.toContain("{ value: 'work', label: 'Work queue'");
    expect(src).toContain('What work needs doing today?');
    const queue = read('src/components/agency/WorkQueueSection.tsx');
    expect(queue).toContain('agency-work-queue-first');
    expect(queue).toContain('New task');
  });

  it('Audit2: admin health content before mobile nav and picker', () => {
    const shell = read('src/components/admin/AdminShell.tsx');
    expect(shell.indexOf('{children}')).toBeLessThan(shell.indexOf('admin-mobile-nav-bottom'));
    expect(shell).toContain('sticky bottom-0');
    const overview = read('src/components/admin/AdminOverviewPremium.tsx');
    expect(overview).toContain('admin-attention-queue');
    expect(overview.indexOf('admin-attention-queue')).toBeLessThan(overview.indexOf('Users & Subscriptions'));
  });

  it('Audit2: sm button 44, admin sizes, date inputs 44', () => {
    expect(read('src/components/ui/button.tsx')).toContain('sm: "min-h-11');
    const admin = read('src/pages/Admin.tsx');
    expect(admin).not.toContain('className="h-7');
    expect(admin).not.toContain('className="w-[150px]"');
    expect(admin).toContain('max-w-[150px] min-h-11');
    const dash = read('src/components/DashboardView.tsx');
    expect(dash).not.toContain('className="h-9 text-xs flex-1');
    expect(dash).toContain('min-h-11 text-xs flex-1');
  });

  it('Audit2: recruiter primary follows the job, Back and How demoted', () => {
    const page = read('src/components/opportunities/recruiter/RecruiterAccessPage.tsx');
    expect(page).toContain('snapshot.newReq > 0 ? (');
    expect(page).toContain('recruiter-primary-action');
    // Back/How render after the pipeline section, not in a top bar.
    expect(page.indexOf('Back to Driver Dashboard')).toBeGreaterThan(page.indexOf('recruiter-pipeline-first'));
    expect(page.indexOf('How It Works')).toBeGreaterThan(page.indexOf('recruiter-pipeline-first'));
  });

  it('Audit2: assistant invites first, empty primary is not the upsell', () => {
    const src = read('src/pages/AssistantDashboard.tsx');
    expect(src.indexOf('Pending invitations')).toBeLessThan(src.indexOf('assistant-switch-workspace'));
    expect(src).toContain('assistant-empty-primary');
    expect(src).toContain('Check for invitations');
    const empty = src.slice(src.indexOf('No approved drivers yet'), src.indexOf('Managed drivers') + 2000);
    expect(empty).not.toContain('Create Agency Workspace');
  });

  it('Audit2: safety primary is a real queue or honest empty, summaries collapse', () => {
    const safety = read('src/pages/SafetyDashboard.tsx');
    expect(safety).toContain('Check for loads');
    expect(safety).not.toContain('Review active loads');
    const dispatch = read('src/components/telegram/DispatchWorkspace.tsx');
    expect(dispatch).toContain('dispatcher-summaries-collapsed');
    expect(dispatch).toContain('Driver delivery summaries');
  });

  it('Audit2 premium: plain headings and premium cards on role homes', () => {
    for (const [file, heading] of [
      ['src/pages/AgencyDashboard.tsx', 'What work needs doing today?'],
      ['src/pages/AssistantDashboard.tsx', 'Who needs your help today?'],
      ['src/pages/SafetyDashboard.tsx', 'Which loads need follow-up?'],
      ['src/components/telegram/DispatchWorkspace.tsx', 'What loads need moving today?'],
      ['src/components/admin/AdminShell.tsx', 'What needs attention?'],
    ] as const) {
      expect(read(file)).toContain(heading);
    }
    expect(read('src/index.css')).toContain('details > summary::after');
  });

  it('Audit3: applicant history UI caller mounted in recruiter pipeline', () => {
    const dash = read('src/components/opportunities/RecruiterApplicationsDashboard.tsx');
    expect(dash).toContain('<ApplicantStatusHistory applicationId={a.id} />');
    expect(dash).toContain('canUseApplicantStatusHistory');
    expect(read('src/hooks/opportunities/useRecruiterBilling.ts')).toContain(
      'canUseApplicantStatusHistory: capabilities.canUseApplicantStatusHistory',
    );
  });

  it('Audit3: admin masking, billing IDs, search oracle, anon grants', () => {
    const api = read('supabase/functions/admin-api/index.ts');
    expect(api).toContain('adminScope === "super" ? r.email : maskEmail');
    expect(api).toContain('stripe_ids_masked: true');
    expect(api).toContain('adminScope === "super" && p._email_full');
    expect(api).toContain('p.email_masked.toLowerCase().includes(needle)');
    expect(migration).toContain('REVOKE ALL ON TABLE public.admin_scopes FROM PUBLIC, anon, authenticated');
    expect(migration).toContain('REVOKE ALL ON TABLE public.admin_pii_reveals FROM PUBLIC, anon, authenticated');
    expect(migration).toContain('REVOKE ALL ON TABLE public.admin_users FROM PUBLIC, anon');
    // Authorization before tier in the history RPC.
    const rpc = migration.slice(migration.indexOf('c_applicant_status_history'));
    expect(rpc.indexOf('not authorized for this workspace')).toBeLessThan(
      rpc.indexOf('included with paid recruiter plans'),
    );
  });

  it('Audit4: safety pay server strip and dispatch gates in migration', () => {
    expect(migration).toContain("'pending_accessorials', CASE WHEN public.locked_batch_b1_can_dispatch");
    expect(migration).toContain("'ratecons', CASE WHEN public.locked_batch_b1_can_dispatch");
    expect(migration).toContain("'handoffs', CASE WHEN public.locked_batch_b1_can_dispatch");
    expect(migration).toContain("_kind = 'pay_mismatch' AND NOT public.locked_batch_b1_can_dispatch");
    expect(migration).toContain('CREATE OR REPLACE FUNCTION public.dispatch_mini_read');
    expect(migration).toContain(
      'CASE WHEN public.locked_batch_b1_can_dispatch(_recruiter_id) THEN l.estimated_pay ELSE NULL END',
    );
    const handoffFn = migration.slice(
      migration.indexOf('CREATE OR REPLACE FUNCTION public.dispatch_add_handoff'),
      migration.indexOf('CREATE OR REPLACE FUNCTION public.dispatch_mini_read'),
    );
    expect(handoffFn).toContain('locked_batch_b1_can_dispatch(_recruiter_id)');
    expect(handoffFn).not.toContain('locked_batch_b1_can_view_dispatch(_recruiter_id)\n     OR length');
  });

  it('Audit4 render: safety ops panel shows no accessorial amount or handoff', async () => {
    h.rpc.mockResolvedValue({
      data: {
        board: [],
        exceptions: [
          { load_id: 'l1', load_reference: 'REF1', display_name: 'Driver', kind: 'late', label: 'Past scheduled delivery' },
        ],
        pending_accessorials: [
          { id: 'a1', load_id: 'l1', kind: 'detention', minutes: 90, amount: 125.5, note: 'secret note' },
        ],
        ratecons: [{ extracted: { pay: 3200 } }],
        handoffs: [{ id: 'h1', note: 'pay him 3200', open_items: null, created_at: new Date().toISOString() }],
      },
      error: null,
    });
    render(
      <DispatchOpsPanel recruiterId="r1" drivers={[]} loads={[]} canDispatch={false} onChanged={() => {}} />,
    );
    await waitFor(() => expect(screen.getByText(/Past scheduled delivery/)).toBeInTheDocument());
    expect(screen.queryByText(/125\.50/)).not.toBeInTheDocument();
    expect(screen.queryByText(/secret note/)).not.toBeInTheDocument();
    expect(screen.queryByText(/pay him 3200/)).not.toBeInTheDocument();
    expect(screen.queryByTestId('ops-collapsed-handoff')).not.toBeInTheDocument();
    expect(screen.queryByText(/pay mismatch/i)).not.toBeInTheDocument();
  });

  it('Audit4: assistant scope matrix matches RLS, default grant opens loads', () => {
    expect(assistantMiniAppScopes(PERMISSION_DEFAULTS)).toEqual({ canLoads: true, canExpenses: false });
    expect(assistantMiniAppScopes({ view_dashboard: true })).toEqual({ canLoads: true, canExpenses: false });
    expect(assistantMiniAppScopes({ view_reports: true })).toEqual({ canLoads: true, canExpenses: false });
    expect(assistantMiniAppScopes({ export_reports: true })).toEqual({ canLoads: true, canExpenses: false });
    expect(assistantMiniAppScopes({ manage_expenses: true })).toEqual({ canLoads: false, canExpenses: true });
    expect(assistantMiniAppScopes({})).toEqual({ canLoads: false, canExpenses: false });
    const ws = read('src/components/telegram/AssistantMiniAppWorkspace.tsx');
    expect(ws).toContain('useExpenses(undefined, undefined, { enabled: canExpenses })');
    expect(ws).not.toContain('driver.driver_email');
    expect(ws).toContain('acting.managedDrivers ?? []');
  });

  it('Audit4: notification categories decoupled from the bell master', () => {
    const panel = read('src/components/notifications/NotificationPreferencesPanel.tsx');
    expect(panel).not.toContain('disabled={!p.in_app_enabled}');
    expect(panel).toContain('also stops private Telegram conversation alerts');
    expect(panel).toContain('also stops private Telegram load alerts');
  });

  it('Audit5: calculator deadhead math, toggle, example, honest copy', () => {
    const result = estimateFinancialScenario({
      miles: 1200,
      deadheadMiles: 150,
      revenue: { kind: 'gross', grossPay: 3200 },
      nonFuelCostPerMile: 1.5,
      fuel: { kind: 'total', totalCost: 400 },
      otherExpenses: 100,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.estimate.totalExpenses).toBe(2525);
      expect(result.estimate.operatingProfit).toBe(675);
      expect(result.estimate.operatingProfitPerMile).toBe(0.5);
      expect(result.estimate.ratePerMile).toBeCloseTo(2.6667, 4);
    }
    const page = read('src/pages/TruckingLoadProfitCalculator.tsx');
    expect(page).toContain('150 deadhead miles');
    expect(page).toContain('$2,525');
    expect(page).toContain('$675');
    expect(page).not.toContain('automatically tracks');
    expect(read('src/components/calculators/SharedCalculators.tsx')).toContain('allowVariantToggle = true');
    const llms = read('public/llms.txt');
    expect(llms).not.toContain('verified trucking recruiters');
    expect(llms).not.toContain('get verified and post');
    expect(llms).toContain('Verified Recruiter badge is a separate optional review');
  });

  it('Audit5 render: calculator toggle switches pay entry and deadhead lowers profit', async () => {
    render(
      <MemoryRouter>
        <LoadProfitCalculatorCard variant="gross" source="test" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name: 'Total load pay' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rate per mile' }));
    expect(screen.getByText('Rate Per Mile ($)')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Total load pay' }));
    const inputs = screen.getAllByRole('spinbutton');
    // pay, loaded miles, nonfuel cpm, fuel, other, deadhead
    fireEvent.change(inputs[0], { target: { value: '3200' } });
    fireEvent.change(inputs[1], { target: { value: '1200' } });
    fireEvent.change(inputs[2], { target: { value: '1.50' } });
    fireEvent.change(inputs[3], { target: { value: '400' } });
    fireEvent.change(inputs[4], { target: { value: '100' } });
    fireEvent.change(inputs[5], { target: { value: '150' } });
    fireEvent.click(screen.getByRole('button', { name: /Calculate profit/ }));
    await waitFor(() => expect(screen.getByText('$675.00')).toBeInTheDocument());
    expect(screen.getByText('$2.37')).toBeInTheDocument();
  });

  it('Audit3 render: applicant history calls the RPC and renders rows', async () => {
    h.rpc.mockResolvedValue({
      data: [
        { status: 'new', changed_at: '2026-12-18T10:00:00Z' },
        { status: 'interviewing', changed_at: '2026-12-18T12:00:00Z' },
      ],
      error: null,
    });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <ApplicantStatusHistory applicationId="app-1" />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText('Interviewing')).toBeInTheDocument());
    expect(h.rpc).toHaveBeenCalledWith('c_applicant_status_history', { _application_id: 'app-1' });
    expect(screen.getByText('New')).toBeInTheDocument();
  });

  it('Edge functions carry the batch5 version header for redeploy proof', () => {
    // telegram-poll moved to the re-audit header Dec 18; the other two
    // still carry their last redeploy proof header.
    expect(read('supabase/functions/telegram-poll/index.ts')).toContain('reaudit-residuals-2026-12-18');
    for (const fn of ['admin-api', 'assistant-chat']) {
      expect(read(`supabase/functions/${fn}/index.ts`)).toContain('final-audit-2026-12-18');
    }
  });
});
