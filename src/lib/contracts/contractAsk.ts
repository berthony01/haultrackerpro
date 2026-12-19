/**
 * Queue item 5: Contract Ask box presentation helpers.
 * Pure functions only. Authority lives in the contract_ask_question RPC;
 * these helpers decide labels and what the UI offers, never access.
 */

export type ContractQuickAction =
  | 'question'
  | 'request_change'
  | 'approve'
  | 'decline'
  | 'sign';

export interface ContractAskLink {
  id: string;
  message_id: string;
  thread_id: string;
  contract_id: string;
  version_id: string;
  clause_id: string | null;
  application_id: string;
  kind: 'summary' | 'clause' | 'quick_action';
  quick_action: ContractQuickAction | null;
  clause_type: string | null;
  version_number: number;
  created_by_user_id: string;
  created_at: string;
}

export interface ContractAskMessage {
  id: string;
  thread_id: string;
  sender_actor_type: string;
  body: string;
  created_at: string;
  link: ContractAskLink | null;
}

export interface ContractAuditEntry {
  id: string;
  action: string;
  actor_role: string | null;
  version_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

export function clauseLabel(clauseType: string | null | undefined): string {
  if (!clauseType) return 'Clause';
  const words = clauseType.replace(/_/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : 'Clause';
}

/** Badge text for a tagged message/thread, e.g. "Contract v2 · Escrow clause". */
export function contractTagLabel(link: Pick<ContractAskLink, 'version_number' | 'clause_type' | 'quick_action' | 'kind'>): string {
  const base = `Contract v${link.version_number}`;
  if (link.clause_type) return `${base} · ${clauseLabel(link.clause_type)} clause`;
  if (link.kind === 'quick_action' && link.quick_action && link.quick_action !== 'question') {
    return `${base} · ${quickActionLabel(link.quick_action)}`;
  }
  return base;
}

export function quickActionLabel(action: ContractQuickAction): string {
  switch (action) {
    case 'request_change': return 'Change requested';
    case 'approve': return 'Approved';
    case 'decline': return 'Declined';
    case 'sign': return 'Signed';
    default: return 'Question';
  }
}

/** Strip the server tag prefix for display where the badge already shows it. */
export function stripContractTag(body: string): string {
  return body.replace(/^\[Contract v\d+(?: · [^\]]+)?\] /, '');
}

/**
 * Whether the Ask composer is offered. Server re-checks everything:
 * current version, not expired/archived, application not withdrawn,
 * driver ownership or contracts_manage + conversations_reply.
 */
export function canOfferContractAsk(input: {
  role: 'driver' | 'recruiter';
  hasContract: boolean;
  contractStatus: string | null;
  canManageRecruiterContract: boolean;
  canReplyConversations?: boolean;
}): boolean {
  if (!input.hasContract) return false;
  if (input.contractStatus === 'expired' || input.contractStatus === 'archived') return false;
  if (input.role === 'recruiter' && !input.canManageRecruiterContract) return false;
  if (input.role === 'recruiter' && input.canReplyConversations === false) return false;
  return true;
}

const AUDIT_LABELS: Record<string, string> = {
  uploaded: 'Contract uploaded',
  version_created: 'New contract version created',
  viewed: 'Contract viewed',
  downloaded: 'Contract downloaded',
  ai_review_started: 'Risk review started',
  ai_review_completed: 'Risk review completed',
  contract_question_asked: 'Contract question asked',
  contract_quick_action: 'Driver quick action recorded',
  driver_reviewed: 'Driver decision recorded',
  approved: 'Driver approved the contract',
  rejected: 'Driver rejected the contract',
  changes_requested: 'Driver requested changes',
  signed: 'Driver signed the contract',
  expired: 'Contract expired',
  archived: 'Contract archived',
};

export function contractAuditLabel(entry: Pick<ContractAuditEntry, 'action' | 'metadata'>): string {
  if (entry.action === 'contract_quick_action') {
    const action = entry.metadata?.quick_action;
    if (action === 'request_change') return 'Driver requested a change (quick action)';
    if (action === 'approve') return 'Driver approved (quick action)';
    if (action === 'decline') return 'Driver declined (quick action)';
    if (action === 'sign') return 'Driver signed (quick action)';
  }
  if (entry.action === 'contract_question_asked') {
    const clauseType = entry.metadata?.clause_type;
    if (typeof clauseType === 'string' && clauseType) {
      return `Question asked about the ${clauseLabel(clauseType).toLowerCase()} clause`;
    }
    return 'Question asked about this contract';
  }
  return AUDIT_LABELS[entry.action] ?? entry.action.replace(/_/g, ' ');
}

export const CONTRACT_ASK_DISCLAIMER =
  'Questions go to the other side in your private conversation. HaulTrackerPro does not answer contract questions and this is not legal advice. Read the full contract before you approve or sign.';
