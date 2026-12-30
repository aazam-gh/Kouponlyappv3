import '@/src/localization/i18n';
import { useFonts } from "expo-font";
import {
  Outfit_400Regular,
  Outfit_600SemiBold,
  Outfit_700Bold,
} from "@expo-google-fonts/outfit";
import { router, Stack, useSegments } from "expo-router";
import * as Notifications from "expo-notifications";
import React from "react";
import { StatusBar } from "expo-status-bar";
import { Alert, AppState, BackHandler, LogBox, Platform, View } from "react-native";
import { Image } from "expo-image";
import * as SplashScreen from "expo-splash-screen";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Toast } from "@/components/ui";
import HomeLaunchPromotion from '@/components/home/HomeLaunchPromotion';
import { StoreProvider } from "@/lib/store";
import { ThemeProvider, useAppTheme } from "@/lib/theme";
import { AuthProvider } from "@/lib/auth";
import { CatalogueProvider } from "@/lib/catalogue";
import { BenefitsProvider } from "@/lib/benefits";
import { ProfileProvider } from "@/lib/profile";
import { NearbyProvider } from "@/lib/nearby";
import { useAuth } from "@/lib/auth";
import { setupCouponlyNotificationChannels, syncCouponlyPushToken } from "@/lib/couponlyPush";
import { AppThemeProvider } from '@/context/AppThemeContext';
import { LocaleProvider } from '@/context/LocaleContext';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/utils/queryClient';
import { AnalyticsProvider } from '@/lib/analytics';
import { usePostHog } from 'posthog-react-native';
import { ReduceMotion, ReducedMotionConfig } from 'react-native-reanimated';
import { markFirstRunComplete } from '@/lib/first-run';
import { clearPendingVerification, getPendingVerification } from '@/lib/verification-pending';
import { getCouponlyVerificationStatus } from '@/lib/couponlyBackend';

// The app deliberately applies the student's reduced-motion preference globally.
LogBox.ignoreLogs(['[Reanimated] Reduced motion setting is overwritten with mode']);

// Keep the native logo visible until the first app layout has rendered.
void SplashScreen.preventAutoHideAsync().catch(() => {});

export const unstable_settings = { anchor: "(tabs)" };

function AppNavigation(){
  const theme=useAppTheme();
  const { user, session, signOut }=useAuth();
  const posthog=usePostHog();
  const segments=useSegments();
  const screen=segments.filter(segment=>!segment.startsWith('(')).join('/')||'home';
  const isHomeRoute=segments[0]==='(tabs)'&&(screen==='home'||screen==='index');
  // Android edge swipes are delivered as system back presses. A route opened
  // directly (for example from a notification) may have no stack entry to pop.
  React.useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (router.canGoBack()) return false;
      if (isHomeRoute) return false;
      router.replace('/(tabs)' as any);
      return true;
    });
    return () => subscription.remove();
  }, [isHomeRoute]);
  const previousUserId=React.useRef<string|null>(null);
  React.useEffect(()=>{
    const userId=session?.user.id??null;
    if(userId&&previousUserId.current&&previousUserId.current!==userId)posthog.reset();
    if(userId){posthog.identify(userId);void markFirstRunComplete();}
    else if(previousUserId.current)posthog.reset();
    previousUserId.current=userId;
  },[posthog,session?.user.id]);
  React.useEffect(()=>{
    posthog.screen(screen);
  },[posthog,screen]);
  React.useEffect(() => {
    let active = true;
    let checking = false;
    const checkRejection = async () => {
      if (checking || AppState.currentState !== 'active') return;
      checking = true;
      try {
        const pending = await getPendingVerification();
        if (!pending || (session?.user.email && session.user.email !== pending.email)) return;
        const result = await getCouponlyVerificationStatus(pending.requestId, pending.statusToken);
        if (!active || result.status !== 'rejected') return;
        await clearPendingVerification();
        if (session) await signOut();
        router.replace('/kouponly' as any);
        Alert.alert('Your application has been rejected',
          'Check your email for the reason. You can continue browsing as a guest and register again the next time you try to redeem a discount.',
          [{text:'Continue Browsing'}]);
      } catch { /* Retry on the next foreground check. */ }
      finally { checking = false; }
    };
    void checkRejection();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void checkRejection(); });
    const poll = setInterval(() => void checkRejection(), 15000);
    return () => { active = false; listener.remove(); clearInterval(poll); };
  }, [session?.user.id, session?.user.email, signOut]);
  React.useEffect(()=>{void setupCouponlyNotificationChannels().catch(()=>{});},[]);
  React.useEffect(()=>{
    if(!user)return;
    // Existing accounts may have never reached onboarding's permission request.
    void syncCouponlyPushToken(user.id,true);
    const tokenSubscription=Notifications.addPushTokenListener(()=>{void syncCouponlyPushToken(user.id,false);});
    const resumeSubscription=AppState.addEventListener("change",state=>{if(state==="active")void syncCouponlyPushToken(user.id,false);});
    return ()=>{tokenSubscription.remove();resumeSubscription.remove();};
  },[user?.id]);
  React.useEffect(()=>{
    const openNotification=(response:Notifications.NotificationResponse|null)=>{
      if(!response)return;
      const data=response.notification.request.content.data;
      const vendorId=data?.vendorId;
      if(typeof vendorId==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(vendorId)){
        router.push({pathname:'/kouponly/vendor/[id]',params:{id:vendorId}} as any);
        void Notifications.clearLastNotificationResponseAsync().catch(()=>{});
        return;
      }
      const path=data?.path;
      const supported=new Set(['/kouponly','/kouponly/history','/kouponly/map','/kouponly/opportunities','/kouponly/saved','/kouponly/search','/notifications']);
      if(typeof path==='string'&&supported.has(path)){
        router.push(path as any);
        void Notifications.clearLastNotificationResponseAsync().catch(()=>{});
      }
    };
    void Notifications.getLastNotificationResponseAsync().then(openNotification).catch(()=>{});
    const subscription=Notifications.addNotificationResponseReceivedListener(openNotification);
    return ()=>subscription.remove();
  },[]);
  return <><ReducedMotionConfig mode={theme.motion.reduceMotion ? ReduceMotion.Always : ReduceMotion.System}/><StatusBar style={theme.dark?"light":"dark"}/><Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:theme.colors.paper},animation:theme.motion.reduceMotion?"fade":"default"}}/><HomeLaunchPromotion enabled={!!user&&isHomeRoute}/><Toast/></>;
}

export default function RootLayout(){
  const [loaded, fontError]=useFonts({
    'Outfit-Regular': Outfit_400Regular,
    'Outfit-SemiBold': Outfit_600SemiBold,
    'Outfit-Bold': Outfit_700Bold,
  });
  const onAppLayout=React.useCallback(()=>{
    if(loaded||fontError)void SplashScreen.hideAsync().catch(()=>{});
  },[loaded,fontError]);
  if(!loaded&&!fontError)return <View style={{flex:1,backgroundColor:"#FFFFFF",alignItems:"center",justifyContent:"center"}}><StatusBar style="dark"/><Image source={require('../assets/images/kouponly-logo.webp')} style={{width:240,height:240}} contentFit="contain" accessibilityLabel="Kouponly logo"/></View>;
  return <View style={{flex:1}} onLayout={onAppLayout}><AnalyticsProvider><SafeAreaProvider><QueryClientProvider client={queryClient}><AppThemeProvider><LocaleProvider><ThemeProvider><AuthProvider><ProfileProvider><BenefitsProvider><CatalogueProvider><NearbyProvider><StoreProvider><AppNavigation/></StoreProvider></NearbyProvider></CatalogueProvider></BenefitsProvider></ProfileProvider></AuthProvider></ThemeProvider></LocaleProvider></AppThemeProvider></QueryClientProvider></SafeAreaProvider></AnalyticsProvider></View>;
}
