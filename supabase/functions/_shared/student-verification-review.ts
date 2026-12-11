import { STUDENT_DOCUMENT_BUCKET } from "./student-registration.ts";

export const REJECTION_REASONS: Record<string, string> = {
  invalid_id: "Invalid student ID card",
  unreadable: "Uploaded image is unclear or unreadable",
  incomplete: "Uploaded document is incomplete",
  unrelated: "Uploaded document is unrelated to student verification",
  expired: "Student ID card has expired",
  wrong_institution: "Selected institution does not match the uploaded document",
  wrong_student: "Student information does not match the uploaded document",
  insufficient: "Insufficient proof of current student enrolment",
  unverifiable: "Unable to verify student status",
  other: "Other",
};

export const VERIFICATION_FIELDS = "id,email,student_id,applicant_id,rejected_account_id,submitted_at,status,documents,id_image_path,details,previous_request_ids,reviewed_at,reviewed_by,rejection_reason,rejection_reasons,reviewer_comments,is_reverification,redacted_proof";

export async function verificationDetail(service: any, row: any) {
  const bucket = service.storage.from(STUDENT_DOCUMENT_BUCKET);
  const documents = row.redacted_proof && row.status !== "pending" ? [] : [...(row.documents || [])];
  if (row.id_image_path) documents.unshift({
    id: "original", name: "Original student ID", type: row.id_image_path.endsWith(".png") ? "image/png" : "image/jpeg",
    path: row.id_image_path.replace(/^(?:couponly|kouponly)-student-documents\//, ""),
  });
  const matchIds = [row.student_id, row.applicant_id, row.rejected_account_id].filter(Boolean);
  const submitted = row.details?.email && row.details?.phone && row.details?.dob && row.details?.fullName
    ? {email:row.details.email,phone:row.details.phone,dob:row.details.dob,fullName:row.details.fullName} : null;
  const [proofs,institution,reviewer,applicant,previous,fresh,alerts,attempts] = await Promise.all([
    Promise.all(documents.map(async ({id,path,name,type}) => {
      const signed = await bucket.createSignedUrl(path, 300);
      return {id, name, type, url: signed.data?.signedUrl || null};
    })),
    row.details?.universityId ? service.from("kouponly_universities").select("name").eq("id",row.details.universityId).maybeSingle() : null,
    row.reviewed_by ? service.auth.admin.getUserById(row.reviewed_by) : null,
    row.applicant_id ? service.auth.admin.getUserById(row.applicant_id) : null,
    row.previous_request_ids?.length ? service.from("couponly_verification_requests")
      .select("id,status,reviewed_at,rejection_reason").in("id",row.previous_request_ids) : null,
    row.status === "rejected" ? service.from("couponly_verification_requests")
      .select("id,status,submitted_at").contains("previous_request_ids",[row.id]) : null,
    matchIds.length ? service.from("kouponly_duplicate_registrations")
      .select("id,created_at,resolution")
      .contains("matches",[{accountId:matchIds[0]}]).order("created_at",{ascending:false}).limit(30) : null,
    submitted ? service.from("kouponly_duplicate_registrations").select("id,created_at,resolution")
      .contains("details",submitted).order("created_at",{ascending:false}).limit(30) : null,
  ]);
  const relatedAlerts = new Map([...(alerts?.data || []), ...(attempts?.data || [])].map(alert => [alert.id, alert]));
  const {documents:_docs,id_image_path:_legacy,applicant_id:_applicant,rejected_account_id:_rejected,...detail} = row;
  return {
    ...detail, documents:proofs, institution:institution?.data?.name || null,
    reviewer: reviewer?.data?.user?.user_metadata?.full_name || reviewer?.data?.user?.email || row.reviewed_by,
    emailVerified: Boolean(applicant?.data?.user?.email_confirmed_at) || Boolean(row.rejected_account_id) ||
      ["approved","profile_completed"].includes(row.status),
    previous: previous?.data || [], fresh: fresh?.data || [], alerts:[...relatedAlerts.values()],
  };
}


export async function purgeReviewedEnrollmentProof(service: any, id: string): Promise<boolean> {
  const {data:row,error} = await service.from("couponly_verification_requests")
    .select("documents").eq("id",id).eq("redacted_proof",true)
    .in("status",["approved","rejected","profile_completed"]).maybeSingle();
  if (error) throw error;
  const paths = (row?.documents || []).map(({path}: {path:string}) => path);
  if (!paths.length) return true;
  const {error:removeError} = await service.storage.from(STUDENT_DOCUMENT_BUCKET).remove(paths);
  if (removeError) {
    console.warn("Enrollment proof deletion failed", id);
    return false;
  }
  const {error:clearError} = await service.from("couponly_verification_requests")
    .update({documents:[]}).eq("id",id);
  if (clearError) throw clearError;
  return true;
}

export async function purgeReviewedEnrollmentProofs(service: any) {
  const {data:rows,error} = await service.from("couponly_verification_requests")
    .select("id").eq("redacted_proof",true).in("status",["approved","rejected","profile_completed"])
    .neq("documents","[]").order("reviewed_at").limit(50);
  if (error) throw error;
  for (const {id} of rows || []) await purgeReviewedEnrollmentProof(service,id);
}
