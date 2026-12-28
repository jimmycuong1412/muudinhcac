-- Nhờ ghép đội: phiếu nhờ và bộ đội người giúp lưu (một bộ cho mỗi cặp phiếu, người giúp).
-- Lưu riêng, không đụng profiles.team_sets: người giúp không ghi vào dòng của người khác.
CREATE TABLE help_requests (
  id         TEXT PRIMARY KEY,
  owner_id   TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  note       TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX idx_help_requests_owner ON help_requests(owner_id);

CREATE TABLE help_builds (
  request_id TEXT NOT NULL REFERENCES help_requests(id) ON DELETE CASCADE,
  helper_id  TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  teams      TEXT NOT NULL,                  -- JSON mảng đội (src/engine/helpTeams.ts)
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (request_id, helper_id)
);
