import React from 'react';
import { FlatList, StyleSheet } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppHeader from '@/components/navigation/AppHeader';
import { EventCard } from '@/components/events/EventCard';
import { StateSurface } from '@/components/StateSurface';
import { useAppTheme } from '@/context/AppThemeContext';
import { eventQueries } from '@/lib/events';

export default function EventsScreen() {
  const { theme } = useAppTheme();
  const events = useQuery(eventQueries.list());
  return <SafeAreaView style={[s.root, { backgroundColor: theme.background }]} edges={['top']}>
    <AppHeader title="Events" onBackPress={() => router.back()} />
    {events.isPending ? <StateSurface kind="loading" /> : events.isError ? <StateSurface kind="error" onRetry={() => void events.refetch()} /> :
      <FlatList data={events.data ?? []} keyExtractor={event => event.id} contentContainerStyle={s.list}
        ListEmptyComponent={<StateSurface kind="empty" title="No upcoming events" />}
        renderItem={({ item }) => <EventCard event={item} onPress={() => router.push({ pathname: '/kouponly/event/[id]', params: { id: item.id } } as any)} />} />}
  </SafeAreaView>;
}

const s = StyleSheet.create({ root: { flex: 1 }, list: { padding: 16, gap: 12 } });
