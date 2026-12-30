import React from 'react';
import { Radar } from 'lucide-react-native';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { useMotionPreferences } from '@/lib/theme';

export default function NearbyRadar({ active, refreshKey }: { active: boolean; refreshKey: unknown }) {
  const { reduceMotion } = useMotionPreferences();
  const first = useSharedValue(0);
  const second = useSharedValue(0);
  React.useEffect(() => {
    if (!active || reduceMotion) { first.set(0); second.set(0); return; }
    first.set(0); second.set(0);
    first.set(withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 0 })));
    second.set(withDelay(220, withSequence(withTiming(1, { duration: 700 }), withTiming(0, { duration: 0 }))));
  }, [active, refreshKey, reduceMotion, first, second]);
  const firstStyle = useAnimatedStyle(() => ({ opacity: first.get() > 0 ? (1 - first.get()) * 0.7 : 0, transform: [{ scale: 0.7 + first.get() * 1.4 }] }));
  const secondStyle = useAnimatedStyle(() => ({ opacity: second.get() > 0 ? (1 - second.get()) * 0.7 : 0, transform: [{ scale: 0.7 + second.get() * 1.4 }] }));
  return <View pointerEvents="none" accessible={false} style={s.container}>
    <Animated.View style={[s.ring, firstStyle]} /><Animated.View style={[s.ring, secondStyle]} />
    <Radar size={22} color="#FFFFFF" />
  </View>;
}
const s = StyleSheet.create({
  container: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 20, height: 20, borderWidth: 1, borderColor: '#FFFFFF', borderRadius: 10 },
});
