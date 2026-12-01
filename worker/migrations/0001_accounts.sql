CREATE TABLE IF NOT EXISTS accounts (
  subject TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  diary TEXT NOT NULL DEFAULT '{"version":1,"entries":[],"cycle":false}',
  revision INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  subject TEXT NOT NULL REFERENCES accounts(subject) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);

CREATE TABLE IF NOT EXISTS report_requests (
  subject TEXT NOT NULL REFERENCES accounts(subject) ON DELETE CASCADE,
  day TEXT NOT NULL,
  days INTEGER NOT NULL,
  attempted INTEGER NOT NULL,
  report TEXT,
  PRIMARY KEY (subject, day)
);
CREATE INDEX IF NOT EXISTS report_requests_day ON report_requests(day);
