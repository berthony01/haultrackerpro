import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import {
  deviceClass, newIdempotencyKey, sanitizeFeedbackPage, submitFeedback,
  type FeedbackClient,
} from '@/lib/feedback';

export function useFeedback() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const feedbackQuery = useQuery({
    queryKey: ['feedback_responses', user?.id],
    queryFn: async () => {
      if (!user) return [];
      const { data, error } = await supabase
        .from('feedback_responses')
        .select('id, user_id, response, category, loads_count, created_at')
        .eq('user_id', user.id);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user,
  });

  const submitMilestone = useMutation({
    mutationFn: async ({ response, loadsCount }: { response: string; loadsCount: number }) => {
      if (!user) throw new Error('Not authenticated');
      // Milestone answers go through the same server-validated path as the
      // feedback modal; "found a bug" is unified into the bug category so
      // it alerts like any other bug report.
      const category = response === 'found_bug' ? 'bug' : response;
      await submitFeedback(supabase as unknown as FeedbackClient, user.id, {
        category,
        message: response,
        source: { role: 'driver' },
        page: typeof window !== 'undefined'
          ? sanitizeFeedbackPage(window.location.pathname, window.location.search)
          : '/dashboard',
        appVersion: 'unknown',
        device: typeof navigator !== 'undefined'
          ? deviceClass(navigator.userAgent, navigator.maxTouchPoints ?? 0)
          : 'unknown',
        idempotencyKey: newIdempotencyKey(),
        loadsCount,
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['feedback_responses'] }),
  });

  return {
    responses: feedbackQuery.data ?? [],
    isLoading: feedbackQuery.isLoading,
    submitFeedback: submitMilestone,
  };
}
