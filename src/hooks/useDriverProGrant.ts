import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  DRIVER_PRO_GRANT_CLAIMED_EVENT,
  type DriverProGrant,
} from '@/lib/driverProGrant';

export function useDriverProGrant() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['driver-pro-grant', user?.id],
    enabled: !!user,
    staleTime: 30000,
    queryFn: async (): Promise<DriverProGrant | null> => {
      const { data, error } = await (supabase as any).rpc('get_my_driver_pro_grant');
      if (error) throw error;
      const rows = Array.isArray(data) ? data : data ? [data] : [];
      return (rows[0] as DriverProGrant | undefined) ?? null;
    },
  });
  const claim = useMutation({
    mutationFn: async (): Promise<DriverProGrant> => {
      const { data, error } = await (supabase as any).rpc('claim_my_driver_pro_grant');
      if (error) throw error;
      return data as DriverProGrant;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['driver-pro-grant'] });
      qc.invalidateQueries({ queryKey: ['plan-trials'] });
      window.dispatchEvent(new Event(DRIVER_PRO_GRANT_CLAIMED_EVENT));
    },
  });
  return {
    ...q,
    grant: q.data ?? null,
    claimGrant: claim.mutateAsync,
    claiming: claim.isPending,
    claimError: claim.error as Error | null,
  };
}
