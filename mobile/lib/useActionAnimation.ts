import { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { useMotionPreferences } from '@/lib/theme';

export function useActionAnimation(kind: 'bell' | 'saved' | 'search') {
  const { reduceMotion } = useMotionPreferences();
  const angle = useSharedValue(0);
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }, { scale: scale.get() }] }));
  const animate = () => {
    if (reduceMotion) return;
    if (kind === 'bell') angle.set(withSequence(withTiming(-18, { duration: 65 }), withTiming(16, { duration: 90 }), withTiming(-8, { duration: 75 }), withTiming(0, { duration: 80 })));
    else scale.set(withSequence(withTiming(kind === 'saved' ? 1.2 : 1.3, { duration: 110 }), withTiming(0.95, { duration: 100 }), withTiming(1, { duration: 90 })));
  };
  return { style, animate };
}
