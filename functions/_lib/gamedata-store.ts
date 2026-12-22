/**
 * Đọc dữ liệu game từ D1 (6 bảng, cột `data` = JSON của cả object).
 *
 * `lineups` và `config` KHÔNG nằm trong D1 — lấy từ JSON tĩnh (bundle lúc build)
 * để object trả về khớp khuôn mà loadGameData (src/engine/data.ts) nhận.
 */
import config from '../../data/config.json';
import lineups from '../../data/lineups.json';

/** Bảng D1 → khoá trong object trả về + thứ tự đọc (giữ thứ tự của file JSON gốc). */
const TABLES = [
  { table: 'generals', key: 'generals', order: 'sort_index, id' },
  { table: 'tactics', key: 'tactics', order: 'sort_index, id' },
  { table: 'bonds', key: 'bonds', order: 'rowid' },
  { table: 'formations', key: 'formations', order: 'rowid' },
  { table: 'meta_teams', key: 'metaTeams', order: 'sort_index, id' },
  { table: 'meta_team_sets', key: 'metaTeamSets', order: 'sort_index, id' },
] as const;

type TableKey = (typeof TABLES)[number]['key'];

export type RawGameData = Record<TableKey, unknown[]> & { lineups: unknown; config: unknown };

// MAX() vô hướng thay vì UNION ALL: D1 giới hạn số vế của compound SELECT.
const VERSION_SQL = `SELECT MAX(${TABLES.map(
  ({ table }) => `COALESCE((SELECT MAX(updated_at) FROM ${table}), 0)`,
).join(', ')}) AS version`;

/** MAX(updated_at) trên cả 6 bảng; 0 nếu rỗng. */
export async function gameDataVersion(db: D1Database): Promise<number> {
  const row = await db.prepare(VERSION_SQL).first<{ version: number }>();
  return row?.version ?? 0;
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
