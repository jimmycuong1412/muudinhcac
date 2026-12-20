-- Migration 0001: khởi tạo schema D1 cho profile (mục 8 của thiết kế).
-- Lưu ý bảo mật: passkey 4 số KHÔNG phải bảo mật thật, chỉ là khoá nhẹ.
-- Băm bằng PBKDF2-SHA256 100.000 vòng, salt 16 byte riêng từng profile (xem functions/_lib/crypto.ts).

-- profiles: dữ liệu người dùng. name_key là tên đã chuẩn hoá (thường, bỏ dấu, đ→d)
-- và phải DUY NHẤT để "JimmyC" và "jimmyc" không tạo được hai profile.
CREATE TABLE profiles (
  id             TEXT PRIMARY KEY,
  name           TEXT NOT NULL,              -- tên hiển thị (giữ nguyên hoa/thường/dấu)
  name_key       TEXT NOT NULL UNIQUE,       -- tên chuẩn hoá để tra, DUY NHẤT
  pin_salt       TEXT NOT NULL,              -- salt 16 byte dạng hex (32 ký tự)
  pin_hash       TEXT NOT NULL,              -- băm PBKDF2-SHA256 dạng hex
  failed_count   INTEGER NOT NULL DEFAULT 0, -- số lần sai liên tiếp
  locked_until   INTEGER,                    -- epoch ms; NULL = không bị khoá
  owned_generals TEXT NOT NULL DEFAULT '[]', -- JSON mảng id tướng SỞ HỮU
  owned_tactics  TEXT NOT NULL DEFAULT '[]', -- JSON mảng id chiến pháp SỞ HỮU (không gồm chiến pháp tự mang)
  team_sets      TEXT NOT NULL DEFAULT '[]', -- JSON các bộ đội hình đã lưu
  created_at     INTEGER NOT NULL,           -- epoch ms
  updated_at     INTEGER NOT NULL            -- epoch ms
);

-- sessions: phiên đăng nhập. Chỉ lưu SHA-256 của token (mục 8), không lưu token gốc.
CREATE TABLE sessions (
  token_hash  TEXT PRIMARY KEY,              -- SHA-256(token) dạng hex
  profile_id  TEXT NOT NULL,
  expires_at  INTEGER NOT NULL,              -- epoch ms
  FOREIGN KEY (profile_id) REFERENCES profiles(id) ON DELETE CASCADE
);

CREATE INDEX idx_sessions_profile ON sessions(profile_id);
