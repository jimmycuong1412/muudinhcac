/**
 * Đọc dữ liệu game từ D1 (6 bảng, cột `data` = JSON của cả object).
 *
 * `lineups` và `config` KHÔNG nằm trong D1 — lấy từ JSON tĩnh (bundle lúc build)
 * để object trả về khớp khuôn mà loadGameData (src/engine/data.ts) nhận.
 */
import config from '../../data/config.json';
import lineups from '../../data/lineups.json';

/**
 * Bảng D1 → khoá trong object trả về + thứ tự đọc (giữ thứ tự của file JSON gốc)
 * + các cột lọc lấy từ object khi ghi (khớp scripts/seed-gamedata.mjs).
 */
export const TABLES = [
  { table: 'generals', key: 'generals', order: 'sort_index, id', columns: ['season', 'faction', 'needs_review'] },
  { table: 'tactics', key: 'tactics', order: 'sort_index, id', columns: ['season', 'is_self_only', 'needs_review'] },
  { table: 'bonds', key: 'bonds', order: 'rowid', columns: [] },
  { table: 'formations', key: 'formations', order: 'rowid', columns: [] },
  { table: 'meta_teams', key: 'metaTeams', order: 'sort_index, id', columns: ['season', 'tier', 'needs_review'] },
  { table: 'meta_team_sets', key: 'metaTeamSets', order: 'sort_index, id', columns: ['season'] },
] as const;

export type GameDataTable = (typeof TABLES)[number]['table'];
type TableKey = (typeof TABLES)[number]['key'];

export type RawGameData = Record<TableKey, unknown[]> & { lineups: unknown; config: unknown };

// MAX() vô hướng thay vì UNION ALL: D1 giới hạn số vế của compound SELECT.
const VERSION_EXPR = `MAX(${[
  ...TABLES.map(({ table }) => `COALESCE((SELECT MAX(updated_at) FROM ${table}), 0)`),
  'COALESCE((SELECT version FROM gamedata_meta WHERE id = 1), 0)',
].join(', ')})`;

/** Version dữ liệu game: lớn nhất giữa updated_at của 6 bảng và gamedata_meta; 0 nếu rỗng. */
export async function gameDataVersion(db: D1Database): Promise<number> {
  const row = await db.prepare(`SELECT ${VERSION_EXPR} AS version`).first<{ version: number }>();
  return row?.version ?? 0;
}

/** Tăng version thành max(version hiện tại + 1, now). Chạy TRƯỚC lệnh ghi/xóa, cùng một batch. */
function bumpVersion(db: D1Database): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO gamedata_meta (id, version) VALUES (1, MAX(?1, ${VERSION_EXPR} + 1))
       ON CONFLICT(id) DO UPDATE SET version = excluded.version`,
    )
    .bind(Date.now());
}

/** Giá trị cột lọc: boolean → 0/1 cho các cột cờ, kiểu lạ → NULL (bản đầy đủ vẫn nằm trong `data`). */
function columnValue(obj: Record<string, unknown>, column: string): string | number | null {
  if (column === 'needs_review') return obj.needsReview ? 1 : 0;
  if (column === 'is_self_only') return obj.isSelfOnly ? 1 : 0;
  const v = obj[column];
  return typeof v === 'string' || typeof v === 'number' ? v : null;
}

/**
 * Thêm hoặc sửa 1 bản ghi. Dùng ON CONFLICT DO UPDATE (không REPLACE) để giữ rowid
 * và sort_index, tức là giữ vị trí trong danh sách; bản ghi mới nằm cuối.
 */
export async function upsertEntity(
  db: D1Database,
  table: GameDataTable,
  id: string,
  obj: Record<string, unknown>,
): Promise<void> {
  const spec = TABLES.find((t) => t.table === table)!;
  const columns: string[] = [...spec.columns, 'data'];
  const values = [...spec.columns.map((c) => columnValue(obj, c)), JSON.stringify(obj)];
  const names = ['id', ...columns, 'updated_at'];
  const exprs = [
    '?1',
    ...columns.map((_, i) => `?${i + 2}`),
    '(SELECT version FROM gamedata_meta WHERE id = 1)',
  ];
  if (spec.order.startsWith('sort_index')) {
    names.push('sort_index');
    exprs.push(`(SELECT COALESCE(MAX(sort_index), -1) + 1 FROM ${table})`);
  }
  const updates = [...columns, 'updated_at'].map((c) => `${c} = excluded.${c}`).join(', ');
  await db.batch([
    bumpVersion(db),
    db
      .prepare(
        `INSERT INTO ${table} (${names.join(', ')}) VALUES (${exprs.join(', ')})
         ON CONFLICT(id) DO UPDATE SET ${updates}`,
      )
      .bind(id, ...values),
  ]);
}

/** Xóa 1 bản ghi và tăng version. */
export async function deleteEntity(db: D1Database, table: GameDataTable, id: string): Promise<void> {
  await db.batch([bumpVersion(db), db.prepare(`DELETE FROM ${table} WHERE id = ?1`).bind(id)]);
}

/** Toàn bộ dữ liệu game. Đọc trong MỘT batch (một transaction) để các bảng nhất quán. */
export async function readAllGameData(db: D1Database): Promise<RawGameData> {
  const results = await db.batch<{ data: string }>(
    TABLES.map(({ table, order }) => db.prepare(`SELECT data FROM ${table} ORDER BY ${order}`)),
  );
  const out = { lineups, config } as unknown as RawGameData;
  TABLES.forEach(({ key }, i) => {
    out[key] = results[i].results.map((r) => JSON.parse(r.data) as unknown);
  });
  return out;
}
