import { describe, it, expect } from 'vitest'
import { suggestTeamSets } from './suggest'
import { scoreTeam } from './score'
import { miniConfig, miniData } from './fixtures/mini-data'
import type { Team } from './team'
import type { GameData, TroopType } from './types'

const CONFIG = miniConfig
const DATA: GameData = miniData

const ALL_TROOPS: TroopType[] = ['Khiên', 'Thương/Giáo', 'Cung', 'Kỵ']

/** Binh chủng chung lợi nhất — bản sao logic của suggest/score để test độc lập. */
function bestTroop(ids: string[], data: GameData): TroopType {
  const gs = ids.map((id) => data.byId.generals.get(id)!)
  for (const tt of ALL_TROOPS) if (gs.every((g) => g.troopTypes.includes(tt))) return tt
  let best: TroopType = ALL_TROOPS[0]
  let bc = -1
  for (const tt of ALL_TROOPS) {
    const c = gs.filter((g) => g.troopTypes.includes(tt)).length
    if (c > bc) { bc = c; best = tt }
  }
  return best
}

/** Tổng điểm (chưa tính chiến pháp) của một bộ đội. */
function setTotal(teams: Team[], data: GameData = DATA): number {
  return teams.reduce((s, t) => s + scoreTeam(t, data, CONFIG, { ignoreTactics: true }).total, 0)
}

/** Tất cả tổ hợp 3 phần tử (giữ thứ tự). */
function combos3(ids: string[]): string[][] {
  const out: string[][] = []
  for (let a = 0; a < ids.length; a++)
    for (let b = a + 1; b < ids.length; b++)
      for (let c = b + 1; c < ids.length; c++) out.push([ids[a], ids[b], ids[c]])
  return out
}

/**
 * Brute force: thử MỌI cách chọn k bộ-3 rời nhau từ kho, trả tổng điểm cao nhất.
 * Dùng cùng cách dựng đội như suggest (binh chủng chung lợi nhất) qua scoreTeam
 * với troopType='' để scoreTeam tự chọn — khớp với điểm mà suggest tính.
 */
function bruteForceBest(inventory: string[], k: number, data: GameData = DATA): number {
  const all = combos3(inventory)
  // điểm mỗi combo (chưa tính chiến pháp), dựng team đúng cách như suggest (binh chủng chung lợi nhất)
  const score = (c: string[]): number =>
    scoreTeam(mkTeam(c as [string, string, string], bestTroop(c, data)), data, CONFIG, { ignoreTactics: true }).total
  let best = -Infinity
  const n = all.length
  const pick = (start: number, used: Set<string>, chosen: number, acc: number) => {
    if (chosen === k) {
      if (acc > best) best = acc
      return
    }
    for (let i = start; i < n; i++) {
      const c = all[i]
      if (c.some((g) => used.has(g))) continue
      for (const g of c) used.add(g)
      pick(i + 1, used, chosen + 1, acc + score(c))
      for (const g of c) used.delete(g)
    }
  }
  pick(0, new Set(), 0, 0)
  return best === -Infinity ? 0 : best
}

function mkTeam(ids: [string, string, string], troopType: string): Team {
  return {
    formationId: 'f-default',
    troopType,
    slots: [
      { generalId: ids[0], row: 'front', tacticIds: [undefined, undefined] },
      { generalId: ids[1], row: 'front', tacticIds: [undefined, undefined] },
      { generalId: ids[2], row: 'back', tacticIds: [undefined, undefined] },
    ],
  }
}

/** Mọi id tướng không trùng giữa các đội trong bộ. */
function noSharedGenerals(teams: Team[]): boolean {
  const seen = new Set<string>()
  for (const t of teams)
    for (const s of t.slots) {
      if (seen.has(s.generalId)) return false
      seen.add(s.generalId)
    }
  return true
}

const ALL12 = [
  'luu-bi', 'quan-vu', 'truong-phi',
  'thuc-t1-a', 'thuc-t1-b', 'thuc-t1-c',
  'dong-trac', 'dieu-thuyen', 'lu-bo',
  'quan-t1-a', 'quan-t1-b', 'quan-t1-c',
]

describe('suggestTeamSets — tối ưu', () => {
  it('kho nhỏ (6 tướng), k=2 → bằng brute force, không trùng tướng', () => {
    const inv = ['luu-bi', 'quan-vu', 'truong-phi', 'dong-trac', 'dieu-thuyen', 'lu-bo']
    const res = suggestTeamSets(inv, 2, DATA, CONFIG)
    expect(res.maxTeams).toBe(2)
    expect(res.best.teams).toHaveLength(2)
    expect(noSharedGenerals(res.best.teams)).toBe(true)
    expect(setTotal(res.best.teams)).toBeCloseTo(bruteForceBest(inv, 2), 5)
  })

  it('kho 8 tướng, k=2 → bằng brute force', () => {
    const inv = ['luu-bi', 'quan-vu', 'truong-phi', 'dong-trac', 'dieu-thuyen', 'lu-bo', 'thuc-t1-a', 'quan-t1-a']
    const res = suggestTeamSets(inv, 2, DATA, CONFIG)
    expect(setTotal(res.best.teams)).toBeCloseTo(bruteForceBest(inv, 2), 5)
    expect(noSharedGenerals(res.best.teams)).toBe(true)
  })

  it('kho 12 tướng, k=3 → bằng brute force', () => {
    const res = suggestTeamSets(ALL12, 3, DATA, CONFIG)
    expect(res.maxTeams).toBe(3)
    expect(res.best.teams).toHaveLength(3)
    expect(noSharedGenerals(res.best.teams)).toBe(true)
    expect(setTotal(res.best.teams)).toBeCloseTo(bruteForceBest(ALL12, 3), 5)
  })

  it('k=1 → bằng combo điểm cao nhất', () => {
    const res = suggestTeamSets(ALL12, 1, DATA, CONFIG)
    expect(res.best.teams).toHaveLength(1)
    expect(setTotal(res.best.teams)).toBeCloseTo(bruteForceBest(ALL12, 1), 5)
  })
})

describe('suggestTeamSets — kho thiếu', () => {
  it('k=2 nhưng chỉ 5 tướng → maxTeams=1, trả 1 đội', () => {
    const inv = ['luu-bi', 'quan-vu', 'truong-phi', 'dong-trac', 'dieu-thuyen']
    const res = suggestTeamSets(inv, 2, DATA, CONFIG)
    expect(res.maxTeams).toBe(1)
    expect(res.best.teams).toHaveLength(1)
  })

  it('k=2 nhưng chỉ 2 tướng → maxTeams=0, không có đội', () => {
    const res = suggestTeamSets(['luu-bi', 'quan-vu'], 2, DATA, CONFIG)
    expect(res.maxTeams).toBe(0)
    expect(res.best.teams).toHaveLength(0)
  })
})

describe('suggestTeamSets — locked', () => {
  it('tướng của đội locked không xuất hiện ở đội gợi ý; leftover loại chúng', () => {
    const locked: Team = mkTeam(['luu-bi', 'quan-vu', 'truong-phi'], 'Khiên')
    const res = suggestTeamSets(ALL12, 2, DATA, CONFIG, { locked: [locked] })
    // đội locked giữ nguyên là phần tử đầu
    expect(res.best.teams[0]).toEqual(locked)
    // còn 9 tướng cho k-1 = 1 đội gợi ý thêm
    expect(res.best.teams).toHaveLength(2)
    const suggestedIds = res.best.teams.slice(1).flatMap((t) => t.slots.map((s) => s.generalId))
    for (const id of ['luu-bi', 'quan-vu', 'truong-phi']) {
      expect(suggestedIds).not.toContain(id)
      expect(res.leftover).not.toContain(id)
    }
    expect(noSharedGenerals(res.best.teams)).toBe(true)
  })
})

describe('suggestTeamSets — leftover & alternatives', () => {
  it('leftover = tướng không dùng', () => {
    const res = suggestTeamSets(ALL12, 2, DATA, CONFIG)
    const used = new Set(res.best.teams.flatMap((t) => t.slots.map((s) => s.generalId)))
    expect(used.size).toBe(6)
    expect(res.leftover.sort()).toEqual(ALL12.filter((id) => !used.has(id)).sort())
  })

  it('alternatives: tối đa 2 phương án khác, rời nhau trong từng phương án', () => {
    const res = suggestTeamSets(ALL12, 2, DATA, CONFIG)
    expect(res.alternatives.length).toBeLessThanOrEqual(2)
    for (const alt of res.alternatives) expect(noSharedGenerals(alt.teams)).toBe(true)
  })
})

describe('suggestTeamSets — xác định (deterministic)', () => {
  it('cùng input → cùng output', () => {
    const a = suggestTeamSets(ALL12, 3, DATA, CONFIG)
    const b = suggestTeamSets([...ALL12], 3, DATA, CONFIG)
    expect(JSON.stringify(b.best)).toBe(JSON.stringify(a.best))
    expect(JSON.stringify(b.alternatives)).toBe(JSON.stringify(a.alternatives))
    expect(b.leftover).toEqual(a.leftover)
  })

  it('thứ tự inventory đảo → cùng best', () => {
    const a = suggestTeamSets(ALL12, 2, DATA, CONFIG)
    const b = suggestTeamSets([...ALL12].reverse(), 2, DATA, CONFIG)
    expect(setTotal(b.best.teams)).toBeCloseTo(setTotal(a.best.teams), 5)
  })
})

/** Brute force trả về lời giải tối ưu CÓ tie-break: trong các bộ cùng tổng cao nhất,
 *  chọn bộ có dãy điểm (tăng dần) lớn nhất theo thứ tự từ điển (đội yếu nhất mạnh hơn). */
function bruteForceBestWithTieBreak(
  inventory: string[],
  k: number,
  data: GameData = DATA,
): { total: number; sortedScores: number[] } {
  const all = combos3(inventory)
  const score = (c: string[]): number =>
    scoreTeam(mkTeam(c as [string, string, string], bestTroop(c, data)), data, CONFIG, { ignoreTactics: true }).total
  let best = { total: -Infinity, sortedScores: [] as number[] }
  const n = all.length
  const cur: number[] = []
  const pick = (start: number, used: Set<string>, chosen: number, acc: number) => {
    if (chosen === k) {
      const sorted = [...cur].sort((a, b) => a - b)
      if (acc > best.total) best = { total: acc, sortedScores: sorted }
      else if (acc === best.total) {
        // tie-break: dãy tăng dần lớn hơn theo thứ tự từ điển
        for (let i = 0; i < sorted.length; i++) {
          if (sorted[i] !== best.sortedScores[i]) {
            if (sorted[i] > best.sortedScores[i]) best = { total: acc, sortedScores: sorted }
            break
          }
        }
      }
      return
    }
    for (let i = start; i < n; i++) {
      const c = all[i]
      if (c.some((g) => used.has(g))) continue
      for (const g of c) used.add(g)
      cur.push(score(c))
      pick(i + 1, used, chosen + 1, acc + cur[cur.length - 1])
      cur.pop()
      for (const g of c) used.delete(g)
    }
  }
  pick(0, new Set(), 0, 0)
  return best
}

describe('suggestTeamSets — tie-break đội yếu nhất mạnh hơn', () => {
  it('best khớp lời giải tối ưu + tie-break của brute force (12 tướng, k=3)', () => {
    const res = suggestTeamSets(ALL12, 3, DATA, CONFIG)
    const bf = bruteForceBestWithTieBreak(ALL12, 3)
    const scores = res.best.teams
      .map((t) => scoreTeam(t, DATA, CONFIG, { ignoreTactics: true }).total)
      .sort((x, y) => x - y)
    expect(setTotal(res.best.teams)).toBeCloseTo(bf.total, 5)
    expect(scores).toEqual(bf.sortedScores)
    expect(res.approximate).toBe(false)
  })
})

describe('suggestTeamSets — ngân sách thời gian', () => {
  it('timeBudgetMs=0 → approximate=true nhưng vẫn trả bộ hợp lệ', () => {
    const res = suggestTeamSets(ALL12, 3, DATA, CONFIG, { timeBudgetMs: 0 })
    expect(res.approximate).toBe(true)
    expect(res.best.teams.length).toBeGreaterThan(0)
    expect(noSharedGenerals(res.best.teams)).toBe(true)
  })
})
