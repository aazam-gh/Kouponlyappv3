import Ionicons from '@expo/vector-icons/Ionicons';
import { useRef, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { RemoteImage } from '@/components/RemoteImage';
import { AccessiblePressable } from '@/components/ui';
import { F, useAppTheme, useMotionPreferences } from '@/lib/theme';

export function VendorMenu({ images, vendorName, onClose }: { images: string[]; vendorName: string; onClose: () => void }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { reduceMotion } = useMotionPreferences();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scroll = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const currentPage = Math.min(page, images.length - 1);

  function goToPage(index: number) {
    setPage(index);
    scroll.current?.scrollTo({ x: index * width, animated: false });
  }

  return (
    <Modal visible animationType={reduceMotion ? 'none' : 'slide'} onRequestClose={onClose}>
      <View accessibilityViewIsModal style={[styles.screen, { backgroundColor: colors.paper, paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.heading, { color: colors.ink }]}>{vendorName} · {t('Menu', { defaultValue: 'Menu' })}</Text>
          <AccessiblePressable accessibilityRole="button" accessibilityLabel={t('Close menu', { defaultValue: 'Close menu' })} onPress={onClose} style={styles.iconButton}>
            <Ionicons name="close" size={26} color={colors.ink} />
          </AccessiblePressable>
        </View>
        <ScrollView
          testID="vendor-menu-pages"
          key={width}
          ref={scroll}
          horizontal
          pagingEnabled
          contentOffset={{ x: currentPage * width, y: 0 }}
          contentContainerStyle={styles.pages}
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={event => setPage(Math.max(0, Math.min(images.length - 1, Math.round(event.nativeEvent.contentOffset.x / width))))}
        >
          {images.map((url, index) => (
            <View key={`${index}:${url}`} style={[styles.page, { width }]} accessibilityElementsHidden={index !== currentPage} importantForAccessibility={index === currentPage ? 'auto' : 'no-hide-descendants'}>
              <RemoteImage source={url} contentFit="contain" accessible accessibilityLabel={t('Menu page {{page}}', { defaultValue: 'Menu page {{page}}', page: index + 1 })} style={styles.image} />
            </View>
          ))}
        </ScrollView>
        {images.length > 1 && <View style={styles.controls}>
          <AccessiblePressable accessibilityRole="button" accessibilityLabel={t('Previous menu page', { defaultValue: 'Previous menu page' })} disabled={currentPage === 0} onPress={() => goToPage(currentPage - 1)} style={styles.iconButton}>
            <Ionicons name="chevron-back" size={22} color={currentPage === 0 ? colors.muted : colors.ink} />
          </AccessiblePressable>
          <Text accessibilityLiveRegion="polite" style={[styles.counter, { color: colors.ink }]}>{currentPage + 1} / {images.length}</Text>
          <AccessiblePressable accessibilityRole="button" accessibilityLabel={t('Next menu page', { defaultValue: 'Next menu page' })} disabled={currentPage === images.length - 1} onPress={() => goToPage(currentPage + 1)} style={styles.iconButton}>
            <Ionicons name="chevron-forward" size={22} color={currentPage === images.length - 1 ? colors.muted : colors.ink} />
          </AccessiblePressable>
        </View>}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 8, gap: 8 },
  heading: { flex: 1, fontFamily: F.headingSemi, fontSize: 22 },
  iconButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pages: { alignItems: 'stretch', flexGrow: 1, direction: 'ltr' },
  page: { paddingHorizontal: 12 },
  image: { flex: 1 },
  controls: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 18, paddingVertical: 8, direction: 'ltr' },
  counter: { fontFamily: F.bodySemi, fontSize: 15 },
});
