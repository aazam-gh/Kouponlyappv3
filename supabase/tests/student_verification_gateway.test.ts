// Exercise the real gateway handler without sending email or making network requests.
Deno.test('personal emails can receive codes but unconfirmed applicants cannot upload', async () => {
  const originalServe=Deno.serve, originalFetch=globalThis.fetch, originalInterval=globalThis.setInterval;
  const timers:ReturnType<typeof setInterval>[]=[];
  globalThis.setInterval=((...args:Parameters<typeof setInterval>)=>{ const timer=originalInterval(...args);timers.push(timer);return timer; }) as typeof setInterval;
  const keys=['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY'];
  const originalEnv=keys.map(key=>Deno.env.get(key));
  let handler:(request:Request)=>Promise<Response>;
  let confirmed=false;
  let saved: Record<string, unknown> | undefined;
  const calls:string[]=[];
  try {
    Deno.env.set(keys[0],'https://policy-test.invalid');
    Deno.env.set(keys[1],'test-anon-key'); Deno.env.set(keys[2],'test-service-key');
    (Deno as any).serve=(callback:typeof handler)=>{handler=callback;return {};};
    globalThis.fetch=async(input,init)=>{
      const request=new Request(input,init),path=new URL(request.url).pathname;
      calls.push(path);
      if(path==='/auth/v1/user')return Response.json({id:'applicant',email:'student@gmail.com',email_confirmed_at:confirmed?'2026-12-07T01:00:00.000Z':null});
      if(path==='/rest/v1/couponly_verification_requests') {
        if(request.method==='POST') { saved=await request.json(); return Response.json({id:'request-1'}); }
        return Response.json(null);
      }
      if(path.startsWith('/storage/v1/object/kouponly-student-documents/')) {
        if(request.headers.get('content-type')!=='image/png')throw Error('Image type was not derived from the file');
        return Response.json({Key:path});
      }
      if(path==='/rest/v1/rpc/couponly_increment_rate_limit')return Response.json(true);
      if(path==='/rest/v1/couponly_students')return Response.json([]);
      if(path==='/auth/v1/otp')return Response.json({});
      throw Error('Unexpected network request: '+path);
    };
    await import('../functions/kouponly-mobile-action/index.ts');
    const invoke = (action: string, data: Record<string, unknown>, authenticated = false) =>
      handler!(new Request('https://gateway.invalid',{method:'POST',headers:authenticated?{Authorization:'Bearer test-user'}:{},body:JSON.stringify({action,data})}));
    for(const purpose of ['signup','login','verification']) {
      calls.length=0;
      const response=await invoke('sendOtp',{email:'student@gmail.com',purpose});
      if(response.status!==200 || !calls.includes('/auth/v1/otp'))throw Error('Personal email could not receive a code');
    }
    const details={firstName:'Test',lastName:'Student'};
    if((await invoke('submitVerificationRequest',{email:'student@gmail.com',details})).status!==401)throw Error('Anonymous upload was allowed');
    if((await invoke('submitVerificationRequest',{email:'student@gmail.com',details},true)).status!==403)throw Error('Unconfirmed upload was allowed');
    confirmed=true;
    if((await invoke('submitVerificationRequest',{email:'somebody@gmail.com',details},true)).status!==403)throw Error('Upload for another email was allowed');
    if((await invoke('submitVerificationRequest',{email:'student@gmail.com',details,idImageBase64:btoa('no image')},true)).status!==400)throw Error('Non-image evidence was allowed');
    const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/j1sAAAAASUVORK5CYII=";
    const uploaded = await invoke('submitVerificationRequest',{email:'student@gmail.com',details,idImageBase64:png},true);
    const result = await uploaded.json();
    if(uploaded.status!==200 || result.requestId!=='request-1' || !result.statusToken)throw Error('Document was not submitted');
    if(saved?.applicant_id!=='applicant' || saved?.email!=='student@gmail.com' || saved?.status_token_hash===result.statusToken)throw Error('Document was not bound to the authenticated applicant');
    if(!String(saved.id_image_path).endsWith('.png'))throw Error('The stored file did not use the detected image type');
  } finally {
    timers.forEach(timer=>clearInterval(timer));globalThis.setInterval=originalInterval;
    Deno.serve=originalServe;globalThis.fetch=originalFetch;
    keys.forEach((key,i)=>originalEnv[i]===undefined?Deno.env.delete(key):Deno.env.set(key,originalEnv[i]!));
  }
});

Deno.test("a failed decision email stays queued and a successful retry clears it", async () => {
  const { sendVerificationDecision } = await import("../functions/_shared/verification-email.ts");
  const fetchOriginal = globalThis.fetch;
  const keyOriginal = Deno.env.get("RESEND_API_KEY");
  const request = { email: "student@example.com", status: "approved", decision_email_pending: true };
  let responseStatus = 503;
  let attempts = 0;
  const service = {
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({data:request}) }) }),
      update: (delta: Partial<typeof request>) => ({ eq: () => { Object.assign(request,delta); return Promise.resolve({}); } }),
    }),
  };
  try {
    Deno.env.set("RESEND_API_KEY","test-key");
    globalThis.fetch = async (input,init) => {
      const outbound = new Request(input,init);
      const body = await outbound.json();
      if (!outbound.url.startsWith("https://api.resend.com/") || outbound.headers.get("Idempotency-Key") !== "student-verification/request-1/approved" ||
        body.to[0] !== request.email || !body.subject.includes("approved")) throw Error("Wrong decision email");
      attempts++;
      return Response.json({}, { status: responseStatus });
    };
    if (await sendVerificationDecision(service,"request-1") || !request.decision_email_pending) throw Error("Failed email was dequeued");
    responseStatus = 200;
    if (!(await sendVerificationDecision(service,"request-1")) || request.decision_email_pending) throw Error("Sent email is still queued");
    if (!(await sendVerificationDecision(service,"request-1")) || attempts !== 2) throw Error("Successful email was sent again");
  } finally {
    globalThis.fetch = fetchOriginal;
    if (keyOriginal === undefined) Deno.env.delete("RESEND_API_KEY");
    else Deno.env.set("RESEND_API_KEY",keyOriginal);
  }
});
