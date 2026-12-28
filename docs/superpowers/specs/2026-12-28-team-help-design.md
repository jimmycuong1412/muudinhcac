# Nhờ ghép đội (phiếu nhờ)

## Mục đích

Một thành viên gửi link nhờ người khác ghép đội giúp, dựa trên tướng và chiến pháp mình
đang có. Đội được ghép giúp nằm ở chỗ riêng, không lẫn với đội meta.

## Cách làm đã cân nhắc

1. **Phiếu nhờ (đã chọn):** người nhờ tạo phiếu rồi gửi link. Kiểm soát được ai lưu đội
   cho mình vì chỉ người có link mới ghép được; đổi lại phải tạo phiếu trước.
2. Link cố định theo người: bớt một bước, nhưng ai cũng đẩy đội vào mục của người khác được.
3. Đội nằm trong link: không cần quyền ghi, nhưng phải gửi qua gửi lại, link rất dài.

## Người nhờ

- Menu tài khoản có mục **Nhờ ghép đội**.
- Tạo phiếu kèm lời nhắn (tối đa 200 ký tự, ví dụ "cần đội đi S2"), rồi **Chép link**.
- Xem từng bộ đội được ghép giúp, kèm tên người ghép. Chỉ xem, không sửa.
- Xoá được một bộ đội, hoặc xoá cả phiếu (link hết tác dụng).

**Link chia sẻ** là `/nho-ghep/<id>` (không dùng dấu #, vì ứng dụng nhắn tin không gửi phần sau #
lên máy chủ). Tiêu đề xem trước là "Hãy giúp <tên> ghép đội" (Messenger không hiện dòng mô tả); mở ra thì chuyển vào `#/nho-ghep/<id>`.
Ai có link đều thấy tên người nhờ ở phần xem trước, không cần đăng nhập.

## Người giúp

- Mở link, đăng nhập nếu chưa (vẫn ở đúng link đó).
- Thấy tên người nhờ, lời nhắn, và chỉ chọn được thứ người đó đang có.
- Ghép 1–5 đội. Mỗi đội: trận pháp, binh chủng, 3 ô tướng, mỗi tướng 2 chiến pháp.
- **Mỗi đội có ô ghi chú riêng** để người giúp dặn người nhờ (cộng điểm, thứ tự ưu tiên, cách
  thay tướng...). Nhiều dòng, tối đa 1000 ký tự; người nhờ thấy ngay dưới đội đó.
- Lưu. Mở lại cùng link thì sửa tiếp được bộ của mình; không thấy bộ của người khác.

```
Ghép đội giúp: Lan                     "cần đội đi S2"
Đội 1                                                  [Xoá đội này]
Trận pháp [▼]   Binh chủng [▼]
┌ Tướng 1 [chọn] ┐ ┌ Tướng 2 [chọn] ┐ ┌ Tướng 3 [chọn] ┐
│ CP1 [chọn]     │ │ CP1 [chọn]     │ │ CP1 [chọn]     │
│ CP2 [chọn]     │ │ CP2 [chọn]     │ │ CP2 [chọn]     │
└────────────────┘ └────────────────┘ └────────────────┘
Ghi chú cho Đội 1 [........................................]
Đội 2 ... (xếp dọc, tối đa 5 đội trên một trang)
── dính ở đáy màn hình ──
[+ Thêm nhanh đội meta ▼]        [+ Thêm đội]  [Lưu bộ đội]
```

**Thêm nhanh đội meta:** chọn một đội meta → điền tướng và chiến pháp người nhờ đang có (chưa dùng
ở đội khác) vào đội trống đầu tiên, hết đội trống thì thêm đội mới. Danh sách xếp đội đủ lên trước,
ghi rõ "thiếu N". Thứ còn thiếu để trống và được kể ra. Cộng điểm (và tên trận pháp chưa khớp dữ
liệu) ghi vào ghi chú.

## Luật ghép

- Một tướng và một chiến pháp chỉ dùng một lần trong cả bộ (theo luật game).
- Không chọn chiến pháp tự mang.
- Đội cần ít nhất 1 tướng; chiến pháp, trận pháp, binh chủng được để trống.
- Máy chủ kiểm tra lại cả ba luật trên, không chỉ giao diện.
- Người nhờ bỏ bớt kho sau khi đội đã lưu: đội vẫn giữ, thứ không còn hiện màu đỏ.

## Quyền và giới hạn

- Phải đăng nhập. Ai có link đều ghép được; nhiều người thì mỗi người một bộ riêng.
- Chỉ người nhờ thấy mọi bộ; người giúp chỉ thấy bộ của mình.
- Người nhờ không tự ghép trên phiếu của mình.
- Tối đa 10 phiếu mỗi người, 20 người giúp mỗi phiếu.
- Xoá tài khoản thì phiếu và bộ đội liên quan cũng mất.

## Máy chủ

- Migration `0005`: bảng phiếu nhờ và bảng bộ đội (một bộ cho mỗi cặp phiếu, người giúp).
- API `/api/help`: tạo, liệt kê, xem, xoá phiếu; lưu và xoá bộ đội.
- Cột `team_sets` cũ không dùng: người giúp không được ghi vào dòng tài khoản của người khác.

## Không làm (đợt này)

Thông báo khi có người ghép xong, điền nhanh từ đội meta, chấm điểm đội, xếp hàng
trước/sau, danh sách phiếu mình đã giúp.

## Đưa lên

Chạy migration `0005` trên D1 thật rồi deploy cả `muudinh` và `team-builder`, cùng trang
Thành viên đang chờ. Hỏi duyệt trước.
