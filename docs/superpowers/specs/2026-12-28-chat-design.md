# Chat thành viên và chia sẻ đội

Trạng thái: đã duyệt 2026-12-28. Chỗ ghi *(đề xuất)* do Claude đề xuất, duyệt cùng cả bản.

**Đổi theo yêu cầu cùng ngày, sau bản đầu** (thay các đoạn tương ứng ở dưới):

- Không còn màn danh sách. Mở chat là vào thẳng Kênh chung; mỗi người đang nhắn riêng là một tab
  ngang, nút ＋ để chọn người mới. Trang Chat cũng vậy.
- Nút Chia sẻ chỉ chép link và báo ngắn gọn, bỏ ô gửi trên thẻ đội.
- Link vừa chép nằm sẵn trong ô nhập khi mở chat, Enter là gửi. Chuyển tab mà chưa gõ thêm thì link
  đi theo. Link đội trong tin nhắn, kể cả dán tay, được gửi thành thẻ đội.
- Trang Thành viên có nút Nhắn riêng ở từng dòng.

## Mục đích

Các thành viên trò chuyện, bàn chiến pháp ngay trên web; nhắn riêng cho nhau; và gửi một đội
hình cho người khác chỉ bằng một nút, trong chat lẫn qua Zalo/Facebook.

## Cách làm đã cân nhắc

1. **Hỏi tin mới mỗi 3 giây (đã chọn):** dùng luôn máy chủ và D1 đang có. Đổi lại tin đến chậm
   tối đa khoảng 3 giây và mỗi lần hỏi tốn một lượt gọi.
2. Tức thì qua WebSocket: nhanh hơn, tốn ít lượt gọi hơn, nhưng phải dựng và deploy thêm một
   Worker riêng chứa Durable Object.

## Màn hình

### Bong bóng chat (mọi trang)

- Nút tròn 💬 ở góc dưới bên phải, có số tin chưa đọc. Chỉ hiện khi đã đăng nhập.
- Bấm vào mở khung chat nổi. Chuyển trang khung vẫn mở, đúng cuộc trò chuyện đang xem và chữ
  đang gõ dở vẫn còn.
- Điện thoại (≤ 600px): khung chiếm trọn màn hình, có nút ✕ để đóng.
- Trang nhờ ghép đội có thanh dính ở đáy: bong bóng nằm cao hơn thanh đó.

```
┌ Kênh chung            ✕ ┐
│ ← Tất cả trò chuyện     │
│ Lan  14:02              │
│ Đội này thay Chu Du?    │
│ ┌ Đồng Tước Cung T1 S1┐ │
│ │ Đại Kiều, Tiểu Kiều,│ │
│ │ Chu Du              │ │
│ └─────────────────────┘ │
│ [Nhập tin nhắn…]  [Gửi] │
└─────────────────────────┘
                      (💬 3)
```

### Mục Chat trên menu

Cùng nội dung với khung nổi nhưng rộng hơn: danh sách trò chuyện bên trái, tin nhắn bên phải.
Đường dẫn `#/chat` và `#/chat/<id thành viên>`. Ở trang này bong bóng ẩn đi.

### Trong một cuộc trò chuyện

- 50 tin mới nhất, nút **Xem tin cũ hơn** tải thêm 50.
- Tin tối đa 500 ký tự, xuống dòng được. Enter để gửi trên máy tính, Shift+Enter xuống dòng.
- Xoá tin của mình; admin xoá được mọi tin ở kênh chung. Chỗ đó còn dòng "Tin đã xoá". *(đề xuất)*
- Gửi lỗi thì giữ nguyên chữ đã gõ và báo lỗi. Mất mạng thì báo "Mất kết nối, đang thử lại".

### Bắt đầu chat riêng

Từ nút **Nhắn riêng** trong khung chat (chọn tên) hoặc trên trang của một thành viên.

### Nút Chia sẻ trên đội meta

- Thay biểu tượng 🔗 hiện tại. Bấm một lần: link được chép ngay, đồng thời mở ô nhỏ.
- Ô đó chọn **Kênh chung** hoặc một người, viết thêm lời nhắn nếu muốn, rồi **Gửi vào chat**.
- Chưa đăng nhập: chỉ chép link.
- Trong chat, đội hiện thành thẻ (tên, hạng, mùa, 3 tướng); bấm vào mở đội đó. Đội đã bị xoá thì
  thẻ ghi "Đội này không còn".
- Link chép ra là `/doi/<id>`, xem trước trên Zalo/Facebook có tên đội, hạng, mùa và tên 3 tướng.
  Link cũ `#/doi/<id>` vẫn chạy.

## Chat riêng và mã PIN

Ai biết tên một người còn dùng PIN 1234 là đăng nhập được vào tài khoản đó. Vì vậy: *(đề xuất)*

- Còn dùng 1234 thì không mở được chat riêng; hiện nút **Đổi mã PIN**. Kênh chung vẫn dùng được.
- Cũng không ai gửi riêng cho người đó được: "Lan chưa bật chat riêng". Nếu cho gửi trước, người
  lạ chỉ cần vào bằng 1234 rồi tự đổi PIN là đọc hết.
- Ô "Đặt PIN" của admin đổi từ điền sẵn 1234 sang 4 số ngẫu nhiên, vì người được đặt lại có thể
  đã có tin riêng.

Chat riêng kín với thành viên khác, không kín tuyệt đối: tin lưu dạng chữ thường trong dữ liệu, và
admin đặt lại PIN của ai thì vào được tài khoản đó. (Dòng nhắc
về việc này trong khung chat đã bỏ theo yêu cầu.)

## Nhịp hỏi tin mới

| Tình huống | Nhịp |
|---|---|
| Đang mở một cuộc trò chuyện | 3 giây |
| Khung chat đóng (chỉ cập nhật số chưa đọc) | 30 giây |
| Mở chat nhưng 5 phút không động vào trang | 30 giây |
| Tab bị ẩn, hoặc đã đăng xuất | Dừng |

Cloudflare miễn phí cho 100.000 lượt gọi mỗi ngày, chung cho cả hai địa chỉ và toàn bộ web. Vượt
mức thì đăng nhập và dữ liệu cũng lỗi tới 7 giờ sáng (giờ Việt Nam). Một người mở chat liên tục tốn
1.200 lượt mỗi giờ, nên mức này đủ khoảng 83 giờ mở chat mỗi ngày, cộng cả liên minh. Ba dòng giảm
nhịp ở trên là để một tab bỏ quên không ăn hết phần đó.

## Máy chủ

**Migration `0006`:**

- `chat_messages`: `id` tăng dần, `sender_id`, `recipient_id` (trống = kênh chung), `body`,
  `team_id`, `created_at`, `deleted_at`. Xoá tài khoản thì mọi tin người đó gửi và nhận cũng mất.
- `chat_reads`: mỗi người đã đọc tới tin nào ở từng cuộc trò chuyện.
- `profiles.pin_is_default`: trống = chưa biết. Lần đầu cần tới thì máy chủ thử 1234 với mã băm một
  lần rồi ghi lại; đổi hoặc đặt PIN thì trả về trống. Không lưu PIN.

**API** (đều phải đăng nhập; `<với>` là `all` hoặc id người kia):

| Lệnh | Việc |
|---|---|
| `GET /api/chat` | Danh sách trò chuyện, số chưa đọc, tên thành viên để chọn |
| `GET /api/chat/<với>?after=&since=` | Tin mới hơn, id các tin vừa bị xoá, số chưa đọc nơi khác |
| `GET /api/chat/<với>?before=` | 50 tin cũ hơn |
| `POST /api/chat/<với>` | Gửi `{ body, teamId }` |
| `DELETE /api/chat/messages/<id>` | Xoá tin |

- Người gửi luôn lấy từ phiên đăng nhập, nên không gọi được cuộc trò chuyện của hai người khác.
- Máy chủ kiểm tra độ dài, đội có tồn tại, quyền xoá, luật PIN 1234, và tối đa 5 tin mỗi 10 giây.
- Xoá tin thì xoá luôn nội dung trong dữ liệu, chỉ giữ dấu vết đã xoá.
- Tin nhắn hiện dạng chữ thuần, không chạy HTML.
- `GET /doi/<id>`: trang nhỏ có mô tả xem trước rồi chuyển vào `#/doi/<id>`, cùng cách với
  `/nho-ghep/<id>`; phần dựng trang tách ra dùng chung.

## Không làm (đợt này)

Gửi ảnh, thông báo về điện thoại khi đã đóng web, nhóm chat, thả cảm xúc, sửa tin, "đang gõ", đã
xem, tìm tin, chặn người, chia sẻ bộ 5 đội.

## Người viết code tự quyết

Cách chia component, câu lệnh SQL và chỉ mục, miễn mỗi lần hỏi không quét cả bảng tin nhắn.

## Đưa lên

Chạy migration `0006` trên D1 thật, rồi deploy cả `muudinh` và `team-builder`. Hỏi duyệt trước.
