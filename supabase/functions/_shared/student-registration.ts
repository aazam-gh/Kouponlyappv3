export const STUDENT_DOCUMENT_BUCKET = "kouponly-student-documents";
const MAX_BYTES = 5 * 1024 * 1024;
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function registrationError(message: string, status = 400, code?: string): never {
  throw Object.assign(new Error(message), {status, code});
}

export function studentDetails(value: Record<string, unknown>) {
  const fullName = String(value.fullName || "").normalize("NFKC").trim().replace(/\s+/g, " ");
  const [firstName, ...surname] = fullName.split(" ");
  const dob = String(value.dob || "");
  const date = new Date(dob);
  const rawPhone = String(value.phone || "").trim().replace(/[\s()-]/g, "");
  const phone = rawPhone.startsWith("00") ? "+" + rawPhone.slice(2) : rawPhone;
  const email = String(value.email || "").trim().toLowerCase();
  const universityId = String(value.universityId || "");
  const inviteCode = String(value.inviteCode || "").trim().toUpperCase();
  if (fullName.length < 2 || fullName.length > 160 || !/\p{L}/u.test(fullName) || /\p{C}/u.test(fullName)) {
    registrationError("Enter your full name.");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== dob || date.getTime() > Date.now() || dob < "1900-01-01") {
    registrationError("Enter a valid date of birth.");
  }
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) registrationError("Enter a phone number with its country code, such as +91.");
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    registrationError("Enter a valid personal email address.");
  }
  if (!universityId || universityId.length > 200) registrationError("Select your college or university.");
  return {fullName, firstName, lastName: surname.join(" "), dob, phone, email, universityId,
    ...(/^[A-Z0-9]{5}$/.test(inviteCode) ? {inviteCode} : {})};
}

export function eligibilityDetails(value: Record<string, unknown>) {
  const method = value.method;
  if (method !== "institutional_email" && method !== "document") {
    registrationError("Choose a student verification method.");
  }
  const email = String(value.email || "").trim().toLowerCase();
  if (email.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    registrationError("Enter a valid email address.");
  }
  const fullName = String(value.fullName || "").normalize("NFKC").trim().replace(/\s+/g, " ");
  if ((fullName || method === "document") &&
    (fullName.length < 2 || fullName.length > 160 || !/\p{L}/u.test(fullName) || /\p{C}/u.test(fullName))) {
    registrationError("Enter the name shown on your enrollment proof.");
  }
  const [firstName = "", ...surname] = fullName.split(" ");
  const inviteCode = String(value.inviteCode || "").trim().toUpperCase();
  return { method, email, fullName, firstName, lastName: surname.join(" "),
    ...(/^[A-Z0-9]{5}$/.test(inviteCode) ? {inviteCode} : {}) };
}

export function studentDocument(encoded: unknown) {
  if (typeof encoded !== "string" || !encoded || encoded.length > Math.ceil(MAX_BYTES / 3) * 4) {
    registrationError("Choose a JPG, PNG, HEIC or PDF up to 5 MB.");
  }
  let bytes: Uint8Array<ArrayBuffer>;
  try { bytes = Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)); }
  catch { registrationError("The selected document could not be read."); }
  if (bytes.length > MAX_BYTES) registrationError("Choose a document up to 5 MB.");
  const begins = (signature: number[], offset = 0) => signature.every((byte, index) => bytes[offset + index] === byte);
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  if (begins([255, 216, 255]) && begins([255, 217], bytes.length - 2)) return {bytes, extension: "jpg", type: "image/jpeg"};
  if (begins([137, 80, 78, 71, 13, 10, 26, 10]) && ascii(12, 16) === "IHDR" &&
    ascii(bytes.length - 8, bytes.length - 4) === "IEND") return {bytes, extension: "png", type: "image/png"};
  if (ascii(0, 5) === "%PDF-" && /%%EOF\s*$/.test(ascii(Math.max(0, bytes.length - 1024), bytes.length))) {
    return {bytes, extension: "pdf", type: "application/pdf"};
  }
  if (bytes.length >= 16 && ascii(4, 8) === "ftyp") {
    const brands = ["heic", "heix", "hevc", "hevx"];
    const end = Math.min(bytes.length, new DataView(bytes.buffer).getUint32(0));
    if (brands.includes(ascii(8,12))) return {bytes, extension:"heic", type:"image/heic"};
    for (let offset=16; offset+4<=end; offset+=4) {
      if (brands.includes(ascii(offset,offset+4))) return {bytes, extension:"heic", type:"image/heic"};
    }
  }
  registrationError("Choose a readable JPG, PNG, HEIC or PDF.");
}

type RegistrationContext = {
  action: string; data: Record<string, unknown>; service: any; client: any;
  ip: string; sha256: (value: string) => Promise<string>; randomToken: () => string;
  rate: (key: string, limit: number, window: number) => Promise<void>;
  serviceKey: string; user: {id:string;email?:string} | null;
};

export async function studentRegistration(ctx: RegistrationContext) {
  const {action, data, service, client, sha256, randomToken, rate, serviceKey} = ctx;
  const duplicate = () => registrationError("An account already exists with these details", 409, "DUPLICATE_REGISTRATION");

  if (action === "beginStudentRegistration") {
    const details = data.method === undefined ? studentDetails(data) : eligibilityDetails(data);
    const method = "method" in details ? details.method : null;
    let reverificationId: string | null = null;
    if (data.reverify === "true") {
      if (method && method !== "document") registrationError("Submit redacted enrollment proof to reverify.", 403);
      const user = ctx.user;
      if (!user || user.email?.toLowerCase() !== details.email) registrationError("Sign in with your registered email to reverify.",403);
      const {data:student,error} = await service.from("couponly_students").select("id")
        .eq("id",user.id).eq("verification_status","revoked").not("reverification_requested_at","is",null).maybeSingle();
      if (error) throw error;
      if (!student) registrationError("An administrator must request new documents for this account.",403);
      reverificationId = user.id;
    }
    await rate("registration:start:ip:" + ctx.ip, 25, 3600);
    await rate("registration:start:email:" + details.email, 8, 3600);
    if (method) {
      const {error} = await service.rpc("kouponly_registration_eligibility", {
        p_method: method, p_email: details.email,
      });
      if (error) throw error;
      if (!reverificationId) {
        const {data:student,error:studentError} = await service.from("couponly_students")
          .select("id").eq("email",details.email).limit(1).maybeSingle();
        if (studentError) throw studentError;
        if (student) duplicate();
      }
    } else if ("phone" in details) {
      await rate("registration:start:phone:" + details.phone, 8, 3600);
      const {data:allowed,error} = await service.rpc("kouponly_registration_check", {p_details:details,p_excluded:reverificationId});
      if (error) throw error;
      if (!allowed) duplicate();
    }
    const secret = randomToken();
    const {data:draft, error:insertError} = await service.from("kouponly_registration_drafts")
      .insert({details, secret_hash: await sha256(secret),reverification_student_id:reverificationId}).select("id").single();
    if (insertError) throw insertError;
    return {draftId: draft.id, secret};
  }

  const id = String(data.draftId || "");
  const secret = String(data.secret || "");
  if (!UUID.test(id) || !/^[\da-f]{64}$/.test(secret)) registrationError("Start your registration again.", 404);
  const {data:draft, error} = await service.from("kouponly_registration_drafts").select("*")
    .eq("id", id).eq("secret_hash", await sha256(secret)).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (error) throw error;
  if (!draft) registrationError("This registration expired. Start again.", 404);
  const {email, method} = draft.details;
  const requiresDocument = !method || method === "document";
  if (draft.reverification_student_id && draft.reverification_student_id !== ctx.user?.id) registrationError("Sign in to the same student account.",403);
  const bucket = service.storage.from(STUDENT_DOCUMENT_BUCKET);

  if (action === "uploadStudentRegistrationDocument") {
    if (!requiresDocument) registrationError("This verification method does not accept documents.");
    if (method === "document" && data.redacted !== true) registrationError("Confirm you have covered unrelated personal information.");
    if (draft.otp_hash || draft.documents.length >= 1) registrationError("Only one document can be uploaded before verifying your email.");
    await rate("registration:upload:ip:" + ctx.ip, 70, 3600);
    await rate("registration:upload:draft:" + id, 15, 3600);
    const document = studentDocument(data.base64);
    const documentId = crypto.randomUUID();
    const path = "registration/" + id + "/" + documentId + "." + document.extension;
    const {error:uploadError} = await bucket.upload(path, document.bytes, {contentType: document.type, upsert: false, ...(method === "document" ? {cacheControl:"0"} : {})});
    if (uploadError) throw uploadError;
    const stored = {id: documentId, type: document.type, path, name: "Document." + document.extension};
    const {data:added, error:addError} = await service.rpc("kouponly_add_registration_document", {p_draft:id, p_document:stored});
    if (addError || !added) {
      await bucket.remove([path]);
      if (addError) throw addError;
      registrationError("Only one document can be uploaded before verifying your email.");
    }
    return {id: documentId};
  }

  if (action === "removeStudentRegistrationDocument") {
    const document = draft.documents.find((item: {id: string}) => item.id === data.documentId);
    if (draft.otp_hash) registrationError("Go back to the registration form to change your documents.");
    if (document) {
      const {data:updated, error:updateError} = await service.from("kouponly_registration_drafts")
        .update({documents: draft.documents.filter((item: {id:string}) => item.id !== document.id)})
        .eq("id", id).is("otp_hash", null).eq("documents", JSON.stringify(draft.documents)).select("id").maybeSingle();
      if (updateError) throw updateError;
      if (!updated) registrationError("The document list changed. Try again.", 409);
      await bucket.remove([document.path]);
    }
    return {success:true};
  }

  if (action === "sendStudentRegistrationCode") {
    if (draft.processing_until && Date.parse(draft.processing_until)>Date.now()) registrationError("Your registration is being completed. Try again shortly.",409);
    if (draft.completed_request_id) registrationError("This registration is already complete.");
    if (requiresDocument && !draft.documents.length) registrationError("Upload a document before verifying your email.");
    await rate("registration:send:ip:" + ctx.ip, 30, 900);
    await rate("registration:send:email:" + email, 5, 900);
    const resendKey = Deno.env.get("RESEND_API_KEY");
    if (!resendKey) registrationError("Email verification is temporarily unavailable.", 503);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1_000_000).padStart(6, "0");
    const otpHash = await sha256(serviceKey + ":" + id + ":" + code);
    const {data:updated, error:updateError} = await service.from("kouponly_registration_drafts")
      .update({otp_hash:otpHash, otp_expires_at:new Date(Date.now()+10*60_000).toISOString()})
      .eq("id", id).eq("documents", JSON.stringify(draft.documents)).is("completed_request_id", null)
      .or("processing_until.is.null,processing_until.lte."+new Date().toISOString()).select("id").maybeSingle();
    if (updateError) throw updateError;
    if (!updated) registrationError("The registration changed. Try again.", 409);
    const sent = await fetch("https://api.resend.com/emails", {
      method:"POST", signal:AbortSignal.timeout(10_000),
      headers:{Authorization:"Bearer " + resendKey, "Content-Type":"application/json"},
      body:JSON.stringify({from:Deno.env.get("RESEND_FROM_EMAIL") || "Kouponly <verification@kouponly.com>",to:[email],
        subject:"Your Kouponly email verification code",text:"Your Kouponly email verification code is " + code + ". It expires in 10 minutes."}),
    }).catch(() => null);
    if (!sent?.ok) {
      console.warn("Registration email delivery failed", sent?.status);
      registrationError("Unable to send the email code. Try again.", 502);
    }
    return {success:true};
  }

  if (action === "finishStudentRegistration") {
    await rate("registration:verify:ip:" + ctx.ip, 35, 900);
    await rate("registration:verify:draft:" + id, 8, 900);
    const code = String(data.code || "").trim();
    const hash = await sha256(serviceKey + ":" + id + ":" + code);
    if (!/^\d{6}$/.test(code) || draft.otp_hash !== hash || !draft.otp_expires_at || Date.parse(draft.otp_expires_at) <= Date.now()) {
      registrationError("The verification code has expired or is incorrect.");
    }
    const claim = await service.rpc(method ? "kouponly_claim_eligibility_registration" : "kouponly_claim_registration",
      {p_draft:id,p_otp_hash:hash});
    if (claim.error) throw claim.error;
    if (claim.data === "duplicate") duplicate();
    if (claim.data === "busy") registrationError("A matching registration is being processed. Try your code again shortly.",409);
    const completed = claim.data === "completed";
    let uid: string;
    let requestId: string;
    let status: string;
    const lookup = () => service.rpc("kouponly_registration_auth_user",{p_email:email});
    try {
      const result = await lookup();
      if (result.error) throw result.error;
      uid = result.data;
      if (!uid && !completed) {
        const created = await service.auth.admin.createUser({email,email_confirm:true,app_metadata:{student_registration_draft:id}});
        uid = created.data.user?.id;
        if (!uid) {
          const existing = await lookup();
          if (existing.error || !existing.data) throw created.error || existing.error || new Error("Account provisioning failed.");
          uid = existing.data;
        }
      }
      if (!uid) registrationError("This application is no longer active.",409);
      if (!completed) {
        const account = await service.auth.admin.getUserById(uid);
        if (account.error) throw account.error;
        if (!account.data.user?.email_confirmed_at) {
          const confirmed = await service.auth.admin.updateUserById(uid,{email_confirm:true});
          if (confirmed.error) throw confirmed.error;
        }
      }
      const finished = await service.rpc(method ? "kouponly_finish_eligibility_registration" : "kouponly_finish_registration",
        {p_draft:id,p_user:uid,p_otp_hash:hash});
      if (finished.error) throw finished.error;
      if (finished.data.duplicate) duplicate();
      if (finished.data.studentId !== uid) registrationError("This application is no longer active.",409);
      requestId = finished.data.requestId;
      status = finished.data.status || "pending";
    } catch (error) {
      if (!completed) {
        await service.rpc("kouponly_discard_registration_identity",{p_draft:id});
        await service.from("kouponly_registration_drafts").update({processing_until:null}).eq("id",id).is("completed_request_id",null);
      }
      throw error;
    }
    const link = await service.auth.admin.generateLink({type:"magiclink",email});
    if (link.error || link.data.user?.id !== uid) throw link.error || new Error("Unable to sign in to the registered account.");
    const verified = await client.auth.verifyOtp({type:"magiclink",token_hash:link.data.properties.hashed_token});
    if (verified.error || !verified.data.session) throw verified.error || new Error("Unable to sign in to the registered account.");
    return {requestId,status,statusToken:draft.reverification_student_id ? null : secret,accessToken:verified.data.session.access_token,
      refreshToken:verified.data.session.refresh_token};
  }

  registrationError("Unknown registration action.", 404);
}
