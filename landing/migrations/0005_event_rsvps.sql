CREATE TABLE IF NOT EXISTS event_rsvps (
  event_id TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  college TEXT NOT NULL,
  reference TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  confirmed_at TEXT,
  PRIMARY KEY (event_id, email)
);
CREATE INDEX IF NOT EXISTS event_rsvps_checkin ON event_rsvps (event_id, confirmed_at);
