import React from 'react';
import { Alert, Share, Text } from 'react-native';
import { usePostHog } from 'posthog-react-native';
import { getSupabase } from '@/lib/supabase';
import ScalePressable from '@/components/ScalePressable';
import { useAppTheme } from '@/context/AppThemeContext';

/** Sharing creates a temporary link only after the owner explicitly chooses to share. */
export function EventPhotoShare({ path }: { path: string }) {
  const { theme } = useAppTheme();
  const posthog = usePostHog();
  const share = () => Alert.alert('Share photo link?', 'Anyone with this link can view the photo for one hour.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Share', onPress: () => { void (async () => {
      try {
        const { data, error } = await getSupabase().storage.from('kouponly-event-photos').createSignedUrl(path, 3600);
        if (error) throw error;
        await Share.share({ message: data.signedUrl });
        try { posthog?.capture('event_photo_shared'); } catch {}
      } catch { Alert.alert('Sharing unavailable', 'Please try again.'); }
    })(); } },
  ]);
  return <ScalePressable accessibilityRole="button" onPress={share} style={{ paddingVertical: 8, paddingHorizontal: 12 }}>
    <Text style={{ color: theme.brandText, fontWeight: '700' }}>Share photo link</Text>
  </ScalePressable>;
}
