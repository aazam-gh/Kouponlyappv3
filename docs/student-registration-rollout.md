# Student registration rollout

The database migration, the three updated Supabase functions, the admin web app, and new iOS and Android binaries are a coordinated release. Older mobile builds can keep browsing and signing in to existing accounts. Creating a new account requires the new mobile flow. Keep Supabase public Auth signup disabled before exposing the registration gateway so unconfirmed Auth identities can only be provisioned by administrators or by the gateway after email verification. Existing Supabase password and login OTP flows remain available.

## Document uploads

The registration gateway checks the file format and 5 MiB size limit, then stores the document in the private Supabase bucket for admin review.

## Email, push, and cleanup

Keep the existing verified Resend sender and `RESEND_API_KEY` configured for registration codes and decision emails. Keep the Expo push credentials and the existing Supabase maintenance schedules enabled. The receipt job also retries verification notifications. Check error logs for failed decision email deliveries.

The daily cleanup job expires abandoned drafts after two hours, removes rejected proof after 30 days and approved proof after 365 days, and removes rejected applications and duplicate alerts after 180 days. Existing application documents already purged by the previous retention rule cannot be restored by the migration.

Before production rollout, test a real registration with a fresh mailbox on each platform, including camera, gallery, files, scanned PDF and HEIC preview, approval, rejection, and re-registration. Verify a previously approved institutional student can redeem and a revoked student cannot.
