import { useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/utils/queryClient';
import { fetchVendorDeal } from '@/lib/backend';
import { offerDiscountLabel } from '@/lib/offer-presentation';
import Animated from 'react-native-reanimated';
import { CONTENT_ENTER } from '@/utils/motion';
import ScalePressable from '@/components/ScalePressable';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AppHeader from '../../components/navigation/AppHeader';
import { useAppTheme } from '../../context/AppThemeContext';
import { Typography } from '../../constants/Typography';
import { useAuth } from '../../lib/auth';
import { useCatalogue } from '../../lib/catalogue';
import { dealAtBranch, isOfferExhausted, offerBranchLabel } from '../../lib/vendor-branches';
import { dealById } from '../../lib/data';
import { benefitsError, isCouponOfferUsed, makeMutationId, redeemSubscriptionCoupon, useBenefits } from '../../lib/benefits';
import { usePostHog } from 'posthog-react-native';
import { useStore } from '../../lib/store';
import { OnboardingField } from '@/components/onboarding/OnboardingUI';
import { offerAmounts } from '@/utils/offer-amounts';
import { parseBillAmount } from '@/utils/bill-amount';
import { syncCouponlyPushToken } from '@/lib/couponlyPush';
import { StudentRedemptionAccess } from '@/components/redeem/StudentRedemptionAccess';
import { StateSurface } from '@/components/StateSurface';

export default function RedeemScreen() {
  const posthog = usePostHog();
  const queryClient = useQueryClient();
  const { id, vendorId, offerId, offerIndex, branch } = useLocalSearchParams<{ id: string; vendorId?: string; offerId?: string; offerIndex?: string; branch?: string }>();
  const router = useRouter(); const { theme } = useAppTheme(); const styles = makeStyles(theme); const insets = useSafeAreaInsets(); const { user, loading: authLoading, studentVerification, refreshStudentAccess } = useAuth();
  useEffect(() => { if (user?.id) void refreshStudentAccess?.().catch(() => {}); }, [user?.id, refreshStudentAccess]);
  const { status: catalogueStatus } = useCatalogue(!vendorId); const { benefits, refresh, loading, error: benefitsFailure } = useBenefits(); const { retrySync } = useStore();
  const catalogueDeal = dealById(id);
  const vendor = useQuery({
    queryKey: ['vendor-detail', vendorId],
    queryFn: () => fetchVendorDeal(vendorId!),
    enabled: !!vendorId && (!catalogueDeal || !!offerId && !catalogueDeal.offers?.some(offer => offer.id === offerId)),
  });
  const vendorDeal = vendor.data ?? catalogueDeal;
  const deal = vendorDeal ? dealAtBranch(vendorDeal, branch) : undefined;
  const offer = deal?.offers?.find(item => offerId ? item.id === offerId : item.index === Number(offerIndex ?? 0));
  const discountLabel = offer && offerDiscountLabel(offer);
  const currency = offer?.currency || 'INR';
  const isFree = offer?.discountType === 'free';
  const isBogo = offer?.discountType === 'buy1get1';
  const isCombo = offer?.discountType === 'combo';
  const isExclusive = offer?.discountType === 'fixed_price';
  const subtotalLabel = isFree ? 'Price of eligible free items'
    : isBogo ? 'Total for both eligible items'
    : isCombo ? 'Regular subtotal for the combo'
    : isExclusive ? 'Regular price of the eligible item or service'
    : 'Eligible subtotal before discount';
  const payableLabel = isFree ? 'Payable for eligible free items'
    : isCombo ? 'Payable for the combo'
    : isBogo ? 'Payable for both eligible items'
    : 'Payable for eligible items';
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [receipt, setReceipt] = useState<Awaited<ReturnType<typeof redeemSubscriptionCoupon>> | null>(null);
  const [freeItemAmount, setFreeItemAmount] = useState('');
  const selectedBranch = (branch ? deal?.locations?.find(location => location.id === branch || location.branchId === branch) : undefined) || (deal?.locations?.length === 1 ? deal.locations[0] : undefined);
  const branchKey = selectedBranch?.branchId || selectedBranch?.id || '';
  const branchMissing = !!deal?.locations?.length && !selectedBranch;
  const branchLabel = selectedBranch?.name || selectedBranch?.address || (offer ? offerBranchLabel(offer, deal?.locations) : '');
  const [billAmount, setBillAmount] = useState('');
  const [billError, setBillError] = useState('');
  const [freeItemError, setFreeItemError] = useState('');
  const request = useRef<{ round: string; mutation: string; billAmount: number | null }>({ round: '', mutation: '', billAmount: null }); const inFlight = useRef(false);
  const context = `${user?.id ?? ''}:${id}:${offer?.id ?? ''}:${branch ?? ''}`; const currentContext = useRef(context); currentContext.current = context;
  useEffect(() => { setReceipt(null); setError(''); setBusy(false); setBillAmount(''); setFreeItemAmount(''); setBillError(''); setFreeItemError(''); request.current = { round: '', mutation: '', billAmount: null }; inFlight.current = false; }, [context]);
  const parsedBill = parseBillAmount(billAmount);
  const parsedFreeItem = parseBillAmount(freeItemAmount);
  const amounts = offer && parsedBill ? offerAmounts(offer, parsedBill, parsedFreeItem) : null;
  const subscription = benefits?.subscription; const used = !!offer?.id && isCouponOfferUsed(benefits, offer.id, deal?.vendorId, branchKey);
  const confirm = async () => {
    if (inFlight.current || !subscription || !offer || studentVerification === 'pending' || studentVerification === 'revoked') return;
    if (isOfferExhausted(offer) && !request.current.mutation) { setError(benefitsError('OFFER_EXHAUSTED')); return; }
    if (branchMissing) { setError('Select a branch on the vendor page before redeeming.'); return; }
    const amount = request.current.billAmount ?? parseBillAmount(billAmount);
    if (amount === null) { setBillError('Enter an amount greater than zero with up to two decimal places.'); return; }
    if (!request.current.mutation && isBogo && (parsedFreeItem === null || parsedFreeItem > amount / 2)) {
      setFreeItemError('Enter the cheaper item’s price. It must be greater than zero and at most half the total.');
      return;
    }
    if (!amounts && !request.current.mutation) {
      setBillError((isCombo || isExclusive) && offer.discountValue != null && amount < offer.discountValue
        ? 'The regular price must be at least the offer price.'
        : 'This offer could not be applied. Ask staff to check the offer before confirming.');
      return;
    }
    if (!request.current.mutation) request.current = { round: subscription.roundId, mutation: makeMutationId(), billAmount: amount };
    Keyboard.dismiss(); setBillError('');
    inFlight.current = true; setBusy(true); setError('');
    try {
      const result = await redeemSubscriptionCoupon(offer.id, request.current.round, request.current.mutation, amount, isBogo ? parsedFreeItem ?? undefined : undefined, branchKey);
      if (currentContext.current !== context) return;
      setReceipt(result);
      try { posthog?.capture('coupon_redeemed'); } catch {}
      if (user) {
        void syncCouponlyPushToken(user.id, true, true);
        void queryClient.invalidateQueries({ queryKey: queryKeys.redemptionHistory(user.id) });
        void queryClient.invalidateQueries({ queryKey: ['saved-tab-recent', user.id] });
      }
      await Promise.allSettled([refresh(), retrySync()]);
    } catch (e) { if (currentContext.current === context) { const message = e instanceof Error ? e.message : 'Unable to confirm this coupon. Try again.'; setError(message); if (message === benefitsError('ROUND_CHANGED')) request.current = { round: '', mutation: '', billAmount: null }; await refresh().catch(() => {}); } }
    finally { if (currentContext.current === context) { setBusy(false); inFlight.current = false; } }
  };
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/kouponly' as any);
  return <View style={[styles.screen, {paddingTop:insets.top}]}>
    <AppHeader title={receipt ? 'Confirmation' : 'Redeem offer'} onBackPress={goBack} />
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24, paddingTop:12 }]}>
      <Animated.View key={receipt ? "receipt" : "confirm"} entering={CONTENT_ENTER} style={{ gap: 20 }}>{receipt ? <>
        <View style={styles.successHeader}>
          <View style={styles.successIcon}><Ionicons name="checkmark" size={28} color={theme.brand} /></View>
          <Text accessibilityRole="header" style={styles.successTitle}>You're all set</Text>
          <Text style={styles.centerCopy}>Your redemption is confirmed.</Text>
        </View>
        <View style={styles.ticket}>
          <Vendor name={receipt.vendorName} logo={deal?.logo} />
          <Text style={styles.offerTitle}>{receipt.offerTitle}</Text>
          <View style={styles.codeCard}>
            <Text style={styles.eyebrow}>CONFIRMATION CODE</Text>
            <Text selectable accessibilityLabel="Unique redemption code" style={styles.code}>{receipt.code ?? '—'}</Text>
            <Text style={styles.centerCopy}>Show this to the staff at checkout.</Text>
          </View>
          {(deal?.locations?.length ?? 0) > 1 ? <Text style={styles.body}>{receipt.branchName || branchLabel}</Text> : null}
          <View style={styles.amountRow}><Text style={styles.body}>{subtotalLabel}</Text><Text selectable testID="redemption-bill-amount" style={styles.amountValue}>{receipt.currency} {receipt.billAmount.toFixed(2)}</Text></View>
          {receipt.payableAmount != null ? <AmountSummary currency={receipt.currency} payable={receipt.payableAmount} saved={receipt.estimatedSavings ?? 0} payableLabel={payableLabel} /> : null}
          <Text selectable accessibilityLabel="Redeemed at" style={styles.centerCopy}>{new Date(receipt.consumedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })} IST</Text>
        </View>
        <Action label="Done" onPress={goBack} />
      </> : authLoading ? <StateSurface kind="loading" /> : !user || studentVerification === 'pending' || studentVerification === 'revoked'
        ? <StudentRedemptionAccess status={studentVerification === 'verified' ? null : studentVerification ?? null} onBrowse={() => router.back()} />
      : !deal || !offer ? <Text style={styles.body}>{(!vendorId && catalogueStatus === 'loading') || vendor.isFetching ? 'Loading offer…' : 'This offer is unavailable.'}</Text>
      : <>
        <Vendor name={deal.name} logo={deal.logo} />
        <View style={styles.offerPanel}>
          <Text style={styles.eyebrow}>IN-STORE OFFER</Text>
          <Text style={styles.offerTitle}>{offer.title}</Text>
          {(deal.locations?.length ?? 0) > 1 ? <View style={styles.mode}><Ionicons name="location-outline" size={16} color={theme.mutedText} /><Text style={[styles.body, { flex: 1 }]}>{branchLabel}</Text></View> : null}
          {discountLabel ? <Text style={styles.discount}>{discountLabel}</Text> : null}
        </View>
        {loading && !benefits ? <ActivityIndicator color={theme.actionSolid} /> : subscription ? <>
          {(isOfferExhausted(offer) && !request.current.mutation) || error === benefitsError('OFFER_EXHAUSTED') ? <Text style={styles.body}>Fully redeemed · All available coupons have been used.</Text> : used ? <><Text style={styles.error}>This offer’s coupon is already used. Available again {new Date(subscription.endsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST. {benefits.rewardedReferrals < benefits.referralLimit ? 'Invite friends to earn an earlier coupon refresh.' : 'Your referral refresh limit has been reached.'}</Text><Action label="Invite friends" onPress={() => router.push('/invite-code')} />{error && request.current.mutation ? <Action label="Recover confirmation" disabled={busy} onPress={() => void confirm()} /> : null}</> : offer.redemption === 'online' ? <Text style={styles.body}>Online coupon redemption is not available.</Text> : <>
            <Text style={styles.body}>{request.current.mutation ? 'These amounts are locked while we recover your confirmation.'
              : isFree ? 'Enter only the items covered by this offer. Any other purchases are still due.'
              : 'Use the regular prices of the items covered by this offer.'}</Text>
            <OnboardingField label={`${subtotalLabel} (${currency})`} testID="bill-amount" value={billAmount} onChangeText={value => { setBillAmount(value); setBillError(''); setFreeItemError(''); }} error={billError} keyboardType="decimal-pad" maxLength={13} editable={!busy && !request.current.mutation} placeholder="0.00" />
            {isBogo ? <OnboardingField label={`Price of the cheaper item (${currency})`} testID="free-item-amount" value={freeItemAmount} onChangeText={value => { setFreeItemAmount(value); setFreeItemError(''); }} error={freeItemError} keyboardType="decimal-pad" maxLength={13} editable={!busy && !request.current.mutation} placeholder="0.00" /> : null}
            {amounts ? <AmountSummary currency={currency} payable={amounts.payable} saved={amounts.saved} payableLabel={payableLabel} /> : null}
            <Text style={styles.centerCopy}>Confirm at the counter. This uses your monthly coupon for this offer at this branch.</Text>
            <Action label={busy ? 'Confirming…' : 'Confirm redemption'} disabled={busy} onPress={() => void confirm()} />
          </>}
        </> : !benefitsFailure ? <Text style={styles.body}>Verify your email to access free coupons.</Text> : null}
        {error || benefitsFailure ? <><Text selectable accessibilityRole="alert" style={styles.error}>{error || benefitsFailure}</Text><Action label="Refresh coupons" onPress={() => void refresh().catch(() => {})} /></> : null}
      </>}</Animated.View>
    </ScrollView>
  </View>;
}
function Vendor({name, logo}: {name: string; logo?: string}) {
  const {theme} = useAppTheme(); const styles = makeStyles(theme);
  return <View style={styles.vendor}>{logo ? <View style={styles.logoTile}><Image accessible={false} source={{uri:logo}} resizeMode="cover" style={styles.logo} /></View> : null}<Text accessibilityRole="header" style={styles.vendorName}>{name}</Text></View>;
}
function makeStyles(theme: ReturnType<typeof useAppTheme>['theme']) {
  return StyleSheet.create({
    screen:{flex:1,backgroundColor:theme.background},
    content:{paddingHorizontal:20,gap:20},
    vendor:{flexDirection:'row',alignItems:'center',gap:16},
    vendorName:{flex:1,color:theme.text,fontSize:21,lineHeight:28,...Typography.getTextVariantStyle('bodyStrong')},
    logoTile:{width:48,height:48,borderRadius:14,backgroundColor:theme.cardMuted,overflow:'hidden'},
    logo:{width:'100%',height:'100%'},
    offerPanel:{backgroundColor:theme.cardMuted,borderRadius:20,padding:20,gap:10},
    mode:{flexDirection:'row',gap:6,alignItems:'center'},
    eyebrow:{color:theme.mutedText,fontSize:11,letterSpacing:1,...Typography.getTextVariantStyle('bodyStrong')},
    offerTitle:{color:theme.text,fontSize:25,lineHeight:32,...Typography.getTextVariantStyle('bodyStrong')},
    discount:{color:theme.text,fontSize:16,...Typography.getTextVariantStyle('bodyStrong')},
    body:{color:theme.mutedText,fontSize:14,lineHeight:22,...Typography.getTextVariantStyle('body')},
    amountLabel:{color:theme.text,fontSize:14,...Typography.getTextVariantStyle('bodyStrong')},
    error:{color:theme.danger,fontSize:14,...Typography.getTextVariantStyle('body')},
    centerCopy:{color:theme.mutedText,fontSize:13,lineHeight:20,textAlign:'center',...Typography.getTextVariantStyle('body')},
    ticket:{backgroundColor:theme.card,borderColor:theme.border,borderWidth:1,borderRadius:24,padding:20,gap:20},
    codeCard:{backgroundColor:theme.cardMuted,borderRadius:16,padding:20,alignItems:'center',gap:10},
    code:{color:theme.text,fontSize:36,letterSpacing:5,textAlign:'center',...Typography.getTextVariantStyle('display')},
    successHeader:{alignItems:'center',gap:8,paddingVertical:12},
    successIcon:{width:56,height:56,borderRadius:28,backgroundColor:theme.brandSoft,alignItems:'center',justifyContent:'center',marginBottom:4},
    successTitle:{color:theme.text,fontSize:28,...Typography.getTextVariantStyle('display')},
    amountSummary:{gap:12,borderTopWidth:1,borderTopColor:theme.border,paddingTop:16},
    amountRow:{flexDirection:'row',justifyContent:'space-between',alignItems:'baseline',gap:16,flexWrap:'wrap'},
    amountValue:{color:theme.text,fontSize:15,fontVariant:['tabular-nums'],...Typography.getTextVariantStyle('bodyStrong')},
    payable:{color:theme.text,fontSize:24,fontVariant:['tabular-nums'],...Typography.getTextVariantStyle('bodyStrong')},
    savings:{color:theme.brandText,fontSize:14,...Typography.getTextVariantStyle('bodyStrong')},
  });
}

function AmountSummary({ currency, payable, saved, payableLabel }: { currency: string; payable: number; saved: number; payableLabel: string }) {
  const { theme } = useAppTheme(); const styles = makeStyles(theme);
  return <View testID="offer-amounts" style={styles.amountSummary}>
    <View style={styles.amountRow}><Text style={styles.body}>You save</Text><Text selectable style={styles.savings}>{currency} {saved.toFixed(2)}</Text></View>
    <View style={styles.amountRow}><Text style={styles.amountLabel}>{payableLabel}</Text><Text selectable style={styles.payable}>{currency} {payable.toFixed(2)}</Text></View>
  </View>;
}

function Action({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  const { theme } = useAppTheme(); return <ScalePressable accessibilityRole="button" accessibilityState={{disabled, busy:disabled}} disabled={disabled} onPress={onPress} style={{ minHeight: 54, padding: 14, borderRadius: 30, backgroundColor: theme.actionSolid, opacity: disabled ? 0.5 : 1, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: theme.buttonText, ...Typography.getTextVariantStyle('bodyStrong') }}>{label}</Text></ScalePressable>;
}
