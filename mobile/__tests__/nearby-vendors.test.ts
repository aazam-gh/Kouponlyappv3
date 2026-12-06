import { locations, offers, taxonomy, vendor } from '../test/catalogue-fixture';

const mockBounds = jest.fn();
const mockFrom = jest.fn();
const rows: Record<string, unknown[]> = {
  kouponly_vendors: [vendor],
  kouponly_offers: offers,
  kouponly_vendor_locations: [{ ...locations[0], latitude: 9.9819, longitude: 76.2822 }],
  kouponly_categories: taxonomy.categories,
  kouponly_subcategories: taxonomy.subcategories,
  kouponly_vendor_subcategories: taxonomy.assignments,
};

jest.doMock('../lib/supabase', () => ({
  getPublicSupabase: () => ({
    from: (table: string) => {
      mockFrom(table);
      const query: any = {
        select: () => query,
        eq: () => query,
        order: () => query,
        or: () => query,
        gte: (...args: unknown[]) => { mockBounds(args); return query; },
        lte: (...args: unknown[]) => { mockBounds(args); return query; },
        then: (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
          Promise.resolve({ data: rows[table] ?? [], error: null }).then(resolve, reject),
      };
      return query;
    },
  }),
}));

const { fetchVendorMapLocations } = require('../lib/nearby-vendors') as typeof import('../lib/nearby-vendors');

it('loads valid vendors outside Qatar when they are within the requested viewport', async () => {
  const result = await fetchVendorMapLocations(undefined, { south: 9, north: 11, west: 75, east: 77 });

  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({ vendorId: 'vendor-1', latitude: 9.9819, longitude: 76.2822 });
  expect(mockBounds.mock.calls.map(([args]) => args)).toEqual([['latitude', 9], ['latitude', 11], ['longitude', 75], ['longitude', 77]]);
});

it('reuses marketplace data and reads only branches for the next viewport', async () => {
  const { queryClient } = require('../utils/queryClient') as typeof import('../utils/queryClient');
  queryClient.clear();
  mockFrom.mockClear();
  const first = { south: 9, north: 11, west: 75, east: 77 };
  await fetchVendorMapLocations(undefined, first);
  expect(mockFrom).toHaveBeenCalledTimes(6);
  mockFrom.mockClear();
  await fetchVendorMapLocations(undefined, { ...first, north: 12 });
  expect(mockFrom.mock.calls).toEqual([['kouponly_vendor_locations']]);
  queryClient.clear();
});
