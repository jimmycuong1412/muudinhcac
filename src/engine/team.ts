import type { Bond, GameData, General } from './types'

export type Slot = {
  generalId: string
  row: 'front' | 'back'
  tacticIds: [string | undefined, string | undefined]
}

export type Team = {
  formationId: string
  troopType: string
  slots: [Slot, Slot, Slot]
}

/** 3 tướng trong đội theo thứ tự slot; throw nếu generalId không tồn tại. */
export function teamGenerals(team: Team, data: GameData): General[] {
  return team.slots.map((s) => {
    const g = data.byId.generals.get(s.generalId)
    if (!g) throw new Error(`teamGenerals: không tìm thấy tướng "${s.generalId}"`)
    return g
  })
}

/** Duyên phận có ≥ minMembers thành viên trong đội. */
export function activeBonds(team: Team, data: GameData): Bond[] {
  const ids = new Set(team.slots.map((s) => s.generalId))
  return data.bonds.filter(
    (b) => b.memberIds.filter((m) => ids.has(m)).length >= b.minMembers,
  )
}

/**
 * Tướng "chưa chơi được" (stub/placeholder): chưa có chỉ số thật — cả 4 chỉ số
 * gốc (võ lực/trí lực/thống soái/tốc độ) đều bằng 0. Không dựa vào `needsReview`
 * vì nhiều tướng đã có chỉ số thật vẫn cần rà soát tên/dịch.
 */
export function isPlayable(g: General): boolean {
  const s = g.stats
  return !(s.voLuc.base === 0 && s.triLuc.base === 0 && s.thongSoai.base === 0 && s.tocDo.base === 0)
}
