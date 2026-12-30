import { useState } from 'react';
import { Alert, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';
import { useAppTheme } from '@/lib/theme';

const providers = ['instagram', 'tiktok', 'youtube', 'linkedin'] as const;
type Provider = typeof providers[number];
const patterns: Record<Provider, RegExp> = {
  instagram: /^https:\/\/(www\.)?instagram\.com\/[A-Za-z0-9._]+\/?$/,
  tiktok: /^https:\/\/(www\.)?tiktok\.com\/@[A-Za-z0-9._]+\/?$/,
  youtube: /^https:\/\/(www\.)?youtube\.com\/@[A-Za-z0-9._-]+\/?$/,
  linkedin: /^https:\/\/(www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+\/?$/,
};
type Profile = { provider: Provider; profile_url: string };

/** Saves private profile links. Sharing remains an explicit native share action. */
export function EventSocialProfiles() {
  const { user } = useAuth();
  const { colors } = useAppTheme();
  const client = useQueryClient();
  const [editing, setEditing] = useState<Provider | null>(null);
  const [url, setUrl] = useState('');
  const key = ['event-social-profiles', user?.id];
  const query = useQuery({
    queryKey: key, enabled: !!user,
    queryFn: async () => {
      const { data, error } = await getSupabase().from('kouponly_event_social_profiles')
        .select('provider,profile_url').eq('user_id', user!.id);
      if (error) throw error;
      return (data ?? []) as Profile[];
    },
  });
  const save = useMutation({
    mutationFn: async ({ provider, value }: { provider: Provider; value: string }) => {
      if (!user) throw new Error('Sign in first.');
      if (value && !patterns[provider].test(value)) throw new Error('Enter a valid HTTPS profile URL for this platform.');
      const table = getSupabase().from('kouponly_event_social_profiles');
      const { error } = value
        ? await table.upsert({ user_id: user.id, provider, profile_url: value, updated_at: new Date().toISOString() })
        : await table.delete().eq('user_id', user.id).eq('provider', provider);
      if (error) throw error;
    },
    onSuccess: () => { setEditing(null); void client.invalidateQueries({ queryKey: key }); },
    onError: (error) => Alert.alert('Could not save profile', error instanceof Error ? error.message : 'Please try again.'),
  });
  if (!user) return null;
  return <View style={{ gap: 12, padding: 16 }}>
    <Text style={{ color: colors.ink, fontSize: 20, fontWeight: '700' }}>Social profiles</Text>
    <Text style={{ color: colors.muted }}>Save your profile links for easy access. Use Share on an event or photo to post through your device.</Text>
    {query.isError && <Pressable onPress={() => void query.refetch()}><Text style={{ color: colors.danger }}>Could not load profiles. Retry</Text></Pressable>}
    {providers.map(provider => {
      const profile = query.data?.find(p => p.provider === provider);
      return <View key={provider} style={{ gap: 8, borderBottomWidth: 1, borderBottomColor: colors.line, paddingBottom: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ color: colors.ink, textTransform: 'capitalize', fontWeight: '600' }}>{provider}</Text>
          <Pressable accessibilityRole="button" onPress={() => { setEditing(provider); setUrl(profile?.profile_url ?? ''); }}>
            <Text style={{ color: colors.success }}>{profile ? 'Edit' : 'Add link'}</Text>
          </Pressable>
        </View>
        {profile && editing !== provider && <Pressable onPress={() => void Linking.openURL(profile.profile_url).catch(() => Alert.alert('Unable to open profile'))}>
          <Text numberOfLines={1} style={{ color: colors.muted }}>{profile.profile_url}</Text>
        </Pressable>}
        {editing === provider && <>
          <TextInput accessibilityLabel={provider + ' profile URL'} value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url"
            placeholder="https://..." placeholderTextColor={colors.muted}
            style={{ color: colors.ink, backgroundColor: colors.input, borderColor: colors.line, borderWidth: 1, borderRadius: 8, padding: 10 }} />
          <View style={{ flexDirection: 'row', gap: 20 }}>
            <Pressable disabled={save.isPending} onPress={() => save.mutate({ provider, value: url.trim() })}><Text style={{ color: colors.success }}>Save</Text></Pressable>
            {profile && <Pressable disabled={save.isPending} onPress={() => save.mutate({ provider, value: '' })}><Text style={{ color: colors.danger }}>Remove</Text></Pressable>}
            <Pressable onPress={() => setEditing(null)}><Text style={{ color: colors.muted }}>Cancel</Text></Pressable>
          </View>
        </>}
      </View>;
    })}
  </View>;
}
