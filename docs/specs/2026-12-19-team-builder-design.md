> **Đã được thay thế** bởi `2026-12-22-meta-catalog-redesign.md` (engine chấm điểm/gợi ý đã bị bỏ).

# Thiết kế: Công cụ build team — Tam Quốc: Mưu Định Thiên Hạ (S1–S2)

Ngày: 2026-12-19 · Trạng thái: bản nháp chờ duyệt (bản 2: thêm chia mùa, profile có passkey, ghép 1–5 đội, chạy trên Cloudflare)

## 1. Mục đích và lý do

Liên minh cần một trang web để **tự ghép đội hình và kiểm tra đội hình có hợp lý không** trước khi đem đi khai hoang hay PK. Hiện mọi người tra từ file meta (Word) và các bài viết rời rạc, nên dễ ghép sai binh chủng, lệch hệ sát thương, thiếu vai trò, hoặc bỏ lỡ duyên phận. Mỗi người lại có kho tướng khác nhau, nên đội mẫu trong meta thường không ghép đủ được.

Trang web làm bốn việc:

1. **Tra cứu theo mùa.** Tướng và chiến pháp được chia theo S1 / S2.
2. **Ghép đội có kiểm tra luật.** Người dùng chọn 3 tướng, trận hình, vị trí và chiến pháp. Web cảnh báo những chỗ sai hoặc phí.
3. **Chấm điểm đội hình.** Điểm dựa trên tier list của file meta và độ phủ vai trò, kèm giải thích từng phần.
4. **Profile và gợi ý theo kho.** Mỗi thành viên có profile (tên + passkey 4 số) ghi lại tướng và chiến pháp mình có. Web chỉ gợi ý những đội ghép được từ kho đó, và tìm **1–5 đội ra trận cùng lúc** không trùng tướng, không trùng chiến pháp.

Người dùng: thành viên một liên minh, chủ yếu xem trên điện thoại, chia sẻ đội qua Zalo.

## 2. Mục tiêu, ngoài phạm vi, điều cần tránh

**Mục tiêu**
- Dữ liệu tướng, chiến pháp, trận hình, duyên phận và đội hình mẫu cho **mùa S1 và S2**, tên **tiếng Việt** đúng như trong game, có chia theo mùa.
- Ghép đội với cảnh báo theo luật (mục 6).
- Điểm đội hình 0–100, có bảng phân tích vì sao được điểm đó (mục 7).
- So sánh 2 đội cạnh nhau.
- Profile có passkey 4 số, vào được từ mọi máy, lưu kho tướng và chiến pháp (mục 8).
- Gợi ý bộ **1–5 đội ra trận cùng lúc** từ kho của profile (mục 9).
- Chia sẻ đội bằng một đường link.

**Ngoài phạm vi (không làm ở bản này)**
- Mô phỏng trận đánh, tính sát thương ra số, dự đoán thắng/thua.
- Đăng nhập bằng email, mạng xã hội hay mật khẩu thật; khôi phục passkey tự động.
- Trang quản trị trên web (sửa dữ liệu, quản lý profile).
- Dữ liệu mùa S3 trở đi.
- Đọc dữ liệu từ file của game.

**Điều cần tránh (dù chạy được cũng coi là hỏng)**
- **Đưa số đoán ra như thể là số chính xác.** Điểm là điểm xếp hạng theo meta, không phải sức mạnh thật. Giao diện phải nói rõ điều này.
- **Trình bày luật chưa xác minh như luật của game.** Mỗi luật có đánh dấu "đã xác nhận" hoặc "giả định" (mục 6).
- **Coi passkey 4 số là bảo mật thật.** Không lưu gì nhạy cảm trong profile. Giao diện nhắc không dùng trùng mã PIN khác.
- Bắt phải có profile mới xem được web, hoặc web nặng và chậm trên điện thoại.

## 3. Ràng buộc

- File game đã bị mã hoá và có anti-cheat. **Không** lấy dữ liệu từ game; mọi số liệu lấy từ nguồn công khai (mục 4).
- Không có công thức sát thương chính thức, nên phần chấm điểm không dựa vào công thức sát thương.
- Bản VN (phiên bản 1.38.0) là bản phát hành lại của 三国：谋定天下 (Bilibili). Số liệu ở trang Trung có thể đã được chỉnh qua các bản cập nhật. Chỉ lấy dữ liệu gắn nhãn S1/S2, và cho phép liên minh sửa tay.
- Chạy hoàn toàn trên **gói miễn phí của Cloudflare** (Pages + Pages Functions + D1). Gói này không tự tạm dừng khi ít người dùng. Hạn mức (100.000 lượt gọi API/ngày, 5 triệu lượt đọc D1/ngày, 100.000 lượt ghi/ngày) dư sức cho một liên minh.
- Chủ liên minh phải tự tạo tài khoản Cloudflare và tự đăng nhập `wrangler` khi triển khai.

## 4. Nguồn dữ liệu

| Nguồn | Dùng cho | Ghi chú |
|---|---|---|
| **File meta** `Meta List Game Mưu Định Thiên Hạ.docx` (của liên minh) | **Nguồn chính:** tier list theo vai trò, 11 đội hình mẫu, tướng cốt lõi (phe, binh chủng, vai trò), 8 trận hình và hiệu ứng, các nhận định meta S1, **và 22 ảnh nhúng** (chân dung tướng + ảnh trận hình) | Tên tiếng Việt trong file là **tên chuẩn** |
| [sgmdtx.com](https://www.sgmdtx.com/) | Chi tiết tướng (chỉ số + hệ số tăng, chiến pháp tự mang, duyên phận, nhãn mùa) và chiến pháp (loại, tỉ lệ phát động, đặc tính, **binh chủng phù hợp**, hiệu ứng sơ/mãn cấp) | Nguồn phụ chính. ~150 tướng, ~190 chiến pháp. Trang HTML, mỗi mục một trang |
| [sanmou-wiki](https://sanmou-wiki.vercel.app/) | Đối chiếu khi sgmdtx thiếu (có phẩm chất chiến pháp) | 114 tướng, 133 chiến pháp |

Những gì đã thấy trong tier list của file meta (bảng 4 cột: Tier × Sát Thương / Hàng Trước–Chống Chịu / Hỗ Trợ–Hồi Máu):
- Có các mức T0, T0.3, T0.5 và một hàng gộp "T0.8- / T1".
- Vài chỗ dữ liệu không sạch, cần xử lý khi nhập: "Trương Cáp" có ở cả T0.3 và T0.5 → lấy mức cao hơn; "Trương Cáp / Trương Liêu", "Tào Chân / Tào Chương" là hai tướng chung một dòng → tách ra, cùng mức; "Từ Hoảng" thiếu dấu gạch đầu dòng nhưng nằm ở cột Chống Chịu T0.5.

**Cách lấy dữ liệu (làm một lần, không chạy khi người dùng mở web):**
1. Script đọc file docx → JSON cho tier, đội hình mẫu, trận hình, tướng cốt lõi.
2. Script tải các trang chi tiết của sgmdtx (giới hạn tốc độ, ví dụ 1 trang/giây; lưu HTML gốc vào thư mục cache để không tải lại) → tách thành JSON.
3. **Ghép tên Trung → Việt:** script chuyển Hán-Việt tự động (张辽 → Trương Liêu, 雾笼山河 → Vụ Lung Sơn Hà), cộng một bảng sửa tay `names-override.json`. Tên tướng trong file meta luôn ưu tiên. Mục nào không chắc thì đánh dấu `needsReview`. Tên chiến pháp trong bản VN có thể không phải Hán-Việt thuần, nên **mọi tên chiến pháp mặc định là `needsReview`** cho tới khi có người trong liên minh đối chiếu với game. Web có ô tìm theo cả tên Trung để vẫn tìm được khi tên Việt chưa khớp.
4. **Dịch mô tả hiệu ứng** (~190 chiến pháp × 2 cấp): Claude dịch trong bước làm dữ liệu, giữ nguyên mọi con số và %. Không cần API trả phí. Một script so số trong bản gốc với bản dịch và báo lỗi nếu lệch.
5. **Mùa:** lấy theo nhãn S1/S2 của sgmdtx. Mọi tướng có tên trong file meta được coi là có ở S1. Liên minh sửa trường `season` trong JSON nếu thứ tự mùa của bản VN khác bản Trung.
6. **Ảnh nhúng:** script trích 22 ảnh từ `word/media/image*.png` vào `public/img/generals/` (chân dung tướng) và `public/img/formations/` (ảnh trận hình), đặt tên theo id. Theo thứ tự trong document, 9 ảnh đầu là 1 banner + 8 trận hình, 13 ảnh sau là chân dung tướng cốt lõi; implementer **xem từng ảnh để gán đúng** ảnh→tướng/trận hình (không gán mò), ghi bản đồ gán vào `data/image-map.json`. Ảnh lớn (>400 KB) được nén lại về bề ngang ~256px cho chân dung. Ảnh chỉ phủ các tướng cốt lõi, **không phủ hết tier list** → tướng không có ảnh dùng placeholder (xem §10).
7. **File docx chỉ nhập một lần.** Sau lần nhập đầu, các file JSON là nguồn chuẩn. Muốn cập nhật meta thì sửa JSON, không chạy lại script nhập docx (để không ghi đè các chỗ đã sửa tay).
8. Ghi nguồn (sgmdtx, sanmou-wiki, file meta liên minh) ở chân trang.

## 5. Mô hình dữ liệu game

Dữ liệu game là file JSON tĩnh trong `team-builder/data/`, đóng gói cùng web. Dữ liệu người dùng (profile) nằm ở D1, xem mục 8.

**generals.json** — mỗi tướng:
- `id`, `nameVi`, `nameCn`, `season` (1 | 2)
- `faction`: Ngụy | Thục | Ngô | Quần
- `troopTypes`: danh sách binh chủng dùng được (Khiên, Thương/Giáo, Cung, Kỵ). File meta ghi kiểu "Cung/Thương".
- `quality`: Cam | Tím | Lam
- `stats`: `{ voLuc, triLuc, thongSoai, tocDo }`, mỗi chỉ số `{ base, growth }`
- `selfTacticId`
- `bondIds`
- `tier`: T0 | T0.3 | T0.5 | T1 | null (chưa xếp)
- `role`: DPS | Tank | Support. Mỗi tướng có **một** vai trò chính.
- `roleSource`: "meta" (lấy từ cột của tier list) | "suy ra" | "sửa tay"
  - Tướng không có trong tier list thì script **suy vai trò từ chiến pháp tự mang**: đặc tính Trị Liệu → Support; Phòng Ngự hoặc khiêu khích → Tank; còn lại → DPS. Những tướng này có `roleSource = "suy ra"` và `needsReview = true`. Trang chi tiết tướng ghi "vai trò ước đoán".
- `note`: ghi chú vai trò từ file meta (nếu có)
- `image`: đường dẫn ảnh chân dung (ví dụ `img/generals/gia-cat-luong.png`) hoặc null nếu chưa có ảnh
- `needsReview`: boolean

**tactics.json** — mỗi chiến pháp:
- `id`, `nameVi`, `nameCn`, `season`
- `type`: Chỉ Huy | Bị Động | Chủ Động | Đột Kích (追击) | Trận Pháp | Binh Chủng (nếu có)
- `traits`: danh sách đặc tính, ví dụ Binh Đao, Mưu Lược, Trị Liệu, Phòng Ngự, Phụ Trợ, Văn Võ
- `damageStat`: Võ Lực | Trí Lực | Cả hai | null (suy ra từ traits: Binh Đao → Võ Lực, Mưu Lược → Trí Lực, Văn Võ → Cả hai)
- `triggerRate`: 0–1 (Chỉ Huy, Bị Động = 1)
- `troopTypes`: binh chủng phù hợp ("适应兵种")
- `quality`
- `effectMin`, `effectMax`: mô tả hiệu ứng sơ cấp / mãn cấp, bằng tiếng Việt. Bản dịch có thể thô, nhưng phải giữ đúng các con số.
- `isSelfOnly`: chiến pháp tự mang của tướng, không học được. Loại này đi theo tướng, **không** nằm trong kho chiến pháp của profile.
- `needsReview`

**bonds.json**: `id`, `nameVi`, `memberIds`, `minMembers` (mặc định 2, theo file meta), `effect`.

**formations.json**: 8 trận hình trong file meta. Mỗi trận có `frontSlots`, `backSlots`, tỉ lệ bị chọn làm mục tiêu của từng vị trí, buff hàng trước/sau, `unlock` (chuỗi rỗng/"mặc định" = không cần mở khoá; hoặc "Điện Quân Vương 7"/"9"), và `image` (ảnh minh hoạ trận hình). Riêng Hình Nhất Trận: 3 hàng trước.

**lineups.json**: 11 đội hình mẫu trong file meta. Mỗi đội có `name`, `tier`, `generalIds`, `alternates` (các tướng thay thế, ví dụ "Hoàng Cái/Chu Thái"), `note`. File meta **chỉ ghi tên tướng**, không ghi chiến pháp, trận hình hay binh chủng. Vì vậy khi mở một đội mẫu trong trang Ghép đội, web điền 3 tướng kèm chiến pháp tự mang, còn các ô chiến pháp lắp thêm để trống. Trường tuỳ chọn `loadout` (trận hình, binh chủng, chiến pháp) để dành cho sau này, khi liên minh muốn ghi đầy đủ.

**config.json**: điểm tier, trọng số chấm điểm, mức độ của từng luật, giới hạn thời gian của bộ gợi ý. Tất cả các con số có thể chỉnh nằm ở đây, **không viết cứng trong code**.

## 6. Luật kiểm tra

Một đội gồm: trận hình, 3 tướng (mỗi tướng ở hàng trước hoặc sau), binh chủng của đội, và mỗi tướng có 1 chiến pháp tự mang + 2 chiến pháp lắp thêm. Một **bộ đội hình** gồm 1–5 đội ra trận cùng lúc.

Mỗi luật có **mức độ** (Lỗi / Cảnh báo / Gợi ý) và **nguồn** ("đã xác nhận" từ file meta hoặc trang dữ liệu, hay "giả định — cần người chơi xác nhận"). Mức độ chỉnh được trong `config.json`. Giao diện hiện nhãn "giả định" bên cạnh cảnh báo.

**Luật trong một đội**

| # | Luật | Mức độ | Nguồn |
|---|---|---|---|
| R1 | Một tướng xuất hiện 2 lần trong đội | Lỗi | hiển nhiên |
| R2 | Chiến pháp lắp vào không có binh chủng của đội trong `troopTypes` của chiến pháp | Lỗi | trang dữ liệu ("适应兵种") |
| R3 | Tướng không dùng được binh chủng của đội (binh chủng đội không nằm trong `troopTypes` của tướng) | Cảnh báo | file meta (mục 4: cùng binh chủng là thiết yếu) |
| R4 | Cùng một chiến pháp lắp trên 2 tướng | Lỗi | **giả định** |
| R5 | Hơn 1 chiến pháp Chỉ Huy, hoặc hơn 1 Trận Pháp trong đội | Cảnh báo | **giả định** |
| R6 | Lệch hệ: chiến pháp `damageStat = Trí Lực` lắp cho tướng có Trí Lực thấp hơn Võ Lực một khoảng ≥ ngưỡng (mặc định 20), và ngược lại | Cảnh báo | file meta (mục 3, 5) |
| R7 | Đội có ≥2 tướng chung một duyên phận → báo "đã kích duyên X"; nếu đổi 1 tướng là kích được duyên → gợi ý | Gợi ý | file meta (mục 4: 2 tướng là đủ kích) |
| R8 | Không có tướng vai trò Tank ở hàng trước (trừ khi trận hình là Hình Nhất) | Gợi ý (không trừ điểm) | file meta (mục 8). Để mức Gợi ý vì đội T0 "Hội Vườn Đào" (Lưu Bị, Quan Vũ, Trương Phi) không có tướng nào ở cột Chống Chịu |
| R9 | Đội không có nguồn hồi máu (không có tướng Support, không có chiến pháp đặc tính Trị Liệu) | Cảnh báo | file meta (mục 11) |
| R10 | Trận hình cần mở khoá Điện Quân Vương 7/9 → nhắc | Gợi ý | file meta (mục 8) |
| R11 | Tướng hoặc chiến pháp không thuộc mùa đang chọn | Cảnh báo | dữ liệu |
| R12 | Phần lớn chiến pháp là Chủ Động/Đột Kích, độ ổn định thấp (mục 7) | Gợi ý | file meta (mục 12) |

**Luật theo profile và bộ đội hình** (chỉ áp dụng khi đang vào profile)

| # | Luật | Mức độ | Nguồn |
|---|---|---|---|
| R13 | Tướng hoặc chiến pháp lắp thêm không có trong kho của profile | Lỗi | profile |
| R14 | Một tướng có mặt ở 2 đội trong cùng bộ đội hình | Lỗi | yêu cầu của liên minh |
| R15 | Một chiến pháp lắp thêm được dùng ở 2 đội trong cùng bộ đội hình | Lỗi | **giả định** (cờ `tacticExclusiveAcrossTeams` trong config, mặc định bật) |

## 7. Chấm điểm — theo tier list và độ phủ vai trò

Điểm tổng 0–100, gồm 5 phần, trừ điểm phạt theo luật. Mọi trọng số nằm trong `config.json`. Các con số dưới đây là **giá trị khởi đầu do người viết thiết kế đặt**; liên minh chỉnh sau khi thử.

| Phần | Tối đa | Cách tính |
|---|---|---|
| **Sức mạnh tướng** | 40 | Trung bình điểm tier của 3 tướng ÷ 10 × 40. Điểm tier: T0 = 10, T0.3 = 8.5, T0.5 = 7, T1 = 5, chưa xếp = 4 |
| **Độ phủ vai trò** | 25 | Có Tank: 10. Có DPS: 10 (tướng vai trò DPS, hoặc ≥2 chiến pháp gây sát thương trong đội). Có hồi máu: 5 (tướng Support hoặc chiến pháp Trị Liệu) |
| **Gắn kết** | 20 | Cùng phe 3/3: 8, 2/3: 3. Cả 3 tướng dùng được binh chủng của đội: 6, 2/3: 2. Kích ít nhất 1 duyên: 6 |
| **Độ ổn định** | 10 | Trung bình tỉ lệ phát động của 9 ô chiến pháp × 10 (Chỉ Huy, Bị Động tính 1.0) |
| **Khớp đội hình mẫu** | 5 | Trùng ≥3 tướng với một đội mẫu (tính cả tướng thay thế): 5. Trùng 2 tướng: 3 |
| **Phạt** | — | Mỗi Lỗi −10, mỗi Cảnh báo −3. Điểm không xuống dưới 0 |

Khi chấm gắn kết mà đội chưa chọn binh chủng (lúc gợi ý), web dùng binh chủng chung có lợi nhất cho cả 3 tướng.

Hiển thị:
- Số tổng, kèm thanh chia 5 phần, và danh sách "được điểm vì… / mất điểm vì…".
- Nhãn xếp loại suy từ điểm: ≥85 "Chuẩn SGK", 70–84 "Ổn", 50–69 "Tạm", <50 "Cần sửa". Ngưỡng nằm trong config.
- Dòng ghi chú cố định: điểm phản ánh mức độ khớp với meta của liên minh, không phải sức mạnh thật trong trận.

Khi chưa lắp chiến pháp (ví dụ lúc gợi ý đội ở mục 9), chỉ tính các phần không cần chiến pháp. Thang điểm được quy đổi lại về 100 và giao diện ghi rõ "chưa tính chiến pháp".

## 8. Profile và passkey

**Cách dùng**
- **Tạo profile:** nhập tên (2–24 ký tự, không phân biệt hoa thường, không trùng người khác) và passkey 4 chữ số, nhập 2 lần để xác nhận. Sau đó đánh dấu kho tướng và kho chiến pháp. Màn hình kho có tab theo mùa, nút "chọn hết mùa này", và mặc định **đã chọn hết** để người dùng chỉ việc bỏ những cái mình không có.
- **Vào profile** từ bất kỳ máy nào bằng tên + passkey. Máy nhớ phiên đăng nhập 90 ngày.
- **Khi đã vào:** các trang Ghép đội, Gợi ý, Bộ đội hình chỉ dùng tướng và chiến pháp trong kho. Trang Tướng và Chiến pháp có công tắc "chỉ hiện cái tôi có".
- **Không vào profile** vẫn dùng được mọi thứ trừ lọc theo kho. Đội đã lưu nằm trong trình duyệt.
- **Đổi passkey** (phải nhập passkey cũ), **đăng xuất**, **xoá profile**.
- **Quên passkey:** không có khôi phục tự động. Chủ liên minh đặt lại bằng một lệnh `wrangler d1 execute` ghi trong README.

**Bảo vệ passkey** (4 số chỉ có 10.000 tổ hợp nên phải có cơ chế chống dò)
- Băm passkey bằng PBKDF2-SHA256 (WebCrypto của Workers), 100.000 vòng, salt ngẫu nhiên 16 byte riêng cho từng profile. So sánh kết quả băm theo thời gian không đổi.
- Sai 5 lần liên tiếp → khoá profile 15 phút. Vào đúng thì bộ đếm về 0. Thông báo lỗi giống nhau cho "sai tên" và "sai passkey".
- Phiên đăng nhập: token ngẫu nhiên 32 byte. D1 chỉ lưu SHA-256 của token. Trình duyệt giữ token trong `localStorage` và gửi qua header `Authorization: Bearer`.
- Chỉ chạy qua HTTPS (mặc định của Cloudflare). Passkey không bao giờ nằm trong URL hay log.
- Tuỳ chọn khi triển khai: thêm một luật rate limiting của Cloudflare (gói miễn phí có 1 luật) cho `/api/login`.

**Bảng D1**

```
profiles(
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,              -- tên hiển thị
  name_key TEXT UNIQUE NOT NULL,   -- tên viết thường, bỏ dấu, dùng để tra
  pin_salt BLOB, pin_hash BLOB,
  failed_count INTEGER DEFAULT 0,
  locked_until INTEGER,            -- epoch ms
  owned_generals TEXT,             -- JSON mảng id
  owned_tactics TEXT,              -- JSON mảng id (không gồm chiến pháp tự mang)
  team_sets TEXT,                  -- JSON các bộ đội hình đã lưu
  created_at INTEGER, updated_at INTEGER
)
sessions(token_hash TEXT PRIMARY KEY, profile_id TEXT, expires_at INTEGER)
```

**API** (Pages Functions trong `functions/api/`)

| Phương thức | Đường dẫn | Việc làm |
|---|---|---|
| POST | `/api/profiles` | Tạo profile `{name, pin}` → trả token |
| POST | `/api/login` | `{name, pin}` → trả token, hoặc lỗi / đang bị khoá (kèm thời gian còn lại) |
| POST | `/api/logout` | Xoá phiên hiện tại |
| GET | `/api/me` | Tên, kho tướng, kho chiến pháp, các bộ đội hình |
| PUT | `/api/me/inventory` | Lưu kho `{generals, tactics}`. Id không có trong dữ liệu game thì bị loại |
| PUT | `/api/me/team-sets` | Lưu các bộ đội hình (giới hạn kích thước, ví dụ 64 KB) |
| POST | `/api/me/pin` | Đổi passkey `{oldPin, newPin}` |
| DELETE | `/api/me` | Xoá profile và mọi phiên của nó |

## 9. Gợi ý 1–5 đội ra trận cùng lúc

**Đầu vào:** kho tướng của profile (đã lọc theo mùa đang chọn), số đội `k` từ 1 đến 5, và tuỳ chọn **khoá** một số đội người dùng đã tự ghép. Đội bị khoá giữ nguyên; tướng của nó bị loại khỏi phần còn lại.

**Mục tiêu:** chọn `k` bộ 3 tướng **không trùng tướng** sao cho tổng điểm (kiểu chưa tính chiến pháp, mục 7) là cao nhất. Nếu hai lựa chọn bằng tổng thì ưu tiên lựa chọn có đội yếu nhất mạnh hơn, để các đội đều tay hơn.

**Cách tính** (quyết định của người viết thiết kế; người xây dựng được thay nếu nhanh hơn mà cho kết quả bằng hoặc tốt hơn):
1. Chấm mọi bộ 3 từ kho. Kho ~150 tướng cho tối đa ~550.000 bộ, kho thực tế thường nhỏ hơn nhiều.
2. Giữ khoảng 2.000 bộ điểm cao nhất.
3. Tìm kiếm có cắt nhánh (branch and bound) để chọn `k` bộ không giao nhau. Cận trên là tổng điểm cao nhất có thể của các đội còn lại.
4. Chạy trong Web Worker để không đơ giao diện, giới hạn thời gian 3 giây (trong config). Hết giờ thì trả kết quả tốt nhất đang có, kèm nhãn "kết quả gần đúng".

**Kết quả:** bộ tốt nhất và 2 phương án thay thế. Mỗi đội hiện điểm và lý do. Có thêm danh sách tướng còn dư. Nếu kho không đủ `3k` tướng thì báo rõ, kèm số đội tối đa ghép được.

**Chiến pháp:** bộ gợi ý chỉ chọn tướng. Người dùng mở từng đội trong trang Ghép đội để lắp chiến pháp. Ô chọn chiến pháp ẩn những chiến pháp đã lắp ở đội khác trong cùng bộ (R15) và những chiến pháp không có trong kho (R13).

## 10. Giao diện và tính năng

Web tiếng Việt, ưu tiên màn hình điện thoại. Thanh trên cùng có **chọn mùa** và **ô profile** (tên đang dùng, hoặc nút "Vào profile").

**Chọn mùa:** hai chế độ **Mùa 1** và **Mùa 2**. Chế độ Mùa 2 gồm cả tướng và chiến pháp của S1, vì mùa sau vẫn dùng nội dung mùa trước. Chế độ đang chọn áp dụng cho ghép đội, chấm điểm và gợi ý.

Các trang:
1. **Tướng** — có tab **S1 / S2 / Tất cả** để xem riêng tướng ra ở từng mùa. Bộ lọc: phe, binh chủng, tier, vai trò, phẩm chất, "chỉ cái tôi có". Ô tìm tên không dấu, tìm được cả tên Trung. **Mỗi thẻ tướng hiện ảnh chân dung**; tướng chưa có ảnh hiện placeholder (chữ cái đầu tên trên nền màu theo phe). Trang chi tiết: ảnh lớn, chỉ số, chiến pháp tự mang, duyên phận, tier/vai trò, ghi chú meta, các đội mẫu có tướng này. Ảnh lắp ở khắp nơi hiện tướng (thẻ, ô ghép đội, kết quả gợi ý).
2. **Chiến pháp** — có tab **S1 / S2 / Tất cả**. Lọc theo loại, đặc tính, binh chủng, "chỉ cái tôi có". Trang chi tiết: tỉ lệ phát động, hiệu ứng sơ/mãn cấp, binh chủng phù hợp.
3. **Ghép đội** — chọn trận hình → đặt 3 tướng vào ô trước/sau → chọn binh chủng đội → lắp 2 chiến pháp cho mỗi tướng. Ô chọn chiến pháp mặc định chỉ hiện các chiến pháp hợp binh chủng đội và có trong kho (bỏ được bộ lọc). Điểm và cảnh báo cập nhật ngay khi đổi. Có nút "Chép link chia sẻ" và "Lưu vào bộ đội hình".
4. **Bộ đội hình** — chọn số đội 1–5. Có hai cách điền: bấm **"Gợi ý từ kho"** (mục 9), hoặc tự ghép từng đội. Hiện điểm từng đội, tổng điểm, lỗi trùng tướng hoặc chiến pháp giữa các đội, và tướng còn dư. Khoá được từng đội trước khi gợi ý lại. Lưu được nhiều bộ, ví dụ "Bộ khai hoang", "Bộ PK".
5. **So sánh** — đặt 2 đội cạnh nhau (từ bộ đã lưu hoặc từ link), so từng phần điểm.
6. **Đội hình mẫu** — 11 đội trong file meta. Đội nào thiếu tướng so với kho thì ghi "thiếu: X". Bấm vào để mở trong Ghép đội.
7. **Profile** — tạo, vào, sửa kho, đổi passkey, đăng xuất, xoá.

**Chia sẻ:** link chứa toàn bộ một đội (hoặc một bộ đội hình), mã hoá gọn trong phần `#` của URL. Mở link là thấy, không cần profile.

## 11. Cách xây dựng

Các lựa chọn dưới đây là **quyết định của người viết thiết kế**; bạn có thể đổi.

- **Nền tảng:** Cloudflare Pages chứa web, Pages Functions làm API (`functions/api/`), D1 làm cơ sở dữ liệu. Migration SQL nằm trong `migrations/`. Chạy thử trên máy bằng `wrangler pages dev` với D1 cục bộ. Triển khai bằng `wrangler pages deploy`. Tên miền mặc định là `*.pages.dev`.
- **Giao diện:** Vite + TypeScript + React.
- **Bộ luật, chấm điểm và gợi ý là thư viện thuần TypeScript** (`src/engine/`), tách khỏi giao diện và API, có test bằng Vitest. Mỗi luật ở mục 6 và mỗi phần điểm ở mục 7 có test riêng. Thêm "test vàng":
  - Mọi đội T0 trong file meta, chấm theo kiểu chưa tính chiến pháp, phải được **≥80** điểm. Ví dụ tính tay đội Hội Vườn Đào: sức mạnh 40, vai trò 15/25 (thiếu Tank), gắn kết 20, khớp mẫu 5 → 80/90 → quy về 100 là ≈ 89.
  - Đội T0 phải được điểm cao hơn mọi đội T1 cùng phe.
  - Một đội cố tình sai binh chủng phải có Lỗi.
  - Bộ gợi ý: với một kho mẫu nhỏ, kết quả phải bằng kết quả thử hết mọi cách (brute force); không bao giờ trả về 2 đội trùng tướng.
  - Nếu sau này đổi trọng số trong config, các test này đảm bảo thứ hạng của meta không bị đảo.
- **API có test** bằng `@cloudflare/vitest-pool-workers`: tạo profile, trùng tên, sai passkey 5 lần thì bị khoá, hết khoá thì vào được, token hết hạn, sửa kho của người khác bị từ chối, id rác trong kho bị loại.
- **Script dữ liệu** (`scripts/`, chạy bằng Node): đọc docx, tải và tách sgmdtx, ghép tên, kiểm tra dữ liệu. Phần kiểm tra báo lỗi khi có id tham chiếu không tồn tại, trùng tên, hoặc thiếu trường bắt buộc. Kết quả ghi vào `data/`, sau đó được commit như mã nguồn.
- **Đổi id dữ liệu:** id tướng và chiến pháp là cố định, không đổi theo tên, vì kho của profile lưu theo id. Nếu phải đổi id thì cần một bảng đổi tên trong migration.
- **Cập nhật dữ liệu game:** người phụ trách sửa JSON (hoặc `names-override.json`), chạy script kiểm tra, rồi build và deploy lại.

Cấu trúc thư mục dự kiến:

```
team-builder/
  data/           generals.json, tactics.json, bonds.json, formations.json, lineups.json, config.json, names-override.json
  scripts/        import-docx, fetch-sgmdtx, build-names, validate-data
  src/engine/     rules, score, suggest (multi-team), share-link — thuần TS, có test
  src/ui/         các trang
  functions/api/  profile, login, me, inventory, team-sets
  migrations/     SQL cho D1
  wrangler.toml
  docs/specs/     tài liệu này
  README.md       cách chạy, triển khai, đặt lại passkey
```

## 12. Các cách làm đã cân nhắc

| Cách | Ưu | Nhược | Kết luận |
|---|---|---|---|
| **A. Tra cứu + kiểm tra luật** | Nhanh, chắc đúng | Không có điểm để so đội | Làm |
| **B. Chấm điểm theo tier list + độ phủ vai trò** | Dữ liệu sẵn trong file meta, dễ giải thích, liên minh tự chỉnh được | Là điểm "khớp meta", không phải sức mạnh thật | **Đã chọn** |
| C. Chấm điểm bằng chỉ số và % chiến pháp | Nghe "khoa học" hơn | Không có công thức chuẩn nên dễ ra số sai mà người dùng tin là đúng | Bỏ |
| D. Mô phỏng trận + hiệu chỉnh bằng chiến báo | Chính xác nhất về lâu dài | Rất tốn công, cần nhiều chiến báo | Để sau, ngoài phạm vi |
| E. Lấy dữ liệu từ file game | — | File bị mã hoá, có anti-cheat | Không làm |

Lưu profile:

| Cách | Ưu | Nhược | Kết luận |
|---|---|---|---|
| Chỉ lưu trong trình duyệt | Không cần máy chủ | Không vào được từ máy khác; passkey gần như vô nghĩa | Bỏ |
| Supabase | Có sẵn cơ sở dữ liệu và đăng nhập | Gói miễn phí tự tạm dừng sau 7 ngày không dùng; web và dữ liệu ở hai nơi | Bỏ |
| **Cloudflare Pages + Functions + D1** | Không tự tạm dừng; web và dữ liệu một chỗ; hạn mức miễn phí rộng | Phải tự viết phần passkey (nhỏ, có test) | **Đã chọn** (liên minh chọn) |

Nguồn dữ liệu: chọn **file meta làm nguồn chính và sgmdtx làm nguồn chi tiết**. Không dịch toàn bộ từ trang Trung vì tên và meta của bản VN phải theo liên minh.

## 13. Những gì để người xây dựng tự quyết

- Thiết kế hình ảnh, màu, bố cục cụ thể (miễn là dùng tốt trên điện thoại).
- Cách mã hoá link chia sẻ (miễn là link không quá dài để dán vào Zalo).
- Cách tách HTML của sgmdtx, cấu trúc cache.
- Cách dựng placeholder cho tướng chưa có ảnh (chữ cái đầu trên nền màu theo phe), kích thước ảnh hiển thị ở thẻ và trang chi tiết.
- Chi tiết thuật toán gợi ý nhiều đội, miễn là đạt các test ở mục 11 và chạy trong giới hạn thời gian.
- Cách đồng bộ kho giữa máy và server (lưu ngay khi đổi hay có nút "Lưu"), miễn là không mất dữ liệu khi mạng chập chờn.
