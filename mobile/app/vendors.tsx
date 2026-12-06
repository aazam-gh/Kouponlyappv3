import React from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { SafeAreaView } from 'react-native-safe-area-context';
import AppHeader from '@/components/navigation/AppHeader';
import RestaurantCard from '@/components/category/RestaurantCard';
import { StateSurface } from '@/components/StateSurface';
import { useAppTheme } from '@/context/AppThemeContext';
import { useCatalogue } from '@/lib/catalogue';
import { deals } from '@/lib/data';
import { useNearby, useNearbyDistances } from '@/lib/nearby';
import { homeQueryOptions } from '@/utils/homeQueries';
import FilterTabs from '@/components/category/FilterTabs';
import { hasAvailableBranchCoupon, useBenefits } from '@/lib/benefits';
import { sortVendors, type VendorSortMode } from '@/lib/vendor-sorting';
import TrendingOfferListCard from '@/components/opportunities/TrendingOfferListCard';
import NewDealListCard from '@/components/opportunities/NewDealListCard';
import NearbyOfferListCard from '@/components/opportunities/NearbyOfferListCard';
import { prepareVendorDetail } from '@/utils/vendorQueries';

export default function VendorsScreen() {
  const { section = 'top' } = useLocalSearchParams<{ section?: string }>();
  const { theme } = useAppTheme();
  const nearby = useNearby();
  const { distanceByVendor } = useNearbyDistances();
  const { benefits } = useBenefits();
  const [filter, setFilter] = React.useState('top');
  const [sortMode, setSortMode] = React.useState<VendorSortMode>('alphabetical');
  const needsAvailability = filter === 'all' && sortMode === 'coupon-availability' && !!benefits?.subscription;
  const { status, error: catalogueError, revision, refresh } = useCatalogue(
    (section !== 'nearby' && section !== 'brands') || needsAvailability,
  );
  React.useEffect(() => {
    if (section === 'nearby') void nearby.load();
  }, [nearby.load, section]);
  const previews = useQuery({ ...homeQueryOptions.previews(), enabled: section === 'brands', refetchInterval: false });
  const brandFallback = useQuery({ ...homeQueryOptions.brands(), enabled: section === 'brands' && previews.isError && !previews.data });
  const brands = previews.data?.brands ?? brandFallback.data;
  const brandIds = React.useMemo(() => [...new Set(brands?.map(brand => brand.vendorId))].sort(), [brands]);
  const brandCovers = useQuery({ ...homeQueryOptions.brandCovers(brandIds), enabled: section === 'brands' && brandIds.length > 0 });
  const trending = useQuery({ ...homeQueryOptions.offers(), enabled: section === 'trending' });
  const dealsByVendor = React.useMemo(() => new Map(deals.map(deal => [String(deal.vendorId || deal.id), deal])), [revision]);
  const items = React.useMemo(() => {
    if (section === 'nearby') return nearby.position ? [...distanceByVendor.values()].sort((a, b) => a.distanceKm - b.distanceKm).map(row => row.location) : [];
    if (section === 'brands') {
      const covers = new Map([...(previews.data?.newDeals ?? []), ...(previews.data?.trending ?? [])].map(card => [card.vendorId, card.image]));
      return (brands ?? []).map(brand => ({
        id: brand.id, vendorId: brand.vendorId, name: brand.name, logo: brand.logoUrl,
        image: brandCovers.data?.[brand.vendorId] || dealsByVendor.get(brand.vendorId)?.image || covers.get(brand.vendorId),
      }));
    }
    if (section === 'trending') return (trending.data || []).map(card => ({ id: card.id, vendorId: card.vendorId, name: card.vendorName || card.nameEn || '', image: card.coverImage, logo: card.profilePicture }));
    if (section === 'new') return [...deals].filter(deal => deal.newest > 0).sort((a, b) => a.newest - b.newest || a.name.localeCompare(b.name));
    return [...deals].sort((a, b) => b.trend - a.trend);
  }, [section, revision, distanceByVendor, nearby.position, brands, brandCovers.data, previews.data, dealsByVendor, trending.data]);
  const query = section === 'brands' ? (previews.isError && !previews.data ? brandFallback : previews) : section === 'trending' ? trending : null;
  const visibleItems = React.useMemo(() => {
    const available = (item: (typeof items)[number]) => {
      if (!benefits?.subscription) return true;
      const vendorId = String(item.vendorId || item.id);
      const deal = dealsByVendor.get(vendorId);
      return !!deal && hasAvailableBranchCoupon(deal, benefits);
    };
    if (filter === 'nearest') return [...items].sort((a, b) => (distanceByVendor.get(String(a.vendorId || a.id))?.distanceKm ?? Infinity) - (distanceByVendor.get(String(b.vendorId || b.id))?.distanceKm ?? Infinity));
    if (filter === 'top') {
      const ranked = [...items].sort((a, b) => Number((a as any).trend || 0) - Number((b as any).trend || 0) || String(a.name || '').localeCompare(String(b.name || '')));
      return section === 'top' ? ranked.filter(item => Number((item as any).trend) > 0) : ranked;
    }
    return sortVendors(items, sortMode, available);
  }, [items, benefits, dealsByVendor, distanceByVendor, filter, sortMode]);
  const loading = section === 'nearby' ? nearby.status === 'loading' : query ? query.isLoading : status === 'loading';
  const error = query ? query.error : section === 'nearby' ? nearby.error : catalogueError || null;
  const retry = () => query ? void query.refetch() : section === 'nearby' ? void nearby.load({ askForPermission: true, force: true }) : void refresh();
  const title = ({ nearby: 'Offers Near You', new: 'New Deals', trending: 'Trending Offers', brands: 'Top Brands', top: 'Top Brands' } as Record<string, string>)[section] || 'Vendors';
  return <SafeAreaView style={{ flex: 1, backgroundColor: theme.background }} edges={['top']}>
    <AppHeader title={title} onBackPress={() => router.back()} />
    {loading && !items.length ? <StateSurface kind="loading" /> : error && !items.length ? <StateSurface kind="error" message={String(error)} onRetry={retry} /> : <FlatList
      data={visibleItems} keyExtractor={item => String(section === 'brands' ? item.id : item.vendorId || item.id)}
      initialNumToRender={5} maxToRenderPerBatch={5} windowSize={5}
      contentContainerStyle={{ padding: 20, paddingBottom: 100, gap: 16 }}
      keyboardShouldPersistTaps="handled"
      refreshing={loading} onRefresh={retry}
      ListHeaderComponent={<FilterTabs selectedFilter={filter} onFilterChange={next => { setFilter(next); if (next === 'nearest') void nearby.load({ askForPermission: true, force: true }); }} sortMode={sortMode} onSortModeChange={setSortMode} horizontalPadding={0} />}
      ListEmptyComponent={section === 'nearby' && !nearby.position
        ? <StateSurface kind="error" message="Allow location access to see nearby offers." onRetry={retry} />
        : <StateSurface kind="empty" title="No vendors yet" />}
      renderItem={({ item }) => {
        const vendorId = String(item.vendorId || item.id);
        const openVendor = () => {
          if (section === 'nearby') prepareVendorDetail(vendorId, { name: item.name, image: item.image, logo: item.logo });
          router.push({ pathname: '/kouponly/vendor/[id]', params: { id: vendorId } } as any);
        };
        return <View>
          {section === 'trending' ? <TrendingOfferListCard name={item.name} imageUri={item.image} logoUri={item.logo} onPress={openVendor} />
            : section === 'new' ? <NewDealListCard name={item.name} imageUri={item.image} logoUri={item.logo} onPress={openVendor} />
              : section === 'nearby' ? <NearbyOfferListCard name={item.name} imageUri={item.image} logoUri={item.logo} onPress={openVendor} />
                : <RestaurantCard id={vendorId} name={item.name} imageUri={item.image} logoUri={item.logo} borderColor={theme.border} imageHeight={136} contentStyle={{ minHeight: 56, justifyContent: 'center', paddingVertical: 6 }} onPress={openVendor} />}
        </View>;
      }}
    />}
  </SafeAreaView>;
}
