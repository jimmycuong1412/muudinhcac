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
