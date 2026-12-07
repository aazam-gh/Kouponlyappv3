import React from 'react';
import { Linking } from 'react-native';
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Signup from '../app/kouponly/onboarding';
const mockSend=jest.fn(async(...args:any[])=>{void args;});
const mockSignIn = jest.fn();
let mockUser: { email: string } | null = null;
const mockVerify = jest.fn();
const mockSubmit = jest.fn();
const mockReview = jest.fn();
const mockClaim = jest.fn();
const mockRefresh = jest.fn(async () => {});
const mockPick = jest.fn();
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: () => mockPick() }));
jest.mock('react-i18next',()=>({useTranslation:()=>({t:(key:string)=>key})}));
jest.mock('@react-native-community/datetimepicker',()=>{const React=require('react');const {Pressable,Text}=require('react-native');return {__esModule:true,default:({onChange}:any)=>React.createElement(Pressable,{accessibilityRole:'button',accessibilityLabel:'Mock date picker',onPress:()=>onChange({},new Date(2001,1,3))},React.createElement(Text,{},'Mock date picker'))};});
jest.mock('../lib/auth',()=>({useAuth:()=>({user:mockUser,signIn:mockSignIn,refreshStudentAccess:mockRefresh})}));
jest.mock('../lib/benefits',()=>({benefitsRpc:(...args:any[])=>mockClaim(...args)}));
jest.mock('../lib/supabase',()=>({getSupabase:()=>({auth:{getUser:async()=>({data:{user:{id:'qa-user',email:'student@example.com'}}})}})}));
jest.mock('../lib/couponlyPush',()=>({syncCouponlyPushToken:jest.fn(async()=>{})}));
jest.mock('../lib/couponlyBackend',()=>({sendCouponlyEmailCode:(...args:any[])=>mockSend(...args),verifyCouponlyEmailCode:(...args:any[])=>mockVerify(...args),getMyCouponlyVerification:()=>mockReview(),getCouponlyVerificationStatus:()=>mockReview(),submitCouponlyVerificationRequest:(...args:any[])=>mockSubmit(...args)}));
jest.mock('../components/onboarding/OnboardingUI',()=>{
 const React=require('react');const {View,Text,TextInput,Pressable}=require('react-native');
 return {OnboardingScaffold:({children,footer}:any)=>React.createElement(View,{},children,footer),OnboardingField:({label,...props}:any)=>React.createElement(TextInput,{accessibilityLabel:label,...props}),OnboardingPrimaryButton:({label,disabled,loading,onPress}:any)=>React.createElement(Pressable,{onPress,disabled:disabled||loading},React.createElement(Text,{},label)),OnboardingTextButton:({label,onPress}:any)=>React.createElement(Pressable,{onPress},React.createElement(Text,{},label)),InlineNotice:({children}:any)=>React.createElement(Text,{},children)};
});
beforeEach(() => {
  mockUser = null;
  mockSend.mockReset().mockResolvedValue(undefined);
  mockVerify.mockReset().mockResolvedValue(undefined);
  mockSubmit.mockReset().mockResolvedValue({ requestId: 'request-1', statusToken: 'status-token' });
  mockReview.mockReset().mockResolvedValue(null);
  mockPick.mockReset().mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///proof.jpg', base64: 'abc', mimeType: 'image/jpeg', width: 800, height: 800 }] });
  mockClaim.mockReset().mockResolvedValue({});
  mockRefresh.mockClear();
  jest.mocked(router.replace).mockClear();
});
afterEach(cleanup);

it('signs the reviewer in with a password and never sends an email code', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValueOnce({ flow: 'login' });
  mockSignIn.mockReset().mockResolvedValueOnce({ error: 'Invalid login credentials' }).mockResolvedValueOnce({});
  jest.mocked(router.replace).mockClear();
  const view = await render(<Signup />);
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
  const view = await render(<Signup />);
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
it('requires a document after confirming a personal email and waits for admin approval', async () => {
  const clipboard = require('expo-clipboard');
  const getClipboard = jest.spyOn(clipboard, 'getStringAsync').mockResolvedValue('123 456');
  const view = await render(<Signup />);
  await fireEvent.changeText(view.getByLabelText('onboarding_email_placeholder'), 'student@example.com');
  await fireEvent.changeText(view.getByLabelText('first_name_placeholder'), 'New');
  await fireEvent.changeText(view.getByLabelText('last_name_placeholder'), 'Student');
  await fireEvent.press(view.getByLabelText('Choose date of birth'));
  await fireEvent.press(await view.findByLabelText('Mock date picker'));
  await fireEvent.press(view.getByText('Done'));
  await fireEvent.changeText(view.getByLabelText('Phone number (optional)'), '+919876543210');
  await fireEvent.changeText(view.getByLabelText('Invite code (optional)'), 'ab234');
  await fireEvent.press(view.getByText('onboarding_email_continue'));
  expect(mockSend).toHaveBeenCalledWith('student@example.com', 'signup');
  await fireEvent.press(await view.findByText('Paste code'));
  expect(mockVerify).toHaveBeenCalledWith('student@example.com', 'signup', '123456');

  const submit = await view.findByText('onboarding_upload_continue');
  await fireEvent.press(submit);
  expect(mockSubmit).not.toHaveBeenCalled();
  await fireEvent.press(view.getByLabelText('onboarding_upload_id_single'));
  mockReview.mockResolvedValue({ status: 'pending', requestId: 'request-1' });
  await fireEvent.press(submit);
  expect(mockSubmit).toHaveBeenCalledWith(expect.objectContaining({
    email: 'student@example.com', idImageBase64: 'abc',
    details: { firstName: 'New', lastName: 'Student', dob: '2001-02-03', phone: '919876543210', inviteCode: 'AB234' },
  }));
  expect(await view.findByText('Your document is waiting for review. We’ll email you when we make a decision.')).toBeTruthy();
  expect(mockClaim).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
  getClipboard.mockRestore();
});

it('opens an approved account and applies the original invite once', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValueOnce({ flow: 'verification', step: 'status', email:'student@example.com', requestId:'request-1', statusToken:'status-token' });
  mockReview.mockResolvedValue({ status: 'approved', requestId: 'request-1', inviteCode: 'AB234' });
  const view = await render(<Signup />);
  await fireEvent.press(await view.findByText('Continue to Kouponly'));
  expect(mockClaim).toHaveBeenCalledWith('kouponly_claim_code', { p_code: 'AB234', p_mutation_id: 'request-1' });
  expect(mockRefresh).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith('/kouponly');
});

it('lets a rejected applicant start a new submission', async () => {
  jest.mocked(useLocalSearchParams).mockReturnValueOnce({ flow: 'verification', step: 'status', email:'student@example.com', requestId:'request-1' });
  mockReview.mockResolvedValue({ status: 'rejected', requestId: 'request-1', rejectionReason: 'Please show the current term.' });
  const view = await render(<Signup />);
  expect(await view.findByText('Please show the current term.')).toBeTruthy();
  await fireEvent.press(view.getByText('Start again'));
  expect(view.getByLabelText('onboarding_email_placeholder').props.value).toBe('student@example.com');
  expect(mockRefresh).not.toHaveBeenCalled();
});

it('explains waitlist restrictions and opens the waitlist form', async () => {
 mockSend.mockRejectedValueOnce(new Error('Signups not allowed for this instance'));
 const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
 const view = await render(<Signup/>);
 await fireEvent.changeText(view.getByLabelText('onboarding_email_placeholder'),'new@example.com');
 await fireEvent.changeText(view.getByLabelText('first_name_placeholder'),'New');
 await fireEvent.changeText(view.getByLabelText('last_name_placeholder'),'Student');
 await fireEvent.press(view.getByText('onboarding_email_continue'));
 await fireEvent.press(await view.findByText('Join the Kouponly waitlist'));
 expect(open).toHaveBeenCalledWith('https://kouponly.in/waitlist#waitlist-form');
 open.mockRestore();
});
