import { purgeReviewedEnrollmentProofs } from "../_shared/student-verification-review.ts";
import { sendVerificationDecision } from "../_shared/verification-email.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { processNotificationReceipts } from "../_shared/push.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...cors, "Content-Type": "application/json" },
});
const errorText = (error: any) => String(error?.message || error || "Maintenance failed");

async function removeDocuments(service: any, paths: string[]) {
  const objects = paths.map((path) => path.replace(/^(?:couponly|kouponly)-student-documents\//, "")).filter(Boolean);
  if (!objects.length) return true;
  const { error } = await service.storage.from("kouponly-student-documents").remove(objects);
  if (error) console.warn("Could not remove one or more student ID files", errorText(error));
  return !error;
}

async function cleanExpiredVerificationRequests(service: any) {
  await purgeReviewedEnrollmentProofs(service);
  const now = new Date().toISOString();
  const { count: expiredCount, error } = await service.from("couponly_verification_requests")
    .update({ status: "expired", expired_at: now, updated_at: now }, {count:"exact"})
    .eq("status", "pending").lte("expires_at", now);
  if (error) throw error;

  const daysAgo = (days: number) => new Date(Date.now()-days*86_400_000).toISOString();
  const {data:reviewed,error:reviewedError} = await service.from("couponly_verification_requests")
    .select("id,id_image_path,documents")
    .or("status.in.(expired,cancelled),and(status.eq.rejected,reviewed_at.lte."+daysAgo(30)+
      "),and(status.in.(approved,profile_completed),reviewed_at.lte."+daysAgo(365)+")")
    .or("id_image_path.not.is.null,documents.neq.[]").limit(200);
  if (reviewedError) throw reviewedError;
  let removedReviewed = 0;
  for (const row of reviewed || []) {
    const paths = [row.id_image_path, ...row.documents.map(({path}: {path:string}) => path)].filter(Boolean);
    if (!await removeDocuments(service, paths)) continue;
    const {error:clearError} = await service.from("couponly_verification_requests")
      .update({id_image_path:null,documents:[]}).eq("id",row.id);
    if (clearError) throw clearError;
    removedReviewed++;
  }
  const {data:drafts,error:draftError} = await service.from("kouponly_registration_drafts")
    .select("id,documents,completed_request_id").lt("expires_at",now).limit(200);
  if (draftError) throw draftError;
  for (const draft of drafts || []) {
    const prefix = "registration/"+draft.id;
    const {data:objects,error:listError} = await service.storage.from("kouponly-student-documents").list(prefix,{limit:100});
    if (listError) throw listError;
    const retained = new Set(draft.completed_request_id ? draft.documents.map(({path}: {path:string}) => path) : []);
    const paths = (objects || []).map(({name}: {name:string}) => prefix+"/"+name).filter((path: string) => !retained.has(path));
    if (!await removeDocuments(service,paths)) continue;
    if (!draft.completed_request_id) {
      const {error:discardError} = await service.rpc("kouponly_discard_registration_identity",{p_draft:draft.id});
      if (discardError) throw discardError;
    }
    const {error:deleteError} = await service.from("kouponly_registration_drafts").delete().eq("id",draft.id);
    if (deleteError) throw deleteError;
  }
  const {error:alertError} = await service.from("kouponly_duplicate_registrations").delete().lt("created_at",daysAgo(180));
  if (alertError) throw alertError;
  const {error:pruneError} = await service.from("couponly_verification_requests").delete()
    .eq("status","rejected").lt("reviewed_at",daysAgo(180)).eq("decision_email_pending",false)
    .is("id_image_path",null).eq("documents","[]");
  if (pruneError) throw pruneError;
  return {expiredPending:expiredCount || 0,removedReviewed};
}

async function cleanTransientRows(service: any) {
  const now = new Date().toISOString();
  const old = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const results = await Promise.all([
    service.from("couponly_otp_challenges").delete().lte("expires_at", now),
    service.from("couponly_rate_limits").delete().lt("window_started_at", old),
    service.from("couponly_opportunity_action_requests").delete().not("expires_at", "is", null).lte("expires_at", now),
  ]);
  for (const result of results) if (result.error) throw result.error;
  return { otpChallenges: results[0].count || 0, rateLimits: results[1].count || 0, opportunityActions: results[2].count || 0 };
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const bearer = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!url || !serviceKey) return json({ error: "Supabase server configuration is incomplete" }, 500);
  if (!bearer || (bearer !== serviceKey && bearer !== Deno.env.get("KOUPONLY_RECEIPT_WORKER_KEY"))) return json({ error: "Service access required" }, 401);
  const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { action } = await request.json();
    if (action === "processNotificationReceipts") {
      const {data:queued,error} = await service.from("couponly_verification_requests")
        .select("id").or("decision_email_pending.eq.true,decision_push_tokens.neq.{}").order("reviewed_at").limit(25);
      if (error) throw error;
      const results = await Promise.all((queued || []).map(({id}) => sendVerificationDecision(service,id).catch(() => false)));
      const [receipts] = await Promise.all([
        processNotificationReceipts(service),
        purgeReviewedEnrollmentProofs(service).catch(error => console.warn("Enrollment proof cleanup will retry", errorText(error))),
      ]);
      return json({...receipts,verificationEmailsSent:results.filter(Boolean).length});
    }
    if (action !== "dailyMaintenance") return json({ error: "Unknown maintenance action" }, 400);
    const [verification, transient, receipts] = await Promise.all([
      cleanExpiredVerificationRequests(service), cleanTransientRows(service), processNotificationReceipts(service),
    ]);
    return json({ success: true, verification, transient, receipts });
  } catch (error) {
    console.error("kouponly-maintenance", errorText(error));
    return json({ error: errorText(error) }, 500);
  }
});
