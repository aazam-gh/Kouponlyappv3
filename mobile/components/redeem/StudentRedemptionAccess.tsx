import { router } from 'expo-router';
import { useAppTheme } from '@/lib/theme';
import { Text, View } from 'react-native';
import { OnboardingPrimaryButton, OnboardingSecondaryButton, OnboardingTextButton, InlineNotice } from '@/components/onboarding/OnboardingUI';

export function StudentRedemptionAccess({ status, onBrowse }: {status: 'pending' | 'revoked' | null; onBrowse: () => void}) {
  const {colors} = useAppTheme();
  if (status) return <View>
    <InlineNotice tone="info">{status === 'revoked'
      ? 'Your student verification has been revoked. Contact Kouponly support for help restoring redemption access.'
      : 'We’re reviewing your enrollment proof. You can keep browsing while you wait.'}</InlineNotice>
    <OnboardingTextButton label="Continue Browsing" onPress={onBrowse} />
  </View>;
  const open = (flow: 'signup' | 'login') =>
    router.push({pathname:'/kouponly/onboarding',params:{flow}} as any);
  return <View style={{gap:12}}>
    <Text accessibilityRole="header" style={{color:colors.ink,fontWeight:'700',fontSize:18}}>Create an account to redeem this discount</Text>
    <OnboardingPrimaryButton label="Sign Up" onPress={() => open('signup')} />
    <OnboardingSecondaryButton label="Log In" onPress={() => open('login')} />
    <OnboardingSecondaryButton label="Continue Browsing" onPress={onBrowse} />
  </View>;
}
