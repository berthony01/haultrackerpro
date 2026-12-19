import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { dispatchPermissions, type DispatchPage, type DispatchPermissions } from '@/lib/dispatchWorkspace';
import { parseRecruiterStaffPermissions } from '@/lib/recruiterStaffPermissions';

export type DispatchRpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: unknown }>;
export const dispatchRpc = supabase.rpc.bind(supabase) as unknown as DispatchRpc;
const denied: DispatchPermissions = { view: false, create: false, status: false };
// Short-lived verified-page cache keyed by user + company + query. Revisiting
// Safety/Dispatch paints instantly, then a background refresh replaces it.
// Server denial clears the entry; keys never cross users or companies.
const pageCache = new Map<string, { at: number; permissions: DispatchPermissions; page: DispatchPage }>();
const PAGE_CACHE_TTL_MS = 30_000;
export interface DispatchQuery { relationship: string; bucket: 'active' | 'history'; status: string; offset: number; date: string; driverOffset: number }
interface DispatchState { scope: string; queryKey: string; permissions: DispatchPermissions; page: DispatchPage | null; error: string | null; loading: boolean; refreshing: boolean; verified: boolean }
interface InFlight { scope: string; queryKey: string; generation: number; promise: Promise<void> }

export function useDispatchWorkspace(recruiterId: string, query: DispatchQuery) {
  const { user } = useAuth();
  const scope = `${user?.id ?? ''}:${recruiterId}`;
  const latestScope = useRef(scope); latestScope.current = scope;
  const generation = useRef(0);
  const inFlight = useRef<InFlight | null>(null);
  const [state, setState] = useState<DispatchState | null>(() => {
    const hit = pageCache.get(`${scope}|${JSON.stringify(query)}`);
    return hit && Date.now() - hit.at < PAGE_CACHE_TTL_MS
      ? { scope, queryKey: JSON.stringify(query), permissions: hit.permissions, page: hit.page, error: null, loading: false, refreshing: true, verified: true }
      : null;
  });
  const queryKey = JSON.stringify(query);
  const invalidate = useCallback(() => { generation.current += 1; inFlight.current = null; }, []);

  // Focus, visibility and polling often arrive together in Telegram. Reuse a
  // matching read; a confirmed mutation explicitly forces a newer read instead.
  const refresh = useCallback((force = false): Promise<void> => {
    const running = inFlight.current;
    if (!force && running?.scope === scope && running.queryKey === queryKey && running.generation === generation.current) return running.promise;
    const seq = ++generation.current;
    const valid = () => seq === generation.current && latestScope.current === scope;
    if (!user?.id || !recruiterId) { setState(null); return Promise.resolve(); }
    // Background poll/focus refresh must not flicker the board: keep the
    // verified page and permissions on screen, only mark refreshing.
    // Full loading state is for first load / scope or query change only.
    setState(old => {
      const keep = old?.scope === scope && old.queryKey === queryKey && old.page;
      return { scope, queryKey, permissions: old?.scope === scope ? old.permissions : denied,
        page: keep ? old.page : null, error: null,
        loading: !keep, refreshing: !!keep, verified: keep ? old.verified : false };
    });
    const request = async () => {
      let accessDenied = false;
      const deniedByServer = (error: unknown) => !!error && typeof error === 'object' && ('code' in error && error.code === '42501' || 'message' in error && String(error.message).includes('dispatch_not_authorized'));
      try {
        const q = JSON.parse(queryKey) as DispatchQuery;
        // Parallel: both RPCs are server-authorized. Data is held until
        // permissions resolve so safety pay-stripping still applies before
        // anything reaches state. Saves one full round trip per load.
        const [resolved, result] = await Promise.all([
          dispatchRpc('get_my_recruiter_permissions', { _recruiter_id: recruiterId }),
          dispatchRpc('dispatch_mini_read', { _recruiter_id: recruiterId, _relationship_id: q.relationship || null, _bucket: q.bucket, _status: q.status || null, _offset: q.offset, _limit: 25, _as_of: q.date, _driver_offset: q.driverOffset }),
        ]);
        if (!valid()) return;
        if (resolved.error) { accessDenied = deniedByServer(resolved.error); throw new Error('Your dispatch permissions could not be verified.'); }
        const parsed = parseRecruiterStaffPermissions(resolved.data);
        if (!parsed) { accessDenied = true; throw new Error('Your dispatch permissions could not be verified.'); }
        const permissions = dispatchPermissions(parsed);
        if (!permissions.view) { pageCache.delete(`${scope}|${queryKey}`); setState({ scope, queryKey, permissions: denied, page: null, error: 'Dispatch access is not assigned in this workspace.', loading: false, refreshing: false, verified: true }); return; }
        if (!valid()) return;
        if (result.error) { accessDenied = deniedByServer(result.error); throw new Error('Dispatch loads could not be loaded. Retry or check workspace access.'); }
        const rawPage = result.data as DispatchPage | null;
        // Fix Batch 4 safety lock: view/status-only staff (safety preset)
        // never carry pay in client state. Dispatch permission keeps it.
        const page = rawPage && !permissions.create
          ? { ...rawPage, loads: rawPage.loads.map((l) => ({ ...l, estimated_pay: null })) }
          : rawPage;
        if (!page || !Array.isArray(page.loads) || !Array.isArray(page.drivers) || !Array.isArray(page.summaries) || !Number.isFinite(page.total)) throw new Error('The dispatch response could not be verified.');
        pageCache.set(`${scope}|${queryKey}`, { at: Date.now(), permissions, page });
        setState({ scope, queryKey, permissions, page, error: null, loading: false, refreshing: false, verified: true });
      } catch (error) {
        // Transient poll error keeps the last verified board visible;
        // only a server access denial clears it.
        if (valid()) setState(old => ({ scope, queryKey, permissions: !accessDenied && old?.scope === scope ? old.permissions : denied,
          page: !accessDenied && old?.scope === scope && old.queryKey === queryKey ? old.page : null,
          error: error instanceof Error ? error.message : 'Dispatch is unavailable.', loading: false, refreshing: false,
          verified: !accessDenied && old?.scope === scope ? old.verified : false }));
      }
    };
    const promise = request().finally(() => { if (inFlight.current?.generation === seq) inFlight.current = null; });
    inFlight.current = { scope, queryKey, generation: seq, promise };
    return promise;
  }, [scope, user?.id, recruiterId, queryKey]);

  useEffect(() => {
    void refresh();
    const recheck = () => { if (document.visibilityState === 'visible') void refresh(); };
    const timer = window.setInterval(recheck, 15000);
    window.addEventListener('focus', recheck); document.addEventListener('visibilitychange', recheck);
    return () => { invalidate(); window.clearInterval(timer); window.removeEventListener('focus', recheck); document.removeEventListener('visibilitychange', recheck); };
  }, [refresh, invalidate]);
  const scoped = state?.scope === scope ? state : null;
  const sameQuery = scoped?.queryKey === queryKey;
  return { scope, permissions: scoped?.permissions ?? denied, page: sameQuery ? scoped?.page ?? null : null,
    error: sameQuery ? scoped?.error ?? null : null, loading: sameQuery ? scoped?.loading ?? true : true, refreshing: sameQuery ? scoped?.refreshing ?? false : false,
    verified: sameQuery ? scoped?.verified ?? false : false, refresh };
}
