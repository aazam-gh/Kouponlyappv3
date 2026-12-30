import { queryOptions } from '@tanstack/react-query';
import { getSupabase } from '@/lib/supabase';
import type { KouponlyEvent } from '@/lib/events';
import { localEventsUrl, localEventRequest } from '@/lib/local-events';

export function attendedEventOptions(userId: string) {
  return queryOptions({
    queryKey: ['events', 'attended-history', userId] as const,
    queryFn: async (): Promise<KouponlyEvent[]> => {
      if (localEventsUrl) return localEventRequest('history');
      const { data, error } = await getSupabase().rpc('kouponly_my_attended_events');
      if (error) throw error;
      return (data ?? []) as KouponlyEvent[];
    },
    retry: false,
  });
}
