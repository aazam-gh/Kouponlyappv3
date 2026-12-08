export async function sendVerificationDecision(service: any, id: string): Promise<boolean> {
  const {data:request,error} = await service.from("couponly_verification_requests")
    .select("email,status,rejection_reason,decision_email_pending,details,reviewer_comments,decision_push_tokens,is_reverification")
    .eq("id",id).maybeSingle();
  if (error) throw error;
  if (!request) return true;
  const approved = request.status === "approved";
  const push = sendDecisionPush(service, id, approved, Boolean(request.is_reverification), request.decision_push_tokens || []).catch(error => {
    console.warn("Verification push delivery failed", error?.name);
  });
  try {
    if (!request.decision_email_pending) return true;
    const apiKey = Deno.env.get("RESEND_API_KEY");
    if (!apiKey) {
      console.warn("Verification email provider is not configured");
      return false;
    }
    const heading = "Hey " + (request.details?.firstName || "there") + ",";
    const text = approved
      ? heading + "\n\nYour student verification is complete. You can now redeem student discounts and claim eligible giveaways. Welcome to Kouponly!"
      : [
        heading,
        request.is_reverification ? "We were unable to verify the new documents. Your redemption access remains restricted."
          : "We were unable to verify your student status. Your registration has been cancelled.",
        request.rejection_reason && "Rejection reasons\n" + String(request.rejection_reason).split("; ").map(reason => "• " + reason).join("\n"),
        request.reviewer_comments && "Reviewer comments\n" + request.reviewer_comments,
        request.is_reverification ? "Open your Kouponly profile to submit current enrolment documents again."
          : "You can continue browsing as a guest. When you next redeem a discount, register again with a clear student ID or another official document showing current enrolment. You can reuse your email and phone number if they are available.",
        "For help, email couponly.info@coupon.in.\n\nTeam Kouponly",
      ].filter(Boolean).join("\n\n");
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
        subject: approved ? "Your Kouponly account is verified!" : "Update on your Kouponly registration",
        text,
      }),
      signal: AbortSignal.timeout(10_000),
    }).catch(() => null);
    if (!result?.ok) {
      console.warn("Verification email delivery failed", result?.status);
      return false;
    }
    const {error:updateError} = await service.from("couponly_verification_requests")
      .update({decision_email_pending:false}).eq("id",id);
    if (updateError) throw updateError;
    return true;
  } finally {
    await push;
  }
}

async function sendDecisionPush(service: any, id: string, approved: boolean, reverifying: boolean, pending: string[]) {
  if (!pending.length) return;
  const tokens = pending.filter(token => /^(ExpoPushToken|ExponentPushToken)\[[^\]]+\]$/.test(token));
  const skipped: string[] = [];
  for (let i = 0; i < tokens.length; i += 100) {
    const batch = tokens.slice(i,i+100);
    const result = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST", headers: {"Content-Type": "application/json"}, signal: AbortSignal.timeout(10_000),
      body: JSON.stringify(batch.map(to => ({
        to, channelId: "kouponly_general_v2", sound: "default", data: {path:"/kouponly"},
        title: approved ? "You're officially verified! 🎉" : "Student verification unsuccessful",
        body: approved ? "You can now redeem student discounts and claim eligible giveaways."
          : reverifying ? "Check your email for details or submit updated documents from your Kouponly profile."
            : "Check your email for details. You can continue browsing and register again when you next try to redeem.",
      }))),
    }).catch(() => null);
    if (!result?.ok) { skipped.push(...batch); continue; }
    const sent = await result.json();
    skipped.push(...batch.filter((_,index) => {
      const ticket = sent.data?.[index];
      return ticket?.status !== "ok" && ticket?.details?.error !== "DeviceNotRegistered";
    }));
  }
  const {error} = await service.from("couponly_verification_requests")
    .update({decision_push_tokens:skipped}).eq("id",id);
  if (error) throw error;
}
