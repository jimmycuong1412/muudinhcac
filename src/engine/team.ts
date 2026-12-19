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

/** Các tướng trong đội theo thứ tự slot (bỏ qua id không tồn tại). */
export function teamGenerals(team: Team, data: GameData): General[] {
  return team.slots
    .map((s) => data.byId.generals.get(s.generalId))
    .filter((g): g is General => g !== undefined)
}

/** Duyên phận có ≥ minMembers thành viên trong đội. */
export function activeBonds(team: Team, data: GameData): Bond[] {
  const ids = new Set(team.slots.map((s) => s.generalId))
  return data.bonds.filter(
    (b) => b.memberIds.filter((m) => ids.has(m)).length >= b.minMembers,
  )
}
