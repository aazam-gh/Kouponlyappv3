# Student registration rollout

The eligibility migration, mobile action, admin action, maintenance function, admin web app, and updated mobile app form a coordinated release. The new mobile app offers university email and optional manual review. The gateway still understands requests from older mobile builds during rollout. Keep Supabase public Auth signup disabled before exposing the registration gateway so unconfirmed Auth identities can only be provisioned by administrators or by the gateway after email verification. Existing Supabase password and login OTP flows remain available.

## Document uploads

The manual-review gateway checks the redaction confirmation, file format, and 5 MiB size limit, then stores one document in the private Supabase bucket for admin review.

## Email, push, and cleanup

Keep the existing verified Resend sender and `RESEND_API_KEY` configured for registration codes and decision emails. Keep the Expo push credentials and the existing Supabase maintenance schedules enabled. The receipt job also retries verification notifications. Check error logs for failed decision email deliveries.

New redacted proof is deleted after approval or rejection. The existing maintenance jobs retry storage deletion if needed. Abandoned drafts expire after two hours and scheduled cleanup removes their uploads. The old document retention schedule still applies to older verification records.

Before production rollout, verify a real university inbox and redacted manual proof through approval and rejection. Check that guests and pending applicants can browse, and that only verified students can redeem. See [App Review notes](app-review-student-verification.md) for the submission text.
