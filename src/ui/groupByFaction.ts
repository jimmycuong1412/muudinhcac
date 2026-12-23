import type { Faction, General } from '../engine/types'

/** Thứ tự phe dùng chung cho mọi chỗ liệt kê theo phe. */
export const FACTIONS: readonly Faction[] = ['Ngụy', 'Thục', 'Ngô', 'Quần']

/**
 * Chia tướng thành nhóm [tên nhóm, tướng]: bốn phe theo thứ tự FACTIONS, rồi tướng chưa
 * có phe (faction null) tách theo mùa. Trong nhóm giữ thứ tự đầu vào; nhóm rỗng bị bỏ.
 */
export function groupByFaction(generals: readonly General[]): [string, General[]][] {
  const groups = new Map<string, General[]>()
  for (const f of FACTIONS) groups.set(f, [])
  const add = (key: string, g: General) => {
    const arr = groups.get(key)
    if (arr) arr.push(g)
    else groups.set(key, [g]) // phe lạ (phòng xa) vẫn hiện
  }
  for (const g of generals) if (g.faction) add(g.faction, g)
  const noFaction = generals.filter((g) => !g.faction).sort((a, b) => a.season - b.season)
  for (const g of noFaction) add(`Tướng SS${g.season}`, g)
  return [...groups.entries()].filter(([, arr]) => arr.length > 0)
}
