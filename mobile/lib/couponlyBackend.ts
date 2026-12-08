import { getSupabase, supabaseConfigured } from '@/lib/supabase';

export type VerificationRole = 'student' | 'creator';
export type CouponlyVerificationStatus = 'pending' | 'approving' | 'approved' | 'rejected' | 'cancelled' | 'expired' | 'profile_completed';

export async function invoke<T>(action: string, data: Record<string, unknown> = {}): Promise<T> {
  if (!supabaseConfigured) throw new Error('Supabase is not configured.');
  const { data: result, error } = await getSupabase().functions.invoke('kouponly-mobile-action', {
    body: { action, data },
  });
  if (error) {
    let code: string | undefined;
    let message = error.message || 'The request could not be completed.';
    try {
      const details = await (error as any).context?.json?.();
      if (details?.error) message = details.error;
      code = details?.code;
    } catch {}
    throw Object.assign(new Error(message), {code});
  }
  return result as T;
}

export const checkCouponlyStudentExists = (email: string) =>
  invoke<{ exists: boolean }>('checkStudentExists', { email });
export const checkCouponlyStudentLogin = (email: string) =>
  invoke<{ exists: boolean }>('checkStudentExistsLogin', { email });

export async function sendCouponlyEmailCode(email: string, purpose: 'signup'|'login'|'verification') {
  return invoke<{ success: true; expiresIn: number }>('sendOtp', { email, purpose });
}
export async function verifyCouponlyEmailCode(email: string, purpose: 'signup'|'login'|'verification', code: string) {
  const result=await invoke<{ success: true; verified: true; accessToken?: string; refreshToken?: string }>('verifyOtp', { email, purpose, code });
  if(result.accessToken&&result.refreshToken){
    const {error}=await getSupabase().auth.setSession({access_token:result.accessToken,refresh_token:result.refreshToken});
    if(error)throw error;
  }
  return result;
}
export async function completeCouponlySignup(profile: {
  email: string; firstName: string; lastName: string; accountRole?: VerificationRole;
  dob?: string; phone?: string; gender?: string;
}) {
  return invoke<{ success: true; alreadyExists?: boolean; creatorCode?: string|null }>('completeSignup', profile);
}
export async function assignCouponlyCreatorCode() {
  return invoke<{ creatorCode: string }>('assignCreatorCode');
}

export async function submitCouponlyVerificationRequest(input: {
  email: string; role: VerificationRole; idImageBase64?: string;
  imageExtension?: string; contentType?: string; details?: Record<string, unknown>;
}) {
  return invoke<{ success: true; requestId: string; statusToken: string | null }>('submitVerificationRequest', input);
}
type VerificationRequest = {
  status: CouponlyVerificationStatus; requestId: string; rejectionReason: string | null;
  role: VerificationRole; inviteCode?: string | null;
};
export const getMyCouponlyVerification = () => invoke<VerificationRequest | null>('getMyVerification');
export async function getCouponlyVerificationStatus(requestId: string, statusToken: string | null) {
  const result = await invoke<VerificationRequest | null>('checkVerificationStatus', { requestId, statusToken });
  if (!result) throw new Error('Verification request unavailable.');
  return result;
}
export const cancelCouponlyVerificationRequest = (requestId: string, statusToken: string | null) =>
  invoke<{ success: true }>('cancelVerificationRequest', { requestId, statusToken });
export type RegistrationDraft = { draftId: string; secret: string };
export type Institution = { id: string; name: string };
export async function registrationInstitutions() {
  const { data, error } = await getSupabase().from('kouponly_universities').select('id,name').eq('active',true).order('name');
  if (error) throw error;
  return data as Institution[];
}
export const beginStudentRegistration = (details: Record<string, string>) =>
  invoke<RegistrationDraft>('beginStudentRegistration', details);
export const uploadRegistrationDocument = (draft: RegistrationDraft, base64: string) =>
  invoke<{id: string}>('uploadStudentRegistrationDocument', {...draft, base64});
export const removeRegistrationDocument = (draft: RegistrationDraft, documentId: string) =>
  invoke('removeStudentRegistrationDocument', {...draft, documentId});
export const sendRegistrationCode = (draft: RegistrationDraft) => invoke('sendStudentRegistrationCode', draft);
export async function finishStudentRegistration(draft: RegistrationDraft, code: string) {
  const result = await invoke<{requestId: string; statusToken: string | null; accessToken: string; refreshToken: string}>(
    'finishStudentRegistration', {...draft, code},
  );
  const {error} = await getSupabase().auth.setSession({access_token: result.accessToken, refresh_token: result.refreshToken});
  if (error) throw error;
  return result;
}
export async function setCouponlyVendorRedemptionPin(vendorId: string, pin: string) {
  return invoke<{ success: true }>('setVendorRedemptionPin', { vendorId, pin });
}
export async function redeemCouponlyOffer(input: {
  vendorId: string; offerId?: string|null; offerIndex?: number|null; totalAmount: number;
  pin: string; creatorCode?: string|null; idempotencyKey?: string;
}) {
  return invoke<Record<string, unknown>>('redeemOffer', input);
}
export async function getCouponlyOnlineVendorOffer(vendorId: string) {
  return invoke<{ vendorId: string; vendorData: Record<string, unknown>; purchaseUrl: string|null; iosUrl: string|null; androidUrl: string|null; fulfillmentMode: 'link'|'coupon'; discountCode: string|null; ctaLabel: string|null; ctaLabelAr: string|null; instructions: string|null; instructionsAr: string|null; remainingToday: number }>(
    'getOnlineVendorOffer', { vendorId },
  );
}
export async function trackCouponlyOutboundClick(input: { vendorId: string; platform: 'ios'|'android'|'web'; requestId: string }) {
  return invoke<{ clickId: string; vendorId: string; clickedAt: string; purchaseUrl?: string }>('recordOnlineVendorOutboundClick', input);
}
export async function registerCouponlyPushToken(token: string, platform: 'ios'|'android'|'web') {
  return invoke<{ success: true }>('registerPushToken', { token, platform });
}
export async function unregisterCouponlyPushToken(token: string) {
  return invoke<{ success: true }>('unregisterPushToken', { token });
}
