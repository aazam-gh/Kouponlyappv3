import React from 'react';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
jest.mock('../context/AppThemeContext', () => ({ useAppTheme: () => ({ isDark: false, theme: { background:'#fff', card:'#fff', cardMuted:'#f1f4ef', border:'#e2e8e1', text:'#0a0f0c', mutedText:'#5f6861', subtleText:'#5f6861', brand:'#18b852', brandText:'#128a43', brandSoft:'#e8f8ed', actionSolid:'#0e7a38', onActionSolid:'#fff', inputPlaceholder:'#5f6861', danger:'#d92d20', info:'#2563eb', warning:'#b7791f' } }) }));
jest.mock('../context/LocaleContext', () => ({ useAppLocale: () => ({ locale:'en', isRTL:false }) }));
jest.mock('../lib/theme', () => ({ ...jest.requireActual('../lib/theme'), useMotionPreferences: () => ({ reduceMotion: true, reduceTransparency: false }) }));
jest.mock('react-native-reanimated', () => {
  const Native = require('react-native');
  const entering = { duration: () => entering, delay: () => entering, easing: () => entering, withInitialValues: () => entering, reduceMotion: () => entering };
  return {
    __esModule: true,
    default: { View: Native.View, Text: Native.Text, createAnimatedComponent: (Component: unknown) => Component },
    cubicBezier: (...args: number[]) => args,
    cancelAnimation: jest.fn(),
    Easing: { out: (value: unknown) => value, inOut: (value: unknown) => value, cubic: 1, quad: 1, bezier: () => 1 },
    FadeInUp: entering,
    FadeIn: entering, FadeOut: entering, LinearTransition: entering,
    ReduceMotion: { System: 'system' },
    runOnJS: (fn: (...args: any[]) => void) => fn,
    useAnimatedStyle: (fn: () => unknown) => fn(),
    useDerivedValue: (fn: () => unknown) => ({ value: fn() }),
    useReducedMotion: () => true,
    useSharedValue: (value: unknown) => ({ value }),
    withDelay: (_delay: number, value: unknown) => value,
    withRepeat: (value: unknown) => value,
    withSequence: (...values: unknown[]) => values[values.length - 1],
    withSpring: (value: unknown) => value,
    withTiming: (value: unknown, _config?: unknown, callback?: (finished: boolean) => void) => { callback?.(true); return value; },
    interpolate: (value: number) => value,
  };
});
import AuthScreen from '../app/auth';
import OnboardingScreen from '../app/kouponly/onboarding';
import * as couponlyBackend from '../lib/couponlyBackend';

const metrics = {frame:{x:0,y:0,width:393,height:852},insets:{top:59,left:0,right:0,bottom:34}};
const onboarding = () => render(<QueryClientProvider client={new QueryClient({defaultOptions:{queries:{retry:false,gcTime:Infinity}}})}>
  <SafeAreaProvider initialMetrics={metrics}><OnboardingScreen/></SafeAreaProvider>
</QueryClientProvider>);

describe('Kouponly account onboarding entry', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    jest.mocked(useLocalSearchParams).mockReturnValue({});
  });
  it('offers login and guest browsing from the generic auth route', async () => {
    const view = await render(<SafeAreaProvider initialMetrics={metrics}><AuthScreen/></SafeAreaProvider>);
    expect(view.queryByText('Create account')).toBeNull();
    expect(view.getByText('Explore as Guest')).toBeTruthy();
  });
  it('sends login codes to existing students', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ flow: 'login' });
    const send = jest.spyOn(couponlyBackend,'sendCouponlyEmailCode').mockResolvedValue({success:true,expiresIn:60});
    const view = await onboarding();
    expect(view.getByText('Send login code')).toBeTruthy();
    expect(view.queryByText('Password')).toBeNull();
    await fireEvent.changeText(view.getByLabelText('Email'), 'student@rajagiri.edu.in');
    await fireEvent.press(view.getByText('Send login code'));
    await waitFor(() => expect(send).toHaveBeenCalledWith('student@rajagiri.edu.in','login'));
    expect(view.getByText('Check your email')).toBeTruthy();
  });
  it('displays a delivery error during login', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ flow: 'login' });
    jest.spyOn(couponlyBackend,'sendCouponlyEmailCode').mockRejectedValue(new Error('Could not send the code.'));
    const view = await onboarding();
    await fireEvent.changeText(view.getByLabelText('Email'), 'student@gmail.com');
    await fireEvent.press(view.getByText('Send login code'));
    expect(await view.findByText('Could not send the code.')).toBeTruthy();
  });
  it('requires name, date of birth, institution and phone before starting registration', async () => {
    jest.mocked(useLocalSearchParams).mockReturnValue({ flow: 'signup' });
    jest.spyOn(couponlyBackend,'registrationInstitutions').mockResolvedValue([]);
    const begin = jest.spyOn(couponlyBackend,'beginStudentRegistration');
    const view = await onboarding();
    expect(view.getByText('Step 1 of 3')).toBeTruthy();
    await fireEvent.changeText(view.getByLabelText('Email address'), 'student@gmail.com');
    await fireEvent.changeText(view.getByLabelText('Full name'), 'Test Student');
    await fireEvent.press(view.getByText('Continue to documents'));
    expect(begin).not.toHaveBeenCalled();
  });
});
