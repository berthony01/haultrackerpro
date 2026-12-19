import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import type { PlanTrial, TrialFamily } from '@/lib/planTrials';
export function usePlanTrials(){
 const {user}=useAuth(); const qc=useQueryClient();
 const q=useQuery({queryKey:['plan-trials',user?.id],enabled:!!user,staleTime:30000,queryFn:async():Promise<PlanTrial[]>=>{const {data,error}=await (supabase as any).rpc('get_my_plan_trials'); if(error) throw error; return Array.isArray(data)?data:[];}});
 const start=useMutation({mutationFn:async(family:TrialFamily)=>{const {data,error}=await (supabase as any).rpc('start_my_plan_trial',{_family:family}); if(error) throw error; return data as PlanTrial;},onSuccess:()=>{qc.invalidateQueries({queryKey:['plan-trials']});qc.invalidateQueries({queryKey:['recruiter_billing']});qc.invalidateQueries({queryKey:['agency-entitlement']});}});
 return {...q,trials:q.data??[],startTrial:start.mutateAsync,starting:start.isPending,startError:start.error as Error|null};
}
