import * as Clipboard from 'expo-clipboard';
import { normalizeDigits } from '@/utils/numbers';
import ScalePressable from '@/components/ScalePressable';
import AndroidBottomSheetModal from '@/components/AndroidBottomSheetModal';
import { File } from 'expo-file-system';
import { useQuery } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image as ExpoImage } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputInstance } from 'react-native';
import { InlineNotice, OnboardingField, OnboardingPrimaryButton, OnboardingScaffold, OnboardingTextButton } from '@/components/onboarding/OnboardingUI';
import { benefitsRpc } from '@/lib/benefits';
import { useAuth } from '@/lib/auth';
import { getSupabase } from '@/lib/supabase';
import {
  beginStudentRegistration, finishStudentRegistration, getCouponlyVerificationStatus, getMyCouponlyVerification,
  registrationInstitutions, removeRegistrationDocument, sendCouponlyEmailCode, sendRegistrationCode,
  uploadRegistrationDocument, verifyCouponlyEmailCode, type CouponlyVerificationStatus, type RegistrationDraft,
} from '@/lib/couponlyBackend';
import { type ThemeColors, useAppTheme } from '@/lib/theme';
import { clearPendingVerification, savePendingVerification } from '@/lib/verification-pending';

type Flow = 'signup' | 'login' | 'verification';
type Step = 'email' | 'code' | 'document' | 'status';
type PickedDocument = { id: string; name: string; file: File };
const MIME_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'application/pdf'];
const DUPLICATE = 'An account already exists with these details';
const UPLOAD_SOURCES = [
  { source: 'camera', icon: 'camera-outline', title: 'Take a photo', detail: 'Use your camera' },
  { source: 'gallery', icon: 'images-outline', title: 'Choose from gallery', detail: 'Select an image' },
  { source: 'files', icon: 'folder-open-outline', title: 'Browse files', detail: 'Select from your device' },
] as const;
const dateValue = (value: Date) => `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
const parseDate = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(2000, 0, 1);

export default function KouponlyOnboardingScreen() {
  const params = useLocalSearchParams<{ flow?: Flow; step?: Step; email?: string; requestId?: string; statusToken?: string; reverify?: string }>();
  const reverifying = params.reverify === 'true';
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
  const [fullName, setFullName] = React.useState('');
  const [institution, setInstitution] = React.useState<{id:string; name:string}>();
  const [institutionOpen, setInstitutionOpen] = React.useState(false);
  const institutions = useQuery({queryKey:['registration-institutions'], queryFn:registrationInstitutions, enabled: flow === 'signup' && step === 'email'});
  const [dob, setDob] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [showDatePicker, setShowDatePicker] = React.useState(false);
  const [dateDraft, setDateDraft] = React.useState(() => parseDate(''));
  const [draft, setDraft] = React.useState<RegistrationDraft>();
  const [documents, setDocuments] = React.useState<PickedDocument[]>([]);
  const [showUploadDrawer, setShowUploadDrawer] = React.useState(false);
  const uploadSourceAfterDismiss = React.useRef<'camera' | 'gallery' | 'files' | null>(null);
  const [uploading, setUploading] = React.useState(false);
  const [request, setRequest] = React.useState<{ requestId: string; statusToken: string | null } | null>(typeof params.requestId === 'string' ? { requestId: params.requestId, statusToken: params.statusToken ?? null } : null);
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
      try { const result = await getCouponlyVerificationStatus(request.requestId, request.statusToken); if (active) { setStatus(result.status); } }
      catch { /* Keep showing the last request state if a poll is temporarily unavailable. */ }
    };
    void refresh();
    const interval = setInterval(() => { void refresh(); }, 15000);
    return () => { active = false; clearInterval(interval); };
  }, [step, request]);
  React.useEffect(() => {
    if (step === 'status' && status && status !== 'pending' && status !== 'approving' && status !== 'approved' && status !== 'rejected') void clearPendingVerification().catch(() => {});
  }, [step, status]);

  const handleError = (error: unknown, fallback: string) => {
    const problem = error as {code?: string; message?: string};
    if (problem?.code === 'DUPLICATE_REGISTRATION') {
      setCode('');
      setMessage(DUPLICATE);
    } else {
      setMessage(problem?.message || fallback);
    }
  };
  const sendCode = async () => {
    setBusy(true); setMessage('');
    try {
      if (flow === 'signup') {
        const next = await beginStudentRegistration({fullName, dob, phone: normalizeDigits(phone), email: normalizedEmail, universityId: institution?.id ?? '', inviteCode, reverify: String(reverifying)});
        setDraft(next); setDocuments([]); setStep('document');
      } else {
        await sendCouponlyEmailCode(normalizedEmail, 'login');
        setStep('code'); setResendCooldown(60); autoSubmitted.current = '';
      }
    } catch (error) { handleError(error, 'Unable to continue registration.'); }
    finally { setBusy(false); }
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
  const enterApprovedAccount = async () => {
    const current = await getSupabase().auth.getUser();
    if (current.data.user?.email?.toLowerCase() !== normalizedEmail) {
      setFlow('login');
      setStep('email');
      return;
    }
    const review = await getMyCouponlyVerification();
    if (review?.status === 'approved' && review.inviteCode) {
      await benefitsRpc('kouponly_claim_code', { p_code: review.inviteCode, p_mutation_id: review.requestId }).catch(() => {});
    }
    await refreshStudentAccess();
    if (review?.status === 'approved') await clearPendingVerification().catch(() => {});
    router.replace('/kouponly' as any);
  };
  const verifyCode = async () => {
    if (code.trim().length < 6 || verificationInFlight.current) return;
    verificationInFlight.current = true;
    setBusy(true); setMessage('');
    try {
      if (flow === 'signup' && draft) {
        const result = await finishStudentRegistration(draft, code.trim());
        if (!reverifying) await savePendingVerification({email: normalizedEmail, role: 'student', requestId: result.requestId, statusToken: result.statusToken}).catch(() => {});
        setRequest({requestId:result.requestId,statusToken:result.statusToken}); setStatus('pending'); setDocuments([]); setDraft(undefined); setStep('status');
        return;
      }
      await verifyCouponlyEmailCode(normalizedEmail, 'login', code.trim());
      const review = await getMyCouponlyVerification();
      if (review?.status === 'pending' || review?.status === 'approving') {
        setRequest({ requestId: review.requestId, statusToken: null });
        setStatus(review.status);
        setStep('status');
        return;
      }
      await enterApprovedAccount();
    } catch (error) { handleError(error, 'The code could not be verified.'); }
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
    try {
      if (flow === 'signup' && draft) await sendRegistrationCode(draft);
      else await sendCouponlyEmailCode(normalizedEmail, 'login');
      setResendCooldown(60);
    } catch (error) { handleError(error, 'Unable to send a new code.'); }
    finally { setBusy(false); }
  };
  const pickDocument = async (source: 'camera' | 'gallery' | 'files') => {
    if (!draft || documents.length >= 1 || busy) return;
    setMessage(''); setBusy(true);
    try {
      let file: File;
      let name: string;
      if (source === 'files') {
        const selected = await File.pickFileAsync({mimeTypes: MIME_TYPES});
        if (selected.canceled) return;
        file = selected.result;
        name = file.name;
      } else {
        if (source === 'camera' && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
          setMessage('Allow camera access in Settings or choose a document from your files.'); return;
        }
        const options: ImagePicker.ImagePickerOptions = {mediaTypes: ['images'], quality: 0.8};
        const selected = source === 'camera' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
        if (selected.canceled || !selected.assets[0]) return;
        file = new File(selected.assets[0].uri);
        name = selected.assets[0].fileName || file.name;
      }
      if (!file.size || file.size > 5 * 1024 * 1024) { setMessage('Choose a readable document up to 5 MB.'); return; }
      setUploading(true);
      const {id} = await uploadRegistrationDocument(draft, await file.base64());
      setDocuments(current => [...current, {id, name, file}]);
    } catch (error) { handleError(error, 'Unable to upload the selected document.'); }
    finally { setUploading(false); setBusy(false); }
  };
  const pickDocumentFromDrawer = (source: 'camera' | 'gallery' | 'files') => {
    setShowUploadDrawer(false);
    if (Platform.OS === 'ios') uploadSourceAfterDismiss.current = source;
    else setTimeout(() => void pickDocument(source), 250);
  };
  const onUploadDrawerDismiss = () => {
    const source = uploadSourceAfterDismiss.current;
    uploadSourceAfterDismiss.current = null;
    if (source) void pickDocument(source);
  };
  const removeDocument = async (id: string) => {
    if (!draft || busy) return;
    setMessage(''); setBusy(true);
    try {
      await removeRegistrationDocument(draft, id);
      setDocuments(current => current.filter(document => document.id !== id));
    } catch (error) { handleError(error, 'Unable to remove the document.'); }
    finally { setBusy(false); }
  };
  const submitDocuments = async () => {
    if (!draft || !documents.length) return;
    setBusy(true); setMessage('');
    try {
      await sendRegistrationCode(draft);
      setStep('code'); setResendCooldown(60); autoSubmitted.current = '';
    } catch (error) { handleError(error, 'Unable to send the email code.'); }
    finally { setBusy(false); }
  };

  const canResubmit = status === 'rejected' || status === 'cancelled' || status === 'expired';
  const continueFromStatus = async () => {
    if (status !== 'approved') { router.replace('/kouponly' as any); return; }
    setBusy(true);
    try { await enterApprovedAccount(); }
    catch (error) { handleError(error, 'Could not open your approved account. Try signing in again.'); }
    finally { setBusy(false); }
  };

  const heading = step === 'email' ? flow === 'login' ? t('onboarding_v2_login_title') : flow === 'verification' ? t('onboarding_v2_manual_email_title') : 'Verify your identity'
    : step === 'code' ? t('onboarding_v2_code_title') : step === 'document' ? `${t('onboarding_upload_id_title_prefix')} ${t('onboarding_upload_id_title_suffix')}` : 'Verification status';
  const subtitle = step === 'email' ? flow === 'login' ? t('onboarding_v2_login_subtitle') : flow === 'verification' ? t('onboarding_v2_manual_email_subtitle') : undefined
    : step === 'code' ? t('onboarding_v2_code_subtitle') : step === 'document' ? 'Upload a clear student ID or supporting document proving current enrolment.' : undefined;
  const primaryLabel = step === 'email' ? flow === 'login' ? t(isDemoLogin ? 'onboarding_login_action' : 'onboarding_v2_send_signin_code') : 'Continue to documents'
    : step === 'code' ? t('onboarding_otp_verify_button') : step === 'document' ? 'Send email code' : status === 'approved' ? 'Continue to Kouponly' : 'Continue Browsing';
  const onBack = () => {
    if (busy) return;
    if (step === 'code' || step === 'document') { setStep('email'); setCode(''); setDocuments([]); setDraft(undefined); setMessage(''); }
    else if (step === 'status') router.replace('/kouponly' as any);
    else router.back();
  };
  const progress = flow === 'login' || step === 'status' ? undefined
    : { current: step === 'email' ? 1 : step === 'document' ? 2 : 3, total: 3 };
  const disabled = step === 'email' ? !normalizedEmail || (isDemoLogin && !password) || (flow === 'signup' && (!fullName.trim() || !dob || !phone.trim() || !institution)) : step === 'code' ? code.trim().length < 6 : step === 'document' ? !documents.length : false;
  const onSubmit = step === 'email' ? isDemoLogin ? signInDemo : sendCode : step === 'code' ? verifyCode : step === 'document' ? submitDocuments : continueFromStatus;
  const loginEmailStep = flow === 'login' && step === 'email';
  const submit = () => { if (!busy && !disabled && message !== DUPLICATE) void onSubmit(); };
  const submitButton = <OnboardingPrimaryButton label={primaryLabel} loading={busy} disabled={disabled || message === DUPLICATE} onPress={submit} />;

  return <OnboardingScaffold
    transitionKey={`${flow}:${step}`}
    title={heading}
    subtitle={subtitle}
    onBack={onBack}
    onClose={() => { if (!busy) router.replace('/kouponly' as any); }}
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
      {flow === 'signup' ? <>
        <OnboardingField label="Full name" value={fullName} onChangeText={setFullName} autoComplete="name" autoCapitalize="words" maxLength={160} editable={!busy} />
        <View style={{ gap: 8 }}>
          <Text style={{ color: C.ink, fontSize: 14 }}>Date of birth</Text>
          <ScalePressable accessibilityRole="button" accessibilityLabel="Choose date of birth" onPress={openDatePicker} disabled={busy} style={{ minHeight: 56, borderRadius: 16, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ color: dob ? C.ink : C.muted }}>{dob || 'YYYY-MM-DD'}</Text>
            <Ionicons name="calendar-outline" size={20} color={C.muted} />
          </ScalePressable>
        </View>
        <View style={{ gap: 8 }}>
          <ScalePressable accessibilityRole="button" accessibilityLabel="Search institutions" accessibilityState={{ expanded: institutionOpen }} onPress={() => setInstitutionOpen(open => !open)} disabled={busy} style={{ minHeight: 56, borderRadius: 16, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 16, paddingRight: 48, flexDirection: 'row', alignItems: 'center', position: 'relative' }}>
            <Text style={{ flex: 1, minWidth: 0, color: institution ? C.ink : C.muted }}>{institution?.name || 'Search institutions'}</Text>
            <Ionicons name={institutionOpen ? 'chevron-up' : 'chevron-down'} size={20} color={C.muted} style={{ position: 'absolute', right: 16 }} />
          </ScalePressable>
          {institutionOpen ? <View style={{ maxHeight: 220, borderRadius: 16, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, overflow: 'hidden' }}>
            {institutions.isPending ? <Text style={[styles.legal, { padding: 14 }]}>Loading institutions…</Text> : null}
            {institutions.isError ? <OnboardingTextButton label="Retry loading institutions" onPress={() => void institutions.refetch()} /> : null}
            {institutions.data ? <ScrollView nestedScrollEnabled keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {institutions.data.map(item =>
                <ScalePressable key={item.id} accessibilityRole="button" onPress={() => { setInstitution(item); setInstitutionOpen(false); }} style={({ hovered, pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: hovered || pressed ? C.soft : C.card })}>
                  <Text style={{ flexShrink: 1, color: C.ink }}>{item.name}</Text>
                </ScalePressable>)}
            </ScrollView> : null}
          </View> : null}
        </View>
        <OnboardingField label="Phone number" value={phone} onChangeText={value => { const normalized = normalizeDigits(value); const digits = normalized.replace(/\D/g, ''); const localNumber = normalized.startsWith('+91') ? digits.slice(2) : digits; setPhone(localNumber ? `+91${localNumber}` : ''); }} keyboardType="phone-pad" autoComplete="tel" maxLength={24} editable={!busy} />
        <OnboardingField label="Invite code (optional)" value={inviteCode} onChangeText={text => setInviteCode(text.toUpperCase())} autoCapitalize="characters" autoCorrect={false} maxLength={5} editable={!busy} />
      </> : null}
      {flow === 'signup' ? <Text style={styles.legal}>{t('onboarding_v2_legal')}</Text> : null}
    </> : null}
    {step === 'code' ? <>
      <Text style={styles.intro}>{email}</Text>
      <OtpField value={code} onChangeText={value => { setCode(value); if (value.length < 6) autoSubmitted.current = ''; }} disabled={busy} />
      <OnboardingTextButton label={t('onboarding_otp_change_email')} onPress={onBack} />
      {resendCooldown > 0 ? <Text style={styles.legal}>{t('onboarding_otp_resend_in', { seconds: resendCooldown })}</Text> : <OnboardingTextButton label={t('onboarding_otp_resend')} disabled={busy} onPress={() => void resendCode()} />}
      <Text style={styles.legal}>{t('onboarding_v2_code_delay')}</Text>
    </> : null}
    {step === 'document' ? <>
      {uploading ? <Text accessibilityLiveRegion="polite" style={styles.legal}>Uploading and checking document…</Text> : null}
      <OnboardingPrimaryButton label="Upload document" disabled={busy || documents.length >= 1} onPress={() => setShowUploadDrawer(true)} />
      {documents.map(document => <View key={document.id} style={[styles.privacy, {backgroundColor: C.card}]}>
        {!/\.pdf$/i.test(document.name) ? <ExpoImage source={{uri: document.file.uri}} style={styles.previewImage} contentFit="contain" /> : null}
        <Text style={styles.legal}>{document.name}</Text>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          <OnboardingTextButton label="Preview" disabled={busy} onPress={() => void File.preview(document.file).catch(() => setMessage('This device could not preview the file.'))} />
          <OnboardingTextButton label="Remove" disabled={busy} onPress={() => void removeDocument(document.id)} />
        </View>
      </View>)}

    </> : null}
    {step === 'status' ? <>
      <InlineNotice tone={canResubmit ? 'error' : status === 'approved' ? 'success' : 'info'}>
        {status === 'approved' ? 'Your student account is approved.'
          : status === 'rejected' ? reverifying ? 'We could not verify your new documents. Your redemption access remains restricted. Check your email for details.' : 'Your application has been rejected. Check your email for the reason. You can continue browsing and register again when you next try to redeem.'
          : status === 'cancelled' ? 'This request was cancelled.'
          : status === 'expired' ? 'This request expired. Submit another document to try again.'
          : 'Your document is waiting for review. We’ll email you when we make a decision.'}
      </InlineNotice>
    </> : null}
    {/waitlist|wait.list|invite.only|signups?.*(disabled|restricted|not allowed)/i.test(message) ? <><InlineNotice tone="info">Pre-launch access is currently limited to the waitlist. Complete the waitlist form and we’ll let you know when you can join.</InlineNotice><OnboardingTextButton label="Join the Kouponly waitlist" onPress={() => void Linking.openURL('https://kouponly.in/waitlist#waitlist-form').catch(() => setMessage('Unable to open the waitlist. Visit kouponly.in.'))} /></> : null}
    {message === DUPLICATE ? <>
      <InlineNotice tone="error">{DUPLICATE}. The details you entered are already linked to an existing Kouponly account. Please log in to your existing account.</InlineNotice>
      <OnboardingTextButton label="Email couponly.info@coupon.in" onPress={() => void Linking.openURL('mailto:couponly.info@coupon.in')} />
      <OnboardingTextButton label="Log In" onPress={() => {setFlow('login'); setStep('email'); setMessage(''); setCode('');}} />
    </> : message ? <InlineNotice tone="error">{message}</InlineNotice> : null}
    <AndroidBottomSheetModal visible={showUploadDrawer} onClose={() => setShowUploadDrawer(false)} onDismiss={onUploadDrawerDismiss} backgroundColor={C.card} testID="upload-document-drawer">
      <View style={{ paddingHorizontal: 24, paddingBottom: 20, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text accessibilityRole="header" style={{ color: C.ink, fontSize: 22, fontWeight: '700' }}>Upload document</Text>
            <Text style={{ color: C.muted, fontSize: 14 }}>Choose where to find your document.</Text>
          </View>
          <ScalePressable accessibilityLabel="Close upload options" onPress={() => setShowUploadDrawer(false)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={20} color={C.ink} />
          </ScalePressable>
        </View>
        <View style={{ gap: 10 }}>
          {UPLOAD_SOURCES.map(({ source, icon, title, detail }) => <ScalePressable
            key={source}
            testID={`upload-source-${source}`}
            accessibilityLabel={`${title}. ${detail}`}
            onPress={() => pickDocumentFromDrawer(source)}
            style={({ pressed }) => ({ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 14, borderRadius: 18, backgroundColor: pressed ? C.soft : C.card, borderWidth: 1, borderColor: C.line })}
          >
            <View style={{ width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: C.soft }}>
              <Ionicons name={icon} size={22} color={C.ink} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={{ color: C.ink, fontSize: 16, fontWeight: '600' }}>{title}</Text>
              <Text style={{ color: C.muted, fontSize: 13 }}>{detail}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={C.muted} />
          </ScalePressable>)}
        </View>
      </View>
    </AndroidBottomSheetModal>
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
  previewImage: { width: '100%', height: 160, borderRadius: 12 },
  privacy: { borderRadius: 16, padding: 16, gap: 12 },
  privacyLinks: { flexDirection: 'row', gap: 20, flexWrap: 'wrap' },
  privacyLink: { fontSize: 13, lineHeight: 19, fontFamily: 'Outfit-Regular', textDecorationLine: 'underline' },
  otpWrap: { width: '100%' },
  otpCells: { flexDirection: 'row', justifyContent: 'center', gap: 7 },
  otpCell: { flex: 1, maxWidth: 52, minWidth: 38, height: 58, borderRadius: 14, borderWidth: 1.5, borderColor: C.line, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  otpCellActive: { borderColor: C.lime },
  otpDigit: { color: C.ink, fontSize: 24, fontWeight: '700' },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0 },
});
