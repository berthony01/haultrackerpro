/**
 * Queue item 5: read-only contract version/clause tags for conversation
 * surfaces. Supabase is imported lazily so inbox components stay renderable
 * in tests and pre-migration states; any failure returns no tags and the
 * inbox renders exactly as before. Writes live in contract_ask_question.
 */
import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import type { ContractAskLink } from '@/lib/contracts/contractAsk';

/**
 * Contract tags for a set of conversation threads (Conversations view).
 * Fail-soft: before the migration lands or on any read error, returns an
 * empty map and the inbox renders exactly as before.
 */
export function useContractThreadTags(threadIds: string[], enabled: boolean) {
  const { user } = useAuth();
  const key = JSON.stringify([user?.id, enabled, [...threadIds].sort()]);
  const [state, setState] = useState<{ key: string; byThread: Record<string, ContractAskLink>; byMessage: Record<string, ContractAskLink> }>({
    key: '',
    byThread: {},
    byMessage: {},
  });
  useEffect(() => {
    let cancelled = false;
    if (!enabled || !user?.id || threadIds.length === 0) return;
    void (async () => {
      try {
        const { supabase } = await import('@/integrations/supabase/client');
        const { data, error } = await (supabase.from.bind(supabase) as unknown as (t: string) => { select: (cols: string) => any })('contract_conversation_links')
          .select('*')
          .in('thread_id', threadIds)
          .order('created_at', { ascending: true });
        if (cancelled || error) return;
        const byThread: Record<string, ContractAskLink> = {};
        const byMessage: Record<string, ContractAskLink> = {};
        for (const link of (data ?? []) as ContractAskLink[]) {
          byThread[link.thread_id] = link; // latest wins (ascending order)
          byMessage[link.message_id] = link;
        }
        if (!cancelled) setState({ key, byThread, byMessage });
      } catch {
        /* fail-soft: no tags */
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const visible = state.key === key;
  return {
    byThread: visible ? state.byThread : {},
    byMessage: visible ? state.byMessage : {},
  };
}
