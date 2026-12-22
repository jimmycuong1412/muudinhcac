-- Migration 0002: cờ admin cho profile + 6 bảng dữ liệu game (tướng, chiến pháp, đội meta, bộ đội meta, đội hình, bộ liên kết).
-- Mỗi bảng: id TEXT PK, các cột lọc đã index, data TEXT (JSON đầy đủ), updated_at epoch ms.

-- Cờ admin: 1 = profile có quyền vào giao diện admin.
ALTER TABLE profiles ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;

-- generals: tướng.
CREATE TABLE generals (
  id           TEXT PRIMARY KEY,
  season       INTEGER,
  faction      TEXT,
  needs_review INTEGER DEFAULT 0,
  sort_index   INTEGER DEFAULT 0,
  data         TEXT NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX idx_generals_season ON generals(season);
CREATE INDEX idx_generals_faction ON generals(faction);

-- tactics: chiến pháp.
CREATE TABLE tactics (
  id           TEXT PRIMARY KEY,
  season       INTEGER,
  is_self_only INTEGER DEFAULT 0,
  needs_review INTEGER DEFAULT 0,
  sort_index   INTEGER DEFAULT 0,
  data         TEXT NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX idx_tactics_season ON tactics(season);
CREATE INDEX idx_tactics_is_self_only ON tactics(is_self_only);

-- meta_teams: đội meta.
CREATE TABLE meta_teams (
  id           TEXT PRIMARY KEY,
  season       INTEGER,
  tier         TEXT,
  needs_review INTEGER DEFAULT 0,
  sort_index   INTEGER DEFAULT 0,
  data         TEXT NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX idx_meta_teams_season ON meta_teams(season);
CREATE INDEX idx_meta_teams_tier ON meta_teams(tier);

-- meta_team_sets: bộ đội meta.
CREATE TABLE meta_team_sets (
  id           TEXT PRIMARY KEY,
  season       INTEGER,
  sort_index   INTEGER DEFAULT 0,
  data         TEXT NOT NULL,
  updated_at   INTEGER NOT NULL
);
CREATE INDEX idx_meta_team_sets_season ON meta_team_sets(season);

-- formations: đội hình.
CREATE TABLE formations (
  id           TEXT PRIMARY KEY,
  data         TEXT NOT NULL,
  updated_at   INTEGER NOT NULL
);

-- bonds: bộ liên kết.
CREATE TABLE bonds (
  id           TEXT PRIMARY KEY,
  data         TEXT NOT NULL,
  updated_at   INTEGER NOT NULL
);
