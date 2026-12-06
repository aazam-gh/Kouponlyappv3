import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useCatalogue } from '@/lib/catalogue';
import { deals } from '@/lib/data';
import DealDetail from '@/app/deal/[id]';
import { StateSurface } from '@/components/StateSurface';
import { vendorDetailOptions, vendorPreviewKey, type VendorPreview } from '@/utils/vendorQueries';

function VendorFromCloud({ id }: { id: string }) {
  const preview = useQueryClient().getQueryData<VendorPreview>(vendorPreviewKey(id));
  const vendor = useQuery(vendorDetailOptions(id));
  const pending = vendor.isPending
    ? <StateSurface kind="loading" compact={!!preview} />
    : <StateSurface kind="error" compact={!!preview} onRetry={() => void vendor.refetch()} />;
  if (vendor.data || (preview && (vendor.isPending || vendor.isError))) {
    return <DealDetail loadedDeal={vendor.data ?? undefined} preview={preview} pendingVendor={pending} />;
  }
  if (vendor.isPending || vendor.isError) return pending;
  return <StateSurface kind="not-found" title="Partner unavailable" message="This vendor is no longer available. Return to Home to keep browsing." />;
}

export default function VendorRoute() {
  const { id, offer, offerId, branch } = useLocalSearchParams<{ id: string; offer?: string; offerId?: string; branch?: string }>();
  useCatalogue(false);
  const deal = deals.find(item => item.vendorId === String(id));
  if (deal) return <DealDetail loadedDeal={deal} />;
  if (/^\d+$/.test(String(id || ''))) return <Redirect href={{ pathname: '/deal/[id]', params: { id: String(id), offer, offerId, branch } }} />;
  return id ? <VendorFromCloud id={String(id)} /> : <StateSurface kind="not-found" title="Partner unavailable" />;
}
