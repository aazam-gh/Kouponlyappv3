# Kouponly Events

## Scope and sequence

1. Establish the event contract and security boundaries. Operations selects a vendor, location, dates and banner. Store timestamps in UTC, display Qatar time. Publish only complete events. Keep existing CMS payloads compatible. Acceptance: unpublished events stay private and invalid date ranges are rejected.
2. Build dashboard management. Create, edit, publish, unpublish and delete events with vendor selection, image, category and location. Validate dates and required fields. Acceptance: changes round-trip through the canonical event table.
3. Build mobile discovery. Show live, today and next-week events on Home and on the matching vendor page. Show location, time, vendor and status. Navigate to the vendor and allow registration. Acceptance: empty, loading, error and date boundaries work on both platforms.
4. Build participation and memories. Allow authenticated users to register and mark attendance during the event window. Attendance is self-reported. Allow private photo uploads after attendance with ownership checks. Offer native sharing of selected media or event links with explicit user action. Acceptance: duplicate requests are idempotent and another account cannot access private photos.
5. Build profile growth. Show attended events, categories, memories and progress based on actual attendance records. Avoid invented learning outcomes. Acceptance: counts reflect persisted records and private photos remain private.
6. Iterate and verify. Run timing and authorization tests, mobile typecheck and focused tests, dashboard checks and SQL checks. Inspect existing simulator screens where available. Android coverage includes platform-sensitive code and tests; physical or emulator verification requires an already available device. Record unverified paths and regressions per iteration.

## Metrics and tracking

Track discovery impressions, vendor opens, registrations, self-reported attendance, photo uploads and share-sheet opens. Count unique users per event for conversion, with registration / event opens and attendance / registrations. Track failures by operation and platform without photo content or personal identifiers. Analytics delivery is optional and must never block the user flow. Track implementation progress by the six stages above and record test results and remaining device checks after each stage.

## Decisions

Use Kouponly branding. Event attendance is self-reported, not proof of physical presence. Social sharing uses the device share sheet; direct social account linking requires separate OAuth provider configuration and consent. No deployment, remote migration, push or store submission is included.

## Local iteration record

| Iteration | Scope | Verification |
| --- | --- | --- |
| 1 | Schema, participation, private photos and metrics | SQL security fixtures added. Local execution requires a running Supabase Docker or Podman stack, which was unavailable. |
| 2 | Dashboard editor and aggregate metrics | TypeScript check passed. Legacy rows are validated only when edited. |
| 3 | Mobile discovery, vendor flow and event detail | iPhone 17 simulator rendered sample cards. Timing and navigation tests added. |
| 4 | Journey, reflections and social links | Private reflections and attendance badges use recorded participation. Sharing a photo creates an explicitly confirmed one-hour link. |
| 5 | Regression checks | Mobile Jest suite passed 307 tests before the final reflection change. Android JavaScript export passed. Android runtime and authenticated end-to-end checks remain open. |

## Operational follow-up

Apply the migration to a disposable local Supabase stack and run the SQL fixtures before any release. Test a real signed-in registration, live attendance, photo upload, reflection and cross-account access. Verify the dashboard against that same database. Run the flow on an existing Android device when one is available.

Social profile links are user-supplied URLs. Provider OAuth and direct media publishing require provider configuration and consent. The current share action shares a temporary photo link. Native binary photo and video sharing needs a native sharing module and a rebuilt development client. The package registry was unreachable during this iteration. Storage objects need a retention or account-deletion cleanup job to handle files left after account deletion. Events with participation are protected from deletion and can be unpublished.

## Local CMS iteration

| Iteration | Change | Verification |
| --- | --- | --- |
| 6 | Dedicated Events navigation, selectable event library, editor and activity refresh | Admin page opened at the local CMS route with the seeded workshop and attendance totals. |
| 7 | Isolated PostgreSQL event migration, loopback CMS adapter, demo workshop and banner | Applied migrations locally. SQL security fixtures passed on the compatibility schema. No remote database was changed. |
| 8 | Mobile development-only sandbox connection | Existing iPhone displayed the workshop, vendor, event detail, signup, attendance and journey badge. |
| 9 | Admin deletion migration and local media cleanup | Local API integration test creates, edits, uploads, registers, attends, saves a reflection and deletes a temporary event and its results. |

See [local CMS instructions](../web/local-events/README.md) for startup, cleanup and test commands. Full Supabase service behavior and Android device runtime remain unverified in this environment. The local compatibility schema exercises the SQL and policies but does not run Supabase Auth or Storage services.
