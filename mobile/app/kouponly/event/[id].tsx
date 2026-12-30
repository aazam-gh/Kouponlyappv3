import React, { useEffect, useState } from 'react';
import { usePostHog } from 'posthog-react-native';
import { Alert, Linking, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Ionicons from '@expo/vector-icons/Ionicons';
import ScalePressable from '@/components/ScalePressable';
import { StateSurface } from '@/components/StateSurface';
import { AccessiblePressable, Screen, safeGoBack } from '@/components/ui';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/lib/auth';
import { eventImage, eventQueries, getEventTiming, checkInEvent, getVenueCheckInLocation, uploadEventPhoto, saveEventReflection, markEventShared, earnedEventBadge } from '@/lib/events';
import { eventDate } from '@/components/events/EventCard';
import { F } from '@/lib/theme';
import { Colors } from '@/constants/Colors';
import { safeWebUrl } from '@/lib/vendor-links';
import { eventUserId, localEventsUrl } from '@/lib/local-events';

export default function EventDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const posthog = usePostHog();
  useEffect(() => { if (id) { try { posthog?.capture('event_opened', { event_id: id }); } catch {} } }, [id, posthog]);
  const { user } = useAuth();
  const participantId = eventUserId(user?.id);
  const router = useRouter();
  const client = useQueryClient();
  const event = useQuery(eventQueries.detail(String(id ?? '')));
  const participation = useQuery({ ...eventQueries.participation(participantId ?? ''), enabled: !!participantId, refetchOnMount: 'always', refetchInterval: localEventsUrl ? 5000 : false });
  const record = participation.data?.find(row => row.event_id === id);
  const status = record?.status;
  const photos = useQuery({ ...eventQueries.photos(participantId ?? ''), enabled: !!participantId, refetchOnMount: 'always', refetchInterval: localEventsUrl ? 5000 : false });
  const badgeEarned = earnedEventBadge(record, photos.data, String(id));
  const [busy, setBusy] = useState(false);
  const [locationReady, setLocationReady] = useState(false);
  const [locationMessage, setLocationMessage] = useState('Check your location to enable attendance.');
  const [locating, setLocating] = useState(false);
  useEffect(() => {
    if (!locationReady) return;
    const timer = setTimeout(() => {
      setLocationReady(false);
      setLocationMessage('Check your location again to enable attendance.');
    }, 30000);
    return () => clearTimeout(timer);
  }, [locationReady, id]);
  const savedReflection = participation.data?.find(row => row.event_id === id)?.reflection ?? '';
  const refresh = () => client.invalidateQueries({ queryKey: ['events'] });
  const run = async (action: () => Promise<unknown>, analytics?: string) => {
    if (!participantId) {
      router.push({ pathname: '/kouponly/onboarding', params: { flow: 'login' } } as any);
      return;
    }
    setBusy(true);
    try { const result = await action(); if (analytics && result !== false) { try { posthog?.capture(analytics, { event_id: id }); } catch {} } await refresh(); }
    catch (error) { Alert.alert('Unable to update event', error instanceof Error ? error.message : 'Please try again.'); }
    finally { setBusy(false); }
  };
  if (event.isPending) return <Screen><StateSurface kind="loading"/></Screen>;
  if (event.isError) return <Screen><StateSurface kind="error" onRetry={() => void event.refetch()}/></Screen>;
  if (!event.data) return <Screen><StateSurface kind="not-found" title="Event unavailable"/></Screen>;
  const row = event.data;
  const timing = getEventTiming(row.starts_at, row.ends_at);
  const website = safeWebUrl(row.link ?? undefined);
  const action = (label: string, icon: keyof typeof Ionicons.glyphMap, onPress: () => void, primary = false) =>
    <ScalePressable accessibilityRole="button" disabled={busy} onPress={onPress} style={[s.action, { borderColor: theme.border, backgroundColor: primary ? Colors.brandGreen : theme.card, opacity: busy ? 0.6 : 1 }]}>
      <Ionicons name={icon} size={19} color={primary ? theme.onActionSolid : theme.text}/>
      <Text style={{ color: primary ? theme.onActionSolid : theme.text, fontWeight: '700' }}>{label}</Text>
    </ScalePressable>;
  const verifyLocation = async () => {
    setLocating(true);
    try {
      await getVenueCheckInLocation(row, true);
      setLocationReady(true);
      setLocationMessage('Location verified near the venue.');
    } catch (error) {
      setLocationReady(false);
      setLocationMessage(error instanceof Error ? error.message : 'Could not verify your location.');
    } finally { setLocating(false); }
  };
  const image = eventImage(row.image_path);
  return <View style={[s.screen, { backgroundColor: theme.background }]}>
    <ScrollView showsVerticalScrollIndicator={false} contentInsetAdjustmentBehavior="never" contentContainerStyle={s.scrollContent}>
      <View style={[s.hero, { height: 250 + insets.top }]}>
        {image ? <Image source={{ uri: image }} style={StyleSheet.absoluteFill} contentFit="cover" cachePolicy="memory-disk"/> : null}
        <View pointerEvents="box-none" style={[s.topbar, { top: insets.top + (Platform.OS === 'android' ? 48 : 10) }]}>
          <AccessiblePressable accessibilityLabel="Go back" onPress={() => safeGoBack()} style={s.back}>
            <Ionicons name="arrow-back" size={24} color={Colors.themes.light.text}/>
          </AccessiblePressable>
        </View>
      </View>
      <View style={s.content}>
        <Text accessibilityRole="header" style={[s.title, { color: theme.text }]}>{row.title}</Text>
        <View style={[s.infoCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={s.metaPill}>
            <Text style={s.cardText}>{[row.location, eventDate(row.starts_at) + ' · Qatar time'].filter(Boolean).join(' · ')}</Text>
          </View>
          {row.description ? <Text style={[s.description, { color: theme.text }]}>{row.description}</Text> : null}
        </View>
    <View style={s.actions}>
    {website ? action('Event website', 'open-outline', () => void Linking.openURL(website).catch(() => Alert.alert('Unable to open event website'))) : null}
    {participantId && participation.isError ? <Text style={{ color: theme.mutedText }} onPress={() => void participation.refetch()}>Could not load your attendance. Tap to retry.</Text> : null}
    {status !== 'attended' && (!participantId || participation.isSuccess) ? (
      timing === 'live'
        ? <View style={{ gap: 10 }}>
            {locationReady
              ? action('Yeah, I came to the venue', 'checkmark-circle-outline', () => void run(async () => {
                  try { await checkInEvent(row); } catch (error) { setLocationReady(false); throw error; }
                }), true)
              : action(locating ? 'Checking location…' : 'Check my location', 'navigate-outline', () => { if (!locating) void verifyLocation(); })}
            <Text style={{ color: theme.mutedText }}>{locationMessage}</Text>
          </View>
        : <View style={[s.action, { backgroundColor: theme.cardMuted, borderColor: theme.border }]}>
            <Ionicons name="checkmark-circle-outline" size={19} color={theme.mutedText}/>
            <Text style={{ color: theme.mutedText }}>Attendance opens when the event is live</Text>
          </View>
    ) : null}
    {status === 'attended' ? <>
      <View style={[s.action, { borderColor: theme.border, backgroundColor: theme.cardMuted }]}>
        <Ionicons name="checkmark-circle-outline" size={19} color={theme.brandText}/>
        <Text style={{ color: theme.brandText, fontWeight: '700' }}>Attendance recorded</Text>
      </View>
      {action(savedReflection ? 'Reflection saved' : 'Save reflection', 'save-outline', () => {
        if (savedReflection) return;
        void run(async () => {
          const path = await uploadEventPhoto(participantId!, row.id);
          if (path) await saveEventReflection(row.id, 'photo:' + path);
        });
      })}
      {action(photos.data?.some(photo => photo.event_id === row.id) ? 'Add another event photo' : 'Add event photo', 'images-outline', () => void run(() => uploadEventPhoto(participantId!, row.id), 'event_photo_uploaded'))}
      {action(record?.shared_at ? 'Event shared' : 'Share event', 'share-social-outline', () => void run(async () => {
        const result = await Share.share({ message: `${row.title} · Kouponly Events\n${row.location ?? ''}\nhttps://kouponly.in/vendor/${encodeURIComponent(row.vendor_id)}` });
        if (result.action === Share.sharedAction) {
          await markEventShared(row.id);
          try { posthog?.capture('event_shared', { event_id: id }); } catch {}
        }
      }))}
      {badgeEarned ? <View style={[s.action, { backgroundColor: Colors.brandGreen, borderColor: Colors.brandGreen }]}>
        <Ionicons name="ribbon-outline" size={22} color={theme.onActionSolid}/>
        <Text style={{ color: theme.onActionSolid, fontWeight: '700', flex: 1 }}>Badge earned · {row.title}</Text>
      </View> : null}
    </> : null}
    </View>
      </View>
    </ScrollView>
  </View>;
}
const s = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { paddingBottom: 48 },
  hero: { backgroundColor: '#294535' },
  topbar: { position: 'absolute', left: 16, right: 16, alignItems: 'flex-start' },
  content: { padding: 20, gap: 16 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, backgroundColor: '#f4f4ef', borderColor: '#cccccc', alignSelf: 'flex-start' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { flex: 1, fontFamily: F.headingSemi, fontSize: 25, lineHeight: 31 },
  infoCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 22, padding: 18, gap: 12 },
  metaPill: { alignSelf: 'flex-start' },
  cardStatus: { color: Colors.themes.light.text, fontFamily: F.bodySemi, fontSize: 17 },
  cardText: { color: '#16823b', fontFamily: F.bodySemi, fontSize: 16, fontWeight: '700' },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { gap: 12 },
  description: { fontSize: 16, lineHeight: 24 },
  action: { minHeight: 48, borderRadius: 24, borderWidth: 1, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'stretch' },
});
