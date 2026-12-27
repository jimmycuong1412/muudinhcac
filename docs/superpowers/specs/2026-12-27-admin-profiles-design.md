# Thiết kế: trang quản lý profile cho admin

Ngày: 2026-12-27. Trạng thái: chờ duyệt.

## Ý định

Admin tự xử lý chuyện tài khoản của thành viên ngay trên web. Hiện mỗi người chỉ tự
đổi PIN hoặc tự xoá profile của mình; quên PIN thì không có cách lấy lại.

## Phạm vi

Đã chốt với người dùng (2026-12-27):

- Danh sách profile: tên, ngày tạo, lần cập nhật gần nhất, số tướng và chiến pháp đã có,
  có đang bị khoá không, có phải admin không. Có ô tìm theo tên (không dấu).
- Đặt lại mã PIN.
- Mở khoá.
- Xoá profile.
- Cấp và gỡ quyền admin (thay cho quyết định "chỉ một admin" ở thiết kế 2026-12-22).

Không làm: nhật ký thao tác, đổi tên profile, xem chi tiết kho của người khác,
phân quyền nhiều mức.

## Cách làm

Đã cân nhắc:

1. **Trang trên web + API riêng cho admin (chọn).** Admin dùng được trên điện thoại,
   quyền được kiểm ở máy chủ bằng `requireAdmin` sẵn có.
2. Chạy lệnh SQL trực tiếp trên D1. Không phải viết gì, nhưng chỉ người giữ key làm
   được, dễ gõ nhầm, và không đúng yêu cầu "giao diện".

## Thiết kế

### Giao diện

Menu tài khoản (góc trên phải) có thêm mục **Quản lý profile**, chỉ admin thấy.

```
Quản lý profile (12)                [ Tìm tên…        ]

Tên          Tạo ngày    Tướng  Chiến pháp  Trạng thái
admin  ★     22/12/2026     72        81    Chủ        —
Lan          24/12/2026     31        20    Admin      [Đặt PIN] [Gỡ admin] [Xoá]
Minh         25/12/2026      0         0    Bị khoá    [Đặt PIN] [Mở khoá] [Cấp admin] [Xoá]
```

Trên điện thoại mỗi profile là một thẻ, nút nằm dưới.

- **Đặt PIN:** nhập PIN mới 4 số. Người đó bị đăng xuất khỏi mọi máy, khoá (nếu có)
  được gỡ.
- **Mở khoá:** xoá số lần nhập sai và thời gian khoá.
- **Xoá:** phải gõ đúng tên profile mới bấm được. Mất luôn kho, đội đã lưu và phiên.
- **Cấp / gỡ admin:** hỏi xác nhận trước.

### Bảo vệ

- **Tài khoản chủ** (admin hiện tại) không ai xoá, gỡ quyền hay đặt lại PIN được qua
  trang này. Cần thêm cột `is_owner` (migration `0004`, đánh dấu admin đang có).
- Admin không tự xoá, tự gỡ quyền hay tự đặt PIN ở đây (đã có "Đổi mã PIN").
- Máy chủ kiểm mọi quy tắc trên; giao diện chỉ ẩn nút cho gọn.
- API không bao giờ trả về salt, hash PIN hay token.

### API

- `GET  /api/admin/profiles` — danh sách.
- `POST /api/admin/profiles/:id/pin` `{ pin }`
- `POST /api/admin/profiles/:id/unlock`
- `POST /api/admin/profiles/:id/admin` `{ isAdmin }`
- `DELETE /api/admin/profiles/:id`

### Kiểm thử

Test API: không phải admin thì bị từ chối; từng thao tác; từng quy tắc bảo vệ.
Test giao diện: menu chỉ hiện với admin; xoá phải gõ đúng tên.

### Đưa lên

Cần chạy migration `0004` trên D1 production rồi mới deploy. Hỏi duyệt trước cả hai.
