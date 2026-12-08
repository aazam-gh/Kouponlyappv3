import { router } from 'expo-router';
import { useAppTheme } from '@/lib/theme';
import { Text, View } from 'react-native';
import { OnboardingTextButton, InlineNotice } from '@/components/onboarding/OnboardingUI';

export function StudentRedemptionAccess({ status, onBrowse }: {status: 'pending' | 'revoked' | null; onBrowse: () => void}) {
  const {colors} = useAppTheme();
  if (status) return <View>
    <InlineNotice tone="info">{status === 'revoked'
      ? 'Your student verification has been revoked. Contact Kouponly support for help restoring redemption access.'
      : 'Get verified to unlock your discounts. We’re reviewing your student documents and will notify you when you can redeem discounts and claim giveaways.'}</InlineNotice>
    <OnboardingTextButton label="Continue Browsing" onPress={onBrowse} />
  </View>;
  const open = (flow: 'signup' | 'login') =>
    router.push({pathname:'/kouponly/onboarding',params:{flow}} as any);
  return <View>
    <Text accessibilityRole="header" style={{color:colors.ink,fontWeight:'700',fontSize:18}}>Create an account to redeem this discount</Text>
    <InlineNotice tone="info">You can browse Kouponly without an account. To redeem student discounts, sign up with your full name, date of birth, college or university, phone number and personal email. Upload your student ID or supporting document. Redemption unlocks once we verify your student status.</InlineNotice>
    <OnboardingTextButton label="Sign Up" onPress={() => open('signup')} />
    <OnboardingTextButton label="Log In" onPress={() => open('login')} />
    <OnboardingTextButton label="Continue Browsing" onPress={onBrowse} />
  </View>;
}
