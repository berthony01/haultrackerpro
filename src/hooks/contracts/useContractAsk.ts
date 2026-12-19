/**
 * Queue item 5: Contract Ask box data layer.
 *
 * Reads: contract_conversation_links (RLS follows thread view authority),
 * the tagged conversation_messages, and the contract audit log (existing
 * party/staff policies). Writes: only the contract_ask_question RPC, which
 * derives parties, thread, version binding and permissions server-side.
 * Notifications and Telegram delivery are the existing conversation
 * producers; this hook sends nothing itself.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { newClientMessageId } from '@/hooks/conversations/useConversations';
import type {
  ContractAskLink,
  ContractAskMessage,
  ContractAuditEntry,
  ContractQuickAction,
} from '@/lib/contracts/contractAsk';

// Narrow local adapters: generated types are not edited by this queue item
// (Lovable regenerates them after the migration lands).
type UntypedFrom = (table: string) => {
  select: (cols: string) => any;
};
const fromTable = supabase.from.bind(supabase) as unknown as UntypedFrom;
type UntypedRpc = (
  fn: 'contract_ask_question',
  args: Record<string, unknown>,
) => PromiseLike<{ data: unknown; error: unknown }>;
const callRpc = supabase.rpc.bind(supabase) as unknown as UntypedRpc;

export interface ContractAskState {
  messages: ContractAskMessage[];
  audit: ContractAuditEntry[];
  threadId: string | null;
  isLoading: boolean;
  error: string | null;
  isAsking: boolean;
  ask: (input: {
    clauseId?: string | null;
    body: string;
    quickAction?: ContractQuickAction;
  }) => Promise<{ threadId: string; messageId: string }>;
  refetch: () => void;
}

export function useContractAsk(
  applicationId: string | null | undefined,
  contractId: string | null | undefined,
  versionId: string | null | undefined,
  enabled: boolean,
): ContractAskState {
  const { user } = useAuth();
  const active = !!enabled && !!user?.id && !!applicationId && !!contractId && !!versionId;
  const scope = JSON.stringify([user?.id, applicationId, contractId, versionId, enabled]);
  const currentScope = useRef(scope);
  currentScope.current = scope;
  const [snapshot, setSnapshot] = useState<{
    scope: string;
    messages: ContractAskMessage[];
    audit: ContractAuditEntry[];
    threadId: string | null;
    error: string | null;
  }>({ scope: '', messages: [], audit: [], threadId: null, error: null });
  const [token, setToken] = useState(0);
  const [askingScope, setAskingScope] = useState<string | null>(null);
  const refetch = useCallback(() => setToken((t) => t + 1), []);

  useEffect(() => {
    let cancelled = false;
    if (!active || !contractId) return;
    void (async () => {
      try {
        const [linksRes, auditRes] = await Promise.all([
          fromTable('contract_conversation_links')
            .select('*')
            .eq('contract_id', contractId)
            .order('created_at', { ascending: true }),
          fromTable('contract_audit_log')
            .select('id, action, actor_role, version_id, metadata, created_at')
            .eq('contract_id', contractId)
            .order('created_at', { ascending: false })
            .limit(30),
        ]);
        if (cancelled || currentScope.current !== scope) return;
        if (linksRes.error) throw new Error('links');
        const links = (linksRes.data ?? []) as ContractAskLink[];
        let messages: ContractAskMessage[] = [];
        if (links.length > 0) {
          const ids = links.map((l) => l.message_id);
          const { data, error } = await fromTable('conversation_messages')
            .select('id, thread_id, sender_actor_type, body, created_at')
            .in('id', ids)
            .order('created_at', { ascending: true });
          if (cancelled || currentScope.current !== scope) return;
          if (error) throw new Error('messages');
          const byId = new Map(links.map((l) => [l.message_id, l]));
          messages = ((data ?? []) as Omit<ContractAskMessage, 'link'>[]).map((m) => ({
            ...m,
            link: byId.get(m.id) ?? null,
          }));
        }
        const audit = auditRes.error ? [] : ((auditRes.data ?? []) as ContractAuditEntry[]);
        if (!cancelled && currentScope.current === scope) {
          setSnapshot({
            scope,
            messages,
            audit,
            threadId: links.length > 0 ? links[links.length - 1].thread_id : null,
            error: null,
          });
        }
      } catch {
        if (!cancelled && currentScope.current === scope) {
          setSnapshot({
            scope,
            messages: [],
            audit: [],
            threadId: null,
            error: 'Contract questions could not be loaded. Refresh to try again.',
          });
        }
      }
    })();
    return () => { cancelled = true; };
  }, [scope, active, contractId, token]);

  const ask = useCallback(
    async (input: { clauseId?: string | null; body: string; quickAction?: ContractQuickAction }) => {
      if (!active || !applicationId || !versionId) {
        throw new Error('Contract questions are not available for this contract.');
      }
      const body = input.body.trim();
      if (body.length < 1 || body.length > 3600) {
        throw new Error('Write a question between 1 and 3600 characters.');
      }
      setAskingScope(scope);
      try {
        const resp = await callRpc('contract_ask_question', {
          _application_id: applicationId,
          _version_id: versionId,
          _clause_id: input.clauseId ?? null,
          _body: body,
          _client_message_id: newClientMessageId(),
          _quick_action: input.quickAction ?? 'question',
        });
        if (resp.error) {
          const message =
            resp.error && typeof resp.error === 'object' && 'message' in resp.error
              ? String((resp.error as { message?: unknown }).message ?? '')
              : '';
          // Surface only our plain server messages; never raw internals.
          const plain = /no longer current|withdrawn|not part of this contract|between 1 and 3600|not available/i.test(message)
            ? message
            : 'Your question could not be sent. Check your connection and try again.';
          throw new Error(plain);
        }
        const data = (resp.data ?? {}) as { thread_id?: string; message_id?: string };
        if (currentScope.current === scope) refetch();
        return { threadId: data.thread_id ?? '', messageId: data.message_id ?? '' };
      } finally {
        if (currentScope.current === scope) setAskingScope(null);
      }
    },
    [active, applicationId, versionId, scope, refetch],
  );

  const visible = active && snapshot.scope === scope;
  return {
    messages: visible ? snapshot.messages : [],
    audit: visible ? snapshot.audit : [],
    threadId: visible ? snapshot.threadId : null,
    isLoading: active && !visible,
    error: visible ? snapshot.error : null,
    isAsking: askingScope === scope,
    ask,
    refetch,
  };
}
