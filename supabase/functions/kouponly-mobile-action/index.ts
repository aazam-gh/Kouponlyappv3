import { createClient, type User } from "npm:@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json"}});
const errorReply=(error:any)=>reply({error:error?.message||"Request failed",code:error?.code},Number(error?.status||400));
const sha256=async(value:string)=>{const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,"0")).join("");};
const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,"0")).join("");
const base64ToBytes=(value:string)=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
const normalizeEmail=(value:unknown)=>String(value||"").trim().toLowerCase();
const isEmail=(value:string)=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
const normalizeDigits=(value:any)=>String(value??"").replace(/[٠-٩۰-۹]/g,(digit)=>{const arabic="٠١٢٣٤٥٦٧٨٩",persian="۰۱۲۳۴۵۶۷۸۹";const i=arabic.indexOf(digit);return String(i>-1?i:persian.indexOf(digit));});
async function existsStudent(service:any,email:string){const {data,error}=await service.from("couponly_students").select("id").eq("email",email).limit(1);if(error)throw error;return Boolean(data?.length);}
async function incrementRateLimit(service:any,key:string,limit:number,windowSeconds:number){
  const {data,error}=await service.rpc("couponly_increment_rate_limit",{p_key:key,p_limit:limit,p_window_seconds:windowSeconds});
  if(error)throw error;if(!data)throw Object.assign(new Error("Too many requests. Please try again later."),{status:429});
}
async function sendExpoPushToUser(service:any,uid:string,message:Record<string,unknown>){
  const {data:rows,error}=await service.from("couponly_push_tokens").select("token").eq("user_id",uid);
  if(error)throw error;
  const tokens=(rows||[]).map((row:any)=>String(row.token||"")).filter((token:string)=>/^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/.test(token));
  const invalid:string[]=[];
  for(let offset=0;offset<tokens.length;offset+=100){
    const chunk=tokens.slice(offset,offset+100);
    const result=await fetch("https://exp.host/--/api/v2/push/send",{method:"POST",headers:{Accept:"application/json","Accept-Encoding":"gzip, deflate","Content-Type":"application/json"},body:JSON.stringify(chunk.map((to:string)=>({to,...message})))});
    if(!result.ok)throw new Error("Push notification delivery failed");
    const payload=await result.json();
    (payload.data||[]).forEach((ticket:any,index:number)=>{if(ticket.status==="error"&&ticket.details?.error==="DeviceNotRegistered")invalid.push(chunk[index]);});
  }
  if(invalid.length)await service.from("couponly_push_tokens").delete().in("token",invalid);
}
async function sendContactMessage(name:string,email:string,message:string){
  const apiKey=Deno.env.get("RESEND_API_KEY");if(!apiKey)throw Object.assign(new Error("Contact email is not configured."),{status:503});
  const from=Deno.env.get("RESEND_FROM_EMAIL")||"Kouponly <verification@kouponly.com>";
  const result=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":"Bearer "+apiKey,"Content-Type":"application/json"},body:JSON.stringify({from,to:["info@kouponly.in"],reply_to:email,subject:"Kouponly contact form",text:`From: ${name}\nEmail: ${email}\n\n${message}`})});
  if(!result.ok){console.error("Resend contact message failed with status",result.status);throw Object.assign(new Error("Unable to send your message right now. Please try again later."),{status:502});}
}
Deno.serve(async(request)=>{
  if(request.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(request.method!=="POST")return reply({error:"Method not allowed"},405);
  const url=Deno.env.get("SUPABASE_URL");const anon=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY");const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!serviceKey)return reply({error:"Supabase server configuration is incomplete"},500);
  const service=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  try{
    const input=await request.json();const action=String(input.action||"");const data=input.data||{};
    const bearer=(request.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
    const client=createClient(url,anon,{global:{headers:bearer?{Authorization:"Bearer "+bearer}:{}} ,auth:{persistSession:false}});
    let user:User|null=null;
    if(bearer){const result=await client.auth.getUser(bearer);if(!result.error)user=result.data.user;}
    const requireUser=()=>{if(!user)throw Object.assign(new Error("Login required"),{status:401});return user;};
    switch(action){
      case "sendContactMessage": {
        const name=String(data.name||"").trim(),email=normalizeEmail(data.email),message=String(data.message||"").trim();
        if(name.length<2||name.length>100||!isEmail(email)||email.length>254||message.length<10||message.length>4000)throw Object.assign(new Error("Check your name, email address, and message."),{status:400});
        const ip=request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
        await incrementRateLimit(service,await sha256("contact:"+email+":"+ip),5,900);
        await sendContactMessage(name,email,message);
        return reply({success:true});
      }
      case "submitStudentRequest": {
        // Only this service-role endpoint supplies the verified owner and gateway origin.
        const ip=request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()||"unknown";
        const {data:requestId,error}=await service.rpc("kouponly_submit_student_request",{
          p_id:data.id||null,p_kind:data.kind||null,p_name:data.name||"",p_domain:data.domain||"",p_email:data.email||"",
          p_location:data.location||"",p_contact:data.contact||"",p_phone:data.phone||"",p_user_id:user?.id||null,
          p_origin_hash:await sha256("community:"+ip),
        });
        if(error)throw Object.assign(new Error(error.message),{status:400});
        return reply({requestId});
      }
      case "checkStudentExists":
      case "checkStudentExistsLogin": {
        const email=normalizeEmail(data.email);if(!isEmail(email))throw Object.assign(new Error("Valid email required"),{status:400});
        const ip=request.headers.get("x-forwarded-for")?.split(",")[0]||"unknown";
        await incrementRateLimit(service,await sha256(action+":"+email+":"+ip),20,900);
        return reply({exists:await existsStudent(service,email)});
      }
      case "sendOtp": {
        const email=normalizeEmail(data.email),purpose=String(data.purpose||"");
        if(!isEmail(email)||!["signup","login","verification"].includes(purpose))throw Object.assign(new Error("A valid email and OTP purpose are required"),{status:400});
        const ip=request.headers.get("x-forwarded-for")?.split(",")[0]||"unknown";
        await incrementRateLimit(service,await sha256("send:"+email+":"+purpose+":"+ip),5,900);
        if(purpose!=="login"&&await existsStudent(service,email))throw Object.assign(new Error("An account with this email already exists"),{status:409});
        const {error}=await client.auth.signInWithOtp({email,options:{shouldCreateUser:purpose!=="login"}});
        if(error)throw error;
        return reply({success:true,expiresIn:300});
      }
      case "verifyOtp": {
        const email=normalizeEmail(data.email),purpose=String(data.purpose||""),code=normalizeDigits(data.code);
        if(!isEmail(email)||!["signup","login","verification"].includes(purpose)||!/^\d{6}$/.test(code))throw Object.assign(new Error("Invalid verification code"),{status:400});
        const {data:verified,error}=await client.auth.verifyOtp({email,token:code,type:"email"});
        if(error)throw error;
        if(!verified.session)throw Object.assign(new Error("The sign-in session was not created"),{status:401});
        return reply({success:true,verified:true,accessToken:verified.session.access_token,refreshToken:verified.session.refresh_token,userId:verified.user?.id});
      }
      case "completeSignup": {
        requireUser();const {data:result,error}=await client.rpc("couponly_complete_signup",{p_profile:{...data,accountRole:"student"}});
        if(error)throw error;return reply(result);
      }
      case "assignCreatorCode": {
        requireUser();const {data:code,error}=await client.rpc("couponly_assign_creator_code");
        if(error)throw error;return reply({creatorCode:code});
      }
      case "submitVerificationRequest": {
        const applicant = requireUser();
        const email = normalizeEmail(data.email);
        if (!applicant.email_confirmed_at || applicant.is_anonymous || !isEmail(email) || email !== normalizeEmail(applicant.email)) {
          throw Object.assign(new Error("Confirm the email address before submitting a document."), {status:403});
        }
        const firstName = String(data.details?.firstName || "").trim();
        const lastName = String(data.details?.lastName || "").trim();
        if (!firstName || !lastName || firstName.length > 80 || lastName.length > 80) {
          throw Object.assign(new Error("Enter your first and last name, up to 80 characters each."), {status:400});
        }
        const dob = String(data.details?.dob || "");
        const birth = new Date(dob);
        if (dob && (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || !Number.isFinite(birth.getTime()) ||
          birth.toISOString().slice(0,10)!==dob || birth.getTime()>Date.now())) {
          throw Object.assign(new Error("Enter a valid date of birth."), {status:400});
        }
        const details = {
          firstName, lastName,
          dob: dob || null,
          phone: /^\d{1,15}$/.test(data.details?.phone || "") ? data.details.phone : null,
          inviteCode: /^[A-Z0-9]{5}$/.test(data.details?.inviteCode || "") ? data.details.inviteCode : null,
        };
        if (await existsStudent(service,email)) throw Object.assign(new Error("An account with this email already exists"), {status:409});
        const {data:pending,error:pendingError} = await service.from("couponly_verification_requests").select("id,applicant_id")
          .eq("email",email).eq("status","pending").maybeSingle();
        if (pendingError) throw pendingError;
        if (pending && pending.applicant_id === applicant.id) return reply({success:true,requestId:pending.id,statusToken:null});
        if (pending) throw Object.assign(new Error("You already have a pending verification request"), {status:409});
        await incrementRateLimit(service,await sha256("verification-submit:"+applicant.id),3,3600);

        const maxBytes = 3 * 1024 * 1024;
        const encoded = data.idImageBase64;
        if (typeof encoded !== "string" || !encoded || encoded.length > maxBytes * 4 / 3) {
          throw Object.assign(new Error("Choose a JPG or PNG image up to 3 MB."), {status:400});
        }
        let bytes: Uint8Array;
        try { bytes = base64ToBytes(encoded); } catch {
          throw Object.assign(new Error("The image could not be read."), {status:400});
        }
        const png = [137,80,78,71,13,10,26,10].every((byte,index)=>bytes[index]===byte);
        const jpg = bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
        if ((!jpg && !png) || bytes.length > maxBytes) {
          throw Object.assign(new Error("Choose a JPG or PNG image up to 3 MB."), {status:400});
        }
        const objectPath = await sha256(email)+"/"+crypto.randomUUID()+(png?".png":".jpg");
        const bucket = service.storage.from("kouponly-student-documents");
        const {error:uploadError} = await bucket.upload(objectPath,bytes,{contentType:png?"image/png":"image/jpeg",upsert:false});
        if (uploadError) throw uploadError;

        const statusToken = randomToken();
        const {data:row,error} = await service.from("couponly_verification_requests").insert({
          email, applicant_id:applicant.id, requested_role:"student", status_token_hash:await sha256(statusToken),
          id_image_path:"kouponly-student-documents/"+objectPath, details,
        }).select("id").single();
        if (error) {
          await bucket.remove([objectPath]);
          if (error.code==="23505") {
            const {data:existing} = await service.from("couponly_verification_requests").select("id")
              .eq("applicant_id",applicant.id).eq("email",email).eq("status","pending").maybeSingle();
            if (existing) return reply({success:true,requestId:existing.id,statusToken:null});
          }
          throw error;
        }
        return reply({success:true,requestId:row.id,statusToken});
      }
      case "getMyVerification":
      case "checkVerificationStatus": {
        if (action==="checkVerificationStatus" && data.statusToken) {
          const {data:status,error}=await client.rpc("couponly_get_verification_status",{p_request_id:data.requestId,p_status_token:data.statusToken});
          if(error)throw error;
          return reply(status);
        }
        const applicant = requireUser();
        let query = service.from("couponly_verification_requests").select("id,status,rejection_reason,requested_role,details")
          .eq("applicant_id",applicant.id).eq("email",normalizeEmail(applicant.email));
        if (action==="checkVerificationStatus") query = query.eq("id",data.requestId);
        const {data:row,error} = await query.order("submitted_at",{ascending:false}).limit(1).maybeSingle();
        if (error) throw error;
        return reply(row ? {requestId:row.id,status:row.status,rejectionReason:row.rejection_reason,role:row.requested_role,inviteCode:row.details?.inviteCode || null} : null);
      }
      case "cancelVerificationRequest": {
        if (data.statusToken) {
          const {error}=await client.rpc("couponly_cancel_verification_request",{p_request_id:data.requestId,p_status_token:data.statusToken});
          if(error)throw error;
        } else {
          const applicant = requireUser();
          const {data:row,error} = await service.from("couponly_verification_requests").update({status:"cancelled",updated_at:new Date().toISOString()})
            .eq("id",data.requestId).eq("applicant_id",applicant.id).eq("status","pending").select("id").maybeSingle();
          if (error) throw error;
          if (!row) throw Object.assign(new Error("Only pending requests can be cancelled."), {status:409});
        }
        return reply({success:true});
      }
      case "getOpportunityAction": {
        requireUser();
        const {data:result,error}=await client.rpc("couponly_get_opportunity_action",{p_opportunity_id:data.opportunityId,p_request_id:data.requestId});
        if(error)throw error;return reply(result);
      }
      case "trackOpportunityEvent": {
        requireUser();
        const {error}=await client.rpc("couponly_track_opportunity_event",{p_opportunity_id:data.opportunityId,p_event:data.event,p_payload:data.payload||{}});
        if(error)throw error;return reply({success:true});
      }
      case "redeemOffer": {
        const current=requireUser();
        const vendorId=String(data.vendorId||"");const total=Number(data.totalAmount||0);
        if(!vendorId||!Number.isFinite(total)||total<=0||total>1_000_000)throw Object.assign(new Error("Redemption details are invalid"),{status:400});
        const {data:result,error}=await client.rpc("couponly_redeem_offer",{
          p_vendor_id:vendorId,p_offer_id:data.offerId||null,p_total_amount:total,
          p_type:"offer",p_giftcard_amount:0,
          p_offer_index:data.offerIndex??null,p_creator_code:data.creatorCode||null,p_idempotency_key:data.idempotencyKey||crypto.randomUUID(),
        });
        if(error)throw error;
        if(result?.creatorUid&&Number(result.creatorCashback)>0){
          try{await sendExpoPushToUser(service,String(result.creatorUid),{title:"Your code was used!",body:`Someone used your code at ${result.vendorName||"a vendor"}. You earned ${Number(result.creatorCashback).toFixed(2)} XPoints.`,data:{type:"creator_code_used",transactionId:result.transactionId,vendorName:result.vendorName,cashbackAmount:result.creatorCashback},channelId:"kouponly_general_v2"});}catch(pushError){console.warn("creator reward push failed",String((pushError as any)?.message||pushError));}
        }
        return reply(result);
      }
      case "registerPushToken": {
        const current=requireUser();const token=String(data.token||"");if(!/^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/.test(token))throw Object.assign(new Error("A valid Expo push token is required"),{status:400});
        if(!["ios","android","web"].includes(data.platform))throw Object.assign(new Error("A valid device platform is required"),{status:400});
        const {error}=await client.from("couponly_push_tokens").upsert({user_id:current.id,token,platform:data.platform,updated_at:new Date().toISOString()},{onConflict:"token"});
        if(error)throw error;return reply({success:true});
      }
      case "unregisterPushToken": {
        const current=requireUser();const token=String(data.token||"");if(!/^(ExponentPushToken|ExpoPushToken)\[[^\]]+\]$/.test(token))throw Object.assign(new Error("A valid Expo push token is required"),{status:400});
        const {error}=await client.from("couponly_push_tokens").delete().eq("user_id",current.id).eq("token",token);
        if(error)throw error;return reply({success:true});
      }
      default:
        throw Object.assign(new Error("Unknown mobile action: "+action),{status:404});
    }
  }catch(error){console.error("coop-mobile-action",String((error as any)?.message||error));return errorReply(error);}
});
