import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadGameData } from '../src/engine/data'

const DIR = dirname(fileURLToPath(import.meta.url))
const data = (name) => JSON.parse(readFileSync(resolve(DIR, '..', 'data', name), 'utf8'))

// Smoke check (yêu cầu then-chốt của Task 9): JSON sinh ra phải qua được
// loadGameData — toàn vẹn tham chiếu (selfTacticId, bondIds, lineup ids, loadout).
describe('dữ liệu sinh ra qua loadGameData', () => {
  const raw = {
    generals: data('generals.json'),
    tactics: data('tactics.json'),
    bonds: data('bonds.json'),
    formations: data('formations.json'),
    lineups: data('lineups.json'),
    config: data('config.json'),
  }

  it('loadGameData chấp nhận dữ liệu (không ném lỗi toàn vẹn)', () => {
    expect(() => loadGameData(raw)).not.toThrow()
  })

  it('có tướng, đội mẫu, trận hình', () => {
    const gd = loadGameData(raw)
    expect(gd.generals.length).toBeGreaterThan(0)
    expect(gd.lineups.length).toBeGreaterThan(0)
    expect(gd.formations.length).toBe(8)
  })

  it('mọi selfTacticId tồn tại trong tactics', () => {
    const gd = loadGameData(raw)
    for (const g of gd.generals) expect(gd.byId.tactics.has(g.selfTacticId)).toBe(true)
  })

  it('mọi tướng là mùa 1 (từ file meta)', () => {
    for (const g of raw.generals) expect(g.season).toBe(1)
  })

  it('unlock của trận hình đã chuẩn hoá', () => {
    const ok = new Set(['mặc định', 'Điện Quân Vương 7', 'Điện Quân Vương 9'])
    for (const f of raw.formations) expect(ok.has(f.unlock)).toBe(true)
  })

  it('config đúng giá trị khởi đầu §7', () => {
    const c = raw.config
    expect(c.tierPoints).toEqual({ T0: 10, 'T0.3': 8.5, 'T0.5': 7, T1: 5, unranked: 4 })
    expect(c.weights.power).toBe(40)
    expect(c.gradeThresholds.chuanSgk).toBe(85)
    expect(c.tacticExclusiveAcrossTeams).toBe(true)
  })
})
