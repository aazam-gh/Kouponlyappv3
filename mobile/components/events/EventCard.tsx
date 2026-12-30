import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import ScalePressable from '@/components/ScalePressable';
import { useAppTheme } from '@/context/AppThemeContext';
import { eventImage, type KouponlyEvent } from '@/lib/events';

export function eventDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Date to be confirmed' : new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Qatar', weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
  }).format(date);
}
export function EventCard({ event, onPress }: { event: KouponlyEvent; onPress: () => void }) {
  const { theme } = useAppTheme();
  const image = eventImage(event.image_path);
  return <ScalePressable accessibilityRole="button" accessibilityLabel={`${event.title}, ${eventDate(event.starts_at)}`} onPress={onPress}
    style={[s.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
    {image ? <Image source={{ uri: image }} style={s.image} contentFit="cover" cachePolicy="memory-disk" /> :
      <View style={[s.placeholder, { backgroundColor: theme.brand }]}>
        <Ionicons name="calendar-outline" size={30} color={theme.brandText}/>
        <Text style={[s.placeholderText, { color: theme.brandText }]}>Kouponly Events</Text>
      </View>}
    <View style={s.body}>
      {event.category ? <Text style={{ color: theme.mutedText }} numberOfLines={1}>{event.category}</Text> : null}
      <Text style={[s.title, { color: theme.text }]}>{event.title}</Text>
      {event.vendor?.name ? <View style={s.row}><Ionicons name="storefront-outline" size={16} color={theme.mutedText}/><Text style={[s.meta, { color: theme.mutedText }]}>{event.vendor.name}</Text></View> : null}
      <View style={s.badge}>
        <Text style={s.badgeText}>{[event.location, eventDate(event.starts_at)].filter(Boolean).join(' · ')}</Text>
      </View>
    </View>
  </ScalePressable>;
}
const s = StyleSheet.create({
  card: { borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  placeholder: { minHeight: 80, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 10 },
  placeholderText: { fontSize: 19, fontWeight: '700' },
  image: { width: '100%', height: 148 },
  body: { padding: 16, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { alignSelf: 'flex-start' },
  badgeText: { color: '#16823b', fontSize: 14, fontWeight: '700' },
  title: { fontSize: 20, fontWeight: '700' },
  meta: { fontSize: 14, flex: 1 },
});
