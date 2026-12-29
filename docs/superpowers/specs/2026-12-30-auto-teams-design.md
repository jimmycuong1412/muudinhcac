# Tự xếp 5 đội, nên kiếm gì tiếp, cài web, trang bị và khai hoang theo mùa

Trạng thái: đã duyệt 2026-12-30. Chỗ ghi *(đề xuất)* do Claude đề xuất, duyệt cùng cả bản.

**Đổi theo yêu cầu cùng ngày, sau bản đầu** (thay các đoạn tương ứng ở dưới):

- "Nên kiếm gì tiếp" ở trang 5 đội: món giúp ra trận thêm đội đứng đầu ("từ 3 lên 4 đội"), rồi tới
  món chỉ mở thêm lựa chọn. Lý do: thử 60 kho ngẫu nhiên, chỉ khoảng 1/3 món mở thêm đội là làm tăng
  số đội ra trận, vì đội mới hay trùng tướng với đội đã xếp.
- Trang Meta có hàng "Nên kiếm" 3 món; bấm một món thì chỉ hiện các đội nó mở ra.
- Mỗi đội một thẻ, các cách ghép chọn trên thẻ. Mùa được nhớ; Meta và 5 đội dùng chung một mùa.

## Mục đích

Thành viên có kho tướng và chiến pháp nhưng phải tự dò tay xem ra trận được những đội nào cùng
lúc, và không biết nên kiếm món gì trước. Web trả lời thẳng hai câu đó. Ba việc còn lại giúp mở
web nhanh hơn trên điện thoại và dễ tìm phần hướng dẫn đã có.

Không làm: chấm điểm đội ngoài hạng trong tài liệu, tự nghĩ ra đội mới không có trong meta, đoán
kết quả trận đấu.

## 1. Tự xếp đội từ kho

**Chỗ đặt.** Trang "5 đội đồng thời" có hai mục: **Xếp từ kho của tôi** (mở sẵn) và **Bộ có sẵn**
(nội dung hiện nay). Không thêm mục trên menu vì menu điện thoại đã phải kéo ngang.

```
5 đội đồng thời
[Xếp từ kho của tôi] [Bộ có sẵn]        [S1] [S2] [S3]

Xếp được 4 đội, dùng 12 tướng và 24 chiến pháp, không trùng món nào.

 Đội 1  Chu Du Bạo Pháp  T0                    [Giữ] [Bỏ]
   Tào Tháo   Né Tránh Nhuệ Khí · Vững Như Bàn Thạch (thay Chặn Đường Lương Địch)
   ...
 Đã bỏ: Trung Nghĩa Cung ✕

Nên kiếm gì tiếp
 Viên Thiệu   mở thêm 3 đội: Kỵ Thảo Nguyên T0 · ...
```

**Luật.**
- Chỉ lấy đội meta của mùa đang chọn, bỏ đội "Chưa xếp hạng", đội ghi lặp tính một.
- Mỗi tướng, mỗi chiến pháp chỉ dùng một lần trong cả bộ. Đã đối chiếu 11 bộ có sẵn: 10 bộ đúng
  luật này, bộ còn lại ("Lữ Bố và Mã Siêu") tự lặp cả tướng lẫn chiến pháp.
- Được dùng tướng thay thế và chiến pháp thay thế ghi trong tài liệu. Món nào là đồ thay thì ghi rõ
  thay cho món gì.
- Chọn bộ có **nhiều đội nhất trước** (tối đa 5), rồi mới tới tổng hạng cao nhất *(đề xuất)*.
- **Giữ:** đội đó luôn có trong bộ. **Bỏ:** không dùng đội đó, web xếp lại ngay. Nhớ trên trình
  duyệt, theo từng mùa *(đề xuất)*.
- Khách chưa đăng nhập: coi như có đủ kho, kèm lời nhắc đăng nhập. Tài khoản chưa chỉnh kho cũng
  được nhắc, vì kho mặc định là có đủ.

**Cách tính đã cân nhắc.**
1. **Tính trên máy người dùng, duyệt hết có cắt nhánh (chọn):** luôn ra bộ tốt nhất, không tốn
   lượt máy chủ. Đã thử 180 kho ngẫu nhiên: chậm nhất 10 ms trên máy tính.
2. Lấy lần lượt đội mạnh nhất: đơn giản hơn nhưng hay kẹt sớm, ra ít đội hơn.
3. Tính trên máy chủ: tốn lượt miễn phí mà không được gì thêm.

Với đủ kho, S2 và S3 xếp được 5 đội; S1 tối đa 4 vì tài liệu không có 5 đội S1 nào khác nhau hẳn.

## 2. Nên kiếm gì tiếp

- Nằm ngay dưới bộ vừa xếp, cùng mùa.
- Với mỗi món chưa có: thêm riêng món đó thì ghép được thêm những đội nào. Xếp theo tổng hạng của các
  đội mở được, hiện tối đa 8 món, bấm vào tên đội để xem.
- Không món nào đứng một mình mà mở được đội thì hiện 3 đội thiếu ít nhất và kể món còn thiếu.
- Đội cùng tên khác cách ghép chỉ kể một lần.
- Có đủ kho thì ẩn mục này.

## 3. Cài web ra màn hình chính

- Biểu tượng cắt từ ảnh bìa hiện có (Gia Cát Lượng), nền tối, tên "Mưu Định Các" *(đề xuất)*.
- Menu tài khoản và chân trang có **Cài ứng dụng**. Android bấm là cài; iPhone hiện hướng dẫn
  "Chia sẻ → Thêm vào MH chính" vì Apple không cho bấm nút để cài. Đã cài rồi thì ẩn.
- Mở trong Zalo hoặc Messenger thì nhắc mở bằng Chrome hoặc Safari.
- Vẫn cần mạng, không chạy khi mất mạng: nhờ vậy luôn thấy bản mới nhất. Trên iPhone phải đăng nhập
  lại một lần trong ứng dụng vừa cài.

## 4. Trang bị và khai hoang theo mùa

Hai phần này **đã có trên web**, trong trang Khai hoang, nhưng khó thấy: trang bị nằm cuối mục "Chú
giải". Vì vậy chỉ sắp lại, không thêm trang trùng.

- Tách **Trang bị** thành mục riêng trong trang Khai hoang, chia ba bảng: chọn thuộc tính theo vai trò, đặc
  kỹ, cơ chế và Diễn Võ.
- **Theo mùa** có nút S1, S2, S3, S5–S16.
- Ba mục Diễn Võ: Excel có hai bản khác chữ nhau, web đang lấy bản ở sheet "Chú giải". Đổi sang bản
  ở sheet "Trang bị • Cơ chế" cho cùng nguồn với phần còn lại, giữ nguyên văn.

## Kiểm tra

- Xếp đội: không trùng món, dùng đồ thay thế, giữ và bỏ, kho trống, đủ kho, so với cách thử hết mọi tổ
  hợp trên dữ liệu nhỏ.
- Kiếm gì tiếp: thêm đúng món đó thì đội thật sự ghép được.
- Xem thử khổ máy tính và điện thoại. Cài thật trên điện thoại phải nhờ người dùng thử.

Không cần đổi dữ liệu thật hay máy chủ, chỉ deploy web.
