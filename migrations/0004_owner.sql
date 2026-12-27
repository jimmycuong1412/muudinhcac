-- Migration 0004: đánh dấu tài khoản chủ. Admin khác không xoá, gỡ quyền hay đặt lại PIN được.
ALTER TABLE profiles ADD COLUMN is_owner INTEGER NOT NULL DEFAULT 0;

-- Admin đang có (lúc chạy migration chỉ có một) trở thành chủ.
UPDATE profiles SET is_owner = 1 WHERE is_admin = 1;
