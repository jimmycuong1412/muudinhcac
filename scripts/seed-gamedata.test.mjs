import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { buildSeedStatements, SEED_TABLES } from './seed-gamedata.mjs'

const read = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url), 'utf8'))
const source = Object.fromEntries(SEED_TABLES.map((t) => [t.table, read(t.file)]))

describe('seed-gamedata', () => {
  it('phủ đủ 6 bảng', () => {
    expect(SEED_TABLES.map((t) => t.table).sort()).toEqual(
      ['bonds', 'formations', 'generals', 'meta_team_sets', 'meta_teams', 'tactics'],
    )
  })

  it('sinh đúng 1 câu lệnh cho mỗi bản ghi JSON gốc (không mất bản nào)', () => {
    const statements = buildSeedStatements(source, 1000)
    for (const { table } of SEED_TABLES) {
      const own = statements.filter((s) => s.startsWith(`INSERT OR REPLACE INTO ${table} (`))
      expect(own.length, table).toBe(source[table].length)
    }
    expect(statements.length).toBe(Object.values(source).reduce((n, a) => n + a.length, 0))
  })

  it("nhân đôi dấu nháy đơn, lấy cột lọc từ object, thiếu thì NULL/0", () => {
    const empty = Object.fromEntries(SEED_TABLES.map((t) => [t.table, []]))
    const [sql] = buildSeedStatements({ ...empty, tactics: [{ id: "a'b", isSelfOnly: true }] }, 7)
    expect(sql).toBe(
      "INSERT OR REPLACE INTO tactics (id, season, is_self_only, needs_review, sort_index, data, updated_at) " +
        `VALUES ('a''b', NULL, 1, 0, 0, '{"id":"a''b","isSelfOnly":true}', 7);`,
    )
  })

  it('chạy CLI in SQL ra stdout, mỗi dòng một câu lệnh', () => {
    const out = execFileSync(process.execPath, [fileURLToPath(new URL('./seed-gamedata.mjs', import.meta.url))], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    })
    const lines = out.trim().split('\n')
    expect(lines.length).toBe(Object.values(source).reduce((n, a) => n + a.length, 0))
    expect(lines.every((l) => l.startsWith('INSERT OR REPLACE INTO ') && l.endsWith(';'))).toBe(true)
  })
})
