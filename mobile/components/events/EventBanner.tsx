import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import ScalePressable from '@/components/ScalePressable';
import { eventImage, type KouponlyEvent } from '@/lib/events';
import { eventDate } from './EventCard';
import { F } from '@/lib/theme';
import { Colors } from '@/constants/Colors';

/** The image and its accessible text form one tap target. */
export function EventBanner({ event, onPress, compact = false }: { event: KouponlyEvent; onPress: () => void; compact?: boolean }) {
  if (compact) return <ScalePressable accessibilityRole="button"
    accessibilityLabel={[event.title, eventDate(event.starts_at), event.location].filter(Boolean).join(', ')}
    onPress={onPress} style={s.textBanner}>
    <View style={s.pill}>
      <Text style={s.textTitle}>{event.title}</Text>
      <View style={s.metaPill}>
        <Text style={s.metaPillText}>{[event.location, eventDate(event.starts_at)].filter(Boolean).join(' · ')}</Text>
      </View>
    </View>
  </ScalePressable>;
  const image = eventImage(event.image_path);
  const vendor = event.vendor?.name?.trim();
  const location = event.location?.trim();
  const normalize = (value: string) => value.toLowerCase().replace(/[\s·,.-]+/g, '');
  const samePlace = !!vendor && !!location && normalize(vendor) === normalize(location);
  const metadata = [vendor, samePlace ? null : location, eventDate(event.starts_at)].filter(Boolean).join(' · ');
  return <ScalePressable accessibilityRole="button"
    accessibilityLabel={[event.title, metadata].filter(Boolean).join(', ')}
    onPress={onPress} style={s.banner}>
    {image ? <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover"
      cachePolicy="memory-disk" accessible={false}/> : <View style={[StyleSheet.absoluteFill, s.fallback]}/>}
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        <Defs><LinearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#101510" stopOpacity="0.04"/>
          <Stop offset="0.35" stopColor="#101510" stopOpacity="0.12"/>
          <Stop offset="1" stopColor="#101510" stopOpacity="0.88"/>
        </LinearGradient></Defs>
        <Rect width="100" height="100" fill="url(#shade)"/>
      </Svg>
    </View>
    <View pointerEvents="none" style={s.copy}>
      <Text numberOfLines={2} style={s.title}>{event.title}</Text>
      <View style={s.metaPill}><Text numberOfLines={2} style={s.metaPillText}>{metadata}</Text></View>
    </View>
  </ScalePressable>;
}
const s = StyleSheet.create({
  banner: { width: '100%', height: 240, borderRadius: 30, overflow: 'hidden', backgroundColor: '#294535', justifyContent: 'flex-end' },
  textBanner: { width: '100%', gap: 8 },
  pill: { backgroundColor: Colors.brandGreen, borderRadius: 24, paddingHorizontal: 16, paddingVertical: 12, gap: 3 },
  metaPill: { alignSelf: 'flex-start' },
  metaPillText: { color: '#FFFFFF', fontFamily: F.bodySemi, fontSize: 13, fontWeight: '700' },
  compactStatus: { color: '#fff', fontFamily: F.bodySemi, fontSize: 13 },
  textTitle: { color: '#fff', fontFamily: F.headingSemi, fontSize: 20, lineHeight: 25 },
  textDescription: { color: '#fff', fontFamily: F.body, fontSize: 16, lineHeight: 22 },
  fallback: { backgroundColor: '#294535' },
  copy: { paddingHorizontal: 18, paddingBottom: 17, gap: 5 },
  status: { alignSelf: 'flex-start', backgroundColor: '#18B852', color: '#0A0F0C', borderRadius: 20,
    paddingHorizontal: 10, paddingVertical: 4, fontFamily: F.bodySemi, fontSize: 12 },
  title: { color: '#fff', fontFamily: F.headingSemi, fontSize: 24, lineHeight: 29 },
  meta: { color: '#fff', fontFamily: F.body, fontSize: 13, lineHeight: 18 },
});
