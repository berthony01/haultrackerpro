import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export interface ParkingLocation {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  type: 'truck_stop' | 'rest_area' | 'warehouse' | 'street' | 'private';
  is_paid: boolean;
  overnight_allowed: boolean;
  truck_friendly: boolean;
  total_spots: number | null;
  created_by: string | null;
  created_at: string;
}

/**
 * Private saved spots only (Batch 1, Dec 18, 2026). This hook returns
 * only rows the signed-in driver created. There is no shared list, no
 * availability reports.
 */
export function useParkingLocations() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['my-parking-spots', user?.id],
    enabled: !!user?.id,
    queryFn: async (): Promise<ParkingLocation[]> => {
      const { data, error } = await supabase
        .from('parking_locations')
        .select('*')
        .eq('created_by', user!.id)
        .order('name', { ascending: true })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as ParkingLocation[];
    },
    staleTime: 60_000,
  });
}
