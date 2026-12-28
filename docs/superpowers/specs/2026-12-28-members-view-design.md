# Thiết kế: trang Thành viên (xem kho của nhau)

Ngày: 2026-12-28. Trạng thái: chờ duyệt.

## Ý định

Thành viên xem được người khác có tướng, chiến pháp gì và ghép được đội meta nào.
Chỉ xem, không sửa.

## Cách làm đã cân nhắc

1. **Trang "Thành viên" riêng (chọn).** Luôn rõ đang xem của ai.
2. Ô "Xem theo kho của…" trên các trang sẵn có. Ít màn mới, nhưng dễ quên đang xem
   kho của người khác rồi tưởng là của mình.

## Thiết kế

- Tab **Thành viên**, chỉ hiện khi đã đăng nhập. Đường dẫn `#/thanh-vien[/<id>]`;
  khách mở đường dẫn thì được mời đăng nhập.
- Danh sách: tên, số tướng, số chiến pháp, ô tìm tên không dấu. Bấm vào một người để xem.
- Trang một người, ba mục:
  - **Đội ghép được:** dùng lại trang Đội hình meta với kho của người đó (mặc định ẩn
    đội còn thiếu). Không có nút sửa dữ liệu game, kể cả với admin.
  - **Tướng:** tướng người đó có, chia theo phe, viền màu phe.
  - **Chiến pháp:** chiến pháp người đó có.
- Người chưa bỏ chọn gì (tài khoản mới mặc định có hết) được gắn nhãn
  **"Chưa chỉnh kho"**, để không bị hiểu là họ có đủ mọi thứ.

## Máy chủ

- `GET /api/members` (danh sách kèm kho của từng người), bắt buộc đăng nhập.
- Trả về tên và kho. Không trả PIN, hash, trạng thái khoá hay quyền admin.
- Không có API ghi, nên không ai sửa được kho người khác.
- Không cần migration.

## Không làm

Tự ẩn kho của mình, so sánh hai người, tìm "ai ghép được đội X", đội tự xếp.

## Lưu ý

Đăng ký đang mở cho mọi người (có captcha), nên ai tạo profile cũng xem được tên và
kho của các thành viên.

## Đưa lên

Deploy lên cả `muudinh` và `team-builder`. Hỏi duyệt trước.
