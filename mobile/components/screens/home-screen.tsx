import React from 'react';
import Animated, { useAnimatedStyle, useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import ScalePressable from '@/components/ScalePressable';
import { router, useNavigation } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Keyboard, Platform, RefreshControl, StatusBar as NativeStatusBar, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { BrandGrid, CategoryGrid, HomeBannerCarousel, NewDeals, NewDealsSection, PartnerBannerCarousel, TrendingOffers } from '@/components/home';
import { StateSurface } from '@/components/StateSurface';
import VerificationStatusBanner from '@/components/onboarding/VerificationStatusBanner';
import HomeFeatureHeader, { HOME_FEATURE_HEADER_HEIGHT } from '@/components/home/HomeFeatureHeader';
import HomeInlineSearch from '@/components/home/HomeInlineSearch';
import { useActionAnimation } from '@/lib/useActionAnimation';
import { useCatalogue } from '@/lib/catalogue';
import { useNearby } from '@/lib/nearby';
import { useAppTheme } from '@/context/AppThemeContext';
import { useTabBarScrollVisibility } from '@/components/TabBarScrollVisibility';
import { queryClient } from '@/utils/queryClient';
import { DEFAULT_HOME_SECTION_ORDER, type HomeSectionId } from '@/lib/home-layout';
import { useHomeContent } from '@/utils/useHomeContent';

export default function HomeScreen() {
  const { categories, editorial, previews } = useHomeContent();
  const configuredOrder = editorial.data?.order ?? DEFAULT_HOME_SECTION_ORDER;
  const homeSectionOrder: HomeSectionId[] = ['nearby-vendors', ...configuredOrder.filter(id => id !== 'nearby-vendors')];
  const nearby = useNearby();
  const { t } = useTranslation();
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = React.useState(false);
  const [searchOpen, setSearchOpen] = React.useState(false);
  const closeSearch = React.useCallback(() => setSearchOpen(false), []);
  const searchAnimation = useActionAnimation('search');
  const [showLaterSections, setShowLaterSections] = React.useState(false);
  const visibleSections = editorial.isPending ? [] : showLaterSections ? homeSectionOrder : homeSectionOrder.slice(0, 2);
  const needsCatalogue = visibleSections.some(id => id === 'new-deals' || id === 'trending-offers' || id === 'brand-logos');
  const useFullCatalogue = needsCatalogue && previews.isError && !previews.data;
  const { refresh: refreshCatalogue, start: startCatalogue } = useCatalogue(useFullCatalogue);
  const trendingPreviews = React.useMemo(() => previews.data?.trending.map(card => ({
    ...card, nameEn: card.name, coverImage: card.image, profilePicture: card.logo,
  })), [previews.data]);
  const contentShown = React.useRef(false);
  const frame = React.useRef<number | undefined>(undefined);
  const onFirstContentLayout = React.useCallback(() => {
    if (contentShown.current) return;
    contentShown.current = true;
    frame.current = requestAnimationFrame(() => {
      performance.mark?.('kouponly.home.first-content');
    });
  }, []);
  React.useEffect(() => () => { if (frame.current !== undefined) cancelAnimationFrame(frame.current); }, []);
  React.useEffect(() => {
    if (editorial.isPending) return;
    const frame = requestAnimationFrame(() => setShowLaterSections(true));
    return () => cancelAnimationFrame(frame);
  }, [editorial.isPending]);
  const partnerImageShown = React.useRef(false);
  const onFirstBannerDisplay = React.useCallback(() => {
    if (!partnerImageShown.current) performance.mark?.('kouponly.home.first-banner');
    partnerImageShown.current = true;
    onFirstContentLayout();
  }, [onFirstContentLayout]);
  const scrollY = useSharedValue(0);
  const stickySearchStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.min(scrollY.get(), HOME_FEATURE_HEADER_HEIGHT - 54) }],
  }));
  const viewportHeight = useSharedValue(0);
  const searchHeaderHeight = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler(event => { scrollY.set(Math.max(0, event.contentOffset.y)); });
  const listRef = React.useRef<ScrollViewInstance>(null);
  const navigation = useNavigation();
  React.useEffect(() => navigation.addListener('tabPress' as any, () => { Keyboard.dismiss(); listRef.current?.scrollTo({ y: 0, animated: true }); }), [navigation]);
  const top = Platform.OS === 'android' ? NativeStatusBar.currentHeight ?? 24 : insets.top;
  const refreshHome = React.useCallback(() => {
    if (nearby.status === 'ready') void nearby.load({ force: true });
    return Promise.all([
      useFullCatalogue ? refreshCatalogue() : Promise.resolve(),
      queryClient.refetchQueries({
        predicate: ({ queryKey: [scope, id] }) => scope === 'events' || scope === 'home-previews' || scope === 'home-editorial' || scope === 'categories' || (scope === 'cmsDocument' && id !== 'brand'),
        type: 'active',
      }, { cancelRefetch: false }),
    ]);
  }, [nearby.load, nearby.status, useFullCatalogue, refreshCatalogue]);
  const refreshControl = <RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); try { await refreshHome(); } finally { setRefreshing(false); } }} tintColor="transparent" colors={['transparent']} progressBackgroundColor="transparent" />;
  const tabBarScrollVisibility = useTabBarScrollVisibility();
  const openVendor = (vendorId?: string) => {
    Keyboard.dismiss();
    if (vendorId) router.push({ pathname: '/kouponly/vendor/[id]', params: { id: vendorId } } as any);
  };

  const sections: Record<HomeSectionId, React.ReactNode> = {
    'partner-banners': <PartnerBannerCarousel banners={editorial.data?.banners ?? []} onBannerPress={banner => openVendor(banner.vendorId)} onFirstImageDisplay={onFirstBannerDisplay} />,
    'categories': <CategoryGrid categories={categories.data ?? []} loading={categories.isPending} error={categories.isError} onRetry={() => void categories.refetch()} onContentLayout={onFirstContentLayout} onCategoryPressIn={startCatalogue} />,
    'nearby-vendors': <NewDeals />,
    'new-deals': <NewDealsSection previews={previews.data?.newDeals ?? (useFullCatalogue ? undefined : [])} scrollY={scrollY} viewportHeight={viewportHeight} bottomInset={64 + insets.bottom} searchHeaderHeight={searchHeaderHeight} />,
    'featured-showcase': <HomeBannerCarousel />,
    'trending-offers': <TrendingOffers previews={trendingPreviews ?? (useFullCatalogue ? undefined : [])} onVendorPress={vendor => openVendor(vendor.vendorId || vendor.id)} />,
    'brand-logos': <BrandGrid previews={previews.data?.brands ?? (useFullCatalogue ? undefined : [])} />,
  };

  return <SafeAreaView style={[s.screen, { backgroundColor: theme.background }]} edges={Platform.OS === 'ios' ? [] : ['bottom']}>
    <StatusBar style="dark" />
    <View style={{ height: top, backgroundColor: theme.background }} />
    <View style={s.wrapper}>
      <Animated.ScrollView ref={listRef} accessibilityElementsHidden={searchOpen} importantForAccessibility={searchOpen ? 'no-hide-descendants' : 'auto'} pointerEvents={searchOpen ? 'none' : 'auto'} style={{ backgroundColor: theme.background }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false} decelerationRate="fast" contentContainerStyle={[s.content, { paddingBottom: 64 + insets.bottom + 16 }]} refreshControl={refreshControl} {...tabBarScrollVisibility} onScroll={scrollHandler} scrollEventThrottle={16} onLayout={event => viewportHeight.set(event.nativeEvent.layout.height)}>
        <HomeFeatureHeader />
        {configuredOrder.includes('categories') ? sections['categories'] : null}
        <NewDeals />
        {configuredOrder.includes('partner-banners') ? sections['partner-banners'] : null}
        <VerificationStatusBanner />
        {editorial.isPending ? <StateSurface kind="loading" compact /> : null}
        {visibleSections.filter(id => id !== 'nearby-vendors' && id !== 'partner-banners' && id !== 'categories').map(id => <React.Fragment key={id}>{sections[id]}</React.Fragment>)}
      </Animated.ScrollView>
      {refreshing ? <View accessibilityRole="progressbar" accessibilityLabel={t('loading')} pointerEvents="none" style={s.refreshing}>
        <ActivityIndicator size="large" color={theme.brand} />
      </View> : null}
      {!searchOpen ? <Animated.View style={[s.stickySearch, stickySearchStyle]}>
        <ScalePressable accessibilityLabel={t('search')} pressedScale={0.92} onPress={() => { searchAnimation.animate(); setSearchOpen(true); }} style={s.searchButton}>
          <Animated.View style={searchAnimation.style}><Ionicons name="search-outline" size={22} color="#0A0F0C" /></Animated.View>
        </ScalePressable>
      </Animated.View> : null}
      {searchOpen ? <HomeInlineSearch onClose={closeSearch} /> : null}
    </View>
  </SafeAreaView>;
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  wrapper: { flex: 1, position: 'relative' },
  content: {},
  stickySearch: { position: 'absolute', top: HOME_FEATURE_HEADER_HEIGHT - 44, right: 14, zIndex: 10 },
  searchButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#000000', alignItems: 'center', justifyContent: 'center' },
  refreshing: { position: 'absolute', top: 100, left: 0, right: 0, zIndex: 11, alignItems: 'center', justifyContent: 'center' },
});
