import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import { queryOptions } from '@tanstack/react-query';
import { getPublicSupabase, getSupabase } from '@/lib/supabase';
import { safeWebUrl } from '@/lib/vendor-links';
import { localEventsUrl, localEventRequest, localEventPost } from '@/lib/local-events';
import { getEventTiming } from '@/lib/event-timing';
import { distanceBetweenKm } from '@/lib/vendor-distance';
export { getEventTiming } from '@/lib/event-timing';

export type KouponlyEvent = {
  id: string; vendor_id: string; title: string; description: string | null;
  location: string | null; category: string | null; starts_at: string; ends_at: string | null;
  venue_latitude?: number | null; venue_longitude?: number | null;
  image_path: string | null; published: boolean; link?: string | null; vendor?: { name: string } | null;
};
export type EventParticipation = { event_id: string; user_id: string; status: 'registered' | 'attended'; attended_at: string | null; reflection?: string | null; shared_at?: string | null };
export type EventPhoto = { id: string; event_id: string; storage_path: string; created_at: string };
const fields = 'venue_latitude,venue_longitude,id,vendor_id,title,description,location,category,starts_at,ends_at,image_path,published,link:payload->>link,vendor:kouponly_vendors!vendor_id(name)';

export function eventWindow(now = new Date()) {
  const qatarDay = new Date(now.getTime() + 3 * 60 * 60 * 1000);
  qatarDay.setUTCHours(0, 0, 0, 0);
  return { start: now.toISOString(), end: new Date(qatarDay.getTime() + 8 * 86400000 - 3 * 60 * 60 * 1000).toISOString() };
}
export function eventImage(path?: string | null) {
  if (!path) return undefined;
  if (localEventsUrl && path.startsWith('/')) return localEventsUrl + path;
  const url = safeWebUrl(path);
  if (url) return url;
  return getPublicSupabase().storage.from('kouponly-public-media').getPublicUrl(path).data.publicUrl;
}
async function listEvents(vendorId?: string): Promise<KouponlyEvent[]> {
  const window = eventWindow();
  if (localEventsUrl) {
    const events = await localEventRequest<KouponlyEvent[]>('public/events' + (vendorId ? '?vendor=' + encodeURIComponent(vendorId) : ''));
    return events.filter(event => event.starts_at < window.end && (event.ends_at
      ? event.ends_at > window.start : getEventTiming(event.starts_at, null) !== 'ended')).slice(0, 30);
  }
  let query = getPublicSupabase().from('kouponly_events').select(fields)
    .eq('published', true).not('vendor_id', 'is', null).not('starts_at', 'is', null)
    .or(`ends_at.gt.${window.start},and(ends_at.is.null,starts_at.gte.${new Date(new Date(window.start).getTime() + 3 * 3600000).toISOString().slice(0, 10)}T00:00:00+03:00)`)
    .lt('starts_at', window.end)
    .order('starts_at').limit(30);
  if (vendorId) query = query.eq('vendor_id', vendorId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as unknown as KouponlyEvent[];
}
export const eventQueries = {
  list: (vendorId?: string) => queryOptions({ queryKey: ['events', 'list', vendorId ?? 'all'] as const, queryFn: () => listEvents(vendorId),
    staleTime: localEventsUrl ? 0 : 30_000, refetchOnMount: localEventsUrl ? 'always' as const : true, refetchInterval: 60_000, retry: false }),
  detail: (id: string) => queryOptions({ queryKey: ['events', 'detail', id] as const, queryFn: async (): Promise<KouponlyEvent | null> => {
    if (localEventsUrl) return (await localEventRequest<KouponlyEvent[]>('public/events?id=' + encodeURIComponent(id)))[0] ?? null;
    const { data, error } = await getPublicSupabase().from('kouponly_events').select(fields).eq('id', id).eq('published', true).not('vendor_id', 'is', null).not('starts_at', 'is', null).maybeSingle();
    if (error) throw error;
    return data as unknown as KouponlyEvent | null;
  }, retry: false }),
  participation: (userId: string) => queryOptions({ queryKey: ['events', 'participation', userId] as const, queryFn: async (): Promise<EventParticipation[]> => {
    if (localEventsUrl) return localEventRequest('participation');
    const { data, error } = await getSupabase().from('kouponly_event_participation').select('event_id,user_id,status,attended_at,reflection,shared_at').eq('user_id', userId);
    if (error) throw error;
    return (data ?? []) as unknown as EventParticipation[];
  }, retry: false }),
  photos: (userId: string) => queryOptions({ queryKey: ['events', 'photos', userId] as const, queryFn: async (): Promise<EventPhoto[]> => {
    if (localEventsUrl) return localEventRequest('photos');
    const { data, error } = await getSupabase().from('kouponly_event_photos').select('id,event_id,storage_path,created_at').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) throw error;
    return (data ?? []) as unknown as EventPhoto[];
  }, retry: false }),
};
export async function setEventStatus(id: string, status: EventParticipation['status']) {
  if (localEventsUrl) { await localEventPost('status', { id, status }); return; }
  const { error } = await getSupabase().rpc('kouponly_set_event_status', { p_event_id: id, p_status: status });
  if (error) throw error;
}
export async function uploadEventPhoto(userId: string, eventId: string) {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
  if (picked.canceled) return false;
  const asset = picked.assets[0];
  const mime = asset.mimeType ?? 'image/jpeg';
  const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  if (!extensions[mime]) throw new Error('Choose a JPEG, PNG or WebP image.');
  const response = await fetch(asset.uri);
  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > 5 * 1024 * 1024) throw new Error('Choose an image smaller than 5 MB.');
  if (localEventsUrl) {
    const uploaded = await localEventRequest<{ storagePath: string }>('photos?event=' + encodeURIComponent(eventId), {
      method: 'POST', headers: { 'Content-Type': mime }, body: bytes,
    });
    return uploaded.storagePath;
  }
  const client = getSupabase();
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || user?.id !== userId) throw new Error('Please sign in again.');
  const path = `${userId}/${eventId}/${Crypto.randomUUID()}.${extensions[mime]}`;
  const bucket = client.storage.from('kouponly-event-photos');
  const { error: uploadError } = await bucket.upload(path, bytes, { contentType: mime, upsert: false });
  if (uploadError) throw uploadError;
  const { error } = await client.from('kouponly_event_photos').insert({ event_id: eventId, user_id: userId, storage_path: path });
  if (error) {
    await bucket.remove([path]);
    throw error;
  }
  return path;
}

export async function saveEventReflection(id: string, reflection: string) {
  if (localEventsUrl) { await localEventPost('reflection', { id, reflection }); return; }
  const { error } = await getSupabase().rpc('kouponly_save_event_reflection', { p_event_id: id, p_reflection: reflection });
  if (error) throw error;
}

export async function markEventShared(id: string) {
  if (localEventsUrl) { await localEventPost('shared', { id }); return; }
  const { error } = await getSupabase().rpc('kouponly_mark_event_shared', { p_event_id: id });
  if (error) throw error;
}

export { earnedEventBadge } from './event-badges';

export async function getVenueCheckInLocation(event: Pick<KouponlyEvent, 'venue_latitude' | 'venue_longitude'>, requestPermission = false) {
  if (event.venue_latitude == null || event.venue_longitude == null) throw new Error('Venue location has not been configured.');
  const Location = await import('expo-location');
  const permission = requestPermission
    ? await Location.requestForegroundPermissionsAsync() : await Location.getForegroundPermissionsAsync();
  if (permission.status !== 'granted') throw new Error('Allow location access to check in at the venue.');
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  const { latitude, longitude, accuracy } = position.coords;
  if (accuracy == null || accuracy > 100) throw new Error('Enable precise location and try again.');
  if (distanceBetweenKm({ latitude, longitude }, { latitude: event.venue_latitude, longitude: event.venue_longitude }) > 0.15)
    throw new Error('You must be within 150 metres of the venue.');
  return { latitude, longitude, accuracy };
}
export async function checkInEvent(event: KouponlyEvent) {
  const { latitude, longitude, accuracy } = await getVenueCheckInLocation(event);
  if (localEventsUrl) {
    await localEventPost('check-in', { id: event.id, latitude, longitude, accuracy });
    return;
  }
  const { error } = await getSupabase().rpc('kouponly_check_in_event', {
    p_event_id: event.id, p_latitude: latitude, p_longitude: longitude, p_accuracy: accuracy,
  });
  if (error) throw error;
}
