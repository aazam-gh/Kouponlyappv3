import { Colors as BorderPalette } from '@/constants/Colors';
import ScalePressable from '@/components/ScalePressable';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { useMotionPreferences } from '@/lib/theme';
import { useUnreadNotificationCount } from '@/lib/notificationUnread';
import SearchBar from './SearchBar';
import { HOME_HORIZONTAL_GUTTER } from './layout';

type Props = {
    userName?: string;
    searchQuery: string;
    onSearchChange: (text: string) => void;
    onSearchSubmit: () => void;
    onSearchFocus?: () => void;
    testID?: string;
};

export default function GreetingHeader({ userName, searchQuery, onSearchChange, onSearchSubmit, onSearchFocus, testID }: Props) {
    const { t } = useTranslation();
    const { reduceMotion } = useMotionPreferences();
    const unreadCount = useUnreadNotificationCount();
    const bellRotation = useSharedValue(0);
    const bellStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${bellRotation.get()}deg` }] }));
    const openNotifications = () => router.push('/notifications' as any);
    const handleNotificationPress = () => {
        if (reduceMotion) {
            openNotifications();
            return;
        }
        bellRotation.set(withSequence(
            withTiming(-18, { duration: 55 }),
            withTiming(18, { duration: 90 }),
            withTiming(-12, { duration: 75 }),
            withTiming(0, { duration: 80 }, finished => {
                if (finished) scheduleOnRN(openNotifications);
            }),
        ));
    };
    return (
        <View style={styles.container}>
            <SearchBar
                compact
                testID={testID}
                placeholder={userName ? t('home_search_placeholder', { name: userName }) : t('search_placeholder')}
                value={searchQuery}
                onChangeText={onSearchChange}
                onSubmit={onSearchSubmit}
                onFocus={onSearchFocus}
            />
            <ScalePressable
                accessibilityRole="button"
                accessibilityLabel={`${t('notifications_title')}${unreadCount ? ` (${unreadCount})` : ''}`}
                hitSlop={8}
                onPress={handleNotificationPress}
                style={styles.notificationButton}
            >
                <Animated.View style={bellStyle}>
                    <Ionicons name="notifications-outline" size={24} color="#000000" />
                </Animated.View>
                {unreadCount > 0 ? <View pointerEvents="none" style={styles.unreadBadge}>
                    <Text allowFontScaling={false} style={styles.unreadText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
                </View> : null}
            </ScalePressable>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: HOME_HORIZONTAL_GUTTER,
        gap: 12,
    },
    notificationButton: {
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: BorderPalette.border,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    unreadBadge: { position: 'absolute', top: -4, right: -4, minWidth: 20, height: 20, paddingHorizontal: 4, borderRadius: 10, backgroundColor: '#D92323', borderWidth: 1.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
    unreadText: { color: '#FFFFFF', fontSize: 10, lineHeight: 13, fontWeight: '700', textAlign: 'center' },
});
