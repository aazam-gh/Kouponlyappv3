import { studentDetails, studentDocument } from "../functions/_shared/student-registration.ts";

Deno.test("registration validates all five details and normalizes contact information", () => {
  const values = {fullName:"  Jiya   Kumar  ",dob:"1999-02-28",phone:"0091 (91234) 56780",email:" JIYA@EXAMPLE.NET ",universityId:"rajagiri-engineering"};
  const identity = studentDetails(values);
  if (identity.fullName !== "Jiya Kumar" || identity.phone !== "+919123456780" || identity.email !== "jiya@example.net") {
    throw new Error("Registration identity was not normalized");
  }
  for (const key of Object.keys(values)) {
    let failed = false;
    try { studentDetails({...values,[key]:""}); } catch { failed = true; }
    if (!failed) throw new Error("Registration accepted a missing " + key);
  }
  for (const invalid of [{dob:"1999-02-29"}, {dob:"2999-01-01"}, {phone:"9123456780"}]) {
    let failed = false;
    try { studentDetails({...values,...invalid}); } catch { failed = true; }
    if (!failed) throw new Error("Registration accepted an invalid date or phone");
  }
});

Deno.test("student documents are admitted according to actual file bytes and size", () => {
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/j1sAAAAASUVORK5CYII=";
  if (studentDocument(png).type !== "image/png") throw new Error("PNG content classification");
  if (studentDocument(btoa("%PDF-1.6\n%%EOF\n")).type !== "application/pdf") throw new Error("PDF content classification");
  if (studentDocument(btoa("\0\0\0\x14ftypheic\0\0\0\0")).type !== "image/heic") throw new Error("HEIC content classification");
  for (const invalid of ["garbage!", btoa("<html>fake document</html>"), "A".repeat(7_000_000)]) {
    let failed = false;
    try { studentDocument(invalid); } catch { failed = true; }
    if (!failed) throw new Error("Registration accepted an invalid upload");
  }
});

Deno.test("registration stores a valid document without a scanner", async () => {
  const {studentRegistration} = await import("../functions/_shared/student-registration.ts");
  const draftId = "129cb371-f6c2-47c5-972b-bdd666ac4ece";
  const secret = "0".repeat(64);
  const pdf = "%PDF-1.6\n%%EOF\n";
  const table = {
    select: () => table, eq: () => table, gt: () => table,
    maybeSingle: () => Promise.resolve({data:{details:{email:"student@example.com"},documents:[]}}),
  };
  let storedPath = "";
  const service = {
    from: () => table,
    storage: {from: (bucket: string) => ({
      upload: (path: string, bytes: Uint8Array, options: {contentType: string}) => {
        if (bucket !== "kouponly-student-documents" || new TextDecoder().decode(bytes) !== pdf ||
          options.contentType !== "application/pdf") throw Error("Incorrect upload");
        storedPath = path;
        return Promise.resolve({});
      },
    })},
    rpc: (name: string, args: {p_draft: string; p_document: {path: string}}) => {
      if (name !== "kouponly_add_registration_document" || args.p_draft !== draftId ||
        !storedPath || args.p_document.path !== storedPath) throw Error("Document was not linked to the draft");
      return Promise.resolve({data:true});
    },
  };
  const result = await studentRegistration({
    service,client:{},serviceKey:"test",randomToken:() => secret,sha256:(value) => Promise.resolve(value),
    rate:() => Promise.resolve(),ip:"127.0.0.1",user:null,action:"uploadStudentRegistrationDocument",
    data:{draftId,secret,base64:btoa(pdf)},
  });
  if (!("id" in result) || storedPath !== `registration/${draftId}/${result.id}.pdf`) throw Error("Incorrect upload result");
});

Deno.test("registration gateway blocks duplicates before uploads and never creates users before email OTP", async () => {
  const {studentRegistration} = await import("../functions/_shared/student-registration.ts");
  const calls: string[] = [];
  const id = "129cb371-f6c2-47c5-972b-bdd666ac4ece";
  const secret = "0".repeat(64);
  const details = studentDetails({fullName:"Jiya Kumar",dob:"1999-02-28",phone:"+919123456780",email:"jiya@example.net",universityId:"rajagiri-engineering"});
  let allowed = true;
  const row = {id, details, documents:[], otp_hash:null, otp_expires_at:null, expires_at:new Date(Date.now()+60000).toISOString()};
  const table = {
    select: () => table, eq: () => table, gt: () => table, insert: () => table,
    single: () => Promise.resolve({data:{id}}), maybeSingle: () => Promise.resolve({data:row}),
  };
  const service = {
    rpc: (name:string) => { calls.push(name); return Promise.resolve({data:allowed}); },
    from: (name:string) => { calls.push(name); return table; },
    storage:{from:() => ({})},
    auth:{admin:{createUser:() => { calls.push("create-auth-user"); }}},
  };
  const context = {service,client:{},serviceKey:"test",randomToken:() => secret,sha256:(value:string) => Promise.resolve(value),
    rate:() => Promise.resolve(), ip:"127.0.0.1", user:null};
  const initial = await studentRegistration({...context,action:"beginStudentRegistration",data:details});
  if (!("draftId" in initial) || initial.draftId !== id || initial.secret !== secret) throw new Error("No authenticated draft token");
  allowed = false;
  try {
    await studentRegistration({...context,action:"beginStudentRegistration",data:details});
    throw new Error("Duplicate accepted");
  } catch (error) { if ((error as {code?:string}).code !== "DUPLICATE_REGISTRATION") throw error; }
  for (const action of ["sendStudentRegistrationCode","finishStudentRegistration"]) {
    let failed = false;
    try { await studentRegistration({...context,action,data:{draftId:id,secret,code:"123456"}}); }
    catch (error) { failed = (error as {status?:number}).status === 400; }
    if (!failed) throw new Error("Gateway allowed invalid transition " + action);
  }
  if (calls.includes("create-auth-user")) throw new Error("Auth account was provisioned too early");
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
        body.to[0] !== request.email || !body.subject.includes("verified")) throw Error("Wrong decision email");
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

Deno.test("standard verification keeps only eligibility and account metadata", async () => {
  const {eligibilityDetails} = await import("../functions/_shared/student-registration.ts");
  const details = eligibilityDetails({method:"institutional_email",email:" TEST@CAMPUS.EXAMPLE ",
    dob:"2001-01-01",phone:"+919876543210",universityId:"123",studentId:"123"});
  if (details.email !== "test@campus.example" || ["dob","phone","universityId","studentId"].some(key => key in details)) {
    throw new Error("Unexpected data was retained for institutional email verification");
  }
});

Deno.test("reviewed proof deletion keeps paths for retry until storage confirms removal", async () => {
  const {purgeReviewedEnrollmentProof} = await import("../functions/_shared/student-verification-review.ts");
  const row = {documents: [{path:"registration/test/proof.pdf"}]};
  let storageFailed = true;
  const query = {
    select: () => query, eq: () => query, in: () => query,
    maybeSingle: () => Promise.resolve({data:row}),
    update: (fields: typeof row) => ({eq: () => Promise.resolve(Object.assign(row,fields))}),
  };
  const service = {
    from: () => query,
    storage: {from: () => ({remove: (paths: string[]) => {
      if (paths.join() !== "registration/test/proof.pdf") throw new Error("Wrong proof path");
      return Promise.resolve({error: storageFailed ? new Error("Storage is unavailable") : null});
    }})},
  };
  if (await purgeReviewedEnrollmentProof(service,"request-1") || row.documents.length !== 1) {
    throw new Error("Proof was dequeued before storage removal");
  }
  storageFailed = false;
  if (!(await purgeReviewedEnrollmentProof(service,"request-1")) || row.documents.length) {
    throw new Error("Proof was not dequeued after storage removal");
  }
});
