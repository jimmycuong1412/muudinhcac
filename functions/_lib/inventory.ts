/**
 * Quy đổi "thiếu" ↔ "sở hữu" cho kho của profile (mục 8 + mục 10).
 *
 * POLARITY (chiều dữ liệu):
 *  - D1 lưu id SỞ HỮU (owned) — xem migrations/0001_init.sql.
 *  - HTTP API (GET/PUT /api/me/inventory) trao đổi id THIẾU (missing) với UI.
 *    Vì mục 10: màn hình kho "mặc định đã chọn hết", người dùng chỉ bỏ những cái
 *    mình KHÔNG có. Nên gửi/nhận "missing" gọn hơn và khớp mặc định sở-hữu-hết:
 *    missing rỗng ⇔ sở hữu toàn bộ.
 *
 * `allIds` là tập id hợp lệ thật của dữ liệu game (xem gamedata.ts). Mọi id không
 * nằm trong allIds đều bị LOẠI ở cả hai chiều — đây là chỗ chặn "id rác" (mục 8).
 */

/** Đọc cột JSON mảng id trong D1; hỏng thì coi như rỗng. */
export function parseIds(value: string): string[] {
  try {
    const arr = JSON.parse(value) as unknown;
    return Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Chuyển tập SỞ HỮU (lưu trong D1) → tập THIẾU (trả cho UI). */
export function ownedToMissing(
  allIds: Iterable<string>,
  owned: Iterable<string>,
): string[] {
  const ownedSet = new Set(owned);
  const missing: string[] = [];
  for (const id of allIds) {
    if (!ownedSet.has(id)) missing.push(id);
  }
  return missing;
}

/**
 * Chuyển tập THIẾU (nhận từ UI) → tập SỞ HỮU (lưu vào D1).
 * Id rác (không có trong allIds) trong `missing` được bỏ qua: nó không làm
 * "thiếu" một id không tồn tại, nên không ảnh hưởng tập sở hữu.
 */
export function missingToOwned(
  allIds: Iterable<string>,
  missing: Iterable<string>,
): string[] {
  const missingSet = new Set(missing);
  const owned: string[] = [];
  for (const id of allIds) {
    if (!missingSet.has(id)) owned.push(id);
  }
  return owned;
}

/**
 * Lọc một danh sách id thô, chỉ giữ id hợp lệ (có trong allIds), bỏ trùng.
 * Dùng khi muốn chuẩn hoá trực tiếp một danh sách SỞ HỮU.
 */
export function keepValidIds(
  allIds: ReadonlySet<string>,
  ids: Iterable<string>,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of ids) {
    if (allIds.has(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}
