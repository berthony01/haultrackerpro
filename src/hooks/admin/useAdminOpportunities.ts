import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAdmin } from '@/hooks/useAdmin';
import { useAuth } from '@/hooks/useAuth';
import type { Tables } from '@/integrations/supabase/types';
import {
  aggregateApplicantsByOpportunity,
  emptyApplicantAggregate,
  moderationDecision,
  type ApplicantAggregate,
  type ModerationAction,
} from '@/lib/admin/adminAlignment';

export type AdminOpportunity = Tables<'opportunities'> & {
  recruiter?: Pick<
    Tables<'recruiter_profiles'>,
    'id' | 'recruiter_name' | 'company_name' | 'recruiter_email' | 'verification_status' | 'status'
    | 'company_phone' | 'company_type' | 'dot_number' | 'mc_number'
    | 'posting_terms_accepted_at' | 'legacy_terms_grandfathered_at'
  > | null;
  applicants: ApplicantAggregate;
};

export type ReviewFilter =
  | 'pending'
  | 'approved'
  | 'rejected'
  | 'flagged'
  | 'removed'
  | 'active'
  | 'all';

export const ADMIN_OPPORTUNITIES_LIMIT = 200;
export const ADMIN_APPLICANT_AGGREGATE_LIMIT = 5000;

export function useAdminOpportunities(filter: ReviewFilter = 'active', opportunityId?: string | null) {
  const { isAdmin } = useAdmin();
  const { user } = useAuth();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ['admin_opportunities', filter, opportunityId ?? null],
    enabled: isAdmin,
    queryFn: async (): Promise<{
      rows: AdminOpportunity[];
      total: number | null;
      limit: number;
      truncated: boolean;
      aggregateTruncated: boolean;
      aggregateLimit: number;
    }> => {
      let q = supabase
        .from('opportunities')
        .select(
          `*, recruiter:recruiter_profiles!opportunities_recruiter_id_fkey (
             id, recruiter_name, company_name, recruiter_email, verification_status, status,
             company_phone, company_type, dot_number, mc_number,
             posting_terms_accepted_at, legacy_terms_grandfathered_at
           )`,
          { count: 'exact' },
        )
        .order('created_at', { ascending: false })
        .limit(ADMIN_OPPORTUNITIES_LIMIT);

      if (opportunityId) q = q.eq('id', opportunityId);
      else if (filter === 'removed') q = q.eq('status', 'removed');
      else if (filter === 'active') q = q.eq('status', 'active');
      else if (filter !== 'all') q = q.eq('admin_review_status', filter);

      const { data, error, count } = await q;
      if (error) throw error;
      const opportunities = (data ?? []) as unknown as Array<
        Omit<AdminOpportunity, 'applicants'>
      >;

      // Grouped applicant aggregates for the loaded opportunities. Capped
      // and labelled in the panel when the cap is hit, so counts are never
      // silently presented as exact totals.
      const oppIds = opportunities.map((o) => o.id);
      let aggregates = new Map<string, ApplicantAggregate>();
      let aggregateTruncated = false;
      if (oppIds.length > 0) {
        const { data: apps, error: appsError } = await supabase
          .from('opportunity_applications')
          .select('opportunity_id, status, application_type, created_at')
          .in('opportunity_id', oppIds)
          .order('created_at', { ascending: false })
          .limit(ADMIN_APPLICANT_AGGREGATE_LIMIT);
        if (appsError) throw appsError;
        aggregateTruncated = (apps ?? []).length >= ADMIN_APPLICANT_AGGREGATE_LIMIT;
        aggregates = aggregateApplicantsByOpportunity(apps ?? []);
      }

      const rows = opportunities.map((o) => ({
        ...o,
        applicants: aggregates.get(o.id) ?? emptyApplicantAggregate(o.id),
      })) as AdminOpportunity[];

      return {
        rows,
        total: count ?? null,
        limit: ADMIN_OPPORTUNITIES_LIMIT,
        truncated: count != null && count > rows.length,
        aggregateTruncated,
        aggregateLimit: ADMIN_APPLICANT_AGGREGATE_LIMIT,
      };
    },
  });

  // Exact counts for every filter button, so Active/All/Pending totals are
  // visible before clicking. Head-only count queries; no rows loaded.
  const countsQuery = useQuery({
    queryKey: ['admin_opportunities', 'filter_counts'],
    enabled: isAdmin,
    queryFn: async (): Promise<Record<ReviewFilter, number | null>> => {
      const countFor = async (apply: (q: any) => any): Promise<number | null> => {
        const base = supabase
          .from('opportunities')
          .select('id', { count: 'exact', head: true });
        const { count, error } = await apply(base);
        if (error) throw error;
        return count ?? null;
      };
      const [active, all, pending, approved, flagged, rejected, removed] =
        await Promise.all([
          countFor((q) => q.eq('status', 'active')),
          countFor((q) => q),
          countFor((q) => q.eq('admin_review_status', 'pending')),
          countFor((q) => q.eq('admin_review_status', 'approved')),
          countFor((q) => q.eq('admin_review_status', 'flagged')),
          countFor((q) => q.eq('admin_review_status', 'rejected')),
          countFor((q) => q.eq('status', 'removed')),
        ]);
      return { active, all, pending, approved, flagged, rejected, removed };
    },
  });

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ['admin_opportunities'] });

  const fetchPrev = async (id: string) => {
    const { data, error } = await supabase
      .from('opportunities')
      .select('id, recruiter_id, admin_review_status, status, title, company_name')
      .eq('id', id)
      .maybeSingle();
    if (error) throw error;
    if (!data) throw new Error('Opportunity not found. Refresh and try again.');
    let recruiterUserId: string | null = null;
    if (data.recruiter_id) {
      const { data: rp, error: rpError } = await supabase
        .from('recruiter_profiles')
        .select('user_id')
        .eq('id', data.recruiter_id)
        .maybeSingle();
      if (rpError) throw rpError;
      recruiterUserId = rp?.user_id ?? null;
    }
    return { prev: data, recruiterUserId };
  };

  const writeAudit = async (
    action: string,
    targetUserId: string | null,
    metadata: Record<string, unknown>,
  ) => {
    if (!user) throw new Error('Not authenticated');
    const { error } = await supabase.from('admin_audit_log').insert({
      admin_user_id: user.id,
      action,
      target_user_id: targetUserId,
      metadata: metadata as never,
    });
    if (error) {
      throw new Error(
        `The change was applied but the audit log failed: ${error.message}. Refresh to confirm the current state.`,
      );
    }
  };

  const moderate = async (
    action: ModerationAction,
    id: string,
    patch: Record<string, unknown>,
    auditAction: string,
    extraMetadata: Record<string, unknown> = {},
  ) => {
    if (!user) throw new Error('Not authenticated');
    const { prev, recruiterUserId } = await fetchPrev(id);
    const decision = moderationDecision(action, prev);
    if (!decision.allowed) throw new Error(decision.reason);
    // Guard on the state we just read so a concurrent change cannot be
    // silently overwritten, and require a returned row so a zero row
    // update (RLS, deleted, already changed) is an error, not a success.
    const { data: updated, error } = await supabase
      .from('opportunities')
      .update(patch as never)
      .eq('id', id)
      .eq('status', prev.status)
      .eq('admin_review_status', prev.admin_review_status)
      .select('id');
    if (error) throw error;
    if (!updated || updated.length === 0) {
      throw new Error(
        'No opportunity was updated. It may have changed or been removed. Refresh and try again.',
      );
    }
    await writeAudit(auditAction, recruiterUserId, {
      opportunity_id: id,
      recruiter_id: prev.recruiter_id ?? null,
      recruiter_user_id: recruiterUserId,
      previous_admin_review_status: prev.admin_review_status ?? null,
      previous_status: prev.status ?? null,
      source: 'admin_opportunities_panel',
      ...extraMetadata,
    });
  };

  const approve = useMutation({
    mutationFn: async (id: string) => {
      const publishedAt = new Date().toISOString();
      await moderate(
        'approve',
        id,
        {
          admin_review_status: 'approved',
          status: 'active',
          published_at: publishedAt,
        },
        'opportunity.approve',
        {
          new_admin_review_status: 'approved',
          new_status: 'active',
          published_at: publishedAt,
        },
      );
    },
    onSuccess: invalidate,
    onError: () => invalidate(),
  });

  const reject = useMutation({
    mutationFn: async (id: string) => {
      await moderate(
        'reject',
        id,
        { admin_review_status: 'rejected' },
        'opportunity.reject',
        { new_admin_review_status: 'rejected' },
      );
    },
    onSuccess: invalidate,
    onError: () => invalidate(),
  });

  const flag = useMutation({
    mutationFn: async (id: string) => {
      await moderate(
        'flag',
        id,
        { admin_review_status: 'flagged' },
        'opportunity.flag',
        { new_admin_review_status: 'flagged' },
      );
    },
    onSuccess: invalidate,
    onError: () => invalidate(),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      await moderate(
        'remove',
        id,
        { status: 'removed', admin_review_status: 'rejected' },
        'opportunity.remove',
        { new_admin_review_status: 'rejected', new_status: 'removed' },
      );
    },
    onSuccess: invalidate,
    onError: () => invalidate(),
  });

  return {
    opportunities: query.data?.rows ?? [],
    total: query.data?.total ?? null,
    limit: query.data?.limit ?? ADMIN_OPPORTUNITIES_LIMIT,
    truncated: query.data?.truncated ?? false,
    aggregateTruncated: query.data?.aggregateTruncated ?? false,
    aggregateLimit: query.data?.aggregateLimit ?? ADMIN_APPLICANT_AGGREGATE_LIMIT,
    filterCounts: countsQuery.data ?? null,
    isLoading: query.isLoading,
    error: query.error,
    refetch: () => { void query.refetch(); void countsQuery.refetch(); },
    approve,
    reject,
    flag,
    remove,
  };
}
