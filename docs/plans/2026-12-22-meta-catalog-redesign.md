# Danh mục đội hình META theo mùa — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chuyển website từ công cụ tự chấm điểm/gợi ý sang **danh mục đội hình meta theo mùa (S1–S3)** trích từ file Excel của Kim Hạo, giữ bộ lọc profile, cập nhật ảnh từ Excel, và gỡ engine chấm điểm cũ.

**Architecture:** Thêm thực thể `MetaTeam` + `MetaTeamSet` (dữ liệu tĩnh build từ Excel bằng script trích xuất). Trang "Đội hình meta" + "5 đội đồng thời" thay cho Builder/Suggest/Compare. Profile/passkey/D1/auth giữ nguyên. Engine chấm điểm (score/suggest/teamset/rules) bị gỡ.

**Tech Stack:** Vite + React + TS; Python (openpyxl) cho script trích xuất; Vitest; Cloudflare Pages + Functions + D1 (giữ).

**Spec:** `docs/specs/2026-12-22-meta-catalog-redesign.md`

## Global Constraints

- Phạm vi dữ liệu: **S1, S2, S3** (28 + 44 + 45 đội + các bộ "5 đội đồng thời"). Schema mở để thêm mùa sau.
- `Season = 1 | 2 | 3`.
- Tier giữ **nguyên chuỗi nguồn** (T0, T0.3, T0.5, T0.8, T1, T1.2, T1.5…) — kiểu `string`, không ép enum cũ.
- Tên tiếng Việt **đúng nguồn Excel**; không bịa. Ô/tên không map được id → `needsReview: true` + vào `data/reconcile-report.json`.
- Ô "A / B": tách primary + alternates; lọc profile tính "có" nếu **primary HOẶC alternate** thuộc kho.
- Ảnh chỉ từ Excel; map sai thà để trống (placeholder) còn hơn gán nhầm.
- Node ≥ 22 cho wrangler. Engine TS còn giữ phải thuần (không React/DOM/fetch).
- An ninh: không đọc/giải mã file game; `.env` (CLOUDFLARE_API_KEY/EMAIL) không đọc/log/commit, chỉ qua biến môi trường.
- Giữ D1 schema (profiles/sessions) + auth; **không** migration mới ở đợt này.
- Polarity kho giữ nguyên: `inventory`/`inventoryTactics` = id **THIẾU**; D1 lưu OWNED.
- Mỗi task kết thúc: `npx vitest run` liên quan xanh, `npm run typecheck` sạch.

## Review Focus

1. Parser lệch băng khi đội có ô trống → test S1=28, S2=44, S3=45 đội (Task 2/3).
2. Tách ô "A / B" sai khi tên có ký tự lạ → test ô đã biết (Task 2).
3. Map tên→id sai (tên nhiều dòng "Từ Thịnh\nChu Thái", đồng âm) → phải vào reconcile-report, không map bừa (Task 4).
4. Anchor ảnh lệch → verify (row,col) khớp ô "Võ tướng"; thiếu ảnh → placeholder (Task 5).
5. Lọc profile tính sai khi tactic có alternate → "có" nếu primary HOẶC alternate thuộc kho (Task 7).

---

## File Structure

- `scripts/extract_meta.py` — trích xuất Excel → JSON (teams, sets, stubs, image-map, reconcile-report).
- `scripts/extract_meta_test.py` — test parser trên S1/S2/S3 (số đội + vài giá trị chốt).
- `data/meta-teams.json`, `data/meta-team-sets.json`, `data/reconcile-report.json` — dữ liệu sinh ra.
- `data/generals.json`, `data/tactics.json`, `data/formations.json` — bổ sung stub mùa 2/3.
- `public/img/generals/*`, `public/img/formations/*` — ảnh trích từ Excel.
- `src/engine/types.ts` — thêm `MetaTeam`, `MetaTeamSet`, `Season` mở rộng; gỡ kiểu engine cũ không dùng.
- `src/engine/data.ts` — nạp meta-teams/sets vào `GameData`.
- `src/ui/pages/MetaTeams.tsx` (+ test) — trang danh mục đội meta (thay `Lineups`).
- `src/ui/pages/MetaTeamSets.tsx` (+ test) — trang 5 đội đồng thời.
- `src/App.tsx`, `src/ui/Nav.tsx` — route + nav mới; gỡ route engine cũ.
- Gỡ: `score.ts`, `suggest.ts`, `teamset.ts`, `rules.ts`, `suggest.worker.ts`, `Builder.tsx`, `TeamSet.tsx`, `Compare.tsx`, `Lineups.tsx` + test tương ứng (Task 8).

---

### Task 1: Kiểu dữ liệu `MetaTeam` / `MetaTeamSet` + mở rộng `Season`

**Files:**
- Modify: `src/engine/types.ts`
- Test: `src/engine/data.test.ts` (hoặc test kiểu nhỏ)

**Interfaces:**
- Produces: `Season = 1|2|3`; `TacticChoice`, `FormationChoice`, `MetaTeamMember`, `MetaTeam`, `MetaTeamSet` (đúng §3.1 spec); `GameData` thêm `metaTeams: MetaTeam[]`, `metaTeamSets: MetaTeamSet[]`.
- `tier` kiểu `string` (không enum).

- [ ] **Step 1:** Viết test khẳng định một object `MetaTeam` hợp lệ (3 members, tier "T0.3") biên dịch và có đủ field; `Season` nhận 3.
- [ ] **Step 2:** Chạy test → fail (kiểu chưa có).
- [ ] **Step 3:** Thêm các interface vào `types.ts`; mở rộng `Season`; thêm field vào `GameData`. Giữ các kiểu engine cũ **tạm thời** (Task 8 mới gỡ) để không vỡ build giữa chừng.
- [ ] **Step 4:** `npm run typecheck` + test xanh.
- [ ] **Step 5:** Commit.

### Task 2: Script trích xuất — đội hình S1 (parser lõi)

**Files:**
- Create: `scripts/extract_meta.py`, `scripts/extract_meta_test.py`

**Interfaces:**
- Produces: hàm `parse_season_sheet(ws) -> list[dict]` trả về đội theo schema `MetaTeam` (chưa map id — để Task 4). Layout: 3 đội/băng (cột A–D/F–I/K–N), header khớp `^\s*\d+\s*\|\s*(.+?)\s*\[(T[^\]]+)\]`, đọc nhãn "Võ tướng/Trận pháp/Chiến pháp 1/Chiến pháp 2/Cộng điểm/Thao lược/Binh chủng/Đặc tính/Ghi chú" đến header kế.
- Tách ô "A / B" → `{primaryVi, alternatesVi}`. Tên nhiều dòng "X\nY" → giữ cả hai (member phụ ghi chú), lấy dòng đầu làm tên chính.

- [ ] **Step 1:** Test: `parse_season_sheet` trên sheet "S1 • Đội hình" trả **28** đội; đội index 1 = tên "Chu Du Bạo Pháp", tier "T0", formation primary "Hình Quạt", 3 tướng ["Tào Tháo","Tuân Úc","Chu Du"], tactic1[0].primaryVi="Né Tránh Nhuệ Khí", tactic1[2].primaryVi/alternatesVi tách đúng từ "Hiền Tài Phò Tá / Trù Hoạch".
- [ ] **Step 2:** Chạy → fail (chưa có script).
- [ ] **Step 3:** Viết parser lõi theo layout đã kiểm (dò nhãn, không offset cứng). `PYTHONIOENCODING=utf-8`.
- [ ] **Step 4:** Chạy test → pass.
- [ ] **Step 5:** Commit.

### Task 3: Trích xuất S2, S3 + bộ "5 đội đồng thời"

**Files:**
- Modify: `scripts/extract_meta.py`, `scripts/extract_meta_test.py`

**Interfaces:**
- Consumes: `parse_season_sheet` (Task 2).
- Produces: `parse_team_sets(ws) -> list[MetaTeamSet]` cho các băng "Đội 1..5"; S2/S3 có thêm Thao lược/Binh chủng/Đặc tính/Ghi chú (parser Task 2 đã dò theo nhãn nên bắt được).

- [ ] **Step 1:** Test: S2 = **44** đội, S3 = **45** đội; S2 đội 01 "Kỵ Thảo Nguyên" T0, binh chủng member0 "Trọng Thuẫn", thao lược member0 chứa "《Binh Giáo》", ghi chú đội khác rỗng. Bộ đồng thời: S1 có **3** bộ (Lữ Bố/Cổ điển/Huyền Lương), mỗi bộ 5 đội.
- [ ] **Step 2:** Chạy → fail.
- [ ] **Step 3:** Mở rộng parser cho các nhãn phụ; viết `parse_team_sets`; đối chiếu số đội với sheet "Tra cứu • Kim Hạo" (log cảnh báo nếu lệch).
- [ ] **Step 4:** Test xanh.
- [ ] **Step 5:** Commit.

### Task 4: Reconcile tên → id + sinh stub + ghi JSON dữ liệu

**Files:**
- Modify: `scripts/extract_meta.py`, `scripts/extract_meta_test.py`
- Tạo (sinh ra): `data/meta-teams.json`, `data/meta-team-sets.json`, `data/reconcile-report.json`; cập nhật `data/generals.json`, `data/tactics.json`, `data/formations.json`.

**Interfaces:**
- Consumes: parser Task 2/3, `generals.json`+`names-override.json`, `tactics.json`, `formations.json`.
- Produces: map `generalId`/`tacticId`/`formationId` (primary+alternate); ô không khớp → stub id = slug tên, `needsReview:true`, thêm vào JSON tương ứng với stats 0 / field trống; mọi stub + ô null vào `reconcile-report.json`. `MetaTeam.needsReview` = true nếu có member.generalId null hoặc tactic chưa map.

- [ ] **Step 1:** Test: chuẩn hoá tên ("Gia Cát Lượng"→"gia-cat-luong") khớp id hiện có; tên mùa 2 chưa có ("Tôn Kiên") → stub id "ton-kien", vào reconcile-report; tên "Từ Thịnh\nChu Thái" → generalId "tu-thinh" + ghi chú alternate "Chu Thái"; đội có tướng stub → `needsReview:true`.
- [ ] **Step 2:** Chạy → fail.
- [ ] **Step 3:** Viết reconcile + ghi tất cả JSON (ổn định thứ tự, idempotent — chạy 2 lần không đổi diff). Không ghi đè field thật của tướng/chiến pháp đã có; chỉ **thêm** stub mới.
- [ ] **Step 4:** Test xanh; chạy script thật, kiểm `reconcile-report.json` hợp lý (in số stub tướng/chiến pháp).
- [ ] **Step 5:** Commit (kèm JSON sinh ra).

### Task 5: Trích & map ảnh từ Excel

**Files:**
- Modify: `scripts/extract_meta.py` (hoặc `scripts/extract_images.py` riêng), `scripts/extract_meta_test.py`
- Tạo: `public/img/generals/*`, `public/img/formations/*`; cập nhật `data/image-map.json`, set `general.image`/`formation.image`.

**Interfaces:**
- Consumes: drawing XML anchors (`<xdr:from>` row/col → media qua drawing rels), ô "Võ tướng" (Task 2) để biết tướng tại (row,col).
- Produces: mỗi tướng S1–S3 có 1 ảnh canonical (de-dupe theo hash/kích thước); sơ đồ trận → formation image. Tướng không có anchor → `image: null` (placeholder).

- [ ] **Step 1:** Test: với S1, anchor (row=5 1-based, col B/C/D) khớp tướng đội 01; hàm `map_images(sheet)` trả ≥1 ảnh cho "Chu Du"; tướng không anchor → không gán ảnh tướng khác.
- [ ] **Step 2:** Chạy → fail.
- [ ] **Step 3:** Parse anchors (lọc drawingN.xml, bỏ vmlDrawing), join (row,col) với ô tướng; xuất ảnh ra `public/img/...`; cập nhật image-map + `general.image`. Chuẩn hoá đuôi (.jpg/.png) theo nội dung.
- [ ] **Step 4:** Test xanh; **verify bằng tay**: mở vài tướng chủ chốt, đối chiếu ảnh (bước kiểm người dùng đã yêu cầu).
- [ ] **Step 5:** Commit (ảnh + image-map + generals.json image).

### Task 6: Nạp dữ liệu meta vào `GameData`

**Files:**
- Modify: `src/engine/data.ts`, `src/engine/data.test.ts`

**Interfaces:**
- Consumes: `meta-teams.json`, `meta-team-sets.json` (Task 4).
- Produces: `gameData.metaTeams`, `gameData.metaTeamSets`; `byId` giữ generals/tactics/bonds như cũ.

- [ ] **Step 1:** Test: `gameData.metaTeams` có đúng tổng số đội S1+S2+S3; mỗi `metaTeam.members.length===3`; `metaTeamSets` khác rỗng.
- [ ] **Step 2:** Chạy → fail.
- [ ] **Step 3:** Import + gắn vào `buildGameData`; validate nhẹ (members=3) khi dev.
- [ ] **Step 4:** Test xanh; `npm run typecheck`.
- [ ] **Step 5:** Commit.

### Task 7: Trang "Đội hình meta" (thay Lineups) + lọc profile

**Files:**
- Create: `src/ui/pages/MetaTeams.tsx`, `src/ui/pages/MetaTeams.test.tsx`
- Modify: `src/App.tsx`, `src/ui/Nav.tsx`

**Interfaces:**
- Consumes: `gameData.metaTeams`, store `seasonMode`/`inventory`/`inventoryTactics`.
- Produces: hàm thuần `teamOwnership(team, missingGenerals, missingTactics) -> { ok: boolean; missingGeneralNames: string[] }` (tính "ghép được/thiếu"); component.
- UI: picker mùa S1/S2/S3; lọc hạng; tìm không dấu (tái dùng `search.ts`); thẻ đội hiện tên+tier+variantTag, ảnh trận, 3 tướng (avatar+tên) + 2 chiến pháp (chính "/ thay thế"), cộng điểm; khối gập thao lược/binh chủng/đặc tính; ghi chú; badge thiếu.

- [ ] **Step 1:** Test (RTL): `teamOwnership` — đội có tactic alternate: thiếu primary nhưng có alternate → `ok:true`; thiếu cả hai → liệt kê member thiếu; render thẻ đội có tên+tier; đổi mùa lọc đúng; đội `needsReview` hiện nhãn "cần rà".
- [ ] **Step 2:** Chạy → fail.
- [ ] **Step 3:** Viết `teamOwnership` (thuần, trong engine hoặc ui/util) + component; thêm route "Đội hình meta" vào `App.tsx`/`Nav.tsx`.
- [ ] **Step 4:** Test xanh.
- [ ] **Step 5:** Commit.

### Task 8: Trang "5 đội đồng thời" + gỡ engine chấm điểm cũ

**Files:**
- Create: `src/ui/pages/MetaTeamSets.tsx` (+ test)
- Modify: `src/App.tsx`, `src/ui/Nav.tsx`, `src/engine/types.ts`, `data/config.json`
- Delete: `Builder.tsx`(+test), `TeamSet.tsx`(+test), `Compare.tsx`(+test), `Lineups.tsx`; `src/engine/score.ts`, `suggest.ts`, `teamset.ts`, `rules.ts` + test; `src/ui/suggest.worker.ts`; `src/engine/team.ts` nếu chỉ engine dùng (giữ nếu util chung).

**Interfaces:**
- Consumes: `gameData.metaTeamSets`.
- Produces: trang 5 đội đồng thời theo mùa + badge thiếu; codebase không còn tham chiếu engine chấm điểm.

- [ ] **Step 1:** Test: `MetaTeamSets` render đúng số bộ theo mùa, mỗi bộ 5 đội; không còn import `score/suggest/teamset/rules` ở đâu (có thể test bằng grep trong CI step).
- [ ] **Step 2:** Chạy → fail (trang chưa có).
- [ ] **Step 3:** Viết trang; gỡ route Builder/Suggest/Compare khỏi `App.tsx`/`Nav.tsx`; xoá file engine + trang cũ + test; cắt khoá `Config` không dùng; cập nhật `share.ts` nếu còn tham chiếu (hoặc giữ share cho đội meta).
- [ ] **Step 4:** `npx vitest run` toàn bộ xanh; `npm run typecheck` sạch; `npm run build` sạch (không còn chunk suggest.worker nếu đã bỏ).
- [ ] **Step 5:** Commit.

### Task 9: README + rà cuối + build

**Files:**
- Modify: `README.md`

- [ ] **Step 1:** Cập nhật README: web giờ là danh mục meta S1–S3, cách chạy script trích xuất, nguồn Excel, ghi chú tên chiến pháp là bản dịch tham khảo, các mục đã bỏ (engine). Giữ phần deploy/Node≥22/reset passkey.
- [ ] **Step 2:** `npx vitest run` + `npm run typecheck` + `npm run build` — dán kết quả.
- [ ] **Step 3:** Rà `reconcile-report.json` lần cuối: liệt kê số tướng/chiến pháp stub cho người dùng biết cần bổ sung dữ liệu sau.
- [ ] **Step 4:** Commit.
