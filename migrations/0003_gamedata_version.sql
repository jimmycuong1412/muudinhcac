-- Migration 0003: version đơn điệu của dữ liệu game (1 hàng duy nhất).
-- MAX(updated_at) không đổi khi XÓA một bản ghi cũ, nên mọi lần ghi VÀ xóa đều tăng số này.
CREATE TABLE gamedata_meta (
  id       INTEGER PRIMARY KEY CHECK (id = 1),
  version  INTEGER NOT NULL
);
