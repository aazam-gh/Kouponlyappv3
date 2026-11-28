import React from 'react';
import { Alert } from 'react-native';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import RedeemScreen from '../app/redeem/[id]';
import { AppThemeProvider } from '../context/AppThemeContext';
import { LocaleProvider } from '../context/LocaleContext';
let mockUser: {id:string}|null={id:'alice'};
let mockLocations: any[] | undefined;
let mockOfferBranches: string[] | undefined;
let mockOfferPricing: { discountType: string; discountValue?: number; terms?: string };
const mockFetchVendorDeal = jest.fn();
let mockCatalogueMissing = false;
let mockOfferCapacity: {redemptionLimit?: number; redemptionCount?: number} = {};
let mockBenefits: any={subscription:{roundId:'round-one'},usedVendorIds:[]};
const mockRedeem=jest.fn(); const mockRefresh=jest.fn(async()=>{}); const mockRetry=jest.fn(async()=>{}); const mockCapture=jest.fn();
jest.mock('../lib/auth',()=>({useAuth:()=>({user:mockUser})}));
jest.mock('../lib/catalogue',()=>({useCatalogue:()=>({status:'ready'})}));
jest.mock('../lib/backend', () => ({ fetchVendorDeal: (id: string) => mockFetchVendorDeal(id) }));
jest.mock('../lib/data',()=>({dealById:()=>mockCatalogueMissing ? undefined : ({name:'Test vendor',vendorId:'vendor-one',locations:mockLocations,offers:[{...mockOfferCapacity,index:0,id:'offer-one',branchIds:mockOfferBranches,title:'Test offer',description:'Test description',redemption:'inStore',...mockOfferPricing},{index:1,id:'offer-two',title:'Second offer',redemption:'inStore',discountType:'percentage',discountValue:25}]})}));
jest.mock('../lib/benefits',()=>({benefitsError:(message:string)=>message,isCouponOfferUsed:jest.requireActual('../lib/benefits').isCouponOfferUsed,useBenefits:()=>({benefits:mockBenefits,refresh:mockRefresh}),makeMutationId:()=> 'operation-one',redeemSubscriptionCoupon:(...args:any[])=>mockRedeem(...args)}));
jest.mock('../lib/store',()=>({useStore:()=>({retrySync:mockRetry})}));
jest.mock('posthog-react-native',()=>({usePostHog:()=>({capture:mockCapture})}));
const params=useLocalSearchParams as jest.Mock;
let queryClient: QueryClient;
const providers = (node: React.ReactNode) => <QueryClientProvider client={queryClient}><SafeAreaProvider initialMetrics={{frame:{x:0,y:0,width:393,height:852},insets:{top:59,bottom:34,left:0,right:0}}}><AppThemeProvider><LocaleProvider>{node}</LocaleProvider></AppThemeProvider></SafeAreaProvider></QueryClientProvider>;
const wrap = (node: React.ReactNode) => render(providers(node));
const result={id:'coupon-receipt',code:'AB7K2',vendorName:'Test vendor',offerTitle:'Test offer',consumedAt:Date.now(),billAmount:125.50,currency:'INR'};
beforeEach(()=>{queryClient = new QueryClient({defaultOptions: {queries: {retry: false}}});mockCatalogueMissing=false;mockFetchVendorDeal.mockReset();mockOfferPricing={discountType:'percentage',discountValue:25};mockOfferCapacity={};mockLocations=undefined;mockOfferBranches=undefined;jest.spyOn(Alert,'alert').mockImplementation(()=>{});params.mockReturnValue({id:'1',offerIndex:'0'});mockUser={id:'alice'};mockBenefits={subscription:{roundId:'round-one'},usedVendorIds:[]};mockRedeem.mockReset();mockCapture.mockReset();mockRefresh.mockReset().mockResolvedValue(undefined);mockRetry.mockReset().mockResolvedValue(undefined);});
afterEach(()=>{cleanup();queryClient.clear();jest.restoreAllMocks();});
it('keeps a successful receipt when analytics and synchronization fail',async()=>{
 mockRedeem.mockResolvedValue(result);mockCapture.mockImplementation(()=>{throw Error('analytics');});mockRefresh.mockRejectedValue(Error('offline'));mockRetry.mockRejectedValue(Error('offline'));
 const view=await wrap(<RedeemScreen/>);await fireEvent.changeText(view.getByTestId('bill-amount'),'125.50');await fireEvent.press(view.getByText('Confirm redemption'));
 await waitFor(()=>expect(view.getByLabelText('Unique redemption code').props.children).toBe('AB7K2'));expect(view.queryByText('Coupon redeemed')).toBeNull();expect(view.queryByText('TEST OFFER')).toBeNull();expect(view.queryByText('Your coupon has been redeemed.')).toBeNull();expect(view.getByLabelText('Redeemed at')).toBeTruthy();
 expect(mockRedeem).toHaveBeenCalledWith('offer-one','round-one','operation-one',125.50,undefined,'');
});
it('retries the same operation after a transport failure',async()=>{
 mockRedeem.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(result);
 const view=await wrap(<RedeemScreen/>);await fireEvent.changeText(view.getByTestId('bill-amount'),'125.50');await fireEvent.press(view.getByText('Confirm redemption'));await waitFor(()=>expect(view.getByText('offline')).toBeTruthy());
 expect(view.getByTestId('bill-amount').props.editable).toBe(false);await fireEvent.press(view.getByText('Confirm redemption'));await waitFor(()=>expect(view.getByLabelText('Unique redemption code')).toBeTruthy());expect(mockRedeem.mock.calls[0]).toEqual(mockRedeem.mock.calls[1]);
});
it('keeps another offer redeemable after a coupon at the vendor is used',async()=>{
 mockBenefits.usedOfferIds=['offer-one'];mockBenefits.usedVendorIds=['vendor-one'];params.mockReturnValue({id:'1',offerIndex:'1'});
 const view=await wrap(<RedeemScreen/>);expect(view.queryByText('This offer’s coupon is already used.')).toBeNull();expect(view.getByText('Confirm redemption')).toBeTruthy();
});
it('ignores a redemption response from the previous account',async()=>{
 let resolve:(value:any)=>void=()=>{};mockRedeem.mockImplementation(()=>new Promise(r=>{resolve=r;}));
 const view=await wrap(<RedeemScreen/>);await fireEvent.changeText(view.getByTestId('bill-amount'),'125.50');await fireEvent.press(view.getByText('Confirm redemption'));mockUser={id:'bob'};mockBenefits={subscription:null,usedVendorIds:[]};
 await view.rerender(providers(<RedeemScreen/>));
 await act(async()=>resolve(result));expect(view.queryByLabelText('Unique redemption code')).toBeNull();expect(view.getByText('Verify your email to access free coupons.')).toBeTruthy();
});

it('confirms directly without opening a second dialog',async()=>{
 mockRedeem.mockResolvedValue(result);
 const view=await wrap(<RedeemScreen/>);await fireEvent.changeText(view.getByTestId('bill-amount'),'125.50');await fireEvent.press(view.getByText('Confirm redemption'));
 await waitFor(()=>expect(mockRedeem).toHaveBeenCalledTimes(1));expect(Alert.alert).not.toHaveBeenCalled();
});

it('recovers an uncertain result using the original round even after coupons refresh',async()=>{
 mockRedeem.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce(result);
 const view=await wrap(<RedeemScreen/>);await fireEvent.changeText(view.getByTestId('bill-amount'),'125.50');await fireEvent.press(view.getByText('Confirm redemption'));await waitFor(()=>expect(view.getByText('offline')).toBeTruthy());
 mockBenefits={subscription:{roundId:'round-two'},usedVendorIds:['vendor-one']};
 await view.rerender(providers(<RedeemScreen/>));
 await fireEvent.press(view.getByText('Recover confirmation'));await waitFor(()=>expect(view.getByLabelText('Unique redemption code')).toBeTruthy());expect(mockRedeem.mock.calls[0]).toEqual(mockRedeem.mock.calls[1]);
});

it('blocks duplicate taps while confirmation is pending',async()=>{
 let resolve:(value:any)=>void=()=>{};mockRedeem.mockImplementation(()=>new Promise(r=>{resolve=r;}));
 const view=await wrap(<RedeemScreen/>);await fireEvent.changeText(view.getByTestId('bill-amount'),'125.50');await fireEvent.press(view.getByText('Confirm redemption'));
 await fireEvent.press(view.getByText('Confirming…'));expect(mockRedeem).toHaveBeenCalledTimes(1);
 await act(async()=>resolve(result));expect(view.getByLabelText('Unique redemption code')).toBeTruthy();
});

it('rejects missing, zero, negative, and over-precise bills before consuming a coupon',async()=>{
 const view=await wrap(<RedeemScreen/>);
 for(const value of ['', '0', '-10', '1.234']) {
  await fireEvent.changeText(view.getByTestId('bill-amount'),value);await fireEvent.press(view.getByText('Confirm redemption'));
  expect(view.getByText('Enter an amount greater than zero with up to two decimal places.')).toBeTruthy();
 }
 expect(mockRedeem).not.toHaveBeenCalled();
});
it('shows the recorded bill amount on the successful receipt',async()=>{
 mockRedeem.mockResolvedValue(result);const view=await wrap(<RedeemScreen/>);
 await fireEvent.changeText(view.getByTestId('bill-amount'),'125.50');await fireEvent.press(view.getByText('Confirm redemption'));
 await waitFor(()=>expect(view.getByTestId('redemption-bill-amount').props.children.join('')).toContain('INR 125.50'));
});

it('omits offer details and shows the payable amount before confirmation', async () => {
  const view = await wrap(<RedeemScreen/>);
  expect(view.queryByText('Test description')).toBeNull();
  expect(view.queryByText('Offer details')).toBeNull();
  await fireEvent.changeText(view.getByTestId('bill-amount'), '100');
  expect(view.getByText('INR 75.00')).toBeTruthy();
  expect(view.getByText('INR 25.00')).toBeTruthy();
  expect(mockRedeem).not.toHaveBeenCalled();
});

it('shows the server-recorded payable and savings on confirmation', async () => {
  mockRedeem.mockResolvedValue({ ...result, payableAmount: 90, estimatedSavings: 35.50 });
  const view = await wrap(<RedeemScreen/>);
  await fireEvent.changeText(view.getByTestId('bill-amount'), '125.50');
  await fireEvent.press(view.getByText('Confirm redemption'));
  await waitFor(() => expect(view.getByText('INR 90.00')).toBeTruthy());
  expect(view.getByText('INR 35.50')).toBeTruthy();
});

it('identifies the selected branch even when the coupon applies at all branches', async () => {
  mockLocations = [{ id: 'kochi', name: 'Kochi' }, { id: 'tvm', name: 'TVM' }];
  params.mockReturnValue({ id: '1', offerIndex: '0', branch: 'tvm' });
  const view = await wrap(<RedeemScreen/>);
  expect(view.getByText('TVM')).toBeTruthy();
  expect(view.queryByText('Kochi')).toBeNull();
  expect(view.queryByText('All branches')).toBeNull();
});

it('blocks an offer assigned to a different branch', async () => {
  mockLocations = [{ id: 'kochi', name: 'Kochi' }, { id: 'tvm', name: 'TVM' }];
  mockOfferBranches = ['kochi'];
  params.mockReturnValue({ id: '1', offerIndex: '0', branch: 'tvm' });
  const view = await wrap(<RedeemScreen/>);
  expect(view.getByText('This offer is unavailable.')).toBeTruthy();
  expect(view.queryByText('Confirm redemption')).toBeNull();
  expect(mockRedeem).not.toHaveBeenCalled();
});

it('sends the stable raw branch ID rather than the projected location ID', async () => {
  mockLocations = [{ id: 'vendor-one:a', branchId: 'a', name: 'Branch A' }, { id: 'vendor-one:b', branchId: 'b', name: 'Branch B' }];
  mockBenefits.usedOfferIds = ['offer-one'];
  mockBenefits.usedOfferBranches = [{ offerId: 'offer-one', branchId: 'a' }];
  params.mockReturnValue({ id: '1', offerIndex: '0', branch: 'vendor-one:b' });
  mockRedeem.mockResolvedValue(result);
  const view = await wrap(<RedeemScreen/>);
  await fireEvent.changeText(view.getByTestId('bill-amount'), '100');
  await fireEvent.press(view.getByText('Confirm redemption'));
  await waitFor(() => expect(mockRedeem).toHaveBeenCalledWith('offer-one', 'round-one', 'operation-one', 100, undefined, 'b'));
});

it('requires branch selection for a multi-branch direct redemption link', async () => {
  mockLocations = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  const view = await wrap(<RedeemScreen/>);
  await fireEvent.changeText(view.getByTestId('bill-amount'), '100');
  await fireEvent.press(view.getByText('Confirm redemption'));
  expect(view.getByText('Select a branch on the vendor page before redeeming.')).toBeTruthy();
  expect(mockRedeem).not.toHaveBeenCalled();
});

it('does not offer confirmation when the total coupon limit has been reached', async () => {
  mockOfferCapacity = { redemptionLimit: 100, redemptionCount: 100 };
  const view = await wrap(<RedeemScreen/>);
  expect(view.getByText('Fully redeemed · All available coupons have been used.')).toBeTruthy();
  expect(view.queryByText('Confirm redemption')).toBeNull();
  expect(view.queryByTestId('bill-amount')).toBeNull();
  expect(mockRedeem).not.toHaveBeenCalled();
});

it('shows fully redeemed when another student takes the last coupon while this screen is open', async () => {
  mockRedeem.mockRejectedValue(new Error('OFFER_EXHAUSTED'));
  const view = await wrap(<RedeemScreen/>);
  await fireEvent.changeText(view.getByTestId('bill-amount'), '100');
  await fireEvent.press(view.getByText('Confirm redemption'));
  await waitFor(() => expect(view.getByText('Fully redeemed · All available coupons have been used.')).toBeTruthy());
  expect(view.queryByText('Confirm redemption')).toBeNull();
});

it('can recover an uncertain successful receipt after the offer reaches its global limit', async () => {
  mockRedeem.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(result);
  const view = await wrap(<RedeemScreen/>);
  await fireEvent.changeText(view.getByTestId('bill-amount'), '100');
  await fireEvent.press(view.getByText('Confirm redemption'));
  await waitFor(() => expect(view.getByText('offline')).toBeTruthy());
  mockOfferCapacity = { redemptionLimit: 100, redemptionCount: 100 };
  await view.rerender(providers(<RedeemScreen/>));
  await fireEvent.press(view.getByText('Confirm redemption'));
  await waitFor(() => expect(view.getByLabelText('Unique redemption code')).toBeTruthy());
  expect(mockRedeem.mock.calls[0]).toEqual(mockRedeem.mock.calls[1]);
});

it.each([
  ['percentage', 25, '25% off', 'Eligible subtotal before discount', 'Payable for eligible items', 400, undefined, 300, 100],
  ['amount', 100, '₹100 off', 'Eligible subtotal before discount', 'Payable for eligible items', 80, undefined, 0, 80],
  ['buy1get1', undefined, 'Buy 1, get 1 free', 'Total for both eligible items', 'Payable for both eligible items', 250, 100, 150, 100],
  ['free', undefined, 'Free eligible item', 'Price of eligible free items', 'Payable for eligible free items', 120, undefined, 0, 120],
  ['combo', 299, 'Combo for ₹299', 'Regular subtotal for the combo', 'Payable for the combo', 450, undefined, 299, 151],
  ['fixed_price', 299, 'Exclusive price ₹299', 'Regular price of the eligible item or service', 'Payable for eligible items', 450, undefined, 299, 151],
] as const)('explains and confirms %s with the eligible amount', async (discountType, discountValue, label, subtotal, payableLabel, bill, freeItem, payable, saved) => {
  mockOfferPricing = { discountType, discountValue, terms: 'Eligible for the lunch menu.' };
  mockRedeem.mockResolvedValue({ ...result, billAmount: bill, payableAmount: payable, estimatedSavings: saved });
  const view = await wrap(<RedeemScreen/>);
  expect(view.getByText(label)).toBeTruthy();
  expect(view.queryByText('Eligible for the lunch menu.')).toBeNull();
  expect(view.getByText(`${subtotal} (INR)`)).toBeTruthy();

  await fireEvent.changeText(view.getByTestId('bill-amount'), String(bill));
  if (freeItem !== undefined) {
    expect(view.getByText('Price of the cheaper item (INR)')).toBeTruthy();
    await fireEvent.changeText(view.getByTestId('free-item-amount'), String(freeItem));
  } else {
    expect(view.queryByTestId('free-item-amount')).toBeNull();
  }
  expect(view.getByText(payableLabel)).toBeTruthy();
  expect(view.getByText(`INR ${payable.toFixed(2)}`)).toBeTruthy();
  expect(view.getByText(`INR ${saved.toFixed(2)}`)).toBeTruthy();

  await fireEvent.press(view.getByText('Confirm redemption'));
  await waitFor(() => expect(view.getByLabelText('Unique redemption code')).toBeTruthy());
  expect(mockRedeem).toHaveBeenCalledWith('offer-one', 'round-one', 'operation-one', bill, freeItem, '');
  expect(view.getByText(subtotal)).toBeTruthy();
  expect(view.getByText(payableLabel)).toBeTruthy();
});

it('explains an invalid BOGO item price beside the item field', async () => {
  mockOfferPricing = { discountType: 'buy1get1' };
  const view = await wrap(<RedeemScreen/>);
  await fireEvent.changeText(view.getByTestId('bill-amount'), '100');
  await fireEvent.changeText(view.getByTestId('free-item-amount'), '60');
  await fireEvent.press(view.getByText('Confirm redemption'));
  expect(view.getByText(/It must be greater than zero and at most half the total/)).toBeTruthy();
  expect(mockRedeem).not.toHaveBeenCalled();
});

it.each(['combo', 'fixed_price'])('explains why a subtotal below the %s price cannot be used', async discountType => {
  mockOfferPricing = { discountType, discountValue: 299 };
  const view = await wrap(<RedeemScreen/>);
  await fireEvent.changeText(view.getByTestId('bill-amount'), '250');
  await fireEvent.press(view.getByText('Confirm redemption'));
  expect(view.getByText('The regular price must be at least the offer price.')).toBeTruthy();
  expect(mockRedeem).not.toHaveBeenCalled();
});

it('loads and redeems the same offer by ID even when its vendor is outside the catalogue', async () => {
  mockCatalogueMissing = true;
  params.mockReturnValue({ id: '1', vendorId: 'vendor-one', offerId: 'offer-two', branch: 'kochi' });
  mockFetchVendorDeal.mockResolvedValue({
    vendorId: 'vendor-one', name: 'Cloud-only vendor', locations: [{ id: 'kochi' }],
    offers: [{ id: 'offer-two', index: 4, title: 'Cloud offer', discountType: 'free', redemption: 'inStore' }],
  });
  mockRedeem.mockResolvedValue(result);
  const view = await wrap(<RedeemScreen/>);
  await waitFor(() => expect(view.getByText('Cloud offer')).toBeTruthy());
  expect(mockFetchVendorDeal).toHaveBeenCalledWith('vendor-one');
  await fireEvent.changeText(view.getByTestId('bill-amount'), '100');
  await fireEvent.press(view.getByText('Confirm redemption'));
  await waitFor(() => expect(mockRedeem).toHaveBeenCalledWith('offer-two', 'round-one', 'operation-one', 100, undefined, 'kochi'));
});
