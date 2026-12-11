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
import { deals, type VendorOffer } from '@/lib/data';
import { useNearby, useNearbyDistances, useNearestOffers } from '@/lib/nearby';
import { offerDiscountLabel } from '@/lib/offer-presentation';
import { homeQueryOptions } from '@/utils/homeQueries';
import FilterTabs from '@/components/category/FilterTabs';
import { hasAvailableBranchCoupon, useBenefits } from '@/lib/benefits';
import { rankNewDeals, sortVendors, type VendorSortMode } from '@/lib/vendor-sorting';
import TrendingOfferListCard from '@/components/opportunities/TrendingOfferListCard';
import NewDealListCard from '@/components/opportunities/NewDealListCard';
import NearbyOfferListCard from '@/components/opportunities/NearbyOfferListCard';
import { prepareVendorDetail } from '@/utils/vendorQueries';

type DirectoryItem = {
  id: string | number;
  vendorId?: string;
  name: string;
  image?: string;
  logo?: string;
  trend?: number;
  nearbyOffer?: { branch: string; distance: string; offer: VendorOffer };
};

export default function VendorsScreen() {
  const { section = 'top' } = useLocalSearchParams<{ section?: string }>();
  return <VendorsDirectory key={section} section={section} />;
}

function VendorsDirectory({ section }: { section: string }) {
  const { theme } = useAppTheme();
  const nearby = useNearby();
  const { distanceByVendor } = useNearbyDistances();
  const nearestOffers = useNearestOffers(section === 'nearby');
  const { benefits } = useBenefits();
  const [filter, setFilter] = React.useState(section === 'nearby' ? 'nearest' : 'top');
  const [sortMode, setSortMode] = React.useState<VendorSortMode>('alphabetical');
  const needsAvailability = filter === 'all' && sortMode === 'coupon-availability' && !!benefits?.subscription;
  const { status, error: catalogueError, revision, refresh } = useCatalogue(
    (section !== 'nearby' && section !== 'brands') || needsAvailability,
  );
  React.useEffect(() => {
    if (section === 'nearby') void nearby.load();
  }, [nearby.load, section]);
  const previews = useQuery({ ...homeQueryOptions.previews(), enabled: section === 'brands' || section === 'new', refetchInterval: false });
  const brandFallback = useQuery({ ...homeQueryOptions.brands(), enabled: section === 'brands' && previews.isError && !previews.data });
  const brands = previews.data?.brands ?? brandFallback.data;
  const brandIds = React.useMemo(() => [...new Set(brands?.map(brand => brand.vendorId))].sort(), [brands]);
  const brandCovers = useQuery({ ...homeQueryOptions.brandCovers(brandIds), enabled: section === 'brands' && brandIds.length > 0 });
  const trending = useQuery({ ...homeQueryOptions.offers(), enabled: section === 'trending' });
  const dealsByVendor = React.useMemo(() => new Map(deals.map(deal => [String(deal.vendorId || deal.id), deal])), [revision]);
  const items = React.useMemo<DirectoryItem[]>(() => {
    if (section === 'nearby') return nearestOffers.map(({ location, label }) => ({
      ...location,
      nearbyOffer: { branch: location.locationId, distance: label, offer: location.featuredOffer },
    }));
    if (section === 'brands') {
      const covers = new Map([...(previews.data?.newDeals ?? []), ...(previews.data?.trending ?? [])].map(card => [card.vendorId, card.image]));
      return (brands ?? []).map(brand => ({
        id: brand.id, vendorId: brand.vendorId, name: brand.name, logo: brand.logoUrl,
        image: brandCovers.data?.[brand.vendorId] || dealsByVendor.get(brand.vendorId)?.image || covers.get(brand.vendorId),
      }));
    }
    if (section === 'trending') return (trending.data || []).map(card => ({ id: card.id, vendorId: card.vendorId, name: card.vendorName || card.nameEn || '', image: card.coverImage, logo: card.profilePicture }));
    if (section === 'new') {
      if (previews.isLoading) return [];
      const homeDeals = previews.data?.newDeals ?? [];
      const homeVendorIds = new Set(homeDeals.map(deal => deal.vendorId));
      const moreDeals = rankNewDeals(deals).filter(deal => !homeVendorIds.has(String(deal.vendorId || deal.id)));
      return [...homeDeals, ...moreDeals];
    }
    return [...deals].sort((a, b) => b.trend - a.trend);
  }, [section, revision, nearestOffers, brands, brandCovers.data, previews.data, previews.isLoading, dealsByVendor, trending.data]);
  const query = section === 'brands' ? (previews.isError && !previews.data ? brandFallback : previews) : section === 'trending' ? trending : null;
  const visibleItems = React.useMemo(() => {
    const available = (item: (typeof items)[number]) => {
      if (!benefits?.subscription) return true;
      const vendorId = String(item.vendorId || item.id);
      const deal = dealsByVendor.get(vendorId);
      return !!deal && hasAvailableBranchCoupon(deal, benefits);
    };
    if (filter === 'nearest') {
      if (section === 'nearby') return items;
      return [...items].sort((a, b) => (distanceByVendor.get(String(a.vendorId || a.id))?.distanceKm ?? Infinity) - (distanceByVendor.get(String(b.vendorId || b.id))?.distanceKm ?? Infinity));
    }
    if (filter === 'top') {
      if (section === 'brands' || section === 'new') return items;
      const ranked = [...items].sort((a, b) => (a.trend ?? 0) - (b.trend ?? 0) || String(a.name || '').localeCompare(String(b.name || '')));
      return section === 'top' ? ranked.filter(item => (item.trend ?? 0) > 0) : ranked;
    }
    return sortVendors(items, sortMode, available);
  }, [items, benefits, dealsByVendor, distanceByVendor, filter, sortMode, section]);
  const loading = section === 'nearby' ? nearby.status === 'loading' : query ? query.isLoading : status === 'loading' || (section === 'new' && previews.isLoading);
  const error = query ? query.error : section === 'nearby' ? nearby.error : catalogueError || null;
  const retry = () => {
    if (query) return void query.refetch();
    if (section === 'nearby') return void nearby.load({ askForPermission: true, force: true });
    if (section === 'new') void previews.refetch();
    void refresh();
  };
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
        : <StateSurface kind="empty" title={section === 'nearby' ? "No nearby offers available" : "No vendors yet"} />}
      renderItem={({ item }) => {
        const vendorId = String(item.vendorId || item.id);
        if (item.nearbyOffer) {
          const { branch, distance, offer } = item.nearbyOffer;
          return <NearbyOfferListCard
            name={item.name} imageUri={item.image} logoUri={item.logo} distance={distance}
            offerLabel={offer.badgeLabel?.trim() || offerDiscountLabel(offer) || offer.title}
            onPress={() => {
              prepareVendorDetail(vendorId, { name: item.name, image: item.image, logo: item.logo });
              router.push({ pathname: '/kouponly/vendor/[id]', params: { id: vendorId, branch, offerId: offer.id } } as any);
            }}
          />;
        }
        const openVendor = () => router.push({ pathname: '/kouponly/vendor/[id]', params: { id: vendorId } } as any);
        return <View>
          {section === 'trending' ? <TrendingOfferListCard name={item.name} imageUri={item.image} logoUri={item.logo} onPress={openVendor} />
            : section === 'new' ? <NewDealListCard name={item.name} imageUri={item.image} logoUri={item.logo} onPress={openVendor} />
              : <RestaurantCard id={vendorId} name={item.name} imageUri={item.image} logoUri={item.logo} borderColor={theme.border} imageHeight={136} contentStyle={{ minHeight: 56, justifyContent: 'center', paddingVertical: 6 }} onPress={openVendor} />}
        </View>;
      }}
    />}
  </SafeAreaView>;
}
