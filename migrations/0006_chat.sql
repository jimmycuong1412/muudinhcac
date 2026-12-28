-- Chat thành viên: kênh chung và tin riêng giữa hai người (functions/_lib/chat.ts).
CREATE TABLE chat_messages (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  room         TEXT NOT NULL,                -- 'all' hoặc hai id xếp thứ tự 'a:b'
  sender_id    TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  recipient_id TEXT REFERENCES profiles(id) ON DELETE CASCADE,  -- NULL = kênh chung
  body         TEXT NOT NULL DEFAULT '',
  team_id      TEXT,                         -- đội meta được chia sẻ
  created_at   INTEGER NOT NULL,
  deleted_at   INTEGER                       -- đã xoá: body rỗng, chỉ còn dấu vết
);

CREATE INDEX idx_chat_messages_room ON chat_messages(room, id);
CREATE INDEX idx_chat_messages_sender ON chat_messages(sender_id, created_at);
CREATE INDEX idx_chat_messages_deleted ON chat_messages(room, deleted_at) WHERE deleted_at IS NOT NULL;

-- Các cuộc trò chuyện của mỗi người và đã đọc tới tin nào.
CREATE TABLE chat_reads (
  profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  room       TEXT NOT NULL,
  peer_id    TEXT REFERENCES profiles(id) ON DELETE CASCADE,    -- NULL = kênh chung
  last_id    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (profile_id, room)
);

-- 1 = đang dùng PIN mặc định, 0 = không, NULL = chưa kiểm tra (đổi PIN thì về NULL).
ALTER TABLE profiles ADD COLUMN pin_is_default INTEGER;
