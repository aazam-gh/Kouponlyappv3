import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { useIsFocused } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';

export const unreadNotificationKey = (userId: string) => ['notification-unread-count', userId] as const;

export function useUnreadNotificationCount() {
  const { user, loading } = useAuth();
  const userId = user?.id ?? '';
  const focused = useIsFocused();
  const { data, refetch } = useQuery({
    queryKey: unreadNotificationKey(userId),
    enabled: !loading && Boolean(userId),
    staleTime: 30_000,
    refetchInterval: focused ? 60_000 : false,
    queryFn: async () => {
      const { count, error } = await getSupabase().from('notifications')
        .select('id', { count: 'exact', head: true }).eq('user_id', userId).is('read_at', null);
      if (error) throw error;
      return count ?? 0;
    },
  });
  const refresh = useCallback(() => {
    if (!loading && userId) void refetch({ cancelRefetch: false });
  }, [loading, userId, refetch]);
  useEffect(() => {
    if (!focused) return;
    refresh();
    const received = Notifications.addNotificationReceivedListener(refresh);
    const resumed = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { received.remove(); resumed.remove(); };
  }, [focused, refresh]);
  return !loading && userId ? data ?? 0 : 0;
}
