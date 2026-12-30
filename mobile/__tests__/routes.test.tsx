jest.mock('../components/events/EventSections', () => ({ HomeEvents: () => null, VendorEvents: () => null }));
import React from "react";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react-native";
import { Alert, StyleSheet } from 'react-native';
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StoreProvider } from "../lib/store";
import { NearbyProvider } from "../lib/nearby";
import { router, useLocalSearchParams } from "expo-router";
import { fixture, loadFixture, clearFixture } from '../test/catalogue-fixture';
import MapScreen from "../components/screens/explore-screen";
import MeScreen from "../app/(tabs)/me";

import DealScreen from "../app/deal/[id]";
import VendorRoute from "../app/kouponly/vendor/[id]";
import VendorsScreen from '../app/vendors';
import { QueryClientProvider } from '@tanstack/react-query';
import { CatalogueProvider } from '../lib/catalogue';
import { fetchCloudCatalogue, fetchVendorDeal } from '../lib/backend';
import { queryClient } from '../utils/queryClient';
import { homeQueryOptions } from '../utils/homeQueries';
import { prepareVendorDetail } from '../utils/vendorQueries';
import HistoryScreen from '../app/kouponly/history';
import * as Location from 'expo-location';
import { fetchVendorMapLocations } from '../lib/nearby-vendors';

jest.mock('../lib/benefits', () => ({ useBenefits: () => ({benefits: null, isAdmin: false}), isCouponOfferUsed: () => false }));
jest.mock('../lib/backend', () => ({ ...jest.requireActual('../lib/backend'), fetchCloudCatalogue: jest.fn(), fetchVendorDeal: jest.fn() }));

jest.mock('supercluster', () => ({
  __esModule: true,
  default: class {
    points: any[] = [];
    load(points: any[]) { this.points = points; }
    getClusters() {
      if (this.points.length < 2) return this.points;
      const longitude = this.points.reduce((sum, point) => sum + point.geometry.coordinates[0], 0) / this.points.length;
      const latitude = this.points.reduce((sum, point) => sum + point.geometry.coordinates[1], 0) / this.points.length;
      return [{ type: 'Feature', id: 'cluster-test', properties: { cluster: true, cluster_id: 1, point_count: this.points.length }, geometry: { type: 'Point', coordinates: [longitude, latitude] } }];
    }
    getLeaves() { return this.points; }
  },
}));

jest.mock('../context/AppThemeContext', () => ({ useAppTheme: () => ({ isDark: false, theme: { background: '#fff', surfaceElevated: '#fff', cardMuted: '#f1f4ef', brand: '#18b852', brandText: '#128a43', text: '#0a0f0c', mutedText: '#5f6861', border: '#e2e8e1', icon: '#111713', danger: '#d92d20', actionSolid: '#0e7a38', onActionSolid: '#fff' } }) }));
jest.mock('../context/LocaleContext', () => ({ useAppLocale: () => ({ locale: 'en', isRTL: false }) }));
jest.mock('../lib/auth', () => ({ useAuth: () => ({ user: null, signOut: jest.fn(async () => {}) }) }));
jest.mock('../lib/profile', () => ({ useProfile: () => ({ profile: { full_name: '', email: '' }, avatarUrl: null }) }));

jest.mock('expo-crypto',()=>({randomUUID:jest.fn(()=>'12345678-1234-1234-1234-123456789012')}));
jest.mock('react-native-maps',()=>({__esModule:true,default:require('react-native').View,Marker:require('react-native').View,Callout:require('react-native').View}));
jest.mock('expo-location',()=>({Accuracy:{Balanced:1},getForegroundPermissionsAsync:jest.fn(async()=>({status:'granted',canAskAgain:true})),requestForegroundPermissionsAsync:jest.fn(async()=>({status:'granted',canAskAgain:true})),hasServicesEnabledAsync:jest.fn(async()=>true),getCurrentPositionAsync:jest.fn(async()=>({coords:{latitude:10,longitude:76}}))}));
jest.mock('../lib/nearby-vendors',()=>({fetchNearbyFoodOffers:jest.fn(async()=>[]),fetchVendorMapLocations:jest.fn(async()=>[
  {...require('../test/catalogue-fixture').fixture().deals[0],vendorId:'vendor-1',locationId:'branch-1',branchName:'Waterfront',latitude:25.2854,longitude:51.531},
  {...require('../test/catalogue-fixture').fixture().deals[0],vendorId:'vendor-1',locationId:'branch-2',branchName:'Marina',place:'Marina road',latitude:25.2855,longitude:51.5311},
])}));
beforeEach(loadFixture);
const params = useLocalSearchParams as jest.Mock;
const frame = { x: 0, y: 0, width: 393, height: 852 };
const wrap = async (node: React.ReactNode) => render(
  <SafeAreaProvider initialMetrics={{ frame, insets: { top: 59, left: 0, right: 0, bottom: 34 } }}>
    <NearbyProvider><StoreProvider>{node}</StoreProvider></NearbyProvider>
  </SafeAreaProvider>,
);

afterEach(() => {
  cleanup();
  clearFixture();
  queryClient.clear();
  params.mockReturnValue({});
  jest.clearAllMocks();
});

describe("reachable route coverage", () => {
  it('opens the nearby directory on Nearest with the closest eligible branches first', async () => {
    const deal = fixture().deals[0];
    const offer = deal.offers![0];
    const branches = Array.from({ length: 12 }, (_, index) => ({
      ...deal, name: `Nearby partner ${index + 1}`, vendorId: `nearby-${index + 1}`,
      locationId: `branch-${index + 1}`, latitude: 10, longitude: 76 + (index + 1) / 1000,
      trend: 12 - index, offers: [offer],
    }));
    jest.mocked(fetchVendorMapLocations).mockResolvedValueOnce([
      ...[...branches].reverse(),
      { ...branches[0], locationId: 'branch-without-offers', longitude: 76, offers: [] },
      { ...branches[1], vendorId: 'sold-out', name: 'Sold out', offers: [{ ...offer, redemptionCount: 1, redemptionLimit: 1 }] },
    ]);
    params.mockReturnValue({ section: 'nearby' });

    const view = await wrap(<QueryClientProvider client={queryClient}><CatalogueProvider><VendorsScreen /></CatalogueProvider></QueryClientProvider>);
    const nearestCard = await view.findByLabelText(/^Nearby partner 1\. 0\.11 km/);
    expect(view.getByRole('button', { name: /Nearest/, selected: true })).toBeTruthy();
    const initialCards = view.getAllByLabelText(/^Nearby partner /);
    expect(initialCards.map(card => card.props.accessibilityLabel.split('.')[0]))
      .toEqual(branches.slice(0, initialCards.length).map(branch => branch.name));
    expect(view.queryByLabelText(/^Sold out/)).toBeNull();
    await fireEvent.press(nearestCard);
    expect(router.push).toHaveBeenCalledWith({
      pathname: '/kouponly/vendor/[id]',
      params: { id: 'nearby-1', branch: 'branch-1', offerId: offer.id },
    });
  });

  it('opens the vendor header during a shared detail request and reuses the completed deal on reopen', async () => {
    const deal = { ...fixture().deals[0], vendorId: 'cloud-vendor', name: 'Vendor from the network' };
    let complete!: (value: typeof deal) => void;
    jest.mocked(fetchVendorDeal).mockImplementationOnce(() => new Promise(resolve => { complete = resolve; }));
    params.mockReturnValue({ id: deal.vendorId });
    prepareVendorDetail(deal.vendorId, { name: 'Vendor from the card', image: 'https://example.test/vendor.webp' });
    const open = () => wrap(<QueryClientProvider client={queryClient}><VendorRoute /></QueryClientProvider>);
    const view = await open();
    expect(view.getByText('Vendor from the card')).toBeTruthy();
    expect(view.getByTestId('offer-image')).toBeTruthy();
    expect(view.queryByText('Available Promos')).toBeNull();
    expect(fetchVendorDeal).toHaveBeenCalledTimes(1);
    await act(async () => complete(deal));
    expect(await view.findByText('Vendor from the network')).toBeTruthy();
    expect(view.getByText('Available Promos')).toBeTruthy();
    await view.unmount();
    const reopened = await open();
    expect(reopened.getByText('Available Promos')).toBeTruthy();
    expect(fetchVendorDeal).toHaveBeenCalledTimes(1);
  });

  it('opens Top Brands on Top with the full Home order before covers are available', async () => {
    const brands = ['Brand Zulu', 'Brand Alpha', 'Brand Delta', 'Brand Bravo'].map((name, index) => ({
      id: `brand-${index}`, vendorId: `brand-vendor-${index}`, name, isActive: true, logoUrl: '',
    }));
    queryClient.setQueryData(homeQueryOptions.previews().queryKey, { brands, newDeals: [], trending: [] });
    const coverKey = homeQueryOptions.brandCovers(brands.map(brand => brand.vendorId).sort()).queryKey;
    let finishCovers!: (covers: Record<string, string>) => void;
    const loadingCovers = queryClient.fetchQuery({ queryKey: coverKey, queryFn: () => new Promise<Record<string, string>>(resolve => { finishCovers = resolve; }) });
    params.mockReturnValue({ section: 'brands' });
    const view = await wrap(<QueryClientProvider client={queryClient}><CatalogueProvider><VendorsScreen /></CatalogueProvider></QueryClientProvider>);
    expect(view.getByRole('button', { name: /Top/, selected: true })).toBeTruthy();
    expect(view.getAllByLabelText(/^Brand /).map(card => card.props.accessibilityLabel)).toEqual(brands.map(brand => brand.name));
    expect(fetchCloudCatalogue).not.toHaveBeenCalled();
    await act(async () => { finishCovers({ 'brand-vendor-0': 'https://example.test/cover.webp' }); await loadingCovers; });
    expect(view.getAllByLabelText(/^Brand /).map(card => card.props.accessibilityLabel)).toEqual(brands.map(brand => brand.name));
  });

  it('opens New Deals on Top with the Home cards first and all other eligible deals by New Deals priority', async () => {
    const catalogue = fixture();
    const deal = catalogue.deals[0];
    const candidates = [
      { ...deal, id: 102, vendorId: 'extra-later', name: 'Deal Alpha', newest: 6, trend: 1 },
      { ...deal, id: 103, vendorId: 'extra-earlier', name: 'Deal Zulu', newest: 5, trend: 9 },
      { ...deal, id: 104, vendorId: 'home-second', name: 'Deal Home Second', newest: 1, trend: 3 },
      { ...deal, id: 105, vendorId: 'home-first', name: 'Deal Home First', newest: 2, trend: 4 },
      { ...deal, id: 106, vendorId: 'without-offer', name: 'Deal Without Offer', newest: 3, offers: [] },
      { ...deal, id: 107, vendorId: 'without-priority', name: 'Deal Without Priority', newest: 0 },
    ];
    jest.mocked(fetchCloudCatalogue).mockResolvedValueOnce({
      ...catalogue, deals: candidates, heroSlides: [], rewards: [], source: 'cloud', updatedAt: Date.now(),
    });
    const newDeals = [candidates[3], candidates[2]].map(({ id, vendorId, name }) => ({ id: String(id), vendorId, name }));
    queryClient.setQueryData(homeQueryOptions.previews().queryKey, { brands: [], newDeals, trending: [] });
    params.mockReturnValue({ section: 'new' });

    const view = await wrap(<QueryClientProvider client={queryClient}><CatalogueProvider><VendorsScreen /></CatalogueProvider></QueryClientProvider>);
    await view.findByLabelText('Deal Alpha');
    expect(view.getByRole('button', { name: /Top/, selected: true })).toBeTruthy();
    expect(view.getAllByLabelText(/^Deal /).map(card => card.props.accessibilityLabel))
      .toEqual(['Deal Home First', 'Deal Home Second', 'Deal Zulu', 'Deal Alpha']);
  });
  it('uses the source guest auth prompt for redemption history', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await wrap(<QueryClientProvider client={queryClient}><HistoryScreen /></QueryClientProvider>);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/kouponly/profile'));
    expect(alert).toHaveBeenCalledWith('Log in to continue', 'Log in to view redemption history.', expect.any(Array));
    alert.mockRestore();
  });

  it("offers sign up and sign in from the guest profile", async () => {
    const view = await wrap(<MeScreen />);
    expect(view.getByText("You're browsing as a guest")).toBeTruthy();
    expect(view.getByText("Terms and Conditions")).toBeTruthy();
    expect(view.getByText("Privacy Policy")).toBeTruthy();
    await fireEvent.press(view.getByText("Create Account"));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/kouponly/onboarding', params: { flow: 'signup' } });
    await fireEvent.press(view.getByText("LOG IN"));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/kouponly/onboarding', params: { flow: 'login' } });
  });

  it('shows the partner map without prompting and requests access on recenter', async () => {
    (Location.getForegroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'undetermined', canAskAgain: true });
    const view = await wrap(<MapScreen />);
    expect(await view.findByLabelText('2 nearby places')).toBeTruthy();
    expect(Location.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
    (Location.getForegroundPermissionsAsync as jest.Mock).mockResolvedValueOnce({ status: 'undetermined', canAskAgain: true });
    await fireEvent.press(view.getByLabelText('Recenter map'));
    expect(Location.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
  });

  it('shows map pins while the initial position fix is still pending', async () => {
    let finish!: (position: Location.LocationObject) => void;
    jest.mocked(Location.getCurrentPositionAsync).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const view = await wrap(<MapScreen />);
    expect(await view.findByLabelText('2 nearby places')).toBeTruthy();
    expect(fetchVendorMapLocations).toHaveBeenCalledTimes(1);
    await act(async () => finish({ coords: { latitude: 10, longitude: 76 } } as Location.LocationObject));
    await waitFor(() => expect(fetchVendorMapLocations).toHaveBeenCalledTimes(2));
  });

  it("shows Kouponly partner map locations and directions", async () => {
    const view = await wrap(<MapScreen />);
    expect(view.getByTestId("couponly-map-screen")).toBeTruthy();
    expect(view.getByTestId("map-search")).toBeTruthy();
    for (const label of ["Cafe", "Gym", "Food", "Salon"]) {
      expect(view.queryByLabelText(`Filter ${label}`)).toBeNull();
    }
    await waitFor(() => expect(view.getByLabelText("2 nearby places")).toBeTruthy());
    await fireEvent.press(view.getByLabelText("2 nearby places"));
    expect(StyleSheet.flatten(view.getByTestId('map-cluster-preview').props.style).bottom).toBe(64 + 34 + 12);
    await fireEvent.press(view.getByLabelText("Open Test Kitchen Waterfront"));
    expect(view.getByText("Test Kitchen")).toBeTruthy();
    expect(view.getByText("Waterfront · Waterfront road")).toBeTruthy();
    await waitFor(() => expect(view.getByText(/\d+\.\d+ km/)).toBeTruthy());
    expect(view.getByText("Directions")).toBeTruthy();
    expect(view.getByLabelText("Save partner")).toBeTruthy();
    expect(StyleSheet.flatten(view.getByTestId('map-vendor-callout').props.style).bottom).toBe(64 + 34 + 12);
  });

  it("covers real deal details, save, and redemption entry", async () => {
    params.mockReturnValue({ id: "101" });
    const view = await wrap(<DealScreen />);
    expect(view.getByText("Test Kitchen")).toBeTruthy();
    expect(view.getByText("Rice lunch discount")).toBeTruthy();
    expect(view.getByTestId("redeem-offer-1")).toBeTruthy();
  });

  it('shows all vendor offers and branches in deal details',async()=>{
    params.mockReturnValue({id:'101',offer:'2'});
    const view=await wrap(<DealScreen/>);
    expect(view.getAllByText('Sweets discount').length).toBeGreaterThan(0);
    expect(view.getAllByText('Lunch saving')).toHaveLength(1);
    await fireEvent.press(view.getByLabelText('Show details for Sweets discount'));
    expect(view.getByText('Dessert details')).toBeTruthy();
    expect(view.getByText('Terms and exclusions')).toBeTruthy();
    expect(view.getByText('Valid weekdays')).toBeTruthy();
    expect(view.getByText('How to redeem')).toBeTruthy();
    expect(view.getByText('Show this offer at the counter')).toBeTruthy();
    expect(view.getByLabelText('Hide details for Sweets discount').props.accessibilityState.expanded).toBe(true);
    await fireEvent.press(view.getByLabelText('Hide details for Sweets discount'));
    expect(view.queryByText('Dessert details')).toBeNull();
    expect(view.getByLabelText('Show details for Sweets discount').props.accessibilityState.expanded).toBe(false);
    await fireEvent.press(view.getByLabelText('Show details for Sweets discount'));
    expect(view.getByLabelText(/^Show vendor location/)).toBeTruthy();
    expect(view.getByTestId('redeem-offer-2')).toBeTruthy();
    expect(view.getByLabelText('Select Second branch')).toBeTruthy();
    await fireEvent.press(view.getByLabelText('More information about Test Kitchen'));
    expect(view.getByText('Branch addresses')).toBeTruthy();
    expect(view.getAllByText('Second branch').length).toBeGreaterThan(0);
  });

  it('renders vendor details directly from the catalogue vendor ID',async()=>{
    params.mockReturnValue({id:'vendor-1'});
    const view=await wrap(<VendorRoute/>);
    expect(view.getByTestId('deal-detail')).toBeTruthy();
    expect(view.getByText('Test Kitchen')).toBeTruthy();
  });
});
