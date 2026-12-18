import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAdmin } from '@/hooks/useAdmin';

export const ADMIN_APPLICATIONS_LIMIT = 100;
export const ADMIN_CONTACT_REQUESTS_LIMIT = 100;

export interface OpportunityLite {
  id: string;
  title: string | null;
  company_name: string | null;
  recruiter_id: string | null;
  status: string | null;
  admin_review_status: string | null;
  published_at: string | null;
  expires_at: string | null;
}

export interface RecruiterLite {
  id: string;
  user_id: string | null;
  recruiter_name: string | null;
  recruiter_email: string | null;
  company_name: string | null;
  verification_status: string | null;
  status: string | null;
}

/**
 * Applicant identity and preference profile. Direct contact details are
 * deliberately never selected: no email, no phone, on either the live
 * profile or the submission snapshot columns.
 */
export interface DriverProfileLite {
  id: string;
  user_id: string;
  full_name: string | null;
  display_name: string | null;
  city: string | null;
  state: string | null;
  cdl_class: string | null;
  years_experience: number | null;
  endorsements: string[] | null;
  trailer_experience: string[] | null;
  preferred_driver_type: string | null;
  preferred_route_type: string | null;
  preferred_home_time: string | null;
  preferred_states: string[] | null;
  min_weekly_gross: number | null;
  min_weekly_net: number | null;
  min_effective_rpm: number | null;
  available_start_date: string | null;
  willing_to_relocate: boolean | null;
  visibility: string | null;
  contact_preference: string | null;
  allow_verified_recruiter_contact: boolean | null;
  profile_completed: boolean | null;
}

export interface AdminApplicationRow {
  id: string;
  opportunity_id: string;
  recruiter_id: string;
  driver_user_id: string;
  driver_profile_id: string | null;
  status: string;
  application_type: string;
  message: string | null;
  preferred_contact_method: string | null;
  contact_sharing_consent: boolean;
  contact_sharing_consent_at: string | null;
  submitted_at: string | null;
  withdrawn_at: string | null;
  snapshot_version: number;
  submission_snapshot: unknown;
  is_legacy: boolean;
  created_at: string;
  updated_at: string;
  opportunity: OpportunityLite | null;
  recruiter: RecruiterLite | null;
  driverProfile: DriverProfileLite | null;
}

export interface AdminContactRequestRow {
  id: string;
  application_id: string;
  driver_user_id: string;
  recruiter_user_id: string;
  status: string;
  driver_note: string | null;
  recruiter_note: string | null;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
  application: {
    id: string;
    opportunity_id: string;
    recruiter_id: string;
    driver_user_id: string;
    driver_profile_id: string | null;
    recruiter_user_id?: string | null;
    status: string;
    application_type: string;
    submitted_at: string | null;
    contact_sharing_consent: boolean;
    preferred_contact_method: string | null;
    created_at: string;
  } | null;
  opportunity: OpportunityLite | null;
  recruiter: RecruiterLite | null;
  driverProfile: DriverProfileLite | null;
}

export interface AdminListResult<T> {
  rows: T[];
  total: number | null;
  limit: number;
  truncated: boolean;
}

async function fetchOpportunitiesMap(ids: string[]): Promise<Map<string, OpportunityLite>> {
  const out = new Map<string, OpportunityLite>();
  if (ids.length === 0) return out;
  const { data, error } = await supabase
    .from('opportunities')
    .select('id, title, company_name, recruiter_id, status, admin_review_status, published_at, expires_at')
    .in('id', ids);
  if (error) throw error;
  for (const o of data ?? []) out.set(o.id, o as OpportunityLite);
  return out;
}

async function fetchRecruitersMap(ids: string[]): Promise<Map<string, RecruiterLite>> {
  const out = new Map<string, RecruiterLite>();
  const unique = Array.from(new Set(ids.filter(Boolean)));
  if (unique.length === 0) return out;
  const { data, error } = await supabase
    .from('recruiter_profiles')
    .select('id, user_id, recruiter_name, recruiter_email, company_name, verification_status, status')
    .in('id', unique);
  if (error) throw error;
  for (const r of data ?? []) out.set(r.id, r as RecruiterLite);
  return out;
}

const DRIVER_PROFILE_SELECT =
  'id, user_id, full_name, city, state, cdl_class, years_experience, endorsements, trailer_experience, preferred_driver_type, preferred_route_type, preferred_home_time, preferred_states, min_weekly_gross, min_weekly_net, min_effective_rpm, available_start_date, willing_to_relocate, visibility, contact_preference, allow_verified_recruiter_contact, profile_completed';

/**
 * Resolve applicant profiles by linked profile id first, then by user id,
 * with the account display name as a fallback identity. Email and phone
 * columns are never selected.
 */
async function fetchDriverProfiles(
  refs: { driver_user_id: string; driver_profile_id?: string | null }[],
): Promise<Map<string, DriverProfileLite>> {
  const byUser = new Map<string, DriverProfileLite>();
  const userIds = Array.from(new Set(refs.map((r) => r.driver_user_id).filter(Boolean)));
  const profileIds = Array.from(
    new Set(refs.map((r) => r.driver_profile_id).filter((v): v is string => !!v)),
  );
  if (userIds.length === 0) return byUser;

  const queries: PromiseLike<{ data: unknown[] | null; error: unknown }>[] = [];
  if (profileIds.length) {
    queries.push(
      supabase
        .from('driver_opportunity_profiles')
        .select(DRIVER_PROFILE_SELECT)
        .in('id', profileIds) as never,
    );
  }
  queries.push(
    supabase
      .from('driver_opportunity_profiles')
      .select(DRIVER_PROFILE_SELECT)
      .in('user_id', userIds) as never,
  );
  queries.push(
    supabase.from('profiles').select('user_id, display_name').in('user_id', userIds) as never,
  );
  const results = await Promise.all(queries);
  for (const res of results) {
    if (res.error) throw res.error;
  }
  const displayNames = new Map<string, string | null>();
  const profileRows: Record<string, unknown>[] = [];
  for (const res of results) {
    for (const row of (res.data ?? []) as Record<string, unknown>[]) {
      if ('display_name' in row && !('full_name' in row)) {
        displayNames.set(String(row.user_id), (row.display_name as string | null) ?? null);
      } else {
        profileRows.push(row);
      }
    }
  }
  // Linked profile ids win over a same-user profile found by user id.
  const linkedIds = new Set(profileIds);
  profileRows.sort((a, b) => {
    const aLinked = linkedIds.has(String(a.id)) ? 0 : 1;
    const bLinked = linkedIds.has(String(b.id)) ? 0 : 1;
    return aLinked - bLinked;
  });
  for (const row of profileRows) {
    const userId = String(row.user_id);
    if (byUser.has(userId)) continue;
    byUser.set(userId, {
      ...(row as unknown as DriverProfileLite),
      display_name: displayNames.get(userId) ?? null,
    });
  }
  for (const userId of userIds) {
    if (!byUser.has(userId) && displayNames.get(userId)) {
      byUser.set(userId, {
        id: '',
        user_id: userId,
        full_name: null,
        display_name: displayNames.get(userId) ?? null,
        city: null,
        state: null,
        cdl_class: null,
        years_experience: null,
        endorsements: null,
        trailer_experience: null,
        preferred_driver_type: null,
        preferred_route_type: null,
        preferred_home_time: null,
        preferred_states: null,
        min_weekly_gross: null,
        min_weekly_net: null,
        min_effective_rpm: null,
        available_start_date: null,
        willing_to_relocate: null,
        visibility: null,
        contact_preference: null,
        allow_verified_recruiter_contact: null,
        profile_completed: null,
      });
    }
  }
  return byUser;
}

export function useAdminApplications(opportunityId?: string | null) {
  const { isAdmin } = useAdmin();
  const scopedOpportunityId = opportunityId?.trim() ? opportunityId.trim() : null;
  return useQuery({
    queryKey: ['admin_applications', scopedOpportunityId],
    enabled: isAdmin,
    queryFn: async (): Promise<AdminListResult<AdminApplicationRow>> => {
      // Explicitly omit driver_email_snapshot / driver_phone_snapshot for privacy.
      let query = supabase
        .from('opportunity_applications')
        .select(
          'id, opportunity_id, recruiter_id, driver_user_id, driver_profile_id, status, application_type, message, preferred_contact_method, contact_sharing_consent, contact_sharing_consent_at, submitted_at, withdrawn_at, snapshot_version, submission_snapshot, is_legacy, created_at, updated_at',
          { count: 'exact' },
        )
        .order('created_at', { ascending: false })
        .limit(ADMIN_APPLICATIONS_LIMIT);
      if (scopedOpportunityId) query = query.eq('opportunity_id', scopedOpportunityId);
      const { data, error, count } = await query;
      if (error) throw error;
      const apps = data ?? [];
      const oppIds = Array.from(new Set(apps.map((a) => a.opportunity_id).filter(Boolean)));
      const recIds = Array.from(new Set(apps.map((a) => a.recruiter_id).filter(Boolean)));
      const [oppMap, recMap, driverMap] = await Promise.all([
        fetchOpportunitiesMap(oppIds),
        fetchRecruitersMap(recIds),
        fetchDriverProfiles(apps),
      ]);
      const rows = apps.map((a) => ({
        ...a,
        opportunity: oppMap.get(a.opportunity_id) ?? null,
        recruiter: recMap.get(a.recruiter_id) ?? null,
        driverProfile: driverMap.get(a.driver_user_id) ?? null,
      })) as AdminApplicationRow[];
      return {
        rows,
        total: count ?? null,
        limit: ADMIN_APPLICATIONS_LIMIT,
        truncated: count != null && count > rows.length,
      };
    },
  });
}

export function useAdminContactRequests() {
  const { isAdmin } = useAdmin();
  return useQuery({
    queryKey: ['admin_contact_requests'],
    enabled: isAdmin,
    queryFn: async (): Promise<AdminListResult<AdminContactRequestRow>> => {
      const { data, error, count } = await supabase
        .from('recruiter_contact_requests')
        .select(
          'id, application_id, driver_user_id, recruiter_user_id, status, driver_note, recruiter_note, responded_at, created_at, updated_at',
          { count: 'exact' },
        )
        .order('created_at', { ascending: false })
        .limit(ADMIN_CONTACT_REQUESTS_LIMIT);
      if (error) throw error;
      const rows = data ?? [];
      const appIds = Array.from(new Set(rows.map((r) => r.application_id).filter(Boolean)));
      const appMap = new Map<string, AdminContactRequestRow['application']>();
      if (appIds.length) {
        const { data: apps, error: appErr } = await supabase
          .from('opportunity_applications')
          .select(
            'id, opportunity_id, recruiter_id, driver_user_id, driver_profile_id, status, application_type, submitted_at, contact_sharing_consent, preferred_contact_method, created_at',
          )
          .in('id', appIds);
        if (appErr) throw appErr;
        for (const a of apps ?? []) {
          appMap.set(a.id, a as AdminContactRequestRow['application']);
        }
      }
      const oppIds = Array.from(
        new Set(
          Array.from(appMap.values())
            .map((a) => a?.opportunity_id)
            .filter((v): v is string => !!v),
        ),
      );
      const recIds = Array.from(
        new Set(
          Array.from(appMap.values())
            .map((a) => a?.recruiter_id)
            .filter((v): v is string => !!v),
        ),
      );
      const driverRefs = rows.map((r) => ({
        driver_user_id: r.driver_user_id,
        driver_profile_id: appMap.get(r.application_id)?.driver_profile_id ?? null,
      }));
      const [oppMap, recMap, driverMap] = await Promise.all([
        fetchOpportunitiesMap(oppIds),
        fetchRecruitersMap(recIds),
        fetchDriverProfiles(driverRefs),
      ]);
      const mapped = rows.map((r) => {
        const app = appMap.get(r.application_id) ?? null;
        const recruiter = app ? recMap.get(app.recruiter_id) ?? null : null;
        return {
          ...r,
          application: app
            ? {
                ...app,
                // Canonical recruiter user for mismatch checks comes from the
                // recruiter profile owner, not from the contact row itself.
                recruiter_user_id: recruiter?.user_id ?? null,
              }
            : null,
          opportunity: app ? oppMap.get(app.opportunity_id) ?? null : null,
          recruiter,
          driverProfile: driverMap.get(r.driver_user_id) ?? null,
        };
      }) as unknown as AdminContactRequestRow[];
      return {
        rows: mapped,
        total: count ?? null,
        limit: ADMIN_CONTACT_REQUESTS_LIMIT,
        truncated: count != null && count > mapped.length,
      };
    },
  });
}
