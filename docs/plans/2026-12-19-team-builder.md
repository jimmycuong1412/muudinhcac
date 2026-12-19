# Công cụ build team — Kế hoạch triển khai

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Trang web (tiếng Việt, ưu tiên điện thoại) để liên minh tra cứu tướng/chiến pháp theo mùa, ghép đội có kiểm tra luật và chấm điểm theo tier list, có profile passkey lưu kho, và gợi ý 1–5 đội ra trận cùng lúc.

**Architecture:** Lõi logic (luật, chấm điểm, gợi ý) là thư viện TypeScript thuần, không phụ thuộc giao diện hay mạng, có test đầy đủ. Giao diện React gọi lõi đó. API profile là Cloudflare Pages Functions trên D1. Dữ liệu game là JSON tĩnh dựng sẵn từ script.

**Tech Stack:** TypeScript, Vite, React, Vitest, Cloudflare Pages + Pages Functions + D1, wrangler. Script dữ liệu chạy bằng Node.

**Spec:** `team-builder/docs/specs/2026-12-19-team-builder-design.md`

## Global Constraints

- Mọi text giao diện bằng **tiếng Việt**.
- Chạy trọn trên **gói miễn phí Cloudflare** (Pages + Functions + D1). Không dịch vụ trả phí, không API ngoài khi chạy.
- Lõi (`src/engine/`) **thuần TypeScript**, không import React, không gọi `fetch`, không đọc DOM.
- Mọi hằng số chỉnh được (điểm tier, trọng số, mức luật, ngưỡng, giới hạn thời gian) nằm trong `data/config.json`, **không viết cứng trong code**.
- `id` tướng và chiến pháp **cố định**, không suy từ tên (kho profile lưu theo id).
- Passkey: băm PBKDF2-SHA256 100.000 vòng, salt 16 byte/profile; **không bao giờ** lưu passkey thô, đưa vào URL hay log.
- Chiến pháp tự mang (`isSelfOnly`) không nằm trong kho chiến pháp của profile và không được chọn để lắp thêm.
- Dữ liệu còn nghi ngờ được đánh dấu `needsReview`; mọi tên chiến pháp mặc định `needsReview`.

## Review Focus

- **Kho profile rỗng hoặc < 3k tướng khi xin gợi ý k đội:** web báo số đội tối đa ghép được, không văng. → test ở Task 12.
- **Id rác trong kho gửi lên `/api/me/inventory`** (dữ liệu game đổi, client cũ): bị loại, không lưu id không tồn tại. → test ở Task 15.
- **Hai profile tạo cùng tên khác hoa/thường/dấu:** bị coi là trùng, từ chối. → test ở Task 14.
- **Token hết hạn hoặc sai gửi lên API cần đăng nhập:** trả 401, không lộ profile. → test ở Task 15.
- **Link chia sẻ bị cắt hoặc hỏng:** web báo link không hợp lệ, không văng trắng. → test ở Task 17.

---

## Task 0: Khởi tạo dự án

**Files:**
- Create: `team-builder/package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `.gitignore`, `wrangler.toml`
- Create: `team-builder/src/main.tsx`, `src/App.tsx` (khung rỗng hiện "Đang xây dựng")

- [ ] **Step 1:** `git init` trong `team-builder/` (chưa phải repo). Thêm `.gitignore` (node_modules, dist, .wrangler, .dev.vars).
- [ ] **Step 2:** `npm init`; cài vite, react, react-dom, typescript, vitest, @cloudflare/vitest-pool-workers, wrangler. Cấu hình Vite + React, Vitest (môi trường node cho engine, jsdom cho UI).
- [ ] **Step 3:** Khung App rỗng render được. `wrangler.toml` khai báo Pages + binding D1 tên `DB`.
- [ ] **Step 4:** Chạy `npm run build` và `npm test` (0 test) — không lỗi.
- [ ] **Step 5:** Commit: `chore: khởi tạo dự án Vite + React + Cloudflare`.

---

## Task 1: Kiểu dữ liệu game và loader

**Files:**
- Create: `src/engine/types.ts`, `src/engine/data.ts`
- Test: `src/engine/data.test.ts`

**Interfaces:**
- Produces: các type `General`, `Tactic`, `Bond`, `Formation`, `Lineup`, `Config`, `GameData` đúng mục 5 của spec; `loadGameData(raw: unknown): GameData` kiểm tra và dựng chỉ mục theo id (`byId`), ném lỗi nếu có id tham chiếu không tồn tại (selfTacticId, bondIds, memberIds, generalIds).

- [ ] **Step 1:** Viết test: `loadGameData` với dữ liệu nhỏ hợp lệ trả về map theo id; với `selfTacticId` trỏ tới id không tồn tại thì ném lỗi nêu id đó.
- [ ] **Step 2:** Chạy test — FAIL (chưa có hàm).
- [ ] **Step 3:** Khai báo type theo mục 5; viết `loadGameData`.
- [ ] **Step 4:** Chạy test — PASS.
- [ ] **Step 5:** Commit: `feat(engine): kiểu dữ liệu game và loader`.

---

## Task 2: Mô hình đội hình và duyên phận

**Files:**
- Create: `src/engine/team.ts`
- Test: `src/engine/team.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces: type `Team` `{ formationId, troopType, slots: [Slot,Slot,Slot] }` với `Slot` `{ generalId, row: 'front'|'back', tacticIds: [string?,string?] }`; `activeBonds(team, data): Bond[]` trả duyên phận có ≥ `minMembers` thành viên trong đội; `teamGenerals(team, data): General[]`.

- [ ] **Step 1:** Test: đội có 2 tướng chung một duyên (minMembers=2) → `activeBonds` trả duyên đó; chỉ 1 thành viên → rỗng.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết `team.ts`.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(engine): mô hình đội và duyên phận`.

---

## Task 3: Luật kiểm tra trong một đội (R1–R12)

**Files:**
- Create: `src/engine/rules.ts`
- Test: `src/engine/rules.test.ts`

**Interfaces:**
- Consumes: Task 1, 2.
- Produces: type `Finding` `{ rule: string, level: 'error'|'warn'|'hint', source: 'confirmed'|'assumed', message: string }`; `checkTeam(team, data, config, opts?: {season?: 1|2}): Finding[]`. Mức mỗi luật lấy từ `config.rules`.

- [ ] **Step 1:** Test từng luật R1–R12 (mục 6), mỗi luật một ca dương tính và một ca âm tính. Gồm: R2 chiến pháp sai binh chủng → error; R5 hai Chỉ Huy → warn; R6 chiến pháp Trí Lực cho tướng Võ cao hơn Trí ≥20 → warn; R8 thiếu Tank hàng trước (không phải Hình Nhất) → hint, không có trong danh sách trừ điểm; R11 tướng S2 ở chế độ S1 → warn.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết `checkTeam`, một hàm con mỗi luật, đọc mức/nguồn từ config.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(engine): luật kiểm tra trong một đội`.

---

## Task 4: Chấm điểm một đội

**Files:**
- Create: `src/engine/score.ts`
- Test: `src/engine/score.test.ts`

**Interfaces:**
- Consumes: Task 1–3.
- Produces: `scoreTeam(team, data, config, opts?: {ignoreTactics?: boolean}): ScoreResult` với `ScoreResult` `{ total: number, parts: {power,role,synergy,stability,lineupMatch}, penalties: Finding[], breakdown: string[], grade: string }`. `ignoreTactics` bỏ phần ổn định + phạt theo chiến pháp và quy về thang 100 (mục 7).

- [ ] **Step 1:** Test: đội Hội Vườn Đào (Lưu Bị, Quan Vũ, Trương Phi, dữ liệu mẫu, `ignoreTactics`) → total ≈ 89 (biên ±1), nhãn phù hợp. Đội sai binh chủng → có penalty error, total < đội sạch. Từng phần điểm được tính đúng trên dữ liệu mẫu nhỏ.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết `scoreTeam` theo bảng mục 7. Khi gắn kết mà chưa chọn binh chủng, dùng binh chủng chung lợi nhất cho cả 3 tướng.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(engine): chấm điểm một đội`.

---

## Task 5: Test vàng chấm điểm

**Files:**
- Create: `src/engine/golden.test.ts`
- Create: `src/engine/fixtures/mini-data.ts` (dữ liệu mẫu đủ các đội T0/T1 cần cho test)

**Interfaces:**
- Consumes: Task 1–4.

- [ ] **Step 1:** Test: mọi đội T0 trong fixtures (`ignoreTactics`) ≥ 80; mỗi đội T0 > mọi đội T1 cùng phe; đội sai binh chủng có error.
- [ ] **Step 2:** Chạy — FAIL (thiếu fixtures/điểm chưa đạt).
- [ ] **Step 3:** Dựng fixtures từ đội hình mẫu trong spec; chỉnh nếu phát hiện sai ở score/config.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `test(engine): test vàng chấm điểm`.

---

## Task 6: Luật và chấm bộ đội hình (R13–R15, nhiều đội)

**Files:**
- Create: `src/engine/teamset.ts`
- Test: `src/engine/teamset.test.ts`

**Interfaces:**
- Consumes: Task 1–4.
- Produces: type `TeamSet` `{ teams: Team[] }`; `checkTeamSet(set, data, config, inventory?): Finding[]` (R13 ngoài kho, R14 trùng tướng, R15 trùng chiến pháp giữa các đội — R15 theo cờ `config.tacticExclusiveAcrossTeams`); `scoreTeamSet(set, ...): { teams: ScoreResult[], total: number }`.

- [ ] **Step 1:** Test: cùng tướng ở 2 đội → R14 error; cùng chiến pháp ở 2 đội (cờ bật) → R15 error; tướng ngoài kho → R13 error; tổng điểm = tổng các đội.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết `teamset.ts`.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(engine): luật và chấm bộ đội hình`.

---

## Task 7: Gợi ý 1–5 đội không trùng tướng

**Files:**
- Create: `src/engine/suggest.ts`
- Test: `src/engine/suggest.test.ts`

**Interfaces:**
- Consumes: Task 1–6.
- Produces: `suggestTeamSets(inventory: string[], k: number, data, config, opts?: {locked?: Team[], timeBudgetMs?: number}): { best: TeamSet, alternatives: TeamSet[], leftover: string[], maxTeams: number, approximate: boolean }`. Chỉ chọn tướng (bỏ chiến pháp). Kho < 3k → `maxTeams < k`, trả bộ nhỏ hơn.

- [ ] **Step 1:** Test: với kho nhỏ, kết quả trùng với brute force (tổng điểm cao nhất, không trùng tướng); k=2 với 5 tướng → maxTeams=1; tướng bị `locked` không xuất hiện ở đội khác.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết: chấm mọi bộ 3, giữ ~2000 bộ cao nhất (từ config), branch-and-bound chọn k bộ rời nhau với cận trên; tie-break ưu tiên đội yếu nhất mạnh hơn; tôn trọng `timeBudgetMs` → `approximate: true`.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(engine): gợi ý nhiều đội`.

---

## Task 8: Mã hoá link chia sẻ

**Files:**
- Create: `src/engine/share.ts`
- Test: `src/engine/share.test.ts`

**Interfaces:**
- Consumes: Task 1, 2, 6.
- Produces: `encodeTeam(team): string`, `decodeTeam(str, data): Team`, `encodeTeamSet`, `decodeTeamSet`. Dùng id, nén gọn, an toàn cho URL. `decode*` ném lỗi rõ khi chuỗi hỏng hoặc id không tồn tại.

- [ ] **Step 1:** Test: encode→decode khứ hồi bằng nhau; chuỗi cắt dở → ném lỗi "link không hợp lệ"; id lạ → ném lỗi.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết encode/decode.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(engine): mã hoá link chia sẻ`.

---

## Task 9: Script nhập dữ liệu — tướng & tier từ docx

**Files:**
- Create: `scripts/import-docx.mjs`, `data/names-override.json` (rỗng ban đầu)
- Create: `data/generals.json`, `data/bonds.json`, `data/formations.json`, `data/lineups.json`, `data/config.json` (sinh ra)
- Test: `scripts/import-docx.test.mjs`

**Interfaces:**
- Produces: hàm `parseMetaDoc(xml): { generals, tiers, lineups, formations }` tách được từ `document.xml` đã giải nén; xử lý các ca bẩn ở mục 4 (Trương Cáp hai mức → mức cao; "A / B" → hai tướng; Từ Hoảng thiếu gạch đầu dòng).

- [ ] **Step 1:** Test `parseMetaDoc` trên đoạn XML mẫu (trích từ file thật): tách đúng tier, tách "Trương Cáp / Trương Liêu" thành 2, gộp Trương Cáp về T0.3.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết parser + script ghi JSON. Dùng file `Meta List Game Mưu Định Thiên Hạ.docx` đã giải nén ở `C:\Users\jimmy\Downloads\mdt_unpacked`. `config.json` ghi giá trị khởi đầu ở spec.
- [ ] **Step 4:** Chạy — PASS; chạy script thật, xem `generals.json` hợp lý.
- [ ] **Step 5:** Commit: `feat(data): nhập tướng và tier từ file meta`.

---

## Task 10: Script nhập chi tiết từ sgmdtx

**Files:**
- Create: `scripts/fetch-sgmdtx.mjs` (tải + cache HTML vào `scripts/.cache/`), `scripts/parse-sgmdtx.mjs`
- Create: `scripts/extract-images.mjs`, `data/image-map.json`, ảnh vào `public/img/generals/` và `public/img/formations/`
- Create: `data/tactics.json`, bổ sung chỉ số/chiến pháp tự mang/duyên/**image** vào `generals.json`, **image** vào `formations.json`
- Test: `scripts/parse-sgmdtx.test.mjs`

**Interfaces:**
- Consumes: Task 9.
- Produces: `parseGeneralPage(html)`, `parseTacticPage(html)` trả về trường theo mục 5; ghép theo tên (Hán-Việt + `names-override.json`), đánh dấu `needsReview`.

- [ ] **Step 1:** Test parser trên HTML mẫu đã lưu của 1 trang tướng (张辽) và 1 trang chiến pháp (雾笼山河): lấy đúng chỉ số, binh chủng phù hợp, tỉ lệ phát động, loại.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết fetch (giới hạn 1 req/giây, cache), parser, ghép tên. Tên chiến pháp mặc định `needsReview=true`.
- [ ] **Step 4:** Chạy — PASS; chạy fetch thật (một lần), kiểm tra vài mục.
- [ ] **Step 5 (ảnh):** Viết `extract-images.mjs`: giải nén 22 ảnh từ `C:\Users\jimmy\Downloads\mdt_unpacked\word\media\image*.png`. Theo thứ tự trong document (image17 banner, image5/15/10/3/9/2/12/19 = 8 trận hình, 13 ảnh còn lại = chân dung tướng cốt lõi), **xem từng ảnh để gán** đúng ảnh→tướng và ảnh→trận hình; ghi `data/image-map.json` (image file → generalId/formationId). Chép ảnh vào `public/img/generals/<id>.png` và `public/img/formations/<id>.png`, nén chân dung >400KB về ~256px ngang. Gán trường `image` trong generals.json/formations.json; tướng không ảnh để `image=null`.
- [ ] **Step 6:** Commit: `feat(data): nhập chi tiết tướng, chiến pháp và ảnh`.

---

## Task 11: Dịch mô tả + kiểm tra dữ liệu

**Files:**
- Create: `scripts/validate-data.mjs`
- Modify: `data/tactics.json` (thêm `effectMin/Max` tiếng Việt)
- Test: `scripts/validate-data.test.mjs`

**Interfaces:**
- Consumes: Task 9, 10.
- Produces: `validateData(data)` trả danh sách lỗi: id tham chiếu hỏng, trùng id, thiếu trường bắt buộc, số trong bản dịch khác bản gốc.

- [ ] **Step 1:** Test: dữ liệu có id bond trỏ sai → báo; bản dịch đổi "45%" thành "40%" → báo lệch số.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết `validateData`. Claude dịch effectMin/Max giữ nguyên số (ghi trong quá trình làm dữ liệu).
- [ ] **Step 4:** Chạy — PASS; `node scripts/validate-data.mjs` trên dữ liệu thật — 0 lỗi (chỉ còn `needsReview`).
- [ ] **Step 5:** Commit: `feat(data): dịch mô tả và kiểm tra dữ liệu`.

---

## Task 12: Store giao diện + lọc theo mùa/kho

**Files:**
- Create: `src/ui/store.ts` (trạng thái: mùa, profile, kho, team hiện tại, bộ đội)
- Create: `src/ui/data.ts` (nạp JSON qua `loadGameData`)
- Test: `src/ui/store.test.ts`

**Interfaces:**
- Consumes: engine.
- Produces: `filterBySeason(items, mode: 1|2)` (Mùa 2 gồm cả S1); `filterByInventory(items, inventory)`; selector gợi ý báo `maxTeams` khi kho thiếu.

- [ ] **Step 1:** Test: chế độ Mùa 1 ẩn mục S2; Mùa 2 giữ cả hai; kho 5 tướng xin k=3 → maxTeams=1, không văng.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết store + selector.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(ui): store và lọc mùa/kho`.

---

## Task 13: Trang Tướng và Chiến pháp

**Files:**
- Create: `src/ui/pages/Generals.tsx`, `GeneralDetail.tsx`, `Tactics.tsx`, `TacticDetail.tsx`, các component lọc/tìm
- Test: `src/ui/pages/Generals.test.tsx`

**Interfaces:**
- Consumes: Task 12.

- [ ] **Step 1:** Test (jsdom): render danh sách tướng; chọn tab S2 chỉ còn tướng S2; gõ tên không dấu "trieu van" lọc ra Triệu Vân; tướng có `image` render `<img>`, tướng `image=null` render placeholder chữ cái đầu.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết trang + bộ lọc (phe, binh chủng, tier, vai trò, phẩm chất, "chỉ cái tôi có"), tìm không dấu và theo tên Trung. Trang chi tiết theo mục 10. Hiện nhãn "cần soát"/"vai trò ước đoán". **Mỗi thẻ và trang chi tiết hiện ảnh chân dung (`general.image`); nếu null thì component `GeneralAvatar` dựng placeholder chữ cái đầu trên nền màu theo phe.** Component ảnh này dùng lại ở ô ghép đội và kết quả gợi ý.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(ui): trang tướng và chiến pháp`.

---

## Task 14: D1 schema + lõi profile (băm, khoá)

**Files:**
- Create: `migrations/0001_init.sql`, `functions/_lib/profile.ts`, `functions/_lib/crypto.ts`
- Test: `functions/_lib/profile.test.ts` (vitest-pool-workers)

**Interfaces:**
- Produces: `hashPin(pin, salt)`, `verifyPin`, `normalizeName(name): string` (thường, bỏ dấu); hàm thao tác D1: `createProfile`, `findByNameKey`, cập nhật `failed_count`/`locked_until`.

- [ ] **Step 1:** Test: tạo 2 profile tên "JimmyC" và "jimmyc" (khác dấu/hoa) → cái thứ hai bị từ chối trùng; verifyPin đúng/sai; băm cùng pin + salt khác → hash khác.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết schema (mục 8) + lõi. PBKDF2 qua WebCrypto.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(api): schema D1 và lõi profile`.

---

## Task 15: API profile

**Files:**
- Create: `functions/api/profiles.ts`, `login.ts`, `logout.ts`, `me.ts`, `me/inventory.ts`, `me/team-sets.ts`, `me/pin.ts`; `functions/_lib/auth.ts`
- Test: `functions/api/api.test.ts`

**Interfaces:**
- Consumes: Task 14.
- Produces: các endpoint mục 8; `requireAuth(request, env)` trả profile hoặc 401.

- [ ] **Step 1:** Test: tạo→login trả token; sai pin 5 lần → lần 6 báo đang khoá; token sai → 401; `PUT /me/inventory` với id rác → id đó bị loại khi đọc lại; sửa profile người khác → 401.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết các function + `requireAuth`. Thông báo lỗi "sai tên"/"sai pin" giống nhau.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(api): endpoint profile`.

---

## Task 16: Giao diện profile + kho

**Files:**
- Create: `src/ui/pages/Profile.tsx`, `src/ui/api.ts` (gọi `/api/*`, giữ token)
- Test: `src/ui/pages/Profile.test.tsx` (mock api)

**Interfaces:**
- Consumes: Task 12, 15.

- [ ] **Step 1:** Test: tạo profile gọi đúng API; màn kho mặc định chọn hết, bỏ một tướng thì lưu đúng danh sách; đang khoá thì hiện thời gian còn lại.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết trang + client api (token trong localStorage, header Bearer). Nhắc "không dùng trùng mã PIN khác".
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(ui): profile và kho`.

---

## Task 17: Trang Ghép đội + chia sẻ

**Files:**
- Create: `src/ui/pages/Builder.tsx`, các component ô tướng/ô chiến pháp/bảng điểm/cảnh báo
- Test: `src/ui/pages/Builder.test.tsx`

**Interfaces:**
- Consumes: engine, Task 12.

- [ ] **Step 1:** Test: lắp chiến pháp sai binh chủng → hiện cảnh báo R2 và điểm giảm; mở link hỏng → báo "link không hợp lệ", không trắng trang; nút chép link tạo đúng chuỗi encode.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết trang: chọn trận hình, đặt tướng trước/sau, chọn binh chủng, lắp chiến pháp (ẩn cái sai binh chủng / ngoài kho), bảng điểm + cảnh báo cập nhật tức thì, chép/mở link, lưu vào bộ.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(ui): trang ghép đội`.

---

## Task 18: Trang Bộ đội hình + gợi ý (Web Worker)

**Files:**
- Create: `src/ui/pages/TeamSet.tsx`, `src/ui/suggest.worker.ts`
- Test: `src/ui/pages/TeamSet.test.tsx`

**Interfaces:**
- Consumes: Task 7, 12, 17.

- [ ] **Step 1:** Test: chọn k=2, bấm gợi ý (worker mock) → hiện 2 đội không trùng tướng + tướng dư; khoá 1 đội rồi gợi ý lại → đội khoá giữ nguyên; kho thiếu → báo số đội tối đa.
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết trang + worker gọi `suggestTeamSets` (giới hạn 3s từ config, nhãn "gần đúng" khi hết giờ). Mở từng đội sang Ghép đội.
- [ ] **Step 4:** Chạy — PASS.
- [ ] **Step 5:** Commit: `feat(ui): bộ đội hình và gợi ý`.

---

## Task 19: Trang So sánh, Đội hình mẫu, điều hướng, chân trang

**Files:**
- Create: `src/ui/pages/Compare.tsx`, `Lineups.tsx`, `src/ui/Nav.tsx`, `Footer.tsx`
- Modify: `src/App.tsx` (định tuyến), thanh trên (chọn mùa + ô profile)
- Test: `src/ui/pages/Compare.test.tsx`

**Interfaces:**
- Consumes: mọi task trước.

- [ ] **Step 1:** Test: so 2 đội hiện điểm từng phần cạnh nhau; đội mẫu thiếu tướng so với kho hiện "thiếu: X".
- [ ] **Step 2:** Chạy — FAIL.
- [ ] **Step 3:** Viết các trang + điều hướng + chân trang ghi nguồn + dòng ghi chú "điểm theo meta, không phải sức mạnh thật". Trang Đội hình mẫu và phần chọn trận hình hiện **ảnh trận hình** (`formation.image`) khi có.
- [ ] **Step 4:** Chạy — PASS; `npm run build` sạch.
- [ ] **Step 5:** Commit: `feat(ui): so sánh, đội mẫu, điều hướng`.

---

## Task 20: Triển khai + README

**Files:**
- Create: `README.md` (chạy máy, deploy, đặt lại passkey bằng `wrangler d1 execute`)
- Modify: `wrangler.toml` (hoàn chỉnh), script `deploy`

- [ ] **Step 1:** `wrangler pages dev` với D1 cục bộ + `migrations` chạy được; tạo profile, lưu kho, gợi ý — thông suốt.
- [ ] **Step 2:** Viết README: tạo DB D1, chạy migration, `wrangler pages deploy`, cách chủ liên minh đặt lại passkey, cách cập nhật dữ liệu.
- [ ] **Step 3:** `npm test` toàn bộ xanh; `npm run build` sạch.
- [ ] **Step 4:** Commit: `docs: README và cấu hình triển khai`.
- [ ] **Step 5:** (Người dùng tự làm) đăng nhập wrangler và deploy — ghi rõ trong README là bước thủ công.
