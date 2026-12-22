# Thiết kế: Giao diện admin sửa dữ liệu game (Phương án B — Bảng chuẩn hóa trong D1)

> Design doc cho người thực thi. Ngôn ngữ dữ liệu/giao diện: tiếng Việt.
> Ngày: 2026-12-22. Trạng thái: **chờ chủ dự án duyệt**.

## 0. Quyết định đã chốt (sau builder-check)

Builder-check (reviewer đọc thử) nêu 7 điểm; đã giải quyết như sau:

- **Lưu bản dở (tham chiếu tới id chưa tồn tại)** → **CHẶN, báo lỗi 422**. Không
  bao giờ để dữ liệu hỏng vào D1. (user chốt)
- **Xóa thực thể đang được đội/liên kết khác dùng** → **CHẶN, 422**, báo rõ chỗ
  đang dùng. Tránh làm sập trang. Áp dụng cho cả `DELETE`. (user chốt)
- **"Khách thấy ngay"** → **tức thì**: ETag/version tính theo `MAX(updated_at)` toàn
  6 bảng; admin ghi là version đổi ngay; không cache bản cũ. Khách reload thấy liền. (user chốt)
- **Validate khi ghi** (controller): mỗi `PUT`/`DELETE` nạp cả 6 bảng D1 + lineups/config
  tĩnh, ghép bản mới (hoặc bỏ bản xóa), chạy **full `loadGameData`**; hỏng → 422, không ghi.
  Đây là cách duy nhất bắt lỗi chéo-thực-thể; chi phí 1 lần đọc toàn bộ mỗi lần ghi
  (admin ghi hiếm, chấp nhận được). (call của controller)
- **Tập id hợp lệ cho `/api/me`** (gamedata.ts): cache trong Worker, invalidate theo
  version (cùng cơ chế ETag). Không query D1 mỗi request kho. (call của controller)
- **Ảnh cũ**: 51 ảnh tĩnh `public/img/generals/*.jpg` **giữ nguyên đường tĩnh**; chỉ
  ảnh **upload mới** đi R2 (`img/r2/<key>`). `GeneralAvatar`/`assetUrl` nhận cả hai
  scheme. Seed KHÔNG copy ảnh cũ sang R2. (call của controller)
- **Thứ tự upload ảnh**: `POST upload` trả `key` trước → admin `PUT` set `image=img/r2/<key>`.
  Nếu PUT lỗi, object R2 mồ côi (chấp nhận; dọn thủ công sau nếu cần). (call của controller)
- **Bootstrap `is_admin`**: KHÔNG set trong migration (profile `jimmy` có thể chưa tồn
  tại lúc migrate). Dùng **bước idempotent re-runnable**: 1 lệnh `wrangler d1 execute`
  (`UPDATE profiles SET is_admin=1 WHERE name_key='jimmy'`) chạy **sau khi** `jimmy` đã
  đăng nhập ít nhất 1 lần; controller hỏi user trước khi chạy. Nếu chạy sớm (no-op) thì
  chạy lại. (call của controller — tránh cờ admin "chết")
- **Frontend blast radius** (§6.6): controller sẽ **khảo sát engine/store/search có
  import `gameData` đồng bộ không** TRONG lúc viết plan, rồi tách bước cho đúng. Nếu
  engine đọc tĩnh thì phải luồng data qua đó, lớn hơn 3 bước — plan sẽ phản ánh. (call)

## 1. Ý định & lý do (intent / why)

Chủ liên minh (user, profile `jimmy`) muốn **tự sửa dữ liệu game ngay trên web**,
không phải sửa JSON rồi deploy lại. Phạm vi sửa (user đã chốt):

- **Đội meta (meta-teams)**: thêm/xóa đội, đổi tướng, chiến pháp, trận pháp, ghi chú.
- **Ghi chú + ảnh cho từng đội meta**.
- **Ảnh chân dung tướng** (19 tướng chưa có ảnh + thay ảnh cũ).
- **Thông tin tướng & chiến pháp**: tên, chỉ số, hiệu ứng… (điền nốt các stub còn trống).

Sửa là **mọi khách thấy ngay** (không có bản nháp). Lý do: dữ liệu game thay đổi
theo mùa/bản vá; chủ liên minh cần cập nhật nhanh mà không cần lập trình viên.

## 2. Goals / Non-goals / Anti-goals

**Goals**
- 1 admin cố định (profile `jimmy`) đăng nhập → sửa được 4 nhóm dữ liệu trên.
- Dữ liệu sống trong **D1** là **nguồn sự thật duy nhất**; web nạp 100% từ API.
- Ảnh lưu **R2**, khách tải **qua route của web** (`/img/r2/<key>`), không lộ bucket.
- Sửa xong lưu là khách reload thấy ngay.

**Non-goals**
- Nhiều admin, phân quyền chi tiết (chỉ 1 cờ `is_admin`).
- Lịch sử sửa / undo / khôi phục phiên bản.
- Bản nháp / xuất bản (khách thấy ngay — không có trạng thái nháp).
- Sửa `config`, `bonds`, `lineups`, `tiers` qua UI (giữ tĩnh; xem §9 Để lại cho builder).

**Anti-goals** (coi là thất bại dù "chạy được")
- Web trắng/vỡ với khách thường chỉ vì admin lưu một bản ghi hỏng.
- Lộ token/PIN, hoặc để khách thường ghi được dữ liệu game.
- Mất dữ liệu cũ khi migrate (117 đội, 143 chiến pháp, 72 tướng…).

## 3. Ràng buộc (constraints)

- **Nền tảng**: Cloudflare Pages + Pages Functions + D1 (binding `DB`) + **R2 (binding mới `IMAGES`)**. Không thêm dịch vụ ngoài.
- **Node ≥ 22** cho wrangler (deploy qua `scripts/deploy.ps1`, đã có).
- **Quy tắc deploy/tài nguyên**: trước **mỗi** lệnh tạo/đổi tài nguyên Cloudflare
  (tạo R2 bucket, thêm binding, chạy migration lên D1 production, `pages deploy`)
  controller **dừng hỏi user** rồi mới chạy. Không tự ý tạo tài nguyên.
- **Bí mật**: không đọc/in/commit giá trị `CLOUDFLARE_API_KEY`; `.env` vẫn gitignored.
- **Auth sẵn có** (giữ nguyên, không phá): profile tên + PIN 4 số (PBKDF2-SHA256),
  session 90 ngày, Bearer token, D1 chỉ lưu `SHA-256(token)`. Xem `functions/_lib/auth.ts`.
- **Chiều kho** (giữ nguyên): UI store giữ id **THIẾU**; D1 `profiles` lưu id **SỞ HỮU**;
  `api.ts` quy đổi. Admin KHÔNG đụng tới kho của profile.
- **Kiểm tra toàn vẹn**: `loadGameData` (src/engine/data.ts) hiện kiểm tham chiếu
  (selfTacticId, bondIds, generalId trong lineup…). Dữ liệu từ D1 phải qua đúng
  hàm này (hoặc tương đương) trước khi render, để một bản ghi hỏng bị bắt sớm.

## 4. Hiện trạng (để builder không phải dò lại)

- **Dữ liệu game** là JSON tĩnh trong `data/`, import ở **build time**:
  - `src/ui/data.ts` import 8 file JSON → `loadGameData(...)` → `gameData` (đồng bộ).
  - `functions/_lib/gamedata.ts` import `generals.json`, `tactics.json` → tập id hợp lệ.
  - `gameData` được dùng khắp nơi (Generals, Tactics, MetaTeams, 5-đội). **Đồng bộ.**
- **Số bản ghi**: generals 72, tactics 143, meta-teams 117, meta-team-sets 11,
  formations 8, bonds 34, lineups (ít).
- **Ảnh**: tĩnh trong `public/img/generals/` (51 file .jpg). `GeneralAvatar` hiện
  dùng placeholder SVG khi `image == null`.
- **Schema D1 hiện có** (`migrations/0001_init.sql`): bảng `profiles` (có
  `owned_generals/owned_tactics/team_sets` JSON) và `sessions`. **Chưa có cờ admin.**
- **Kiểu dữ liệu**: xem `src/engine/types.ts`. Lưu ý `MetaTeam.members[]` lồng
  `tactic1/tactic2` kiểu `TacticChoice` (có `alternateIds[]`) — cấu trúc lồng sâu.

## 5. Các phương án đã cân nhắc (approaches)

| | A: Lớp phủ JSON/D1 | **B: Bảng chuẩn hóa (CHỌN)** | C: KV/R2 blob |
|---|---|---|---|
| Nguồn sự thật | JSON nền + override D1 | **D1 là duy nhất** | file blob |
| Migrate dữ liệu cũ | gần như 0 | **1 lần, toàn bộ vào D1** | xuất ra blob |
| Khi D1 lỗi | vẫn chạy (JSON nền) | **báo lỗi + thử lại** | tùy |
| Về lâu dài | 2 nơi, phải trộn | **sạch, 1 nơi** | khó sửa từng phần |
| Khối lượng việc | ít | **nhiều nhất** | vừa |

**User chọn B** (sạch nhất, 1 nguồn sự thật). Đánh đổi đã chấp nhận: web **báo lỗi +
nút thử lại** nếu D1 lỗi/chưa migrate (không fallback JSON).

### 5b. Hình dạng bảng trong B (quyết định của controller)

Chuẩn hóa **đến mức thực thể**, KHÔNG tách tới từng thành viên đội/alternate:

- Mỗi nhóm = **một bảng** (`generals`, `tactics`, `meta_teams`, `meta_team_sets`,
  `formations`, `bonds`). Mỗi **bản ghi = 1 dòng**.
- Mỗi dòng có **cột thật đã index** cho các trường web **lọc/sắp/tra**:
  `id` (PK), và tùy bảng: `season`, `tier`, `faction`, `is_self_only`, `needs_review`,
  `sort_index`, `updated_at`.
- Phần còn lại (gồm cấu trúc lồng như `members[]`, `tactic1/2`, `stats`) để trong
  **một cột `data` kiểu JSON (TEXT)**.
- **Lý do** (ghi rõ để reviewer khỏi hỏi): tách quan hệ đầy đủ cho `MetaTeam.members`
  → `tactic1/tactic2` → `alternateIds[]` sẽ sinh ~8–10 bảng nối và lắp ráp phức tạp,
  rủi ro cao, không thêm giá trị vì web luôn dùng cả đối tượng. Đây **vẫn là B**:
  D1 là nguồn sự thật duy nhất, sửa được từng thực thể, không còn JSON nền.
  (Chuẩn hóa tới từng cột cho mọi trường lồng = **phương án bị loại** trong B.)

## 6. Thiết kế (the how đã quyết)

### 6.1 Schema D1 (migration mới `0002_gamedata.sql`)

- `ALTER TABLE profiles ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;`
- 6 bảng thực thể, cùng khuôn:
  ```
  CREATE TABLE generals (
    id TEXT PRIMARY KEY,
    season INTEGER, faction TEXT, needs_review INTEGER NOT NULL DEFAULT 0,
    sort_index INTEGER NOT NULL DEFAULT 0,
    data TEXT NOT NULL,            -- JSON của cả object General
    updated_at INTEGER NOT NULL
  );
  ```
  tương tự: `tactics` (thêm `is_self_only INTEGER`), `meta_teams` (thêm `tier TEXT`),
  `meta_team_sets`, `formations`, `bonds` (các cột lọc không cần thì bỏ).
- Index: mỗi bảng index trường hay lọc (`season`, `tier`, `faction`, `is_self_only`).
- **Đặt admin**: migration (hoặc bước thủ công 1 lần có hỏi user) set
  `is_admin = 1` cho profile `jimmy` theo `name_key`.

### 6.2 Migrate dữ liệu cũ vào D1

- Script `scripts/seed-gamedata.mjs`: đọc JSON trong `data/`, sinh file SQL
  `INSERT` (hoặc câu lệnh `wrangler d1 execute`) cho 6 bảng. Idempotent
  (`INSERT OR REPLACE`). Chạy **1 lần** lên D1 production (controller hỏi user trước).
- Sau seed: D1 có đủ 72+143+117+11+8+34 bản ghi. Kiểm đếm = đếm JSON gốc.

### 6.3 API đọc công khai

- `GET /api/gamedata` → đọc cả 6 bảng, trả object y khuôn mà `loadGameData` nhận
  (`{generals, tactics, bonds, formations, lineups, metaTeams, metaTeamSets, config}`).
  - `lineups`, `config` **vẫn lấy từ JSON tĩnh** (không sửa qua UI) — bundle như cũ,
    ghép vào response. Chỉ 6 nhóm trên lấy từ D1.
  - **ETag = version = `MAX(updated_at)` toàn 6 bảng** (xem §0: khách thấy ngay). Request
    gửi `If-None-Match` → nếu trùng trả 304 (nhẹ); admin ghi làm `updated_at` đổi → ETag
    đổi → lần reload sau của khách nhận bản mới tức thì. KHÔNG đặt `max-age` dài.
- `functions/_lib/gamedata.ts` đổi: tập id hợp lệ (cho kiểm kho profile) đọc từ D1
  thay vì JSON import (hoặc từ cùng nguồn `/api/gamedata`).

### 6.4 API ghi (chỉ admin)

- `requireAdmin(request, env)`: gọi `requireAuth` rồi chặn nếu `profile.is_admin !== 1`
  → 403. Thêm vào `functions/_lib/auth.ts`.
- `PUT /api/admin/gamedata/:kind/:id` — tạo/sửa 1 thực thể (kind ∈ generals, tactics,
  meta_teams, meta_team_sets, formations, bonds). Body = object đầy đủ. Server
  **validate** bằng `loadGameData` trên tập đã-trộn-bản-mới (bắt tham chiếu hỏng →
  422, không ghi). Ghi `INSERT OR REPLACE`, cập nhật `updated_at`, đổi ETag.
- `DELETE /api/admin/gamedata/:kind/:id` — xóa 1 thực thể. **Cũng chạy merged-validate**:
  bỏ bản ghi khỏi tập, chạy `loadGameData`; nếu còn đội/liên kết/lineup trỏ tới → **422**,
  báo chỗ đang dùng, KHÔNG xóa (xem §0).
- `POST /api/admin/upload` — nhận ảnh (multipart), kiểm kiểu/kích thước, lưu R2
  `IMAGES` với key `generals/<id>.<ext>` hoặc `teams/<id>.<ext>`, trả `{ key }`.
  Admin set `image` của tướng/đội = `img/r2/<key>`.

### 6.5 Ảnh qua R2

- Bucket R2 mới, binding `IMAGES` trong `wrangler.toml` (controller hỏi user, tạo bucket).
- Route công khai `GET /img/r2/:key` (Function) đọc object R2 trả về với
  `Content-Type` + cache dài. Không bật public bucket, không CORS.
- `GeneralAvatar` / ảnh đội dùng `image` như URL thường; `img/r2/...` đi qua route này.

### 6.6 Frontend chuyển sang nạp bất đồng bộ

- `src/ui/data.ts`: `gameData` **không còn đồng bộ**. Thêm `loadRemoteGameData()`
  fetch `/api/gamedata` → `loadGameData(...)`. App bọc bằng trạng thái
  **đang tải / lỗi (nút thử lại) / sẵn sàng**; chỉ render trang khi có data.
- Các trang nhận `gameData` qua context/prop thay vì import tĩnh. Giữ chữ ký component
  để **test hiện có vẫn truyền data trực tiếp** (ít sửa test nhất).
- **Rủi ro chính**: đây là phần đụng nhiều file nhất. Kế hoạch phải tách bước:
  (1) thêm context + loader, (2) chuyển từng trang, (3) mới bỏ import tĩnh.

### 6.7 Giao diện admin

- Khi profile đăng nhập có `is_admin` → App nhận biết (field từ `/api/me`), hiện
  **chế độ admin**: nút "Sửa" trên mỗi đội/tướng/chiến pháp; nút "Thêm đội".
- Form sửa (modal/panel): các trường theo kiểu `src/engine/types.ts`; ô **upload ảnh**
  cho tướng và đội. Lưu → gọi API ghi → reload `gameData`.
- Sửa tướng/chiến pháp: **cho sửa mọi trường** (tên, chỉ số, hiệu ứng…) để điền nốt
  stub. (Call của controller; user có thể thu hẹp.)
- `/api/me` trả thêm `isAdmin`.

## 7. Luồng bảo mật (tóm tắt)

- Khách: chỉ `GET /api/gamedata`, `GET /img/r2/:key` (đọc). Không ghi được.
- Admin: `requireAdmin` chặn mọi route `/api/admin/*`. Ghi được validate trước khi lưu.
- PIN/token: không đổi cơ chế; `is_admin` chỉ là cờ trên profile đã xác thực.

## 8. Thứ tự thực thi gợi ý (chi tiết để writing-plans chia task)

1. Migration `0002`: cột `is_admin` + 6 bảng + index. Test schema.
2. `requireAdmin` + `/api/me` trả `isAdmin`. Test auth.
3. Script seed + API `GET /api/gamedata` (D1 → object). Test đọc khớp JSON gốc.
4. Frontend: context + loader async + trạng thái tải/lỗi; chuyển các trang; bỏ import tĩnh.
5. R2: binding + `POST /api/admin/upload` + route `GET /img/r2/:key`. Test upload/đọc.
6. API ghi `PUT/DELETE /api/admin/gamedata/...` + validate. Test ghi/validate/403.
7. UI admin: cờ admin, nút Sửa, form + upload. Test render theo cờ admin.
8. Seed lên D1 production + deploy (từng bước, hỏi user trước mỗi lệnh tài nguyên).

## 9. Để lại cho người thực thi (builder)

- Khuôn SQL chính xác từng cột cho 6 bảng (lấy trường lọc từ §6.1; phần còn lại vào `data`).
- Chi tiết form admin từng loại (bố cục field) — bám `src/engine/types.ts`.
- Cách bọc trạng thái tải ở `App.tsx` (context vs prop drilling) — chọn ít phá test nhất.
- `config`, `bonds`, `lineups`, `tiers`, `image-map`: giữ tĩnh, KHÔNG sửa qua UI lần này.
- Giới hạn kiểu/kích thước ảnh upload (ví dụ ≤ 2MB, jpg/png/webp).
- Kiểm thử: giữ 145 test cũ xanh; thêm test cho auth admin, đọc/ghi gamedata, validate.
