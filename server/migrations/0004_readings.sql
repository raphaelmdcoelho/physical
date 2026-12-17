-- Blood-pressure Readings, one row each. The id is made by the server, and unique per User so an import can reuse ids.
CREATE TABLE readings (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  id TEXT NOT NULL,
  date TEXT NOT NULL, -- YYYY-MM-DD
  time TEXT NOT NULL, -- HH:mm
  systolic INTEGER NOT NULL,
  diastolic INTEGER NOT NULL,
  pulse INTEGER,
  PRIMARY KEY (user_id, id)
);
CREATE INDEX readings_by_day ON readings (user_id, date, time);
