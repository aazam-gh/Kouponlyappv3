#!/bin/zsh
set -eu
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DATA="$ROOT/web/.local-events/pgdata"
mkdir -p "$ROOT/web/.local-events"
if [[ ! -f "$DATA/PG_VERSION" ]]; then
  initdb -D "$DATA" --auth=trust --encoding=UTF8 --no-locale > "$ROOT/web/.local-events/init.log"
fi
if ! pg_ctl -D "$DATA" status >/dev/null 2>&1; then
  pg_ctl -D "$DATA" -l "$ROOT/web/.local-events/postgres.log" -o "-p 55439 -h 127.0.0.1 -k $ROOT/web/.local-events" start
fi
PSQL=(psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -p 55439 -d postgres)
if [[ "$("${PSQL[@]}" -Atc "select to_regclass('public.kouponly_events') is null")" == t ]]; then
  "${PSQL[@]}" -f "$ROOT/web/local-events/bootstrap.sql"
  "${PSQL[@]}" -f "$ROOT/supabase/migrations/20261225120000_kouponly_event_experiences.sql"
  "${PSQL[@]}" -f "$ROOT/web/local-events/seed.sql"
fi

if [[ "$("${PSQL[@]}" -Atc "select to_regprocedure('public.kouponly_delete_event(text)') is null")" == t ]]; then
  "${PSQL[@]}" -f "$ROOT/supabase/migrations/20261226120000_kouponly_event_admin_cleanup.sql"
fi
"${PSQL[@]}" -q -f "$ROOT/web/local-events/compat.sql"

if [[ "$("${PSQL[@]}" -Atc "select to_regprocedure('public.kouponly_mark_event_shared(text)') is null")" == t ]]; then
  "${PSQL[@]}" -f "$ROOT/supabase/migrations/20261227120000_kouponly_event_badges.sql"
fi

if [[ "$("${PSQL[@]}" -Atc "select to_regprocedure('public.kouponly_check_in_event(text,double precision,double precision,double precision)') is null")" == t ]]; then
  "${PSQL[@]}" -f "$ROOT/supabase/migrations/20261228120000_kouponly_event_proximity.sql"
fi
"${PSQL[@]}" -q -c "update public.kouponly_events set venue_latitude=25.28691,venue_longitude=51.52774 where id='local-demo-pottery' and (venue_latitude is null or (venue_latitude=25.2316 and venue_longitude=51.5264))"
"${PSQL[@]}" -q -c "update public.kouponly_events set location='M7, Abdullah Bin Thani St, Msheireb Downtown Doha' where id='local-demo-pottery' and location='M7, Msheireb Downtown Doha'"
