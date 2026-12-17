-- One Month Entry per User per month. The Measures are a small JSON object of cm values, keyed by spot.
CREATE TABLE month_entries (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL, -- YYYY-MM
  weight REAL,
  height REAL,
  body_fat REAL,
  measures TEXT NOT NULL,
  PRIMARY KEY (user_id, month)
);
