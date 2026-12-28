/**
 * Lõi profile trên D1 (mục 8 của thiết kế): chuẩn hoá tên, tạo profile,
 * tra theo name_key, và cơ chế khoá sau 5 lần sai.
 *
 * Mọi câu SQL đều tham số hoá (.bind), KHÔNG nối chuỗi dữ liệu người dùng.
 */
import { generateSalt, hashPin, toHex } from './crypto';

/** Sai liên tiếp quá số này thì khoá (mục 8: 5 lần). */
export const LOCKOUT_MAX_FAILS = 5;
/** Thời gian khoá, ms (mục 8: 15 phút). */
export const LOCKOUT_MS = 15 * 60 * 1000;

/** PIN của profile mới khi người tạo không chọn. Giao diện giữ bản riêng ở src/ui/pin.ts. */
export const DEFAULT_PIN = '1234';

/** Một dòng trong bảng profiles. */
export interface ProfileRow {
  id: string;
  name: string;
  name_key: string;
  pin_salt: string;
  pin_hash: string;
  failed_count: number;
  locked_until: number | null;
  owned_generals: string;
  owned_tactics: string;
  team_sets: string;
  created_at: number;
  updated_at: number;
  is_admin: number;
  /** 1 = tài khoản chủ (admin đầu tiên), không ai khác đụng được. */
  is_owner: number;
  /** 1 = còn dùng DEFAULT_PIN, 0 = không, NULL = chưa kiểm tra (xem hasDefaultPin). */
  pin_is_default: number | null;
}

/** Lỗi ném ra khi name_key đã tồn tại. */
export class DuplicateNameError extends Error {
  constructor(nameKey: string) {
    super(`Tên đã tồn tại: ${nameKey}`);
    this.name = 'DuplicateNameError';
  }
}

/**
 * Chuẩn hoá tên để tra (name_key): hạ chữ thường, bỏ dấu tổ hợp (NFD), đ→d.
 * Phải KHỚP với src/ui/search.ts (normalizeText) để "JimmyC"/"jimmyc" va nhau,
 * và tên Việt có dấu / chữ đ được xử lý giống phần tìm kiếm ở UI.
 * (Tái hiện cùng thuật toán, không import chéo src/ui để functions/ tự đứng được.)
 */
export function normalizeName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    // NFD không tách đ/Đ; toLowerCase đã hạ Đ→đ nên một replace là đủ.
    .replace(/đ/g, 'd')
    .trim();
}

/** true nếu profile đang bị khoá tại thời điểm `now` (epoch ms). */
export function isLocked(row: Pick<ProfileRow, 'locked_until'>, now: number): boolean {
  return row.locked_until != null && row.locked_until > now;
}

/** Sinh id ngẫu nhiên cho profile. */
function newId(): string {
  return crypto.randomUUID();
}

/**
 * Tạo profile mới. Từ chối nếu name_key đã tồn tại (ném DuplicateNameError).
 * Lưu OWNED ids (kho sở hữu) — việc quy đổi missing↔owned là của tầng API (Task 15).
 */
export async function createProfile(
  db: D1Database,
  input: {
    displayName: string;
    pin: string;
    ownedGenerals?: string[];
    ownedTactics?: string[];
  },
): Promise<ProfileRow> {
  const nameKey = normalizeName(input.displayName);

  const existing = await findByNameKey(db, nameKey);
  if (existing) throw new DuplicateNameError(nameKey);

  const salt = generateSalt();
  const saltHex = toHex(salt);
  const pinHash = await hashPin(input.pin, salt);
  const now = Date.now();
  const id = newId();
  const ownedGenerals = JSON.stringify(input.ownedGenerals ?? []);
  const ownedTactics = JSON.stringify(input.ownedTactics ?? []);

  try {
    await db
      .prepare(
        `INSERT INTO profiles
           (id, name, name_key, pin_salt, pin_hash, failed_count, locked_until,
            owned_generals, owned_tactics, team_sets, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, 0, NULL, ?6, ?7, '[]', ?8, ?8)`,
      )
      .bind(id, input.displayName, nameKey, saltHex, pinHash, ownedGenerals, ownedTactics, now)
      .run();
  } catch (err) {
    // Chặn đua: nếu có UNIQUE constraint vỡ, coi như trùng tên.
    if (err instanceof Error && /UNIQUE/i.test(err.message)) {
      throw new DuplicateNameError(nameKey);
    }
    throw err;
  }

  return {
    id,
    name: input.displayName,
    name_key: nameKey,
    pin_salt: saltHex,
    pin_hash: pinHash,
    failed_count: 0,
    locked_until: null,
    owned_generals: ownedGenerals,
    owned_tactics: ownedTactics,
    team_sets: '[]',
    created_at: now,
    updated_at: now,
    is_admin: 0,
    is_owner: 0,
    pin_is_default: null,
  };
}

/** Tra profile theo name_key đã chuẩn hoá. Trả null nếu không có. */
export async function findByNameKey(
  db: D1Database,
  nameKey: string,
): Promise<ProfileRow | null> {
  const row = await db
    .prepare('SELECT * FROM profiles WHERE name_key = ?1')
    .bind(nameKey)
    .first<ProfileRow>();
  return row ?? null;
}

/** Tra profile theo id. Trả null nếu không có. */
export async function findById(db: D1Database, id: string): Promise<ProfileRow | null> {
  const row = await db
    .prepare('SELECT * FROM profiles WHERE id = ?1')
    .bind(id)
    .first<ProfileRow>();
  return row ?? null;
}

/**
 * Ghi nhận một lần sai passkey: tăng failed_count. Khi đạt LOCKOUT_MAX_FAILS,
 * đặt locked_until = now + LOCKOUT_MS. Làm trong MỘT câu UPDATE để tránh đua.
 *
 * Chống TOCTOU (I3): câu UPDATE tự atomic quyết định đặt khoá dựa trên failed_count
 * MỚI, nên nhiều request song song không vượt được giới hạn — lần ghi đẩy count đạt
 * ngưỡng sẽ đặt khoá, kể cả khi tất cả đã qua isLocked ở ứng dụng. RETURNING trả
 * trạng thái sau cập nhật để caller không phải đọc lại (và quyết định atomic hơn).
 */
export async function recordFailedAttempt(
  db: D1Database,
  id: string,
): Promise<{ failed_count: number; locked_until: number | null }> {
  const now = Date.now();
  const lockedUntil = now + LOCKOUT_MS;
  const row = await db
    .prepare(
      `UPDATE profiles
         SET failed_count = failed_count + 1,
             locked_until = CASE
               WHEN failed_count + 1 >= ?2 THEN ?3
               ELSE locked_until
             END,
             updated_at = ?4
       WHERE id = ?1
       RETURNING failed_count, locked_until`,
    )
    .bind(id, LOCKOUT_MAX_FAILS, lockedUntil, now)
    .first<{ failed_count: number; locked_until: number | null }>();
  return row ?? { failed_count: 0, locked_until: null };
}

/**
 * Cập nhật kho SỞ HỮU (owned_generals / owned_tactics). Lưu JSON mảng id.
 * Dữ liệu đã được tầng API lọc id rác + quy đổi polarity trước khi gọi.
 */
export async function updateInventory(
  db: D1Database,
  id: string,
  ownedGenerals: string[],
  ownedTactics: string[],
): Promise<void> {
  const now = Date.now();
  await db
    .prepare(
      `UPDATE profiles
         SET owned_generals = ?2, owned_tactics = ?3, updated_at = ?4
       WHERE id = ?1`,
    )
    .bind(id, JSON.stringify(ownedGenerals), JSON.stringify(ownedTactics), now)
    .run();
}

/** Cập nhật các bộ đội hình đã lưu (JSON). Giới hạn kích thước kiểm ở tầng API. */
export async function updateTeamSets(
  db: D1Database,
  id: string,
  teamSetsJson: string,
): Promise<void> {
  const now = Date.now();
  await db
    .prepare('UPDATE profiles SET team_sets = ?2, updated_at = ?3 WHERE id = ?1')
    .bind(id, teamSetsJson, now)
    .run();
}

/** Đổi passkey: ghi salt + hash mới (tầng API đã xác minh pin cũ), xoá cờ PIN mặc định đã ghi. */
export async function updatePin(
  db: D1Database,
  id: string,
  pinSaltHex: string,
  pinHash: string,
): Promise<void> {
  const now = Date.now();
  await db
    .prepare('UPDATE profiles SET pin_salt = ?2, pin_hash = ?3, pin_is_default = NULL, updated_at = ?4 WHERE id = ?1')
    .bind(id, pinSaltHex, pinHash, now)
    .run();
}

export async function setAdmin(db: D1Database, id: string, isAdmin: boolean): Promise<void> {
  await db
    .prepare('UPDATE profiles SET is_admin = ?2, updated_at = ?3 WHERE id = ?1')
    .bind(id, isAdmin ? 1 : 0, Date.now())
    .run();
}

/** Xoá profile (CASCADE xoá mọi phiên nhờ FK ON DELETE CASCADE). */
export async function deleteProfile(db: D1Database, id: string): Promise<void> {
  await db.prepare('DELETE FROM profiles WHERE id = ?1').bind(id).run();
}

/** Vào đúng: đưa bộ đếm sai về 0 và gỡ khoá. */
export async function resetFailedAttempts(db: D1Database, id: string): Promise<void> {
  const now = Date.now();
  await db
    .prepare(
      `UPDATE profiles
         SET failed_count = 0, locked_until = NULL, updated_at = ?2
       WHERE id = ?1`,
    )
    .bind(id, now)
    .run();
}
