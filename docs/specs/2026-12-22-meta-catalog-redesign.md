# Thiết kế lại: Danh mục đội hình META theo mùa — Tam Quốc: Mưu Định Thiên Hạ

Ngày: 2026-12-22 · Trạng thái: bản nháp chờ duyệt
Nguồn dữ liệu: `docs/MƯU ĐỊNH THIÊN HẠ _ CẨM NANG ĐỘI HÌNH TOÀN MÙA GIẢI & KỊCH BẢN – KIM HẠO.xlsx` (Kim Hạo, 21/12/2026, 593 đội hình, 72 sheet, 460 ảnh nhúng).

## 1. Mục đích và lý do thay đổi

Bản hiện tại (`2026-12-19-team-builder-design.md`) là **công cụ tự ghép + tự chấm điểm**: người dùng chọn 3 tướng, engine chấm điểm theo tier + độ phủ vai trò và gợi ý 1–5 đội. Dữ liệu chỉ có **S1** (59 tướng), chưa có chiến pháp gán sẵn cho từng đội.

Tài liệu mới của liên minh (Kim Hạo) là một **danh mục đội hình meta dựng sẵn**: mỗi đội đã có đủ 3 tướng, trận pháp, 2 chiến pháp/tướng, cách cộng điểm, thao lược, binh chủng, đặc tính và ghi chú — theo **từng mùa** (S1–S19 + kịch bản đặc biệt). Đây là thứ liên minh thực sự tra cứu.

Quyết định của người dùng (chốt 2026-12-22):
- **Hướng web:** chuyển sang **danh mục meta** — hiển thị các đội meta theo mùa, **bỏ** engine tự chấm điểm / tự gợi ý. **Giữ** bộ lọc theo profile (đánh dấu tướng/chiến pháp mình KHÔNG có → lọc đội ghép được).
- **Phạm vi đợt này:** **S1, S2, S3** (S1 ≈ 28 đội, S2 ≈ 44 đội, S3 ≈ 45 đội; kèm các bộ "5 đội đồng thời"). Các mùa sau thêm sau.
- **Lựa chọn thay thế** (ô ghi "A / B"): **giữ cả hai**, cái đầu là chính; lọc profile tính là "có" nếu có **chính hoặc thay thế**.
- **Chi tiết:** đưa **hết** — trận pháp, chiến pháp ×2/tướng, cộng điểm, thao lược, binh chủng, đặc tính, ghi chú.
- **Ảnh:** **trích & map toàn bộ** ảnh nhúng từ Excel (chân dung tướng + sơ đồ trận), có bước kiểm tra lại.

## 2. Mục tiêu / Ngoài phạm vi

**Mục tiêu**
1. Dữ liệu **đội hình meta** cho S1, S2, S3, lấy từ Excel, tên tiếng Việt đúng nguồn, chia theo mùa.
2. Mỗi đội: tên, hạng (tier: T0, T0.3, T0.5, T0.8, T1, T1.2, T1.5…), 3 tướng, trận pháp (có thay thế), 2 chiến pháp/tướng (có thay thế), cộng điểm/tướng, và khi nguồn có: thao lược, binh chủng, đặc tính, ghi chú đội.
3. Các bộ **"5 đội đồng thời"** (không trùng tướng/chiến pháp) theo mùa.
4. **Danh mục tra cứu:** xem đội theo mùa; lọc theo hạng; tìm theo tên đội / tên tướng (không dấu).
5. **Lọc theo profile:** đánh dấu đội "ghép được / thiếu X" so với kho của profile (profile = tên + passkey 4 số, giữ nguyên cơ chế hiện có).
6. **Ảnh** chân dung tướng + sơ đồ trận lấy từ Excel, map đúng.
7. **Bỏ** engine chấm điểm / gợi ý tự động và các trang liên quan.

**Ngoài phạm vi**
- Mô phỏng trận, tính sát thương, dự đoán thắng/thua.
- Mùa S4–S19 và kịch bản quốc tế / Vương Nghiệp (để đợt sau; schema phải mở để thêm).
- Chỉnh sửa dữ liệu trên web (dữ liệu là tĩnh, build từ Excel).
- Tự sinh/gợi ý đội mới (đã bỏ engine).

**Cần tránh**
- Không bịa tên tướng/chiến pháp/hạng — chỉ lấy từ Excel. Ô nào không chắc → gắn `needsReview: true`, không đoán.
- Không phá cơ chế profile/passkey/D1 đang chạy trên production.
- Không đọc/giải mã file game hay vượt anti-cheat (ràng buộc an ninh giữ nguyên).

## 3. Kiến trúc dữ liệu

### 3.1 Thực thể mới

**`MetaTeam`** (một đội meta đã dựng sẵn):
```ts
interface TacticChoice { primaryVi: string; alternatesVi: string[]; primaryId: string | null; alternateIds: string[] }
interface MetaTeamMember {
  generalId: string | null      // map từ tên; null nếu chưa biết → needsReview
  generalNameVi: string         // tên gốc trong Excel (hiển thị khi chưa có id)
  tactic1: TacticChoice
  tactic2: TacticChoice
  statPlan: string              // "Cộng điểm" nguyên văn, vd "Toàn Trí", "Tốc 2, còn lại Thống"
  troopTypeVi?: string          // "Binh chủng" (S2/S3): vd "Trọng Thuẫn"
  traitVi?: string              // "Đặc tính" (S2/S3): vd "Vững Như Núi"
  thaoLuoc?: string[]           // "Thao lược": vd ["《Binh Giáo》","《Khí Lâm》","《Binh Lệnh》"]
}
interface FormationChoice { primaryVi: string; alternatesVi: string[]; primaryId: string | null }
interface MetaTeam {
  id: string                    // ổn định: `${season}-${slug(name)}-${index}`
  season: 1 | 2 | 3
  seasonSheet: string           // "S1 • Đội hình"
  index: number                 // số thứ tự trong mùa (01..)
  nameVi: string
  tier: string                  // giữ nguyên chuỗi nguồn: "T0","T0.3","T0.5","T0.8","T1","T1.2","T1.5"
  variantTag?: string           // dòng 2 của ô tên, vd "Đào Viên • 4 đội cùng tồn tại"
  formation: FormationChoice
  members: MetaTeamMember[]     // đúng 3
  note?: string                 // "Ghi chú" đội (nhiều dòng)
  needsReview: boolean          // true nếu có member.generalId null hoặc tactic chưa map
}
```

**`MetaTeamSet`** (bộ "5 đội đồng thời"):
```ts
interface MetaTeamSet {
  id: string                    // `${season}-set-${slug(name)}`
  season: 1 | 2 | 3
  nameVi: string                // vd "S1 • Lữ Bố", "S1 • Cổ điển", "S1 • Huyền Lương"
  teams: { nameVi: string; formationVi: string; members: { generalId: string|null; generalNameVi: string; tactic1Vi: string; tactic2Vi: string }[] }[]
  note?: string
}
```

Lý do tách `MetaTeamSet` khỏi `MetaTeam`: các bộ 5 đội trong Excel là layout gọn hơn (không có cộng điểm/thao lược), và là nhóm cố định — mô hình riêng rõ hơn là nhồi vào `MetaTeam`.

### 3.2 Thực thể giữ lại / điều chỉnh

- **`General`**: giữ. Mở rộng `Season = 1 | 2 | 3`. Tướng mới ở S2/S3 chưa có trong 59 tướng hiện tại → tạo **stub** (`needsReview: true`, stats 0, faction/troop để trống) để id tồn tại cho profile filter và để tra tên. Không bịa chỉ số.
- **`Tactic`**: giữ. Chiến pháp mới (S2/S3 có nhiều) → stub tương tự khi cần id cho lọc profile.
- **`Formation`**: giữ (đã có ảnh + buff). Thêm formation mới nếu Excel có (vd "Hình Quạt", "Vuông Tròn", "Hình Chóp", "Cánh Nhạn", "Vảy Cá"… — đối chiếu với id hiện có).
- **`Bond`**: giữ nguyên (không đụng ở đợt này).
- **`Config`**: giữ phần `rules`/thresholds CHỈ nếu còn trang dùng; nếu bỏ hết engine thì cắt các khoá không dùng (xem §6).

### 3.3 Ánh xạ tên → id (reconcile)

- Tướng: chuẩn hoá tên (bỏ dấu, lower, bỏ khoảng trắng kép) → tra `generals.json` + `names-override.json`. Khớp → `generalId`. Không khớp → tạo stub id = slug tên, `needsReview: true`, và ghi vào báo cáo reconcile.
- Chiến pháp: tương tự với `tactics.json`. Tên có "/" → tách primary + alternates. Dấu `*`/`\*` cuối tên (vd "Công Kỳ Bất Bị*") giữ lại trong `primaryVi` nhưng strip khi so khớp id.
- Trận pháp: map tên Excel → formation id (bảng ánh xạ tay nhỏ, vd "Hình Quạt"→?, "Cánh Nhạn"→"nhan-hinh"?). Ô không map được → `primaryId: null`, hiện tên.
- Mọi stub và ô chưa map **phải** vào một **báo cáo reconcile** (`data/reconcile-report.json` hoặc in khi build) để người dùng rà.

## 4. Pipeline trích xuất (script, chạy khi build dữ liệu)

Một script Node/TS trong `scripts/` (vd `extract-meta.ts`) hoặc Python trong `scripts/`:
1. Mở Excel, với mỗi sheet S1/S2/S3:
   - Quét theo **nhãn ô cột A/F/K**: ô khớp `^\s*\d+\s*\|` = header đội (3 đội/băng, cột A–D, F–I, K–N). Đọc các hàng nhãn kế tiếp đến header sau: "Võ tướng", "Trận pháp", "Chiến pháp 1", "Chiến pháp 2", "Cộng điểm", và nếu có "Thao lược", "Binh chủng", "Đặc tính", "Ghi chú".
   - Các băng "Đội 1..5" (bộ đồng thời) phía dưới: parse thành `MetaTeamSet`.
2. Trích **anchor ảnh** từ `xl/drawings/drawingN.xml` (đã kiểm chứng: anchor `<xdr:from>` row/col trỏ đúng ô "Võ tướng"). Join (row,col)→media với ô tướng để ra **tên tướng → ảnh**. Gom ảnh sơ đồ trận tương tự.
3. De-dupe ảnh chân dung: mỗi tướng chọn 1 ảnh canonical; xuất ra `public/img/generals/<id>.png` (hoặc `.jpg`). Sơ đồ trận → `public/img/formations/`.
4. Reconcile tên → id (§3.3).
5. Ghi: `data/meta-teams.json`, `data/meta-team-sets.json`, bổ sung `generals.json`/`tactics.json`/`formations.json` (stub mới), `data/image-map.json`, và `data/reconcile-report.json`.
6. Script **idempotent** và có test trên một sheet mẫu (S1) với số đội kỳ vọng (28) và vài đội chốt giá trị (đội 01 Chu Du Bạo Pháp: Tào Tháo/Tuân Úc/Chu Du, tier T0, trận Hình Quạt).

Bước ảnh tự động có thể lệch → sau khi chạy, **kiểm tra**: đối chiếu số ảnh/đội, và xem thủ công vài tướng chủ chốt trên web.

## 5. Dữ liệu — số lượng kỳ vọng (để test chốt)

- S1: 28 đội (24 + 4 biến thể) + 3 bộ 5 đội (Lữ Bố, Cổ điển, Huyền Lương).
- S2: 44 đội + 6 bộ 5 đội.
- S3: 45 đội + 2 bộ 5 đội.
- Bảng tra Kim Hạo (sheet "Tra cứu • Kim Hạo") là nguồn đối chiếu chéo tên đội/tier/3 tướng — dùng để **verify** parser (số dòng mỗi mùa phải khớp).

## 6. Thay đổi UI

**Giữ:** `Nav`, `Footer`, `Generals` (danh sách tướng), `GeneralDetail`, `Tactics`, `TacticDetail`, `Profile`, bộ lọc mùa, bộ lọc profile, D1/Functions/auth.

**Mới / đổi:**
- **Trang "Đội hình meta" (thay `Lineups`)**: chọn mùa (S1/S2/S3), lọc hạng, tìm (tên đội/tướng, không dấu). Mỗi đội = thẻ: tên + tier + variantTag; ảnh trận; 3 tướng (avatar + tên) mỗi tướng kèm 2 chiến pháp (chính + "/ thay thế"), cộng điểm; khối phụ (thao lược/binh chủng/đặc tính) có thể gập; ghi chú. So với profile: badge "ghép được" hoặc "thiếu: X, Y".
- **Trang "5 đội đồng thời"**: theo mùa, hiện từng bộ 5 đội; badge thiếu so với profile.
- `Season` kiểu mở rộng tới 3; picker mùa thêm S3.

**Bỏ (engine tự chấm/gợi ý):**
- Trang `Builder` (Ghép đội tự chấm), trang `TeamSet` (Gợi ý 5 đội tự tính), `Compare` (so sánh điểm) — trừ khi người dùng muốn giữ Compare cho đội meta (mặc định bỏ theo quyết định "bỏ engine").
- `src/engine/score.ts`, `suggest.ts`, `teamset.ts`, `rules.ts`, `team.ts` (phần chấm điểm) và test tương ứng; `src/ui/suggest.worker.ts`.
- Giữ `src/engine/types.ts`, `data.ts`, `share.ts` (chia sẻ link có thể giữ cho đội meta — tuỳ, mặc định giữ share nếu rẻ).
- `Config`: cắt `weights`, `tierPoints`, `gradeThresholds`, `rules`, `statGapThreshold`, `suggest*` nếu không còn ai dùng. Giữ `tacticExclusiveAcrossTeams`? → không còn engine nên bỏ.

Việc bỏ phải kèm: gỡ import, gỡ route trong `App.tsx`/`Nav`, gỡ test, và `npm run typecheck` + `build` sạch.

## 7. Profile & lọc (giữ cơ chế)

- `inventory` = id tướng **thiếu**; `inventoryTactics` = id chiến pháp **thiếu** (giữ nguyên polarity + D1 lưu OWNED).
- Một đội meta "ghép được" nếu: mọi `member.generalId` KHÔNG nằm trong `inventory`, **và** mỗi member có ít nhất một chiến pháp 1 và một chiến pháp 2 mà id (primary **hoặc** alternate) KHÔNG nằm trong `inventoryTactics`. Tướng/chiến pháp chưa map id (null) → coi như "không chặn" (không tính thiếu) nhưng đội mang `needsReview`.
- Tướng/chiến pháp stub vẫn có id nên vẫn đánh dấu được trong Profile.

## 8. Ràng buộc toàn cục (Global Constraints)

- Node ≥ 22 cho wrangler (giữ). Vite + React + TS. Engine TS thuần (không React/DOM/fetch) cho phần còn giữ.
- Tên tiếng Việt đúng nguồn Excel; tên chiến pháp là bản dịch tham khảo (ghi chú rõ trên UI như nguồn đã nói).
- Tier giữ **nguyên chuỗi nguồn** (kể cả T0.3/T0.8/T1.2), không ép về tập cũ.
- Không bịa dữ liệu; ô không chắc → `needsReview`, có trong reconcile-report.
- Ảnh: chỉ từ Excel; map sai thà để trống còn hơn gán nhầm.
- An ninh: không đọc/giải mã file game; `.env` (CLOUDFLARE_API_KEY/EMAIL) không đọc/log/commit; chỉ dùng qua biến môi trường.
- Dữ liệu tĩnh build-time; không thêm quyền ghi dữ liệu trên web.
- Giữ nguyên D1 schema (profiles/sessions) và auth; migration mới chỉ khi thật cần (đợt này: không).

## 9. Review Focus (dễ sai, cần test)

1. **Parser lệch băng/đội**: đội có ô trống (biến thể, đội thiếu thao lược) → không được nuốt hàng của đội kế. Test: S1 ra đúng 28 đội, S2 ra 44, S3 ra 45.
2. **Ô 2 lựa chọn "A / B"**: tách primary/alternate đúng; "/" trong tên không được cắt nhầm khi tên có dấu khác. Test vài ô đã biết.
3. **Map tên → id sai** (tướng đồng âm, tên có khoảng trắng/nhiều dòng như "Từ Thịnh\nChu Thái"): phải vào reconcile-report, không map bừa.
4. **Anchor ảnh lệch** (ảnh gán nhầm tướng): verify (row,col) khớp ô "Võ tướng"; tướng không có ảnh → placeholder, không mượn ảnh tướng khác.
5. **Lọc profile tính sai** khi tactic có alternate: "có" nếu primary HOẶC alternate thuộc kho; test đội có chiến pháp thay thế.
```
