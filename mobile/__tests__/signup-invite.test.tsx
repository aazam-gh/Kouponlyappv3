import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppThemeProvider } from '../context/AppThemeContext';
import { router, useLocalSearchParams } from 'expo-router';
import Signup from '../app/kouponly/onboarding';
const mockSend=jest.fn(async(...args:any[])=>{void args;});
const mockSignIn = jest.fn();
let mockUser: { email: string } | null = null;
const mockVerify = jest.fn();
const mockBegin = jest.fn();
const mockUpload = jest.fn();
const mockSendRegistration = jest.fn();
const mockFinish = jest.fn();
const draft = {draftId:'local-draft',secret:'secret'};
jest.mock('expo-file-system', () => ({File:class {size=20;name='proof.jpg';uri='file:///proof.jpg';async base64(){return 'abc';}}}));
const mockReview = jest.fn();
const mockClaim = jest.fn();
const mockRefresh = jest.fn(async () => {});
const mockPick = jest.fn();
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: () => mockPick() }));
jest.mock('@expo/ui',()=>{const React=require('react');const {View,Text,Pressable}=require('react-native');return {Host:({children}:any)=>React.createElement(View,{},children),List:({children,...props}:any)=>React.createElement(View,props,children),ListItem:({children,onPress,testID}:any)=>React.createElement(Pressable,{accessibilityRole:'button',onPress,testID},React.createElement(Text,{},children))};});
jest.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string)=>key})}));
jest.mock('../lib/auth',()=>({useAuth:()=>({user:mockUser,signIn:mockSignIn,refreshStudentAccess:mockRefresh})}));
jest.mock('../lib/benefits',()=>({benefitsRpc:(...args:any[])=>mockClaim(...args)}));
jest.mock('../lib/supabase',()=>({getSupabase:()=>({auth:{getUser:async()=>({data:{user:{id:'qa-user',email:'student@example.com'}}})}})}));
jest.mock('../lib/couponlyPush',()=>({syncCouponlyPushToken:jest.fn(async()=>{})}));
jest.mock('../lib/couponlyBackend',()=>({sendCouponlyEmailCode:(...args:any[])=>mockSend(...args),verifyCouponlyEmailCode:(...args:any[])=>mockVerify(...args),getMyCouponlyVerification:()=>mockReview(),getCouponlyVerificationStatus:()=>mockReview(),beginStudentRegistration:(...args:any[])=>mockBegin(...args),uploadRegistrationDocument:(...args:any[])=>mockUpload(...args),sendRegistrationCode:(...args:any[])=>mockSendRegistration(...args),finishStudentRegistration:(...args:any[])=>mockFinish(...args)}));
jest.mock('../components/AndroidBottomSheetModal', () => {
  const React = require('react');
  return {__esModule: true, default: ({visible, onDismiss, children}: any) => {
    const wasVisible = React.useRef(false);
    React.useEffect(() => {
      if (wasVisible.current && !visible) onDismiss();
      wasVisible.current = visible;
    }, [visible, onDismiss]);
    return visible ? children : null;
  }};
});
jest.mock('../components/onboarding/OnboardingUI',()=>{
 const React=require('react');const {View,Text,TextInput,Pressable}=require('react-native');
 return {OnboardingScaffold:({children,footer}:any)=>React.createElement(View,{},children,footer),OnboardingField:({label,...props}:any)=>React.createElement(TextInput,{accessibilityLabel:label,...props}),OnboardingPrimaryButton:({label,disabled,loading,onPress}:any)=>React.createElement(Pressable,{onPress,disabled:disabled||loading},React.createElement(Text,{},label)),OnboardingTextButton:({label,onPress}:any)=>React.createElement(Pressable,{onPress},React.createElement(Text,{},label)),InlineNotice:({children}:any)=>React.createElement(Text,{},children)};
});
beforeEach(() => {
  mockUser = null;
  mockSend.mockReset().mockResolvedValue(undefined);
  mockVerify.mockReset().mockResolvedValue(undefined);
  mockBegin.mockReset().mockResolvedValue(draft);
  mockUpload.mockReset().mockResolvedValue({id:'doc-1'});
  mockSendRegistration.mockReset().mockResolvedValue({success:true});
  mockFinish.mockReset().mockResolvedValue({ requestId: 'request-1', statusToken: 'status-token', status: 'pending' });
  mockReview.mockReset().mockResolvedValue(null);
  mockPick.mockReset().mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///proof.jpg', base64: 'abc', mimeType: 'image/jpeg', width: 800, height: 800 }] });
  mockClaim.mockReset().mockResolvedValue({});
  mockRefresh.mockClear();
  jest.mocked(router.replace).mockClear();
});
afterEach(cleanup);
const wrapper = ({children}: {children:React.ReactNode}) => {
  const [client] = React.useState(() => new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}}));
  return <SafeAreaProvider initialMetrics={{frame:{x:0,y:0,width:393,height:852},insets:{top:59,bottom:34,left:0,right:0}}}><AppThemeProvider><QueryClientProvider client={client}>{children}</QueryClientProvider></AppThemeProvider></SafeAreaProvider>;
};
const show = () => render(<Signup/>,{wrapper});
it('signs the reviewer in with a password and never sends an email code', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValueOnce({ flow: 'login' });
  mockSignIn.mockReset().mockResolvedValueOnce({ error: 'Invalid login credentials' }).mockResolvedValueOnce({});
  jest.mocked(router.replace).mockClear();
  const view = await show();
  await fireEvent.changeText(view.getByLabelText('onboarding_login_email_placeholder'), ' Demo@APPLE.com ');
  const password = view.getByLabelText('onboarding_demo_password');
  expect(password.props.secureTextEntry).toBe(true);
  await fireEvent.press(view.getByText('onboarding_login_action'));
  expect(mockSignIn).not.toHaveBeenCalled();
  await fireEvent.changeText(password, 'incorrect-password');
  await fireEvent.press(view.getByText('onboarding_login_action'));
  expect(await view.findByText('Invalid login credentials')).toBeTruthy();
  expect(router.replace).not.toHaveBeenCalled();
  await fireEvent.changeText(password, 'correct-password');
  await fireEvent(password, 'submitEditing');
  expect(mockSignIn).toHaveBeenLastCalledWith('demo@apple.com', 'correct-password');
  expect(router.replace).toHaveBeenCalledWith('/kouponly');
  expect(mockSend).not.toHaveBeenCalled();
});

it('keeps sign-in editable when a session is restored and sends an email code from the keyboard', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValueOnce({ flow: 'login' });
  const view = await show();
  const email = view.getByLabelText('onboarding_login_email_placeholder');
  await fireEvent.changeText(email, 'demo@apple.com');
  await fireEvent.changeText(view.getByLabelText('onboarding_demo_password'), 'unused-password');
  await fireEvent.changeText(email, 'demo+other@apple.com');
  mockUser = { email: 'previous@apple.com' };
  await view.rerender(<Signup />);
  expect(view.getByLabelText('onboarding_login_email_placeholder').props).toEqual(expect.objectContaining({ editable: true, value: 'demo+other@apple.com', autoComplete: 'username' }));
  expect(view.queryByLabelText('onboarding_demo_password')).toBeNull();
  await fireEvent(email, 'submitEditing');
  expect(mockSend).toHaveBeenCalledWith('demo+other@apple.com', 'login');
  expect(await view.findByLabelText('Six-digit verification code')).toBeTruthy();
});
it('verifies a university inbox without collecting the rejected fields', async () => {
  mockFinish.mockResolvedValue({ requestId: 'request-1', statusToken: null, status: 'approved' });
  const view = await show();
  await fireEvent.changeText(view.getByLabelText('University email'), 'Student@rajagiri.edu.in');
  await fireEvent.changeText(view.getByLabelText('Invite code (optional)'), 'ab234');
  await fireEvent.press(view.getByText('Send email code'));
  expect(mockBegin).toHaveBeenCalledWith({
    method:'institutional_email', email:'student@rajagiri.edu.in', reverify:'false', inviteCode:'AB234',
  });
  expect(mockSendRegistration).toHaveBeenCalledWith(draft);
  expect(mockUpload).not.toHaveBeenCalled();
  await fireEvent.changeText(await view.findByLabelText('Six-digit verification code'),'123456');
  expect(await view.findByText('Your student account is approved.')).toBeTruthy();
});

it('only uploads an explicitly redacted document through manual review and allows browsing while pending', async () => {
  const view = await show();
  await fireEvent.press(view.getByText('I can’t use my university email'));
  expect(view.getByLabelText('Name on your enrollment proof')).toBeTruthy();
  await fireEvent.changeText(view.getByLabelText('Email address'),'student@example.com');
  await fireEvent.changeText(view.getByLabelText('Name on your enrollment proof'),'New Student');
  await fireEvent.press(view.getByText('Continue to document upload'));
  expect(mockBegin).toHaveBeenCalledWith(expect.objectContaining({
    fullName:'New Student', email:'student@example.com', method:'document',
  }));
  await fireEvent.press(await view.findByText('Upload document'));
  expect(view.queryByTestId('upload-source-gallery')).toBeNull();
  await fireEvent.press(view.getByRole('checkbox', {name:'I have covered unrelated personal information'}));
  await fireEvent.press(view.getByText('Upload document'));
  await fireEvent.press(view.getByTestId('upload-source-gallery'));
  await waitFor(() => expect(mockUpload).toHaveBeenCalledWith(draft,'abc',true));
  await fireEvent.press(view.getByText('Send email code'));
  expect(mockSendRegistration).toHaveBeenCalledWith(draft);
  mockReview.mockResolvedValue({status:'pending',requestId:'request-1'});
  await fireEvent.changeText(await view.findByLabelText('Six-digit verification code'),'123456');
  expect(mockFinish).toHaveBeenCalledWith(draft,'123456');
  expect(await view.findByText('Your document is waiting for review. We’ll email you when we make a decision.')).toBeTruthy();
  expect(mockClaim).not.toHaveBeenCalled();
  await fireEvent.press(view.getByText('Continue Browsing'));
  expect(router.replace).toHaveBeenCalledWith('/kouponly');
});
it('opens an approved account and applies the original invite once', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValueOnce({ flow: 'verification', step: 'status', email:'student@example.com', requestId:'request-1', statusToken:'status-token' });
  mockReview.mockResolvedValue({ status: 'approved', requestId: 'request-1', inviteCode: 'AB234' });
  const view = await show();
  await fireEvent.press(await view.findByText('Continue to Kouponly'));
  expect(mockClaim).toHaveBeenCalledWith('kouponly_claim_code', { p_code: 'AB234', p_mutation_id: 'request-1' });
  expect(mockRefresh).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/kouponly');
});

it('returns rejected applicants to guest browsing', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValueOnce({flow:'verification',step:'status',email:'student@example.com',requestId:'request-1'});
  mockReview.mockResolvedValue({status:'rejected',requestId:'request-1'});
  const view = await show();
  expect(await view.findByText(/Your application has been rejected/)).toBeTruthy();
  await fireEvent.press(view.getByText('Continue Browsing'));
  expect(router.replace).toHaveBeenCalledWith('/kouponly');
  expect(mockBegin).not.toHaveBeenCalled();
});

it('shows safe duplicate guidance without submitting documents', async () => {
  mockBegin.mockRejectedValueOnce(Object.assign(new Error('duplicate'),{code:'DUPLICATE_REGISTRATION'}));
  const view = await show();
  await fireEvent.changeText(view.getByLabelText('University email'),'student@rajagiri.edu.in');
  await fireEvent.press(view.getByText('Send email code'));
  expect(await view.findByText(/An account already exists with these details/)).toBeTruthy();
  expect(view.getByText('Email couponly.info@coupon.in')).toBeTruthy();
  expect(mockUpload).not.toHaveBeenCalled();
  expect(view.queryByText('Continue Browsing')).toBeNull();
});
