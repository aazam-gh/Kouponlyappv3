# Admin hosting

The admin uses Cloudflare Pages project `kouponly-admin` in account
`14d099a698f8fa918f9711f75daedd64` and connects directly to Supabase.

Production: https://admin.kouponly.in
Legacy alias: https://dashboard.kouponly.in

Run from the repository root:

```sh
npm --prefix web run deploy -- --commit-dirty=true
```

Before deployment, provide `VITE_SUPABASE_URL` and either
`VITE_SUPABASE_PUBLISHABLE_KEY` or `VITE_SUPABASE_ANON_KEY` in `web/.env.local`.
These are public browser configuration; never use a Supabase service role key.
The deployment command builds the app and runs TypeScript checks before uploading.
The repository root supplies the existing Wrangler dependency.
The command explicitly selects the hosting account, Pages project and built files.
Wrangler may warn that the root app's generated Worker configuration is ignored;
the admin deployment uses `web/dist`.

The domain's DNS is managed in the separate `Info@kouponly.in` Cloudflare account
(`564a3bcc2893813f1333549a6d2516f1`). Both `admin` and the legacy `dashboard`
hostnames should point to `kouponly-admin.pages.dev` and be registered as Pages
custom domains. Cloudflare Pages serves the SPA for direct visits to `/admin/...`.

Deployments are manual; pushing code alone does not update this project.

## Public mobile Home feed

Set `SUPABASE_URL` and `SUPABASE_PUBLIC_KEY` in the Pages runtime environment
for `kouponly-admin`. Use the same Supabase project as the mobile app and a
publishable or legacy anon key. Deploy from `web/` so Pages picks up
`functions/home.json.js`. Verify `https://dashboard.kouponly.in/home.json` returns
version 1 JSON before setting that URL as `EXPO_PUBLIC_HOME_FEED_URL` in the
mobile build environment. The app can fall back to its direct Supabase reads.

The feed reads saved CMS content on cache misses. A published change can take
up to 60 seconds to appear at an edge location. Apply the Home preview migrations
before releasing the mobile build. New Deals and Trending Offers are capped at 12
items each, and Top Brands returns all eligible selections in CMS order.
