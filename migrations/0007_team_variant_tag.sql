-- Dòng 2 của ô tên đội trong file Excel, bị bỏ sót lúc nhập: đội thuộc bộ mấy đội cùng tồn tại.
-- Chỉ thêm ô variantTag, không đụng nội dung khác. updated_at mới để trình duyệt tải lại dữ liệu.
UPDATE meta_teams SET
  data = json_set(data, '$.variantTag', 'Đào Viên • 4 đội cùng tồn tại'),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE json_extract(data, '$.variantTag') IS NULL AND id IN (
  '2-tu-hoang-du-5',
  '2-dao-vien-van-vo-15',
  '2-anh-dong-lu-31',
  '2-ton-lo-luc-32'
);
UPDATE meta_teams SET
  data = json_set(data, '$.variantTag', 'Thảo Nguyên Mã • 4 đội cùng tồn tại'),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE json_extract(data, '$.variantTag') IS NULL AND id IN (
  '2-ky-thao-nguyen-6',
  '2-tam-ton-16',
  '2-tu-hoang-luc-17',
  '2-quan-vu-giam-sat-thuong-kep-33'
);
UPDATE meta_teams SET
  data = json_set(data, '$.variantTag', 'Từ Hoàng Du • 4 đội cùng tồn tại'),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE json_extract(data, '$.variantTag') IS NULL AND id IN (
  '2-tu-hoang-du-7',
  '2-tam-ton-18',
  '2-hoang-long-ky-19',
  '2-quan-vu-giam-sat-thuong-kep-34'
);
UPDATE meta_teams SET
  data = json_set(data, '$.variantTag', 'Mọi mức sao đỏ • 5 đội cùng tồn tại'),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE json_extract(data, '$.variantTag') IS NULL AND id IN (
  '3-tuan-thai-uy-5',
  '3-lu-bo-mo-tran-6',
  '3-trieu-cam-dieu-15',
  '3-thai-hoang-du-16',
  '3-ton-lo-luc-31'
);
UPDATE meta_teams SET
  data = json_set(data, '$.variantTag', 'Không dùng Tư Mã Ý • 5 đội cùng tồn tại'),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE json_extract(data, '$.variantTag') IS NULL AND id IN (
  '3-lu-bo-mo-tran-7',
  '3-ton-lo-luc-tran-chuy-17',
  '3-trieu-cam-dieu-18',
  '3-thao-nguyen-ma-ba-thuan-19',
  '3-dao-vien-tang-thu-cac-32'
);
