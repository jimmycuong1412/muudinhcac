# Trang Thành viên — kế hoạch

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (làm trong phiên này, TDD).

**Goal:** Người đã đăng nhập xem được tướng, chiến pháp và đội meta ghép được của người khác (chỉ xem).

**Architecture:** Một API chỉ đọc `GET /api/members`; trang React ở `#/thanh-vien[/<id>]`,
phần đội dùng lại `MetaTeams` ở chế độ `readOnly`.

**Spec:** `docs/superpowers/specs/2026-12-28-members-view-design.md`

## Global Constraints

- Chỉ đọc: không thêm route ghi. Không trả PIN, hash, token, trạng thái khoá, cờ admin.
- Kho trao đổi theo chiều THIẾU (missing), như `/api/me/inventory`.
- Khác spec: bỏ `GET /api/members/:id`, danh sách đã kèm kho (số đếm tính ở client, khớp trang chi tiết).
- Không migration. Không commit, không deploy khi chưa được duyệt.

## Review Focus

- Khách gọi thẳng API → 401.
- Đường dẫn id lạ/đã xoá → "Không tìm thấy thành viên".
- Admin xem người khác: không có nút sửa dữ liệu game, không nhầm với kho của mình.
- Đăng xuất khi đang ở trang → hết thấy dữ liệu.

### Task 1: API

**Files:** `functions/api/members/index.ts`, test `functions/api/members.test.ts`.

**Produces:** `{ members: { id, name, isSelf, inventory: { generals: string[], tactics: string[] } }[] }`.

- [ ] Test (401, đúng kho, đúng tập khoá, chỉ có GET) → fail → viết route → pass.

### Task 2: Giao diện

**Files:** `src/ui/pages/Members.tsx` (+test), `src/ui/api.ts`, `src/ui/route.ts` (tab `members`,
`memberId`), `src/ui/Nav.tsx`, `src/App.tsx`, `src/ui/pages/MetaTeams.tsx` (`readOnly`), `src/ui/ui.css`.

- [ ] Test (khách, danh sách + tìm không dấu, "Chưa chỉnh kho", ba mục, readOnly, route, tab) → fail → viết → pass.

### Task 3: Kiểm tra và đưa lên

- [ ] Toàn bộ test, build, xem thử ở máy. Hỏi duyệt rồi deploy cả `muudinh` và `team-builder`.
