import React from 'react';
import { ActivityIndicator, BackHandler, FlatList, Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import ScalePressable from '@/components/ScalePressable';
import { useAppTheme } from '@/context/AppThemeContext';
import { useCatalogue } from '@/lib/catalogue';
import { deals } from '@/lib/data';
import { searchVendors } from '@/lib/vendor-search';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useMotionPreferences } from '@/lib/theme';

export default function HomeInlineSearch({ onClose }: { onClose: () => void }) {
  const { theme } = useAppTheme();
  const { reduceMotion } = useMotionPreferences();
  const reveal = useSharedValue(reduceMotion ? 1 : 0.92);
  const revealStyle = useAnimatedStyle(() => ({ transform: [{ scale: reveal.get() }] }));
  React.useEffect(() => { reveal.set(withTiming(1, { duration: 180 })); }, [reveal]);
  const { revision, status } = useCatalogue(true);
  const [query, setQuery] = React.useState('');
  const input = React.useRef<TextInput>(null);
  const focusFrame = React.useRef<number | null>(null);
  React.useEffect(() => () => { if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current); }, []);
  const focusInput = () => {
    if (focusFrame.current !== null) cancelAnimationFrame(focusFrame.current);
    focusFrame.current = requestAnimationFrame(() => input.current?.focus());
  };
  const results = React.useMemo(() => query.trim() ? searchVendors(deals, query.trim()).slice(0, 30) : [], [query, revision]);
  const close = React.useCallback(() => { Keyboard.dismiss(); onClose(); }, [onClose]);
  React.useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => listener.remove();
  }, [close]);
  return <View style={[s.root, { backgroundColor: theme.background }]}>
    <Animated.View style={[s.row, revealStyle]}>
      <View style={[s.field, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <Ionicons name="search-outline" size={22} color={theme.text} />
        <TextInput ref={input} autoFocus onLayout={focusInput} showSoftInputOnFocus value={query} onChangeText={setQuery} placeholder="Search offers" placeholderTextColor={theme.mutedText}
          style={[s.input, { color: theme.text }]} returnKeyType="search" onSubmitEditing={Keyboard.dismiss} accessibilityLabel="Search offers" />
        {query.length > 0 ? <ScalePressable accessibilityLabel="Clear search" onPress={() => { setQuery(''); input.current?.focus(); }}><Ionicons name="close-circle" size={20} color={theme.mutedText} /></ScalePressable> : null}
      </View>
      <ScalePressable accessibilityLabel="Close search" onPress={close} style={s.close}><Ionicons name="close" size={23} color={theme.text} /></ScalePressable>
    </Animated.View>
    {query.trim() ? status === 'loading' && !deals.length ? <ActivityIndicator color={theme.brand} /> : <FlatList
      keyboardShouldPersistTaps="handled" data={results} keyExtractor={item => String(item.vendorId || item.id)}
      ListEmptyComponent={<Text style={[s.message, { color: theme.mutedText }]}>{status === 'offline' ? 'Search is unavailable offline.' : 'No matching offers found.'}</Text>}
      renderItem={({ item }) => <ScalePressable style={s.result} onPress={() => {
        close(); router.push({ pathname: '/kouponly/vendor/[id]', params: { id: String(item.vendorId || item.id) } } as any);
      }}><Text style={{ color: theme.text, fontSize: 16, fontWeight: '600' }}>{item.name}</Text><Text style={{ color: theme.mutedText }}>{item.category}</Text></ScalePressable>} /> : null}
  </View>;
}
const s = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 100, elevation: 20, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 24, paddingHorizontal: 14, minHeight: 48 },
  input: { flex: 1, fontSize: 16, paddingVertical: 10 },
  close: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  result: { padding: 14, gap: 4 }, message: { padding: 14 },
});
