-- Kokoro migration 001 — initial schema (Backend Schema §3).
-- Never edit this file after it has shipped; add 002_<description>.sql instead.

-- Projects: used for timesheet and weekly hours
CREATE TABLE projects (
  id          INTEGER PRIMARY KEY,
  name        TEXT    NOT NULL UNIQUE,
  color       TEXT    NOT NULL DEFAULT '#7C5CFF',
  keywords    TEXT    NOT NULL DEFAULT '[]',          -- JSON array of lowercase strings
  archived    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT    NOT NULL
);
INSERT INTO projects (name, color, keywords, created_at)
VALUES ('Unsorted', '#9AA0B4', '[]', strftime('%Y-%m-%dT%H:%M:%fZ','now'));

-- Tasks: top 3 and other tasks of a day
CREATE TABLE tasks (
  id                INTEGER PRIMARY KEY,
  title             TEXT    NOT NULL,
  date              TEXT    NOT NULL,                 -- local day YYYY-MM-DD
  is_top3           INTEGER NOT NULL DEFAULT 0,
  position          INTEGER NOT NULL DEFAULT 0,       -- order within the day
  project_id        INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  done_at           TEXT,                             -- NULL = not done
  carried_from      INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  is_tomorrow_first INTEGER NOT NULL DEFAULT 0,       -- answer to "first thing for tomorrow?"
  next_step         TEXT,                             -- smallest 10-min step from stuck nudge
  created_at        TEXT    NOT NULL
);
CREATE INDEX idx_tasks_date ON tasks(date);

-- Check-ins: every bubble answer that is data
CREATE TABLE checkins (
  id          INTEGER PRIMARY KEY,
  type        TEXT    NOT NULL CHECK (type IN
                ('pulse','mood','body','late_night','morning','welcome_back',
                 'stuck','memory_followup','wrapup_tomorrow')),
  prompt      TEXT    NOT NULL,                       -- exact text shown
  answer      TEXT,                                   -- free text or quick-reply label
  outcome     TEXT    NOT NULL CHECK (outcome IN ('answered','dismissed','ignored')),
  mood        INTEGER CHECK (mood BETWEEN 1 AND 4),   -- 1=exhausted 2=meh 3=good 4=great
  task_id     INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  project_id  INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  task_key    TEXT,                                   -- normalised text for stuck detection
  memory_id   INTEGER REFERENCES memories(id) ON DELETE SET NULL,
  day         TEXT    NOT NULL,                       -- local day YYYY-MM-DD
  created_at  TEXT    NOT NULL
);
CREATE INDEX idx_checkins_day  ON checkins(day);
CREATE INDEX idx_checkins_type ON checkins(type, created_at);
CREATE INDEX idx_checkins_key  ON checkins(task_key, created_at);

-- Sessions: focus blocks
CREATE TABLE sessions (
  id            INTEGER PRIMARY KEY,
  type          TEXT    NOT NULL DEFAULT 'focus' CHECK (type IN ('focus')),
  task_id       INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  project_id    INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  planned_min   INTEGER NOT NULL CHECK (planned_min > 0),
  actual_min    INTEGER,                              -- set on end
  drift_count   INTEGER NOT NULL DEFAULT 0,
  drift_seconds INTEGER NOT NULL DEFAULT 0,
  focus_score   INTEGER,                              -- 0–100, set on end
  end_reason    TEXT    CHECK (end_reason IN ('completed','stopped','idle','quit')),
  started_at    TEXT    NOT NULL,
  ended_at      TEXT
);
CREATE INDEX idx_sessions_started ON sessions(started_at);

-- Memories: facts and future events to follow up
CREATE TABLE memories (
  id                INTEGER PRIMARY KEY,
  fact              TEXT    NOT NULL,
  remind_on         TEXT,                             -- local day YYYY-MM-DD, NULL = no follow-up
  status            TEXT    NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active','followed_up','dismissed')),
  source_checkin_id INTEGER REFERENCES checkins(id) ON DELETE SET NULL,
  created_at        TEXT    NOT NULL,
  updated_at        TEXT    NOT NULL
);
CREATE INDEX idx_memories_remind ON memories(status, remind_on);

-- Save points: "I'm leaving, remember this"
CREATE TABLE save_points (
  id          INTEGER PRIMARY KEY,
  note        TEXT    NOT NULL,
  used_at     TEXT,                                   -- when shown in a welcome back
  created_at  TEXT    NOT NULL
);

-- Events: append-only log of system and bubble events
CREATE TABLE events (
  id          INTEGER PRIMARY KEY,
  kind        TEXT    NOT NULL CHECK (kind IN
                ('idle','return','lock','unlock','suspend','resume','day_start',
                 'bubble_shown','dismiss','ignore','fullscreen_skip','snooze',
                 'focus_drift','backoff_on','backoff_off','app_start','app_quit')),
  meta        TEXT    NOT NULL DEFAULT '{}',          -- JSON; NEVER window titles
  created_at  TEXT    NOT NULL
);
CREATE INDEX idx_events_kind ON events(kind, created_at);

-- Settings: key/value, value is JSON
CREATE TABLE settings (
  key    TEXT PRIMARY KEY,
  value  TEXT NOT NULL
);

-- Cached AI outputs (wrap-ups and weekly reviews) so they are not regenerated
CREATE TABLE summaries (
  id          INTEGER PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('wrapup','weekly')),
  period      TEXT NOT NULL,                          -- '2026-12-20' or '2026-W51'
  content     TEXT NOT NULL,                          -- JSON (Backend Schema §6)
  source      TEXT NOT NULL CHECK (source IN ('template','ai','edited')),
  rating      INTEGER CHECK (rating IN (-1, 1)),
  created_at  TEXT NOT NULL,
  UNIQUE (kind, period)
);

PRAGMA user_version = 1;
