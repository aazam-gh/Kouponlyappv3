import ScalePressable from '@/components/ScalePressable';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect, useIsFocused } from 'expo-router';
import * as Notifications from 'expo-notifications';
import React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppState, Linking, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import AppHeader from '@/components/navigation/AppHeader';
import { StateSurface } from '@/components/StateSurface';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';
import { F, useAppTheme } from '@/lib/theme';
import { useAppLocale } from '@/context/LocaleContext';
import { safeWebUrl } from '@/lib/vendor-links';
import { unreadNotificationKey } from '@/lib/notificationUnread';

type NotificationRow = {
  id: string;
  title: string;
  body: string;
  kind: string;
  data: { buttonLabel?: string; buttonUrl?: string; vendorId?: string } | null;
  read_at: string | null;
  created_at: string;
};

export default function NotificationsRoute() {
  const { colors: C } = useAppTheme();
  const styles = React.useMemo(() => makeStyles(C), [C]);
  const { user, loading: authLoading } = useAuth();
  const { t } = useTranslation();
  const { isRTL } = useAppLocale();
  const client = useQueryClient();
  const focused = useIsFocused();
  const userId = user?.id ?? '';
  const owner = React.useRef(userId);
  owner.current = userId;
  const queryKey = React.useMemo(() => ['notifications', userId] as const, [userId]);
  const inbox = useQuery({
    queryKey,
    enabled: !authLoading && Boolean(userId),
    staleTime: 30_000,
    refetchOnMount: true,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('notifications')
        .select('id,title,body,kind,data,read_at,created_at')
        .eq('user_id', userId).order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      return (data ?? []) as NotificationRow[];
    },
  });
  const rows = userId && !authLoading ? inbox.data ?? [] : [];
  const attemptedReads = React.useRef(new Set<string>());
  React.useEffect(() => {
    if (!focused || !userId) {
      attemptedReads.current.clear();
      return;
    }
    const ids = (inbox.data ?? []).filter(row => !row.read_at && !attemptedReads.current.has(row.id)).map(row => row.id);
    if (!ids.length) return;
    ids.forEach(id => attemptedReads.current.add(id));
    void (async () => {
      try {
        const { data: readAt, error } = await getSupabase().rpc('mark_notifications_read', { p_ids: ids });
        if (error) throw error;
        const readIds = new Set(ids);
        client.setQueryData<NotificationRow[]>(queryKey, previous => previous?.map(row => readIds.has(row.id) ? { ...row, read_at: readAt } : row));
        void client.invalidateQueries({ queryKey: unreadNotificationKey(userId), exact: true });
      } catch (error) {
        console.warn('Could not mark notifications as read', error);
      }
    })();
  }, [focused, userId, inbox.data, client, queryKey]);
  const [actionError, setActionError] = React.useState<{ userId: string; message: string }>();
  const reportError = (error: unknown) => {
    if (owner.current === userId) setActionError({ userId, message: error instanceof Error ? error.message : t('state_error_message') });
  };
  const message = (actionError?.userId === userId && actionError.message)
    || (inbox.isError ? inbox.error.message || t('state_error_message') : '');
  const [clearing, setClearing] = React.useState<{ userId: string; ids: string[] }>();
  const clearingIds = clearing?.userId === userId ? clearing.ids : [];
  const clearingAll = clearingIds.includes('*');

  const refetch = inbox.refetch;
  const refresh = React.useCallback(() => {
    if (userId && !authLoading) void refetch({ cancelRefetch: false });
  }, [userId, authLoading, refetch]);
  useFocusEffect(React.useCallback(() => {
    const cached = client.getQueryState(queryKey);
    if (cached && (cached.isInvalidated || (cached.dataUpdatedAt > 0 && Date.now() - cached.dataUpdatedAt >= 30_000))) refresh();
  }, [authLoading, client, queryKey, refresh, userId]));
  React.useEffect(() => {
    const received = Notifications.addNotificationReceivedListener(refresh);
    const resumed = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { received.remove(); resumed.remove(); };
  }, [refresh]);

  const clearNotifications = async (id: string) => {
    if (!userId || clearingIds.length || !rows.length) return;
    setClearing({ userId, ids: [id] });
    try {
      let request = getSupabase().from('notifications').delete().eq('user_id', userId);
      if (id !== '*') request = request.eq('id', id);
      const { error } = await request;
      if (error) throw error;
      // An older inbox response may still contain deleted rows.
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData<NotificationRow[]>(queryKey, previous => id === '*' ? [] : previous?.filter(row => row.id !== id));
      void client.invalidateQueries({ queryKey: unreadNotificationKey(userId), exact: true });
      if (owner.current === userId) setActionError(undefined);
    } catch (error) {
      reportError(error);
    } finally {
      setClearing(current => current?.userId === userId ? undefined : current);
    }
  };

  const renderItem = ({ item }: { item: NotificationRow }) => {
    const date = new Date(item.created_at).toLocaleString('en-QA', {
      day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
    });
    return (
      <View style={[styles.card, isRTL && styles.rowReverse]}>
        <View style={[styles.icon, { backgroundColor: '#FFFFFF', borderColor: C.line }]}>
          <Ionicons name="notifications-outline" size={20} color="#0A0F0C" />
        </View>
        <View style={styles.copy}>
          <View style={[styles.titleRow, isRTL && styles.rowReverse]}>
            <Text style={[styles.title, { color: C.ink, textAlign: isRTL ? 'right' : 'left' }]}>{item.title}</Text>
            {!item.read_at ? <View style={[styles.unreadDot, { backgroundColor: C.lime }]} /> : null}
          </View>
          <Text style={[styles.body, { color: C.muted, textAlign: isRTL ? 'right' : 'left' }]}>{item.body}</Text>
          {item.kind === 'prelaunch_welcome' && safeWebUrl(item.data?.buttonUrl) ? <ScalePressable accessibilityRole="link" onPress={() => { const url = safeWebUrl(item.data?.buttonUrl); if (url) void Linking.openURL(url).catch(() => reportError(new Error('Unable to open the website.'))); }}><Text style={{ color: C.lime }}>{item.data?.buttonLabel || 'Visit Kouponly'}</Text></ScalePressable> : null}
          {item.kind === 'admin_broadcast' && typeof item.data?.vendorId === 'string' && /^[A-Za-z0-9_-]{1,160}$/.test(item.data.vendorId) ? <ScalePressable accessibilityRole="link" onPress={() => router.push({ pathname: '/kouponly/vendor/[id]', params: { id: item.data!.vendorId! } } as any)}><Text style={{ color: C.lime }}>View vendor</Text></ScalePressable> : null}
          <View style={[styles.footer, isRTL && styles.rowReverse]}>
            <Text style={[styles.date, { color: C.muted, textAlign: isRTL ? 'right' : 'left' }]}>{date}</Text>
            <ScalePressable accessibilityRole="button" accessibilityLabel={t('clear')} disabled={clearingIds.length > 0} onPress={() => void clearNotifications(item.id)}>
              <Text style={[styles.clear, { color: C.muted }]}>{t('clear')}</Text>
            </ScalePressable>
          </View>
        </View>
      </View>
    );
  };

  const pending = authLoading || (Boolean(userId) && inbox.isPending);
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: C.lime }]} edges={['top']}>
      <AppHeader title={t('notifications_title')} onBackPress={() => router.back()}
        titleStyle={{ color: '#FFFFFF' }} backIconColor="#0A0F0C"
        backButtonStyle={{ backgroundColor: '#FFFFFF', borderColor: '#0A0F0C' }} trailing={!pending && rows.length > 0 ? (
        <ScalePressable accessibilityRole="button" accessibilityLabel={t('clear')} disabled={clearingAll || clearingIds.length > 0} onPress={() => void clearNotifications('*')}>
          <Text style={[styles.clearAll, { color: '#FFFFFF' }]}>{t('clear')}</Text>
        </ScalePressable>
      ) : null} />
      <View style={[styles.root, { backgroundColor: C.paper }]}>
      {pending ? <StateSurface kind="loading" /> : message && rows.length === 0 ? (
        <StateSurface kind="error" message={message} onRetry={refresh} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={row => row.id}
          renderItem={renderItem}
          contentContainerStyle={[styles.list, rows.length === 0 && { flexGrow: 1 }]}
          ListHeaderComponent={message ? <Text style={[styles.error, { color: C.muted }]}>{message}</Text> : undefined}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={inbox.isRefetching} onRefresh={refresh} tintColor={C.lime} />}
          ListEmptyComponent={<StateSurface kind="empty" title={t('notifications_empty')} hideMessage />}
        />
      )}
      </View>
    </SafeAreaView>
  );
}

const makeStyles = (C: ReturnType<typeof useAppTheme>['colors']) => StyleSheet.create({
  root: { flex: 1 },
  list: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 36 },
  card: { flexDirection: 'row', gap: 14, paddingVertical: 18, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: C.line },
  rowReverse: { flexDirection: 'row-reverse' },
  icon: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 6 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { flex: 1, fontSize: 15, fontFamily: F.bodySemi, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20, fontFamily: F.body },
  date: { fontSize: 12, fontFamily: F.body },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  clear: { fontSize: 12, fontFamily: F.bodySemi, fontWeight: '700', paddingVertical: 4 },
  clearAll: { fontSize: 14, fontFamily: F.bodySemi, fontWeight: '700', paddingVertical: 8 },
  error: { fontSize: 13, fontFamily: F.body, paddingBottom: 12 },
  unreadDot: { width: 8, height: 8, borderRadius: 4 },
});
