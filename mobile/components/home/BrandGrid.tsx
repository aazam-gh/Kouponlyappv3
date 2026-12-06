import { Colors as BorderPalette } from '@/constants/Colors';
import ScalePressable from '@/components/ScalePressable';
import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native';
import { StateSurface } from '../StateSurface';
import { triggerSubtleHaptic } from '../../utils/haptics';
import { logger } from '../../utils/logger';
import { useAppTheme } from '../../context/AppThemeContext';
import { useAppLocale } from '../../context/LocaleContext';
import { homeQueryOptions, type HomeBrandItem } from '../../utils/homeQueries';
import {
    HOME_HORIZONTAL_GUTTER,
    HOME_SECTION_HEADER_GAP,
    HOME_SECTION_TOP_SPACING,
} from './layout';
import HomeSectionHeading from './HomeSectionHeading';
import { prepareVendorDetail } from '@/utils/vendorQueries';

type BrandItem = HomeBrandItem;

const BRAND_TILE_SIZE = 64;
const BRAND_TILE_GAP = 14;
const BRAND_ROW_SIDE_PADDING = HOME_HORIZONTAL_GUTTER;

function BrandRow({
    items,
    onPressBrand,
}: {
    items: BrandItem[];
    onPressBrand: (brand: BrandItem) => void;
}) {
    const { theme } = useAppTheme();
    const renderBrand = (brand: BrandItem) => (
        <ScalePressable
            style={styles.brandItem}
            onPressIn={() => prepareVendorDetail(brand.vendorId, { name: brand.name, logo: brand.logoUrl })}
            onPress={() => onPressBrand(brand)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={brand.name}
            accessibilityHint={'Opens vendor details'}
        >
            <Image
                source={{ uri: brand.logoUrl }}
                style={[
                    styles.imageContainer,
                    { backgroundColor: theme.logoTile, borderColor: BorderPalette.border },
                ]}
                contentFit="contain"
                cachePolicy="memory-disk"
            />
        </ScalePressable>
    );

    return (
        <View style={styles.rowViewport}>
            <FlatList
                data={items}
                keyExtractor={brand => brand.id}
                renderItem={({ item }) => renderBrand(item)}
                initialNumToRender={6}
                windowSize={3}
                ItemSeparatorComponent={() => <View style={{ width: BRAND_TILE_GAP }} />}
                horizontal
                style={styles.rowScroll}
                showsHorizontalScrollIndicator={false}
                bounces={false}
                overScrollMode="never"
                nestedScrollEnabled
                directionalLockEnabled
                canCancelContentTouches
                keyboardShouldPersistTaps="always"
                scrollEventThrottle={16}
                contentContainerStyle={styles.scrollContent}
            />
        </View>
    );
}

export default function BrandGrid({ previews }: { previews?: HomeBrandItem[] }) {
    const { theme } = useAppTheme();
    const { isRTL } = useAppLocale();
    const {
        data: fetchedBrands = [],
        error,
        isLoading,
        refetch,
    } = useQuery({ ...homeQueryOptions.brands(), enabled: previews === undefined });
    const brands = previews ?? fetchedBrands;
    const router = useRouter();
    const displayedBrands = useMemo(() => (isRTL ? [...brands].reverse() : brands), [brands, isRTL]);

    useEffect(() => {
        if (error) logger.error('Error fetching brands:', error);
    }, [error]);

    const handlePress = (brand: BrandItem) => {
        const vendorId = brand.vendorId?.trim();
        if (!vendorId) return;

        prepareVendorDetail(vendorId, { name: brand.name, logo: brand.logoUrl });
        triggerSubtleHaptic();
        router.push({ pathname: '/kouponly/vendor/[id]', params: { id: vendorId } } as any);
    };

    // Split brands into rows: ≤4 = 1 row, 5-8 = 2 rows, >8 = 2 scrollable rows
    const { row1, row2, isSingleRow } = useMemo(() => {
        const count = displayedBrands.length;
        if (count <= 4) {
            return { row1: displayedBrands, row2: [], isSingleRow: true };
        }
        if (count <= 8) {
            const mid = Math.ceil(count / 2);
            return {
                row1: displayedBrands.slice(0, mid),
                row2: displayedBrands.slice(mid),
                isSingleRow: false,
            };
        }
        // >8: evenly distribute across 2 scrollable rows
        const mid = Math.ceil(count / 2);
        return {
            row1: displayedBrands.slice(0, mid),
            row2: displayedBrands.slice(mid),
            isSingleRow: false,
        };
    }, [displayedBrands]);

    if (!previews && isLoading) {
        return (
            <View style={styles.loaderContainer}>
                <ActivityIndicator size="small" color={theme.brand} />
            </View>
        );
    }

    if (!previews && error && displayedBrands.length === 0) {
        return <StateSurface kind="error" compact onRetry={() => void refetch()} />;
    }

    if (displayedBrands.length === 0) {
        return null;
    }

    return (
        <View style={styles.container}>
            <HomeSectionHeading prefix="Top " highlight="Brands" onSeeMore={() => router.push({ pathname: '/vendors', params: { section: 'brands' } } as any)} />
            <BrandRow items={row1} onPressBrand={handlePress} />
            {!isSingleRow && (
                <View style={styles.rowSpacing}>
                    <BrandRow items={row2} onPressBrand={handlePress} />
                </View>
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        paddingTop: HOME_SECTION_TOP_SPACING,
    },
    loaderContainer: {
        height: 120,
        justifyContent: 'center',
        alignItems: 'center',
    },
    rowViewport: {
        width: '100%',
        height: BRAND_TILE_SIZE,
        overflow: 'hidden',
    },
    rowScroll: {
        flex: 1,
    },
    scrollContent: {
        alignItems: 'center',
        paddingLeft: BRAND_ROW_SIDE_PADDING - 4,
        paddingRight: BRAND_ROW_SIDE_PADDING,
    },
    rowSpacing: {
        marginTop: HOME_SECTION_HEADER_GAP,
    },
    brandItem: {
        alignItems: 'center',
    },
    imageContainer: {
        width: 64,
        height: 64,
        borderRadius: 14,
        borderWidth: StyleSheet.hairlineWidth,
        backgroundColor: 'transparent',
    },
});
