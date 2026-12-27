# team-builder

Công cụ build team cho **Tam Quốc: Mưu Định Thiên Hạ**, dùng trong nội bộ liên minh.
Là một **danh mục đội hình meta** tra cứu theo mùa (S1–S3): các đội meta và chiến pháp chia
theo mùa; mỗi đội có tướng + chiến pháp (kèm lựa chọn thay thế), cộng điểm và trận pháp.
Có trang "5 đội đồng thời" (bộ 5 đội ra trận) và bộ lọc theo kho tướng/chiến pháp của
profile ("ghép được / còn thiếu"). Không còn chấm điểm tự động hay engine gợi ý.

- **Dữ liệu:** có đội hình meta cho **S1, S2, S3** (chia theo mùa). S4+ và sự kiện là kế hoạch
  sau. Một số tướng/chiến pháp mới (S2/S3) hiện là **mục chờ rà** (chỉ có tên, chưa đủ chỉ
  số/hiệu ứng): **13 tướng** và **84 chiến pháp** — được đánh dấu "cần rà" trong giao diện.
  Xem mục "Cập nhật dữ liệu game".
- **Nền tảng:** Vite + React + TypeScript (web) · Cloudflare Pages Functions (`functions/api/`, API) ·
  Cloudflare D1 (cơ sở dữ liệu profile). Chạy trọn trên **gói miễn phí của Cloudflare**.
- Thiết kế hiện hành: `docs/specs/2026-12-22-meta-catalog-redesign.md`.
  (Bản cũ `docs/specs/2026-12-19-team-builder-design.md` mô tả engine chấm điểm đã bị bỏ.)

> **Lưu ý về tier:** mỗi đội meta mang một **tier** (T0, T0.5, …) lấy từ tier list cộng đồng
> (Kim Hạo). Tier chỉ để tham khảo tương đối, KHÔNG phải sức mạnh tuyệt đối trong game;
> ứng dụng không tự chấm điểm.

---

## Chạy trên máy (local)

Cần **Node.js ≥ 22** (yêu cầu của Wrangler 4). Kiểm tra bằng `node --version`.

```bash
npm install
```

### Chỉ giao diện (web tĩnh, không cần D1)

```bash
npm run dev        # Vite dev server — danh mục đội hình meta, KHÔNG có profile/API
```

Xem được toàn bộ danh mục đội hình meta, trừ profile và bộ lọc theo kho.

### Đầy đủ web + API + D1 cục bộ

```bash
npm run build          # build web ra ./dist
npm run db:migrate:local   # áp schema vào D1 CỤC BỘ (SQLite trong .wrangler/, không chạm cloud)
npm run dev:pages      # wrangler pages dev dist --d1=DB  (web + Functions + D1 cục bộ)
```

`db:migrate:local` chạy `wrangler d1 execute DB --local --file=migrations/0001_init.sql`.
Cờ `--local` bảo đảm chỉ ghi vào SQLite cục bộ trong `.wrangler/`, **không** đụng tài khoản
Cloudflare. Sau khi áp schema, `npm run dev:pages` cho phép tạo profile, lưu kho tướng/chiến pháp đang có và lọc "ghép được" trên danh mục meta.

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
   npm run deploy        # đưa lên dự án muudinh (muudinh.pages.dev)
   # (chạy `npm run build` trước nếu ./dist chưa mới nhất)
   ```
   Trang chính chạy ở https://muudinh.pages.dev (Pages project `muudinh`, nhánh production `team-builder`).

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

## Captcha khi tạo profile (Cloudflare Turnstile)

Captcha chỉ bật khi có **đủ hai khoá**; thiếu một thì tạo profile như bình thường.

1. Trong dashboard Cloudflare, mục **Turnstile**, tạo một widget cho tên miền của trang
   (vd `team-builder-61p.pages.dev`), chế độ **Managed**.
2. Dán **Site Key** (công khai) vào `TURNSTILE_SITE_KEY` trong `wrangler.toml`.
3. Nạp **Secret Key** (bí mật, không ghi vào repo) — lệnh sẽ hỏi giá trị, dán vào rồi Enter:
   ```powershell
   .\scripts\wrangler-run.ps1 pages secret put TURNSTILE_SECRET_KEY --project-name team-builder
   ```
4. Build rồi deploy lại. Sau đó mở tab "Tạo profile": phải thấy ô captcha.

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

Dữ liệu tướng / chiến pháp / đội hình sinh ra từ pipeline trong `scripts/` (nguồn → chuẩn hoá → kiểm tra).
Đội và bộ chiến pháp lấy từ Excel cẩm nang qua `scripts/extract_meta.py`; ảnh chân dung qua
`scripts/extract_images.py`.
Chạy lại khi có dữ liệu mới:

```bash
npm test   # smoke-data / validate-data test chạy trong đây
# và các script trong scripts/ (fetch → parse → merge → validate → apply-translations)
```

Xem `scripts/` cho từng bước (`fetch-sgmdtx.mjs`, `parse-sgmdtx.mjs`, `merge-sgmdtx.mjs`,
`validate-data.mjs`, `apply-translations.mjs`, …).

**Trạng thái:** đã có dữ liệu **S1–S3**; **S4+ và sự kiện** là bước sau. Một số tướng/chiến pháp
mới là **stub chờ rà** (chỉ có tên, chưa đủ chỉ số/hiệu ứng) — bổ sung dần khi có dữ liệu.
