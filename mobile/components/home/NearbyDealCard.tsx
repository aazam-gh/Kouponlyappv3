import { StyleSheet, Text, View } from 'react-native';
import { MapPin, ChevronRight } from 'lucide-react-native';
import ScalePressable from '@/components/ScalePressable';
import { RemoteImage } from '@/components/RemoteImage';
import { useAppTheme } from '@/context/AppThemeContext';
import { triggerSubtleHaptic } from '@/utils/haptics';
import { prepareVendorDetail } from '@/utils/vendorQueries';
import Animated, { FadeInUp, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useMotionPreferences } from '@/lib/theme';

export default function NearbyDealCard({ width, id, name, image, logo, distance, offer, onPress, index = 0 }: {
  width: number; id: string; name: string; image?: string; logo?: string; distance: string; offer?: string; onPress: () => void; index?: number;
}) {
  const { theme } = useAppTheme();
  const { reduceMotion } = useMotionPreferences();
  const badgeScale = useSharedValue(1);
  const badgeStyle = useAnimatedStyle(() => ({ transform: [{ scale: badgeScale.get() }] }));
  return <Animated.View entering={reduceMotion ? undefined : FadeInUp.duration(280).delay(Math.min(index, 4) * 60)}>
    <ScalePressable accessibilityRole="button" accessibilityLabel={[name, offer, distance].filter(Boolean).join(', ')}
    style={[s.card, { width, backgroundColor: theme.card }]} onPressIn={() => {
      prepareVendorDetail(id, { name, image, logo });
      if (!reduceMotion) badgeScale.set(withTiming(1.08, { duration: 120 }));
    }} onPressOut={() => { badgeScale.set(withTiming(1, { duration: reduceMotion ? 0 : 160 })); }}
    onPress={() => { triggerSubtleHaptic(); onPress(); }}>
    <View style={[s.photo, { backgroundColor: theme.cardMuted }]}>
      {image ? <RemoteImage source={{ uri: image }} style={StyleSheet.absoluteFill} imageStyle={s.image} contentFit="cover" /> : null}
      {offer ? <Animated.View style={[s.offer, badgeStyle]}><Text style={s.offerText} numberOfLines={1}>{offer}</Text></Animated.View> : null}
      <View style={s.distance}><MapPin size={13} color="#000000"/><Text style={s.distanceText}>{distance}</Text></View>
    </View>
    <View style={s.details}>
      <View style={[s.logo, { borderColor: theme.border, backgroundColor: theme.card }]}>
        {logo ? <RemoteImage source={{ uri: logo }} style={s.image} contentFit="contain" /> : <MapPin size={22} color={theme.brand} />}
      </View>
      <View style={s.copy}><Text numberOfLines={1} style={[s.name, { color: theme.text }]}>{name}</Text>
        <Text style={{ color: theme.mutedText, fontSize: 13 }}>View offer</Text></View>
      <ChevronRight size={19} color={theme.mutedText} />
    </View>
    </ScalePressable>
  </Animated.View>;
}
const s = StyleSheet.create({
  card: { borderWidth: 1, borderColor: 'rgba(0,0,0,0.55)', borderTopWidth: 0, borderBottomLeftRadius: 20, borderBottomRightRadius: 20, overflow: 'hidden' },
  photo: { height: 140, overflow: 'hidden' }, image: { width: '100%', height: '100%' },
  offer: { position: 'absolute', top: 10, left: 10, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6, maxWidth: '54%', backgroundColor: '#000000' },
  offerText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  distance: { position: 'absolute', top: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF', paddingHorizontal: 8, paddingVertical: 6, borderRadius: 16 },
  distanceText: { color: '#000000', fontSize: 12, fontWeight: '600' },
  details: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 14, paddingTop: 4 },
  logo: { width: 44, height: 44, borderRadius: 12, borderWidth: 1, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 }, name: { fontSize: 18, fontWeight: '700' },
});
