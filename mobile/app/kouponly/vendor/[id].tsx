import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useCatalogue } from '@/lib/catalogue';
import { deals } from '@/lib/data';
import DealDetail from '@/app/deal/[id]';
import { StateSurface } from '@/components/StateSurface';
import { vendorDetailOptions, vendorPreviewKey, type VendorPreview } from '@/utils/vendorQueries';
import { localEventsUrl, localEventRequest } from '@/lib/local-events';
import { eventImage, eventQueries } from '@/lib/events';
import type { Deal } from '@/lib/data';
import { useMemo } from 'react';

function LocalEventVendor({ id, eventId }: { id: string; eventId?: string }) {
  const vendors = useQuery({ queryKey: ['local-event-vendors'], queryFn: () => localEventRequest<{id:string;name:string}[]>('vendors') });
  const events = useQuery(eventQueries.list(id));
  const vendor = vendors.data?.find(row => row.id === id);
  const deal = useMemo<Deal | undefined>(() => {
    if (!vendor) return undefined;
    const event = events.data?.find(row => row.id === eventId) ?? events.data?.[0];
    return { id: 1, vendorId: id, name: vendor.name, place: event?.location || '',
      category: event?.category || '', image: eventImage(event?.image_path) || '',
      description: event?.description || '', distance: '', distanceKm: 0, rating: '',
      offer: '', saving: '', offerValue: 0, newest: 0, trend: 0, offers: [] };
  }, [vendor, events.data, eventId, id]);
  if (vendors.isPending) return <StateSurface kind="loading"/>;
  if (!deal) return <StateSurface kind="not-found" title="Local vendor unavailable"/>;
  return <DealDetail loadedDeal={deal}/>;
}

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
  const { id, offer, offerId, branch, eventId } = useLocalSearchParams<{ id: string; offer?: string; offerId?: string; branch?: string; eventId?: string }>();
  useCatalogue(false);
  if (localEventsUrl && String(id).startsWith('local-demo-')) return <LocalEventVendor id={String(id)} eventId={eventId}/>;
  const deal = deals.find(item => item.vendorId === String(id));
  if (deal) return <DealDetail loadedDeal={deal} />;
  if (/^\d+$/.test(String(id || ''))) return <Redirect href={{ pathname: '/deal/[id]', params: { id: String(id), offer, offerId, branch } }} />;
  return id ? <VendorFromCloud id={String(id)} /> : <StateSurface kind="not-found" title="Partner unavailable" />;
}
