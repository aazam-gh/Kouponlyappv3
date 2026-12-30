# Local event CMS

Run from the repository root with PostgreSQL command-line tools and Node installed.

```sh
npm --prefix web run dev:events-local
```

Open http://127.0.0.1:3001/admin/cms/events. The command starts an isolated PostgreSQL cluster in `web/.local-events/pgdata` on port 55439, applies the event migrations and seeds one fictional workshop at M7. The Vite server binds to loopback. The local admin session and API exist only in the `events-local` development mode. The ordinary admin configuration remains unchanged.

The local compatibility schema supplies the auth and storage primitives needed by the event migrations. It is not a full Supabase stack. Uploaded local media is stored in `web/.local-events/uploads`. Deleting an event removes its local participation, reflections, photo metadata, and associated uploaded media. Deleting the seeded event persists across restarts. To restore the seed after deletion, run `psql -h 127.0.0.1 -p 55439 -d postgres -f web/local-events/seed.sql`.

## Mobile connection

Start the development client with the explicit sandbox setting.

```sh
cd mobile
EXPO_PUBLIC_LOCAL_EVENTS_URL=http://127.0.0.1:3001 npx expo start --dev-client --localhost --port 8081
```

For an Android emulator use `http://10.0.2.2:3001` as the URL. A physical device cannot reach the loopback-only server. Only the event flow uses the local demo participant. Other app features retain their normal configuration. Production builds ignore the local setting.

## Checks

With the server running, `node web/local-events/test.mjs` creates and removes a temporary event, tests banner upload, edits, discovery, registration, attendance, reflection, photo upload and cleanup. The SQL fixture can be run against the isolated cluster with `psql -X -h 127.0.0.1 -p 55439 -d postgres -v ON_ERROR_STOP=1 -f supabase/tests/kouponly_event_experiences.sql`.

Stop the local cluster after stopping Vite with `pg_ctl -D web/.local-events/pgdata stop`. No remote migration is applied by these commands.
