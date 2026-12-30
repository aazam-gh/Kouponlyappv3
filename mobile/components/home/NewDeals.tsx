import ScalePressable from '@/components/ScalePressable';
import { useEffect } from 'react';
import { useRouter } from 'expo-router';
import { Linking, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useNearby, useNearestOffers } from '@/lib/nearby';
import { useAppLocale } from '@/context/LocaleContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { offerDiscountLabel } from '@/lib/offer-presentation';
import NearbyDealCard from './NearbyDealCard';
import NearbyRadar from './NearbyRadar';
import { StateSurface } from '../StateSurface';
import HomeSectionHeading from './HomeSectionHeading';
import { HOME_CAROUSEL_GAP } from './layout';

export default function NewDeals() {
    const router = useRouter();
    const { t } = useTranslation();
    const { isRTL } = useAppLocale();
    const { theme } = useAppTheme();
    const { status, error, canAskAgain, load, locations } = useNearby();
    const nearestVendors = useNearestOffers().slice(0, 10);
    const { width } = useWindowDimensions();

    useEffect(() => { void load(); }, [load]);

    const action = () => canAskAgain
        ? void load({ askForPermission: true, force: true })
        : void Linking.openSettings();
    const heading = <View style={[styles.titleStrip, { backgroundColor: theme.brand }]}>
        <View style={styles.headingIcon}><NearbyRadar active={status === 'ready'} refreshKey={locations} /></View>
        <HomeSectionHeading foregroundColor="#FFFFFF" prefix={t('nearby_deals_prefix', { defaultValue: 'Nearby ' })} highlight={t('nearby_deals_highlight', { defaultValue: 'Deals' })} />
    </View>;

    if (status === 'idle' || status === 'loading') {
        return <View style={styles.container}>{heading}<StateSurface kind="loading" compact /></View>;
    }

    if (status === 'permission') {
        return <View style={styles.container}>
            {heading}
            <StateSurface kind="empty" compact title={t('offers_near_location_title')} message={t('offers_near_location_message')} />
            <View style={styles.actionRow}>
                <ScalePressable accessibilityRole="button" onPress={action} style={[styles.action, { backgroundColor: theme.actionSolid }]}>
                    <Text style={[styles.actionText, { color: theme.onActionSolid }]}>{canAskAgain ? t('offers_near_allow_location') : t('onboarding_v2_open_settings')}</Text>
                </ScalePressable>
            </View>
        </View>;
    }

    if (status === 'error') {
        return <View style={styles.container}>{heading}<StateSurface kind="error" compact message={error} onRetry={() => void load({ askForPermission: true, force: true })} /></View>;
    }

    if (nearestVendors.length === 0) {
        return <View style={styles.container}>{heading}<StateSurface kind="empty" compact title={t('no_nearby_vendors')} /></View>;
    }

    const cardWidth = width * 0.72;
    return <View style={styles.container}>
        {heading}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.scrollContent, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            {nearestVendors.map(({ location: vendor, label: distance }, index) => {
                const offer = vendor.featuredOffer;
                return (
                    <NearbyDealCard
                        key={vendor.vendorId}
                        width={cardWidth}
                        index={index}
                        id={vendor.vendorId}
                        name={vendor.name}
                        image={vendor.image}
                        logo={vendor.logo}
                        distance={distance}
                        offer={offer.badgeLabel?.trim() || offerDiscountLabel(offer)}
                        onPress={() => router.push({ pathname: '/kouponly/vendor/[id]', params: { id: vendor.vendorId, branch: vendor.locationId, offerId: offer.id } })}
                    />
                );
            })}
        </ScrollView>
    </View>;
}

const styles = StyleSheet.create({
    container: { paddingTop: 12, paddingBottom: 16 },
    titleStrip: { paddingTop: 4 },
    headingIcon: { position: 'absolute', right: 25, top: 7 },
    scrollContent: { gap: HOME_CAROUSEL_GAP, paddingBottom: 2 },
    actionRow: { width: '100%', alignItems: 'center', justifyContent: 'center' },
    action: { alignItems: 'center', justifyContent: 'center', minHeight: 44, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 11 },
    actionText: { fontSize: 14, fontWeight: '700', textAlign: 'center' },
});
