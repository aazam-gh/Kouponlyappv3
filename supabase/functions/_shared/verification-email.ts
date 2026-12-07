export async function sendVerificationDecision(service: any, id: string): Promise<boolean> {
  const {data:request,error} = await service.from("couponly_verification_requests")
    .select("email,status,rejection_reason,decision_email_pending").eq("id",id).maybeSingle();
  if (error) throw error;
  if (!request?.decision_email_pending) return true;

  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return false;
  const approved = request.status === "approved";
  const text = approved
    ? "Your student account is approved. Open Kouponly and sign in with this email address to access your student offers."
    : request.rejection_reason
      ? "We could not verify your student status. " + request.rejection_reason + ". You can submit another document in Kouponly."
      : "We could not verify your student status. Open Kouponly to submit another document.";
  const result = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + apiKey,
      "Content-Type": "application/json",
      "Idempotency-Key": "student-verification/" + id + "/" + request.status,
    },
    body: JSON.stringify({
      from: Deno.env.get("RESEND_FROM_EMAIL") || "Kouponly <verification@kouponly.com>",
      to: [request.email],
      subject: approved ? "Your Kouponly student account is approved" : "Your Kouponly verification needs an update",
      text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!result.ok) {
    console.warn("Verification email provider status",result.status);
    return false;
  }
  const {error:updateError} = await service.from("couponly_verification_requests")
    .update({decision_email_pending:false}).eq("id",id);
  if (updateError) throw updateError;
  return true;
}
