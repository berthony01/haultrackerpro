/**
 * Telegram dispatch group-to-driver mapping (Bert approved Dec 17, 2026).
 *
 * Reads and unbinds go through security definer RPCs because the telegram
 * tables have RLS enabled with zero client policies. Every RPC rechecks the
 * loads_dispatch permission server-side; nothing here grants access.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface DispatchGroupBinding {
  binding_id: string;
  telegram_chat_id: string;
  chat_type: string;
  bound_at: string;
  relationship_id: string | null;
  driver_name: string | null;
  driver_connected: boolean;
}

export interface DispatchGroupDriver {
  relationship_id: string;
  driver_name: string;
  has_group: boolean;
}

export interface DispatchGroupsState {
  groups: DispatchGroupBinding[];
  drivers: DispatchGroupDriver[];
}

export type DispatchPreselectSource = 'group' | 'single_mapped';

export interface DispatchPreselect {
  relationship_id: string | null;
  driver_name: string | null;
  source: DispatchPreselectSource | null;
}

type GroupsRpc = (
  fn: 'list_telegram_dispatch_groups' | 'revoke_telegram_dispatch_group' | 'telegram_dispatch_preselect',
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: unknown }>;

const callGroupsRpc = supabase.rpc.bind(supabase) as unknown as GroupsRpc;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

export function parseDispatchGroups(value: unknown): DispatchGroupsState | null {
  if (!isRecord(value) || !Array.isArray(value.groups) || !Array.isArray(value.drivers)) return null;
  const groups: DispatchGroupBinding[] = [];
  for (const row of value.groups) {
    if (!isRecord(row) || typeof row.binding_id !== 'string') return null;
    groups.push({
      binding_id: row.binding_id,
      telegram_chat_id: typeof row.telegram_chat_id === 'string' ? row.telegram_chat_id : '',
      chat_type: typeof row.chat_type === 'string' ? row.chat_type : 'group',
      bound_at: typeof row.bound_at === 'string' ? row.bound_at : '',
      relationship_id: typeof row.relationship_id === 'string' ? row.relationship_id : null,
      driver_name: typeof row.driver_name === 'string' ? row.driver_name : null,
      driver_connected: row.driver_connected === true,
    });
  }
  const drivers: DispatchGroupDriver[] = [];
  for (const row of value.drivers) {
    if (!isRecord(row) || typeof row.relationship_id !== 'string') return null;
    drivers.push({
      relationship_id: row.relationship_id,
      driver_name: typeof row.driver_name === 'string' && row.driver_name ? row.driver_name : 'Connected driver',
      has_group: row.has_group === true,
    });
  }
  return { groups, drivers };
}

export function parseDispatchPreselect(value: unknown): DispatchPreselect | null {
  if (!isRecord(value)) return null;
  const source = value.source === 'group' || value.source === 'single_mapped' ? value.source : null;
  const relationshipId = typeof value.relationship_id === 'string' ? value.relationship_id : null;
  if (!relationshipId || !source) return { relationship_id: null, driver_name: null, source: null };
  return {
    relationship_id: relationshipId,
    driver_name: typeof value.driver_name === 'string' ? value.driver_name : null,
    source,
  };
}

export async function fetchDispatchPreselect(
  recruiterId: string,
  telegramChatId: number | null,
): Promise<DispatchPreselect | null> {
  try {
    const { data, error } = await callGroupsRpc('telegram_dispatch_preselect', {
      _recruiter_id: recruiterId,
      _telegram_chat_id: telegramChatId,
    });
    if (error) return null;
    return parseDispatchPreselect(data);
  } catch {
    return null;
  }
}

export interface UseTelegramDispatchGroupsResult {
  state: DispatchGroupsState | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  unbind: (bindingId: string) => Promise<{ ok: true } | { ok: false; message: string }>;
}

export function useTelegramDispatchGroups(
  recruiterId: string | null | undefined,
  enabled: boolean,
): UseTelegramDispatchGroupsResult {
  const [state, setState] = useState<DispatchGroupsState | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);

  const refresh = useCallback(async () => {
    if (!recruiterId || !enabled) {
      setState(null);
      setError(null);
      return;
    }
    const seq = ++generation.current;
    setIsLoading(true);
    try {
      const { data, error: rpcError } = await callGroupsRpc('list_telegram_dispatch_groups', {
        _recruiter_id: recruiterId,
      });
      if (seq !== generation.current) return;
      const parsed = rpcError ? null : parseDispatchGroups(data);
      if (!parsed) {
        setError('Connected groups could not be verified. Refresh and try again.');
        return;
      }
      setState(parsed);
      setError(null);
    } catch {
      if (seq === generation.current) {
        setError('Connected groups could not be verified. Refresh and try again.');
      }
    } finally {
      if (seq === generation.current) setIsLoading(false);
    }
  }, [recruiterId, enabled]);

  useEffect(() => {
    void refresh();
    return () => {
      generation.current += 1;
    };
  }, [refresh]);

  const unbind = useCallback(
    async (bindingId: string) => {
      if (!recruiterId) return { ok: false as const, message: 'Group could not be disconnected.' };
      try {
        const { data, error: rpcError } = await callGroupsRpc('revoke_telegram_dispatch_group', {
          _recruiter_id: recruiterId,
          _binding_id: bindingId,
        });
        if (rpcError || data !== true) {
          return { ok: false as const, message: 'Group could not be disconnected. Refresh and try again.' };
        }
        await refresh();
        return { ok: true as const };
      } catch {
        return { ok: false as const, message: 'Group could not be disconnected. Refresh and try again.' };
      }
    },
    [recruiterId, refresh],
  );

  return { state, isLoading, error, refresh, unbind };
}
