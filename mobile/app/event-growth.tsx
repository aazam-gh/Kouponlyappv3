import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Screen, safeGoBack } from '@/components/ui';
import ScalePressable from '@/components/ScalePressable';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';
import { eventQueries, earnedEventBadge } from '@/lib/events';
import { attendedEventOptions } from '@/lib/event-history';
import { EventCard } from '@/components/events/EventCard';
import { EventSocialProfiles } from '@/components/events/EventSocialProfiles';
import { StateSurface } from '@/components/StateSurface';
import { eventUserId, localEventsUrl, localPhotoUrl } from '@/lib/local-events';

function PrivatePhoto({ path }: { path: string }) {
  const image = useQuery({ queryKey: ['events', 'signed-photo', path], queryFn: async () => {
    const { data, error } = await getSupabase().storage.from('kouponly-event-photos').createSignedUrl(path, 300);
    if (error) throw error;
    return data.signedUrl;
  }, staleTime: 240_000, retry: false, enabled: !localEventsUrl });
  const uri = localEventsUrl ? localPhotoUrl(path) : image.data;
  return uri ? <Image source={{ uri }} style={s.photo} contentFit="cover" cachePolicy="none"/> : null;
}
export default function EventGrowth() {
  const { user } = useAuth();
  const participantId = eventUserId(user?.id);
  const { theme } = useAppTheme();
  const router = useRouter();
  const participation = useQuery({ ...eventQueries.participation(participantId ?? ''), enabled: !!participantId });
  const photos = useQuery({ ...eventQueries.photos(participantId ?? ''), enabled: !!participantId });
  const attended = (participation.data ?? []).filter(row => row.status === 'attended');
  const history = useQuery({ ...attendedEventOptions(participantId ?? ''), enabled: !!participantId });
  const categories = new Set((history.data ?? []).flatMap(event => event.category ? [event.category] : []));
  if (!participantId) return <Screen><StateSurface kind="not-found" title="Sign in to view your event journey"/></Screen>;
  return <Screen><ScrollView contentContainerStyle={s.content}>
    <ScalePressable accessibilityRole="button" onPress={() => safeGoBack()} style={[s.back, { borderColor: theme.border }]}><Text style={{ color: theme.text }}>Back</Text></ScalePressable>
    <Text accessibilityRole="header" style={[s.title, { color: theme.text }]}>Your Kouponly journey</Text>
    <Text style={{ color: theme.mutedText }}>Your events, experiences and memories.</Text>
    {participation.isPending ? <StateSurface kind="loading" compact/> : participation.isError ? <StateSurface kind="error" compact onRetry={() => void participation.refetch()}/> : <>
      <View style={s.stats}>
        {[['Events attended', attended.length], ['Categories explored', categories.size], ['Photos saved', photos.data?.length ?? 0]].map(([label, value]) =>
          <View key={String(label)} style={[s.stat, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <Text style={[s.title, { color: theme.brandText }]}>{value}</Text><Text style={{ color: theme.mutedText }}>{label}</Text>
          </View>)}
      </View>
      {attended.filter(row => earnedEventBadge(row, photos.data, row.event_id)).map(row =>
        <View key={row.event_id} style={[s.badge, { backgroundColor: theme.brandSoft }]}>
          <Text style={{ color: theme.text, fontWeight: '700' }}>✦ {history.data?.find(event => event.id === row.event_id)?.title ?? 'Event'} badge</Text>
        </View>)}
      {!attended.length ? <Text style={{ color: theme.mutedText }}>Attend an event to start your collection.</Text> : null}
      {history.isError ? <StateSurface kind="error" compact onRetry={() => void history.refetch()}/> : null}
      {attended.filter(row => row.reflection).map(row => <View key={row.event_id} style={[s.badge, { backgroundColor: theme.cardMuted }]}>
        <Text style={{ color: theme.text, fontWeight: '700' }}>{history.data?.find(event => event.id === row.event_id)?.title ?? 'Event reflection'}</Text>
        <Text style={{ color: theme.mutedText }}>{row.reflection?.startsWith('photo:') ? 'Photo reflection saved' : row.reflection}</Text>
      </View>)}
      {history.data?.map(event => event.published
        ? <EventCard key={event.id} event={event} onPress={() => router.push({ pathname: '/kouponly/event/[id]', params: { id: event.id } } as any)}/>
        : <Text key={event.id} style={{ color: theme.text }}>{event.title} · {event.category || 'Event'} · Archived</Text>)}
    </>}
    <Text accessibilityRole="header" style={[s.heading, { color: theme.text }]}>Your photos</Text>
    {photos.isError ? <StateSurface kind="error" compact onRetry={() => void photos.refetch()}/> : null}
    <View style={s.photos}>{photos.data?.map(photo => <PrivatePhoto key={photo.id} path={photo.storage_path}/>)}</View>
    {!localEventsUrl && <EventSocialProfiles />}
  </ScrollView></Screen>;
}
const s = StyleSheet.create({
  content: { padding: 20, paddingBottom: 50, gap: 16 },
  back: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 24, paddingHorizontal: 18, minHeight: 44, justifyContent: 'center' },
  title: { fontSize: 28, fontWeight: '700' },
  heading: { fontSize: 21, fontWeight: '700' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, borderWidth: 1, borderRadius: 18, padding: 12, gap: 4 },
  badge: { padding: 14, borderRadius: 18 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { width: 96, height: 96, borderRadius: 14 },
});
