-- A User is a Garmr identity (sub), never matched by email. Sessions store only a hash of the cookie token.
CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  garmr_sub TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
);

-- One row per sign-in in progress: removed when Garmr redirects back, so a state works once.
CREATE TABLE login_attempts (
  state TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  code_verifier TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
