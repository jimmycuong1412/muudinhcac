/**
 * Sinh SQL nạp data/*.json vào 6 bảng gamedata của D1 (in ra stdout).
 *
 *   node scripts/seed-gamedata.mjs > seed.sql      (PowerShell 7 / bash)
 *   npx wrangler d1 execute DB --local --file=seed.sql     (hoặc --remote)
 *
 * INSERT OR REPLACE nên chạy lại không nhân đôi — nhưng GHI ĐÈ bản ghi cùng id
 * đã sửa trong D1.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const flag = (v) => (v ? 1 : 0)

/** Bảng → file nguồn + các cột lọc lấy từ object. */
export const SEED_TABLES = [
  {
    table: 'generals',
    file: 'generals.json',
    columns: (o, i) => ({ season: o.season, faction: o.faction, needs_review: flag(o.needsReview), sort_index: i }),
  },
  {
    table: 'tactics',
    file: 'tactics.json',
    columns: (o, i) => ({
      season: o.season,
      is_self_only: flag(o.isSelfOnly),
      needs_review: flag(o.needsReview),
      sort_index: i,
    }),
  },
  {
    table: 'meta_teams',
    file: 'meta-teams.json',
    columns: (o, i) => ({ season: o.season, tier: o.tier, needs_review: flag(o.needsReview), sort_index: i }),
  },
  { table: 'meta_team_sets', file: 'meta-team-sets.json', columns: (o, i) => ({ season: o.season, sort_index: i }) },
  { table: 'formations', file: 'formations.json', columns: () => ({}) },
  { table: 'bonds', file: 'bonds.json', columns: () => ({}) },
]

function literal(value) {
  if (value === null || value === undefined) return 'NULL'
  if (typeof value === 'number') return String(value)
  return `'${String(value).replaceAll("'", "''")}'`
}

/**
 * @param {Record<string, object[]>} source  tên bảng → mảng bản ghi
 * @param {number} updatedAt  mốc seed (epoch ms)
 * @returns {string[]} mỗi bản ghi một câu lệnh
 */
export function buildSeedStatements(source, updatedAt) {
  return SEED_TABLES.flatMap(({ table, columns }) =>
    source[table].map((obj, i) => {
      const row = { id: obj.id, ...columns(obj, i), data: JSON.stringify(obj), updated_at: updatedAt }
      const names = Object.keys(row).join(', ')
      const values = Object.values(row).map(literal).join(', ')
      return `INSERT OR REPLACE INTO ${table} (${names}) VALUES (${values});`
    }),
  )
}

function main() {
  const source = Object.fromEntries(
    SEED_TABLES.map(({ table, file }) => [
      table,
      JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8')),
    ]),
  )
  process.stdout.write(`${buildSeedStatements(source, Date.now()).join('\n')}\n`)
}

// Chỉ chạy khi gọi trực tiếp (test import hàm thuần ở trên).
if (process.argv?.[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
