# Kouponly public website

The public site for `kouponly.in` lives in `landing/` in the Kouponly repository.

## Local development

Requirements:

- Node.js 22 or newer
- npm 11 or newer

From the repository root, run:

```bash
cd landing
npm ci
npm run dev
```

`npm run dev` serves the site at `http://127.0.0.1:5173`. To test Pages Functions
and the waitlist API with a local D1 database, run from `landing/`:

```bash
npm run build
npx wrangler d1 migrations apply kouponly-waitlist --local
npx wrangler pages dev dist
```

The checked-in `.wrangler/deploy/config.json` points Pages to this app's config
when the root Vinext app has generated its own Wrangler config.

The complete local quality gate is:

```bash
npx playwright install chromium
npm run check
npm run test:e2e
```

## Production

The [landing workflow](../.github/workflows/deploy-landing.yml) runs the checks and
build from `landing/`. On pushes to `main` that touch the site or workflow, or on
manual runs from `main`, it uploads to the `master` production branch of the
existing `kouponly-in` Cloudflare Pages project. Set the repository's
`CLOUDFLARE_API_TOKEN` Actions secret to a Pages edit token for that account.
The Pages project supplies the existing domain, D1 binding, and runtime secrets.
Security and caching policies are in `public/_headers`.

## QR download link

Use `https://kouponly.in/download` as the permanent QR destination. The Pages
Function can redirect recognized iPhones/iPads to the App Store and Android
devices to Google Play when those URLs are configured. The Android APK takes
precedence over the Google Play redirect. The download page shows the APK button
when the APK URL is configured and a waitlist prompt when it is unavailable.

For direct Android downloads, attach the Play-signed universal APK as
`Kouponly.apk` to an `android-v<version>-<build>` release in `aazam-gh/Kouponlyappv3`.
Set `vars.ANDROID_APK_URL` to the public release asset URL.

For launch:

1. Verify each public listing belongs to Kouponly and is installable in the target
   countries, using a regular store account outside internal testing/TestFlight.
2. Set `vars.APP_STORE_URL` to the canonical HTTPS `apps.apple.com/.../app/.../id...`
   URL and `vars.GOOGLE_PLAY_URL` to
   `https://play.google.com/store/apps/details?id=com.kouponly.app`. Leave any
   unreleased platform empty. Tracking parameters and arbitrary destinations are
   intentionally rejected. Keep URLs in this config, since deployments use it as
   the source of truth.
3. Build and deploy to the existing `kouponly-in` Pages project. Use its production
   branch (`master`) for a production deployment.
4. Scan the QR with real iPhone and Android cameras and an in-app browser; also
   check desktop and `/download/`. Test from the actual printed QR before a batch
   print. The QR URL stays unchanged when store links change.

`npm run dev` serves the download handler at `http://localhost:5173/download`
using the configured links in `wrangler.jsonc`. To test it in the Cloudflare
Pages runtime, run `npm run build` followed by `npx wrangler pages dev dist`.
Opening an installed app or restoring referral
data after installation requires a separate app-linking feature.

## Waitlist backend

The `/waitlist` page uses Cloudflare Pages Functions and a D1 database. Dedicated
Pages Functions also serve the `/waitlist` and `/admin` app shells to keep direct
links on the current deployment:

- `GET /api/waitlist/count` returns the exact number of unique entries.
- `POST /api/waitlist/signup` accepts `name`, `email`, `phone`, and `instagramHandle` and returns a
  duplicate error if either normalized email or international phone number already exists.
- `GET /api/admin/entries` returns entries only after an administrator has signed in.
- `/admin` is the password-protected dashboard for reviewing every waitlist entry.

Before the first production deployment:

1. Create a D1 database, for example `kouponly-waitlist`.
2. Apply every migration in `migrations/` to that database.
3. In Cloudflare Pages, open `kouponly-in` > Settings > Bindings and add
   the D1 database as `WAITLIST_DB` in both Preview and Production.
4. Add these Pages **secrets** in both Preview and Production:
   - `ADMIN_EMAIL`: the one administrator email address.
   - `ADMIN_PASSWORD`: a long, unique password.
   - `ADMIN_SESSION_SECRET`: a random 32+ character signing secret.
   - `TURNSTILE_SECRET_KEY`: the secret for the widget whose public site key is in `src/App.tsx`.
5. Redeploy the site. Pages detects the root `functions/` directory automatically.

The dashboard uses an HttpOnly, same-site session cookie that expires after 24 hours.
Its data endpoint requires that session for every request; the browser never receives
the D1 binding or administrator secrets.

Use a separate preview database so test entries do not affect the live counter.
Allow the site's hostnames in the configured Turnstile widget; signup requires
server-side Turnstile verification.

## Typography

The production build self-hosts Geist Sans and DM Mono through Fontsource, so
rendering never depends on a third-party font request.

To use a licensed Neue Montreal webfont later:

1. Add the licensed WOFF2 files under `src/fonts/`.
2. Declare their weights with `@font-face` in `src/styles.css`.
3. Change the first family in the root font stack to `Neue Montreal`.
4. Keep Geist Sans as the fallback.

Do not commit font files unless the license explicitly allows web distribution.

## Marketing site: forms and conversion metrics

The public pages are pre-rendered during `npm run build`. Legacy pages redirect to the consolidated student, community, or business pages. The download route directs phone visitors to the configured app stores and shows a QR code on desktop.

Local Vite preview sends **no real email**. Valid vendor and general enquiries write test messages to `kouponly-local-email-outbox.jsonl` in the OS temporary directory. Test click and submission events write to `kouponly-local-conversions.jsonl` in that directory. Only use synthetic details in local QA.

Before production deployment, configure the following using the approved Cloudflare Pages secret/configuration workflow:

- `RESEND_API_KEY`: transactional mail API key for a verified sending domain.
- `ENQUIRY_FROM_EMAIL`: verified sender address in that domain. All submissions are addressed to `info@kouponly.in`; the sender's address is used only as reply-to.
- `TURNSTILE_SECRET_KEY`: secret matching the existing website Turnstile site key. Permit the production hostname on the widget.
- Apply the D1 migration `0004_conversion_metrics.sql` to enable aggregate daily counters. This is independent of enquiry delivery. The authenticated `/admin` page reports the last 30 days. Clicks are intent signals, not verified installs/follows, and are not deduplicated.

Before publishing, verify end-to-end production email delivery with one authorized test enquiry, verify app-store destinations, run Lighthouse/Core Web Vitals on production, and submit the sitemap in Google Search Console. No deployment is needed for local preview.

### Events and RSVPs

The public Events page uses `src/events.ts`. Add a real upcoming event to
`publishedEvents` with a unique ID, title, ISO timestamp (including timezone),
venue, city, description, and approved image URL/alt text. An optional registration
closing timestamp controls RSVP availability. With no published events, the page
shows the empty state. In local development only, use `/events?preview=1` to
exercise the RSVP flow with synthetic attendee data; no real email is sent.

Before deploying the RSVP feature, apply migration `0005_event_rsvps.sql` to
the bound D1 database using the project's normal migration process. Configure the
existing `RESEND_API_KEY`, `ENQUIRY_FROM_EMAIL` and `TURNSTILE_SECRET_KEY`
secrets in the Pages environment. Test actual delivery to an authorised inbox.
The authenticated admin page provides a CSV export of event registrations,
including confirmation status and unique check-in references. Keep this roster
private; use it to match attendees' confirmation emails at the entrance.
