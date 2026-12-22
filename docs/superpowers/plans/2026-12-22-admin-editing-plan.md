# Giao diện admin sửa dữ liệu game — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cho 1 admin (profile `jimmy`) sửa dữ liệu game (đội meta, tướng, chiến pháp, ghi chú, ảnh) ngay trên web; sửa là khách thấy ngay.

**Architecture:** Phương án B — chuyển 6 nhóm dữ liệu game từ JSON tĩnh vào D1 (mỗi bảng: cột lọc đã index + cột `data` JSON). Web nạp 100% từ `GET /api/gamedata` (bất đồng bộ, có trạng thái tải/lỗi). Ghi qua `/api/admin/*` chặn bằng cờ `is_admin`, validate full `loadGameData` trước khi lưu. Ảnh qua R2, phục vụ qua route web.

**Tech Stack:** Cloudflare Pages + Pages Functions + D1 + R2 (binding `IMAGES`), Vite + React + TypeScript, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-22-admin-editing-design.md`

## Global Constraints

- Node ≥ 22 cho wrangler; deploy qua `scripts/deploy.ps1` (đã có).
- KHÔNG đọc/in/commit giá trị `CLOUDFLARE_API_KEY`; `.env` gitignored.
- Trước MỖI lệnh tạo/đổi tài nguyên Cloudflare (tạo R2 bucket, chạy migration/seed lên D1 production, `pages deploy`): DỪNG, hỏi user, rồi mới chạy.
- Auth sẵn có giữ nguyên: profile tên+PIN 4 số (PBKDF2-SHA256), session 90 ngày, Bearer, D1 chỉ lưu `SHA-256(token)`.
- Chiều kho giữ nguyên: UI store = id THIẾU; D1 `profiles` = id SỞ HỮU; `api.ts` quy đổi. Admin KHÔNG đụng kho profile.
- Ngôn ngữ dữ liệu/giao diện: tiếng Việt. Thông báo lỗi tiếng Việt.
- Giữ 145 test cũ xanh. Mỗi task kết thúc typecheck sạch + test của task xanh.
- Validate khi ghi/xóa: nạp cả 6 bảng D1 + lineups/config tĩnh, ghép bản mới (hoặc bỏ bản xóa), chạy full `loadGameData`; hỏng → 422, KHÔNG ghi.
- "Khách thấy ngay": ETag = `MAX(updated_at)` toàn 6 bảng; không cache bản cũ (không `max-age` dài).
- Lưu/xóa bản làm hỏng tham chiếu → chặn 422. Xóa thứ đang được dùng → chặn 422, báo chỗ dùng.
- Ảnh cũ (51 file `public/img/generals/*.jpg`) giữ nguyên đường tĩnh; chỉ upload mới đi R2 (`img/r2/<key>`).

## Review Focus

- **Xóa phá tham chiếu làm sập trang công khai**: DELETE một general/tactic còn được meta_team/bond/lineup dùng phải bị chặn 422 — nếu lọt, `GET /api/gamedata` kế tiếp làm `loadGameData` ném và web trắng cho mọi khách. (Task 6)
- **Ghi bản vi phạm bất biến**: meta_team phải đúng 3 thành viên, meta_team_set đúng 5 đội; PUT vi phạm phải 422, không lưu. (Task 6)
- **Khách thường ghi được dữ liệu**: mọi route `/api/admin/*` không có session admin phải trả 401/403; cờ `is_admin` sai (0/null) không được qua. (Task 2, 6)
- **D1 lỗi/trống → web xử lý tử tế**: `GET /api/gamedata` lỗi hoặc rỗng → frontend hiện màn "không tải được + nút thử lại", KHÔNG trắng hay vỡ. (Task 3, 4)
- **Upload ảnh độc/hại**: `POST /api/admin/upload` phải chặn kiểu ngoài jpg/png/webp và vượt 2MB (413/415), chỉ admin. (Task 5)

---

## Task 1: Migration D1 — cờ admin + 6 bảng gamedata

**Files:**
- Create: `migrations/0002_gamedata.sql`
- Test: `functions/_lib/gamedata-schema.test.ts`

**Interfaces:**
- Produces: schema D1 có cột `profiles.is_admin INTEGER DEFAULT 0` và 6 bảng `generals`, `tactics`, `meta_teams`, `meta_team_sets`, `formations`, `bonds`. Mỗi bảng: `id TEXT PRIMARY KEY`, các cột lọc đã index, `data TEXT NOT NULL`, `updated_at INTEGER NOT NULL`.

- [ ] **Step 1: Viết test schema** (`gamedata-schema.test.ts`): áp dụng migrations qua helper test có sẵn (`functions/_lib/test-apply-migrations.ts`), rồi assert: `profiles` có cột `is_admin`; 6 bảng tồn tại với cột đúng (`PRAGMA table_info`); insert 1 dòng `generals` rồi đọc lại khớp.

- [ ] **Step 2: Chạy test, xác nhận FAIL** (chưa có 0002).
  Run: `npx vitest run functions/_lib/gamedata-schema.test.ts`. Expected: FAIL.

- [ ] **Step 3: Viết `migrations/0002_gamedata.sql`**
  - `ALTER TABLE profiles ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0;`
  - `generals(id PK, season INTEGER, faction TEXT, needs_review INTEGER DEFAULT 0, sort_index INTEGER DEFAULT 0, data TEXT NOT NULL, updated_at INTEGER NOT NULL)` + index `(season)`, `(faction)`.
  - `tactics(id PK, season INTEGER, is_self_only INTEGER DEFAULT 0, needs_review INTEGER DEFAULT 0, sort_index INTEGER DEFAULT 0, data TEXT NOT NULL, updated_at INTEGER NOT NULL)` + index `(season)`, `(is_self_only)`.
  - `meta_teams(id PK, season INTEGER, tier TEXT, needs_review INTEGER DEFAULT 0, sort_index INTEGER DEFAULT 0, data TEXT NOT NULL, updated_at INTEGER NOT NULL)` + index `(season)`, `(tier)`.
  - `meta_team_sets(id PK, season INTEGER, sort_index INTEGER DEFAULT 0, data TEXT NOT NULL, updated_at INTEGER NOT NULL)` + index `(season)`.
  - `formations(id PK, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`.
  - `bonds(id PK, data TEXT NOT NULL, updated_at INTEGER NOT NULL)`.

- [ ] **Step 4: Chạy test, xác nhận PASS.**
  Run: `npx vitest run functions/_lib/gamedata-schema.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit** — `feat(db): migration 0002 cờ is_admin + 6 bảng gamedata`.

---

## Task 2: Cờ admin trong auth + `/api/me` trả `isAdmin`

**Files:**
- Modify: `functions/_lib/auth.ts` (thêm `requireAdmin`), `functions/_lib/profile.ts` (ProfileRow có `is_admin`), `functions/api/me.ts`
- Test: `functions/_lib/profile.test.ts` hoặc `functions/api/api.test.ts` (thêm case)

**Interfaces:**
- Consumes: `requireAuth` (Task — đã có), `ProfileRow` (đã có).
- Produces: `requireAdmin(request, env, now?) → Promise<ProfileRow>` ném `UnauthorizedError` (→401) nếu chưa đăng nhập, ném `ForbiddenError` (→403) nếu `is_admin !== 1`. `GET /api/me` trả thêm `isAdmin: boolean`.

- [ ] **Step 1: Viết test**: (a) profile thường gọi route admin-gated → 403; (b) `GET /api/me` của profile thường trả `isAdmin:false`; (c) profile có `is_admin=1` → `isAdmin:true` và `requireAdmin` trả profile. Dùng khung test API sẵn có (tạo profile, set `is_admin` qua SQL trực tiếp trong test).

- [ ] **Step 2: Chạy test, xác nhận FAIL.**

- [ ] **Step 3: Cài đặt**
  - `ForbiddenError` + `requireAdmin` trong `functions/_lib/auth.ts`.
  - `ProfileRow` thêm `is_admin: number`; `findById`/SELECT lấy thêm cột.
  - `me.ts`: thêm `isAdmin: profile.is_admin === 1` vào response. Handler biến `ForbiddenError` → 403 (thêm vào `http.ts` nếu cần).

- [ ] **Step 4: Chạy test, xác nhận PASS.**

- [ ] **Step 5: Commit** — `feat(auth): requireAdmin + /api/me trả isAdmin`.

---

## Task 3: Seed script + `GET /api/gamedata` (D1 → object)

**Files:**
- Create: `scripts/seed-gamedata.mjs`, `functions/api/gamedata.ts`, `functions/_lib/gamedata-store.ts`
- Modify: `functions/_lib/gamedata.ts` (id sets từ store, cache theo version)
- Test: `functions/api/gamedata.test.ts`, `scripts/seed-gamedata.test.mjs`

**Interfaces:**
- Produces:
  - `readAllGameData(db) → Promise<RawGameData>` (`functions/_lib/gamedata-store.ts`) trả object `{generals, tactics, bonds, formations, metaTeams, metaTeamSets}` từ 6 bảng (parse cột `data`), KÈM `lineups`+`config` từ JSON tĩnh để khớp khuôn `loadGameData` nhận.
  - `gameDataVersion(db) → Promise<number>` = `MAX(updated_at)` toàn 6 bảng (0 nếu rỗng).
  - `GET /api/gamedata` → JSON object trên + header `ETag` = version; hỗ trợ `If-None-Match` → 304.
  - `scripts/seed-gamedata.mjs`: đọc `data/*.json`, in ra SQL `INSERT OR REPLACE` cho 6 bảng (idempotent). Cột lọc lấy từ object; `data` = JSON.stringify cả object; `updated_at` = mốc seed.

- [ ] **Step 1: Viết test** (`gamedata.test.ts`): seed vài bản ghi vào D1 test → `GET /api/gamedata` trả object có đủ 6 mảng + `lineups`/`config`; chạy `loadGameData(response)` KHÔNG ném. ETag đổi khi `updated_at` đổi. Request với `If-None-Match` khớp → 304. Test seed script (`seed-gamedata.test.mjs`): sinh SQL cho mọi bản ghi, không mất bản nào (đếm = đếm JSON gốc).

- [ ] **Step 2: Chạy test, xác nhận FAIL.**

- [ ] **Step 3: Cài đặt** `gamedata-store.ts`, `gamedata.ts` (endpoint), `seed-gamedata.mjs`. Sửa `functions/_lib/gamedata.ts`: `GENERAL_IDS`/`TACTIC_IDS` không còn từ JSON import mà từ `readAllGameData` + cache theo `gameDataVersion` (chỉ nạp lại khi version đổi).

- [ ] **Step 4: Chạy test, xác nhận PASS.**

- [ ] **Step 5: Commit** — `feat(api): GET /api/gamedata từ D1 + seed script`.

---

## Task 4: Frontend nạp gamedata bất đồng bộ (tải/lỗi/sẵn sàng)

**Files:**
- Create: `src/ui/GameDataContext.tsx` (context + provider + hook `useGameData`), `src/ui/data-remote.ts` (`fetchGameData()`)
- Modify: `src/App.tsx` (bọc loader), `src/ui/data.ts` (giữ `loadGameData` re-export; bỏ vai trò nguồn runtime), 7 trang: `Generals.tsx`, `GeneralDetail.tsx`, `Tactics.tsx`, `TacticDetail.tsx`, `MetaTeams.tsx`, `MetaTeamSets.tsx`, `Profile.tsx`
- Test: `src/ui/GameDataContext.test.tsx`, cập nhật test trang nếu cần

**Interfaces:**
- Consumes: `GET /api/gamedata` (Task 3), `loadGameData` (engine, đã có).
- Produces: `useGameData(): GameData` (ném nếu dùng ngoài provider). `App` hiện 3 trạng thái: đang tải (spinner nhẹ), lỗi (thông báo + nút "Thử lại"), sẵn sàng (render như cũ). Các trang lấy `gameData` qua `useGameData()` thay vì import tĩnh; GIỮ prop tùy chọn (`generals?`, `gameData?`...) để test cũ truyền trực tiếp vẫn chạy.

- [ ] **Step 1: Viết test** (`GameDataContext.test.tsx`): mock `fetchGameData` → (a) pending: hiện "Đang tải"; (b) reject: hiện "Thử lại", bấm → gọi lại fetch; (c) resolve: render children với data. Cập nhật các test trang để bọc trong provider HOẶC truyền prop trực tiếp (giữ khuôn cũ — ưu tiên prop trực tiếp để ít sửa).

- [ ] **Step 2: Chạy test, xác nhận FAIL.**

- [ ] **Step 3: Cài đặt** context + provider + `fetchGameData()` (fetch, `loadGameData`, fallback KHÔNG — lỗi thì báo). Bọc `App` bằng provider. Chuyển 7 trang sang `useGameData()` với prop override. `findGeneral`/`findTactic` nhận `GameData` làm tham số (App truyền từ context).

- [ ] **Step 4: Chạy test, xác nhận PASS + full suite xanh.**
  Run: `npx vitest run`. Expected: tất cả PASS.

- [ ] **Step 5: Commit** — `feat(ui): nạp gamedata bất đồng bộ + trạng thái tải/lỗi`.

---

## Task 5: R2 — binding + upload + route phục vụ ảnh

**Files:**
- Modify: `wrangler.toml` (binding `IMAGES`)
- Create: `functions/api/admin/upload.ts`, `functions/api/img/r2/[[key]].ts` (hoặc theo routing Pages Functions), `functions/_lib/images.ts`
- Modify: `src/ui/assets.ts` / `GeneralAvatar.tsx` (nhận `img/r2/...`)
- Test: `functions/api/upload.test.ts`

**Interfaces:**
- Consumes: `requireAdmin` (Task 2), binding `IMAGES: R2Bucket`.
- Produces:
  - `POST /api/admin/upload` (multipart, chỉ admin): kiểm kiểu ∈ {jpg,png,webp} (→415 nếu sai), ≤2MB (→413 nếu vượt), lưu R2 key `generals/<id>.<ext>` hoặc `teams/<id>.<ext>`, trả `{ key, url: "img/r2/<key>" }`.
  - `GET /img/r2/:key` (công khai): đọc object R2, trả với `Content-Type` + cache dài; 404 nếu không có.
  - `assetUrl`/`GeneralAvatar`: `img/r2/...` → đường dẫn site (qua route trên); `img/generals/...` → tĩnh như cũ.

- [ ] **Step 1: Viết test** (`upload.test.ts`, mock R2 binding): (a) không admin → 403; (b) admin + file hợp lệ → 200, object nằm trong R2 với key đúng; (c) file > 2MB → 413; (d) kiểu lạ (gif) → 415; (e) `GET /img/r2/:key` trả đúng bytes + content-type, key không có → 404.

- [ ] **Step 2: Chạy test, xác nhận FAIL.**

- [ ] **Step 3: Cài đặt** `images.ts` (helper kiểm/kiểu/kích thước), `upload.ts`, route `img/r2`. Thêm binding `IMAGES` vào `wrangler.toml` (chỉ cấu hình — việc TẠO bucket là bước deploy, hỏi user ở Task 8). Sửa `assets.ts`/`GeneralAvatar`.

- [ ] **Step 4: Chạy test, xác nhận PASS.**

- [ ] **Step 5: Commit** — `feat(api): R2 upload ảnh + route /img/r2`.

---

## Task 6: API ghi admin — PUT/DELETE + validate

**Files:**
- Create: `functions/api/admin/gamedata/[kind]/[id].ts` (PUT + DELETE), `functions/_lib/gamedata-write.ts`
- Modify: `functions/_lib/gamedata-store.ts` (upsert/delete 1 thực thể)
- Test: `functions/api/admin-gamedata.test.ts`

**Interfaces:**
- Consumes: `requireAdmin` (Task 2), `readAllGameData`/`gameDataVersion` (Task 3), `loadGameData` (engine).
- Produces:
  - `PUT /api/admin/gamedata/:kind/:id` (chỉ admin; `kind` ∈ generals|tactics|meta_teams|meta_team_sets|formations|bonds): body = object đầy đủ. Validate: nạp cả 6 bảng + lineups/config, ghép bản mới, chạy `loadGameData`; ném → **422** với thông báo lỗi, KHÔNG ghi. Hợp lệ → `INSERT OR REPLACE`, `updated_at = now`. Trả object đã lưu.
  - `DELETE /api/admin/gamedata/:kind/:id`: nạp tập, BỎ bản ghi, chạy `loadGameData`; nếu còn tham chiếu (bond/meta_team/lineup/selfTacticId) → **422** báo chỗ dùng, KHÔNG xóa. Hợp lệ → xóa.
  - `upsertEntity(db, kind, id, obj)` / `deleteEntity(db, kind, id)` trong store.

- [ ] **Step 1: Viết test** (`admin-gamedata.test.ts`): (a) không admin → 403; (b) PUT general hợp lệ → lưu, đọc lại khớp, version tăng; (c) PUT meta_team 2 thành viên → 422 (vi phạm "đúng 3"); (d) PUT general trỏ `selfTacticId` không tồn tại và `needsReview=false` → 422; (e) DELETE tactic đang được meta_team dùng → 422; (f) DELETE general stub không ai dùng → OK.

- [ ] **Step 2: Chạy test, xác nhận FAIL.**

- [ ] **Step 3: Cài đặt** `gamedata-write.ts` (validate-merge), store upsert/delete, endpoint PUT/DELETE, map lỗi → 422.

- [ ] **Step 4: Chạy test, xác nhận PASS.**

- [ ] **Step 5: Commit** — `feat(api): PUT/DELETE admin gamedata + validate`.

---

## Task 7: Giao diện admin — cờ, nút Sửa, form + upload

**Files:**
- Create: `src/ui/admin/AdminEditModal.tsx`, `src/ui/admin/useAdmin.ts`, `src/ui/admin/admin-api.ts`
- Modify: `src/ui/store.ts` (giữ `isAdmin` trong profile snapshot), `src/ui/api.ts` (gọi `/api/me` lấy `isAdmin`; hàm PUT/DELETE/upload), các trang hiện nút "Sửa" khi admin (`MetaTeams.tsx`, `Generals.tsx`/`GeneralDetail.tsx`, `Tactics.tsx`/`TacticDetail.tsx`), `MetaTeams.tsx` thêm nút "Thêm đội"
- Test: `src/ui/admin/AdminEditModal.test.tsx`, cập nhật trang

**Interfaces:**
- Consumes: `useGameData` (Task 4), `isAdmin` từ `/api/me` (Task 2), admin API PUT/DELETE/upload (Task 5, 6).
- Produces: khi `isAdmin` → mỗi đội/tướng/chiến pháp hiện nút "Sửa" (+ "Thêm đội" trên trang meta). Modal sửa: trường theo `src/engine/types.ts` (sửa mọi trường), ô upload ảnh cho tướng/đội. Lưu → gọi API → reload gamedata (fetch lại context). Khách thường KHÔNG thấy nút nào.

- [ ] **Step 1: Viết test** (`AdminEditModal.test.tsx`): (a) `isAdmin=false` → không có nút "Sửa"; (b) `isAdmin=true` → có nút; mở modal, đổi 1 trường, bấm Lưu → gọi admin PUT với body đúng; (c) lưu lỗi 422 → hiện thông báo lỗi máy chủ (tái dùng cơ chế ApiError đã có), không đóng modal.

- [ ] **Step 2: Chạy test, xác nhận FAIL.**

- [ ] **Step 3: Cài đặt** `admin-api.ts` (PUT/DELETE/upload qua fetch + Bearer), `useAdmin`, `AdminEditModal`, gắn nút vào các trang (chỉ hiện khi admin), reload gamedata sau khi lưu.

- [ ] **Step 4: Chạy test, xác nhận PASS + full suite xanh.**

- [ ] **Step 5: Commit** — `feat(ui): giao diện admin sửa + upload`.

---

## Task 8: Triển khai — seed D1, tạo R2, đặt admin, deploy

**Files:** (không sửa code; thao tác hạ tầng — mỗi lệnh tài nguyên HỎI USER trước)

- [ ] **Step 1:** Chạy migration `0002` lên D1 production (hỏi user) — theo quy ước dự án: `npx wrangler d1 execute team-builder --remote --file=migrations/0002_gamedata.sql` (Node 22). (Dự án KHÔNG dùng `d1 migrations apply`; mỗi file chạy bằng `d1 execute --file`.)
- [ ] **Step 2:** Tạo R2 bucket (hỏi user) — `wrangler r2 bucket create <tên>`; xác nhận binding `IMAGES` trong `wrangler.toml` trỏ đúng.
- [ ] **Step 3:** Seed dữ liệu vào D1 production (hỏi user): sinh SQL bằng `scripts/seed-gamedata.mjs`, chạy `wrangler d1 execute team-builder --file=...`. Kiểm đếm bản ghi = đếm JSON gốc.
- [ ] **Step 4:** Build + deploy (hỏi user) — `& .\scripts\deploy.ps1`.
- [ ] **Step 5:** Đặt admin (hỏi user, SAU khi `jimmy` đã đăng nhập ít nhất 1 lần trên bản mới) — `wrangler d1 execute team-builder --command "UPDATE profiles SET is_admin=1 WHERE name_key='jimmy'"`; idempotent, chạy lại nếu no-op.
- [ ] **Step 6:** Kiểm tra trên production: khách thấy dữ liệu từ D1; `jimmy` thấy nút Sửa; sửa thử 1 đội → khách reload thấy ngay; upload 1 ảnh → hiển thị qua `/img/r2/...`.

---

## Ghi chú thực thi

- Thứ tự Task 1→7 có phụ thuộc: 2 cần 1; 3 cần 1; 4 cần 3; 6 cần 3; 7 cần 2+4+5+6. Task 5 độc lập sau 2.
- Task 8 chạy CUỐI, sau khi mọi code xanh; mỗi bước hạ tầng hỏi user.
- `config`, `bonds`-qua-UI, `lineups`, `tiers`, `image-map`: KHÔNG sửa qua UI lần này (bonds vẫn vào D1 để validate tham chiếu, nhưng không có form sửa).
