# Trang quản lý profile cho admin — kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (làm trong phiên này, TDD).

**Goal:** Admin xem danh sách profile, đặt lại PIN, mở khoá, xoá, cấp/gỡ admin ngay trên web.

**Architecture:** Cột `profiles.is_owner` đánh dấu tài khoản chủ. Route Pages Functions dưới
`/api/admin/profiles`, bọc bằng `adminRoute` sẵn có. Một trang React ở `#/tai-khoan/quan-ly`.

**Spec:** `docs/superpowers/specs/2026-12-27-admin-profiles-design.md`

## Global Constraints

- Không trả `pin_salt`, `pin_hash`, token; không log PIN.
- PIN đúng 4 chữ số (`isValidPin`).
- Tài khoản chủ: không xoá, gỡ quyền, đặt PIN được. Chính mình: cũng vậy.
- Không commit, không deploy, không chạy migration production khi chưa được duyệt.

## Review Focus

- Người không phải admin gọi thẳng API → 401/403, không đổi gì.
- Admin mới được cấp gọi thẳng API để gỡ quyền/xoá/đặt PIN tài khoản chủ → 403.
- Đặt PIN phải thu hồi mọi phiên và gỡ khoá.
- Id không tồn tại → 404; body hỏng → 400.

### Task 1: Migration và API

**Files:** `migrations/0004_owner.sql`, `functions/_lib/admin-profiles.ts`,
`functions/api/admin/profiles/{index.ts,[id]/index.ts,[id]/pin.ts,[id]/unlock.ts,[id]/admin.ts}`,
`functions/api/admin-profiles.test.ts`; sửa `functions/_lib/profile.ts` (`is_owner`).

**Produces:**
- `GET /api/admin/profiles` → `{ profiles: AdminProfile[] }` với
  `AdminProfile = { id, name, createdAt, updatedAt, generals, tactics, locked, isAdmin, isOwner, isSelf }`
- `POST :id/pin {pin}`, `POST :id/unlock`, `POST :id/admin {isAdmin}`, `DELETE :id` → `{ ok: true }`

- [ ] Viết test cho danh sách, từng thao tác, từng điều ở Review Focus; chạy, thấy fail.
- [ ] Viết migration, lib, route; chạy `vitest --project functions`, thấy pass.

### Task 2: Giao diện

**Files:** `src/ui/pages/AdminProfiles.tsx` (+ test), `src/ui/admin/admin-api.ts`,
`src/ui/route.ts` (view `manage` ↔ `quan-ly`), `src/ui/Nav.tsx` (`isAdmin`), `src/App.tsx`,
`src/ui/ui.css`.

- [ ] Test: menu chỉ có "Quản lý profile" khi là admin; route; danh sách + tìm không dấu;
  nút ẩn với chủ và chính mình; xoá chỉ bấm được khi gõ đúng tên; chạy, thấy fail.
- [ ] Viết trang, nối route/menu; chạy `vitest --project ui`, thấy pass.

### Task 3: Kiểm tra và đưa lên

- [ ] Chạy toàn bộ test, `npm run build`, xem thử ở máy (D1 local).
- [ ] Hỏi duyệt: migration 0004 production, rồi deploy.
