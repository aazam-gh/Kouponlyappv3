import AsyncStorage from '@react-native-async-storage/async-storage';
import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, render, waitFor } from '@testing-library/react-native';
import { Text } from 'react-native';
import { useHomeContent } from '@/utils/useHomeContent';
import { queryClient } from '@/utils/queryClient';

const mockCategories = jest.fn();
const mockEditorial = jest.fn();
const mockPreviews = jest.fn();
jest.mock('@/lib/supabase', () => ({
  getPublicSupabase: () => ({
    rpc: () => ({ abortSignal: mockPreviews }),
    from: () => ({ select: () => ({
      eq: () => ({ order: () => ({ abortSignal: mockCategories }) }),
      in: () => ({ abortSignal: mockEditorial }),
    }) }),
  }),
}));

const categoryKey = 'kouponly.home.categories.v1';
const editorialKey = 'kouponly.home.editorial.v1';
const previewKey = 'kouponly.home.previews.v1';
const previewData = { newDeals: [{ id: 'vendor', vendorId: 'vendor', name: 'Local offer' }], trending: [], brands: [] };

function Probe() {
  const { categories, editorial, previews } = useHomeContent();
  return <>
    <Text>{categories.data?.[0]?.name ?? 'No category'}</Text>
    <Text>{editorial.data?.order.join(',') ?? 'No layout'}</Text>
    <Text>{previews.data?.newDeals[0]?.name ?? 'No preview'}</Text>
  </>;
}
const showHome = () => render(<QueryClientProvider client={queryClient}><Probe /></QueryClientProvider>);
beforeEach(async () => {
  await AsyncStorage.clear(); queryClient.clear(); jest.clearAllMocks();
  mockPreviews.mockResolvedValue({ data: previewData, error: null });
});
afterEach(() => { cleanup(); queryClient.clear(); });

it('stores the public home data and restores it while a failed refresh is pending', async () => {
  mockCategories.mockResolvedValueOnce({ data: [{ id: 'food', name: 'Food', image_path: '' }], error: null });
  mockEditorial.mockResolvedValueOnce({ data: [{ id: 'homeLayout', payload: { enabledSections: ['categories'] } }], error: null });
  const online = await showHome();
  await online.findByText('Food');
  await waitFor(async () => expect(await AsyncStorage.getItem(editorialKey)).toContain('categories'));
  await online.unmount();
  queryClient.clear();

  mockCategories.mockResolvedValue({ error: new Error('Offline') });
  mockEditorial.mockResolvedValue({ error: new Error('Offline') });
  const offline = await showHome();
  await offline.findByText('Food');
  await offline.findByText('categories');
  await waitFor(() => expect(mockCategories).toHaveBeenCalledTimes(2));
  expect(offline.getByText('Food')).toBeTruthy();
});

it('discards expired and malformed snapshots', async () => {
  await AsyncStorage.setItem(categoryKey, JSON.stringify({ savedAt: Date.now() - 25 * 3600_000, data: [{ id: 'old', name: 'Expired food' }] }));
  await AsyncStorage.setItem(editorialKey, 'broken json');
  await AsyncStorage.setItem(previewKey, JSON.stringify({ savedAt: Date.now() - 6 * 60_000, data: previewData }));
  mockCategories.mockResolvedValue({ error: new Error('Offline') });
  mockEditorial.mockResolvedValue({ error: new Error('Offline') });
  mockPreviews.mockResolvedValue({ error: new Error('Offline') });
  const view = await showHome();
  await waitFor(() => expect(mockEditorial).toHaveBeenCalled());
  expect(view.queryByText('Expired food')).toBeNull();
  expect(view.getByText('No layout')).toBeTruthy();
  expect(view.getByText('No preview')).toBeTruthy();
});

it('starts all network reads while storage is pending and preserves the newer response', async () => {
  let restore!: (entries: [string, string | null][]) => void;
  jest.mocked(AsyncStorage.multiGet).mockImplementationOnce(() => new Promise(resolve => { restore = resolve; }));
  mockCategories.mockResolvedValue({ data: [{ id: 'food', name: 'Fresh category' }], error: null });
  mockEditorial.mockResolvedValue({ data: [{ id: 'homeLayout', payload: { enabledSections: ['new-deals'] } }], error: null });
  const view = await showHome();
  await view.findByText('Fresh category');
  await view.findByText('Local offer');
  await act(async () => restore([[categoryKey, JSON.stringify({ savedAt: Date.now(), data: [{ id: 'food', name: 'Cached category' }] })]]));
  expect(view.getByText('Fresh category')).toBeTruthy();
  expect(view.queryByText('Cached category')).toBeNull();
});

it('shows recent cached deals before editorial or previews finish refreshing', async () => {
  const savedAt = Date.now();
  await AsyncStorage.multiSet([
    [editorialKey, JSON.stringify({ savedAt, data: { order: ['new-deals'], banners: [] } })],
    [previewKey, JSON.stringify({ savedAt, data: previewData })],
  ]);
  mockCategories.mockResolvedValue({ data: [], error: null });
  let finishRefresh!: (value: { error: Error }) => void;
  const refresh = new Promise(resolve => { finishRefresh = resolve; });
  mockEditorial.mockReturnValueOnce(refresh);
  mockPreviews.mockReturnValueOnce(refresh);
  const view = await showHome();
  await view.findByText('new-deals');
  expect(view.getByText('Local offer')).toBeTruthy();
  expect(mockPreviews).toHaveBeenCalledTimes(1);
  await act(async () => finishRefresh({ error: new Error('Offline') }));
  expect(view.getByText('Local offer')).toBeTruthy();
});
