import React from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { AppThemeProvider } from '../context/AppThemeContext';
import { LocaleProvider } from '../context/LocaleContext';
import { queryClient } from '../utils/queryClient';
import { TabBarVisibilityProvider } from '../components/TabBarScrollVisibility';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '../lib/auth';
import { StoreProvider } from '../lib/store';
import VendorSearchScreen from '../app/kouponly/search';
import HomeScreen from '../app/(tabs)/index';
import SavedScreen from '../components/screens/saved-screen';
import WorkScreen from '../app/work';
import { router } from 'expo-router';
import { loadFixture, clearFixture, fixture } from '../test/catalogue-fixture';
import { fetchVendorMapLocations } from '../lib/nearby-vendors';
import { CatalogueProvider } from '../lib/catalogue';
import { NearbyProvider } from '../lib/nearby';
import { RedemptionSheet } from '../components/RedemptionSheet';
import * as couponlyBackend from '../lib/couponlyBackend';
import { getPendingVerification, savePendingVerification } from '../lib/verification-pending';
import * as Location from 'expo-location';

jest.mock('posthog-react-native', () => ({usePostHog: () => ({capture: jest.fn()})}));

jest.mock('../lib/backend',()=>({...jest.requireActual('../lib/backend'),fetchCloudCatalogue:jest.fn(async()=>({...jest.requireActual('../test/catalogue-fixture').fixture(),heroSlides:[],rewards:[],source:'cloud',updatedAt:0})),subscribeToCatalogue:()=>({unsubscribe:jest.fn()})}));
let mockHomeOrder: string[] | undefined;
jest.mock('../lib/supabase', () => ({
  ...jest.requireActual('../lib/supabase'),
  getPublicSupabase: () => ({ from: (table: string) => ({ select: () => ({
    eq: () => ({ order: () => ({ abortSignal: async () => ({
      data: require('../test/catalogue-fixture').fixture().categories.map((row: { id: string; name: string; icon: string }) => ({ id: row.id, name: row.name, icon: row.icon })),
      error: null,
    }) }) }),
    in: () => ({ abortSignal: async () => ({
      data: table === 'kouponly_cms_documents' ? [{ id: 'homeLayout', payload: { enabledSections: mockHomeOrder } }] : [],
      error: null,
    }) }),
  }) }) }),
}));
jest.mock('expo-location', () => ({
  Accuracy: { Balanced: 3 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ status: 'denied', canAskAgain: false })),
  requestForegroundPermissionsAsync: jest.fn(),
  hasServicesEnabledAsync: jest.fn(async () => true),
  getCurrentPositionAsync: jest.fn(async () => ({ coords: { latitude: 25.3, longitude: 51.5 } })),
}));
jest.mock('../lib/nearby-vendors', () => ({
  fetchVendorMapLocations: jest.fn(async () => [{
    ...require('../test/catalogue-fixture').fixture().deals[0],
    name: 'Nearby Test Kitchen', vendorId: 'vendor-1', locationId: 'branch-1', latitude: 25.31, longitude: 51.51,
  }]),
}));
beforeEach(() => { mockHomeOrder = undefined; loadFixture(); });
const frame = { x: 0, y: 0, width: 393, height: 852 };
const wrapper = (node: React.ReactNode) => render(<SafeAreaProvider initialMetrics={{ frame, insets: { top: 59, left: 0, right: 0, bottom: 34 } }}><AppThemeProvider><LocaleProvider><TabBarVisibilityProvider><QueryClientProvider client={queryClient}><CatalogueProvider><NearbyProvider><AuthProvider><StoreProvider>{node}</StoreProvider></AuthProvider></NearbyProvider></CatalogueProvider></QueryClientProvider></TabBarVisibilityProvider></LocaleProvider></AppThemeProvider></SafeAreaProvider>);
afterEach(async () => { cleanup(); queryClient.clear(); clearFixture(); await AsyncStorage.clear(); });

describe('mobile showcase states', () => {
  it('loads nearby offers on Home with an existing location grant', async () => {
    mockHomeOrder = ['nearby-vendors'];
    (Location.getForegroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'granted', canAskAgain: true });
    const view = await wrapper(<HomeScreen />);
    await fireEvent.press(await view.findByLabelText(/^Nearby Test Kitchen/));
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/kouponly/vendor/[id]',
      params: expect.objectContaining({ id: 'vendor-1', branch: 'branch-1' }),
    });
    expect(view.queryByText('Location access needed')).toBeNull();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('ranks the ten closest vendors with an available branch offer', async () => {
    mockHomeOrder = ['nearby-vendors'];
    jest.mocked(Location.getForegroundPermissionsAsync).mockResolvedValueOnce({ status: 'granted', canAskAgain: true, granted: true, expires: 'never' } as Location.LocationPermissionResponse);
    const deal = fixture().deals[0];
    const offer = deal.offers![0];
    const branch = (rank: number) => ({
      ...deal, name: `Partner ${rank}`, vendorId: `rank-${rank}`, locationId: `branch-${rank}`,
      latitude: 25.3, longitude: 51.5 + rank / 1000, offers: [offer],
    });
    const nearest = branch(1);
    jest.mocked(fetchVendorMapLocations).mockResolvedValueOnce([
      ...Array.from({ length: 12 }, (_, index) => branch(12 - index)),
      { ...nearest, locationId: 'empty-nearest-branch', longitude: 51.5001, offers: [] },
      { ...branch(0), name: 'Sold Out Partner', offers: [{ ...offer, redemptionLimit: 1, redemptionCount: 1 }] },
    ]);

    const view = await wrapper(<HomeScreen />);
    await view.findByLabelText(/^Partner 1\b/);
    const cards = view.getAllByLabelText(/^Partner \d+\b/);
    expect(cards.map(card => card.props.accessibilityLabel.match(/^Partner \d+/)[0]))
      .toEqual(Array.from({ length: 10 }, (_, index) => `Partner ${index + 1}`));
    expect(view.queryByLabelText(/^Sold Out Partner/)).toBeNull();
    await fireEvent.press(cards[0]);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/kouponly/vendor/[id]',
      params: { id: nearest.vendorId, branch: nearest.locationId, offerId: offer.id },
    });
  });

  it('renders only the Home sections selected by the CMS', async () => {
    const backend = require('../lib/backend');
    backend.fetchCloudCatalogue.mockClear();
    mockHomeOrder = ['categories'];
    const view = await wrapper(<HomeScreen />);
    await waitFor(() => {
      expect(view.getByTestId('category-scroll-crunch')).toBeTruthy();
    });
    expect(view.queryByText('Top Brands')).toBeNull();
    expect(backend.fetchCloudCatalogue).not.toHaveBeenCalled();
  });

  it.each([
    [{ first_name: ' Asha ', full_name: 'Different Name' }, 'Old Name', 'Hi Asha'],
    [{ full_name: '  Asha   Joseph ' }, 'Old Name', 'Hi Asha'],
    [{ full_name: '' }, '  Asha Joseph ', 'Hi Asha'],
    [{ full_name: '' }, undefined, 'Search offers, places and brands'],
    [{ first_name: 'Asha', full_name: 'Asha Joseph' }, null, 'Search offers, places and brands'],
  ])('uses the signed-in profile for the Home greeting (%#)', async (profile, fullName, placeholder) => {
    const auth = jest.spyOn(require('../lib/auth'), 'useAuth').mockReturnValue({
      user: fullName === null ? null : { id: 'student', user_metadata: { full_name: fullName } },
    });
    const profileHook = jest.spyOn(require('../lib/profile'), 'useProfile').mockReturnValue({ profile });
    try {
      const view = await wrapper(<HomeScreen />);
      await waitFor(() => expect(view.getByTestId('home-search').props.placeholder).toBe(placeholder), { timeout: 3500 });
    } finally {
      auth.mockRestore();
      profileHook.mockRestore();
    }
  });

  it('submits the home search query on Enter', async () => {
    const view = await wrapper(<HomeScreen />);
    expect(view.getByTestId('home-search')).toBeTruthy();
    await fireEvent.changeText(view.getByTestId('home-search'), '  lunch  ');
    await fireEvent(view.getByTestId('home-search'),'submitEditing');
    expect(router.push).toHaveBeenCalledWith({pathname:'/kouponly/search',params:{q:'lunch'}});
  });
  it('shows suggested vendors for an unmatched home search', async () => {
    const view = await wrapper(<HomeScreen />);
    await fireEvent.changeText(view.getByTestId('home-search'), 'Missing restaurant');
    expect(view.queryByText('Can’t find it? Suggest a restaurant')).toBeNull();
    const suggestion = await view.findByText('Test Kitchen');
    await fireEvent.press(suggestion);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/kouponly/vendor/[id]', params: { id: 'vendor-1' } });
  });
  it('returns Home to the top when its tab is pressed', async () => {
    const listeners = new Map<string, () => void>();
    const navigation = jest.spyOn(require('expo-router'), 'useNavigation').mockReturnValue({ addListener: (event: string, callback: () => void) => { listeners.set(event, callback); return () => {}; } } as any);
    try {
      const view = await wrapper(<HomeScreen />);
      await fireEvent.changeText(view.getByTestId('home-search'), 'Rice');
      await act(async () => listeners.get('tabPress')?.());
      expect(listeners.has('tabPress')).toBe(true);
      expect(view.getByTestId('home-search').props.value).toBe('');
    } finally { navigation.mockRestore(); }
  });
  it('uses the source image-card search results and popular recommendations', async () => {
    const view = await wrapper(<VendorSearchScreen />);
    const input = view.getByTestId('vendor-search-input');
    await fireEvent.changeText(input, 'Rice');
    expect(view.getByLabelText('Test Kitchen')).toBeTruthy();
    await fireEvent(input, 'submitEditing');
    expect(view.getByLabelText('Test Kitchen')).toBeTruthy();
    await fireEvent.changeText(input, 'no matching partner');
    await fireEvent(input, 'submitEditing');
    await waitFor(() => expect(view.getByText('Suggested offers')).toBeTruthy());
    expect(view.getByLabelText('Test Kitchen')).toBeTruthy();
    expect(view.queryByLabelText('Suggest a restaurant')).toBeNull();
  });
  it('shows database main categories on Home', async () => {
    const view = await wrapper(<HomeScreen />);
    await waitFor(() => expect(view.getByLabelText('Food')).toBeTruthy());
    expect(view.getByLabelText('Stays')).toBeTruthy();
  });
  it('shows and opens the pending verification banner from stored Supabase request state', async () => {
    jest.spyOn(couponlyBackend, 'getCouponlyVerificationStatus').mockResolvedValue({ status: 'pending', requestId: 'request-1', rejectionReason: null, role: 'student' });
    await savePendingVerification({ email: 'student@example.edu', role: 'student', requestId: 'request-1', statusToken: 'status-token' });
    expect(await getPendingVerification()).toMatchObject({ requestId: 'request-1' });
    const view = await wrapper(<HomeScreen />);
    await waitFor(() => expect(view.getByText('Verification in Progress')).toBeTruthy());
    await fireEvent.press(view.getByText('Verification in Progress'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/kouponly/onboarding', params: { flow: 'verification', step: 'status', requestId: 'request-1', email: 'student@example.edu', statusToken: 'status-token' } });
  });
  it('labels the saved vendor section Saved Discounts for guest users', async () => {
    const view = await wrapper(<SavedScreen />);
    await waitFor(() => expect(view.getByText('Sign in to sync saved vendors across devices.')).toBeTruthy());
    expect(view.getByText('Saved Discounts')).toBeTruthy();
    expect(view.queryByText('Saved Vendors')).toBeNull();
    expect(view.getByText('Redemption History')).toBeTruthy();
  });
  it('routes the legacy work link to the source Explore map', async () => {
    await wrapper(<WorkScreen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/kouponly/map'));
  });
  it.each(['online','inStore'] as const)('offers a dismissible registration prompt for %s redemption', async (mode) => {
    const close = jest.fn();
    const view = await wrapper(<RedemptionSheet visible id="deal-101-1" title="Test Kitchen" mode={mode} onClose={close}/>);
    await waitFor(()=>expect(view.getByText('Create an account to redeem this discount')).toBeTruthy());
    expect(view.getByText('Sign Up')).toBeTruthy();
    expect(view.getByText('Log In')).toBeTruthy();
    await fireEvent.press(view.getByText('Continue Browsing'));
    expect(close).toHaveBeenCalledTimes(1);
    expect(view.queryByTestId('confirm-redemption')).toBeNull();
    expect(view.queryByPlaceholderText(/PIN/)).toBeNull();
  });
});
