# team-builder

Công cụ build team cho **Tam Quốc: Mưu Định Thiên Hạ**, dùng trong nội bộ liên minh.
Chọn tướng + chiến pháp, kiểm tra luật đội hình, chấm điểm theo tier list cộng đồng,
và gợi ý 1–5 đội ra trận cùng lúc từ kho bạn sở hữu.

- **Dữ liệu:** hiện có **mùa S1**. **Dữ liệu S2 đang chờ** (cùng với tên chiến pháp /
  thuật ngữ tiếng Việt và danh sách tướng S2 — xem mục "Cập nhật dữ liệu game").
- **Nền tảng:** Vite + React + TypeScript (web) · Cloudflare Pages Functions (`functions/api/`, API) ·
  Cloudflare D1 (cơ sở dữ liệu profile). Chạy trọn trên **gói miễn phí của Cloudflare**.
- Thiết kế chi tiết: `docs/specs/2026-12-19-team-builder-design.md`.

> **Lưu ý về điểm số:** điểm chỉ phản ánh **tier list theo meta cộng đồng**, KHÔNG phải
> sức mạnh thật trong game. Dùng để tham khảo tương đối, không phải con số tuyệt đối.

---

## Chạy trên máy (local)

Cần **Node.js ≥ 22** (yêu cầu của Wrangler 4). Kiểm tra bằng `node --version`.

```bash
npm install
```

### Chỉ giao diện (web tĩnh, không cần D1)

```bash
npm run dev        # Vite dev server — giao diện + dữ liệu game, KHÔNG có profile/API
```

Dùng được mọi thứ trừ profile và lọc theo kho (đội đã lưu nằm trong trình duyệt).

### Đầy đủ web + API + D1 cục bộ

```bash
npm run build          # build web ra ./dist
npm run db:migrate:local   # áp schema vào D1 CỤC BỘ (SQLite trong .wrangler/, không chạm cloud)
npm run dev:pages      # wrangler pages dev dist --d1=DB  (web + Functions + D1 cục bộ)
```

`db:migrate:local` chạy `wrangler d1 execute DB --local --file=migrations/0001_init.sql`.
Cờ `--local` bảo đảm chỉ ghi vào SQLite cục bộ trong `.wrangler/`, **không** đụng tài khoản
Cloudflare. Sau khi áp schema, `npm run dev:pages` cho phép tạo profile, lưu kho và xem gợi ý.

---

## Kiểm tra

```bash
npm test        # vitest run — toàn bộ test (web + Functions + scripts dữ liệu)
npm run build   # tsc --noEmit (web + functions) rồi vite build
```

---

## Triển khai lên Cloudflare — **các bước CHỦ LIÊN MINH tự chạy**

Những lệnh dưới đây **mutate tài khoản Cloudflare thật**, nên chủ liên minh tự chạy và
tự xác nhận từng lệnh. Cần Node.js ≥ 22.

1. **Đặt thông tin xác thực Cloudflare.** File `.env` (ở gốc repo, **đã** nằm trong `.gitignore`,
   **không** commit) chứa sẵn `CLOUDFLARE_API_KEY` và `CLOUDFLARE_EMAIL`. Nạp chúng vào môi
   trường trước khi chạy wrangler, ví dụ (bash):
   ```bash
   export CLOUDFLARE_API_KEY=... CLOUDFLARE_EMAIL=...   # lấy giá trị từ .env, đừng in ra log
   ```
   (Hoặc dùng `wrangler login` theo trình duyệt nếu muốn.)

2. **Tạo D1 và dán `database_id`:**
   ```bash
   npx wrangler d1 create team-builder
   ```
   Lệnh in ra một `database_id`. Mở `wrangler.toml` và thay
   `database_id = "<your-d1-database-id>"` bằng id thật đó.

3. **Áp schema lên D1 THẬT (remote):**
   ```bash
   npx wrangler d1 execute team-builder --remote --file=migrations/0001_init.sql
   ```

4. **Deploy web + Functions:**
   ```bash
   npm run deploy        # = npx wrangler pages deploy dist
   # (chạy `npm run build` trước nếu ./dist chưa mới nhất)
   ```
   Lần đầu Wrangler sẽ hỏi tạo Pages project `team-builder` — xác nhận. Trang chạy ở `*.pages.dev`.

---

## Bảo mật khi triển khai

Passkey 4 số chỉ là **khoá nhẹ** (10.000 tổ hợp). Ứng dụng đã có: băm PBKDF2-SHA256
100.000 vòng (salt 16 byte riêng từng profile), khoá profile 15 phút sau 5 lần sai (áp
cho cả `POST /api/login` và `POST /api/me/pin`), so sánh băm theo thời gian không đổi, và
chỉ lưu SHA-256 của token phiên. Passkey không bao giờ nằm trong URL hay log; chạy HTTPS.

**Nên bật thêm (khuyến nghị):** một **Cloudflare rate-limiting rule** (gói miễn phí có 1
luật) cho `POST /api/login` và `POST /api/me/pin` để chặn dò passkey ở tầng biên, phòng khi
nhiều request song song cố vượt cơ chế khoá 5-lần. Bật trong dashboard Cloudflare →
Security → WAF → Rate limiting rules, nhắm vào hai đường dẫn đó.

---

## Đặt lại passkey (quên mã) — chủ liên minh làm

Không có khôi phục tự động. Passkey băm bằng PBKDF2 nên **không thể đọc ngược**; cách đặt
lại đơn giản và trung thực nhất là **xoá profile** để người dùng tự tạo lại (tên, kho và
đội đã lưu sẽ mất — họ dựng lại từ đầu).

`name_key` là tên đã chuẩn hoá: **chữ thường, bỏ dấu, `đ`→`d`** (ví dụ tên hiển thị
`JimmyĐ` → `name_key` = `jimmyd`). Trong các câu lệnh dưới, **thay `jimmyd` bằng `name_key`
thật của người dùng** (chuẩn hoá tên hiển thị của họ theo đúng quy tắc trên).

**Xoá profile (khuyến nghị):** `ON DELETE CASCADE` sẽ xoá luôn mọi phiên của profile.
```bash
npx wrangler d1 execute team-builder --remote \
  --command "DELETE FROM profiles WHERE name_key = 'jimmyd';"
```

**Chỉ gỡ khoá 15-phút** (profile vẫn còn, dùng khi người dùng bị khoá chứ không quên mã):
```bash
npx wrangler d1 execute team-builder --remote \
  --command "UPDATE profiles SET failed_count = 0, locked_until = NULL WHERE name_key = 'jimmyd';"
```

> Không có cách đặt một passkey "đã biết" bằng SQL thuần, vì `pin_hash`/`pin_salt` là
> PBKDF2 (phải tính bằng WebCrypto của Workers, không làm trong D1). Vì vậy cách chuẩn khi
> **quên mã** là xoá profile để tạo lại. Thử trước bằng `--local` để chắc tên/`name_key` đúng.

---

## Cập nhật dữ liệu game

Dữ liệu tướng / chiến pháp sinh ra từ pipeline trong `scripts/` (nguồn → chuẩn hoá → kiểm tra).
Chạy lại khi có dữ liệu mới:

```bash
npm test   # smoke-data / validate-data test chạy trong đây
# và các script trong scripts/ (fetch → parse → merge → validate → apply-translations)
```

Xem `scripts/` cho từng bước (`fetch-sgmdtx.mjs`, `parse-sgmdtx.mjs`, `merge-sgmdtx.mjs`,
`validate-data.mjs`, `apply-translations.mjs`, …).

**Đang chờ liên minh duyệt:** tên chiến pháp / thuật ngữ tiếng Việt và danh sách **tướng S2**.
Hiện chỉ có dữ liệu **S1**; thêm S2 khi liên minh chốt.
