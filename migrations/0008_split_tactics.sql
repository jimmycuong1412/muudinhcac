-- Ba "chiến pháp" thật ra là nhiều chiến pháp ghi chung một ô Excel ("A > B > C" theo thứ tự ưu tiên,
-- hoặc xuống dòng): tách thành món chính và món thay thế, rồi bỏ ba bản ghi giả.
UPDATE meta_teams SET
  data = json_set(data, '$.members[2].tactic1', json('{"primaryVi": "Đúc Giáp Hạ Khiên", "alternatesVi": ["Né Tránh Nhuệ Khí"], "primaryId": "duc-giap-ha-khien", "alternateIds": ["ne-tranh-nhue-khi"]}')),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE id = '2-tu-hoang-du-2' AND json_extract(data, '$.members[2].tactic1.primaryId') = 'duc-giap-ha-khien-ne-tranh-nhue-khi';
UPDATE meta_teams SET
  data = json_set(data, '$.members[0].tactic2', json('{"primaryVi": "Càng Thắng Càng Mạnh", "alternatesVi": ["Không Thể Ngăn Chặn", "Thế Chẻ Tre"], "primaryId": "cang-thang-cang-manh", "alternateIds": ["khong-the-ngan-chan", "the-che-tre"]}')),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE id = '3-thai-vien-ma-1' AND json_extract(data, '$.members[0].tactic2.primaryId') = 'cang-thang-cang-manh-khong-the-ngan-chan-the-che-tre';
UPDATE meta_teams SET
  data = json_set(data, '$.members[2].tactic2', json('{"primaryVi": "Càng Thắng Càng Mạnh", "alternatesVi": ["Không Thể Ngăn Chặn", "Thế Chẻ Tre"], "primaryId": "cang-thang-cang-manh", "alternateIds": ["khong-the-ngan-chan", "the-che-tre"]}')),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE id = '3-thao-nguyen-ma-ba-thuan-8' AND json_extract(data, '$.members[2].tactic2.primaryId') = 'cang-thang-cang-manh-khong-the-ngan-chan-the-che-tre';
UPDATE meta_teams SET
  data = json_set(data, '$.members[2].tactic2', json('{"primaryVi": "Càng Thắng Càng Mạnh", "alternatesVi": ["Không Thể Ngăn Chặn", "Thế Chẻ Tre"], "primaryId": "cang-thang-cang-manh", "alternateIds": ["khong-the-ngan-chan", "the-che-tre"]}')),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE id = '3-thao-nguyen-ma-ba-thuan-19' AND json_extract(data, '$.members[2].tactic2.primaryId') = 'cang-thang-cang-manh-khong-the-ngan-chan-the-che-tre';
UPDATE meta_teams SET
  data = json_set(data, '$.members[2].tactic2', json('{"primaryVi": "Càng Thắng Càng Mạnh", "alternatesVi": ["Không Thể Ngăn Chặn", "Thiết Kỵ Càn Quét"], "primaryId": "cang-thang-cang-manh", "alternateIds": ["khong-the-ngan-chan", "thiet-ky-can-quet"]}')),
  updated_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000
WHERE id = '3-tu-vien-ma-33' AND json_extract(data, '$.members[2].tactic2.primaryId') = 'cang-thang-cang-manh-khong-the-ngan-chan-thiet-ky-can-quet';
-- Chỉ xoá khi không còn đội meta nào dùng.
DELETE FROM tactics WHERE id IN (
  'duc-giap-ha-khien-ne-tranh-nhue-khi',
  'cang-thang-cang-manh-khong-the-ngan-chan-the-che-tre',
  'cang-thang-cang-manh-khong-the-ngan-chan-thiet-ky-can-quet'
) AND NOT EXISTS (SELECT 1 FROM meta_teams WHERE instr(meta_teams.data, '"' || tactics.id || '"') > 0);
