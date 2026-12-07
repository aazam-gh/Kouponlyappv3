import * as Clipboard from 'expo-clipboard';
import { normalizeDigits } from '@/utils/numbers';
import ScalePressable from '@/components/ScalePressable';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image as ExpoImage } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { InlineNotice, OnboardingField, OnboardingPrimaryButton, OnboardingScaffold, OnboardingTextButton } from '@/components/onboarding/OnboardingUI';
import { benefitsRpc, makeMutationId } from '@/lib/benefits';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';
import { cancelCouponlyVerificationRequest, completeCouponlySignup, getCouponlyVerificationStatus, sendCouponlyEmailCode, submitCouponlyVerificationRequest, verifyCouponlyEmailCode, type CouponlyVerificationStatus, type VerificationRole } from '@/lib/couponlyBackend';
import { type ThemeColors, useAppTheme } from '@/lib/theme';
import { syncCouponlyPushToken } from '@/lib/couponlyPush';
import { clearPendingVerification, savePendingVerification } from '@/lib/verification-pending';

type Flow = 'signup' | 'login' | 'verification';
type Step = 'email' | 'code' | 'document' | 'status' | 'done';
type PickedImage = { base64: string; uri: string; extension: string; contentType: string };
const MAX_ID_BYTES = 3 * 1024 * 1024;
const dateValue = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
const parseDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(2000, 0, 1);

export default function KouponlyOnboardingScreen() {
  const params = useLocalSearchParams<{ flow?: Flow; step?: Step; email?: string; requestId?: string; statusToken?: string }>();
  const theme = useAppTheme(); const { colors: C } = theme;
  const { t } = useTranslation();
  const styles = React.useMemo(() => makeStyles(C), [theme.mode, theme.highContrast]);
  const { user, signIn, refreshStudentAccess } = useAuth();
  const [flow, setFlow] = React.useState<Flow>(params.flow === 'login' ? 'login' : 'signup');
  const [step, setStep] = React.useState<Step>(params.step === 'status' ? 'status' : 'email');
  const [email, setEmail] = React.useState(user?.email || (typeof params.email === 'string' ? params.email : ''));
  const [password, setPassword] = React.useState('');
  const passwordInput = React.useRef<TextInputInstance>(null);
  const normalizedEmail = email.trim().toLowerCase();
  const isDemoLogin = flow === 'login' && normalizedEmail === 'demo@apple.com';
  const [code, setCode] = React.useState('');
  const [inviteCode, setInviteCode] = React.useState('');
  const inviteRequest = React.useRef({code: '', id: ''});
  const [firstName, setFirstName] = React.useState('');
  const [lastName, setLastName] = React.useState('');
  const [dob, setDob] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [showDatePicker, setShowDatePicker] = React.useState(false);
  const [dateDraft, setDateDraft] = React.useState(() => parseDate(''));
  const role: VerificationRole = 'student';
  const [image, setImage] = React.useState<PickedImage | null>(null);
  const [request, setRequest] = React.useState<{ requestId: string; statusToken: string } | null>(typeof params.requestId === 'string' && typeof params.statusToken === 'string' ? { requestId: params.requestId, statusToken: params.statusToken } : null);
  const [status, setStatus] = React.useState<CouponlyVerificationStatus | null>(params.step === 'status' ? 'pending' : null);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState('');
  const [resendCooldown, setResendCooldown] = React.useState(0);
  const autoSubmitted = React.useRef('');
  const verificationInFlight = React.useRef(false);

  const openDatePicker = () => { setDateDraft(parseDate(dob)); setShowDatePicker(true); };
  const onDateChange = (_event: DateTimePickerEvent, selected?: Date) => {
    if (!selected) { if (Platform.OS === 'android') setShowDatePicker(false); return; }
    if (Platform.OS === 'android') { setShowDatePicker(false); setDob(dateValue(selected)); }
    else setDateDraft(selected);
  };

  React.useEffect(() => { if (flow !== 'login' && user?.email) setEmail(user.email); }, [flow, user?.email]);
  React.useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown(value => Math.max(0, value - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);
  React.useEffect(() => {
    if (step !== 'status' || !request) return;
    let active = true;
    const refresh = async () => {
      try { const result = await getCouponlyVerificationStatus(request.requestId, request.statusToken); if (active) setStatus(result.status); }
      catch { /* Keep showing the last request state if a poll is temporarily unavailable. */ }
    };
    void refresh();
    const interval = setInterval(() => { void refresh(); }, 15000);
    return () => { active = false; clearInterval(interval); };
  }, [step, request]);
  React.useEffect(() => {
    if (step === 'status' && status && status !== 'pending' && status !== 'approving') void clearPendingVerification();
  }, [step, status]);

  const sendCode = async () => {
    if (flow === 'signup' && dob.trim() && (!/^\d{4}-\d{2}-\d{2}$/.test(dob.trim()) || !Number.isFinite(Date.parse(dob.trim())) || new Date(dob.trim()).toISOString().slice(0, 10) !== dob.trim() || Date.parse(dob.trim()) > Date.now())) { setMessage('Enter a valid date of birth as YYYY-MM-DD.'); return; }
    setBusy(true); setMessage('');
    try {
      await sendCouponlyEmailCode(email.trim().toLowerCase(), flow);
      setStep('code');
      setResendCooldown(60);
      autoSubmitted.current = '';
      setMessage(flow === 'verification' ? 'We sent a code to confirm your email before ID review.' : flow === 'signup' ? 'Enter the verification code from your email.' : 'Enter the sign-in code from your email.');
    } catch (error) {
      const detail = error instanceof Error ? error.message : 'Unable to send the email code.';
      setMessage(detail);
    } finally { setBusy(false); }
  };
  const signInDemo = async () => {
    setBusy(true);
    setMessage('');
    try {
      const { error } = await signIn(normalizedEmail, password);
      if (error) { setMessage(error); return; }
      setPassword('');
      router.replace('/kouponly' as any);
    } finally { setBusy(false); }
  };
  const verifyCode = async () => {
    if (code.trim().length < 6 || verificationInFlight.current) return;
    verificationInFlight.current = true;
    setBusy(true); setMessage('');
    try {
      await verifyCouponlyEmailCode(email.trim().toLowerCase(), flow, code.trim());
      if (flow === 'verification') setStep('document');
      else if (flow === 'login') {
        const current = getSupabase().auth.getUser ? await getSupabase().auth.getUser() : null;
        const uid = current?.data.user?.id;
        if (uid) {
          const { data: profile } = await getSupabase().from('kouponly_students').select('id').eq('id', uid).maybeSingle();
          if (profile) { setStep('done'); router.replace('/kouponly' as any); return; }
        }
        setFlow('signup');
        setStep('email');
        setCode('');
        setMessage('Complete your name to finish creating your student profile.');
      } else await finishProfile();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The code could not be verified.'); }
    finally { verificationInFlight.current = false; setBusy(false); }
  };
  React.useEffect(() => {
    if (step === 'code' && code.length === 6 && code !== autoSubmitted.current) {
      autoSubmitted.current = code;
      void verifyCode();
    }
  }, [code, step]);
  const resendCode = async () => {
    if (resendCooldown > 0 || busy) return;
    setBusy(true); setMessage(''); setCode(''); autoSubmitted.current = '';
    try { await sendCouponlyEmailCode(email.trim().toLowerCase(), flow); setResendCooldown(60); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to send a new code.'); }
    finally { setBusy(false); }
  };
  const finishProfile = async () => {
    setBusy(true); setMessage('');
    try {
      const signup = await completeCouponlySignup({ dob: dob.trim() || undefined, phone: phone.trim() || undefined, email: user?.email || email.trim().toLowerCase(), firstName: firstName.trim(), lastName: lastName.trim(), accountRole: role });
      if (!signup.alreadyExists) Alert.alert('Welcome to Kouponly!', 'You have pre-launch access. Thanks for joining! Share Kouponly with your friends. You can find this message again in Notifications.', [{ text: 'Continue' }, { text: 'Visit Kouponly', onPress: () => { void Linking.openURL('https://kouponly.in').catch(() => setMessage('Unable to open the website.')); } }]);
      if (inviteCode.trim()) {
        const normalized = inviteCode.trim().toUpperCase();
        if (inviteRequest.current.code !== normalized) inviteRequest.current = {code: normalized, id: makeMutationId()};
        await benefitsRpc('kouponly_claim_code', {p_code: normalized, p_mutation_id: inviteRequest.current.id});
      }
      await refreshStudentAccess();
      const current = await getSupabase().auth.getUser();
      if (current.data.user) void syncCouponlyPushToken(current.data.user.id, true);
      setStep('done');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to save your student profile.'); }
    finally { setBusy(false); }
  };
  const pickImage = async () => {
    setMessage('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], base64: true, quality: 0.7 });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (asset.mimeType && !['image/jpeg', 'image/png'].includes(asset.mimeType)) setMessage(t('onboarding_upload_unsupported'));
      else if (!asset.width || !asset.height || Math.min(asset.width, asset.height) < 480) setMessage(t('onboarding_upload_too_small'));
      else if (!asset.base64) setMessage(t('onboarding_upload_unreadable'));
      else if (Math.ceil((asset.base64.length * 3) / 4) > MAX_ID_BYTES) setMessage(t('onboarding_upload_image_too_large'));
      else setImage({ base64: asset.base64, uri: asset.uri, extension: asset.mimeType?.split('/')[1] || 'jpg', contentType: asset.mimeType || 'image/jpeg' });
    } catch {
      setMessage(t('onboarding_upload_picker_failed'));
    }
  };
  const submitId = async () => {
    if (!image) { setMessage('Choose a clear photo of your student ID first.'); return; }
    setBusy(true); setMessage('');
    try {
      const result = await submitCouponlyVerificationRequest({ email: email.trim().toLowerCase(), role, idImageBase64: image.base64, imageExtension: image.extension, contentType: image.contentType, details: { firstName: firstName.trim(), lastName: lastName.trim() } });
      await savePendingVerification({ email: email.trim().toLowerCase(), role, requestId: result.requestId, statusToken: result.statusToken });
      setRequest({ requestId: result.requestId, statusToken: result.statusToken }); setStatus('pending'); setStep('status');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to submit your student ID.'); }
    finally { setBusy(false); }
  };
  const cancel = async () => {
    if (!request) return;
    setBusy(true); setMessage('');
    try { await cancelCouponlyVerificationRequest(request.requestId, request.statusToken); setStatus('cancelled'); await clearPendingVerification(); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to cancel the request.'); }
    finally { setBusy(false); }
  };

  const heading = step === 'email' ? flow === 'login' ? t('onboarding_v2_login_title') : flow === 'verification' ? t('onboarding_v2_manual_email_title') : t('onboarding_v2_email_title')
    : step === 'code' ? t('onboarding_v2_code_title') : step === 'document' ? `${t('onboarding_upload_id_title_prefix')} ${t('onboarding_upload_id_title_suffix')}` : step === 'status' ? 'Verification status' : t('onboarding_v2_success_title', { firstName });
  const subtitle = step === 'email' ? flow === 'login' ? t('onboarding_v2_login_subtitle') : flow === 'verification' ? t('onboarding_v2_manual_email_subtitle') : undefined
    : step === 'code' ? t('onboarding_v2_code_subtitle') : step === 'document' ? t('onboarding_upload_id_description') : undefined;
  const primaryLabel = step === 'email' ? flow === 'login' ? t(isDemoLogin ? 'onboarding_login_action' : 'onboarding_v2_send_signin_code') : t('onboarding_email_continue')
    : step === 'code' ? t('onboarding_otp_verify_button') : step === 'document' ? t('onboarding_upload_continue') : step === 'status' ? status === 'rejected' || status === 'cancelled' ? 'Start again' : 'Back to Kouponly' : 'Back to Kouponly';
  const onBack = () => {
    if (step === 'code') { setStep('email'); setCode(''); }
    else if (step === 'document') setStep('code');
    else if (step === 'status') setStep('document');
    else router.back();
  };
  const progress = flow === 'login' || step === 'done' ? undefined : flow === 'verification'
    ? { current: step === 'email' ? 2 : step === 'code' ? 3 : step === 'document' ? 4 : 5, total: 5 }
    : { current: step === 'email' ? 1 : 2, total: 2 };
  const disabled = step === 'email' ? !normalizedEmail || (isDemoLogin && !password) || (flow === 'signup' && (!firstName.trim() || !lastName.trim())) : step === 'code' ? code.trim().length < 6 : step === 'document' ? !image : false;
  const onSubmit = step === 'email' ? isDemoLogin ? signInDemo : sendCode : step === 'code' ? verifyCode : step === 'document' ? submitId : step === 'status' && (status === 'rejected' || status === 'cancelled') ? () => { setFlow('verification'); setStep('email'); setMessage(''); } : () => router.replace('/kouponly' as any);
  const loginEmailStep = flow === 'login' && step === 'email';
  const submit = () => { if (!busy && !disabled) void onSubmit(); };
  const submitButton = <OnboardingPrimaryButton label={primaryLabel} loadingLabel={step === 'code' && flow === 'signup' ? t('onboarding_v2_creating_account') : undefined} loading={busy} disabled={disabled} onPress={submit} />;

  return <OnboardingScaffold
    transitionKey={`${flow}:${step}`}
    title={heading}
    subtitle={subtitle}
    onBack={onBack}
    onClose={() => router.replace('/kouponly' as any)}
    progress={progress}
    footer={loginEmailStep ? undefined : submitButton}
  >
    {step === 'email' ? <>
      <OnboardingField
        label={loginEmailStep ? t('onboarding_login_email_placeholder') : t('onboarding_email_placeholder')}
        value={email}
        onChangeText={value => { setEmail(value); setPassword(''); setMessage(''); }}
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={loginEmailStep ? 'username' : 'email'}
        editable={!busy && (loginEmailStep || !user)}
        style={{ writingDirection: 'ltr', textAlign: 'left' }}
        returnKeyType={loginEmailStep ? 'go' : undefined}
        submitBehavior={loginEmailStep ? 'submit' : undefined}
        onSubmitEditing={loginEmailStep ? () => { if (isDemoLogin) passwordInput.current?.focus(); else submit(); } : undefined}
      />
      {isDemoLogin ? <OnboardingField inputRef={passwordInput} label={t('onboarding_demo_password')} value={password} onChangeText={value => { setPassword(value); setMessage(''); }} secureTextEntry autoComplete="current-password" autoCapitalize="none" autoCorrect={false} editable={!busy} returnKeyType="go" onSubmitEditing={submit} /> : null}
      {loginEmailStep ? submitButton : null}
      {flow === 'verification' ? <OnboardingTextButton label="School email domain not available? Suggest your institute" disabled={busy} onPress={() => router.push({ pathname: '/student-request', params: { kind: 'school', email } } as any)} /> : null}
      {flow === 'signup' ? <>
        <OnboardingField label={t('first_name_placeholder')} value={firstName} onChangeText={setFirstName} autoComplete="given-name" autoCapitalize="words" editable={!busy} />
        <OnboardingField label={t('last_name_placeholder')} value={lastName} onChangeText={setLastName} autoComplete="family-name" autoCapitalize="words" editable={!busy} />
        <View style={{ gap: 8 }}>
          <Text style={{ color: C.ink, fontSize: 14 }}>Date of birth (optional)</Text>
          <ScalePressable accessibilityRole="button" accessibilityLabel="Choose date of birth" onPress={openDatePicker} disabled={busy} style={{ minHeight: 56, borderRadius: 16, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: dob ? C.ink : C.muted }}>{dob || 'YYYY-MM-DD'}</Text>
            <Ionicons name="calendar-outline" size={20} color={C.muted} />
          </ScalePressable>
        </View>
        <OnboardingField label="Phone number (optional)" value={phone} onChangeText={value => setPhone(normalizeDigits(value).replace(/\D/g, ''))} keyboardType="phone-pad" autoComplete="tel" maxLength={15} editable={!busy} />
        <OnboardingField label="Invite code (optional)" value={inviteCode} onChangeText={text => setInviteCode(text.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={5} editable={!busy} />
      </> : null}
      {flow === 'signup' ? <Text style={styles.legal}>{t('onboarding_v2_legal')}</Text> : null}
      {flow !== 'verification' ? <OnboardingTextButton label={flow === 'signup' ? t('onboarding_login_action') : t('onboarding_v2_create_account')} disabled={busy} onPress={() => { setFlow(flow === 'signup' ? 'login' : 'signup'); setPassword(''); setMessage(''); }} /> : null}
    </> : null}
    {step === 'code' ? <>
      <Text style={styles.intro}>{email}</Text>
      <OtpField value={code} onChangeText={value => { setCode(value); if (value.length < 6) autoSubmitted.current = ''; }} disabled={busy} />
      <OnboardingTextButton label={t('onboarding_otp_change_email')} onPress={() => { setStep('email'); setCode(''); }} />
      {resendCooldown > 0 ? <Text style={styles.legal}>{t('onboarding_otp_resend_in', { seconds: resendCooldown })}</Text> : <OnboardingTextButton label={t('onboarding_otp_resend')} disabled={busy} onPress={() => void resendCode()} />}
      <Text style={styles.legal}>{t('onboarding_v2_code_delay')}</Text>
    </> : null}
    {step === 'document' ? <>
      <ScalePressable accessibilityLabel={image ? t('onboarding_upload_replace') : t('onboarding_upload_id_single')} accessibilityRole="button" activeOpacity={0.82} disabled={busy} onPress={() => void pickImage()} style={[styles.uploadZone, { backgroundColor: image ? C.soft : C.card, borderColor: image ? C.lime : C.line }]}>
        {image ? <><ExpoImage source={{ uri: image.uri }} style={styles.previewImage} contentFit="contain" /><View style={[styles.replaceBadge, { backgroundColor: C.ink }]}><Text style={[styles.replaceText, { color: C.onDark }]}>{t('onboarding_upload_replace')}</Text></View></> : <View style={styles.uploadPlaceholder}><Ionicons name="images-outline" size={36} color={C.muted} /><Text style={[styles.uploadLabel, { color: C.ink }]}>{t('onboarding_upload_id_single')}</Text><Text style={[styles.uploadInfo, { color: C.muted }]}>{t('onboarding_upload_id_info')}</Text></View>}
      </ScalePressable>
      <View style={styles.qualityList}>{(['corners', 'readable', 'glare'] as const).map(item => <View key={item} style={styles.qualityItem}><Ionicons name="checkmark-circle" size={18} color={C.lime} /><Text style={[styles.qualityText, { color: C.muted }]}>{t(`onboarding_upload_quality_${item}`)}</Text></View>)}</View>
      <View style={[styles.privacy, { backgroundColor: C.soft }]}><Text style={[styles.privacyText, { color: C.muted }]}>{t('onboarding_upload_privacy_explanation')}</Text><View style={styles.privacyLinks}><ScalePressable accessibilityRole="link" onPress={() => router.push('/privacy' as any)}><Text style={[styles.privacyLink, { color: C.lime }]}>{t('privacy_policy')}</Text></ScalePressable><ScalePressable accessibilityRole="link" onPress={() => router.push('/terms' as any)}><Text style={[styles.privacyLink, { color: C.lime }]}>{t('terms_and_conditions')}</Text></ScalePressable></View></View>
      {message ? <View><Text selectable accessibilityLiveRegion="polite" style={[styles.inlineError, { color: C.danger }]}>{message}</Text>{message === t('onboarding_upload_picker_failed') ? <ScalePressable accessibilityRole="button" onPress={() => void Linking.openSettings()} style={styles.settingsButton}><Text style={[styles.privacyLink, { color: C.lime }]}>{t('onboarding_v2_open_settings')}</Text></ScalePressable> : null}</View> : null}
    </> : null}
    {step === 'status' ? <>
      <InlineNotice tone={status === 'rejected' ? 'error' : status === 'approved' ? 'success' : 'info'}>{status === 'approved' ? 'Your student status is approved.' : status === 'rejected' ? 'The uploaded document could not be verified. Submit a clearer photo to try again.' : status === 'cancelled' ? 'This request was cancelled.' : 'Your request is waiting for review. This page checks for updates automatically.'}</InlineNotice>
      {request && status === 'pending' ? <OnboardingTextButton label="Cancel request" disabled={busy} onPress={() => void cancel()} /> : null}
      {(status === 'approved' || status === 'rejected' || status === 'cancelled') ? <OnboardingTextButton label={status === 'approved' ? 'Continue to sign in' : 'Start again'} onPress={() => { setFlow(status === 'approved' ? 'login' : 'verification'); setStep('email'); }} /> : null}
    </> : null}
    {step === 'done' ? <InlineNotice tone="success">{t('onboarding_v2_success_preview')}</InlineNotice> : null}
    {/waitlist|wait.list|invite.only|signups?.*(disabled|restricted|not allowed)/i.test(message) ? <><InlineNotice tone="info">Pre-launch access is currently limited to the waitlist. Complete the waitlist form and we’ll let you know when you can join.</InlineNotice><OnboardingTextButton label="Join the Kouponly waitlist" onPress={() => void Linking.openURL('https://kouponly.in/waitlist#waitlist-form').catch(() => setMessage('Unable to open the waitlist. Visit kouponly.in.'))} /></> : null}
    {message && step !== 'document' ? <InlineNotice tone={step === 'done' ? 'info' : 'error'}>{message}</InlineNotice> : null}
    {Platform.OS === 'ios' ? <Modal visible={showDatePicker} transparent animationType="fade" onRequestClose={() => setShowDatePicker(false)}>
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 24, backgroundColor: 'rgba(0,0,0,0.42)' }}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => setShowDatePicker(false)} accessibilityRole="button" accessibilityLabel="Cancel" />
        <View style={{ alignSelf: 'center', width: '100%', maxWidth: 420, borderRadius: 28, backgroundColor: C.card, padding: 20, gap: 8 }}>
          <View style={{ minHeight: 44, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ color: C.ink, fontSize: 17 }}>Date of birth</Text>
            <ScalePressable onPress={() => setShowDatePicker(false)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: C.muted }}>Cancel</Text></ScalePressable>
          </View>
          <DateTimePicker value={dateDraft} mode="date" display="spinner" onChange={onDateChange} maximumDate={new Date()} textColor={C.ink} />
          <ScalePressable onPress={() => { setDob(dateValue(dateDraft)); setShowDatePicker(false); }} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: C.lime }}><Text style={{ color: C.ink }}>Done</Text></ScalePressable>
        </View>
      </View>
    </Modal> : showDatePicker ? <DateTimePicker value={dateDraft} mode="date" display="default" onChange={onDateChange} maximumDate={new Date()} /> : null}
  </OnboardingScaffold>;
}

function OtpField({ value, onChangeText, disabled }: { value: string; onChangeText: (value: string) => void; disabled: boolean }) {
  const { colors: C } = useAppTheme();
  const styles = React.useMemo(() => makeStyles(C), [C]);
  const input = React.useRef<TextInputInstance>(null);
  return <View style={styles.otpWrap}>
    <ScalePressable activeOpacity={1} onPress={() => input.current?.focus()} style={styles.otpCells}>
      {Array.from({ length: 6 }, (_, index) => <View key={index} style={[styles.otpCell, index === value.length && styles.otpCellActive]}><Text style={styles.otpDigit}>{value[index] || ''}</Text></View>)}
    </ScalePressable>
    <TextInput ref={input} value={value} onChangeText={text => onChangeText(normalizeDigits(text).replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" editable={!disabled} autoFocus style={styles.hiddenInput} accessibilityLabel="Six-digit verification code" />
    <OnboardingTextButton label="Paste code" disabled={disabled} onPress={() => { void Clipboard.getStringAsync().then(text => { const digits = normalizeDigits(text).replace(/\D/g, ''); if (digits.length === 6) onChangeText(digits); else Alert.alert('Copy your code first', 'Copy the six-digit verification code from your email, then tap Paste code.'); }).catch(() => Alert.alert('Unable to paste', 'Enter the code using the keyboard.')); }} />
  </View>;
}

const makeStyles = (C: ThemeColors) => StyleSheet.create({
  intro: { fontSize: 15, lineHeight: 22, color: C.muted, textAlign: 'center' },
  legal: { fontSize: 13, lineHeight: 19, color: C.muted, textAlign: 'center' },
  preview: { width: '100%', height: 210, borderRadius: 18, backgroundColor: C.soft },
  uploadZone: { height: 230, borderWidth: 1.5, borderRadius: 20, borderStyle: 'dashed', overflow: 'hidden' },
  uploadPlaceholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 24 },
  uploadLabel: { fontSize: 16, lineHeight: 23, fontFamily: 'Outfit-Regular' },
  uploadInfo: { fontSize: 13, lineHeight: 19, textAlign: 'center', fontFamily: 'Outfit-Regular' },
  previewImage: { width: '100%', height: '100%' },
  replaceBadge: { position: 'absolute', right: 12, bottom: 12, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 8 },
  replaceText: { fontSize: 13, lineHeight: 19, fontFamily: 'Outfit-Regular' },
  qualityList: { gap: 10 },
  qualityItem: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  qualityText: { flex: 1, fontSize: 14, lineHeight: 20, fontFamily: 'Outfit-Regular' },
  privacy: { borderRadius: 16, padding: 16, gap: 12 },
  privacyText: { fontSize: 13, lineHeight: 19, fontFamily: 'Outfit-Regular' },
  privacyLinks: { flexDirection: 'row', gap: 20, flexWrap: 'wrap' },
  privacyLink: { fontSize: 13, lineHeight: 19, fontFamily: 'Outfit-Regular', textDecorationLine: 'underline' },
  inlineError: { fontSize: 13, lineHeight: 19, fontFamily: 'Outfit-Regular' },
  settingsButton: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  otpWrap: { width: '100%' },
  otpCells: { flexDirection: 'row', justifyContent: 'center', gap: 7 },
  otpCell: { flex: 1, maxWidth: 52, minWidth: 38, height: 58, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  otpCellActive: { borderColor: C.lime },
  otpDigit: { color: C.ink, fontSize: 24, fontWeight: '700' },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
