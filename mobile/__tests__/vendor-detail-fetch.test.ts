import { fetchVendorDeal } from '@/lib/backend';
import { getSupabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), supabaseConfigured: true }));

it('reads one vendor and its related rows in a single request', async () => {
  const vendor = {
    id: 'vendor-a', name: 'A', category_id: 'food', status: 'Active', catalogue_deal_id: 1,
    payload: { menuImages: ['https://example.com/page-2.webp', 7, 'file:///private/page.webp', 'https://example.com/page-1.webp'] },
    offers: [{ id: 'expired', vendor_id: 'vendor-a', active: true, sort_order: 0, ends_at: '2020-01-01T00:00:00Z' },
      { id: 'offer-a', vendor_id: 'vendor-a', title: 'Offer', active: true, sort_order: 1 }],
    locations: [{ id: 'branch-a', vendor_id: 'vendor-a', address: 'Main Street' }],
    category: { id: 'food', name: 'Food', active: true, sort_order: 0 },
    assignments: [{ vendor_id: 'vendor-a', category_id: 'food', subcategory_id: 'cafes', subcategory: { id: 'cafes', category_id: 'food', name: 'Cafes', sort_order: 0 } }],
    category_assignments: [{ vendor_id: 'vendor-a', category_id: 'coffee', category: { id: 'coffee', name: 'Coffee', sort_order: 1 } }],
  };
  const query = {
    select: jest.fn().mockReturnThis(), eq: jest.fn().mockReturnThis(), order: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn(async () => ({ data: vendor, error: null })),
  };
  const from = jest.fn(() => query);
  jest.mocked(getSupabase).mockReturnValue({ from } as unknown as ReturnType<typeof getSupabase>);
  expect(await fetchVendorDeal('vendor-a')).toMatchObject({
    vendorId: 'vendor-a', categoryIds: ['food', 'coffee'], keywords: 'Food Coffee Cafes',
    menuImages: ['https://example.com/page-2.webp', 'https://example.com/page-1.webp'],
    locations: [{ id: 'branch-a', address: 'Main Street' }],
    offers: [{ id: 'offer-a', index: 1 }],
  });
  expect(from).toHaveBeenCalledTimes(1);
  expect(from).toHaveBeenCalledWith('kouponly_vendors');
  expect(query.eq.mock.calls).toEqual([['id', 'vendor-a'], ['status', 'Active']]);
});

it('uses the scoped reads when a backend lacks the embedded relationships', async () => {
  const filters: string[][] = [];
  const tables: Record<string, object[]> = {
    kouponly_vendors: [{ id: 'vendor-a', name: 'A', category_id: 'food', status: 'Active', catalogue_deal_id: 1, payload: { menuImages: ['https://example.com/page-2.webp', 7, 'file:///private/page.webp', 'https://example.com/page-1.webp'] } }],
    kouponly_offers: [{ id: 'offer-a', vendor_id: 'vendor-a', title: 'Offer', active: true }],
    kouponly_categories: [{ id: 'food', name: 'Food', active: true }],
  };
  jest.mocked(getSupabase).mockReturnValue({
    from: (table: string) => {
      const query = {
        select: () => query,
        order: () => query,
        eq: (column: string, value: string) => { filters.push([table, column, value]); return query; },
        maybeSingle: async () => ({ data: null, error: { code: 'PGRST200' } }),
        then: (resolve: (value: unknown) => unknown) => Promise.resolve({ data: tables[table] ?? [], error: null }).then(resolve),
      };
      return query;
    },
  } as unknown as ReturnType<typeof getSupabase>);
  expect(await fetchVendorDeal('vendor-a')).toMatchObject({ vendorId: 'vendor-a', menuImages: ['https://example.com/page-2.webp', 'https://example.com/page-1.webp'], offers: [{ id: 'offer-a' }] });
  expect(filters).toEqual(expect.arrayContaining([
    ['kouponly_vendors', 'id', 'vendor-a'],
    ...['offers', 'vendor_locations', 'vendor_subcategories', 'vendor_categories']
      .map(table => ['kouponly_' + table, 'vendor_id', 'vendor-a']),
  ]));
  tables.kouponly_offers = [{ id: 'expired', vendor_id: 'vendor-a', active: true, ends_at: '2020-01-01T00:00:00Z' }];
  expect(await fetchVendorDeal('vendor-a')).toMatchObject({ vendorId: 'vendor-a', name: 'A', offers: [] });
});
