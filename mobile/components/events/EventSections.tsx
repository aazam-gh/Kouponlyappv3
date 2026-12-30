import React, { useRef } from 'react';
import { FlatList, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { usePostHog } from 'posthog-react-native';
import { useRouter } from 'expo-router';
import { useAppTheme } from '@/context/AppThemeContext';
import { eventQueries } from '@/lib/events';
import { EventBanner } from './EventBanner';
import { HOME_HORIZONTAL_GUTTER } from '@/components/home/layout';
import { F } from '@/lib/theme';

export function HomeEvents() {
  const { width } = useWindowDimensions();
  const bannerWidth = Math.max(0, width - HOME_HORIZONTAL_GUTTER * 2);
  const router = useRouter();
  const events = useQuery(eventQueries.list());
  const posthog = usePostHog();
  const seen = useRef(new Set<string>());
  const onViewable = useRef(({ viewableItems }: { viewableItems: Array<{ item: unknown }> }) => {
    for (const item of viewableItems) {
      const id = (item.item as { id: string }).id;
      if (!seen.current.has(id)) {
        seen.current.add(id);
        try { posthog?.capture('event_discovery_impression', { event_id: id }); } catch {}
      }
    }
  }).current;
  if (!events.data?.length) return null;
  return <View style={s.home}>
    <FlatList horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.carousel}
      data={events.data} keyExtractor={event => event.id} onViewableItemsChanged={onViewable}
      snapToInterval={bannerWidth + HOME_HORIZONTAL_GUTTER} decelerationRate="fast"
      viewabilityConfig={{ itemVisiblePercentThreshold: 50 }}
      renderItem={({ item: event }) => <View style={{ width: bannerWidth }}><EventBanner event={event} onPress={() => {
        try { posthog?.capture('event_vendor_opened', { event_id: event.id }); } catch {}
        router.push({ pathname: '/kouponly/vendor/[id]', params: { id: event.vendor_id, eventId: event.id } } as any);
      }}/></View>}/>
  </View>;
}
export function VendorEvents({ vendorId, selectedEventId }: { vendorId: string; selectedEventId?: string }) {
  const { theme } = useAppTheme();
  const router = useRouter();
  const events = useQuery(eventQueries.list(vendorId));
  if (!events.data?.length) return null;
  return <View style={s.vendor}>
    <Text accessibilityRole="header" style={[s.heading, { color: theme.text }]}>Events</Text>
    {[...events.data].sort((a, b) => Number(b.id === selectedEventId) - Number(a.id === selectedEventId)).map(event => <EventBanner key={event.id} compact event={event} onPress={() =>
      router.push({ pathname: '/kouponly/event/[id]', params: { id: event.id } } as any)
    }/>)}
  </View>;
}
const s = StyleSheet.create({
  home: { paddingVertical: 12 },
  heading: { fontSize: 23, fontFamily: F.headingSemi },
  carousel: { gap: HOME_HORIZONTAL_GUTTER, paddingHorizontal: HOME_HORIZONTAL_GUTTER },
  vendor: { gap: 12, paddingVertical: 12 },
});
