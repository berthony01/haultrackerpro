import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useRecruiterStaffPermissions } from '@/hooks/recruiter/useRecruiterStaffPermissions';

/**
 * Step 5 fix loop (Dec 21 2026, audit D1): shell-level new-request count
 * for the Applicants badge in the one phone bottom bar.
 *
 * The count used to be reported up only when recruiter Home mounted, so a
 * deep link or reload straight into Postings, Applicants, or Reports (or a
 * staff workspace) showed no badge, arrivals on other subviews never
 * updated it, and handling requests inside Applicants left it stale.
 *
 * This hook runs at shell level (Index) for the active recruiter
 * workspace, whichever subview is open:
 * - Owner workspace: resolves the recruiter profile id read-only (no
 *   self-heal, no owner page hooks), then reads applications through the
 *   same React Query key and safe RPC the owner surfaces use
 *   (['opportunity_applications', 'recruiter', id] /
 *   list_recruiter_applications_safe), so handling a request in
 *   Applicants invalidates this query and the badge updates at once.
 * - Staff workspace: only when the seat can view applications, through
 *   the staff key (['recruiter_staff_applications', userId, id]) the
 *   staff dashboard invalidates on status changes. No applications-view
 *   permission means no query and no badge (fail closed).
 * - A 60s refetch (foreground only) plus window-focus refetch picks up
 *   new requests arriving while another subview is open.
 * - The count is derived from the query keyed by workspace id, never
 *   stored state, so switching workspace resets it to 0 until the new
 *   workspace count loads. Nothing leaks across workspaces.
 */
export function useRecruiterNewRequests(args: {
  /** True only while the recruiter workspace shell is active. */
  enabled: boolean;
  accessKind: 'capability' | 'staff' | null | undefined;
  staffRecruiterId: string | null | undefined;
}): number {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const isStaff = args.accessKind === 'staff';
  const staffRecruiterId = isStaff ? args.staffRecruiterId ?? null : null;

  const staffPerms = useRecruiterStaffPermissions(
    args.enabled && staffRecruiterId ? staffRecruiterId : null,
  );
  const staffCanView =
    !!staffRecruiterId && !staffPerms.isLoading && !staffPerms.error && staffPerms.canViewApplications;

  // Owner profile id, read-only. Distinct key from useRecruiterProfile so
  // this light read can never poison that hook's full-profile cache.
  const ownerProfileQuery = useQuery({
    queryKey: ['recruiter_profile_id_for_badge', userId],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('get_my_recruiter_profile_safe');
      if (error) throw error;
      const rows = (data ?? []) as Array<Record<string, any>>;
      return (rows[0]?.id ?? null) as string | null;
    },
    enabled: args.enabled && !isStaff && !!userId,
    refetchOnWindowFocus: true,
  });
  const ownerRecruiterId = !isStaff ? ownerProfileQuery.data ?? null : null;

  const recruiterId = isStaff ? staffRecruiterId : ownerRecruiterId;
  const canRead = args.enabled && !!userId && !!recruiterId && (!isStaff || staffCanView);

  const applicationsQuery = useQuery({
    queryKey: isStaff
      ? ['recruiter_staff_applications', userId, recruiterId]
      : ['opportunity_applications', 'recruiter', recruiterId],
    queryFn: async () => {
      if (!recruiterId) return [] as any[];
      const { data, error } = await (supabase as any).rpc(
        'list_recruiter_applications_safe',
        { _recruiter_id: recruiterId },
      );
      if (error) throw error;
      return (data ?? []) as any[];
    },
    enabled: canRead,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  if (!canRead) return 0;
  const apps = applicationsQuery.data ?? [];
  return apps.filter((a: any) => a.status === 'new').length;
}
