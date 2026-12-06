import { queryOptions } from '@tanstack/react-query';
import { fetchVendorDeal } from '@/lib/backend';
import { deals } from '@/lib/data';
import { queryClient } from './queryClient';

export type VendorPreview = { name: string; image?: string; logo?: string };
export const vendorPreviewKey = (id: string) => ['vendor-preview', id] as const;

export const vendorDetailOptions = (id: string) => queryOptions({
  queryKey: ['vendor-detail', id] as const,
  queryFn: () => fetchVendorDeal(id),
  staleTime: 15_000,
  refetchOnMount: true,
});

export function prepareVendorDetail(id: string, preview: VendorPreview) {
  if (!id || /^\d+$/.test(id) || deals.some(deal => deal.vendorId === id)) return;
  const { name, image, logo } = preview;
  queryClient.setQueryData(vendorPreviewKey(id), { name, image, logo });
  void queryClient.prefetchQuery(vendorDetailOptions(id));
}
