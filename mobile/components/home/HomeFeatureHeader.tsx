import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { usePostHog } from 'posthog-react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import ScalePressable from '@/components/ScalePressable';
import { eventImage, eventQueries } from '@/lib/events';
import { eventDate } from '@/components/events/EventCard';
import { useUnreadNotificationCount } from '@/lib/notificationUnread';
import { F } from '@/lib/theme';
import Animated from 'react-native-reanimated';
import { useActionAnimation } from '@/lib/useActionAnimation';

export const HOME_FEATURE_HEADER_HEIGHT = 174;

export default function HomeFeatureHeader() {
  const router = useRouter();
  const posthog = usePostHog();
  const events = useQuery(eventQueries.list());
  const unread = useUnreadNotificationCount();
  const [cardWidth, setCardWidth] = React.useState(0);
  const carousel = React.useRef<ScrollView>(null);
  const page = React.useRef(0);
  const dragging = React.useRef(false);
  const count = events.data?.length ?? 0;
  const [interaction, setInteraction] = React.useState(0);
  React.useEffect(() => {
    page.current = 0;
    carousel.current?.scrollTo({ x: 0, animated: false });
  }, [cardWidth, count]);
  React.useEffect(() => {
    if (count < 2 || cardWidth <= 0) return;
    const timer = setInterval(() => {
      if (dragging.current) return;
      if (page.current >= count) {
        page.current = 0;
        carousel.current?.scrollTo({ x: 0, animated: false });
      }
      page.current = Math.min(page.current + 1, count);
      carousel.current?.scrollTo({ x: page.current * cardWidth, animated: true });
    }, 3000);
    return () => clearInterval(timer);
  }, [count, cardWidth, interaction]);
  const actions = [
    { icon: 'notifications-outline' as const, label: `Notifications${unread ? ` (${unread})` : ''}`, path: '/notifications' },
    { icon: 'bookmark-outline' as const, label: 'Saved', path: '/kouponly/saved' },
  ];
  return <View style={s.container}>
    <View style={s.feature} onLayout={event => setCardWidth(event.nativeEvent.layout.width)}>
      {events.data?.length && cardWidth > 0 ? <ScrollView ref={carousel} horizontal pagingEnabled showsHorizontalScrollIndicator={false}
        onScrollBeginDrag={() => { dragging.current = true; setInteraction(value => value + 1); }}
        onScrollEndDrag={() => { dragging.current = false; setInteraction(value => value + 1); }}
        onMomentumScrollEnd={event => {
          const index = Math.round(event.nativeEvent.contentOffset.x / cardWidth);
          if (index >= count) {
            page.current = 0;
            carousel.current?.scrollTo({ x: 0, animated: false });
          } else page.current = Math.max(0, index);
        }}>
        {(count > 1 ? [...events.data, events.data[0]] : events.data).map((event, index) => {
          const image = eventImage(event.image_path);
          return <ScalePressable key={`${event.id}-${index}`} accessibilityLabel={`${event.title}, ${eventDate(event.starts_at)}`}
            style={[s.card, { width: cardWidth }]} onPress={() => {
              try { posthog?.capture('event_opened', { event_id: event.id }); } catch {}
              router.push({ pathname: '/kouponly/event/[id]', params: { id: event.id } } as any);
            }}>
            {image ? <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk" /> : null}
            <View pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
                <Defs><LinearGradient id="headerShade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#10251A" stopOpacity="0.12"/><Stop offset="1" stopColor="#10251A" stopOpacity="0.94"/></LinearGradient></Defs>
                <Rect width="100" height="100" fill="url(#headerShade)" />
              </Svg>
            </View>
            <View style={s.copy} pointerEvents="none">
              <Text numberOfLines={2} style={s.title}>{event.title}</Text>
              <Text numberOfLines={1} style={s.meta}>{eventDate(event.starts_at)}</Text>
            </View>
          </ScalePressable>;
        })}
      </ScrollView> : <ScalePressable style={s.card} onPress={() => router.push('/kouponly/events' as any)} accessibilityLabel="Explore events">
        <View style={s.copy}><Text style={s.title}>Explore events</Text></View>
      </ScalePressable>}
      <View pointerEvents="none" style={s.fixedLabel}><Text style={s.eyebrow}>EVENTS</Text></View>
    </View>
    <View style={s.actions}>
      {actions.map((action, index) => <HeaderAction key={action.path} action={action} bell={index === 0} unread={index === 0 ? unread : 0} />)}
      <View style={s.searchSlot} />
    </View>
  </View>;
}

function HeaderAction({ action, bell, unread }: { action: { icon: keyof typeof Ionicons.glyphMap; label: string; path: string }; bell: boolean; unread: number }) {
  const router = useRouter();
  const animation = useActionAnimation(bell ? 'bell' : 'saved');
  return <ScalePressable accessibilityLabel={action.label} pressedScale={0.92} style={s.circle} onPress={() => {
    animation.animate();
    setTimeout(() => router.push(action.path as any), 180);
  }}>
    <Animated.View style={animation.style}><Ionicons name={action.icon} size={22} color="#0A0F0C" /></Animated.View>
    {unread > 0 ? <View style={s.badge} pointerEvents="none"><Text allowFontScaling={false} style={s.badgeText}>{unread > 99 ? '99+' : unread}</Text></View> : null}
  </ScalePressable>;
}

const s = StyleSheet.create({
  container: { height: HOME_FEATURE_HEADER_HEIGHT, flexDirection: 'row', paddingRight: 14, paddingTop: 10, marginBottom: 8, gap: 12 },
  feature: { flex: 1, borderTopRightRadius: 24, borderBottomRightRadius: 24, overflow: 'hidden', backgroundColor: '#294535' },
  card: { flex: 1, height: '100%', overflow: 'hidden', backgroundColor: '#294535', justifyContent: 'flex-end' },
  copy: { padding: 14, gap: 3 },
  eyebrow: { color: '#8CF3A9', fontFamily: F.bodySemi, fontSize: 11, letterSpacing: 1 },
  fixedLabel: { position: 'absolute', top: 14, left: 14 },
  title: { color: '#FFFFFF', fontFamily: F.headingSemi, fontSize: 21, lineHeight: 25 },
  meta: { color: '#FFFFFF', fontFamily: F.body, fontSize: 12 },
  actions: { justifyContent: 'space-between' },
  searchSlot: { width: 44, height: 44 },
  circle: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, borderColor: '#000000', backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -3, right: -4, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 3, backgroundColor: '#D92323', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
});
