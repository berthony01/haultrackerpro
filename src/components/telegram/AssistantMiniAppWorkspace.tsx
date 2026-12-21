import { Button } from '@/components/ui/button';
import { useActingContext } from '@/hooks/useActingContext';
import { useLoads } from '@/hooks/useLoads';
import { useExpenses } from '@/hooks/useExpenses';
import { assistantMiniAppScopes } from '@/lib/assistantPermissions';
import { MiniAppNotice } from './MiniAppNotice';
import { FeedbackButton } from '@/components/FeedbackButton';

/**
 * Fix Batch 4: assistant Mini App view, granted scopes only.
 * No default access: a driver must have approved this assistant, and
 * each section renders only when that driver granted the scope.
 * Read-only here: no dispatch confirm, no group bind, no pay edit.
 * Pay-affecting changes stay on the web behind driver approval.
 */
function GrantedRecords() {
  const acting = useActingContext();
  const perms = acting.permissions;
  const { canLoads, canExpenses } = assistantMiniAppScopes(perms);
  const loadsQuery = useLoads(undefined, undefined, { enabled: canLoads });
  // Ungranted scopes make no request at all.
  const expensesQuery = useExpenses(undefined, undefined, { enabled: canExpenses });
  const loads = canLoads ? (loadsQuery.loads ?? []).slice(0, 10) : [];
  const expenses = canExpenses ? (expensesQuery.expenses ?? []).slice(0, 10) : [];

  if (!canLoads && !canExpenses) {
    return (
      <MiniAppNotice title="No granted scope for Telegram">
        This driver has not granted load or expense viewing. Nothing is shown by default.
        Ask the driver to review your permissions on the website.
      </MiniAppNotice>
    );
  }
  return (
    <div className="space-y-4" data-testid="assistant-mini-app-records">
      {canLoads && (
        <section aria-label="Granted loads" className="space-y-2">
          <h2 className="text-base font-bold">Loads (view only)</h2>
          {loadsQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading loads…</p>
          ) : loads.length === 0 ? (
            <p className="text-sm text-muted-foreground">No loads recorded yet for this driver.</p>
          ) : (
            loads.map((load) => (
              <article key={load.id} className="rounded-xl border border-border/60 p-3">
                <p className="text-sm font-bold">{load.pickup_location} to {load.dropoff_location}</p>
                <p className="text-sm text-muted-foreground">
                  {load.load_date} · {String(load.status).replace('_', ' ')}
                </p>
              </article>
            ))
          )}
        </section>
      )}
      {canExpenses && (
        <section aria-label="Granted expenses" className="space-y-2">
          <h2 className="text-base font-bold">Expenses (view only)</h2>
          {expensesQuery.isLoading ? (
            <p className="text-sm text-muted-foreground">Loading expenses…</p>
          ) : expenses.length === 0 ? (
            <p className="text-sm text-muted-foreground">No expenses recorded yet for this driver.</p>
          ) : (
            expenses.map((expense) => (
              <article key={expense.id} className="rounded-xl border border-border/60 p-3">
                <p className="text-sm font-bold capitalize">{expense.category}</p>
                <p className="text-sm text-muted-foreground">{expense.expense_date}</p>
              </article>
            ))
          )}
        </section>
      )}
      <p className="text-xs text-muted-foreground">
        View only in Telegram. Dispatching, group binding, and pay changes are not available
        here; pay changes always wait for the driver to approve on the website.
      </p>
    </div>
  );
}

export function AssistantMiniAppWorkspace() {
  const acting = useActingContext();
  if (acting.isLoadingManagedDrivers) return <MiniAppNotice title="Loading your assistant access…" />;
  const managedDrivers = acting.managedDrivers ?? [];
  if (managedDrivers.length === 0) {
    return (
      <MiniAppNotice title="No driver has approved you yet">
        Assistant access starts only when a driver invites and approves you. There is no
        default access to any driver records.
      </MiniAppNotice>
    );
  }
  return (
    <section className="min-w-0 space-y-4" aria-label="Assistant workspace" data-testid="assistant-mini-app">
      <div>
        <h1 className="text-2xl font-bold">Assistant</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Only drivers who approved you, only the scopes they granted. Revoke is instant
          from the driver side.
        </p>
        <div className="mt-3"><FeedbackButton source={{ role: 'assistant', channel: 'telegram' }} /></div>
      </div>
      <div className="grid gap-2">
        {managedDrivers.map((driver) => {
          const active = acting.actingDriver?.driver_user_id === driver.driver_user_id;
          return (
            <Button
              key={driver.delegate_id}
              variant={active ? 'default' : 'outline'}
              className="min-h-11 h-auto whitespace-normal justify-start"
              aria-pressed={active}
              onClick={() => acting.beginActingAs(driver.driver_user_id)}
            >
              {driver.driver_name || 'Approved driver'}
              {active ? ' (viewing)' : ''}
            </Button>
          );
        })}
      </div>
      {acting.isActingAsAssistant ? (
        <>
          <GrantedRecords key={acting.actingDriver?.driver_user_id} />
          <Button variant="outline" className="min-h-11" onClick={acting.exitActingAs}>
            Stop viewing this driver
          </Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Pick a driver to see what they granted you.</p>
      )}
    </section>
  );
}
